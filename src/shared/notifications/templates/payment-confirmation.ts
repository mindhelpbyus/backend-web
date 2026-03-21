import { NotificationTemplateDefinition } from '../types';

export const paymentConfirmationTemplate: NotificationTemplateDefinition = {
    id: 'payment-confirmation',
    name: 'Payment Confirmation',
    channel: 'all',
    subject: 'Payment Confirmed – {{currency}} {{amount}} 🧾',
    variables: [
        'firstName',
        'amount',
        'currency',
        'transactionId',
        'appointmentDate',
        'therapistName',
        'sessionFees',
        'gst',
        'serviceCharge',
    ],
    bodyText: `Hi {{firstName}},

Your payment of {{currency}} {{amount}} has been successfully processed! ✅

── Receipt ───────────────────────────────
Transaction ID : {{transactionId}}
Session Date   : {{appointmentDate}}
Therapist      : {{therapistName}}

Session Fees   : {{currency}} {{sessionFees}}
GST            : {{currency}} {{gst}}
Service Charge : {{currency}} {{serviceCharge}}
─────────────────────────────────────────
Total Paid     : {{currency}} {{amount}}

Your appointment is confirmed. Please join the session on time.

Need help? Contact us at support@bedrockhealthsolutions.com

Warm regards,
The MindHelp Team`,

    bodyHtml: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Payment Confirmed</title>
  <style>
    body { margin: 0; padding: 0; background-color: #f4f7f6; font-family: 'Segoe UI', Helvetica, Arial, sans-serif; }
    .wrapper { width: 100%; background-color: #f4f7f6; padding: 40px 0; }
    .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #1565c0 0%, #1976d2 100%); padding: 36px 40px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 24px; font-weight: 700; }
    .header .badge { display: inline-block; background: rgba(255,255,255,0.2); color: #fff; padding: 6px 16px; border-radius: 20px; font-size: 13px; margin-top: 10px; }
    .body { padding: 36px 40px 28px; }
    .amount-box { background: linear-gradient(135deg, #e3f2fd, #f1f8ff); border-radius: 10px; padding: 24px; text-align: center; margin-bottom: 28px; border: 1px solid #bbdefb; }
    .amount-label { font-size: 13px; color: #64b5f6; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
    .amount-value { font-size: 42px; font-weight: 800; color: #1565c0; letter-spacing: -1px; }
    .receipt-title { font-size: 14px; font-weight: 600; color: #90a4ae; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 12px; }
    .receipt-table { width: 100%; border-collapse: collapse; }
    .receipt-table td { padding: 10px 0; font-size: 14px; color: #4a5568; border-bottom: 1px solid #f0f4f8; }
    .receipt-table td:last-child { text-align: right; font-weight: 500; }
    .receipt-table .total-row td { border-top: 2px solid #1565c0; border-bottom: none; font-size: 16px; font-weight: 700; color: #1565c0; padding-top: 14px; }
    .text { font-size: 14px; color: #718096; line-height: 1.7; margin: 20px 0 0; }
    .footer { background: #f8fffe; padding: 20px 40px; text-align: center; }
    .footer p { font-size: 12px; color: #a0aec0; margin: 4px 0; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <div class="header">
        <h1>✅ Payment Confirmed</h1>
        <span class="badge">🌿 MindHelp</span>
      </div>
      <div class="body">
        <div class="amount-box">
          <div class="amount-label">Amount Paid</div>
          <div class="amount-value">{{currency}} {{amount}}</div>
        </div>
        <div class="receipt-title">Receipt Details</div>
        <table class="receipt-table">
          <tr>
            <td>Transaction ID</td>
            <td>{{transactionId}}</td>
          </tr>
          <tr>
            <td>Session Date</td>
            <td>{{appointmentDate}}</td>
          </tr>
          <tr>
            <td>Therapist</td>
            <td>{{therapistName}}</td>
          </tr>
          <tr>
            <td>Session Fees</td>
            <td>{{currency}} {{sessionFees}}</td>
          </tr>
          <tr>
            <td>GST</td>
            <td>{{currency}} {{gst}}</td>
          </tr>
          <tr>
            <td>Service Charge</td>
            <td>{{currency}} {{serviceCharge}}</td>
          </tr>
          <tr class="total-row">
            <td>Total Paid</td>
            <td>{{currency}} {{amount}}</td>
          </tr>
        </table>
        <p class="text">
          Hi {{firstName}}, your appointment is confirmed and payment has been successfully processed.
          Please join your session on time. If you need to reschedule, contact us at
          <a href="mailto:support@bedrockhealthsolutions.com" style="color:#1565c0;">support@bedrockhealthsolutions.com</a>.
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
