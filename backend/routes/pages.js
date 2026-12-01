// Public HTML pages Google Play and password reset need: /privacy, /delete-account, /reset-password.
// Plain server-rendered HTML (no build step). Each page sets its own strict CSP header.
const express = require('express');
const router = express.Router();

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = () => esc(process.env.APP_NAME || 'Edumatrix');
const org = () => esc(process.env.ORG_NAME || process.env.APP_NAME || 'Edumatrix');
const updated = () => esc(process.env.PRIVACY_UPDATED || 'October 2026');
const contact = () => esc(process.env.SUPPORT_EMAIL || 'support@example.com');

const layout = (title, body, script = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} - ${app()}</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:720px;margin:0 auto;padding:24px;color:#1b1f23}
h1{font-size:1.6rem}h2{font-size:1.15rem;margin-top:1.6rem}input,button{font:inherit;padding:10px;margin:6px 0;width:100%;box-sizing:border-box}
button{background:#2563eb;color:#fff;border:0;border-radius:6px;cursor:pointer}#msg{margin-top:12px;font-weight:600}
@media(prefers-color-scheme:dark){body{background:#111;color:#eee}input{background:#222;color:#eee;border:1px solid #444}}</style>
</head><body>${body}${script}</body></html>`;

function send(res, html, scriptSrc) {
  res.set({
    'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; img-src data:; ${scriptSrc ? "script-src 'unsafe-inline'; connect-src 'self'; form-action 'self';" : ''} base-uri 'none'; frame-ancestors 'none'`,
    'Cache-Control': 'no-store',
  });
  res.type('html').send(html);
}

router.get('/privacy', (req, res) => send(res, layout('Privacy Policy', `
<h1>${app()} Privacy Policy</h1>
<p>${app()} is an online learning app operated by ${org()}. This page explains what we collect and why. Last updated: ${updated()}.</p>
<h2>What we collect</h2>
<ul><li><b>Account data:</b> name, e-mail address and a password (stored only as a one-way hash).</li>
<li><b>Learning data:</b> courses you enrol in, video progress, certificates, reviews, live-class attendance and book purchases.</li>
<li><b>Technical data:</b> IP address and device type at sign-in (security log), and a push-notification token if you allow notifications.</li>
<li><b>Messages and reports</b> you send to us.</li></ul>
<h2>How we use it</h2>
<p>To run your account, show your progress, issue certificates, send class reminders and notifications, keep the service secure, and answer support requests. We do not sell your data and do not show ads.</p>
<h2>Who sees it</h2>
<p>Teachers see the name of students who attend their live classes. Certificates can be verified publicly by their code (name, course, date). Service providers that host our servers, send e-mail and deliver push notifications process data on our behalf. Live classes happen on a third-party meeting service (for example Google Meet, Zoom or Jitsi), which has its own privacy policy.</p>
<h2>Your choices</h2>
<ul><li>Delete your account in the app (Profile &rarr; Delete account) or at <a href="/delete-account">/delete-account</a>.</li>
<li>Reset or change your password at any time.</li><li>Turn off notifications in your phone settings.</li></ul>
<h2>Retention</h2>
<p>When you delete your account your personal data is erased within days. Purchase and payment records are kept without your name for accounting and legal reasons. Backups are overwritten on their normal cycle.</p>
<h2>Children</h2><p>The service is intended for users who can lawfully agree to these terms; younger learners should use it with a parent or guardian.</p>
<h2>Contact</h2><p><a href="mailto:${contact()}">${contact()}</a></p>
<p><small>Template text: have it reviewed for your organisation before publishing.</small></p>`)));

router.get('/delete-account', (req, res) => send(res, layout('Delete your account', `
<h1>Delete your ${app()} account</h1>
<h2>In the app</h2><p>Open <b>Profile &rarr; Delete account</b> and confirm with your password. This is immediate.</p>
<h2>What is deleted</h2><ul><li>Your name, e-mail, phone and address.</li><li>Enrolments, progress, certificates, reviews, reports, notifications, devices, sign-in history and live-class attendance.</li></ul>
<h2>What is kept</h2><ul><li>Book purchase and payment records, without any link to your identity.</li>
<li>If you are a teacher, your courses are withdrawn from the catalog (not erased) so your students keep their records; upcoming live classes are cancelled. Withdraw your wallet balance first.</li></ul>
<h2>Cannot open the app?</h2><p>E-mail <a href="mailto:${contact()}">${contact()}</a> from your registered address and we will delete the account for you.</p>`)));

router.get('/reset-password', (req, res) => send(res, layout('Reset password', `
<h1>Choose a new password</h1>
<input id="p1" type="password" autocomplete="new-password" placeholder="New password (8+ characters)">
<input id="p2" type="password" autocomplete="new-password" placeholder="Repeat new password">
<button id="go">Save password</button><div id="msg" role="status"></div>`, `<script>
const msg=document.getElementById('msg');const token=new URLSearchParams(location.search).get('token')||'';
document.getElementById('go').onclick=async()=>{
  const a=document.getElementById('p1').value,b=document.getElementById('p2').value;
  if(!token){msg.textContent='This link is incomplete. Request a new one from the app.';return}
  if(a.length<8){msg.textContent='Use at least 8 characters.';return}
  if(a!==b){msg.textContent='The passwords do not match.';return}
  try{const r=await fetch('/api/auth/reset-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,password:a})});
  const j=await r.json();msg.textContent=j.message||'Done';if(r.ok){history.replaceState(null,'','/reset-password')}}
  catch(e){msg.textContent='Network error, try again.'}};
</script>`), true));

module.exports = router;
