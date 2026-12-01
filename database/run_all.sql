-- ============================================================
-- Edumatrix - Master Setup Script
-- Run this file to set up the entire database:
--   cd database
--   mysql -u root -p --default-character-set=utf8mb4 --init-command="SET @edumatrix_student_pw='...', @edumatrix_teacher_pw='...', @edumatrix_admin_pw='...'" < run_all.sql
-- (SOURCE paths are relative to the directory you run from. The three
--  role-account passwords are 12+ chars each and are never committed;
--  see roles_and_grants.sql. Add @edumatrix_push_pw='...' to enable push
--  notifications; without it the push account is created locked.)
-- ============================================================

-- Order matters: base schema -> extended tables -> seed data ->
-- rating column (backfilled from seeded reviews) -> triggers that write
-- courses.rating -> procedures -> views -> sample queries.
SOURCE schema.sql
SOURCE schema_extended.sql
SOURCE schema_live.sql
SOURCE seed.sql
SOURCE add_rating_column.sql
SOURCE triggers.sql
SOURCE procedures.sql
SOURCE procedures_live.sql
SOURCE procedures_account.sql
SOURCE views.sql
SOURCE roles_and_grants.sql
SOURCE queries.sql

SELECT '==========================================' AS '';
SELECT '  Edumatrix Database Setup Complete!' AS '';
SELECT '==========================================' AS '';
