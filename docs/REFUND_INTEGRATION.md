# Razorpay Refund Integration

## Overview

The DELETE `/appointments/{id}` endpoint now automatically processes refunds through Razorpay when a paid appointment is cancelled.

## How It Works

### Automatic Refund Flow

1. Client/Therapist initiates appointment cancellation via DELETE request
2. Backend validates the cancellation request
3. If appointment has a `paymentTransactionId`:
   - Backend calls Razorpay refund API
   - Razorpay processes the refund
   - Backend stores the `refundTransactionId` in the appointment record
4. Appointment status is updated to 'cancelled'
5. Response includes the refund transaction ID

### Refund Logic

```typescript
// Automatic refund processing
if (existing.paymentTransactionId && !refundTransactionId) {
  // Initialize Razorpay
  const instance = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
  });

  // Process full refund
  const refund = await instance.payments.refund(
    existing.paymentTransactionId,
    {
      amount: Math.round(existing.totalFees * 100), // Amount in paise
      speed: 'normal',
      notes: {
        reason: cancellationReason,
        appointmentId: appointmentId.toString(),
        cancelledBy: cancelledBy.toString()
      }
    }
  );

  refundTransactionId = refund.id;
}
```

## API Usage

### Endpoint
```
DELETE /appointments/{appointmentId}
```

### Query Parameters
- `clientId` or `therapistId` (required) - ID of the user cancelling
- `cancellationReason` (optional) - Reason for cancellation

### Request Body (Optional)
```json
{
  "cancellationReason": "Weather Condition",
  "refundTransactionId": "rfnd_ABC123" // Optional: provide if refund already processed
}
```

### Response
```json
{
  "success": true,
  "data": {
    "id": 49,
    "therapist_id": 5,
    "client_id": 18,
    "status": "cancelled",
    "payment_transaction_id": "pay_SLRo7VrdRZHH0a",
    "refund_transaction_id": "rfnd_FP8QHiV938haTz",
    "total_fees": 2560,
    "cancelled_at": "2026-02-28T05:44:30.317Z",
    "cancelled_by": 18,
    "cancellation_reason": "Weather Condition"
  },
  "message": "Appointment cancelled successfully"
}
```

## Refund Scenarios

### Scenario 1: Paid Appointment (Automatic Refund)
- Appointment has `paymentTransactionId`
- No `refundTransactionId` provided in request
- **Action**: Backend automatically processes refund via Razorpay
- **Result**: Appointment cancelled with refund ID stored

### Scenario 2: Already Refunded (Manual Refund)
- Appointment has `paymentTransactionId`
- `refundTransactionId` provided in request
- **Action**: Backend uses provided refund ID
- **Result**: Appointment cancelled with provided refund ID stored

### Scenario 3: Unpaid Appointment
- Appointment has no `paymentTransactionId`
- **Action**: No refund processing needed
- **Result**: Appointment cancelled, `refundTransactionId` remains null

### Scenario 4: Refund Failure
- Razorpay refund API call fails
- **Action**: Error logged, cancellation proceeds without refund ID
- **Result**: Appointment cancelled, `refundTransactionId` remains null
- **Note**: Manual refund processing required

## Error Handling

### Refund Failures

If the Razorpay refund fails, the appointment cancellation still proceeds. This design decision ensures:

1. Users can cancel appointments even if refund processing fails
2. Manual refund processing can be done later
3. No appointments are stuck in a "cannot cancel" state

The refund failure is logged with full details:

```typescript
logger.error('Refund processing failed', {
  appointmentId,
  paymentTransactionId,
  error: refundError.message,
  errorDetails: refundError
});
```

### Monitoring Refund Failures

Check logs for refund failures:
```bash
# Search for refund errors
grep "Refund processing failed" logs/*.log

# Or in CloudWatch
filter @message like /Refund processing failed/
```

## Configuration

### Environment Variables

```bash
# Razorpay API credentials
RAZORPAY_KEY_ID=rzp_live_XXXXXXXXXX
RAZORPAY_KEY_SECRET=XXXXXXXXXXXXXXXX
```

### Refund Settings

Current settings:
- **Speed**: `normal` (instant refunds can be enabled by changing to `optimum`)
- **Amount**: Full refund (100% of `totalFees`)
- **Notes**: Includes cancellation reason, appointment ID, and cancelled by user ID

## Testing

### Test Refund Processing

1. Create a test appointment with payment:
```bash
curl -X POST http://localhost:3000/appointments \
  -H "Content-Type: application/json" \
  -d '{
    "therapistId": 5,
    "clientId": 18,
    "startTime": "2026-03-15T10:00:00Z",
    "endTime": "2026-03-15T11:00:00Z",
    "type": "video"
  }'
```

2. Confirm payment:
```bash
curl -X POST http://localhost:3000/appointments/payment/confirm \
  -H "Content-Type: application/json" \
  -d '{
    "appointmentId": 50,
    "paymentTransactionId": "pay_TEST123",
    "totalFees": 2560
  }'
```

3. Cancel appointment (triggers refund):
```bash
curl -X DELETE "http://localhost:3000/appointments/50?clientId=18&cancellationReason=Test" \
  -H "Content-Type: application/json"
```

4. Verify refund ID in response:
```json
{
  "data": {
    "refund_transaction_id": "rfnd_XXXXXXXXXX"
  }
}
```

### Test with Razorpay Test Mode

Use Razorpay test credentials to test refunds without real money:

```bash
RAZORPAY_KEY_ID=rzp_test_XXXXXXXXXX
RAZORPAY_KEY_SECRET=XXXXXXXXXXXXXXXX
```

Test payment IDs in Razorpay test mode start with `pay_test_`.

## Razorpay Refund API Reference

### Create Refund
```
POST https://api.razorpay.com/v1/payments/{payment_id}/refund
```

### Request
```json
{
  "amount": 256000,
  "speed": "normal",
  "notes": {
    "reason": "Customer requested cancellation",
    "appointmentId": "50"
  }
}
```

### Response
```json
{
  "id": "rfnd_FP8QHiV938haTz",
  "entity": "refund",
  "amount": 256000,
  "currency": "INR",
  "payment_id": "pay_FIKOnlyii5QGNx",
  "status": "processed",
  "speed_processed": "normal",
  "created_at": 1597078866
}
```

## Future Enhancements

### Partial Refunds
Implement cancellation fees based on timing:
- Cancel >24 hours before: 100% refund
- Cancel 12-24 hours before: 50% refund
- Cancel <12 hours before: No refund

### Refund Status Tracking
Add a `refundStatus` field to track:
- `pending` - Refund initiated
- `processed` - Refund completed
- `failed` - Refund failed

### Webhook Integration
Listen to Razorpay webhooks for refund status updates:
- `refund.processed`
- `refund.failed`
- `refund.speed_changed`

## Support

For Razorpay refund issues:
- [Razorpay Refunds Documentation](https://razorpay.com/docs/api/refunds/)
- [Razorpay Support](https://razorpay.com/support/)
