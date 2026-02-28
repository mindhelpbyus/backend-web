# Refund Transaction ID Usage

## Overview
The `refundTransactionId` field has been added to the Appointment table to store the Razorpay refund transaction ID when an appointment is cancelled and a refund is processed.

## Database Schema
The field has been added to the `Appointment` model in `prisma/schema.prisma`:

```prisma
model Appointment {
  // ... other fields
  paymentTransactionId  String?  // Razorpay payment transaction ID
  refundTransactionId   String?  // Razorpay refund transaction ID (set after successful refund)
  // ... other fields
}
```

## API Usage

### Cancelling an Appointment with Refund

When cancelling an appointment, you can now include the `refundTransactionId` in the request:

**Endpoint:** `DELETE /appointments/{appointmentId}`

**Query Parameters:**
- `clientId` or `therapistId` (required) - ID of the user cancelling the appointment
- `cancellationReason` (optional) - Reason for cancellation
- `refundTransactionId` (optional) - Razorpay refund transaction ID

**Request Body (optional):**
```json
{
  "cancellationReason": "Weather Condition",
  "refundTransactionId": "rfnd_ABC123XYZ456"
}
```

**Example Request:**
```bash
curl -X DELETE "http://localhost:3000/appointments/50?clientId=18" \
  -H "Content-Type: application/json" \
  -d '{
    "cancellationReason": "Weather Condition",
    "refundTransactionId": "rfnd_ABC123XYZ456"
  }'
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": 50,
    "therapist_id": 5,
    "client_id": 18,
    "status": "cancelled",
    "payment_transaction_id": "pay_SLS29mBzrD4nf2",
    "refund_transaction_id": "rfnd_ABC123XYZ456",
    "cancelled_at": "2026-02-28T05:36:15.575Z",
    "cancelled_by": 18,
    "cancellation_reason": "Weather Condition",
    // ... other fields
  },
  "message": "Appointment cancelled successfully"
}
```

## Implementation Details

### Backend Changes

1. **Database Migration:** A new migration was created to add the `refundTransactionId` column to the Appointment table.

2. **Service Layer:** The `AppointmentService.cancelAppointment()` method now accepts an optional `refundTransactionId` parameter:
   ```typescript
   interface CancelAppointmentInput {
     cancelledBy: number;
     cancellationReason?: string;
     refundTransactionId?: string;
   }
   ```

3. **Handler Layer:** The DELETE endpoint handler extracts the `refundTransactionId` from either query parameters or request body and passes it to the service.

### Workflow Integration

The typical cancellation workflow with refund:

1. Client/Therapist initiates appointment cancellation
2. Backend processes refund with Razorpay (if payment was made)
3. Razorpay returns a refund transaction ID
4. Backend stores the refund transaction ID in the appointment record
5. Appointment status is updated to 'cancelled'

## Notes

- The `refundTransactionId` field is optional and only set when a refund is actually processed
- If an appointment is cancelled before payment, this field will remain null
- The field can be provided via query parameter or request body (body takes precedence)
- The refund transaction ID is logged for audit purposes
