-- ============================================================
-- Edumatrix - Stored Procedures
-- ============================================================

USE edumatrix;

-- ============================================================
-- PROCEDURE 1: GetStudentDashboard
-- Returns comprehensive dashboard data for a student
-- ============================================================
DROP PROCEDURE IF EXISTS GetStudentDashboard;
DELIMITER //

CREATE PROCEDURE GetStudentDashboard(IN student_id INT)
BEGIN
  -- Enrolled courses with progress
  SELECT c.id, c.title, c.difficulty, e.progress, e.completed,
         e.enrolled_at, e.completed_at,
         u.name AS instructor_name
  FROM enrollments e
  JOIN courses c ON e.course_id = c.id
  JOIN users u ON c.instructor_id = u.id
  WHERE e.user_id = student_id
  ORDER BY e.enrolled_at DESC;

  -- Purchase history
  SELECT b.id AS book_id, b.title, b.author, p.amount, p.purchased_at
  FROM purchases p
  JOIN books b ON p.book_id = b.id
  WHERE p.user_id = student_id
  ORDER BY p.purchased_at DESC;

  -- Overall stats (independent subqueries: a join of enrollments x purchases
  -- would duplicate rows and skew AVG(progress))
  SELECT
    (SELECT COUNT(*) FROM enrollments WHERE user_id = student_id) AS total_courses,
    (SELECT COUNT(DISTINCT book_id) FROM purchases WHERE user_id = student_id) AS total_books_purchased,
    (SELECT ROUND(AVG(progress), 1) FROM enrollments WHERE user_id = student_id) AS avg_progress,
    (SELECT COUNT(*) FROM enrollments WHERE user_id = student_id AND completed = TRUE) AS completed_courses,
    (SELECT COALESCE(SUM(amount), 0) FROM purchases WHERE user_id = student_id) AS total_spent;
END //

DELIMITER ;

-- ============================================================
-- PROCEDURE 2: GetTopSellingBooks
-- Returns best-selling books with analytics
-- ============================================================
DROP PROCEDURE IF EXISTS GetTopSellingBooks;
DELIMITER //

CREATE PROCEDURE GetTopSellingBooks(IN min_sales INT)
BEGIN
  SELECT
    b.id, b.title, b.author, b.price, b.stock, b.popularity,
    COUNT(p.id) AS total_sold,
    SUM(p.amount) AS total_revenue,
    c.name AS category_name
  FROM books b
  LEFT JOIN purchases p ON b.id = p.book_id
  LEFT JOIN categories c ON b.category_id = c.id
  GROUP BY b.id, b.title, b.author, b.price, b.stock, b.popularity, c.name
  HAVING total_sold >= min_sales OR min_sales IS NULL
  ORDER BY total_sold DESC, total_revenue DESC;
END //

DELIMITER ;

-- ============================================================
-- PROCEDURE 3: EnrollStudentInCourse
-- Enrolls a student with validation and transaction handling
-- ============================================================
DROP PROCEDURE IF EXISTS EnrollStudentInCourse;
DELIMITER //

CREATE PROCEDURE EnrollStudentInCourse(
  IN p_user_id INT,
  IN p_course_id INT,
  OUT p_status VARCHAR(100)
)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    SET p_status = 'Error: Enrollment failed due to constraint violation';
  END;

  START TRANSACTION;

  -- Check if student exists
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user_id AND role = 'student') THEN
    SET p_status = 'Error: Student not found';
    ROLLBACK;
  ELSEIF NOT EXISTS (SELECT 1 FROM courses WHERE id = p_course_id) THEN
    SET p_status = 'Error: Course not found';
    ROLLBACK;
  ELSEIF EXISTS (SELECT 1 FROM enrollments WHERE user_id = p_user_id AND course_id = p_course_id) THEN
    SET p_status = 'Error: Already enrolled in this course';
    ROLLBACK;
  ELSE
    INSERT INTO enrollments (user_id, course_id) VALUES (p_user_id, p_course_id);

    -- Log enrollment activity
    INSERT INTO activity_log (user_id, action, details)
    VALUES (p_user_id, 'ENROLL', CONCAT('Enrolled in course ID: ', p_course_id));

    COMMIT;
    SET p_status = 'Success: Student enrolled successfully';
  END IF;
END //

DELIMITER ;

-- ============================================================
-- PROCEDURE 4: GenerateCourseReport
-- Generates analytics report for a specific course
-- ============================================================
DROP PROCEDURE IF EXISTS GenerateCourseReport;
DELIMITER //

CREATE PROCEDURE GenerateCourseReport(IN course_id INT)
BEGIN
  -- Basic course info
  SELECT c.title, c.difficulty, c.price, c.status,
         u.name AS instructor,
         COUNT(DISTINCT e.user_id) AS total_enrollments,
         COUNT(DISTINCT CASE WHEN e.completed = TRUE THEN e.user_id END) AS completions,
         ROUND(AVG(r.rating), 1) AS avg_rating,
         COUNT(DISTINCT r.id) AS total_reviews
  FROM courses c
  JOIN users u ON c.instructor_id = u.id
  LEFT JOIN enrollments e ON c.id = e.course_id
  LEFT JOIN reviews r ON c.id = r.course_id
  WHERE c.id = course_id
  GROUP BY c.id, c.title, c.difficulty, c.price, c.status, u.name;

  -- Student list with progress
  SELECT u.name, u.email, e.progress, e.enrolled_at, e.completed
  FROM enrollments e
  JOIN users u ON e.user_id = u.id
  WHERE e.course_id = course_id
  ORDER BY e.progress DESC;

  -- Revenue analysis
  SELECT
    c.title,
    COUNT(e.id) AS enrolled_count,
    c.price,
    COUNT(e.id) * c.price AS potential_revenue,
    COUNT(CASE WHEN e.completed THEN 1 END) AS completion_count
  FROM courses c
  LEFT JOIN enrollments e ON c.id = e.course_id
  WHERE c.id = course_id
  GROUP BY c.id, c.title, c.price;
END //

DELIMITER ;

-- ============================================================
-- PROCEDURE 5: TransferBookStock
-- Admin procedure to restock books with validation
-- ============================================================
DROP PROCEDURE IF EXISTS TransferBookStock;
DELIMITER //

CREATE PROCEDURE TransferBookStock(
  IN p_book_id INT,
  IN p_quantity INT,
  OUT p_message VARCHAR(100)
)
BEGIN
  DECLARE current_stock INT;

  IF p_quantity <= 0 THEN
    SET p_message = 'Error: Quantity must be positive';
  ELSEIF NOT EXISTS (SELECT 1 FROM books WHERE id = p_book_id) THEN
    SET p_message = 'Error: Book not found';
  ELSE
    SELECT stock INTO current_stock FROM books WHERE id = p_book_id;

    UPDATE books SET stock = stock + p_quantity WHERE id = p_book_id;

    INSERT INTO activity_log (user_id, action, details)
    VALUES (NULL, 'RESTOCK',
            CONCAT('Book ID: ', p_book_id, ' restocked with ', p_quantity,
                   ' units. Previous: ', current_stock, ', New: ', current_stock + p_quantity));

    SET p_message = CONCAT('Success: Stock updated from ', current_stock, ' to ', current_stock + p_quantity);
  END IF;
END //

DELIMITER ;

-- ============================================================
-- PHASE 1: AUTHORIZATION PROCEDURES (ADR-002 / Section 5.1)
-- Every mutating capability takes the caller's user_id first,
-- looks up the caller's role itself, and rejects with
-- SIGNAL SQLSTATE '45000' when the caller is not allowed.
-- Procedures run with definer rights, so the role-scoped MySQL
-- accounts only need EXECUTE (see roles_and_grants.sql), never
-- INSERT/UPDATE/DELETE on the underlying tables.
-- ============================================================

-- Shared guard: returns the caller's role, or signals if the
-- account does not exist or is blocked (users.status).
DROP FUNCTION IF EXISTS fn_active_role;
DELIMITER //
CREATE FUNCTION fn_active_role(p_user_id INT) RETURNS VARCHAR(20)
READS SQL DATA
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_status VARCHAR(20);

  SELECT role, status INTO v_role, v_status FROM users WHERE id = p_user_id;

  IF v_role IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'User not found';
  END IF;
  IF v_status <> 'active' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Account is blocked';
  END IF;
  RETURN v_role;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- CreateCourse: teachers/admins only; instructor is always the caller.
-- New courses start as 'draft'.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS CreateCourse;
DELIMITER //
CREATE PROCEDURE CreateCourse(
  IN p_user_id INT,
  IN p_title VARCHAR(200),
  IN p_description TEXT,
  IN p_price DECIMAL(10,2),
  IN p_category_id INT,
  IN p_difficulty VARCHAR(20)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_user_id);
  SET p_difficulty = COALESCE(p_difficulty, 'beginner');

  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can create courses';
  END IF;
  IF p_difficulty NOT IN ('beginner', 'intermediate', 'advanced') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid difficulty';
  END IF;

  INSERT INTO courses (title, description, instructor_id, price, category_id, difficulty, status)
  VALUES (p_title, p_description, p_user_id, p_price, p_category_id, p_difficulty, 'draft');

  SELECT LAST_INSERT_ID() AS course_id;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- UpdateCourse: owner or admin. NULL argument = leave unchanged.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS UpdateCourse;
DELIMITER //
CREATE PROCEDURE UpdateCourse(
  IN p_user_id INT,
  IN p_course_id INT,
  IN p_title VARCHAR(200),
  IN p_description TEXT,
  IN p_price DECIMAL(10,2),
  IN p_category_id INT,
  IN p_difficulty VARCHAR(20),
  IN p_status VARCHAR(20)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_owner INT;
  SET v_role = fn_active_role(p_user_id);

  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can update courses';
  END IF;

  SELECT instructor_id INTO v_owner FROM courses WHERE id = p_course_id;
  IF v_owner IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course not found';
  END IF;
  IF v_owner <> p_user_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only modify your own courses';
  END IF;

  IF p_difficulty IS NOT NULL AND p_difficulty NOT IN ('beginner', 'intermediate', 'advanced') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid difficulty';
  END IF;
  IF p_status IS NOT NULL AND p_status NOT IN ('draft', 'published', 'archived') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid status';
  END IF;

  UPDATE courses
  SET title       = COALESCE(p_title, title),
      description = COALESCE(p_description, description),
      price       = COALESCE(p_price, price),
      category_id = COALESCE(p_category_id, category_id),
      difficulty  = COALESCE(p_difficulty, difficulty),
      status      = COALESCE(p_status, status)
  WHERE id = p_course_id;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- DeleteCourse: owner or admin.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS DeleteCourse;
DELIMITER //
CREATE PROCEDURE DeleteCourse(
  IN p_user_id INT,
  IN p_course_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_owner INT;
  SET v_role = fn_active_role(p_user_id);

  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can delete courses';
  END IF;

  SELECT instructor_id INTO v_owner FROM courses WHERE id = p_course_id;
  IF v_owner IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course not found';
  END IF;
  IF v_owner <> p_user_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only delete your own courses';
  END IF;

  DELETE FROM courses WHERE id = p_course_id;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- EnrollInCourse: any active user, published courses only.
-- Translates the before_enrollment_check trigger's rejection into
-- explicit messages (the trigger stays as a backstop).
-- Priced courses are refused until payments exist (Phase 5).
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS EnrollInCourse;
DELIMITER //
CREATE PROCEDURE EnrollInCourse(
  IN p_user_id INT,
  IN p_course_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_course_status VARCHAR(20);
  DECLARE v_price DECIMAL(10,2);
  DECLARE EXIT HANDLER FOR 1062
  BEGIN
    ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Already enrolled in this course';
  END;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_role = fn_active_role(p_user_id);

  SELECT status, price INTO v_course_status, v_price FROM courses WHERE id = p_course_id;
  IF v_course_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course not found';
  END IF;
  IF v_course_status <> 'published' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course is not open for enrollment';
  END IF;
  -- No payment flow exists yet (Phase 5: bKash/Nagad), so a priced course must not be
  -- free to enroll in. Remove this check when EnrollInCourse learns to verify a payment.
  IF v_price > 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Payment required: paid courses are not available yet';
  END IF;
  IF EXISTS (SELECT 1 FROM enrollments WHERE user_id = p_user_id AND course_id = p_course_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Already enrolled in this course';
  END IF;

  START TRANSACTION;
  INSERT INTO enrollments (user_id, course_id) VALUES (p_user_id, p_course_id);
  INSERT INTO activity_log (user_id, action, details)
  VALUES (p_user_id, 'ENROLL', CONCAT('Enrolled in course ID: ', p_course_id));
  COMMIT;

  SELECT id AS enrollment_id, course_id, progress FROM enrollments
  WHERE user_id = p_user_id AND course_id = p_course_id;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- PurchaseBook: transactional. The row lock (FOR UPDATE) closes the
-- check-then-act race in bug #11; the after_purchase_update_stock
-- trigger still performs the stock decrement inside the same
-- transaction.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS PurchaseBook;
DELIMITER //
CREATE PROCEDURE PurchaseBook(
  IN p_user_id INT,
  IN p_book_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_price DECIMAL(10,2);
  DECLARE v_stock INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_role = fn_active_role(p_user_id);

  START TRANSACTION;
  SELECT price, stock INTO v_price, v_stock FROM books WHERE id = p_book_id FOR UPDATE;

  IF v_price IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Book not found';
  END IF;
  IF v_stock <= 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Book is out of stock';
  END IF;

  INSERT INTO purchases (user_id, book_id, amount) VALUES (p_user_id, p_book_id, v_price);
  SELECT LAST_INSERT_ID() AS purchase_id, v_price AS amount;
  COMMIT;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- AdminSetUserStatus: admin only; an admin cannot block themselves.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS AdminSetUserStatus;
DELIMITER //
CREATE PROCEDURE AdminSetUserStatus(
  IN p_admin_id INT,
  IN p_target_id INT,
  IN p_status VARCHAR(20)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_admin_id);

  IF v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only admins can change user status';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('active', 'blocked') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid status';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_target_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'User not found';
  END IF;
  IF p_admin_id = p_target_id AND p_status = 'blocked' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Admins cannot block themselves';
  END IF;
  -- A deleted (anonymized) account must never be brought back to life by un-blocking it.
  IF EXISTS (SELECT 1 FROM users WHERE id = p_target_id AND deleted_at IS NOT NULL) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This account was deleted and cannot be changed';
  END IF;

  UPDATE users SET status = p_status WHERE id = p_target_id;
  SELECT p_target_id AS user_id, p_status AS status;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- SubmitTeacherApplication: students only. One application per
-- user (UNIQUE user_id); a rejected applicant may re-apply, which
-- resets the same row to 'pending'.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS SubmitTeacherApplication;
DELIMITER //
CREATE PROCEDURE SubmitTeacherApplication(
  IN p_user_id INT,
  IN p_qualification TEXT,
  IN p_expertise_area VARCHAR(200)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_app_status VARCHAR(20);
  DECLARE EXIT HANDLER FOR 1062
  BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You already have a pending application';
  END;

  SET v_role = fn_active_role(p_user_id);
  IF v_role <> 'student' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only students can apply to become teachers';
  END IF;
  IF p_qualification IS NULL OR TRIM(p_qualification) = ''
     OR p_expertise_area IS NULL OR TRIM(p_expertise_area) = '' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Qualification and expertise area are required';
  END IF;

  SELECT status INTO v_app_status FROM teacher_applications WHERE user_id = p_user_id;

  IF v_app_status IN ('pending', 'approved') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You already have a pending application';
  ELSEIF v_app_status = 'rejected' THEN
    UPDATE teacher_applications
    SET qualification = p_qualification, expertise_area = p_expertise_area,
        status = 'pending', applied_at = NOW(), reviewed_at = NULL, reviewed_by = NULL
    WHERE user_id = p_user_id;
  ELSE
    INSERT INTO teacher_applications (user_id, qualification, expertise_area)
    VALUES (p_user_id, p_qualification, p_expertise_area);
  END IF;

  SELECT id AS application_id, status FROM teacher_applications WHERE user_id = p_user_id;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- ReviewTeacherApplication: admin only. Approval promotes the
-- applicant to role 'teacher' in the same transaction.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS ReviewTeacherApplication;
DELIMITER //
CREATE PROCEDURE ReviewTeacherApplication(
  IN p_admin_id INT,
  IN p_application_id INT,
  IN p_decision VARCHAR(20)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_applicant INT;
  DECLARE v_app_status VARCHAR(20);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_role = fn_active_role(p_admin_id);
  IF v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only admins can review applications';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approved', 'rejected') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Decision must be approved or rejected';
  END IF;

  START TRANSACTION;
  SELECT user_id, status INTO v_applicant, v_app_status
  FROM teacher_applications WHERE id = p_application_id FOR UPDATE;

  IF v_applicant IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Application not found';
  END IF;
  IF v_app_status <> 'pending' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Application has already been reviewed';
  END IF;

  UPDATE teacher_applications
  SET status = p_decision, reviewed_at = NOW(), reviewed_by = p_admin_id
  WHERE id = p_application_id;

  IF p_decision = 'approved' THEN
    UPDATE users SET role = 'teacher' WHERE id = v_applicant AND role = 'student';
  END IF;

  INSERT INTO notifications (user_id, type, title, body)
  VALUES (v_applicant, 'application_decision',
          IF(p_decision = 'approved', 'Teacher application approved', 'Teacher application not approved'),
          IF(p_decision = 'approved',
             'Congratulations! Open Profile and tap "Refresh my account" to start teaching.',
             'Your teacher application was not approved. You may apply again.'));
  COMMIT;

  SELECT p_application_id AS application_id, v_applicant AS user_id, p_decision AS status;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- RecordWatchProgress: caller must be enrolled in the video's course.
-- Keeps the furthest progress per video (a re-watch never lowers it),
-- marks a video completed at >= 95%, and recomputes
-- enrollments.progress as the average across ALL videos in the
-- course (unwatched = 0) in the same transaction (bug #19).
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS RecordWatchProgress;
DELIMITER //
CREATE PROCEDURE RecordWatchProgress(
  IN p_user_id INT,
  IN p_video_id INT,
  IN p_progress DECIMAL(5,2)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_course_id INT;
  DECLARE v_course_progress DECIMAL(5,2);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_role = fn_active_role(p_user_id);
  IF p_progress IS NULL OR p_progress < 0 OR p_progress > 100 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Progress must be between 0 and 100';
  END IF;

  SELECT course_id INTO v_course_id FROM videos WHERE id = p_video_id;
  IF v_course_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Video not found';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM enrollments WHERE user_id = p_user_id AND course_id = v_course_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You must be enrolled in this course';
  END IF;

  START TRANSACTION;
  INSERT INTO watch_history (user_id, video_id, progress, completed)
  VALUES (p_user_id, p_video_id, p_progress, p_progress >= 95)
  ON DUPLICATE KEY UPDATE
    progress = GREATEST(progress, VALUES(progress)),
    completed = (progress >= 95),
    last_watched = NOW();

  SELECT ROUND(COALESCE(SUM(wh.progress), 0) / COUNT(v.id), 2) INTO v_course_progress
  FROM videos v
  LEFT JOIN watch_history wh ON wh.video_id = v.id AND wh.user_id = p_user_id
  WHERE v.course_id = v_course_id;
  SET v_course_progress = LEAST(100, v_course_progress);

  UPDATE enrollments SET progress = v_course_progress
  WHERE user_id = p_user_id AND course_id = v_course_id AND progress <> v_course_progress;
  COMMIT;

  SELECT v_course_id AS course_id, p_video_id AS video_id, v_course_progress AS course_progress;
END //
DELIMITER ;

-- ============================================================
-- PHASE 2 PREREQUISITE: READ PROCEDURES
-- The role accounts have no SELECT on users, so any read that touches
-- user data goes through a procedure that decides what the caller may see
-- (ADR-002, Section 5.3). Replaces raw queries in courses.js / users.js /
-- admin.js (bugs #3, #4).
-- ============================================================

-- Public catalog: published courses only, instructor shown by name only.
-- NULL / empty argument = no filter.
DROP PROCEDURE IF EXISTS ListPublishedCourses;
DELIMITER //
CREATE PROCEDURE ListPublishedCourses(
  IN p_category_id INT,
  IN p_search VARCHAR(100)
)
BEGIN
  SELECT c.id, c.title, c.description, c.price, c.difficulty, c.duration_hours,
         c.category_id, cat.name AS category,
         c.instructor_id, u.name AS instructor_name,
         c.rating, c.created_at
  FROM courses c
  JOIN users u ON u.id = c.instructor_id
  LEFT JOIN categories cat ON cat.id = c.category_id
  WHERE c.status = 'published'
    AND (p_category_id IS NULL OR c.category_id = p_category_id)
    AND (p_search IS NULL OR p_search = ''
         OR c.title LIKE CONCAT('%', p_search, '%')
         OR c.description LIKE CONCAT('%', p_search, '%'))
  ORDER BY c.created_at DESC;
END //
DELIMITER ;

-- Category list for pickers (public, read-only, no sensitive columns).
DROP PROCEDURE IF EXISTS ListCategories;
DELIMITER //
CREATE PROCEDURE ListCategories()
BEGIN
  SELECT id, name FROM categories ORDER BY name;
END //
DELIMITER ;

-- Profile of one user: self or admin only (fixes IDOR, bug #4).
-- Never exposes the password hash.
DROP PROCEDURE IF EXISTS GetUserProfile;
DELIMITER //
CREATE PROCEDURE GetUserProfile(
  IN p_caller_id INT,
  IN p_target_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_caller_id);

  IF p_caller_id <> p_target_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only view your own profile';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_target_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'User not found';
  END IF;

  SELECT p.id, p.name, p.role, p.created_at, u.email, u.phone
  FROM public_user_profile p
  JOIN users u ON u.id = p.id
  WHERE p.id = p_target_id;
END //
DELIMITER ;

-- Admin user list (no password column).
DROP PROCEDURE IF EXISTS AdminListUsers;
DELIMITER //
CREATE PROCEDURE AdminListUsers(
  IN p_admin_id INT,
  IN p_role VARCHAR(20),
  IN p_status VARCHAR(20)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_admin_id);

  IF v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only admins can list users';
  END IF;
  IF p_role IS NOT NULL AND p_role NOT IN ('student', 'teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid role filter';
  END IF;
  IF p_status IS NOT NULL AND p_status NOT IN ('active', 'blocked') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid status filter';
  END IF;

  -- p_role / p_status NULL = no filter. Never returns the password column.
  SELECT id, name, email, role, status, created_at
  FROM users
  WHERE deleted_at IS NULL
    AND (p_role IS NULL OR role = p_role)
    AND (p_status IS NULL OR status = p_status)
  ORDER BY created_at DESC, id DESC;
END //
DELIMITER ;

-- ============================================================
-- PRE-AUTH PROCEDURES (no caller yet, so no user_id parameter)
-- Used by /api/auth only. They exist so the role accounts never need raw
-- INSERT/SELECT on `users`.
-- ============================================================

-- Public registration. The role is hard-coded to 'student' HERE, so it cannot
-- be chosen by any caller, whatever the API layer does (bug #2).
-- p_password_hash must already be a bcrypt hash (hashed in Node).
DROP PROCEDURE IF EXISTS RegisterUser;
DELIMITER //
CREATE PROCEDURE RegisterUser(
  IN p_name VARCHAR(100),
  IN p_email VARCHAR(120),
  IN p_password_hash VARCHAR(255)
)
BEGIN
  DECLARE EXIT HANDLER FOR 1062
  BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Email already registered';
  END;

  IF p_name IS NULL OR CHAR_LENGTH(TRIM(p_name)) < 2
     OR p_email IS NULL OR p_email NOT LIKE '%@%'
     OR p_password_hash IS NULL OR p_password_hash = '' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Name, valid email and password are required';
  END IF;

  INSERT INTO users (name, email, password, role)
  VALUES (TRIM(p_name), p_email, p_password_hash, 'student');

  SELECT LAST_INSERT_ID() AS id, TRIM(p_name) AS name, p_email AS email, 'student' AS role;
END //
DELIMITER ;

-- Login lookup: the bcrypt comparison has to happen in Node, so this returns
-- the hash for exactly one email. Never used for any other read.
DROP PROCEDURE IF EXISTS GetUserForLogin;
DELIMITER //
CREATE PROCEDURE GetUserForLogin(
  IN p_email VARCHAR(120)
)
BEGIN
  SELECT id, name, email, password, role, status FROM users WHERE email = p_email LIMIT 1;
END //
DELIMITER ;

-- ============================================================
-- COURSE READ PROCEDURES (replace raw SELECTs in routes/courses.js)
-- ============================================================

-- One course + its lessons (two result sets: course row, then videos).
-- p_user_id may be NULL (anonymous browsing).
--  * Non-published courses are visible only to their owner and admins;
--    everyone else gets 'Course not found' (does not reveal that it exists).
--  * video_url is returned only to the owner, admins and enrolled users, so the
--    catalog page can list lessons without leaking paid content.
DROP PROCEDURE IF EXISTS GetCourse;
DELIMITER //
CREATE PROCEDURE GetCourse(
  IN p_user_id INT,
  IN p_course_id INT
)
BEGIN
  DECLARE v_status VARCHAR(20);
  DECLARE v_owner INT;
  DECLARE v_role VARCHAR(20) DEFAULT NULL;
  DECLARE v_enrolled BOOLEAN DEFAULT FALSE;
  DECLARE v_can_watch BOOLEAN DEFAULT FALSE;

  SELECT status, instructor_id INTO v_status, v_owner FROM courses WHERE id = p_course_id;
  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course not found';
  END IF;

  IF p_user_id IS NOT NULL THEN
    SET v_role = fn_active_role(p_user_id);
    SET v_enrolled = EXISTS (SELECT 1 FROM enrollments WHERE user_id = p_user_id AND course_id = p_course_id);
  END IF;

  IF v_status <> 'published' AND (p_user_id IS NULL OR (v_owner <> p_user_id AND v_role <> 'admin')) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course not found';
  END IF;

  SET v_can_watch = (p_user_id IS NOT NULL AND (v_owner = p_user_id OR v_role = 'admin' OR v_enrolled));

  SELECT c.id, c.title, c.description, c.price, c.difficulty, c.duration_hours, c.status,
         c.category_id, cat.name AS category,
         c.instructor_id, u.name AS instructor_name,
         c.rating, c.created_at,
         v_enrolled AS is_enrolled, v_can_watch AS can_watch,
         -- Progress of the CALLING user only (p_user_id is the token user, NULL when anonymous), never of another user.
         (SELECT e.progress FROM enrollments e WHERE e.user_id = p_user_id AND e.course_id = c.id) AS progress
  FROM courses c
  JOIN users u ON u.id = c.instructor_id
  LEFT JOIN categories cat ON cat.id = c.category_id
  WHERE c.id = p_course_id;

  SELECT v.id, v.course_id, v.title,
         IF(v_can_watch, v.video_url, NULL) AS video_url,
         v.duration_min, v.lesson_order,
         -- The CALLING user's own progress on this lesson (NULL if never watched / anonymous).
         (SELECT wh.progress FROM watch_history wh WHERE wh.video_id = v.id AND wh.user_id = p_user_id) AS watched_progress
  FROM videos v
  WHERE v.course_id = p_course_id
  ORDER BY v.lesson_order, v.id;
END //
DELIMITER ;

-- The caller's own courses (teacher/admin), every status, with counts.
DROP PROCEDURE IF EXISTS ListMyCourses;
DELIMITER //
CREATE PROCEDURE ListMyCourses(
  IN p_user_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_user_id);

  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can list their courses';
  END IF;

  SELECT c.id, c.title, c.description, c.price, c.difficulty, c.status,
         c.category_id, cat.name AS category, c.rating, c.created_at,
         (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS enrolled_students,
         (SELECT COUNT(*) FROM videos v WHERE v.course_id = c.id) AS video_count
  FROM courses c
  LEFT JOIN categories cat ON cat.id = c.category_id
  WHERE c.instructor_id = p_user_id
  ORDER BY c.created_at DESC;
END //
DELIMITER ;

-- ============================================================
-- GetUserDashboard: authorization wrapper around GetStudentDashboard
-- (bug #4 IDOR, bug #16). Self or admin only. Returns GetStudentDashboard's
-- three result sets: enrollments, purchases, stats. GetStudentDashboard itself
-- is NOT granted to any role account - it has no caller check.
-- ============================================================
DROP PROCEDURE IF EXISTS GetUserDashboard;
DELIMITER //
CREATE PROCEDURE GetUserDashboard(
  IN p_caller_id INT,
  IN p_target_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_caller_id);

  IF p_caller_id <> p_target_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only view your own dashboard';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_target_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'User not found';
  END IF;

  CALL GetStudentDashboard(p_target_id);
END //
DELIMITER ;

-- ============================================================
-- Lessons (videos). Teachers manage lessons only on their own courses;
-- admins on any. Replaces the raw INSERT/DELETE in routes/videos.js.
--
-- AddVideo locks the course row (FOR UPDATE) inside a transaction, so the
-- ownership check and the "next lesson_order" calculation happen under the
-- same lock - two simultaneous adds cannot get the same lesson_order.
-- ============================================================
DROP PROCEDURE IF EXISTS AddVideo;
DELIMITER //
CREATE PROCEDURE AddVideo(
  IN p_user_id INT,
  IN p_course_id INT,
  IN p_title VARCHAR(250),
  IN p_video_url VARCHAR(500),
  IN p_duration_min INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_owner INT;
  DECLARE v_order INT;
  DECLARE v_duration INT;
  DECLARE v_status VARCHAR(20);
  DECLARE v_course_title VARCHAR(255);
  DECLARE v_video_id INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_role = fn_active_role(p_user_id);
  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can add lessons';
  END IF;

  IF p_title IS NULL OR CHAR_LENGTH(TRIM(p_title)) = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid lesson title';
  END IF;
  IF p_video_url IS NULL OR NOT (p_video_url LIKE 'http://%' OR p_video_url LIKE 'https://%') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid video URL';
  END IF;
  SET v_duration = COALESCE(p_duration_min, 10);
  IF v_duration < 0 OR v_duration > 1440 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid lesson duration';
  END IF;

  START TRANSACTION;
  SELECT instructor_id, status, title INTO v_owner, v_status, v_course_title FROM courses WHERE id = p_course_id FOR UPDATE;
  IF v_owner IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course not found';
  END IF;
  IF v_owner <> p_user_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only modify your own courses';
  END IF;

  SELECT COALESCE(MAX(lesson_order), 0) + 1 INTO v_order FROM videos WHERE course_id = p_course_id;

  INSERT INTO videos (course_id, title, video_url, duration_min, lesson_order)
  VALUES (p_course_id, TRIM(p_title), p_video_url, v_duration, v_order);
  -- Capture the id NOW: the multi-row notification INSERT below would change LAST_INSERT_ID().
  SET v_video_id = LAST_INSERT_ID();

  -- Tell enrolled students about the new lesson (drafts are invisible to students, so no notice).
  IF v_status = 'published' THEN
    INSERT INTO notifications (user_id, type, title, body)
    SELECT e.user_id, 'new_lesson', 'New lesson added',
           CONCAT(LEFT(v_course_title, 100), ': ', LEFT(TRIM(p_title), 100))
    FROM enrollments e
    WHERE e.course_id = p_course_id AND e.user_id <> p_user_id;
  END IF;

  SELECT v_video_id AS video_id, v_order AS lesson_order, v_duration AS duration_min;
  COMMIT;
END //
DELIMITER ;

DROP PROCEDURE IF EXISTS DeleteVideo;
DELIMITER //
CREATE PROCEDURE DeleteVideo(
  IN p_user_id INT,
  IN p_video_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_owner INT;
  SET v_role = fn_active_role(p_user_id);

  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can delete lessons';
  END IF;

  SELECT c.instructor_id INTO v_owner
  FROM videos v JOIN courses c ON c.id = v.course_id
  WHERE v.id = p_video_id;
  IF v_owner IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Lesson not found';
  END IF;
  IF v_owner <> p_user_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only modify your own courses';
  END IF;

  DELETE FROM videos WHERE id = p_video_id;
END //
DELIMITER ;

-- ============================================================
-- Reports (issues filed by users). The reporter is ALWAYS the caller -
-- the old route trusted a client-supplied user_id, so anyone could file
-- (or read) reports as someone else.
--   SubmitReport      any active user
--   ListUserReports   self or admin (admins triage via AdminListReports,
--                     added with routes/admin.js)
-- ============================================================
DROP PROCEDURE IF EXISTS SubmitReport;
DELIMITER //
CREATE PROCEDURE SubmitReport(
  IN p_user_id INT,
  IN p_subject VARCHAR(200),
  IN p_category VARCHAR(100),
  IN p_description TEXT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_user_id);

  IF p_subject IS NULL OR CHAR_LENGTH(TRIM(p_subject)) < 3 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid subject (at least 3 characters)';
  END IF;
  IF p_description IS NULL OR CHAR_LENGTH(TRIM(p_description)) = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid description';
  END IF;

  INSERT INTO reports (user_id, subject, category, description)
  VALUES (p_user_id, TRIM(p_subject), NULLIF(TRIM(p_category), ''), TRIM(p_description));

  SELECT LAST_INSERT_ID() AS report_id;
END //
DELIMITER ;

DROP PROCEDURE IF EXISTS ListUserReports;
DELIMITER //
CREATE PROCEDURE ListUserReports(
  IN p_caller_id INT,
  IN p_target_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_caller_id);

  IF p_caller_id <> p_target_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only view your own reports';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_target_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'User not found';
  END IF;

  SELECT id, subject, category, description, status, admin_notes, created_at, resolved_at
  FROM reports
  WHERE user_id = p_target_id
  ORDER BY created_at DESC, id DESC;
END //
DELIMITER ;

-- ============================================================
-- Admin console (routes/admin.js). Every procedure re-checks that the
-- caller is an active admin - the route guard is only the first gate.
-- ============================================================

-- Dashboard numbers, all computed here (the old route spread five results that
-- all used the key `total`, so only one number ever survived).
DROP PROCEDURE IF EXISTS AdminDashboardStats;
DELIMITER //
CREATE PROCEDURE AdminDashboardStats(
  IN p_admin_id INT
)
BEGIN
  IF fn_active_role(p_admin_id) <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only admins can view the dashboard';
  END IF;

  SELECT (SELECT COUNT(*) FROM users WHERE deleted_at IS NULL)  AS total_users,
         (SELECT COUNT(*) FROM courses)                        AS total_courses,
         (SELECT COUNT(*) FROM books)                          AS total_books,
         (SELECT COALESCE(SUM(amount), 0) FROM purchases)      AS total_revenue,
         (SELECT COUNT(DISTINCT user_id) FROM login_logs
           WHERE DATE(login_time) = CURDATE())                 AS active_today;
END //
DELIMITER ;

-- Hard-deletes a user. NOTE: FKs cascade, so a teacher's courses (and every
-- student's enrollments in them), purchases, reports etc. go with the account.
-- Guards: not yourself, and not another admin (demote first, in the DB).
-- Blocking (AdminSetUserStatus) is the reversible alternative.
DROP PROCEDURE IF EXISTS AdminDeleteUser;
DELIMITER //
CREATE PROCEDURE AdminDeleteUser(
  IN p_admin_id INT,
  IN p_target_id INT
)
BEGIN
  DECLARE v_target_role VARCHAR(20);

  IF fn_active_role(p_admin_id) <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only admins can delete users';
  END IF;

  SELECT role INTO v_target_role FROM users WHERE id = p_target_id;
  IF v_target_role IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'User not found';
  END IF;
  IF p_admin_id = p_target_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Admins cannot delete themselves';
  END IF;
  IF v_target_role = 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Admin accounts cannot be deleted here';
  END IF;

  DELETE FROM users WHERE id = p_target_id;
END //
DELIMITER ;

DROP PROCEDURE IF EXISTS AdminListLoginLogs;
DELIMITER //
CREATE PROCEDURE AdminListLoginLogs(
  IN p_admin_id INT
)
BEGIN
  IF fn_active_role(p_admin_id) <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only admins can view login logs';
  END IF;

  SELECT l.id, l.user_id, l.ip_address, l.device_info, l.login_time,
         u.name AS user_name, u.role
  FROM login_logs l
  JOIN users u ON u.id = l.user_id
  ORDER BY l.login_time DESC, l.id DESC
  LIMIT 100;
END //
DELIMITER ;

-- Report triage. p_status NULL = all.
DROP PROCEDURE IF EXISTS AdminListReports;
DELIMITER //
CREATE PROCEDURE AdminListReports(
  IN p_admin_id INT,
  IN p_status VARCHAR(20)
)
BEGIN
  IF fn_active_role(p_admin_id) <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only admins can list reports';
  END IF;
  IF p_status IS NOT NULL AND p_status NOT IN ('pending', 'in_review', 'resolved') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid status filter';
  END IF;

  SELECT r.id, r.user_id, u.name AS user_name, r.subject, r.category, r.description,
         r.status, r.admin_notes, r.created_at, r.resolved_at
  FROM reports r
  JOIN users u ON u.id = r.user_id
  WHERE p_status IS NULL OR r.status = p_status
  ORDER BY r.created_at DESC, r.id DESC;
END //
DELIMITER ;

-- p_admin_notes NULL keeps the existing notes. resolved_at is set when the
-- status becomes 'resolved' and cleared otherwise.
DROP PROCEDURE IF EXISTS AdminSetReportStatus;
DELIMITER //
CREATE PROCEDURE AdminSetReportStatus(
  IN p_admin_id INT,
  IN p_report_id INT,
  IN p_status VARCHAR(20),
  IN p_admin_notes TEXT
)
BEGIN
  DECLARE v_reporter INT;
  DECLARE v_old_status VARCHAR(20);
  DECLARE v_subject VARCHAR(200);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF fn_active_role(p_admin_id) <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only admins can update reports';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('pending', 'in_review', 'resolved') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid status';
  END IF;

  START TRANSACTION;
  SELECT user_id, status, subject INTO v_reporter, v_old_status, v_subject
  FROM reports WHERE id = p_report_id FOR UPDATE;
  IF v_reporter IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Report not found';
  END IF;

  UPDATE reports
  SET status = p_status,
      admin_notes = COALESCE(p_admin_notes, admin_notes),
      resolved_at = IF(p_status = 'resolved', NOW(), NULL)
  WHERE id = p_report_id;

  -- Only a real status change notifies the reporter (re-saving notes alone does not).
  IF v_old_status <> p_status THEN
    INSERT INTO notifications (user_id, type, title, body)
    VALUES (v_reporter, 'report_status', 'Report update',
            CONCAT('Your report "', LEFT(v_subject, 100), '" is now ', REPLACE(p_status, '_', ' '), '.'));
  END IF;
  COMMIT;
END //
DELIMITER ;

-- Adds a book to the library catalog.
DROP PROCEDURE IF EXISTS AdminAddBook;
DELIMITER //
CREATE PROCEDURE AdminAddBook(
  IN p_admin_id INT,
  IN p_title VARCHAR(250),
  IN p_author VARCHAR(150),
  IN p_isbn VARCHAR(20),
  IN p_category_id INT,
  IN p_price DECIMAL(12,2),
  IN p_stock INT
)
BEGIN
  DECLARE v_stock INT;
  DECLARE EXIT HANDLER FOR 1062
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ISBN already exists';

  IF fn_active_role(p_admin_id) <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only admins can add books';
  END IF;

  IF p_title IS NULL OR CHAR_LENGTH(TRIM(p_title)) = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid title';
  END IF;
  IF p_author IS NULL OR CHAR_LENGTH(TRIM(p_author)) = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid author';
  END IF;
  IF p_isbn IS NOT NULL AND NOT (p_isbn REGEXP '^[0-9X-]+$') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid ISBN';
  END IF;
  IF p_price IS NULL OR p_price < 0 OR p_price > 99999999 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid price';
  END IF;
  SET v_stock = COALESCE(p_stock, 10);
  IF v_stock < 0 OR v_stock > 1000000 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid stock';
  END IF;

  INSERT INTO books (title, author, isbn, category_id, price, stock)
  VALUES (TRIM(p_title), TRIM(p_author), p_isbn, p_category_id, p_price, v_stock);

  SELECT LAST_INSERT_ID() AS book_id;
END //
DELIMITER ;


-- ============================================================
-- PHASE 2/3 ADDITIONS: login audit, token refresh, application listing
-- ============================================================

-- Login audit (fills login_logs, so AdminDashboardStats.active_today and
-- AdminListLoginLogs finally have data). Called by Node only AFTER the bcrypt
-- check succeeded, so it runs on the pre-auth (student) account; it still
-- refuses ids that do not exist or are blocked.
DROP PROCEDURE IF EXISTS RecordLogin;
DELIMITER //
CREATE PROCEDURE RecordLogin(
  IN p_user_id INT,
  IN p_ip VARCHAR(64),
  IN p_device VARCHAR(500)
)
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user_id AND status = 'active') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'User not found';
  END IF;
  INSERT INTO login_logs (user_id, ip_address, device_info)
  VALUES (p_user_id, LEFT(p_ip, 45), LEFT(p_device, 255));
END //
DELIMITER ;

-- Token refresh: the CURRENT role/status comes from the database, so a blocked
-- user cannot refresh and a promotion (student -> teacher) shows up in the next
-- access token. Exactly one row, no password.
DROP PROCEDURE IF EXISTS GetUserForRefresh;
DELIMITER //
CREATE PROCEDURE GetUserForRefresh(
  IN p_user_id INT
)
BEGIN
  SELECT id, name, email, role, status, token_valid_after FROM users WHERE id = p_user_id LIMIT 1;
END //
DELIMITER ;

-- Teacher applications: an admin sees every application (optionally filtered by
-- status); anyone else sees only their own.
DROP PROCEDURE IF EXISTS ListTeacherApplications;
DELIMITER //
CREATE PROCEDURE ListTeacherApplications(
  IN p_user_id INT,
  IN p_status VARCHAR(20)
)
BEGIN
  DECLARE v_role VARCHAR(20);

  SET v_role = fn_active_role(p_user_id);
  IF p_status IS NOT NULL AND p_status NOT IN ('pending', 'approved', 'rejected') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid status filter';
  END IF;

  SELECT ta.id, ta.user_id, u.name, u.email, ta.qualification, ta.expertise_area,
         ta.status, ta.applied_at, ta.reviewed_at
  FROM teacher_applications ta
  JOIN users u ON u.id = ta.user_id
  WHERE (v_role = 'admin' OR ta.user_id = p_user_id)
    AND (p_status IS NULL OR ta.status = p_status)
  ORDER BY ta.applied_at DESC;
END //
DELIMITER ;

-- ============================================================
-- BOOK READ PROCEDURES (replace the raw SELECTs in routes/books.js)
-- Public catalog: no caller id, runs on the pre-auth (student) account.
-- ============================================================

-- NULL / empty argument = no filter. p_sort: 'price-low' | 'price-high' | 'newest'
-- | anything else = most popular first. LIKE wildcards typed by the user are
-- escaped so a search for '%' finds a literal '%'.
DROP PROCEDURE IF EXISTS ListBooks;
DELIMITER //
CREATE PROCEDURE ListBooks(
  IN p_category_id INT,
  IN p_search VARCHAR(100),
  IN p_sort VARCHAR(20)
)
BEGIN
  DECLARE v_like VARCHAR(220);
  SET v_like = NULL;
  IF p_search IS NOT NULL AND TRIM(p_search) <> '' THEN
    SET v_like = CONCAT('%', REPLACE(REPLACE(REPLACE(TRIM(p_search), '\\', '\\\\'), '%', '\\%'), '_', '\\_'), '%');
  END IF;

  SELECT b.id, b.title, b.author, b.isbn, b.category_id, b.price, b.stock,
         b.popularity, b.published_date, b.description
  FROM books b
  WHERE (p_category_id IS NULL OR b.category_id = p_category_id)
    AND (v_like IS NULL OR b.title LIKE v_like OR b.author LIKE v_like OR b.isbn LIKE v_like)
  ORDER BY
    CASE WHEN p_sort = 'price-low'  THEN b.price END ASC,
    CASE WHEN p_sort = 'price-high' THEN b.price END DESC,
    CASE WHEN p_sort = 'newest'     THEN b.published_date END DESC,
    b.popularity DESC, b.id ASC;
END //
DELIMITER ;

DROP PROCEDURE IF EXISTS GetBook;
DELIMITER //
CREATE PROCEDURE GetBook(
  IN p_book_id INT
)
BEGIN
  SELECT id, title, author, isbn, category_id, price, stock, popularity, published_date, description
  FROM books WHERE id = p_book_id;
END //
DELIMITER ;

-- ============================================================
-- Wallet (Phase 5). See "Wallet design" in docs/EDUMATRIX_AGENT_CONTEXT.md.
-- ============================================================

-- GetMyWallet: the caller's own balance + last 50 transactions. Teachers and admins only;
-- the wallet is looked up by the caller's id, never by a client-supplied one. A teacher
-- with no sales yet has no wallet row, so the totals come back as 0.00 rather than empty.
-- payment_ref is deliberately not returned.
DROP PROCEDURE IF EXISTS GetMyWallet;
DELIMITER //
CREATE PROCEDURE GetMyWallet(
  IN p_user_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_user_id);

  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can view a wallet';
  END IF;

  SELECT COALESCE(w.balance, 0.00)         AS balance,
         COALESCE(w.total_earned, 0.00)    AS total_earned,
         COALESCE(w.total_withdrawn, 0.00) AS total_withdrawn
  FROM (SELECT 1 AS one) d
  LEFT JOIN wallet w ON w.user_id = p_user_id;

  SELECT t.id, t.amount, t.type, t.description, t.created_at
  FROM transactions t
  JOIN wallet w ON w.id = t.wallet_id
  WHERE w.user_id = p_user_id
  ORDER BY t.created_at DESC, t.id DESC
  LIMIT 50;
END //
DELIMITER ;

-- CreditTeacherForSale: pays the course's instructor for one CONFIRMED payment.
-- NOT granted to any role account and NOT callable from a route: only the future
-- payment-confirmation path (Phase 5 bKash/Nagad webhook, connecting as a trusted
-- account) may run it. EnrollInCourse / PurchaseBook must never call it.
-- Idempotent: the wallet row is locked FOR UPDATE and payment_ref is UNIQUE, so a retried
-- webhook credits nothing the second time (returns credited = 0).
-- The platform keeps v_fee_rate of the amount (20%); the instructor gets the rest.
DROP PROCEDURE IF EXISTS CreditTeacherForSale;
DELIMITER //
CREATE PROCEDURE CreditTeacherForSale(
  IN p_payment_ref VARCHAR(100),
  IN p_course_id INT,
  IN p_amount DECIMAL(10,2)
)
BEGIN
  DECLARE v_fee_rate DECIMAL(4,2) DEFAULT 0.20;
  DECLARE v_ref VARCHAR(100);
  DECLARE v_instructor INT;
  DECLARE v_title VARCHAR(255);
  DECLARE v_wallet_id INT;
  DECLARE v_credit DECIMAL(12,2);
  DECLARE v_seen INT DEFAULT 0;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_ref = TRIM(p_payment_ref);
  IF v_ref IS NULL OR CHAR_LENGTH(v_ref) = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid payment reference';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid amount';
  END IF;

  SELECT instructor_id, title INTO v_instructor, v_title FROM courses WHERE id = p_course_id;
  IF v_instructor IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course not found';
  END IF;

  SET v_credit = ROUND(p_amount * (1 - v_fee_rate), 2);

  START TRANSACTION;
  INSERT INTO wallet (user_id) VALUES (v_instructor)
  ON DUPLICATE KEY UPDATE user_id = user_id;
  SELECT id INTO v_wallet_id FROM wallet WHERE user_id = v_instructor FOR UPDATE;

  SELECT COUNT(*) INTO v_seen FROM transactions WHERE payment_ref = v_ref;
  IF v_seen = 0 THEN
    INSERT INTO transactions (wallet_id, amount, type, description, payment_ref)
    VALUES (v_wallet_id, v_credit, 'credit', CONCAT('Sale: ', LEFT(v_title, 100)), v_ref);
    UPDATE wallet
    SET balance = balance + v_credit, total_earned = total_earned + v_credit
    WHERE id = v_wallet_id;
  END IF;
  COMMIT;

  SELECT (v_seen = 0) AS credited, v_credit AS amount;
END //
DELIMITER ;

-- ============================================================
-- Notifications inbox + device tokens (Phase 5). Every procedure acts on the CALLER's
-- rows only (p_user_id comes from the verified token), so there is no id to tamper with.
-- ============================================================
DROP PROCEDURE IF EXISTS ListMyNotifications;
DELIMITER //
CREATE PROCEDURE ListMyNotifications(
  IN p_user_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_user_id);

  SELECT n.id, n.type, n.title, n.body, n.is_read, n.created_at
  FROM notifications n
  WHERE n.user_id = p_user_id
  ORDER BY n.created_at DESC, n.id DESC
  LIMIT 50;

  SELECT COUNT(*) AS unread FROM notifications WHERE user_id = p_user_id AND is_read = FALSE;
END //
DELIMITER ;

-- p_notification_id NULL = mark all of the caller's notifications read.
DROP PROCEDURE IF EXISTS MarkNotificationsRead;
DELIMITER //
CREATE PROCEDURE MarkNotificationsRead(
  IN p_user_id INT,
  IN p_notification_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_user_id);

  IF p_notification_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM notifications WHERE id = p_notification_id AND user_id = p_user_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Notification not found';
  END IF;

  UPDATE notifications SET is_read = TRUE
  WHERE user_id = p_user_id AND is_read = FALSE
    AND (p_notification_id IS NULL OR id = p_notification_id);
END //
DELIMITER ;

-- A device token belongs to whoever registered it last (a shared phone changes hands).
DROP PROCEDURE IF EXISTS RegisterDeviceToken;
DELIMITER //
CREATE PROCEDURE RegisterDeviceToken(
  IN p_user_id INT,
  IN p_token VARCHAR(255),
  IN p_platform VARCHAR(20)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_user_id);

  IF p_token IS NULL OR CHAR_LENGTH(TRIM(p_token)) < 20 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid device token';
  END IF;

  INSERT INTO device_tokens (user_id, token, platform)
  VALUES (p_user_id, TRIM(p_token), COALESCE(NULLIF(TRIM(p_platform), ''), 'android'))
  ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), platform = VALUES(platform);
END //
DELIMITER ;

-- Called on logout so the next person on this phone does not receive the previous user's pushes.
DROP PROCEDURE IF EXISTS UnregisterDeviceToken;
DELIMITER //
CREATE PROCEDURE UnregisterDeviceToken(
  IN p_user_id INT,
  IN p_token VARCHAR(255)
)
BEGIN
  DELETE FROM device_tokens WHERE user_id = p_user_id AND token = TRIM(p_token);
END //
DELIMITER ;

-- ============================================================
-- Certificates (Phase 5)
-- ============================================================
-- GetMyCertificate: issues (once) and returns the caller's certificate for a course they
-- COMPLETED. enrollments.completed is stamped once by the trigger and never cleared, so a
-- certificate stays valid if the teacher adds lessons later. Idempotent: the second call
-- returns the same code (UNIQUE enrollment_id).
DROP PROCEDURE IF EXISTS GetMyCertificate;
DELIMITER //
CREATE PROCEDURE GetMyCertificate(
  IN p_user_id INT,
  IN p_course_id INT,
  IN p_code VARCHAR(20)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_enrollment INT;
  DECLARE v_completed BOOLEAN;
  SET v_role = fn_active_role(p_user_id);

  SELECT id, completed INTO v_enrollment, v_completed
  FROM enrollments WHERE user_id = p_user_id AND course_id = p_course_id;

  IF v_enrollment IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You must be enrolled in this course';
  END IF;
  IF v_completed IS NULL OR v_completed = FALSE THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course not completed yet';
  END IF;

  -- The code is generated by the API with crypto.randomBytes (MariaDB 10.4 has no SQL
  -- RANDOM_BYTES). It is only used when this is the FIRST issue; a repeat call keeps the old one.
  IF p_code IS NULL OR p_code COLLATE utf8mb4_bin NOT REGEXP '^EDU-[0-9A-F]{12}$' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid certificate code';
  END IF;

  INSERT INTO certificates (enrollment_id, code)
  VALUES (v_enrollment, p_code)
  ON DUPLICATE KEY UPDATE enrollment_id = enrollment_id;

  SELECT c.code, u.name AS student_name, co.title AS course_title, i.name AS instructor_name,
         e.completed_at, c.issued_at
  FROM certificates c
  JOIN enrollments e ON e.id = c.enrollment_id
  JOIN users u ON u.id = e.user_id
  JOIN courses co ON co.id = e.course_id
  JOIN users i ON i.id = co.instructor_id
  WHERE c.enrollment_id = v_enrollment;
END //
DELIMITER ;

-- VerifyCertificate: PUBLIC (no caller; runs on the student account like login). Anyone holding
-- a code can check it - the code is the secret.
DROP PROCEDURE IF EXISTS VerifyCertificate;
DELIMITER //
CREATE PROCEDURE VerifyCertificate(
  IN p_code VARCHAR(20)
)
BEGIN
  IF p_code IS NULL OR NOT EXISTS (SELECT 1 FROM certificates WHERE code = UPPER(TRIM(p_code))) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Certificate not found';
  END IF;

  SELECT c.code, u.name AS student_name, co.title AS course_title, i.name AS instructor_name,
         e.completed_at, c.issued_at
  FROM certificates c
  JOIN enrollments e ON e.id = c.enrollment_id
  JOIN users u ON u.id = e.user_id
  JOIN courses co ON co.id = e.course_id
  JOIN users i ON i.id = co.instructor_id
  WHERE c.code = UPPER(TRIM(p_code));
END //
DELIMITER ;

-- ============================================================
-- Push delivery (Phase 5, cycle 9). These three procedures are called ONLY by the background
-- dispatcher (backend/services/push.js) on the dedicated edumatrix_push account. There is no
-- caller id (it is a system job, not a user action) and they are granted to NO role account, so
-- a student/teacher/admin connection cannot read anyone's device tokens.
-- ============================================================

-- PushListPending: ids of notifications nobody has pushed yet, oldest first. Anything older than
-- an hour is marked handled instead (a "new lesson" push that arrives hours late is noise, and this
-- also keeps rows created before push was switched on from being blasted out on first start).
DROP PROCEDURE IF EXISTS PushListPending;
DELIMITER //
CREATE PROCEDURE PushListPending(
  IN p_limit INT
)
BEGIN
  DECLARE v_limit INT;
  SET v_limit = LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);

  UPDATE notifications SET pushed_at = NOW()
  WHERE pushed_at IS NULL AND created_at < NOW() - INTERVAL 1 HOUR;

  SELECT id FROM notifications
  WHERE pushed_at IS NULL
  ORDER BY id
  LIMIT v_limit;
END //
DELIMITER ;

-- PushClaim: atomically claims ONE notification (pushed_at NULL -> NOW()), so two dispatchers -
-- or a slow tick overlapping the next - can never both send it. Returns two result sets:
--   1) the notification (empty when it was already claimed)
--   2) the device tokens of its recipient (empty when claimed by someone else; blocked users get none)
-- Claim-before-send means a crash mid-send loses that push (at-most-once); the inbox still has it.
DROP PROCEDURE IF EXISTS PushClaim;
DELIMITER //
CREATE PROCEDURE PushClaim(
  IN p_notification_id INT
)
BEGIN
  DECLARE v_claimed INT DEFAULT 0;

  UPDATE notifications SET pushed_at = NOW()
  WHERE id = p_notification_id AND pushed_at IS NULL;
  SET v_claimed = ROW_COUNT();

  IF v_claimed = 1 THEN
    SELECT n.id, n.user_id, n.type, n.title, n.body
    FROM notifications n
    WHERE n.id = p_notification_id;

    SELECT d.token
    FROM notifications n
    JOIN device_tokens d ON d.user_id = n.user_id
    JOIN users u ON u.id = n.user_id AND u.status = 'active'
    WHERE n.id = p_notification_id;
  ELSE
    SELECT n.id, n.user_id, n.type, n.title, n.body FROM notifications n WHERE 1 = 0;
    SELECT d.token FROM device_tokens d WHERE 1 = 0;
  END IF;
END //
DELIMITER ;

-- PushRemoveToken: FCM said the token is dead (app uninstalled / token rotated).
DROP PROCEDURE IF EXISTS PushRemoveToken;
DELIMITER //
CREATE PROCEDURE PushRemoveToken(
  IN p_token VARCHAR(255)
)
BEGIN
  DELETE FROM device_tokens WHERE token = p_token;
END //
DELIMITER ;

SELECT 'Stored procedures created successfully!' AS status;
