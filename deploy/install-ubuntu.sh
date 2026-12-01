#!/usr/bin/env bash
# One-shot installer for a fresh Ubuntu 22.04/24.04 VPS (run as root, from the unzipped project folder).
#   export SMTP_HOST=... SMTP_USER=... SMTP_PASS=... MAIL_FROM="Edumatrix <no-reply@yourdomain>"   # optional but needed for reset e-mails
#   sudo ./deploy/install-ubuntu.sh api.yourdomain.com support@yourdomain.com "Your Organisation"
# Prerequisite: the domain's DNS A record already points at this server.
set -euo pipefail
DOMAIN="${1:?usage: install-ubuntu.sh <domain> <support-email> [organisation]}"
SUPPORT="${2:?usage: install-ubuntu.sh <domain> <support-email> [organisation]}"
ORG="${3:-Edumatrix}"
SRC="$(cd "$(dirname "$0")/.." && pwd)"
[ "$(id -u)" = 0 ] || { echo "Run as root (sudo)."; exit 1; }

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl ca-certificates gnupg mysql-server nginx certbot python3-certbot-nginx ufw openssl
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs

id edumatrix >/dev/null 2>&1 || useradd --system --home /opt/edumatrix --shell /usr/sbin/nologin edumatrix
mkdir -p /opt/edumatrix
# copy the project (without secrets/dev folders), keep an existing .env on re-runs
rsync -a --delete --exclude node_modules --exclude 'backend/.env' --exclude mobile --exclude .git "$SRC/" /opt/edumatrix/ 2>/dev/null || {
  apt-get install -y rsync; rsync -a --delete --exclude node_modules --exclude 'backend/.env' --exclude mobile --exclude .git "$SRC/" /opt/edumatrix/; }

cd /opt/edumatrix
ADMIN_NOTE=""
if [ ! -f backend/.env ]; then
  ./deploy/make-env.sh "$DOMAIN" "$SUPPORT" "$ORG"
  ./deploy/load-db.sh
  # remove the demo data (it contains a published admin password) and create the real admin
  ADMIN_NOTE="$(./deploy/finish-production.sh "$SUPPORT" "$ORG Admin")"
fi
(cd backend && npm ci --omit=dev)
chown -R edumatrix:edumatrix /opt/edumatrix
chmod 600 backend/.env

install -m 644 deploy/edumatrix.service /etc/systemd/system/edumatrix.service
systemctl daemon-reload
systemctl enable --now edumatrix

sed "s/DOMAIN/${DOMAIN}/g" deploy/nginx.conf > /etc/nginx/sites-available/edumatrix
ln -sf /etc/nginx/sites-available/edumatrix /etc/nginx/sites-enabled/edumatrix
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw --force enable
certbot --nginx -d "$DOMAIN" -m "$SUPPORT" --agree-tos --no-eff-email --redirect -n

sleep 3
curl -fsS "https://${DOMAIN}/api/health" && echo && echo "OK - API is live at https://${DOMAIN}"
[ -n "$ADMIN_NOTE" ] && echo "$ADMIN_NOTE"
echo "Next: put https://${DOMAIN}/api into mobile/src/config.ts, set up MySQL backups (docs/DEPLOY.md)."
