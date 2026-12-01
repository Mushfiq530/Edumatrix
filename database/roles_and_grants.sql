-- ============================================================
-- Edumatrix - Role-scoped MySQL accounts (ADR-003 / Section 5.2)
--
-- Three accounts, one per application role. None of them can
-- INSERT/UPDATE/DELETE on any table: every write goes through a
-- stored procedure (definer rights), and each account may only
-- EXECUTE the procedures its role needs.
--
-- A fourth, non-role account (edumatrix_push) exists only for the background push dispatcher
-- (ADR-008). It may EXECUTE exactly three Push* procedures and nothing else. Its password is
-- OPTIONAL: pass @edumatrix_push_pw to enable push; without it the account is created LOCKED
-- (unusable), so nothing changes for a deployment that does not use push.
--
-- Passwords are NEVER stored in this repo. Pass them per session:
--   mysql -u root -p --init-command="SET @edumatrix_student_pw='...', @edumatrix_teacher_pw='...', @edumatrix_admin_pw='...'" < run_all.sql
-- (12+ characters each; letters and digits are safest for quoting.)
-- Add , @edumatrix_push_pw='...' to that SET to enable push delivery (12+ characters too).
--
-- Host is 'localhost'. If the API runs on another machine, replace
-- 'localhost' below with that machine's address.
--
-- Re-running this file drops and recreates the accounts.
-- ============================================================

USE edumatrix;

-- Fail loudly if any password is missing or weak.
DROP PROCEDURE IF EXISTS _check_role_passwords;
DELIMITER //
CREATE PROCEDURE _check_role_passwords()
BEGIN
  IF @edumatrix_student_pw IS NULL OR CHAR_LENGTH(@edumatrix_student_pw) < 12
     OR @edumatrix_teacher_pw IS NULL OR CHAR_LENGTH(@edumatrix_teacher_pw) < 12
     OR @edumatrix_admin_pw IS NULL OR CHAR_LENGTH(@edumatrix_admin_pw) < 12 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT =
      'Set @edumatrix_student_pw, @edumatrix_teacher_pw and @edumatrix_admin_pw (12+ chars each) - see header of roles_and_grants.sql';
  END IF;
  IF @edumatrix_push_pw IS NOT NULL AND CHAR_LENGTH(@edumatrix_push_pw) < 12 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT =
      '@edumatrix_push_pw is optional but must be 12+ chars when set - see header of roles_and_grants.sql';
  END IF;
END //
DELIMITER ;
CALL _check_role_passwords();
DROP PROCEDURE _check_role_passwords;

DROP USER IF EXISTS 'edumatrix_student'@'localhost';
DROP USER IF EXISTS 'edumatrix_teacher'@'localhost';
DROP USER IF EXISTS 'edumatrix_admin'@'localhost';
DROP USER IF EXISTS 'edumatrix_push'@'localhost';

SET @sql = CONCAT('CREATE USER ''edumatrix_student''@''localhost'' IDENTIFIED BY ', QUOTE(@edumatrix_student_pw));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = CONCAT('CREATE USER ''edumatrix_teacher''@''localhost'' IDENTIFIED BY ', QUOTE(@edumatrix_teacher_pw));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = CONCAT('CREATE USER ''edumatrix_admin''@''localhost'' IDENTIFIED BY ', QUOTE(@edumatrix_admin_pw));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
-- Push account: real password when given, otherwise a throwaway random one AND ACCOUNT LOCK.
SET @sql = CONCAT('CREATE USER ''edumatrix_push''@''localhost'' IDENTIFIED BY ',
                  QUOTE(COALESCE(@edumatrix_push_pw, CONCAT(UUID(), UUID()))),
                  IF(@edumatrix_push_pw IS NULL, ' ACCOUNT LOCK', ''));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = NULL;

-- ------------------------------------------------------------
-- Public catalog reads, identical for all three accounts.
-- Note: 'users' is never readable directly; profiles come from the
-- column-hiding view public_user_profile.
-- ------------------------------------------------------------
-- (No direct SELECT on courses either: drafts and paid-course data are only
-- reachable through ListPublishedCourses / GetCourse / ListMyCourses.)
-- (No direct SELECT on videos: lesson links are paid content. They are only
-- readable through GetCourse, which returns video_url to owner/admin/enrolled.)
GRANT SELECT ON edumatrix.categories          TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT SELECT ON edumatrix.public_user_profile TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';

-- ------------------------------------------------------------
-- edumatrix_student: learner actions
-- ------------------------------------------------------------
GRANT EXECUTE ON PROCEDURE edumatrix.EnrollInCourse           TO 'edumatrix_student'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.PurchaseBook             TO 'edumatrix_student'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.RecordWatchProgress      TO 'edumatrix_student'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.SubmitTeacherApplication TO 'edumatrix_student'@'localhost';

-- ------------------------------------------------------------
-- edumatrix_teacher: learner actions + course management.
-- (No SubmitTeacherApplication - teachers are already teachers.)
-- ------------------------------------------------------------
GRANT EXECUTE ON PROCEDURE edumatrix.EnrollInCourse      TO 'edumatrix_teacher'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.PurchaseBook        TO 'edumatrix_teacher'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.RecordWatchProgress TO 'edumatrix_teacher'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.CreateCourse        TO 'edumatrix_teacher'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.UpdateCourse        TO 'edumatrix_teacher'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.DeleteCourse        TO 'edumatrix_teacher'@'localhost';

-- ------------------------------------------------------------
-- edumatrix_admin: moderation + course management.
-- Deliberately NO raw UPDATE/DELETE on users: AdminSetUserStatus and
-- ReviewTeacherApplication run with definer rights and need no
-- table privileges from the caller.
-- ------------------------------------------------------------
GRANT EXECUTE ON PROCEDURE edumatrix.CreateCourse             TO 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.UpdateCourse             TO 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.DeleteCourse             TO 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.AdminSetUserStatus       TO 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.ReviewTeacherApplication TO 'edumatrix_admin'@'localhost';

-- ------------------------------------------------------------
-- Read procedures (Phase 2). ListPublishedCourses is the public catalog;
-- GetUserProfile enforces self-or-admin inside the procedure.
-- ------------------------------------------------------------
GRANT EXECUTE ON PROCEDURE edumatrix.ListPublishedCourses TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.ListCategories TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.GetUserProfile       TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.AdminListUsers       TO 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.AdminDashboardStats    TO 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.AdminDeleteUser        TO 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.AdminListLoginLogs     TO 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.AdminListReports       TO 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.AdminSetReportStatus   TO 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.AdminAddBook           TO 'edumatrix_admin'@'localhost';

-- ------------------------------------------------------------
-- Pre-auth (register/login). Anonymous requests run on the student
-- account, so only that account gets these.
-- ------------------------------------------------------------
GRANT EXECUTE ON PROCEDURE edumatrix.RegisterUser    TO 'edumatrix_student'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.GetUserForLogin TO 'edumatrix_student'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.RecordLogin       TO 'edumatrix_student'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.GetUserForRefresh TO 'edumatrix_student'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.ListBooks         TO 'edumatrix_student'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.GetBook           TO 'edumatrix_student'@'localhost';

-- ------------------------------------------------------------
-- Course reads. GetCourse is also called anonymously (runs on the
-- student account); it decides what an anonymous/enrolled/owner caller sees.
-- ------------------------------------------------------------
GRANT EXECUTE ON PROCEDURE edumatrix.GetCourse     TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.ListMyCourses TO 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';

-- Lesson management (owner-or-admin checked inside the procedures).
GRANT EXECUTE ON PROCEDURE edumatrix.AddVideo    TO 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.DeleteVideo TO 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';

-- Reports: any role may file its own; self-or-admin read checked inside.
GRANT EXECUTE ON PROCEDURE edumatrix.SubmitReport    TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.ListUserReports TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';

-- Dashboard / analytics (self-or-admin checked inside the procedure).
GRANT EXECUTE ON PROCEDURE edumatrix.GetUserDashboard TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';

-- Teacher applications: students see their own, admins see all (checked inside).
GRANT EXECUTE ON PROCEDURE edumatrix.ListTeacherApplications TO 'edumatrix_student'@'localhost', 'edumatrix_admin'@'localhost';

-- Wallet: teachers (and admins) read only their own wallet; the caller id is fixed by the
-- route. CreditTeacherForSale is deliberately granted to NO account (see its header).
GRANT EXECUTE ON PROCEDURE edumatrix.GetMyWallet TO 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';

-- Notifications inbox + device tokens: every role, own rows only (enforced inside).
GRANT EXECUTE ON PROCEDURE edumatrix.ListMyNotifications TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.MarkNotificationsRead TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.RegisterDeviceToken TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.UnregisterDeviceToken TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';

-- Certificates: GetMyCertificate for any signed-in role (own enrollment only, checked inside);
-- VerifyCertificate is public, so - like login - it runs on the student account.
GRANT EXECUTE ON PROCEDURE edumatrix.GetMyCertificate TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.VerifyCertificate TO 'edumatrix_student'@'localhost';

-- Push dispatcher (ADR-008): a background job, not a user. These three procedures are granted to
-- NO role account - a student/teacher/admin connection must never read anyone's device tokens.
GRANT EXECUTE ON PROCEDURE edumatrix.PushListPending TO 'edumatrix_push'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.PushClaim       TO 'edumatrix_push'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.PushRemoveToken TO 'edumatrix_push'@'localhost';

-- ------------------------------------------------------------
-- Live classes (Phase 8). Owner/admin checks happen INSIDE each procedure; the grants only
-- decide which connection may call it at all.
--   manage (teacher, admin):  Schedule / Update / Cancel / Start / End / attendance
--   everyone signed in:       Join (must be enrolled - checked inside), course + personal lists
--   PushLiveTick:             the background job only (edumatrix_push), like the Push* procedures
-- ------------------------------------------------------------
GRANT EXECUTE ON PROCEDURE edumatrix.ScheduleLiveClass      TO 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.UpdateLiveClass        TO 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.CancelLiveClass        TO 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.StartLiveClass         TO 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.EndLiveClass           TO 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.GetLiveClassAttendance TO 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.JoinLiveClass          TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.ListCourseLiveClasses  TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.ListMyLiveClasses      TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.PushLiveTick           TO 'edumatrix_push'@'localhost';

-- ------------------------------------------------------------
-- Account lifecycle (Phase 8). Self-service for every role (the target is always the token user);
-- the two reset procedures are pre-auth, so - like login - only the student account gets them.
-- ------------------------------------------------------------
GRANT EXECUTE ON PROCEDURE edumatrix.GetPasswordHashForUser TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.ChangeMyPassword       TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.DeleteMyAccount        TO 'edumatrix_student'@'localhost', 'edumatrix_teacher'@'localhost', 'edumatrix_admin'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.RequestPasswordReset   TO 'edumatrix_student'@'localhost';
GRANT EXECUTE ON PROCEDURE edumatrix.ResetPasswordWithToken TO 'edumatrix_student'@'localhost';

FLUSH PRIVILEGES;

SELECT 'Role accounts and grants created successfully!' AS status;
