'use strict';
// Outgoing e-mail (password-reset links). nodemailer is only loaded when SMTP is configured.
//
//   SMTP_HOST, SMTP_PORT (587), SMTP_SECURE (true for port 465), SMTP_USER, SMTP_PASS, MAIL_FROM
//
// Without SMTP_HOST nothing is sent: in development the link is printed to the console so you can
// test the flow; in production the link is NOT logged (it is a login credential) and a warning
// is printed at startup instead - configure SMTP before launch.

function createMailer({ env = process.env, log = console, nodemailer } = {}) {
  const appName = env.APP_NAME || 'Edumatrix';
  const from = env.MAIL_FROM || `${appName} <no-reply@localhost>`;
  const isProd = env.NODE_ENV === 'production';

  let transport = null;
  if (env.SMTP_HOST) {
    const lib = nodemailer || require('nodemailer');
    transport = lib.createTransport({
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT) || 587,
      secure: env.SMTP_SECURE === 'true',
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS || '' } : undefined,
    });
  } else if (isProd) {
    log.warn('SMTP_HOST is not set: password-reset e-mails cannot be delivered (see .env.example).');
  }

  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function sendPasswordReset({ to, name, link, ttlMin = 30 }) {
    const subject = `${appName}: reset your password`;
    const text =
      `Hi ${name},\n\nUse this link to choose a new password (valid for ${ttlMin} minutes, one use):\n${link}\n\n` +
      `If you did not ask for this, ignore this e-mail - your password stays the same.\n`;
    const html =
      `<p>Hi ${escapeHtml(name)},</p><p>Use this link to choose a new password ` +
      `(valid for ${ttlMin} minutes, one use):</p><p><a href="${escapeHtml(link)}">Reset my password</a></p>` +
      `<p>If you did not ask for this, ignore this e-mail - your password stays the same.</p>`;

    if (!transport) {
      if (!isProd) log.log(`[mail disabled] password reset for ${to}: ${link}`);
      return { sent: false };
    }
    await transport.sendMail({ from, to, subject, text, html });
    return { sent: true };
  }

  return { sendPasswordReset, enabled: !!transport };
}

module.exports = { createMailer };
