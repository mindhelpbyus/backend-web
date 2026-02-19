# API Optimization Plan

This document outlines the changes required to align backend API responses with the needs of the Therapist App's frontend data models.

## 1. Appointments API (`GET /appointments/*`)

### Frontend Model Enriched (`Session`)

The frontend `Session.fromJson()` expects snake_case keys and enriched client/therapist data that is currently missing or mismatched.

| Field | Source | Currently Returned? | Change Required |
|---|---|---|---|
| `session_id` | `Appointment.id` | ✅ sent as `appointmentId` | Transform key |
| `therapist_id` | `Appointment.therapistId` | ✅ | Transform key |
| `client_id` | `Appointment.clientId` | ✅ | Transform key |
| `session_time` | `Appointment.startTime` | ✅ sent as `startTime` | Transform key |
| `duration` | Computed | ❌ returns `endTime` | Calculate (endTime - startTime) in mins |
| `status` | `Appointment.status` | ✅ | - |
| `notes` | `Appointment.notes` | ✅ | - |
| `session_topic` | `Appointment.consultingReason` | ❌ `consultingReason` | Rename/Map field |
| `created_at` | `Appointment.createdAt` | ✅ | - |
| **`client_name`** | `User.firstName` + `lastName` | ❌ Missing | **Include Client Relation** |
| **`client_image_path`** | `User.profilePhoto` | ❌ Missing | **Include Client Relation** |
| `video_session_name` | `Appointment.videoRoomId` | ✅ sent as `videoRoomId` | Map field |
| `client` | `User` (Client) | ❌ Missing | **Return full Client Object** |
| `therapist` | `User` (Therapist) | ❌ Missing | **Return full Therapist Object** |

### Required JSON Response Structure

```json
{
  "session_id": "1",
  "therapist_id": "5",
  "client_id": "10",
  "session_time": "2026-02-15T10:00:00Z",
  "duration": 60,
  "status": "scheduled",
  "session_topic": "Anxiety Management",
  "client_name": "John Doe",
  "client_image_path": "https://...",
  "notes": "Session notes",
  "video_session_name": "room_abc",
  "created_at": "2026-02-10T08:00:00Z",
  "client": {
    "id": "10",
    "name": "John Doe",
    "gender": "Male",
    "dateOfBirth": "1990-01-01",
    "profilePhoto": "https://..."
  },
  "therapist": {
    "id": "5",
    "name": "Dr. Sarah Smith",
    "title": "Clinical Psychologist",
    "location": "New York, NY",
    "profilePhoto": "https://..."
  }
}
```

### Implementation Checklist

1.  **Update Prisma Query**: Include `client` and `therapist` relations in `AppointmentService`.
    ```typescript
    prisma.appointment.findMany({
      include: {
        client: true,
        therapist: { include: { therapistProfile: true } }
      }
    })
    ```
2.  **Update Transformer (`DataTransformationService`)**:
    *   Map `consultingReason` → `session_topic`
    *   Calculate `duration`
    *   Flatten `client.firstName` + `client.lastName` → `client_name`
    *   Create nested `client` and `therapist` objects

---

## 2. Clinical Notes API (`GET /clinical-notes/*`)

### Frontend Model (`ClientNotesPage`)

| Field | Source | Currently Returned? | Change Required |
|---|---|---|---|
| `clientName` | `User.firstName + lastName` | ❌ Missing | **Include Appointment.Client Relation** |
| `appointmentDate` | `Appointment.startTime` | ❌ Missing | **Include Appointment Relation** |

### Implementation Checklist

1.  **Update Prisma Query**: Include `appointment` and its `client` in `ClinicalNoteService`.
    ```typescript
    prisma.clinicalNote.findMany({
      include: {
        appointment: {
          include: { client: true }
        }
      }
    })
    ```

---

## 3. Clients API (`GET /clients`)

### Frontend Model (Aggregated View)

The Clients Page requires aggregating data from Appointments to show "Last Seen" and "Session Count".

| Field | Source | Currently Returned? | Change Required |
|---|---|---|---|
| `name` | `User.firstName + lastName` | ❌ Separate fields | Flatten needed |
| `lastSeen` | `MAX(Appointment.startTime)` | ❌ Missing | **Aggregate query needed** |
| `sessionCount` | `COUNT(Appointment)` | ❌ Missing | **Aggregate query needed** |
| `status` | `User.isActive` | ❌ boolean | Map to 'active'/'inactive' string |

### Implementation Note

Since the Clients Lambda uses DynamoDB (standalone), while appointments follow a relational model in Postgres/Prisma, complex joins for `lastSeen`/`sessionCount` are harder in the Clients Lambda.
**Recommendation**: For the MVP, `GET /clients` will return basic profile data. The frontend can calculate `sessionCount` and `lastSeen` by fetching the client's history via `GET /appointments/client`, or we can add a lightweight aggregation endpoint in the Appointments service (`GET /appointments/summary?clientId=...`).

---

## 4. Appointment Detail Page

The `AppointmentDetailPage` is currently hardcoded. It needs the enriched `Session` object (Plan #1) to propagate the Client and Therapist details. Using the enriched response from **1. Appointments API** will solve this.
