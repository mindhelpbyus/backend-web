# DynamoDB to Prisma Migration Guide

This guide provides instructions for migrating data from DynamoDB to PostgreSQL using Prisma ORM.

## Overview

The migration process consists of two main phases:

1. **Data Migration** (`migrate-dynamodb-to-prisma.ts`): Transforms and migrates data from DynamoDB to PostgreSQL
2. **Integrity Validation** (`validate-migration-integrity.ts`): Validates data consistency and referential integrity

## Prerequisites

- PostgreSQL database running with bedrockhealth schema initialized
- Prisma migrations applied: `npx prisma migrate deploy`
- DynamoDB tables available (local or AWS)
- Environment variables configured

## Environment Variables

```bash
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/bedrockhealth

# AWS/DynamoDB
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key

# Local DynamoDB (optional)
DYNAMODB_ENDPOINT=http://localhost:8000

# DynamoDB Table Names
DOCTORS_TABLE=DoctorsTable
PATIENTS_TABLE=PatientsTable
APPOINTMENTS_TABLE=AppointmentsTable
CONSULTATION_SERVICES_TABLE=ConsultationServicesTable
CLINICAL_NOTES_TABLE=ClinicalNotesTable
```

## Migration Process

### Step 1: Prepare the Environment

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your database and DynamoDB credentials

# Apply Prisma migrations
npx prisma migrate deploy

# Verify database connection
npx prisma db execute --stdin < /dev/null
```

### Step 2: Run Data Migration

```bash
# Compile TypeScript
npx tsc scripts/migrate-dynamodb-to-prisma.ts --outDir dist

# Run migration
node dist/scripts/migrate-dynamodb-to-prisma.js
```

The migration script will:
- Create an organization in PostgreSQL
- Migrate Doctor records to Therapist/TherapistProfile
- Migrate Patient records to Client/ClientProfile
- Migrate Appointment records with relationships
- Migrate Consultation Services to TherapistProfile fields
- Migrate Clinical Notes with proper relationships

**Output:**
```
[2024-01-15T10:30:00.000Z] === Starting DynamoDB to Prisma Migration ===
[2024-01-15T10:30:01.000Z] Using organization: Bedrockhealth (ID: 1)
[2024-01-15T10:30:02.000Z] Starting Doctor → Therapist migration...
[2024-01-15T10:30:02.000Z] Found 50 doctors to migrate
[2024-01-15T10:30:05.000Z] ✓ Migrated doctor: John Smith (john@example.com)
...
[2024-01-15T10:30:30.000Z] === Migration Summary ===
[2024-01-15T10:30:30.000Z] Therapists created: 50
[2024-01-15T10:30:30.000Z] Clients created: 150
[2024-01-15T10:30:30.000Z] Appointments migrated: 300
[2024-01-15T10:30:30.000Z] Consultation services migrated: 50
[2024-01-15T10:30:30.000Z] Clinical notes migrated: 200
[2024-01-15T10:30:30.000Z] ✅ Migration completed successfully!
```

### Step 3: Validate Data Integrity

```bash
# Compile TypeScript
npx tsc scripts/validate-migration-integrity.ts --outDir dist

# Run validation
node dist/scripts/validate-migration-integrity.js
```

The validation script checks:

**Referential Integrity:**
- Therapist profiles have valid user references
- Client profiles have valid user references
- Appointments have valid therapist references
- Clinical notes have valid therapist references
- Client profiles have valid assigned therapist references

**Data Completeness:**
- Therapists have email addresses
- Therapists have first and last names
- Clients have email addresses
- Appointments have start times
- Clinical notes have therapist IDs
- All therapists have profiles
- All clients have profiles
- All users have organizations

**Record Counts:**
- Therapists migrated count
- Clients migrated count
- Appointments migrated count
- Clinical notes migrated count
- Therapist profiles match therapist count
- Client profiles match client count

**Output:**
```
[2024-01-15T10:35:00.000Z] === Starting Migration Integrity Validation ===

[2024-01-15T10:35:01.000Z] === Validation Report ===

Referential Integrity Checks:
  ✓ PASS: Therapist profiles with valid user references: ✓
  ✓ PASS: Client profiles with valid user references: ✓
  ✓ PASS: Appointments with valid therapist references: ✓
  ✓ PASS: Clinical notes with valid therapist references: ✓
  ✓ PASS: Client profiles with valid assigned therapist references: ✓

Data Completeness Checks:
  ✓ PASS: Therapists with email addresses: ✓
  ✓ PASS: Therapists with first and last names: ✓
  ✓ PASS: Clients with email addresses: ✓
  ✓ PASS: Appointments with start times: ✓
  ✓ PASS: Clinical notes with therapist IDs: ✓
  ✓ PASS: All therapists have profiles: ✓
  ✓ PASS: All clients have profiles: ✓
  ✓ PASS: All users have organizations: ✓

Record Count Checks:
  ✓ PASS: Therapists migrated: 50
  ✓ PASS: Clients migrated: 150
  ✓ PASS: Appointments migrated: 300
  ✓ PASS: Clinical notes migrated: 200
  ✓ PASS: Therapist profiles match therapist count: ✓
  ✓ PASS: Client profiles match client count: ✓

=== Summary ===
Total checks: 20
Passed: 20
Failed: 0

✅ All validation checks passed!
```

## Data Mapping Reference

### Doctor → Therapist/TherapistProfile

| DynamoDB Field | Prisma Field | Notes |
|---|---|---|
| doctorId | User.id | Auto-generated |
| email | User.email | Unique identifier |
| firstName | User.firstName | Required |
| lastName | User.lastName | Required |
| name | User.firstName + User.lastName | Parsed if needed |
| licenseNumber | TherapistProfile.licenseNumber | Optional |
| licenseState | TherapistProfile.licenseState | Optional |
| npi | TherapistProfile.npi | Optional |
| specialties | TherapistProfile.clinicalSpecialties | Array |
| modalities | TherapistProfile.therapeuticModalities | Array |
| languages | TherapistProfile.languagesSpoken | Array |
| sessionLengths | TherapistProfile.sessionLengthsOffered | Array |
| insurances | TherapistProfile.acceptedInsurances | Array |
| bio | TherapistProfile.bio | Optional |
| imagePath | TherapistProfile.profilePhoto | Optional |
| yearsExperience | TherapistProfile.yearsOfExperience | Optional |
| isActive | User.isActive | Boolean |

### Patient → Client/ClientProfile

| DynamoDB Field | Prisma Field | Notes |
|---|---|---|
| patientId | User.id | Auto-generated |
| email | User.email | Unique identifier |
| firstName | User.firstName | Required |
| lastName | User.lastName | Required |
| medicalHistory | ClientProfile.medicalHistory | JSON object |
| treatmentPlan | ClientProfile.treatmentPlan | JSON object |
| safetyRiskLevel | ClientProfile.safetyRiskLevel | low/medium/high |
| safetyRiskAssessment | ClientProfile.safetyRiskAssessment | JSON object |
| emergencyContact | ClientProfile.emergencyContact | JSON object |
| insuranceProvider | ClientProfile.insuranceProvider | Optional |
| insurancePolicyNumber | ClientProfile.insurancePolicyNumber | Optional |
| preferredSessionLength | ClientProfile.preferredSessionLength | Minutes |
| preferredTherapyType | ClientProfile.preferredTherapyType | individual/couples/family |
| isActive | User.isActive | Boolean |

### Appointment

| DynamoDB Field | Prisma Field | Notes |
|---|---|---|
| appointmentId | Appointment.id | Auto-generated |
| therapistId | Appointment.therapistId | Foreign key to User |
| clientId | Appointment.clientId | Foreign key to User |
| startTime | Appointment.startTime | DateTime |
| endTime | Appointment.endTime | DateTime |
| type | Appointment.type | individual/couples/family/group |
| status | Appointment.status | scheduled/confirmed/completed/cancelled/no-show |
| notes | Appointment.notes | Optional |
| videoRoomUrl | Appointment.videoRoomUrl | Optional |
| videoRoomId | Appointment.videoRoomId | Optional |

### Consultation Services → TherapistProfile Fields

| DynamoDB Field | Prisma Field | Notes |
|---|---|---|
| serviceId | (mapped to therapist) | Reference |
| sessionLengths | TherapistProfile.sessionLengthsOffered | Array |
| insurances | TherapistProfile.acceptedInsurances | Array |
| modalities | TherapistProfile.therapeuticModalities | Array |

### Clinical Notes

| DynamoDB Field | Prisma Field | Notes |
|---|---|---|
| noteId | ClinicalNote.id | Auto-generated |
| appointmentId | ClinicalNote.appointmentId | Foreign key |
| therapistId | ClinicalNote.therapistId | Foreign key to User |
| clientId | ClinicalNote.clientId | Foreign key to User |
| noteType | ClinicalNote.noteType | SOAP/DAP/progress_note |
| subjective | ClinicalNote.subjective | Optional |
| objective | ClinicalNote.objective | Optional |
| assessment | ClinicalNote.assessment | Optional |
| plan | ClinicalNote.plan | Optional |
| diagnoses | ClinicalNote.diagnoses | Array of ICD-10 codes |
| isSigned | ClinicalNote.isSigned | Boolean |
| signedAt | ClinicalNote.signedAt | DateTime |
| signedBy | ClinicalNote.signedBy | User ID |

## Troubleshooting

### Connection Errors

**Error:** `Error: connect ECONNREFUSED 127.0.0.1:5432`

**Solution:** Ensure PostgreSQL is running and DATABASE_URL is correct.

```bash
# Check PostgreSQL status
psql -U postgres -d bedrockhealth -c "SELECT 1"

# Update DATABASE_URL if needed
export DATABASE_URL=postgresql://user:password@localhost:5432/bedrockhealth
```

### DynamoDB Connection Errors

**Error:** `Error: connect ECONNREFUSED 127.0.0.1:8000`

**Solution:** Ensure DynamoDB is running locally or update AWS credentials for remote access.

```bash
# Start local DynamoDB
docker run -p 8000:8000 amazon/dynamodb-local

# Or use AWS credentials for remote DynamoDB
export AWS_ACCESS_KEY_ID=your_key
export AWS_SECRET_ACCESS_KEY=your_secret
export AWS_REGION=us-east-1
```

### Migration Failures

**Error:** `Error: Unique constraint failed on the fields: (email)`

**Solution:** The email already exists in the database. Check for duplicates or clear the database.

```bash
# Reset database
npx prisma migrate reset

# Or manually delete conflicting records
npx prisma db execute --stdin
DELETE FROM "User" WHERE email = 'duplicate@example.com';
```

### Validation Failures

**Error:** `❌ 5 validation checks failed!`

**Solution:** Review the validation report and fix data issues.

```bash
# Check for orphaned records
npx prisma db execute --stdin
SELECT * FROM "TherapistProfile" WHERE "userId" NOT IN (SELECT id FROM "User");

# Fix referential integrity
DELETE FROM "TherapistProfile" WHERE "userId" NOT IN (SELECT id FROM "User");
```

## Rollback Procedure

If migration fails and you need to rollback:

```bash
# Reset database to previous state
npx prisma migrate reset

# Or manually restore from backup
psql -U postgres -d bedrockhealth < backup.sql
```

## Performance Considerations

- Migration time depends on data volume
- Typical migration: 50 therapists, 150 clients, 300 appointments = ~30 seconds
- Validation time: ~5 seconds
- Connection pooling via RDS Proxy recommended for production

## Next Steps

After successful migration and validation:

1. Update Lambda functions to use Prisma
2. Deploy updated Lambda functions
3. Monitor API responses for data consistency
4. Gradually shift traffic from DynamoDB to PostgreSQL
5. Decommission DynamoDB tables after verification period

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review migration logs for error details
3. Verify environment variables are set correctly
4. Check database connectivity and permissions
