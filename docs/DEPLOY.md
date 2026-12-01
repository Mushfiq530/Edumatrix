# Deploying the backend (Ubuntu VPS, about 20 minutes)

## You need first
1. A VPS with Ubuntu 22.04 or 24.04 (1 GB RAM is enough to start) and root access.
2. A domain name (for example `api.yourschool.bd`) with a DNS **A record** pointing to the server's IP.
3. SMTP details for e-mail (needed for "forgot password"). Any provider works (your hosting mail, Brevo, Mailgun, Gmail app password).

## Install
```bash
# on the server, in the unzipped project folder
export SMTP_HOST=smtp.example.com SMTP_PORT=587 SMTP_USER=you SMTP_PASS=secret MAIL_FROM="Edumatrix <no-reply@yourdomain.com>"
sudo -E ./deploy/install-ubuntu.sh api.yourdomain.com you@yourdomain.com "Your Organisation"
```
It installs Node 20, MySQL, nginx and certbot; creates `backend/.env` with fresh random secrets; loads the
database; **deletes the demo data** (the demo admin password was published in the README) and creates your admin
account with a random password printed once at the end; runs the API as a systemd service with HTTPS and a firewall.
Check: `https://api.yourdomain.com/api/health`, `/privacy`, `/delete-account`.

Manual steps instead: `deploy/make-env.sh`, `deploy/load-db.sh`, `deploy/finish-production.sh`, `deploy/edumatrix.service`, `deploy/nginx.conf`.
`finish-production.sh` refuses to run if any non-demo user exists, so it cannot wipe a live database.

## Operate
- Logs: `journalctl -u edumatrix -f`; restart: `systemctl restart edumatrix`.
- **Backups (do this on day one):** `mysqldump --single-transaction --routines --triggers edumatrix | gzip > /var/backups/edumatrix-$(date +%F).sql.gz`
  from a daily cron job, and copy the files off the server. Test a restore once.
- Update: copy the new code over `/opt/edumatrix` (keep `backend/.env`), `cd backend && npm ci --omit=dev`, apply any new
  file in `database/migrations/`, `systemctl restart edumatrix`.
- Secrets live only in `backend/.env` (chmod 600). Never commit it.
- Push notifications are optional: set `FCM_SERVICE_ACCOUNT_FILE` (see `.env.example`). In-app inbox and live-class reminders work without it.
- One server process only (the rate limiter is in memory).

## Why not Docker
The MySQL role accounts are created for `@localhost`, so the app must run on the same machine as MySQL. That is simplest and
safest for a first launch. Moving MySQL to another host later means changing the host part in `roles_and_grants.sql`.
