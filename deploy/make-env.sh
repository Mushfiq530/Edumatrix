#!/usr/bin/env bash
# Creates backend/.env with fresh random secrets and database passwords.
#   ./deploy/make-env.sh api.example.com support@example.com "My Organisation"
# SMTP (optional, for password-reset e-mail): export SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASS MAIL_FROM first.
set -euo pipefail
DOMAIN="${1:?usage: make-env.sh <domain> <support-email> [organisation]}"
SUPPORT="${2:?usage: make-env.sh <domain> <support-email> [organisation]}"
ORG="${3:-Edumatrix}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$HERE/backend/.env"
[ -e "$OUT" ] && { echo "$OUT already exists - refusing to overwrite (your passwords would be lost)."; exit 1; }
rnd() { openssl rand -hex "$1"; }
umask 077
cat > "$OUT" <<ENV
NODE_ENV=production
PORT=5000
HOST=127.0.0.1
TRUST_PROXY=1
PUBLIC_URL=https://${DOMAIN}
CORS_ORIGINS=https://${DOMAIN}
APP_NAME=Edumatrix
ORG_NAME=${ORG}
SUPPORT_EMAIL=${SUPPORT}
PRIVACY_UPDATED=$(date +'%B %Y')

DB_HOST=127.0.0.1
DB_NAME=edumatrix
DB_STUDENT_USER=edumatrix_student
DB_STUDENT_PASSWORD=$(rnd 16)
DB_TEACHER_USER=edumatrix_teacher
DB_TEACHER_PASSWORD=$(rnd 16)
DB_ADMIN_USER=edumatrix_admin
DB_ADMIN_PASSWORD=$(rnd 16)
DB_PUSH_USER=edumatrix_push
DB_PUSH_PASSWORD=$(rnd 16)

JWT_SECRET=$(rnd 32)
JWT_REFRESH_SECRET=$(rnd 32)

SMTP_HOST=${SMTP_HOST:-}
SMTP_PORT=${SMTP_PORT:-587}
SMTP_SECURE=${SMTP_SECURE:-false}
SMTP_USER=${SMTP_USER:-}
SMTP_PASS=${SMTP_PASS:-}
MAIL_FROM=${MAIL_FROM:-Edumatrix <no-reply@${DOMAIN}>}
ENV
echo "Wrote $OUT (permissions 600)."
[ -z "${SMTP_HOST:-}" ] && echo "WARNING: SMTP_HOST is empty - password-reset e-mails will NOT be delivered until you fill in the SMTP_* lines."
exit 0
