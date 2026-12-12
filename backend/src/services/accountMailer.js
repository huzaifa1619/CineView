const nodemailer = require('nodemailer');

let transport;
let mock;

function setTestMailTransport(send) {
  if (process.env.NODE_ENV !== 'test') throw new Error('Test mail transport is unavailable.');
  mock = send;
}

async function sendMail(to, subject, text, html) {
  if (mock && process.env.NODE_ENV === 'test') return mock({ to, subject, text, html });
  const { SMTP_HOST, SMTP_FROM, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_SECURE } = process.env;
  if (!SMTP_HOST || !SMTP_FROM) throw new Error('SMTP is not configured.');
  const secure = SMTP_SECURE === 'true';
  if (!transport) {
    transport = nodemailer.createTransport({
      host: SMTP_HOST, port: Number(SMTP_PORT || (secure ? 465 : 587)), secure, requireTLS: !secure,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
      connectionTimeout: 7000, greetingTimeout: 7000, socketTimeout: 12000,
      disableFileAccess: true, disableUrlAccess: true,
    });
  }
  return transport.sendMail({ from: SMTP_FROM, to, subject, text, html });
}

function sendVerification(to, code) {
  const text = 'Your CineView verification code is ' + code + '. It expires in 10 minutes. If you did not request this change, ignore this email.';
  const html = '<div style="background:#141215;color:#fff;padding:28px;font-family:Arial,sans-serif">' +
    '<h1>Cine<span style="color:#ff4754">View</span></h1><p>Verify your new email address</p>' +
    '<p style="color:#ff5968;font-size:32px;letter-spacing:.25em"><strong>' + code + '</strong></p>' +
    '<p>This code expires in 10 minutes. If you did not request this change, ignore this email.</p></div>';
  return sendMail(to, 'CineView email verification code', text, html);
}

function notifyOriginalEmail(to) {
  const text = 'Your CineView sign-in address was changed and all sessions were signed out. If you did not make this change, contact CineView support.';
  return sendMail(to, 'Your CineView email address changed', text, '<h1>CineView</h1><p>' + text + '</p>');
}

module.exports = { sendVerification, notifyOriginalEmail, setTestMailTransport };
