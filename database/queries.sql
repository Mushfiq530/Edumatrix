-- ============================================================
-- Edumatrix - SQL Queries for all required operations
-- ============================================================
-- CO2: INSERT, UPDATE, DELETE, SELECT, JOIN, Aggregate,
-- Group By, Order By, Limit, Subqueries
-- ============================================================

USE edumatrix;

-- ============================================================
-- 1. INSERT Operations
-- ============================================================

-- 1a. Insert a new user
INSERT INTO users (name, email, password, role, phone)
VALUES ('Test Student', 'test.student@email.com', '$2a$10$hashedpassword123', 'student', '9876543999');

-- 1b. Insert a new course
INSERT INTO courses (title, description, price, category_id, instructor_id, duration_hours, difficulty, status)
VALUES ('Introduction to Cybersecurity', 'Learn network security, cryptography, and ethical hacking', 599.00, 1, 1, 35, 'intermediate', 'published');

-- 1c. Insert a book purchase
INSERT INTO purchases (user_id, book_id, amount) VALUES (3, 24, 299.00);

-- ============================================================
-- 2. UPDATE Operations
-- ============================================================

-- 2a. Update student progress
UPDATE enrollments
SET progress = 75.00
WHERE user_id = 10 AND course_id = 3;

-- 2b. Update book price
UPDATE books
SET price = 399.00
WHERE id = 24;

-- 2c. Update user profile
UPDATE users
SET phone = '9988776655', address = '123 New Address, City'
WHERE id = 3;

-- ============================================================
-- 3. DELETE Operations
-- ============================================================

-- 3a. Delete a message (soft delete alternative - here hard delete)
DELETE FROM messages WHERE id = 5;

-- 3b. Delete a review
DELETE FROM reviews WHERE user_id = 10 AND course_id = 7;

-- ============================================================
-- 4. SELECT with WHERE Clause
-- ============================================================

-- 4a. Find all published courses under Tk 500
SELECT id, title, price, difficulty
FROM courses
WHERE price <= 500 AND status = 'published'
ORDER BY price;

-- 4b. Find students with progress above 50%
SELECT u.name, u.email, c.title, e.progress
FROM users u
JOIN enrollments e ON u.id = e.user_id
JOIN courses c ON e.course_id = c.id
WHERE e.progress > 50 AND u.role = 'student';

-- 4c. Books with stock less than 10
SELECT title, author, stock, price
FROM books
WHERE stock < 10
ORDER BY stock;

-- ============================================================
-- 5. SELECT with GROUP BY
-- ============================================================

-- 5a. Number of courses per category
SELECT cat.name AS category, COUNT(c.id) AS course_count
FROM categories cat
LEFT JOIN courses c ON cat.id = c.category_id
GROUP BY cat.id, cat.name
ORDER BY course_count DESC;

-- 5b. Total revenue per book category
SELECT c.name AS category, SUM(p.amount) AS total_revenue, COUNT(p.id) AS total_purchases
FROM purchases p
JOIN books b ON p.book_id = b.id
JOIN categories c ON b.category_id = c.id
GROUP BY c.id, c.name
ORDER BY total_revenue DESC;

-- 5c. Average rating per difficulty level
SELECT difficulty, COUNT(*) AS course_count, ROUND(AVG(r.rating), 2) AS avg_rating
FROM courses c
LEFT JOIN reviews r ON c.id = r.course_id
GROUP BY c.difficulty;

-- ============================================================
-- 6. SELECT with ORDER BY
-- ============================================================

-- 6a. Most expensive books
SELECT title, author, price
FROM books
ORDER BY price DESC
LIMIT 10;

-- 6b. Latest enrollments
SELECT u.name, c.title, e.enrolled_at
FROM enrollments e
JOIN users u ON e.user_id = u.id
JOIN courses c ON e.course_id = c.id
ORDER BY e.enrolled_at DESC
LIMIT 15;

-- ============================================================
-- 7. SELECT with LIMIT
-- ============================================================

-- 7a. Top 5 most popular books
SELECT title, author, popularity
FROM books
ORDER BY popularity DESC
LIMIT 5;

-- 7b. Top 3 highest rated courses
SELECT c.title, ROUND(AVG(r.rating), 1) AS avg_rating, COUNT(r.id) AS reviews
FROM courses c
JOIN reviews r ON c.id = r.course_id
GROUP BY c.id, c.title
ORDER BY avg_rating DESC
LIMIT 3;

-- ============================================================
-- 8. JOIN Operations
-- ============================================================

-- 8a. INNER JOIN: Users with their enrollments
SELECT u.name, u.email, c.title, e.progress, e.enrolled_at
FROM users u
INNER JOIN enrollments e ON u.id = e.user_id
INNER JOIN courses c ON e.course_id = c.id
ORDER BY u.name;

-- 8b. LEFT JOIN: All courses with enrollment count
SELECT c.id, c.title, COUNT(e.user_id) AS enrolled_count
FROM courses c
LEFT JOIN enrollments e ON c.id = e.course_id
GROUP BY c.id, c.title
ORDER BY enrolled_count DESC;

-- 8c. FULL equivalent via UNION: All users and their purchases
SELECT u.name, 'No purchases' AS book_title, 0 AS amount
FROM users u
WHERE u.id NOT IN (SELECT DISTINCT user_id FROM purchases)
UNION
SELECT u.name, b.title, p.amount
FROM users u
JOIN purchases p ON u.id = p.user_id
JOIN books b ON p.book_id = b.id
ORDER BY name;

-- ============================================================
-- 9. Aggregate Functions
-- ============================================================

-- 9a. COUNT, AVG, MIN, MAX, SUM for courses
SELECT
  COUNT(*) AS total_courses,
  ROUND(AVG(price), 2) AS avg_price,
  MIN(price) AS min_price,
  MAX(price) AS max_price,
  SUM(CASE WHEN price = 0 THEN 1 ELSE 0 END) AS free_courses
FROM courses
WHERE status = 'published';

-- 9b. Student engagement statistics
SELECT
  ROUND(AVG(progress), 1) AS average_progress,
  MAX(progress) AS max_progress,
  COUNT(*) AS total_enrollments,
  SUM(CASE WHEN completed = TRUE THEN 1 ELSE 0 END) AS completed_count,
  ROUND(SUM(CASE WHEN completed = TRUE THEN 1 ELSE 0 END) / COUNT(*) * 100, 1) AS completion_rate
FROM enrollments;

-- ============================================================
-- 10. Subqueries
-- ============================================================

-- 10a. Subquery in WHERE: Students enrolled in more than 2 courses
SELECT u.name, u.email
FROM users u
WHERE u.id IN (
  SELECT user_id
  FROM enrollments
  GROUP BY user_id
  HAVING COUNT(course_id) > 2
);

-- 10b. Subquery in SELECT: Show course price relative to average
SELECT
  title,
  price,
  (SELECT ROUND(AVG(price), 2) FROM courses WHERE status = 'published') AS avg_price_all,
  CASE
    WHEN price = 0 THEN 'Free'
    WHEN price < (SELECT AVG(price) FROM courses) THEN 'Below Average'
    WHEN price > (SELECT AVG(price) FROM courses) THEN 'Above Average'
    ELSE 'Average'
  END AS price_category
FROM courses
WHERE status = 'published';

-- 10c. Subquery in FROM: Books with above-average sales
SELECT title, author, total_sold
FROM (
  SELECT b.id, b.title, b.author, COUNT(p.id) AS total_sold
  FROM books b
  LEFT JOIN purchases p ON b.id = p.book_id
  GROUP BY b.id, b.title, b.author
) AS book_sales
WHERE total_sold > (SELECT AVG(sold) FROM (
  SELECT COUNT(p.id) AS sold
  FROM purchases p
  GROUP BY p.book_id
) AS avg_sales)
ORDER BY total_sold DESC;

-- 10d. Correlated subquery: Users who purchased the most expensive book
SELECT u.name, u.email
FROM users u
WHERE EXISTS (
  SELECT 1
  FROM purchases p
  JOIN books b ON p.book_id = b.id
  WHERE p.user_id = u.id
  AND b.price = (SELECT MAX(price) FROM books)
);

-- ============================================================
-- 11. Complex Query: Combined Features
-- ============================================================

-- Multi-join with aggregation, subquery, group by, having, order by, limit
SELECT
  u.name AS student_name,
  COUNT(DISTINCT e.course_id) AS enrolled_courses,
  COUNT(DISTINCT p.book_id) AS books_purchased,
  ROUND(AVG(e.progress), 1) AS avg_progress,
  SUM(CASE WHEN e.completed THEN 1 ELSE 0 END) AS completed_courses,
  COALESCE(SUM(p.amount), 0) AS total_spent
FROM users u
LEFT JOIN enrollments e ON u.id = e.user_id
LEFT JOIN purchases p ON u.id = p.user_id
WHERE u.role = 'student'
GROUP BY u.id, u.name
HAVING enrolled_courses >= 1
ORDER BY avg_progress DESC, total_spent DESC
LIMIT 10;

-- ============================================================
-- 12. UNION: Combine different data sources
-- ============================================================

-- All learning activities by a user
SELECT 'Enrolled' AS activity_type, c.title AS item, e.enrolled_at AS date
FROM enrollments e
JOIN courses c ON e.course_id = c.id
WHERE e.user_id = 3
UNION ALL
SELECT 'Purchased' AS activity_type, b.title AS item, p.purchased_at AS date
FROM purchases p
JOIN books b ON p.book_id = b.id
WHERE p.user_id = 3
ORDER BY date DESC;

SELECT 'Comprehensive SQL queries executed successfully!' AS status;
