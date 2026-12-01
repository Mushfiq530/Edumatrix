-- ============================================================
-- Edumatrix - SQL Views
-- ============================================================

USE edumatrix;

-- ============================================================
-- VIEW 1: StudentProgressOverview
-- Shows all students with their enrolled courses and progress
-- ============================================================
CREATE OR REPLACE VIEW StudentProgressOverview AS
SELECT
  u.id AS student_id,
  u.name AS student_name,
  u.email AS student_email,
  c.id AS course_id,
  c.title AS course_title,
  c.difficulty,
  cat.name AS category,
  e.progress,
  e.completed,
  e.enrolled_at,
  CASE
    WHEN e.completed = TRUE THEN 'Completed'
    WHEN e.progress >= 75 THEN 'Nearly Done'
    WHEN e.progress >= 50 THEN 'Halfway'
    WHEN e.progress >= 25 THEN 'In Progress'
    ELSE 'Just Started'
  END AS progress_status
FROM users u
JOIN enrollments e ON u.id = e.user_id
JOIN courses c ON e.course_id = c.id
LEFT JOIN categories cat ON c.category_id = cat.id
WHERE u.role = 'student'
ORDER BY u.name, e.enrolled_at DESC;

-- ============================================================
-- VIEW 2: BookSalesAnalytics
-- Aggregated sales data per book with business insights
-- ============================================================
CREATE OR REPLACE VIEW BookSalesAnalytics AS
SELECT
  b.id AS book_id,
  b.title,
  b.author,
  b.isbn,
  b.price,
  b.stock,
  b.popularity,
  c.name AS category,
  COUNT(p.id) AS total_copies_sold,
  COALESCE(SUM(p.amount), 0) AS total_revenue,
  ROUND(AVG(p.amount), 2) AS avg_sale_price,
  CASE
    WHEN COUNT(p.id) >= 20 THEN 'Best Seller'
    WHEN COUNT(p.id) >= 10 THEN 'Popular'
    WHEN COUNT(p.id) >= 5 THEN 'Average'
    ELSE 'New Arrival'
  END AS sales_category
FROM books b
LEFT JOIN purchases p ON b.id = p.book_id
LEFT JOIN categories c ON b.category_id = c.id
GROUP BY b.id, b.title, b.author, b.isbn, b.price, b.stock, b.popularity, c.name
ORDER BY total_copies_sold DESC, total_revenue DESC;

-- ============================================================
-- VIEW 3: InstructorPerformance
-- Shows instructor effectiveness metrics
-- ============================================================
CREATE OR REPLACE VIEW InstructorPerformance AS
SELECT
  u.id AS instructor_id,
  u.name AS instructor_name,
  u.email,
  COUNT(DISTINCT c.id) AS courses_taught,
  COUNT(DISTINCT e.user_id) AS total_students,
  ROUND(AVG(r.rating), 1) AS avg_course_rating,
  COUNT(DISTINCT r.id) AS total_reviews,
  SUM(CASE WHEN e.completed = TRUE THEN 1 ELSE 0 END) AS completions,
  ROUND(
    SUM(CASE WHEN e.completed = TRUE THEN 1 ELSE 0 END) /
    NULLIF(COUNT(e.id), 0) * 100, 1
  ) AS completion_rate_percent
FROM users u
JOIN courses c ON u.id = c.instructor_id
LEFT JOIN enrollments e ON c.id = e.course_id
LEFT JOIN reviews r ON c.id = r.course_id
WHERE u.role = 'teacher'
GROUP BY u.id, u.name, u.email
ORDER BY avg_course_rating DESC, total_students DESC;

-- ============================================================
-- VIEW 4: CategoryWiseBookAvailability
-- Inventory status grouped by category
-- ============================================================
CREATE OR REPLACE VIEW CategoryWiseBookAvailability AS
SELECT
  cat.id AS category_id,
  cat.name AS category_name,
  COUNT(b.id) AS total_books,
  COALESCE(SUM(b.stock), 0) AS total_stock,
  COALESCE(SUM(b.stock * b.price), 0) AS inventory_value,
  COALESCE(MIN(b.price), 0) AS min_price,
  COALESCE(MAX(b.price), 0) AS max_price,
  COALESCE(ROUND(AVG(b.price), 2), 0) AS avg_price,
  COALESCE(SUM(p.amount), 0) AS total_sales_revenue
FROM categories cat
LEFT JOIN books b ON cat.id = b.category_id
LEFT JOIN purchases p ON b.id = p.book_id
GROUP BY cat.id, cat.name
ORDER BY total_stock DESC;

-- ============================================================
-- VIEW 5: TopPerformingCourses
-- Courses ranked by enrollment and ratings
-- ============================================================
CREATE OR REPLACE VIEW TopPerformingCourses AS
SELECT
  c.id AS course_id,
  c.title,
  c.difficulty,
  c.price,
  c.status,
  u.name AS instructor,
  cat.name AS category,
  COUNT(DISTINCT e.user_id) AS enrolled_students,
  COALESCE(ROUND(AVG(r.rating), 1), 0) AS avg_rating,
  COUNT(DISTINCT r.id) AS review_count,
  CASE
    WHEN c.price = 0 THEN 'Free'
    ELSE CONCAT('Tk ', c.price)
  END AS price_display
FROM courses c
JOIN users u ON c.instructor_id = u.id
LEFT JOIN categories cat ON c.category_id = cat.id
LEFT JOIN enrollments e ON c.id = e.course_id
LEFT JOIN reviews r ON c.id = r.course_id
WHERE c.status = 'published'
GROUP BY c.id, c.title, c.difficulty, c.price, c.status, u.name, cat.name
ORDER BY enrolled_students DESC, avg_rating DESC;

-- ============================================================
-- VIEW 6: public_user_profile (Phase 1 / Section 5.3)
-- Column-hiding view: excludes email, password, phone, address, status.
-- Never SELECT * FROM users when serving data to a client.
-- ============================================================
CREATE OR REPLACE VIEW public_user_profile AS
SELECT id, name, role, created_at FROM users;

SELECT 'Views created successfully!' AS status;
