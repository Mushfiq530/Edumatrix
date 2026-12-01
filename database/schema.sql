-- ============================================================
-- Edumatrix - Complete Database Schema
-- ============================================================
-- CO2: SQL Implementation with constraints, normalization (3NF)
-- ============================================================

CREATE DATABASE IF NOT EXISTS edumatrix;
USE edumatrix;

-- ============================================================
-- 1. USERS TABLE (Stakeholder: Students, Teachers, Admins)
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('student', 'teacher', 'admin') NOT NULL DEFAULT 'student',
  status ENUM('active', 'blocked') NOT NULL DEFAULT 'active',
  phone VARCHAR(20),
  address TEXT,
  -- Account lifecycle. deleted_at is set by DeleteMyAccount (the row is anonymized, not removed, so
  -- purchase/payment records stay intact). token_valid_after (unix seconds): refresh tokens issued
  -- before it are rejected - set on password change/reset and on account deletion.
  deleted_at DATETIME NULL,
  token_valid_after BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- CHECK constraint for email format (must contain @)
  CONSTRAINT chk_email_format CHECK (email LIKE '%@%'),
  -- CHECK constraint for minimum name length
  CONSTRAINT chk_name_length CHECK (CHAR_LENGTH(name) >= 2)
);

-- ============================================================
-- 2. CATEGORIES TABLE (Normalization: separate category entity)
-- ============================================================
CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- 3. COURSES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS courses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  category_id INT,
  instructor_id INT NOT NULL,
  duration_hours INT DEFAULT 0,
  difficulty ENUM('beginner', 'intermediate', 'advanced') DEFAULT 'beginner',
  status ENUM('draft', 'published', 'archived') DEFAULT 'draft',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Foreign Key constraints
  CONSTRAINT fk_course_category FOREIGN KEY (category_id) REFERENCES categories(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_course_instructor FOREIGN KEY (instructor_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  -- CHECK constraint: price cannot be negative
  CONSTRAINT chk_course_price CHECK (price >= 0),
  -- CHECK constraint: title must not be empty
  CONSTRAINT chk_course_title CHECK (CHAR_LENGTH(title) >= 5)
);

-- ============================================================
-- 4. ENROLLMENTS TABLE (Many-to-Many: Users <-> Courses)
-- ============================================================
CREATE TABLE IF NOT EXISTS enrollments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  course_id INT NOT NULL,
  progress DECIMAL(5,2) DEFAULT 0.00,
  completed BOOLEAN DEFAULT FALSE,
  enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  -- Composite Foreign Keys
  CONSTRAINT fk_enrollment_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_enrollment_course FOREIGN KEY (course_id) REFERENCES courses(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  -- Prevent duplicate enrollment
  UNIQUE KEY unique_enrollment (user_id, course_id),
  -- CHECK constraint: progress between 0 and 100
  CONSTRAINT chk_progress CHECK (progress >= 0 AND progress <= 100)
);

-- ============================================================
-- 5. BOOKS TABLE (Library Entity)
-- ============================================================
CREATE TABLE IF NOT EXISTS books (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(250) NOT NULL,
  author VARCHAR(150) NOT NULL,
  isbn VARCHAR(20) UNIQUE,
  category_id INT,
  price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  stock INT NOT NULL DEFAULT 10,
  popularity INT DEFAULT 0,
  published_date DATE,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  -- Foreign Key
  CONSTRAINT fk_book_category FOREIGN KEY (category_id) REFERENCES categories(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  -- CHECK constraints
  CONSTRAINT chk_book_price CHECK (price >= 0),
  CONSTRAINT chk_book_stock CHECK (stock >= 0),
  CONSTRAINT chk_isbn_format CHECK (isbn REGEXP '^[0-9X-]+$')
);

-- ============================================================
-- 6. PURCHASES TABLE (For Library Book Purchases)
-- ============================================================
CREATE TABLE IF NOT EXISTS purchases (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  book_id INT NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  purchased_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  -- Foreign Keys
  CONSTRAINT fk_purchase_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_purchase_book FOREIGN KEY (book_id) REFERENCES books(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  -- CHECK constraint: amount must be positive
  CONSTRAINT chk_purchase_amount CHECK (amount > 0)
);

-- ============================================================
-- 7. REVIEWS TABLE (For Course Reviews)
-- ============================================================
CREATE TABLE IF NOT EXISTS reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  course_id INT NOT NULL,
  rating INT NOT NULL,
  comment TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  -- Foreign Keys
  CONSTRAINT fk_review_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_review_course FOREIGN KEY (course_id) REFERENCES courses(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  -- Prevent duplicate review
  UNIQUE KEY unique_review (user_id, course_id),
  -- CHECK constraint: rating between 1 and 5
  CONSTRAINT chk_rating CHECK (rating >= 1 AND rating <= 5)
);

-- ============================================================
-- 8. MESSAGES TABLE (For Contact/Support)
-- ============================================================
CREATE TABLE IF NOT EXISTS messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(120) NOT NULL,
  subject VARCHAR(200),
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  -- CHECK constraint: valid email
  CONSTRAINT chk_msg_email CHECK (email LIKE '%@%')
);

-- ============================================================
-- Database is normalized to 3NF:
-- 1NF: Atomic values, no repeating groups, primary keys
-- 2NF: All non-key attributes fully dependent on primary key
-- 3NF: No transitive dependencies (category_id referenced separately)
-- ============================================================

SHOW TABLES;
