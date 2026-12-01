-- ============================================================
-- Edumatrix - Triggers
-- Business logic: Auto-update stock & track analytics
-- ============================================================

USE edumatrix;

-- ============================================================
-- TRIGGER 1: after_purchase_update_stock
-- Business Logic: When a book is purchased, automatically
-- decrement the stock and increment popularity
-- ============================================================
DROP TRIGGER IF EXISTS after_purchase_update_stock;
DELIMITER //

CREATE TRIGGER after_purchase_update_stock
AFTER INSERT ON purchases
FOR EACH ROW
BEGIN
  -- Decrement stock
  UPDATE books
  SET stock = stock - 1,
      popularity = popularity + 1
  WHERE id = NEW.book_id;

  -- Log the purchase activity (business analytics)
  INSERT INTO activity_log (user_id, action, details, created_at)
  VALUES (NEW.user_id, 'PURCHASE',
          CONCAT('Purchased book ID: ', NEW.book_id, ' for Tk ', NEW.amount),
          NOW());
END //

DELIMITER ;

-- ============================================================
-- TRIGGER 2: before_enrollment_check
-- Business Logic: Prevent enrollment if course is archived
-- ============================================================
DROP TRIGGER IF EXISTS before_enrollment_check;
DELIMITER //

CREATE TRIGGER before_enrollment_check
BEFORE INSERT ON enrollments
FOR EACH ROW
BEGIN
  DECLARE course_status VARCHAR(20);

  SELECT status INTO course_status FROM courses WHERE id = NEW.course_id;

  IF course_status = 'archived' THEN
    SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Cannot enroll: Course is archived';
  END IF;

  IF course_status = 'draft' THEN
    SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Cannot enroll: Course is not yet published';
  END IF;
END //

DELIMITER ;

-- ============================================================
-- TRIGGER 3: after_enrollment_update_progress
-- Business Logic: Auto-update enrollment completion
-- ============================================================
DROP TRIGGER IF EXISTS after_enrollment_update_progress;
DELIMITER //

CREATE TRIGGER after_enrollment_update_progress
BEFORE UPDATE ON enrollments
FOR EACH ROW
BEGIN
  -- Stamp completion ONCE: later updates (progress recomputed after a lesson is
  -- added, etc.) must not overwrite completed_at, which certificates will use.
  IF NEW.progress >= 100 AND (OLD.completed IS NULL OR OLD.completed = FALSE) THEN
    SET NEW.completed = TRUE;
    SET NEW.completed_at = NOW();
  END IF;
END //

DELIMITER ;

-- ============================================================
-- TRIGGER 4: after_review_update_rating
-- Business Logic: Update course average rating after review
-- ============================================================
DROP TRIGGER IF EXISTS after_review_insert;
DELIMITER //

CREATE TRIGGER after_review_insert
AFTER INSERT ON reviews
FOR EACH ROW
BEGIN
  UPDATE courses c
  SET c.rating = (
    SELECT ROUND(AVG(r.rating), 1)
    FROM reviews r
    WHERE r.course_id = NEW.course_id
  )
  WHERE c.id = NEW.course_id;
END //

DELIMITER ;

-- ============================================================
-- Keep courses.rating correct when a review is edited or deleted too
-- (only INSERT was handled). No reviews left -> 0.0.
-- ============================================================
DROP TRIGGER IF EXISTS after_review_update;
DELIMITER //
CREATE TRIGGER after_review_update
AFTER UPDATE ON reviews
FOR EACH ROW
BEGIN
  UPDATE courses c
  SET c.rating = (SELECT COALESCE(ROUND(AVG(r.rating), 1), 0) FROM reviews r WHERE r.course_id = NEW.course_id)
  WHERE c.id = NEW.course_id;
  IF OLD.course_id <> NEW.course_id THEN
    UPDATE courses c
    SET c.rating = (SELECT COALESCE(ROUND(AVG(r.rating), 1), 0) FROM reviews r WHERE r.course_id = OLD.course_id)
    WHERE c.id = OLD.course_id;
  END IF;
END //
DELIMITER ;

DROP TRIGGER IF EXISTS after_review_delete;
DELIMITER //
CREATE TRIGGER after_review_delete
AFTER DELETE ON reviews
FOR EACH ROW
BEGIN
  UPDATE courses c
  SET c.rating = (SELECT COALESCE(ROUND(AVG(r.rating), 1), 0) FROM reviews r WHERE r.course_id = OLD.course_id)
  WHERE c.id = OLD.course_id;
END //
DELIMITER ;

-- ============================================================
-- Create activity_log table for trigger tracking
-- ============================================================
CREATE TABLE IF NOT EXISTS activity_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  action VARCHAR(50),
  details TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  -- Indexes are declared inline (not via CREATE INDEX) so re-running this file is safe.
  INDEX idx_activity_user (user_id),
  INDEX idx_activity_action (action),
  INDEX idx_activity_date (created_at),
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
);

SELECT 'Triggers created successfully!' AS status;
