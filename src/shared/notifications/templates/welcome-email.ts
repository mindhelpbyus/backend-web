import { NotificationTemplateDefinition } from '../types';

export const welcomeEmailTemplate: NotificationTemplateDefinition = {
    id: 'welcome-email',
    name: 'Welcome Email',
    channel: 'email',
    subject: 'Welcome to MindHelp, {{firstName}}! 🌿',
    variables: ['firstName', 'lastName', 'loginUrl'],
    bodyText: `Hi {{firstName}},

Welcome to MindHelp! We're so glad you're here.

Your journey to better mental health starts today. Sign in anytime at:
{{loginUrl}}

If you have any questions, just reply to this email — we're here to help.

Warm regards,
The MindHelp Team`,

    bodyHtml: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to MindHelp</title>
  <style>
    body { margin: 0; padding: 0; background-color: #f4f7f6; font-family: 'Segoe UI', Helvetica, Arial, sans-serif; }
    .wrapper { width: 100%; background-color: #f4f7f6; padding: 40px 0; }
    .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #2d6a4f 0%, #40916c 100%); padding: 44px 40px 36px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 28px; font-weight: 700; letter-spacing: -0.5px; }
    .header p { color: #b7e4c7; margin: 8px 0 0; font-size: 15px; }
    .body { padding: 40px 40px 32px; }
    .greeting { font-size: 20px; font-weight: 600; color: #1b4332; margin-bottom: 16px; }
    .text { font-size: 15px; color: #4a5568; line-height: 1.7; margin: 0 0 20px; }
    .cta { text-align: center; margin: 36px 0; }
    .cta a { display: inline-block; background: linear-gradient(135deg, #2d6a4f, #40916c); color: #ffffff; text-decoration: none; padding: 14px 36px; border-radius: 8px; font-size: 16px; font-weight: 600; letter-spacing: 0.3px; }
    .divider { border: none; border-top: 1px solid #e8f5e9; margin: 30px 0; }
    .features { display: table; width: 100%; margin-bottom: 24px; }
    .feature { display: table-cell; text-align: center; padding: 0 12px; }
    .feature-icon { font-size: 28px; display: block; margin-bottom: 8px; }
    .feature-text { font-size: 13px; color: #718096; line-height: 1.4; }
    .footer { background: #f8fffe; padding: 24px 40px; text-align: center; }
    .footer p { font-size: 12px; color: #a0aec0; margin: 4px 0; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <div class="header">
        <h1>🌿 MindHelp</h1>
        <p>Your mental wellness companion</p>
      </div>
      <div class="body">
        <p class="greeting">Welcome, {{firstName}}! 👋</p>
        <p class="text">
          We're thrilled to have you join the MindHelp community. Your well-being matters to us,
          and we're here to support you every step of the way on your mental health journey.
        </p>
        <div class="features">
          <div class="feature">
            <span class="feature-icon">🧘</span>
            <p class="feature-text">Find the right therapist for you</p>
          </div>
          <div class="feature">
            <span class="feature-icon">📅</span>
            <p class="feature-text">Book sessions at your convenience</p>
          </div>
          <div class="feature">
            <span class="feature-icon">💬</span>
            <p class="feature-text">Secure, private video sessions</p>
          </div>
        </div>
        <div class="cta">
          <a href="{{loginUrl}}">Get Started Now</a>
        </div>
        <hr class="divider" />
        <p class="text" style="font-size:13px; color:#718096;">
          If you have questions or need help, simply reply to this email. We typically respond within 24 hours.
        </p>
      </div>
      <div class="footer">
        <p>© 2026 MindHelp. All rights reserved.</p>
        <p>You're receiving this email because you created an account on MindHelp.</p>
      </div>
    </div>
  </div>
</body>
</html>`,
};
