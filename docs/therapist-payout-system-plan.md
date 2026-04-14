# Therapist Payout System — Implementation Plan

**Date:** 2026-04-13  
**Status:** Planning  
**Scope:** Ledger, Payout Tables, APIs, Reconciliation, Admin & Therapist Portal Pages

---

## 1. Overview & Goals

The payout system handles the full money flow from a client paying for a session to the therapist receiving their cut in their bank account via RazorpayX.

**Core goals:**
- Track every rupee that flows through the platform (immutable ledger)
- Enable admin-triggered (and eventually scheduled) batch payouts to therapists
- Give therapists a clear earnings dashboard and payout history
- Provide admin reconciliation views to verify platform integrity
- Integrate with the existing RazorpayX bank details setup already in place

---

## 2. Money Flow

```
Client pays for appointment
        │
        ▼
Appointment.paymentTransactionId set (existing)
Appointment.status → 'confirmed'
        │
        ▼
[NEW] PayoutLedger CREDIT entry created
  - type: EARNING
  - grossAmount: sessionFees (from Appointment)
  - platformFee: grossAmount × platformFeeRate (e.g., 20%)
  - netAmount: grossAmount − platformFee
  - appointmentId: linked
  - status: PENDING_PAYOUT
        │
        ▼
Admin triggers weekly batch payout
(or scheduler via EventBridge)
        │
        ▼
[NEW] PayoutBatch created
For each eligible therapist (bankVerified=true, pendingBalance > minThreshold):
  - RazorpayX Payout API called (fund_account_id + amount)
  - [NEW] TherapistPayout record created (status: PROCESSING)
  - PayoutLedger DEBIT entry created (type: PAYOUT)
        │
        ▼
Razorpay webhook fires (payout.processed / payout.failed)
        │
  ┌─────┴─────┐
  ▼           ▼
SUCCESS     FAILURE
TherapistPayout → SETTLED   TherapistPayout → FAILED
PayoutLedger entries → PAID  Ledger DEBIT reversed
                             (REVERSAL entry)
        │
        ▼
[NEW] PayoutReconciliation snapshot created
(daily/weekly totals: collected, platform fees, disbursed, pending)
```

---

## 3. Database Schema (New Tables)

### 3.1 `PayoutLedger`

Every financial event per therapist — **immutable, append-only**.

```prisma
model PayoutLedger {
  id              Int      @id @default(autoincrement())
  therapistId     Int                          // User.id (role=therapist)
  appointmentId   Int?                         // Source appointment (for EARNING entries)
  payoutId        Int?                         // Linked TherapistPayout (for PAYOUT/REVERSAL)
  type            String                       // 'EARNING' | 'PAYOUT' | 'REVERSAL' | 'ADJUSTMENT' | 'HOLD' | 'HOLD_RELEASE'
  grossAmount     Float                        // Full session fee charged to client
  platformFee     Float    @default(0)         // Platform commission (e.g. 20%)
  netAmount       Float                        // Amount that belongs to therapist
  description     String                       // Human-readable: "Session with Client #42 — ₹1200"
  status          String   @default("PENDING") // 'PENDING' | 'INCLUDED_IN_PAYOUT' | 'PAID' | 'REVERSED' | 'ON_HOLD'
  balanceAfter    Float                        // Therapist's running balance after this entry
  referenceId     String?                      // External ref (Razorpay payment/payout ID)
  metadata        Json?                        // Extra context (batchId, adminNote, etc.)
  createdAt       DateTime @default(now())

  therapist   User              @relation("therapistLedger",  fields: [therapistId], references: [id])
  appointment Appointment?      @relation(fields: [appointmentId], references: [id])
  payout      TherapistPayout?  @relation(fields: [payoutId],      references: [id])

  @@index([therapistId])
  @@index([type])
  @@index([status])
  @@index([appointmentId])
  @@index([createdAt])
}
```

### 3.2 `TherapistPayout`

One record per RazorpayX payout transfer attempt.

```prisma
model TherapistPayout {
  id                    Int       @id @default(autoincrement())
  therapistId           Int                              // User.id
  batchId               Int?                             // PayoutBatch (null for ad-hoc)
  amount                Float                            // Amount disbursed (sum of included ledger entries)
  currency              String    @default("INR")
  status                String    @default("QUEUED")     // 'QUEUED' | 'PROCESSING' | 'SETTLED' | 'FAILED' | 'REVERSED' | 'CANCELLED'
  razorpayPayoutId      String?   @unique                // pout_XXXX from RazorpayX
  razorpayFundAccountId String?                          // fa_XXXX used (snapshot at time of payout)
  mode                  String    @default("IMPS")       // 'IMPS' | 'NEFT' | 'RTGS' | 'UPI'
  purpose               String    @default("payout")
  utr                   String?                          // UTR number from bank (populated on SETTLED)
  failureReason         String?
  failureCode           String?
  initiatedAt           DateTime?                        // When RazorpayX call was made
  processedAt           DateTime?                        // When Razorpay moved to processed state
  settledAt             DateTime?                        // When bank confirmed credit
  webhookReceivedAt     DateTime?
  createdAt             DateTime  @default(now())
  updatedAt             DateTime  @updatedAt

  therapist    User             @relation("therapistPayouts", fields: [therapistId], references: [id])
  batch        PayoutBatch?     @relation(fields: [batchId],     references: [id])
  ledgerEntries PayoutLedger[]

  @@index([therapistId])
  @@index([batchId])
  @@index([status])
  @@index([razorpayPayoutId])
  @@index([createdAt])
}
```

### 3.3 `PayoutBatch`

Groups multiple therapist payouts in a single admin-triggered run.

```prisma
model PayoutBatch {
  id                    Int       @id @default(autoincrement())
  status                String    @default("PENDING") // 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL' | 'FAILED'
  totalTherapists       Int       @default(0)
  totalAmount           Float     @default(0)         // Sum of all payout amounts
  successCount          Int       @default(0)
  failureCount          Int       @default(0)
  platformFeeCollected  Float     @default(0)         // Total platform commission in this batch
  periodStart           DateTime                      // Earnings window start
  periodEnd             DateTime                      // Earnings window end
  triggeredBy           Int                           // Admin User.id
  notes                 String?
  completedAt           DateTime?
  createdAt             DateTime  @default(now())
  updatedAt             DateTime  @updatedAt

  triggeredByUser User              @relation("batchTriggeredBy", fields: [triggeredBy], references: [id])
  payouts         TherapistPayout[]

  @@index([status])
  @@index([createdAt])
}
```

### 3.4 `PayoutReconciliation`

Point-in-time financial snapshots for auditing.

```prisma
model PayoutReconciliation {
  id                       Int      @id @default(autoincrement())
  batchId                  Int?     @unique              // If reconciliation is for a specific batch
  periodStart              DateTime
  periodEnd                DateTime
  totalAppointments        Int      @default(0)
  totalGrossRevenue        Float    @default(0)          // Sum of all appointment.totalFees in period
  totalPlatformFees        Float    @default(0)          // Platform commission collected
  totalTherapistEarnings   Float    @default(0)          // Gross minus platform fee
  totalPaidOut             Float    @default(0)          // Actually disbursed in period
  totalPending             Float    @default(0)          // Earned but not yet paid
  totalOnHold              Float    @default(0)          // Held (disputed/unverified therapist)
  totalReversals           Float    @default(0)          // Failed payouts reversed
  reconciliationStatus     String   @default("DRAFT")    // 'DRAFT' | 'REVIEWED' | 'LOCKED'
  discrepancyNotes         String?
  reconciledBy             Int?                          // Admin User.id
  reconciledAt             DateTime?
  createdAt                DateTime @default(now())
  updatedAt                DateTime @updatedAt

  batch          PayoutBatch? @relation(fields: [batchId], references: [id])
  reconciledByUser User?      @relation("reconciledBy", fields: [reconciledBy], references: [id])

  @@index([periodStart, periodEnd])
  @@index([reconciliationStatus])
  @@index([createdAt])
}
```

### 3.5 Schema additions to existing models

```prisma
// Add to User model relations:
ledgerEntries    PayoutLedger[]    @relation("therapistLedger")
payouts          TherapistPayout[] @relation("therapistPayouts")
triggeredBatches PayoutBatch[]     @relation("batchTriggeredBy")
reconciledBatches PayoutReconciliation[] @relation("reconciledBy")

// Add to Appointment model:
ledgerEntry PayoutLedger?   // 1:1 EARNING entry after payment confirmed

// Add to TherapistProfile:
platformFeeRate   Float   @default(0.20)  // Per-therapist override (default 20%)
minPayoutAmount   Float   @default(500)   // Minimum balance before payout triggered (₹500)
payoutHold        Boolean @default(false) // Admin can place hold on payouts
payoutHoldReason  String?
```

---

## 4. API Design

### 4.1 Lambda: `payout` (new Lambda function)

All payout-related routes housed in a single new Lambda.

#### Admin APIs (require `role=admin` in JWT)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/admin/payouts/batches` | List payout batches (paginated, filter by status/date) |
| POST | `/admin/payouts/batches` | **Trigger a new batch payout run** |
| GET | `/admin/payouts/batches/{batchId}` | Batch details + per-therapist breakdown |
| GET | `/admin/payouts/batches/{batchId}/export` | CSV export of batch |
| POST | `/admin/payouts/{payoutId}/retry` | Retry a failed payout |
| POST | `/admin/payouts/{payoutId}/cancel` | Cancel a QUEUED payout |
| GET | `/admin/ledger` | Full platform ledger (all therapists, all types) |
| GET | `/admin/ledger/summary` | Aggregated totals: collected, owed, paid, pending |
| GET | `/admin/reconciliation` | List reconciliation snapshots |
| POST | `/admin/reconciliation` | Generate a new reconciliation snapshot |
| PUT | `/admin/reconciliation/{id}` | Update status (DRAFT→REVIEWED→LOCKED) |
| GET | `/admin/earnings/therapists` | Earnings summary per therapist (sortable) |
| GET | `/admin/earnings/therapists/{therapistId}` | Detailed earnings for one therapist |
| POST | `/admin/therapists/{therapistId}/payout-hold` | Place/release hold on therapist |

#### Therapist APIs (require `role=therapist`, own data only)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/therapists/{id}/earnings` | Earnings dashboard summary |
| GET | `/therapists/{id}/earnings/breakdown` | Session-by-session earnings (linked to appointments) |
| GET | `/therapists/{id}/payouts` | Payout history (all TherapistPayout records) |
| GET | `/therapists/{id}/payouts/{payoutId}` | Single payout detail |
| GET | `/therapists/{id}/ledger` | Personal ledger entries (paginated) |

#### Webhook (unauthenticated, signature-verified)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/webhooks/razorpay/payout` | RazorpayX payout status webhook |

---

### 4.2 Key Request/Response Shapes

#### POST `/admin/payouts/batches`
```json
// Request
{
  "period_start": "2026-04-01T00:00:00Z",
  "period_end":   "2026-04-13T23:59:59Z",
  "min_payout_amount": 500,
  "therapist_ids": null,        // null = all eligible, or specific list
  "notes": "Weekly payout W15"
}

// Response
{
  "batch_id": 42,
  "status": "PROCESSING",
  "total_therapists": 18,
  "total_amount": 142600.00,
  "payouts": [
    {
      "therapist_id": 7,
      "therapist_name": "Dr. Priya Nair",
      "amount": 9600.00,
      "razorpay_payout_id": "pout_XXXX",
      "status": "PROCESSING"
    }
  ]
}
```

#### GET `/therapists/{id}/earnings`
```json
{
  "therapist_id": 7,
  "currency": "INR",
  "pending_balance": 3200.00,     // Earned, not yet paid out
  "total_earned_lifetime": 84000.00,
  "total_paid_out": 80800.00,
  "last_payout": {
    "amount": 12400.00,
    "settled_at": "2026-04-06T10:23:00Z",
    "utr": "HDFC2604060001234"
  },
  "this_month": {
    "sessions": 8,
    "gross": 9600.00,
    "platform_fee": 1920.00,
    "net": 7680.00
  }
}
```

#### POST `/webhooks/razorpay/payout` (Razorpay fires this)
```json
// Razorpay sends:
{
  "entity": "event",
  "event": "payout.processed",   // or payout.failed
  "payload": {
    "payout": {
      "entity": {
        "id": "pout_XXXX",
        "status": "processed",
        "utr": "HDFC2604060001234",
        "amount": 960000          // in paise
      }
    }
  }
}
```

---

## 5. Business Logic

### 5.1 Earning Calculation (triggered on appointment payment confirmation)

Runs inside existing `POST /appointments/payment/confirm` handler after current logic:

```typescript
// After setting paymentTransactionId on Appointment:
async function createLedgerEarning(appointment: Appointment, prisma: PrismaClient) {
  const profile = await prisma.therapistProfile.findUnique({
    where: { userId: appointment.therapistId },
    select: { platformFeeRate: true }
  });
  
  const platformFeeRate = profile?.platformFeeRate ?? 0.20;
  const grossAmount     = appointment.sessionFees ?? 0;
  const platformFee     = grossAmount * platformFeeRate;
  const netAmount       = grossAmount - platformFee;

  // Get running balance
  const lastEntry = await prisma.payoutLedger.findFirst({
    where: { therapistId: appointment.therapistId },
    orderBy: { createdAt: 'desc' }
  });
  const balanceAfter = (lastEntry?.balanceAfter ?? 0) + netAmount;

  await prisma.payoutLedger.create({
    data: {
      therapistId:   appointment.therapistId,
      appointmentId: appointment.id,
      type:          'EARNING',
      grossAmount,
      platformFee,
      netAmount,
      description:   `Session #${appointment.id} — ₹${grossAmount}`,
      status:        'PENDING',
      balanceAfter,
      referenceId:   appointment.paymentTransactionId
    }
  });
}
```

### 5.2 Batch Payout Logic

```typescript
async function runPayoutBatch(input: BatchInput, adminUserId: number, prisma: PrismaClient) {
  // 1. Create PayoutBatch record
  const batch = await prisma.payoutBatch.create({ ... });

  // 2. Find eligible therapists:
  //    - bankVerified = true
  //    - payoutHold = false
  //    - Sum of PENDING ledger entries >= minPayoutAmount
  const eligible = await getEligibleTherapists(prisma, input);

  for (const therapist of eligible) {
    const pendingEntries = await getPendingLedgerEntries(prisma, therapist.id, input.periodEnd);
    const amount = pendingEntries.reduce((s, e) => s + e.netAmount, 0);

    // 3. Create TherapistPayout record (QUEUED)
    const payout = await prisma.therapistPayout.create({ ... });

    // 4. Call RazorpayX Payouts API
    const razorpayPayout = await razorpay.payouts.create({
      account_number: process.env.RAZORPAY_ACCOUNT_NUMBER,
      fund_account_id: therapist.razorpayFundAccountId,
      amount: Math.round(amount * 100), // paise
      currency: 'INR',
      mode: 'IMPS',
      purpose: 'payout',
      queue_if_low_balance: true,
      reference_id: `payout_${payout.id}`,
      narration: `MindHelp session earnings`
    });

    // 5. Update payout record + mark ledger entries
    await prisma.therapistPayout.update({
      where: { id: payout.id },
      data: { razorpayPayoutId: razorpayPayout.id, status: 'PROCESSING', initiatedAt: new Date() }
    });

    await prisma.payoutLedger.updateMany({
      where: { id: { in: pendingEntries.map(e => e.id) } },
      data: { status: 'INCLUDED_IN_PAYOUT', payoutId: payout.id }
    });
  }

  // 6. Update batch totals
  await prisma.payoutBatch.update({ where: { id: batch.id }, data: { status: 'PROCESSING', ... } });
}
```

### 5.3 Webhook Handler Logic

```typescript
async function handlePayoutWebhook(event: RazorpayWebhookEvent, prisma: PrismaClient) {
  // 1. Verify X-Razorpay-Signature header (HMAC-SHA256)
  verifyWebhookSignature(rawBody, signature, webhookSecret);

  const razorpayPayoutId = event.payload.payout.entity.id;
  const payout = await prisma.therapistPayout.findUnique({ where: { razorpayPayoutId } });

  if (event.event === 'payout.processed') {
    await prisma.therapistPayout.update({
      where: { id: payout.id },
      data: { status: 'SETTLED', utr: event.payload.payout.entity.utr, settledAt: new Date() }
    });
    await prisma.payoutLedger.updateMany({
      where: { payoutId: payout.id },
      data: { status: 'PAID' }
    });
    // Notify therapist via email
    await notifyTherapistPayoutSettled(payout);

  } else if (event.event === 'payout.failed') {
    await prisma.therapistPayout.update({
      where: { id: payout.id },
      data: {
        status: 'FAILED',
        failureReason: event.payload.payout.entity.failure_reason,
        failureCode:   event.payload.payout.entity.failure_reason_code
      }
    });
    // Reverse ledger entries back to PENDING
    await prisma.payoutLedger.create({
      data: { type: 'REVERSAL', ... } // reversal entry restores balance
    });
    await prisma.payoutLedger.updateMany({
      where: { payoutId: payout.id },
      data: { status: 'REVERSED' }
    });
    // Notify admin + therapist
  }
}
```

### 5.4 Platform Fee Rate

- Default: **20%** (configurable per therapist via `TherapistProfile.platformFeeRate`)
- `grossAmount` = `Appointment.sessionFees` (excluding GST/service charge — those are passed to client)
- Stored at time of ledger entry creation (so rate changes don't affect past entries)

---

## 6. Infrastructure Changes

### 6.1 New Lambda: `payout-lambda`

```typescript
// infrastructure/lib/api-stack.ts — add:
const payoutLambda = new NodejsFunction(this, 'PayoutLambda', {
  entry: 'src/lambdas/payout/src/handler.ts',
  layers: [prismaLayer, sharedDepsLayer],
  environment: {
    ...commonEnv,
    RAZORPAY_WEBHOOK_SECRET: SecretValue.secretsManager('ThirdPartyApiKeysSecret', {
      jsonField: 'razorpayWebhookSecret'
    }).toString()
  },
  timeout: Duration.seconds(60),  // batch runs can take longer
  memorySize: 512
});

// Routes:
httpApi.addRoutes({ path: '/admin/payouts/{proxy+}',        methods: [HttpMethod.ANY], integration: new HttpLambdaIntegration('PayoutAdmin', payoutLambda) });
httpApi.addRoutes({ path: '/admin/ledger/{proxy+}',         methods: [HttpMethod.ANY], integration: new HttpLambdaIntegration('LedgerAdmin', payoutLambda) });
httpApi.addRoutes({ path: '/admin/reconciliation/{proxy+}', methods: [HttpMethod.ANY], integration: new HttpLambdaIntegration('ReconAdmin', payoutLambda) });
httpApi.addRoutes({ path: '/admin/earnings/{proxy+}',       methods: [HttpMethod.ANY], integration: new HttpLambdaIntegration('EarningsAdmin', payoutLambda) });
httpApi.addRoutes({ path: '/webhooks/razorpay/payout',      methods: [HttpMethod.POST], integration: new HttpLambdaIntegration('PayoutWebhook', payoutLambda), authorizer: noneAuthorizer });
```

> **Note:** `/webhooks/razorpay/payout` must be excluded from Cognito authorizer — verified by HMAC signature instead.

### 6.2 EventBridge Scheduled Rule (Optional — Phase 2)

For automated weekly payouts without admin trigger:

```typescript
new Rule(this, 'WeeklyPayoutRule', {
  schedule: Schedule.cron({ minute: '0', hour: '10', weekDay: 'MON' }),
  targets: [new LambdaFunction(payoutLambda, {
    event: RuleTargetInput.fromObject({ source: 'scheduler', action: 'WEEKLY_BATCH' })
  })]
});
```

### 6.3 Secrets Manager Update

Add to `ThirdPartyApiKeysSecret`:
```json
{
  "razorpayWebhookSecret": "whsec_XXXX"   // from Razorpay dashboard > Webhooks
}
```

---

## 7. Admin Reconciliation Portal (Website)

A lightweight admin web app (React SPA) deployed to S3 + CloudFront, or added as a section in an existing admin panel.

### 7.1 Pages / Screens

#### Dashboard (`/admin/payouts`)
- Cards: Total pending balance, Last batch amount, Platform fees this month, Active therapists
- Quick action: "Run Payout Batch" button
- Recent batches table (status, therapists, amount, date)

#### Batch Detail (`/admin/payouts/batches/:batchId`)
- Batch summary: period, status, totals
- Per-therapist breakdown table: name, amount, status, UTR/failure reason
- "Retry Failed" button per row
- "Export CSV" button

#### Ledger View (`/admin/ledger`)
- Filters: therapist, type, status, date range
- Table: date, therapist, type, gross, platform fee, net, balance after, reference
- Summary row: totals by column

#### Reconciliation (`/admin/reconciliation`)
- List of reconciliation snapshots with status badges
- "Generate Snapshot" button
- Detail view: side-by-side comparison (collected vs paid vs pending)
- Lock button (prevents edits once reviewed)

#### Therapist Earnings (`/admin/earnings`)
- Sortable table: therapist, sessions, gross, platform fee, net, pending, last payout
- Click-through to individual therapist ledger

### 7.2 Therapist Portal Pages

Added to the existing therapist app (therapistApp):

#### Earnings Dashboard (`/earnings`)
- Summary cards: Pending, Last Payout, Total Earned, This Month
- Recent sessions with per-session net earnings
- Pending payout estimate (shows next batch eligibility)

#### Payout History (`/payouts`)
- Table: date, amount, status, UTR, mode
- Status badges: SETTLED (green), PROCESSING (yellow), FAILED (red)

---

## 8. Implementation Phases

### Phase 1 — Core Ledger & Manual Payout (2–3 weeks)

1. **Prisma schema** — add 4 new models + schema additions
2. **Migration** — generate and run migration
3. **Earning trigger** — add `createLedgerEarning()` call inside existing appointments lambda after payment confirmation
4. **Payout lambda** — scaffold new lambda with:
   - Admin batch trigger API
   - Therapist earnings & payout history APIs
   - RazorpayX payout call
5. **Webhook handler** — `POST /webhooks/razorpay/payout` with signature verification
6. **CDK** — add new lambda, routes, EventBridge rule skeleton

### Phase 2 — Reconciliation & Admin Portal (1–2 weeks)

7. **Reconciliation API** — snapshot generation logic
8. **Admin portal** — React SPA (S3+CF) with the 4 screens
9. **CSV export** — batch export endpoint

### Phase 3 — Therapist Portal Pages (1 week)

10. **Therapist app** — Earnings dashboard + Payout history pages in therapistApp

### Phase 4 — Automation (1 week)

11. **EventBridge scheduler** — weekly auto-payout
12. **Notifications** — email on payout settled/failed
13. **Hold management** — admin UI for placing/releasing holds

---

## 9. File Structure

```
src/
├── lambdas/
│   ├── payout/                        # NEW Lambda
│   │   ├── src/
│   │   │   ├── handler.ts             # Route dispatcher
│   │   │   ├── admin-batch.ts         # Batch create/trigger
│   │   │   ├── admin-ledger.ts        # Ledger view
│   │   │   ├── admin-reconciliation.ts
│   │   │   ├── admin-earnings.ts
│   │   │   ├── therapist-earnings.ts  # Therapist-facing
│   │   │   ├── therapist-payouts.ts
│   │   │   ├── therapist-ledger.ts
│   │   │   ├── webhook-handler.ts     # Razorpay webhook
│   │   │   └── validation.ts
│   │   └── package.json
│   └── appointments/                  # MODIFIED: add earning trigger
│       └── src/
│           └── handler.ts             # Add createLedgerEarning() call
├── lib/
│   ├── payout-service.ts              # NEW: batch payout business logic
│   ├── ledger-service.ts              # NEW: ledger read/write operations
│   ├── reconciliation-service.ts      # NEW: snapshot generation
│   └── razorpay-bank-details-service.ts  # EXISTING (no changes needed)
prisma/
└── schema.prisma                      # MODIFIED: add 4 models

infrastructure/
└── lib/
    └── api-stack.ts                   # MODIFIED: add payout lambda + routes
```

---

## 10. Key Decisions & Constraints

| Decision | Rationale |
|----------|-----------|
| **Append-only ledger** | Immutable audit trail; never update/delete entries |
| **REVERSAL entries instead of deletions** | Failed payouts create a REVERSAL to restore balance |
| **Platform fee stored per-entry** | Rate changes don't retroactively affect past earnings |
| **Gross = `Appointment.sessionFees` only** | GST/service charge are client-side; therapist earns on `sessionFees` |
| **Webhook as source of truth for settlement** | Razorpay fires `payout.processed` when bank credits; never assume PROCESSING = done |
| **`queue_if_low_balance: true`** | Prevents instant failures when Razorpay wallet is low |
| **Min payout threshold ₹500** | Avoids micro-payouts with high transaction overhead |
| **IMPS as default** | Near-instant, works 24/7 — ideal for therapist satisfaction |
| **`balanceAfter` on every ledger entry** | Enables O(1) current balance lookup without summing all rows |
