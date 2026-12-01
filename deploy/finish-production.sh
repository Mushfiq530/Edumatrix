#!/usr/bin/env bash
# Run ONCE on a fresh install, before launch. It
#   1. deletes ALL demo data (the demo users - including the admin whose password is in the README -,
#      courses, books, purchases, reviews, messages). Categories are kept.
#   2. creates YOUR admin account with a random password, printed once.
#   sudo ./deploy/finish-production.sh you@yourdomain.com "Your Name"
# Safety: it refuses to run if any non-demo user exists, so it can never wipe a live database.
set -euo pipefail
EMAIL="${1:?usage: finish-production.sh <admin-email> [admin name]}"
NAME="${2:-Administrator}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
[[ "$EMAIL" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo "That does not look like an e-mail address."; exit 1; }
[[ "$NAME" =~ ^[^\'\\\"]{1,80}$ ]] || { echo "Name must be 1-80 characters without quotes or backslashes."; exit 1; }
M="mysql ${MYSQL_ARGS:--uroot} edumatrix"

REAL=$($M -N -e "SELECT COUNT(*) FROM users WHERE email NOT LIKE '%@email.com' AND email <> 'admin@edumatrix.com'")
if [ "$REAL" != "0" ]; then
  echo "REFUSING: $REAL non-demo user(s) exist, so this does not look like a fresh database. Nothing was changed."; exit 1
fi

PASS="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | cut -c1-16)"
HASH="$(cd "$HERE/backend" && node -e "console.log(require('bcryptjs').hashSync(process.argv[1], 10))" "$PASS")"

$M <<SQL
DELETE FROM users;        -- cascades: courses, videos, enrollments, purchases, reviews, wallet, notifications, ...
DELETE FROM courses;
DELETE FROM books;
DELETE FROM messages;
DELETE FROM activity_log;
INSERT INTO users (name, email, password, role) VALUES ('$NAME', '$EMAIL', '$HASH', 'admin');
SQL

echo "=============================================================="
echo " Demo data removed. Your admin account:"
echo "   e-mail:   $EMAIL"
echo "   password: $PASS"
echo " Save it now (shown once) and change it in the app: Profile > Change password."
echo "=============================================================="
