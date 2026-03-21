import { NotificationTemplateDefinition } from '../types';

export const sessionBookingConfirmationTemplate: NotificationTemplateDefinition = {
    id: 'session-booking-confirmation',
    name: 'Session Booking Confirmation',
    channel: 'all',
    subject: 'Your Session with {{therapistName}} is Booked! 📅',
    variables: [
        'firstName',
        'therapistName',
        'sessionDate',
        'sessionTime',
        'sessionType',
        'meetingLink',
        'duration',
    ],
    bodyText: `Hi {{firstName}},

Great news! Your therapy session has been confirmed. 🎉

── Session Details ────────────────────────
Therapist    : {{therapistName}}
Date         : {{sessionDate}}
Time         : {{sessionTime}}
Duration     : {{duration}} minutes
Session Type : {{sessionType}}
──────────────────────────────────────────

Join your session here:
{{meetingLink}}

📌 Tips:
• Join 2–3 minutes early to test your connection
• Find a quiet, private space
• Have a glass of water handy

Need to reschedule? Log in to your Bedrock Health account or email support@bedrockhealthsolutions.com

Take care,
The MindHelp Team`,

    bodyHtml: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Session Booking Confirmed</title>
  <style>
    body { margin: 0; padding: 0; background-color: #f4f7f6; font-family: 'Segoe UI', Helvetica, Arial, sans-serif; }
    .wrapper { width: 100%; background-color: #f4f7f6; padding: 40px 0; }
    .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #6b21a8 0%, #7e22ce 100%); padding: 36px 40px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 24px; font-weight: 700; }
    .header .sub { color: #e9d5ff; font-size: 14px; margin-top: 8px; }
    .body { padding: 36px 40px 28px; }
    .greeting { font-size: 18px; font-weight: 600; color: #4c1d95; margin-bottom: 20px; }
    .card { background: #faf5ff; border: 1px solid #e9d5ff; border-radius: 10px; padding: 24px; margin-bottom: 28px; }
    .card-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid #ede9fe; }
    .card-row:last-child { border-bottom: none; }
    .card-label { font-size: 13px; color: #7c3aed; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
    .card-value { font-size: 14px; color: #1f2937; font-weight: 500; text-align: right; }
    .date-badge { background: linear-gradient(135deg, #6b21a8, #7e22ce); color: white; padding: 16px 24px; border-radius: 10px; text-align: center; margin-bottom: 28px; }
    .date-badge .day { font-size: 36px; font-weight: 800; line-height: 1; margin-bottom: 4px; }
    .date-badge .date-text { font-size: 16px; opacity: 0.9; }
    .date-badge .time-text { font-size: 20px; font-weight: 600; margin-top: 8px; }
    .cta { text-align: center; margin: 28px 0; }
    .cta a { display: inline-block; background: linear-gradient(135deg, #6b21a8, #7e22ce); color: #ffffff; text-decoration: none; padding: 14px 36px; border-radius: 8px; font-size: 16px; font-weight: 600; }
    .tips { background: #f0fdf4; border-left: 4px solid #22c55e; border-radius: 0 8px 8px 0; padding: 16px 20px; margin-bottom: 20px; }
    .tips h4 { margin: 0 0 10px; color: #15803d; font-size: 14px; }
    .tips ul { margin: 0; padding-left: 18px; }
    .tips li { font-size: 13px; color: #4a5568; line-height: 1.8; }
    .text { font-size: 14px; color: #718096; line-height: 1.7; }
    .footer { background: #f8fffe; padding: 20px 40px; text-align: center; }
    .footer p { font-size: 12px; color: #a0aec0; margin: 4px 0; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <div class="header">
        <h1>📅 Session Confirmed!</h1>
        <p class="sub">🌿 MindHelp Telehealth</p>
      </div>
      <div class="body">
        <p class="greeting">Hi {{firstName}}, your session is booked! 🎉</p>
        <div class="card">
          <div class="card-row">
            <span class="card-label">Therapist</span>
            <span class="card-value">{{therapistName}}</span>
          </div>
          <div class="card-row">
            <span class="card-label">Date</span>
            <span class="card-value">{{sessionDate}}</span>
          </div>
          <div class="card-row">
            <span class="card-label">Time</span>
            <span class="card-value">{{sessionTime}}</span>
          </div>
          <div class="card-row">
            <span class="card-label">Duration</span>
            <span class="card-value">{{duration}} minutes</span>
          </div>
          <div class="card-row">
            <span class="card-label">Session Type</span>
            <span class="card-value">{{sessionType}}</span>
          </div>
        </div>
        <div class="cta">
          <a href="{{meetingLink}}">Join Your Session</a>
        </div>
        <div class="tips">
          <h4>📌 Before Your Session</h4>
          <ul>
            <li>Join 2–3 minutes early to check your audio &amp; video</li>
            <li>Find a quiet, private, and comfortable space</li>
            <li>Have a glass of water nearby</li>
            <li>Close unnecessary browser tabs for better performance</li>
          </ul>
        </div>
        <p class="text">
          Need to reschedule? Log into your
          <a href="https://bedrockhealthsolutions.com" style="color:#7e22ce;">Bedrock Health account</a>
          or email us at
          <a href="mailto:support@bedrockhealthsolutions.com" style="color:#7e22ce;">support@bedrockhealthsolutions.com</a>.
        </p>
      </div>
      <div class="footer">
        <p>© 2026 MindHelp. All rights reserved.</p>
      </div>
    </div>
  </div>
</body>
</html>`,
};
