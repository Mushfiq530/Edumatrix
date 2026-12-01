-- ============================================================
-- Edumatrix - Live classes + password reset tables
-- Sourced by run_all.sql after schema_extended.sql.
--
-- TIME RULE: every DATETIME in this file is UTC (written with UTC_TIMESTAMP()), so it does not
-- depend on the MySQL server's time zone. The API sends/receives ISO-8601 strings ("...Z");
-- the procedures format them for the app (see procedures_live.sql).
-- ============================================================

USE edumatrix;

-- ============================================================
-- 19. LIVE_CLASSES (a scheduled live session belonging to one course)
-- ============================================================
-- Edumatrix does NOT run its own video servers. A live class stores the join link of an external
-- meeting (Google Meet / Zoom / Teams / Jitsi). The link is a secret of the course: it is returned
-- only to the course owner, admins, and enrolled students inside the join window (JoinLiveClass).
-- status:
--   scheduled -> live (teacher pressed Start) -> ended
--   scheduled -> cancelled (teacher/admin)
--   scheduled -> missed   (nobody started it before it was over - set by PushLiveTick)
-- Procedures also derive the "effective" status from the clock (fn_live_status), so the app is
-- correct even if the background job (PushLiveTick) is not running.
CREATE TABLE IF NOT EXISTS live_classes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  course_id INT NOT NULL,
  teacher_id INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  starts_at DATETIME NOT NULL,                 -- UTC
  duration_min SMALLINT UNSIGNED NOT NULL,
  ends_at DATETIME NOT NULL,                   -- UTC, = starts_at + duration (kept by the procedures)
  join_url VARCHAR(500) NOT NULL,
  status ENUM('scheduled', 'live', 'ended', 'cancelled', 'missed') NOT NULL DEFAULT 'scheduled',
  started_at DATETIME NULL,
  ended_at DATETIME NULL,
  cancel_reason VARCHAR(255) NULL,
  reminder_sent TINYINT(1) NOT NULL DEFAULT 0, -- set once by PushLiveTick (15-minute reminder)
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  CONSTRAINT fk_live_course FOREIGN KEY (course_id) REFERENCES courses(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_live_teacher FOREIGN KEY (teacher_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_live_title CHECK (CHAR_LENGTH(title) >= 3),
  CONSTRAINT chk_live_duration CHECK (duration_min BETWEEN 5 AND 480),
  CONSTRAINT chk_live_url CHECK (join_url LIKE 'https://%'),
  INDEX idx_live_course (course_id, starts_at),
  INDEX idx_live_teacher (teacher_id, starts_at),
  INDEX idx_live_status (status, starts_at)
);

-- ============================================================
-- 20. LIVE_CLASS_ATTENDANCE (who opened the join link; one row per student per class)
-- ============================================================
CREATE TABLE IF NOT EXISTS live_class_attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  live_class_id INT NOT NULL,
  user_id INT NOT NULL,
  first_joined_at DATETIME NOT NULL,
  last_joined_at DATETIME NOT NULL,
  join_count INT NOT NULL DEFAULT 1,
  CONSTRAINT fk_attendance_class FOREIGN KEY (live_class_id) REFERENCES live_classes(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_attendance_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE KEY unique_attendance (live_class_id, user_id)
);

-- ============================================================
-- 21. PASSWORD_RESETS (single-use reset links; only the SHA-256 of the token is stored)
-- ============================================================
CREATE TABLE IF NOT EXISTS password_resets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,                -- UTC
  used_at DATETIME NULL,                       -- UTC
  created_at DATETIME NOT NULL,                -- UTC
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE KEY unique_reset_token (token_hash),
  INDEX idx_reset_user (user_id, created_at)
);

SELECT 'Live-class and password-reset tables created successfully!' AS status;
