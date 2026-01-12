# Therapist Database Seeding Guide

This guide explains how to seed the PostgreSQL database with dummy therapist data for testing purposes.

## Overview

The seeding scripts create realistic test data for the therapist management system, including:

- **1 Organization**: Mental Health Clinic
- **5 Therapists**: With complete profiles, specialties, and credentials
- **8 Clients**: With assigned therapists and medical histories
- **15 Appointments**: Mix of scheduled, confirmed, and completed appointments
- **5 Clinical Notes**: SOAP notes for completed appointments

## Prerequisites

1. PostgreSQL database is running and accessible
2. `DATABASE_URL` environment variable is set correctly
3. Prisma migrations have been run: `npx prisma migrate dev`
4. Node.js and npm are installed

## Running the Seed Script

### Option 1: Using Node.js (Recommended)

```bash
node scripts/seed-therapist-data.js
```

### Option 2: Using TypeScript (if ts-node is available)

```bash
npx ts-node scripts/seed-therapist-data.ts
```

## What Gets Created

### Organization
- **Name**: Mental Health Clinic
- **Location**: New York, NY
- **Website**: https://mentalhealthclinic.com

### Therapists (5 total)

1. **Sarah Johnson** - Clinical Psychologist
   - Specialties: Anxiety, Depression, CBT
   - Languages: English, Spanish
   - License: LIC-001-NY
   - Experience: 8 years

2. **Michael Chen** - Trauma Specialist
   - Specialties: Trauma, PTSD, Grief Counseling
   - Languages: English, Mandarin, Cantonese
   - License: LIC-002-CA
   - Experience: 12 years

3. **Emily Rodriguez** - Couples Therapist
   - Specialties: Couples Therapy, Family Therapy
   - Languages: English, Spanish, Portuguese
   - License: LIC-003-TX
   - Experience: 10 years

4. **David Williams** - Addiction Specialist
   - Specialties: Addiction Recovery, Substance Abuse
   - Languages: English
   - License: LIC-004-FL
   - Experience: 15 years

5. **Jessica Martinez** - Child Psychologist
   - Specialties: Child Psychology, Adolescent Therapy
   - Languages: English, Spanish
   - License: LIC-005-IL
   - Experience: 7 years

### Clients (8 total)

Each client is assigned to a therapist (round-robin distribution) and includes:
- Medical history (conditions, medications, allergies)
- Treatment plan with goals
- Safety risk assessment
- Emergency contact information
- Insurance details
- Preferred therapy type

### Appointments

- **Total**: 15 appointments
- **Distribution**: Mix of scheduled, confirmed, and completed statuses
- **Timing**: Spread across multiple days with various times
- **Types**: Individual therapy sessions

### Clinical Notes

- **Total**: 5 SOAP notes
- **Associated**: With completed appointments
- **Content**: Realistic therapy session documentation
- **Signatures**: All notes are signed by the therapist

## Data Structure

### Therapist Profile Fields

```javascript
{
  licenseNumber: "LIC-001-NY",
  licenseState: "NY",
  licenseExpiration: Date,
  npi: "1234567890",
  clinicalSpecialties: ["anxiety", "depression", "cognitive-behavioral-therapy"],
  therapeuticModalities: ["CBT", "mindfulness", "psychoeducation"],
  languagesSpoken: ["English", "Spanish"],
  sessionLengthsOffered: [30, 45, 60],
  acceptedInsurances: ["Aetna", "Blue Cross", "United Healthcare"],
  bio: "...",
  yearsOfExperience: 8,
  acceptingNewClients: true,
  weeklySchedule: {
    Monday: { start: "09:00", end: "17:00" },
    // ... other days
  }
}
```

### Client Profile Fields

```javascript
{
  assignedTherapistId: 1,
  medicalHistory: {
    conditions: ["anxiety", "depression"],
    medications: ["sertraline"],
    allergies: []
  },
  treatmentPlan: {
    goals: ["Reduce anxiety symptoms", "Improve sleep quality"],
    startDate: Date,
    frequency: "weekly"
  },
  safetyRiskLevel: "low",
  safetyRiskAssessment: {
    suicidalIdeation: false,
    selfHarm: false,
    homicidalIdeation: false,
    lastAssessmentDate: Date
  },
  emergencyContact: {
    name: "Emergency Contact",
    phone: "+1-555-0200",
    relationship: "Family"
  },
  insuranceProvider: "Blue Cross",
  insurancePolicyNumber: "POL-000001",
  insuranceGroupNumber: "GRP-0001",
  preferredSessionLength: 60,
  preferredTherapyType: "individual"
}
```

## Verifying the Data

After running the seed script, verify the data was created:

### Using Prisma Studio

```bash
npx prisma studio
```

This opens an interactive UI where you can browse all tables and records.

### Using SQL Queries

```sql
-- Count records
SELECT COUNT(*) FROM "Organization";
SELECT COUNT(*) FROM "User" WHERE role = 'therapist';
SELECT COUNT(*) FROM "User" WHERE role = 'client';
SELECT COUNT(*) FROM "Appointment";
SELECT COUNT(*) FROM "ClinicalNote";

-- View therapists
SELECT u.id, u."firstName", u."lastName", tp."licenseNumber", tp."yearsOfExperience"
FROM "User" u
JOIN "TherapistProfile" tp ON u.id = tp."userId"
WHERE u.role = 'therapist';

-- View clients with assigned therapists
SELECT c.id, c."firstName", c."lastName", t."firstName" as therapist_first, t."lastName" as therapist_last
FROM "User" c
LEFT JOIN "ClientProfile" cp ON c.id = cp."userId"
LEFT JOIN "User" t ON cp."assignedTherapistId" = t.id
WHERE c.role = 'client';
```

## Clearing the Data

To remove all seeded data and start fresh:

```bash
npx prisma db push --skip-generate
```

Or manually delete records:

```sql
DELETE FROM "ClinicalNote";
DELETE FROM "Appointment";
DELETE FROM "ClientProfile";
DELETE FROM "TherapistProfile";
DELETE FROM "User";
DELETE FROM "Organization";
```

## Customizing the Seed Data

To modify the seed data, edit the `THERAPISTS` or `CLIENTS` arrays in the script:

```javascript
const THERAPISTS = [
  {
    firstName: "Your Name",
    lastName: "Your Last Name",
    email: "your.email@therapists.com",
    // ... other fields
  },
  // ... more therapists
];
```

Then run the script again. The `upsert` operations will update existing records or create new ones.

## Troubleshooting

### Connection Error
- Verify `DATABASE_URL` is set correctly
- Ensure PostgreSQL is running
- Check database credentials

### Migration Error
- Run `npx prisma migrate dev` first
- Ensure all migrations are applied

### Duplicate Key Error
- The script uses `upsert` to handle duplicates
- If you get errors, clear the data first using the SQL commands above

### Permission Denied
- Ensure the database user has CREATE, INSERT, UPDATE permissions
- Check PostgreSQL user roles and grants

## Next Steps

After seeding the data, you can:

1. **Test APIs**: Use the dummy data to test your API endpoints
2. **Test Queries**: Write and test database queries
3. **Test UI**: Populate your frontend with realistic data
4. **Performance Testing**: Use the data for load testing
5. **Integration Testing**: Test workflows with complete data

## Support

For issues or questions about the seed data, refer to:
- Prisma Documentation: https://www.prisma.io/docs/
- PostgreSQL Documentation: https://www.postgresql.org/docs/
