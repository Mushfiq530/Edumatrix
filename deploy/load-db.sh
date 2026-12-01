#!/usr/bin/env bash
# Creates the database, tables, procedures and the 4 role accounts, using the passwords in backend/.env.
# FRESH install only (it also loads the demo seed data). To upgrade an existing database use
# database/migrations/002_live_classes_and_accounts.sql instead.
#   sudo ./deploy/load-db.sh            (root talks to MySQL through the local socket)
#   MYSQL_ARGS="-uroot -pSECRET" ./deploy/load-db.sh   (if root has a password)
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
ENVF="$HERE/backend/.env"
[ -f "$ENVF" ] || { echo "Run deploy/make-env.sh first."; exit 1; }
get() { grep -E "^$1=" "$ENVF" | head -1 | cut -d= -f2-; }
if mysql ${MYSQL_ARGS:--uroot} -N -e "SHOW DATABASES LIKE 'edumatrix'" | grep -q edumatrix; then
  echo "Database 'edumatrix' already exists - refusing to overwrite it. Use the migration to upgrade."; exit 1
fi
cd "$HERE/database"
mysql ${MYSQL_ARGS:--uroot} --default-character-set=utf8mb4 \
  --init-command="SET @edumatrix_student_pw='$(get DB_STUDENT_PASSWORD)', @edumatrix_teacher_pw='$(get DB_TEACHER_PASSWORD)', @edumatrix_admin_pw='$(get DB_ADMIN_PASSWORD)', @edumatrix_push_pw='$(get DB_PUSH_PASSWORD)'" \
  < run_all.sql > /tmp/edumatrix-db-load.log
echo "Database loaded. The demo seed users/courses are in it: delete them before launch (see docs/DEPLOY.md)."
