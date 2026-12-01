-- ============================================================
-- Edumatrix - Account lifecycle procedures (Phase 8)
--   GetPasswordHashForUser   self: re-check the current password (change password / delete account)
--   ChangeMyPassword         self
--   RequestPasswordReset     PUBLIC (runs on the student account, like login)
--   ResetPasswordWithToken   PUBLIC
--   DeleteMyAccount          self (Google Play requires in-app account deletion)
--
-- Passwords are hashed with bcrypt in Node; the database only ever sees hashes. Reset tokens are
-- random 256-bit values: the e-mail carries the token, the database stores only its SHA-256.
-- ============================================================

USE edumatrix;

-- Returns the caller's own bcrypt hash so the API can compare it. Never granted for other users:
-- the id is the verified token user, and the procedure has no target parameter.
DROP PROCEDURE IF EXISTS GetPasswordHashForUser;
DELIMITER //
CREATE PROCEDURE GetPasswordHashForUser(
  IN p_user_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_user_id);
  SELECT password FROM users WHERE id = p_user_id;
END //
DELIMITER ;

-- Changing the password also stamps token_valid_after, which makes every OLDER refresh token
-- useless (the API issues a fresh pair to the device that made the change).
DROP PROCEDURE IF EXISTS ChangeMyPassword;
DELIMITER //
CREATE PROCEDURE ChangeMyPassword(
  IN p_user_id INT,
  IN p_new_hash VARCHAR(255)
)
BEGIN
  DECLARE v_role VARCHAR(20);
  SET v_role = fn_active_role(p_user_id);
  IF p_new_hash IS NULL OR CHAR_LENGTH(p_new_hash) < 20 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid password';
  END IF;

  UPDATE users SET password = p_new_hash, token_valid_after = UNIX_TIMESTAMP() WHERE id = p_user_id;

  INSERT INTO notifications (user_id, type, title, body)
  VALUES (p_user_id, 'security', 'Password changed',
          'Your password was just changed. If this was not you, reset it immediately and contact support.');
END //
DELIMITER ;

-- ------------------------------------------------------------
-- RequestPasswordReset (public). ALWAYS "succeeds" from the caller's point of view: when the
-- e-mail is unknown/blocked/deleted, or too many links were requested, it returns an EMPTY
-- result and the API still answers 200, so the endpoint cannot be used to find out who has an
-- account. When it does return a row, the API e-mails the link.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS RequestPasswordReset;
DELIMITER //
CREATE PROCEDURE RequestPasswordReset(
  IN p_email VARCHAR(120),
  IN p_token_hash CHAR(64),
  IN p_ttl_min INT
)
BEGIN
  DECLARE v_id INT;
  DECLARE v_name VARCHAR(100);
  DECLARE v_email VARCHAR(120);
  DECLARE v_now DATETIME;
  DECLARE v_ttl INT;

  IF p_token_hash IS NULL OR CHAR_LENGTH(p_token_hash) <> 64 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid token';
  END IF;
  SET v_now = UTC_TIMESTAMP();
  SET v_ttl = LEAST(GREATEST(COALESCE(p_ttl_min, 30), 5), 120);

  -- housekeeping: forget links that expired more than a day ago
  DELETE FROM password_resets WHERE expires_at < v_now - INTERVAL 1 DAY;

  SELECT id, name, email INTO v_id, v_name, v_email
  FROM users
  WHERE email = p_email AND status = 'active' AND deleted_at IS NULL
  LIMIT 1;

  IF v_id IS NOT NULL
     AND (SELECT COUNT(*) FROM password_resets WHERE user_id = v_id AND created_at > v_now - INTERVAL 1 HOUR) < 3 THEN
    INSERT INTO password_resets (user_id, token_hash, expires_at, created_at)
    VALUES (v_id, p_token_hash, v_now + INTERVAL v_ttl MINUTE, v_now);
    SELECT v_name AS name, v_email AS email;
  ELSE
    SELECT NULL AS name, NULL AS email FROM DUAL WHERE FALSE;
  END IF;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- ResetPasswordWithToken (public). Single use. One generic error for every failure (unknown,
-- expired, already used, blocked/deleted user) so a guess teaches the caller nothing.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS ResetPasswordWithToken;
DELIMITER //
CREATE PROCEDURE ResetPasswordWithToken(
  IN p_token_hash CHAR(64),
  IN p_new_hash VARCHAR(255)
)
BEGIN
  DECLARE v_reset_id INT;
  DECLARE v_user INT;
  DECLARE v_ok INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF p_token_hash IS NULL OR CHAR_LENGTH(p_token_hash) <> 64
     OR p_new_hash IS NULL OR CHAR_LENGTH(p_new_hash) < 20 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid or expired reset link';
  END IF;

  START TRANSACTION;
  SELECT id, user_id INTO v_reset_id, v_user
  FROM password_resets
  WHERE token_hash = p_token_hash AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()
  FOR UPDATE;
  IF v_reset_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid or expired reset link';
  END IF;

  SELECT COUNT(*) INTO v_ok FROM users WHERE id = v_user AND status = 'active' AND deleted_at IS NULL;
  IF v_ok = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid or expired reset link';
  END IF;

  UPDATE users SET password = p_new_hash, token_valid_after = UNIX_TIMESTAMP() WHERE id = v_user;
  -- this link and every other outstanding link of the user are now spent
  UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE user_id = v_user AND used_at IS NULL;

  INSERT INTO notifications (user_id, type, title, body)
  VALUES (v_user, 'security', 'Password changed',
          'Your password was reset. If this was not you, reset it again and contact support.');
  COMMIT;
  SELECT v_user AS user_id;
END //
DELIMITER ;

-- ------------------------------------------------------------
-- DeleteMyAccount: the caller deletes THEMSELVES. The row is ANONYMIZED, not removed:
--   * everything personal is deleted: enrollments (and their certificates), watch history, reviews,
--     reports, teacher application, notifications, device tokens, login history, live-class
--     attendance, pending reset links, contact messages sent from the same e-mail;
--   * name/e-mail/phone/address are overwritten, the password becomes unusable, the account is
--     blocked and stamped deleted_at (AdminSetUserStatus refuses to revive it), and every refresh
--     token is invalidated;
--   * book purchases and wallet transactions are kept, unlinked from any identity, because they
--     are financial records;
--   * a TEACHER's courses are archived (never cascade-deleted - other people's enrollments and
--     progress must not vanish), their upcoming live classes are cancelled, and enrolled students
--     are told. A teacher with a wallet balance must settle it first.
--   * admins cannot use this (another admin must demote them first).
-- Password confirmation is done by the API (bcrypt) before this is called.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS DeleteMyAccount;
DELIMITER //
CREATE PROCEDURE DeleteMyAccount(
  IN p_user_id INT
)
BEGIN
  DECLARE v_role VARCHAR(20);
  DECLARE v_email VARCHAR(120);
  DECLARE v_balance DECIMAL(12,2) DEFAULT 0;
  DECLARE v_archived INT DEFAULT 0;
  DECLARE v_cancelled INT DEFAULT 0;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_role = fn_active_role(p_user_id);
  IF v_role = 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Admin accounts cannot be deleted here: ask another admin to change your role first';
  END IF;

  START TRANSACTION;
  SELECT email INTO v_email FROM users WHERE id = p_user_id FOR UPDATE;

  IF v_role = 'teacher' THEN
    SELECT COALESCE(SUM(balance), 0) INTO v_balance FROM wallet WHERE user_id = p_user_id;
    IF v_balance > 0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Settle your wallet balance before deleting your account';
    END IF;

    -- upcoming / running live classes: tell students, then cancel
    INSERT INTO notifications (user_id, type, title, body)
    SELECT e.user_id, 'live_cancelled', 'Live class cancelled',
           LEFT(CONCAT(LEFT(c.title, 80), ': ', LEFT(lc.title, 80), ' (', fn_live_local(lc.starts_at), ') was cancelled'), 255)
    FROM live_classes lc
    JOIN courses c ON c.id = lc.course_id AND c.status = 'published'
    JOIN enrollments e ON e.course_id = lc.course_id AND e.user_id <> p_user_id
    WHERE lc.teacher_id = p_user_id AND lc.status IN ('scheduled', 'live');
    UPDATE live_classes
    SET status = 'cancelled', cancel_reason = 'The instructor closed their account', updated_at = UTC_TIMESTAMP()
    WHERE teacher_id = p_user_id AND status IN ('scheduled', 'live');
    SET v_cancelled = ROW_COUNT();

    -- published courses leave the catalog; their students are told
    INSERT INTO notifications (user_id, type, title, body)
    SELECT e.user_id, 'course_withdrawn', 'Course no longer available',
           LEFT(CONCAT(LEFT(c.title, 120), ' was withdrawn because the instructor closed their account.'), 255)
    FROM courses c
    JOIN enrollments e ON e.course_id = c.id AND e.user_id <> p_user_id
    WHERE c.instructor_id = p_user_id AND c.status = 'published';
    UPDATE courses SET status = 'archived' WHERE instructor_id = p_user_id AND status <> 'archived';
    SET v_archived = ROW_COUNT();
  END IF;

  DELETE FROM notifications WHERE user_id = p_user_id;
  DELETE FROM device_tokens WHERE user_id = p_user_id;
  DELETE FROM watch_history WHERE user_id = p_user_id;
  DELETE FROM login_logs WHERE user_id = p_user_id;
  DELETE FROM reviews WHERE user_id = p_user_id;
  DELETE FROM live_class_attendance WHERE user_id = p_user_id;
  DELETE FROM enrollments WHERE user_id = p_user_id;
  DELETE FROM teacher_applications WHERE user_id = p_user_id;
  DELETE FROM reports WHERE user_id = p_user_id;
  DELETE FROM password_resets WHERE user_id = p_user_id;
  DELETE FROM activity_log WHERE user_id = p_user_id;
  DELETE FROM messages WHERE email = v_email;

  UPDATE users
  SET name = 'Deleted user',
      email = CONCAT('deleted-', id, '-', SUBSTRING(MD5(CONCAT(RAND(), UUID())), 1, 10), '@deleted.invalid'),
      password = CONCAT('!deleted!', MD5(CONCAT(RAND(), UUID()))),
      phone = NULL,
      address = NULL,
      status = 'blocked',
      deleted_at = UTC_TIMESTAMP(),
      token_valid_after = UNIX_TIMESTAMP()
  WHERE id = p_user_id;

  SELECT p_user_id AS id, 'deleted' AS status, v_archived AS courses_archived, v_cancelled AS live_classes_cancelled;
  COMMIT;
END //
DELIMITER ;

SELECT 'Account lifecycle procedures created successfully!' AS status;
