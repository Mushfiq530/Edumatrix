-- ============================================================
-- Migration 002 - live classes, password reset, account deletion.
-- For a database that was ALREADY created from the older run_all.sql. A fresh install does not
-- need this: run_all.sql already contains everything.
--
--   cd database/migrations
--   mysql -u root -p --default-character-set=utf8mb4 \
--     --init-command="SET @edumatrix_student_pw='...', @edumatrix_teacher_pw='...', @edumatrix_admin_pw='...', @edumatrix_push_pw='...'" \
--     < 002_live_classes_and_accounts.sql
--
-- Safe to run twice. It keeps all data; the role accounts are re-created (as roles_and_grants.sql
-- always does), so pass the SAME passwords you already use in backend/.env.
-- ============================================================
USE edumatrix;

-- MySQL has no "ADD COLUMN IF NOT EXISTS", so check information_schema first.
DROP PROCEDURE IF EXISTS _mig002_add_column;
DELIMITER //
CREATE PROCEDURE _mig002_add_column(IN p_table VARCHAR(64), IN p_column VARCHAR(64), IN p_definition VARCHAR(255))
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS
                 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table AND COLUMN_NAME = p_column) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN `', p_column, '` ', p_definition);
    PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;
END //
DELIMITER ;
CALL _mig002_add_column('users', 'deleted_at', 'DATETIME NULL');
CALL _mig002_add_column('users', 'token_valid_after', 'BIGINT NULL');
DROP PROCEDURE _mig002_add_column;

SOURCE ../schema_live.sql
SOURCE ../procedures.sql
SOURCE ../procedures_live.sql
SOURCE ../procedures_account.sql
SOURCE ../roles_and_grants.sql
