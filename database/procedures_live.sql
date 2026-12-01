-- ============================================================
-- Edumatrix - Live class procedures (Phase 8)
-- Same rules as the rest of procedures.sql (ADR-002/003): every procedure takes the caller's
-- user id first, decides allow/deny itself with SIGNAL SQLSTATE '45000', and the role accounts
-- only get EXECUTE (see roles_and_grants.sql).
--
-- Who may do what
--   Schedule / Update / Cancel / Start / End   the course owner, or an admin
--   JoinLiveClass                              owner/admin, or a student ENROLLED in the course
--   ListCourseLiveClasses / ListMyLiveClasses  any signed-in user (join_url only for owner/admin)
--   GetLiveClassAttendance                     owner or admin
--   PushLiveTick                               background job only (the edumatrix_push account)
--
-- All times are UTC. Procedures accept DATETIME (UTC) and return ISO-8601 strings ending in "Z".
-- ============================================================

USE edumatrix;

-- ------------------------------------------------------------
-- Clock-derived status, so a class that nobody started/ended is reported correctly even when the
-- background job is not running:
--   scheduled but already over              -> 'missed'
--   live for more than 3 h past its end     -> 'ended' (the teacher forgot to press End)
-- ------------------------------------------------------------
DROP FUNCTION IF EXISTS fn_live_status;
DELIMITER //
CREATE FUNCTION fn_live_status(p_status VARCHAR(20), p_starts DATETIME, p_ends DATETIME)
RETURNS VARCHAR(20)
NO SQL
BEGIN
  IF p_status = 'scheduled' AND UTC_TIMESTAMP() > p_ends THEN
    RETURN 'missed';
  END IF;
  IF p_status = 'live' AND UTC_TIMESTAMP() > p_ends + INTERVAL 3 HOUR THEN
    RETURN 'ended';
  END IF;
  RETURN p_status;
END //
DELIMITER ;

-- 1 while students may open the join link: from 10 minutes before the start until the end of a
-- scheduled class, or for as long as a started class is live.
DROP FUNCTION IF EXISTS fn_live_joinable;
DELIMITER //
CREATE FUNCTION fn_live_joinable(p_status VARCHAR(20), p_starts DATETIME, p_ends DATETIME)
RETURNS TINYINT
NO SQL
BEGIN
  DECLARE v_eff VARCHAR(20);
  SET v_eff = fn_live_status(p_status, p_starts, p_ends);
  IF v_eff = 'live' THEN
    RETURN 1;
  END IF;
  IF v_eff = 'scheduled' AND UTC_TIMESTAMP() >= p_starts - INTERVAL 10 MINUTE THEN
    RETURN 1;
  END IF;
  RETURN 0;
END //
DELIMITER ;

-- Human-readable Bangladesh time (UTC+6, no daylight saving) for notification text, e.g.
-- "12 Oct, 8:00 PM". CONVERT_TZ with a numeric offset needs no time-zone tables.
DROP FUNCTION IF EXISTS fn_live_local;
DELIMITER //
CREATE FUNCTION fn_live_local(p_dt DATETIME)
RETURNS VARCHAR(40)
NO SQL
BEGIN
  RETURN DATE_FORMAT(CONVERT_TZ(p_dt, '+00:00', '+06:00'), '%e %b, %l:%i %p');
END //
DELIMITER ;

-- ------------------------------------------------------------
-- ScheduleLiveClass: owner/admin. The class belongs to the course OWNER (an admin scheduling on
-- someone's behalf does not take over the teacher's calendar). Enrolled students are notified
-- when the course is published.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS ScheduleLiveClass;
DELIMITER //
CREATE PROCEDURE ScheduleLiveClass(
  IN p_user_id INT,
  IN p_course_id INT,
  IN p_title VARCHAR(200),
  IN p_description TEXT,
  IN p_starts_at DATETIME,
  IN p_duration_min INT,
  IN p_join_url VARCHAR(500)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_owner INT;
  DECLARE v_course_status VARCHAR(20);
  DECLARE v_course_title VARCHAR(255);
  DECLARE v_now DATETIME;
  DECLARE v_ends DATETIME;
  DECLARE v_id INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_role = fn_active_role(p_user_id);
  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can schedule live classes';
  END IF;

  IF p_title IS NULL OR CHAR_LENGTH(TRIM(p_title)) < 3 OR CHAR_LENGTH(p_title) > 200 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid live class title';
  END IF;
  IF p_description IS NOT NULL AND CHAR_LENGTH(p_description) > 5000 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Description is too long';
  END IF;
  IF p_join_url IS NULL OR p_join_url NOT LIKE 'https://%' OR CHAR_LENGTH(p_join_url) > 500 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid join link: it must start with https://';
  END IF;
  IF p_duration_min IS NULL OR p_duration_min < 5 OR p_duration_min > 480 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Duration must be between 5 and 480 minutes';
  END IF;
  IF p_starts_at IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Start time is required';
  END IF;

  SET v_now = UTC_TIMESTAMP();
  IF p_starts_at < v_now - INTERVAL 5 MINUTE THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Start time must be in the future';
  END IF;
  IF p_starts_at > v_now + INTERVAL 365 DAY THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Start time is too far ahead (1 year at most)';
  END IF;
  SET v_ends = p_starts_at + INTERVAL p_duration_min MINUTE;

  START TRANSACTION;
  SELECT instructor_id, status, title INTO v_owner, v_course_status, v_course_title
  FROM courses WHERE id = p_course_id FOR UPDATE;
  IF v_owner IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course not found';
  END IF;
  IF v_owner <> p_user_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only modify your own courses';
  END IF;
  IF v_course_status = 'archived' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course is archived';
  END IF;

  IF EXISTS (SELECT 1 FROM live_classes
             WHERE teacher_id = v_owner AND status IN ('scheduled', 'live')
               AND starts_at < v_ends AND ends_at > p_starts_at) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You already have a live class at that time';
  END IF;
  IF (SELECT COUNT(*) FROM live_classes
      WHERE teacher_id = v_owner AND status = 'scheduled' AND ends_at > v_now) >= 50 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Too many upcoming live classes - cancel or finish some first';
  END IF;

  INSERT INTO live_classes (course_id, teacher_id, title, description, starts_at, duration_min, ends_at,
                            join_url, status, created_at, updated_at)
  VALUES (p_course_id, v_owner, TRIM(p_title), NULLIF(TRIM(p_description), ''), p_starts_at, p_duration_min, v_ends,
          p_join_url, 'scheduled', v_now, v_now);
  SET v_id = LAST_INSERT_ID();

  IF v_course_status = 'published' THEN
    INSERT INTO notifications (user_id, type, title, body)
    SELECT e.user_id, 'live_scheduled', 'New live class',
           LEFT(CONCAT(LEFT(v_course_title, 80), ': ', LEFT(TRIM(p_title), 80), ' - ', fn_live_local(p_starts_at)), 255)
    FROM enrollments e
    JOIN users u ON u.id = e.user_id AND u.status = 'active'
    WHERE e.course_id = p_course_id AND e.user_id <> p_user_id;
  END IF;

  SELECT v_id AS id,
         'scheduled' AS status,
         DATE_FORMAT(p_starts_at, '%Y-%m-%dT%H:%i:%sZ') AS starts_at,
         DATE_FORMAT(v_ends, '%Y-%m-%dT%H:%i:%sZ') AS ends_at;
  COMMIT;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- UpdateLiveClass: owner/admin, only while still scheduled. NULL argument = leave unchanged
-- (an empty description clears it). Changing the time notifies students and re-arms the reminder.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS UpdateLiveClass;
DELIMITER //
CREATE PROCEDURE UpdateLiveClass(
  IN p_user_id INT,
  IN p_class_id INT,
  IN p_title VARCHAR(200),
  IN p_description TEXT,
  IN p_starts_at DATETIME,
  IN p_duration_min INT,
  IN p_join_url VARCHAR(500)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_teacher INT;
  DECLARE v_course INT;
  DECLARE v_status VARCHAR(20);
  DECLARE v_title VARCHAR(200);
  DECLARE v_desc TEXT;
  DECLARE v_starts DATETIME;
  DECLARE v_old_starts DATETIME;
  DECLARE v_old_ends DATETIME;
  DECLARE v_duration INT;
  DECLARE v_url VARCHAR(500);
  DECLARE v_ends DATETIME;
  DECLARE v_now DATETIME;
  DECLARE v_course_status VARCHAR(20);
  DECLARE v_course_title VARCHAR(255);
  DECLARE v_time_changed TINYINT DEFAULT 0;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_role = fn_active_role(p_user_id);
  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can edit live classes';
  END IF;

  START TRANSACTION;
  SELECT teacher_id, course_id, status, title, description, starts_at, duration_min, join_url, ends_at
    INTO v_teacher, v_course, v_status, v_title, v_desc, v_old_starts, v_duration, v_url, v_old_ends
  FROM live_classes WHERE id = p_class_id FOR UPDATE;
  IF v_teacher IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Live class not found';
  END IF;
  IF v_teacher <> p_user_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only modify your own live classes';
  END IF;
  IF fn_live_status(v_status, v_old_starts, v_old_ends) <> 'scheduled' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This live class is no longer scheduled and can not be edited';
  END IF;

  SET v_now = UTC_TIMESTAMP();
  SET v_starts = v_old_starts;

  IF p_title IS NOT NULL THEN
    IF CHAR_LENGTH(TRIM(p_title)) < 3 OR CHAR_LENGTH(p_title) > 200 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid live class title';
    END IF;
    SET v_title = TRIM(p_title);
  END IF;
  IF p_description IS NOT NULL THEN
    IF CHAR_LENGTH(p_description) > 5000 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Description is too long';
    END IF;
    SET v_desc = NULLIF(TRIM(p_description), '');
  END IF;
  IF p_join_url IS NOT NULL THEN
    IF p_join_url NOT LIKE 'https://%' OR CHAR_LENGTH(p_join_url) > 500 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid join link: it must start with https://';
    END IF;
    SET v_url = p_join_url;
  END IF;
  IF p_duration_min IS NOT NULL THEN
    IF p_duration_min < 5 OR p_duration_min > 480 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Duration must be between 5 and 480 minutes';
    END IF;
    IF p_duration_min <> v_duration THEN
      SET v_time_changed = 1;
    END IF;
    SET v_duration = p_duration_min;
  END IF;
  IF p_starts_at IS NOT NULL AND p_starts_at <> v_old_starts THEN
    IF p_starts_at < v_now - INTERVAL 5 MINUTE THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Start time must be in the future';
    END IF;
    IF p_starts_at > v_now + INTERVAL 365 DAY THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Start time is too far ahead (1 year at most)';
    END IF;
    SET v_starts = p_starts_at;
    SET v_time_changed = 1;
  END IF;
  SET v_ends = v_starts + INTERVAL v_duration MINUTE;

  IF EXISTS (SELECT 1 FROM live_classes
             WHERE teacher_id = v_teacher AND id <> p_class_id AND status IN ('scheduled', 'live')
               AND starts_at < v_ends AND ends_at > v_starts) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You already have a live class at that time';
  END IF;

  UPDATE live_classes
  SET title = v_title, description = v_desc, starts_at = v_starts, duration_min = v_duration,
      ends_at = v_ends, join_url = v_url, updated_at = v_now,
      reminder_sent = IF(v_time_changed = 1, 0, reminder_sent)
  WHERE id = p_class_id;

  IF v_time_changed = 1 THEN
    SELECT status, title INTO v_course_status, v_course_title FROM courses WHERE id = v_course;
    IF v_course_status = 'published' THEN
      INSERT INTO notifications (user_id, type, title, body)
      SELECT e.user_id, 'live_updated', 'Live class rescheduled',
             LEFT(CONCAT(LEFT(v_course_title, 80), ': ', LEFT(v_title, 80), ' - now ', fn_live_local(v_starts)), 255)
      FROM enrollments e
      JOIN users u ON u.id = e.user_id AND u.status = 'active'
      WHERE e.course_id = v_course AND e.user_id <> p_user_id;
    END IF;
  END IF;

  SELECT p_class_id AS id,
         'scheduled' AS status,
         DATE_FORMAT(v_starts, '%Y-%m-%dT%H:%i:%sZ') AS starts_at,
         DATE_FORMAT(v_ends, '%Y-%m-%dT%H:%i:%sZ') AS ends_at;
  COMMIT;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- CancelLiveClass: owner/admin, while the class is scheduled or live.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS CancelLiveClass;
DELIMITER //
CREATE PROCEDURE CancelLiveClass(
  IN p_user_id INT,
  IN p_class_id INT,
  IN p_reason VARCHAR(255)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_teacher INT;
  DECLARE v_course INT;
  DECLARE v_status VARCHAR(20);
  DECLARE v_title VARCHAR(200);
  DECLARE v_starts DATETIME;
  DECLARE v_ends DATETIME;
  DECLARE v_course_status VARCHAR(20);
  DECLARE v_course_title VARCHAR(255);
  DECLARE v_reason VARCHAR(255);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_role = fn_active_role(p_user_id);
  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can cancel live classes';
  END IF;
  SET v_reason = NULLIF(LEFT(TRIM(COALESCE(p_reason, '')), 255), '');

  START TRANSACTION;
  SELECT teacher_id, course_id, status, title, starts_at, ends_at
    INTO v_teacher, v_course, v_status, v_title, v_starts, v_ends
  FROM live_classes WHERE id = p_class_id FOR UPDATE;
  IF v_teacher IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Live class not found';
  END IF;
  IF v_teacher <> p_user_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only modify your own live classes';
  END IF;
  IF v_status = 'cancelled' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Live class is already cancelled';
  END IF;
  IF fn_live_status(v_status, v_starts, v_ends) NOT IN ('scheduled', 'live') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This live class is already over';
  END IF;

  UPDATE live_classes
  SET status = 'cancelled', cancel_reason = v_reason, updated_at = UTC_TIMESTAMP()
  WHERE id = p_class_id;

  SELECT status, title INTO v_course_status, v_course_title FROM courses WHERE id = v_course;
  IF v_course_status = 'published' THEN
    INSERT INTO notifications (user_id, type, title, body)
    SELECT e.user_id, 'live_cancelled', 'Live class cancelled',
           LEFT(CONCAT(LEFT(v_course_title, 80), ': ', LEFT(v_title, 80), ' (', fn_live_local(v_starts), ') was cancelled',
                       IF(v_reason IS NULL, '', CONCAT('. ', LEFT(v_reason, 60)))), 255)
    FROM enrollments e
    JOIN users u ON u.id = e.user_id AND u.status = 'active'
    WHERE e.course_id = v_course AND e.user_id <> p_user_id;
  END IF;

  SELECT p_class_id AS id, 'cancelled' AS status;
  COMMIT;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- StartLiveClass: owner/admin. Allowed from 15 minutes before the scheduled start until the end.
-- Notifies enrolled students ("Live now") and returns the join link for the teacher.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS StartLiveClass;
DELIMITER //
CREATE PROCEDURE StartLiveClass(
  IN p_user_id INT,
  IN p_class_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_teacher INT;
  DECLARE v_course INT;
  DECLARE v_status VARCHAR(20);
  DECLARE v_title VARCHAR(200);
  DECLARE v_url VARCHAR(500);
  DECLARE v_starts DATETIME;
  DECLARE v_ends DATETIME;
  DECLARE v_eff VARCHAR(20);
  DECLARE v_course_status VARCHAR(20);
  DECLARE v_course_title VARCHAR(255);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_role = fn_active_role(p_user_id);
  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can start live classes';
  END IF;

  START TRANSACTION;
  SELECT teacher_id, course_id, status, title, join_url, starts_at, ends_at
    INTO v_teacher, v_course, v_status, v_title, v_url, v_starts, v_ends
  FROM live_classes WHERE id = p_class_id FOR UPDATE;
  IF v_teacher IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Live class not found';
  END IF;
  IF v_teacher <> p_user_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only modify your own live classes';
  END IF;

  SET v_eff = fn_live_status(v_status, v_starts, v_ends);
  IF v_eff = 'live' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Live class is already live';
  END IF;
  IF v_eff = 'cancelled' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This live class was cancelled';
  END IF;
  IF v_eff <> 'scheduled' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This live class is over';
  END IF;
  IF UTC_TIMESTAMP() < v_starts - INTERVAL 15 MINUTE THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Too early to start: you can start 15 minutes before the scheduled time';
  END IF;

  UPDATE live_classes
  SET status = 'live', started_at = UTC_TIMESTAMP(), updated_at = UTC_TIMESTAMP()
  WHERE id = p_class_id;

  SELECT status, title INTO v_course_status, v_course_title FROM courses WHERE id = v_course;
  IF v_course_status = 'published' THEN
    INSERT INTO notifications (user_id, type, title, body)
    SELECT e.user_id, 'live_started', 'Live now',
           LEFT(CONCAT(LEFT(v_course_title, 100), ': ', LEFT(v_title, 100), ' has started - tap to join'), 255)
    FROM enrollments e
    JOIN users u ON u.id = e.user_id AND u.status = 'active'
    WHERE e.course_id = v_course AND e.user_id <> p_user_id;
  END IF;

  SELECT p_class_id AS id, 'live' AS status, v_url AS join_url;
  COMMIT;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- EndLiveClass: owner/admin. live -> ended.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS EndLiveClass;
DELIMITER //
CREATE PROCEDURE EndLiveClass(
  IN p_user_id INT,
  IN p_class_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_teacher INT;
  DECLARE v_status VARCHAR(20);
  DECLARE v_attended INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_role = fn_active_role(p_user_id);
  IF v_role NOT IN ('teacher', 'admin') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only teachers can end live classes';
  END IF;

  START TRANSACTION;
  SELECT teacher_id, status INTO v_teacher, v_status FROM live_classes WHERE id = p_class_id FOR UPDATE;
  IF v_teacher IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Live class not found';
  END IF;
  IF v_teacher <> p_user_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only modify your own live classes';
  END IF;
  IF v_status <> 'live' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This live class is not running, so there is nothing to end';
  END IF;

  UPDATE live_classes
  SET status = 'ended', ended_at = UTC_TIMESTAMP(), updated_at = UTC_TIMESTAMP()
  WHERE id = p_class_id;

  SELECT COUNT(*) INTO v_attended FROM live_class_attendance WHERE live_class_id = p_class_id;
  SELECT p_class_id AS id, 'ended' AS status, v_attended AS attendees;
  COMMIT;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- JoinLiveClass: returns the join link and records attendance.
--   owner/admin   any time the class is scheduled or live (not counted as attendance)
--   student       must be ENROLLED in a PUBLISHED course, and the join window must be open
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS JoinLiveClass;
DELIMITER //
CREATE PROCEDURE JoinLiveClass(
  IN p_user_id INT,
  IN p_class_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_teacher INT;
  DECLARE v_course INT;
  DECLARE v_status VARCHAR(20);
  DECLARE v_title VARCHAR(200);
  DECLARE v_url VARCHAR(500);
  DECLARE v_starts DATETIME;
  DECLARE v_ends DATETIME;
  DECLARE v_eff VARCHAR(20);
  DECLARE v_course_status VARCHAR(20);
  DECLARE v_privileged TINYINT DEFAULT 0;
  DECLARE v_now DATETIME;

  SET v_role = fn_active_role(p_user_id);

  SELECT teacher_id, course_id, status, title, join_url, starts_at, ends_at
    INTO v_teacher, v_course, v_status, v_title, v_url, v_starts, v_ends
  FROM live_classes WHERE id = p_class_id;
  IF v_teacher IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Live class not found';
  END IF;
  SELECT status INTO v_course_status FROM courses WHERE id = v_course;

  IF v_teacher = p_user_id OR v_role = 'admin' THEN
    SET v_privileged = 1;
  ELSE
    -- Drafts/archived courses do not exist for students (same rule as GetCourse).
    IF v_course_status <> 'published' THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Live class not found';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM enrollments WHERE user_id = p_user_id AND course_id = v_course) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only join live classes of courses you are enrolled in';
    END IF;
  END IF;

  SET v_eff = fn_live_status(v_status, v_starts, v_ends);
  IF v_eff = 'cancelled' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This live class was cancelled';
  END IF;
  IF v_eff NOT IN ('scheduled', 'live') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This live class is over';
  END IF;
  IF v_privileged = 0 AND fn_live_joinable(v_status, v_starts, v_ends) = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This class is not open yet: you can join 10 minutes before it starts';
  END IF;

  IF v_privileged = 0 THEN
    SET v_now = UTC_TIMESTAMP();
    INSERT INTO live_class_attendance (live_class_id, user_id, first_joined_at, last_joined_at, join_count)
    VALUES (p_class_id, p_user_id, v_now, v_now, 1)
    ON DUPLICATE KEY UPDATE last_joined_at = v_now, join_count = join_count + 1;
  END IF;

  SELECT p_class_id AS id, v_title AS title, v_url AS join_url, v_eff AS status,
         DATE_FORMAT(v_starts, '%Y-%m-%dT%H:%i:%sZ') AS starts_at,
         DATE_FORMAT(v_ends, '%Y-%m-%dT%H:%i:%sZ') AS ends_at;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- ListCourseLiveClasses: classes of one course (from 14 days ago onwards), oldest first.
-- Anyone signed in sees the schedule of a PUBLISHED course (it advertises the course); only the
-- owner/admin see join_url and attendee counts. can_join is 1 only for an enrolled student (or
-- owner/admin) while the join window is open.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS ListCourseLiveClasses;
DELIMITER //
CREATE PROCEDURE ListCourseLiveClasses(
  IN p_user_id INT,
  IN p_course_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_owner INT;
  DECLARE v_course_status VARCHAR(20);
  DECLARE v_privileged TINYINT DEFAULT 0;
  DECLARE v_enrolled TINYINT DEFAULT 0;

  SET v_role = fn_active_role(p_user_id);
  SELECT instructor_id, status INTO v_owner, v_course_status FROM courses WHERE id = p_course_id;
  IF v_owner IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course not found';
  END IF;
  IF v_owner = p_user_id OR v_role = 'admin' THEN
    SET v_privileged = 1;
  ELSEIF v_course_status <> 'published' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Course not found';
  END IF;
  IF EXISTS (SELECT 1 FROM enrollments WHERE user_id = p_user_id AND course_id = p_course_id) THEN
    SET v_enrolled = 1;
  END IF;

  SELECT lc.id, lc.course_id, lc.title, lc.description,
         DATE_FORMAT(lc.starts_at, '%Y-%m-%dT%H:%i:%sZ') AS starts_at,
         DATE_FORMAT(lc.ends_at, '%Y-%m-%dT%H:%i:%sZ') AS ends_at,
         lc.duration_min,
         fn_live_status(lc.status, lc.starts_at, lc.ends_at) AS status,
         IF((v_privileged = 1 OR v_enrolled = 1) AND fn_live_joinable(lc.status, lc.starts_at, lc.ends_at) = 1, 1, 0) AS can_join,
         IF(v_privileged = 1, lc.join_url, NULL) AS join_url,
         lc.cancel_reason,
         IF(v_privileged = 1, (SELECT COUNT(*) FROM live_class_attendance a WHERE a.live_class_id = lc.id), NULL) AS attendees
  FROM live_classes lc
  WHERE lc.course_id = p_course_id
    AND lc.ends_at > UTC_TIMESTAMP() - INTERVAL 14 DAY
  ORDER BY lc.starts_at ASC, lc.id ASC
  LIMIT 200;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- ListMyLiveClasses: p_range 'upcoming' (default: scheduled/live, soonest first) or 'past'
-- (ended/cancelled/missed in the last 60 days, newest first).
--   student/teacher  classes of courses they are enrolled in (published) + classes they teach
--   admin            every class
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS ListMyLiveClasses;
DELIMITER //
CREATE PROCEDURE ListMyLiveClasses(
  IN p_user_id INT,
  IN p_range VARCHAR(20)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_user_id);
  SET p_range = COALESCE(NULLIF(TRIM(p_range), ''), 'upcoming');
  IF p_range NOT IN ('upcoming', 'past') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid range';
  END IF;

  IF p_range = 'upcoming' THEN
    SELECT lc.id, lc.course_id, c.title AS course_title, lc.title, lc.description,
           DATE_FORMAT(lc.starts_at, '%Y-%m-%dT%H:%i:%sZ') AS starts_at,
           DATE_FORMAT(lc.ends_at, '%Y-%m-%dT%H:%i:%sZ') AS ends_at,
           lc.duration_min,
           fn_live_status(lc.status, lc.starts_at, lc.ends_at) AS status,
           fn_live_joinable(lc.status, lc.starts_at, lc.ends_at) AS can_join,
           IF(lc.teacher_id = p_user_id OR v_role = 'admin', lc.join_url, NULL) AS join_url,
           (lc.teacher_id = p_user_id) AS is_mine
    FROM live_classes lc
    JOIN courses c ON c.id = lc.course_id
    WHERE lc.ends_at > UTC_TIMESTAMP() - INTERVAL 3 HOUR
      AND lc.status IN ('scheduled', 'live')
      AND fn_live_status(lc.status, lc.starts_at, lc.ends_at) IN ('scheduled', 'live')
      AND (v_role = 'admin'
           OR lc.teacher_id = p_user_id
           OR (c.status = 'published'
               AND EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id = p_user_id AND e.course_id = lc.course_id)))
    ORDER BY lc.starts_at ASC, lc.id ASC
    LIMIT 100;
  ELSE
    SELECT lc.id, lc.course_id, c.title AS course_title, lc.title, lc.description,
           DATE_FORMAT(lc.starts_at, '%Y-%m-%dT%H:%i:%sZ') AS starts_at,
           DATE_FORMAT(lc.ends_at, '%Y-%m-%dT%H:%i:%sZ') AS ends_at,
           lc.duration_min,
           fn_live_status(lc.status, lc.starts_at, lc.ends_at) AS status,
           0 AS can_join,
           IF(lc.teacher_id = p_user_id OR v_role = 'admin', lc.join_url, NULL) AS join_url,
           (lc.teacher_id = p_user_id) AS is_mine
    FROM live_classes lc
    JOIN courses c ON c.id = lc.course_id
    WHERE lc.starts_at > UTC_TIMESTAMP() - INTERVAL 60 DAY
      AND fn_live_status(lc.status, lc.starts_at, lc.ends_at) IN ('ended', 'cancelled', 'missed')
      AND (v_role = 'admin'
           OR lc.teacher_id = p_user_id
           OR (c.status = 'published'
               AND EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id = p_user_id AND e.course_id = lc.course_id)))
    ORDER BY lc.starts_at DESC, lc.id DESC
    LIMIT 50;
  END IF;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- GetLiveClassAttendance: owner/admin. Two result sets: the class summary, then the attendees.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS GetLiveClassAttendance;
DELIMITER //
CREATE PROCEDURE GetLiveClassAttendance(
  IN p_user_id INT,
  IN p_class_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_teacher INT;
  DECLARE v_course INT;

  SET v_role = fn_active_role(p_user_id);
  SELECT teacher_id, course_id INTO v_teacher, v_course FROM live_classes WHERE id = p_class_id;
  IF v_teacher IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Live class not found';
  END IF;
  IF v_teacher <> p_user_id AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only view attendance of your own live classes';
  END IF;

  SELECT lc.id, lc.title,
         DATE_FORMAT(lc.starts_at, '%Y-%m-%dT%H:%i:%sZ') AS starts_at,
         fn_live_status(lc.status, lc.starts_at, lc.ends_at) AS status,
         (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = lc.course_id) AS enrolled,
         (SELECT COUNT(*) FROM live_class_attendance a WHERE a.live_class_id = lc.id) AS attended
  FROM live_classes lc WHERE lc.id = p_class_id;

  SELECT a.user_id, u.name,
         DATE_FORMAT(a.first_joined_at, '%Y-%m-%dT%H:%i:%sZ') AS first_joined_at,
         DATE_FORMAT(a.last_joined_at, '%Y-%m-%dT%H:%i:%sZ') AS last_joined_at,
         a.join_count
  FROM live_class_attendance a
  JOIN users u ON u.id = a.user_id
  WHERE a.live_class_id = p_class_id
  ORDER BY a.first_joined_at ASC, a.user_id ASC;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- PushLiveTick: the background job's one call (run every minute by services/live.js on the
-- edumatrix_push account - the "Push" prefix is what db.callServiceProcedure accepts).
--   1. scheduled classes that are over  -> 'missed'
--   2. live classes 3 h past their end  -> 'ended'
--   3. classes starting within 15 minutes -> ONE reminder to the teacher + enrolled students
--      (reminder_sent is flipped atomically, so overlapping ticks cannot double-send)
-- Reminder rows land in `notifications`; the push dispatcher delivers them like any other.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS PushLiveTick;
DELIMITER //
CREATE PROCEDURE PushLiveTick()
BEGIN
  DECLARE v_done INT DEFAULT 0;
  DECLARE v_id INT;
  DECLARE v_course INT;
  DECLARE v_teacher INT;
  DECLARE v_title VARCHAR(200);
  DECLARE v_starts DATETIME;
  DECLARE v_minutes INT;
  DECLARE v_when VARCHAR(40);
  DECLARE v_missed INT DEFAULT 0;
  DECLARE v_ended INT DEFAULT 0;
  DECLARE v_reminded INT DEFAULT 0;
  DECLARE cur CURSOR FOR
    SELECT lc.id, lc.course_id, lc.teacher_id, lc.title, lc.starts_at
    FROM live_classes lc
    JOIN courses c ON c.id = lc.course_id
    WHERE lc.status = 'scheduled' AND lc.reminder_sent = 0
      AND lc.starts_at <= UTC_TIMESTAMP() + INTERVAL 15 MINUTE
      AND lc.ends_at > UTC_TIMESTAMP()
      AND c.status <> 'archived';
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = 1;

  UPDATE live_classes SET status = 'missed', updated_at = UTC_TIMESTAMP()
  WHERE status = 'scheduled' AND ends_at < UTC_TIMESTAMP();
  SET v_missed = ROW_COUNT();

  UPDATE live_classes SET status = 'ended', ended_at = UTC_TIMESTAMP(), updated_at = UTC_TIMESTAMP()
  WHERE status = 'live' AND ends_at + INTERVAL 3 HOUR < UTC_TIMESTAMP();
  SET v_ended = ROW_COUNT();

  OPEN cur;
  reminder_loop: LOOP
    FETCH cur INTO v_id, v_course, v_teacher, v_title, v_starts;
    IF v_done = 1 THEN
      LEAVE reminder_loop;
    END IF;

    UPDATE live_classes SET reminder_sent = 1 WHERE id = v_id AND reminder_sent = 0;
    IF ROW_COUNT() = 1 THEN
      SET v_minutes = TIMESTAMPDIFF(MINUTE, UTC_TIMESTAMP(), v_starts);
      SET v_when = IF(v_minutes <= 0, 'is starting now', CONCAT('starts in ', v_minutes, ' min'));
      INSERT INTO notifications (user_id, type, title, body)
      SELECT x.user_id, 'live_reminder', 'Live class soon', LEFT(CONCAT(LEFT(v_title, 150), ' ', v_when), 255)
      FROM (SELECT v_teacher AS user_id
            UNION
            SELECT e.user_id FROM enrollments e
            JOIN courses c2 ON c2.id = e.course_id AND c2.status = 'published'
            WHERE e.course_id = v_course) x
      JOIN users u ON u.id = x.user_id AND u.status = 'active';
      SET v_reminded = v_reminded + 1;
    END IF;
  END LOOP;
  CLOSE cur;

  SELECT v_missed AS missed, v_ended AS auto_ended, v_reminded AS reminders;
END //
DELIMITER ;

SELECT 'Live class procedures created successfully!' AS status;
