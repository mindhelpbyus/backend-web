# Moram API — MVP Changes Plan

**Date:** 2026-03-22
**Scope:** Backend-initial (AWS Lambda + Prisma + PostgreSQL)

---

## Current State

| Endpoint / Feature | Status |
|--------------------|--------|
| PUT /therapists/{id}/profile | ✅ Implemented, deploy pending |
| GET /therapists/{id} | ✅ Live |
| GET /therapists/search | ✅ Live |
| POST /appointments | ✅ Live |
| POST /appointments/payment/confirm | ✅ Live |
| PUT /appointments/{id} | 🟡 Accepts status, missing actualDuration |
| GET /clients/{id} | ✅ Live |
| **PUT /clients/{id}** | ❌ Declared in SAM, handler NOT implemented (404) |
| GET /therapists/availability/{id}/slots | ❌ Declared in SAM, returns 404 |
| User.phone field | ❌ Not in Prisma schema |
| Appointment.sessionCategory | ❌ Not in Prisma schema |
| Appointment.aiConsentGiven | ❌ Not in Prisma schema |
| introFee / regularFee on TherapistProfile | 🟡 In schema, migration pending |
| Favorites (ClientProfile.favoriteTherapistId) | ❌ Not in schema |

---

## Phase 1 — Client Profile Endpoint

### 1.1 Prisma Schema Changes

Add to `prisma/schema.prisma`:

```prisma
// On User model
phone String?

// On Appointment model
sessionCategory  String  @default("regular")
aiConsentGiven   Boolean @default(false)

// On ClientProfile model
favoriteTherapistId Int?
```

Run migrations:
```bash
npx prisma migrate dev --name add_client_fields
```

---

### 1.2 Implement PUT /clients/{id}

**File:** `src/lambdas/clients/src/handler.ts`

Handler currently returns 404 for PUT. Implement:
- Accept body: `{ phone, location, languages, emergencyContact, preferredLanguages, reasonForTherapy, seenTherapistBefore, lifeStressors }`
- Save `phone` to `User` table
- Save all other fields to `ClientProfile` table
- **Strip `phone` from GET /clients/{id} response** before returning (never expose to therapist)

---

### 1.3 PUT /clients/{id}/favorite

New endpoint for wiring favorites to the database:
- Accept body: `{ therapistId }` or `{ therapistId: null }` to unfavorite
- Update `ClientProfile.favoriteTherapistId`
- Used by community app to replace SharedPreferences-only favorites

---

## Phase 2 — Therapist Profile Deploy

### 2.1 Run introFee/regularFee Migration

Migration SQL already created at:
`prisma/migrations/20260320120000_add_session_fees/migration.sql`

Apply it:
```bash
npx prisma migrate deploy
```

### 2.2 Redeploy therapist-profile Lambda

The PUT /therapists/{id}/profile handler has been updated to map all fields (bio, languages, sessionRate, introFee, regularFee, licenseNumber, specialization, location). Redeploy:
```bash
sam build && sam deploy
```

---

## Phase 3 — Appointment Enhancements

### 3.1 Session Completion — Add actualDuration

**File:** `src/lambdas/appointments/src/handler.ts`

PUT /appointments/{id} currently accepts `status`. Add:
- `actualDuration Int?` — session duration in minutes
- Save to Appointment record when therapist marks session complete

### 3.2 sessionCategory in POST /appointments

Accept `sessionCategory` ("intro" | "regular") from POST body and save to Appointment. Schema migration covered in Phase 1.1.

### 3.3 aiConsentGiven in POST /appointments

Accept `aiConsentGiven Boolean` from POST body and save to Appointment. Schema migration covered in Phase 1.1.

---

## Phase 4 — Availability Slots Endpoint

### 4.1 Implement GET /therapists/availability/{id}/slots

**File:** `src/lambdas/therapist-availability/src/handler.ts`

Currently returns 404. Implement:
- Read therapist working hours from TherapistAvailability
- Generate time slots for requested date range
- Query existing Appointments for the therapist, exclude booked slots
- Return array of available `{ startTime, endTime }` objects

Client slot picker already calls this endpoint — just needs the implementation.

---

## Phase 5 — Privacy Gating (Therapist App)

### 5.1 Strip Phone from GET /clients/{id}

In the clients Lambda GET handler:
- Remove `phone` field from the response object before returning
- This ensures phone is stored for platform use but never sent to therapist app

### 5.2 Add Booking Status to Client Response

When therapist fetches `GET /clients/{id}`, include:
```json
{
  "hasConfirmedBooking": true
}
```
Therapist app uses this to gate display of location, languages, emergency contact.

---

## Deployment Order

| Step | Action | Blocks |
|------|--------|--------|
| 1 | Run introFee/regularFee migration | Therapist fees in client app |
| 2 | Redeploy therapist-profile Lambda | Profile write-back working |
| 3 | Run add_client_fields migration | Client profile, AI consent, favorites |
| 4 | Implement + deploy PUT /clients/{id} | Client profile sync, questionnaire save |
| 5 | Implement + deploy PUT /clients/{id}/favorite | Favorites API |
| 6 | Update appointments Lambda (sessionCategory, aiConsent, actualDuration) | Booking flow complete |
| 7 | Implement availability slots endpoint | Slot picker accuracy |
| 8 | Strip phone + add hasConfirmedBooking to GET /clients/{id} | Privacy gating |

---

## Verification Checklist

- [ ] `PUT /therapists/{id}/profile` saves bio, languages, fees → visible in client app
- [ ] `PUT /clients/{id}` saves phone (not visible to therapist), location, languages, emergency contact
- [ ] `GET /clients/{id}` never returns phone field
- [ ] `GET /clients/{id}` returns `hasConfirmedBooking`
- [ ] POST /appointments accepts and stores `sessionCategory` and `aiConsentGiven`
- [ ] PUT /appointments/{id} accepts and stores `actualDuration`
- [ ] `GET /therapists/availability/{id}/slots` returns real slots excluding booked times
- [ ] Favorites stored in DB via PUT /clients/{id}/favorite
