# Moram API — MVP Changes Plan

**Date:** 2026-03-22
**Status:** ✅ All deployed

---

## Current State — All Live

| Endpoint / Feature | Status |
|--------------------|--------|
| PUT /therapists/{id}/profile | ✅ Live |
| GET /therapists/{id} | ✅ Live |
| GET /therapists/search | ✅ Live |
| POST /appointments | ✅ Live (accepts sessionCategory, aiConsentGiven) |
| POST /appointments/payment/confirm | ✅ Live |
| PUT /appointments/{id} | ✅ Live (accepts actualDuration, sessionCategory, aiConsentGiven) |
| GET /clients/{id} | ✅ Live (phone stripped, hasConfirmedBooking included) |
| PUT /clients/{id} | ✅ Live (phone, emergencyContact, preferredLanguages) |
| PUT /clients/{id}/favorite | ✅ Live |
| GET /therapists/availability/{id}/slots | ✅ Live (conflict checking against booked appointments) |
| User.phone | ✅ In schema |
| Appointment.sessionCategory | ✅ In schema |
| Appointment.aiConsentGiven | ✅ In schema |
| Appointment.actualDuration | ✅ In schema |
| TherapistProfile.introFee / regularFee | ✅ In schema |
| ClientProfile.favoriteTherapistId | ✅ In schema |

---

## What Was Deployed

### Migration: add_session_fees
- `TherapistProfile.introFee Float?`
- `TherapistProfile.regularFee Float?`

### Migration: add_client_fields
- `User.phone String?`
- `Appointment.sessionCategory String @default("regular")`
- `Appointment.aiConsentGiven Boolean @default(false)`
- `Appointment.actualDuration Int?`
- `ClientProfile.favoriteTherapistId Int?`

### Clients Lambda
- PUT /clients/{id} — saves phone (User), emergencyContact, preferredLanguages (ClientProfile)
- PUT /clients/{id}/favorite — set/clear favorite therapist
- GET /clients/{id} — phone never returned, includes clientProfile data + hasConfirmedBooking

### Appointments Lambda
- POST /appointments — accepts sessionCategory, aiConsentGiven
- PUT /appointments/{id} — accepts actualDuration, sessionCategory, aiConsentGiven

### Availability Lambda
- GET /therapists/availability/{id}/slots?date=YYYY-MM-DD — generates slots from weeklySchedule, excludes booked times

### Therapist Profile Lambda
- PUT /therapists/{id}/profile — maps all fields (bio, languages, sessionRate, introFee, regularFee, licenseNumber, specialization, location)

---

## Verification Checklist

- [ ] PUT /therapists/{id}/profile saves bio, languages, fees
- [ ] PUT /clients/{id} saves phone (not visible to therapist), emergencyContact
- [ ] GET /clients/{id} never returns phone field
- [ ] GET /clients/{id} returns hasConfirmedBooking
- [ ] POST /appointments accepts and stores sessionCategory and aiConsentGiven
- [ ] PUT /appointments/{id} accepts and stores actualDuration
- [ ] GET /therapists/availability/{id}/slots returns real slots excluding booked times
- [ ] PUT /clients/{id}/favorite stores favoriteTherapistId
