-- ============================================================
-- Edumatrix - Extended Schema (Additional Tables)
-- For: Videos, Reports, Wallet, Login Logs, Teacher Applications
-- ============================================================

USE edumatrix;

-- ============================================================
-- 9. VIDEOS TABLE (Course lessons/videos)
-- ============================================================
CREATE TABLE IF NOT EXISTS videos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  course_id INT NOT NULL,
  title VARCHAR(250) NOT NULL,
  video_url VARCHAR(500) NOT NULL,
  duration_min INT DEFAULT 0,
  lesson_order INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_video_course FOREIGN KEY (course_id) REFERENCES courses(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_video_url CHECK (video_url LIKE 'http%')
);

-- ============================================================
-- 10. REPORTS TABLE (Student issue reports)
-- ============================================================
CREATE TABLE IF NOT EXISTS reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  subject VARCHAR(200) NOT NULL,
  category VARCHAR(100),
  description TEXT NOT NULL,
  status ENUM('pending', 'in_review', 'resolved') DEFAULT 'pending',
  admin_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL,
  CONSTRAINT fk_report_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_report_subject CHECK (CHAR_LENGTH(subject) >= 3)
);

-- ============================================================
-- 11. TEACHER_APPLICATIONS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS teacher_applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  qualification TEXT,
  expertise_area VARCHAR(200),
  status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP NULL,
  reviewed_by INT,
  CONSTRAINT fk_teacher_app_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_teacher_app_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id)
    ON DELETE SET NULL ON UPDATE CASCADE
);

-- ============================================================
-- 12. LOGIN_LOGS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS login_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  ip_address VARCHAR(45),
  device_info VARCHAR(255),
  login_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_log_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
);

-- ============================================================
-- 13. WALLET TABLE (Teacher earnings)
-- ============================================================
CREATE TABLE IF NOT EXISTS wallet (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  balance DECIMAL(12,2) DEFAULT 0.00,
  total_earned DECIMAL(12,2) DEFAULT 0.00,
  total_withdrawn DECIMAL(12,2) DEFAULT 0.00,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_wallet_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_balance CHECK (balance >= 0)
);

-- ============================================================
-- 14. TRANSACTIONS TABLE (Wallet transactions)
-- ============================================================
CREATE TABLE IF NOT EXISTS transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  wallet_id INT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  type ENUM('credit', 'debit') NOT NULL,
  description VARCHAR(255),
  -- Unique payment-gateway reference for sale credits. A retried webhook carries the
  -- same reference, so CreditTeacherForSale can never credit the same payment twice.
  -- NULL for rows without a gateway payment (UNIQUE allows many NULLs).
  payment_ref VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_transaction_wallet FOREIGN KEY (wallet_id) REFERENCES wallet(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE KEY unique_payment_ref (payment_ref)
);

-- ============================================================
-- 15. WATCH_HISTORY TABLE (Student video progress)
-- ============================================================
CREATE TABLE IF NOT EXISTS watch_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  video_id INT NOT NULL,
  progress DECIMAL(5,2) DEFAULT 0,
  completed BOOLEAN DEFAULT FALSE,
  last_watched TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_watch_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_watch_video FOREIGN KEY (video_id) REFERENCES videos(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE KEY unique_watch (user_id, video_id)
);

-- Indexes for performance
CREATE INDEX idx_login_logs_user ON login_logs(user_id);
CREATE INDEX idx_login_logs_time ON login_logs(login_time);
CREATE INDEX idx_reports_user ON reports(user_id);
CREATE INDEX idx_reports_status ON reports(status);
CREATE INDEX idx_videos_course ON videos(course_id);

SELECT 'Extended schema created successfully!' AS status;

-- ============================================================
-- 16. NOTIFICATIONS TABLE (in-app inbox; rows are written by stored procedures)
-- ============================================================
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type VARCHAR(30) NOT NULL,
  title VARCHAR(150) NOT NULL,
  body VARCHAR(255) NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  -- Set by the push dispatcher when it CLAIMS the row (before sending, so a row is pushed at most
  -- once), or when the row is too old to be worth a push. NULL = not handled yet. Never read by the app.
  pushed_at TIMESTAMP NULL DEFAULT NULL,
  CONSTRAINT fk_notification_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  INDEX idx_notification_user (user_id, is_read, created_at),
  INDEX idx_notification_push (pushed_at, id)
);

-- ============================================================
-- 17. DEVICE_TOKENS TABLE (FCM registration tokens, for push delivery)
-- ============================================================
CREATE TABLE IF NOT EXISTS device_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token VARCHAR(255) NOT NULL,
  platform VARCHAR(20) NOT NULL DEFAULT 'android',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_device_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE KEY unique_device_token (token)
);

-- ============================================================
-- 18. CERTIFICATES TABLE (one per completed enrollment, issued on first request)
-- ============================================================
-- `code` is the public verification code (bearer token: whoever has it can see the
-- name/course/date). Generated by the API (crypto.randomBytes) and passed to GetMyCertificate, never guessable.
CREATE TABLE IF NOT EXISTS certificates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  enrollment_id INT NOT NULL,
  code VARCHAR(20) NOT NULL,
  issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_certificate_enrollment FOREIGN KEY (enrollment_id) REFERENCES enrollments(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE KEY unique_certificate_enrollment (enrollment_id),
  UNIQUE KEY unique_certificate_code (code)
);
