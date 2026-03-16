# Gap Analysis: Backend API

## Status: 3 NEW FEATURES NEEDED

Existing endpoints for homework, clinical notes, moods, and client profiles are complete. However, three new features are needed: therapist packages, file uploads for registration, and client profile extensions for onboarding preferences.

---

## Existing Endpoints (fully working)

### Homework (fully implemented)
| Method | Path | Purpose |
|--------|------|---------|
| POST | `/homework` | Create homework assignment |
| GET | `/homework?clientId=&status=&therapistId=` | List homework for a client |
| PATCH | `/homework/{id}` | Update status/clientResponse/therapistFeedback |
| DELETE | `/homework/{id}` | Delete homework |

**Statuses**: `assigned`, `in_progress`, `completed`, `missed`, `overdue`

**Fields**: `id, clientId, therapistId, appointmentId, title, instructions, category, status, assignedDate, dueDate, completedDate, clientResponse, therapistFeedback`

### Clinical Notes / Session Summary (fully implemented)
| Method | Path | Purpose |
|--------|------|---------|
| POST | `/clinical-notes` | Create note (SOAP, DAP, general, quick_note) |
| GET | `/clinical-notes/client?clientId=` | Get notes for a client |
| GET | `/clinical-notes/appointment?appointmentId=` | Get notes for a session |
| PUT | `/clinical-notes/{noteId}` | Update note |
| POST | `/clinical-notes/{noteId}/sign` | Sign/finalize note |

### Mood Tracking (fully implemented)
| Method | Path | Purpose |
|--------|------|---------|
| POST | `/moods` | Record daily mood (userId, mood) |
| GET | `/moods?userId=&startDate=&endDate=` | Get mood history |
| PUT | `/moods/{moodId}` | Update mood |
| DELETE | `/moods/{moodId}` | Delete mood |

### Client Profile (fully implemented)
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/clients/{clientId}` | Get client profile |
| PUT | `/clients/{clientId}` | Update client profile |
| GET | `/clients/by-cognito-id/{cognitoId}` | Get client by auth ID |

---

## A1: NEW — Therapist Packages CRUD (HIGH)

**Problem**: Therapist app creates packages locally (SharedPreferences) but the client marketplace can't show them because no backend storage or API exists.

**Prisma schema change** — add `TherapistPackage` model:
```prisma
model TherapistPackage {
  id              Int              @id @default(autoincrement())
  therapistId     Int
  therapist       TherapistProfile @relation(fields: [therapistId], references: [id])
  name            String
  sessionsCount   Int
  totalPrice      Float
  description     String?
  isDiscoveryCall Boolean          @default(false)
  isActive        Boolean          @default(true)
  modality        String?
  durationMinutes Int              @default(50)
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt
}
```

**New endpoints**:
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/therapists/{therapistId}/packages` | List active packages for a therapist |
| POST | `/therapists/{therapistId}/packages` | Create a package |
| PUT | `/therapists/{therapistId}/packages/{packageId}` | Update a package |
| DELETE | `/therapists/{therapistId}/packages/{packageId}` | Delete a package |

**Also extend**:
- `GET /therapists/{id}/complete` response to include `packages[]` array
- `GET /therapists` list endpoint to include `packages[]` or at least derive `minPackagePrice` from cheapest active package

**Business rules**: Max 1 discovery call package + 2 regular packages per therapist (enforced in API).

---

## A2: NEW — File Upload for Registration (HIGH)

**Problem**: Therapist registration collects profile photo, degree certificate, and RCI certificate — but no upload endpoint exists.

**Options**:
1. **S3 presigned URL flow** (recommended):
   - `POST /upload/presigned-url` — returns `{ uploadUrl, fileKey }` for direct S3 upload
   - Client uploads directly to S3 using presigned URL
   - Then calls `PUT /therapists/{id}` with the `fileKey` for `profilePhotoUrl`, `degreeCertificateUrl`, `rciCertificateUrl`

2. **Direct upload** (simpler):
   - `POST /upload` — accepts multipart form data, stores in S3, returns URL
   - Max file size: 5MB
   - Allowed types: `image/jpeg, image/png, application/pdf`

**Prisma schema change** — add fields to `TherapistProfile`:
```prisma
// Add to existing TherapistProfile model:
rciNumber           String?
degreeCertificateUrl String?
rciCertificateUrl    String?
degree              String?
university          String?
graduationYear      Int?
```

---

## A3: FIX — Client Profile Extensions for Onboarding (MEDIUM)

**Problem**: The client questionnaire collects preferred languages and stress sources, but `ClientProfile` doesn't have fields for these.

**Prisma schema change** — add fields to `ClientProfile`:
```prisma
// Add to existing ClientProfile model:
preferredLanguages  String[]    // ["Tamil", "English"]
stressSources       String[]    // ["Health Conditions", "Job Change"]
feelingCategory     String?     // "anxiety", "depression", "stress", etc.
```

**No new endpoints needed** — `PUT /clients/{clientId}` already accepts arbitrary `ClientProfile` fields. Just needs the schema migration.

---

## Existing App-Side Gaps (no API changes needed)

These gaps are entirely on the app side — the backend already provides the required endpoints:
- **Homework**: Client app never calls `GET /homework` or `PATCH /homework/{id}`
- **Clinical notes**: Client app never calls `GET /clinical-notes/appointment` to populate session summaries
- **Client profile**: Client app never calls `PUT /clients/{clientId}` to sync profile edits
- **Reviews**: `POST /therapists/{doctorId}/profile/reviews` exists — client `AddReviewPage` just needs to be wired into appointment flow

---

## Implementation Order

1. **A1** — Therapist Packages (schema + CRUD endpoints) — blocks T6 + C10 + C11
2. **A2** — File Upload (presigned URL or direct) — blocks T7
3. **A3** — Client Profile extensions (schema migration) — blocks C12
