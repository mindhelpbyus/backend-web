-- Combined migration SQL for RDS initialization
-- This includes all migrations from the prisma/migrations directory

-- Migration: 20260210072218_init
-- CreateTable
CREATE TABLE IF NOT EXISTS "Organization" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "logo" TEXT,
    "website" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "zipCode" TEXT,
    "country" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "User" (
    "id" SERIAL NOT NULL,
    "cognitoId" TEXT,
    "email" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "gender" TEXT,
    "dateOfBirth" TIMESTAMP(3),
    "profilePhoto" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "organizationId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "TherapistProfile" (
    "userId" INTEGER NOT NULL,
    "title" TEXT,
    "licenseNumber" TEXT,
    "licenseState" TEXT,
    "licenseExpiration" TIMESTAMP(3),
    "npi" TEXT,
    "clinicalSpecialties" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "therapeuticModalities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "languagesSpoken" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sessionLengthsOffered" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "acceptedInsurances" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sessionFees" DOUBLE PRECISION,
    "bio" TEXT,
    "yearsOfExperience" INTEGER,
    "location" TEXT,
    "rating" DOUBLE PRECISION,
    "acceptingNewClients" BOOLEAN NOT NULL DEFAULT true,
    "weeklySchedule" JSONB,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TherapistProfile_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE IF NOT EXISTS "ClientProfile" (
    "userId" INTEGER NOT NULL,
    "assignedTherapistId" INTEGER,
    "medicalHistory" JSONB,
    "treatmentPlan" JSONB,
    "safetyRiskLevel" TEXT,
    "safetyRiskAssessment" JSONB,
    "emergencyContact" JSONB,
    "insuranceProvider" TEXT,
    "insurancePolicyNumber" TEXT,
    "insuranceGroupNumber" TEXT,
    "preferredSessionLength" INTEGER,
    "preferredTherapyType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClientProfile_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE IF NOT EXISTS "Appointment" (
    "id" SERIAL NOT NULL,
    "organizationId" INTEGER,
    "therapistId" INTEGER NOT NULL,
    "clientId" INTEGER,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "consultingReason" TEXT,
    "sessionFees" DOUBLE PRECISION,
    "gst" DOUBLE PRECISION,
    "serviceCharge" DOUBLE PRECISION,
    "totalFees" DOUBLE PRECISION,
    "notes" TEXT,
    "videoRoomUrl" TEXT,
    "videoRoomId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledBy" INTEGER,
    "cancellationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ClinicalNote" (
    "id" SERIAL NOT NULL,
    "organizationId" INTEGER,
    "appointmentId" INTEGER,
    "therapistId" INTEGER NOT NULL,
    "clientId" INTEGER,
    "noteType" TEXT NOT NULL,
    "subjective" TEXT,
    "objective" TEXT,
    "assessment" TEXT,
    "plan" TEXT,
    "diagnoses" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isSigned" BOOLEAN NOT NULL DEFAULT false,
    "signedAt" TIMESTAMP(3),
    "signedBy" INTEGER,
    "addendums" JSONB[] DEFAULT ARRAY[]::JSONB[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClinicalNote_pkey" PRIMARY KEY ("id")
);

-- Create indexes
CREATE UNIQUE INDEX IF NOT EXISTS "Organization_name_key" ON "Organization"("name");
CREATE UNIQUE INDEX IF NOT EXISTS "Organization_slug_key" ON "Organization"("slug");
CREATE INDEX IF NOT EXISTS "Organization_slug_idx" ON "Organization"("slug");
CREATE INDEX IF NOT EXISTS "Organization_isActive_idx" ON "Organization"("isActive");

CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email");
CREATE INDEX IF NOT EXISTS "User_email_idx" ON "User"("email");
CREATE INDEX IF NOT EXISTS "User_role_idx" ON "User"("role");
CREATE INDEX IF NOT EXISTS "User_organizationId_idx" ON "User"("organizationId");
CREATE INDEX IF NOT EXISTS "User_isActive_idx" ON "User"("isActive");

CREATE INDEX IF NOT EXISTS "TherapistProfile_acceptingNewClients_idx" ON "TherapistProfile"("acceptingNewClients");
CREATE INDEX IF NOT EXISTS "ClientProfile_assignedTherapistId_idx" ON "ClientProfile"("assignedTherapistId");
CREATE INDEX IF NOT EXISTS "ClientProfile_safetyRiskLevel_idx" ON "ClientProfile"("safetyRiskLevel");

CREATE INDEX IF NOT EXISTS "Appointment_therapistId_idx" ON "Appointment"("therapistId");
CREATE INDEX IF NOT EXISTS "Appointment_clientId_idx" ON "Appointment"("clientId");
CREATE INDEX IF NOT EXISTS "Appointment_organizationId_idx" ON "Appointment"("organizationId");
CREATE INDEX IF NOT EXISTS "Appointment_startTime_idx" ON "Appointment"("startTime");
CREATE INDEX IF NOT EXISTS "Appointment_status_idx" ON "Appointment"("status");

CREATE INDEX IF NOT EXISTS "ClinicalNote_organizationId_idx" ON "ClinicalNote"("organizationId");
CREATE INDEX IF NOT EXISTS "ClinicalNote_appointmentId_idx" ON "ClinicalNote"("appointmentId");
CREATE INDEX IF NOT EXISTS "ClinicalNote_therapistId_idx" ON "ClinicalNote"("therapistId");
CREATE INDEX IF NOT EXISTS "ClinicalNote_isSigned_idx" ON "ClinicalNote"("isSigned");

-- Add foreign keys (only if they don't exist)
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'User_organizationId_fkey') THEN
        ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TherapistProfile_userId_fkey') THEN
        ALTER TABLE "TherapistProfile" ADD CONSTRAINT "TherapistProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ClientProfile_userId_fkey') THEN
        ALTER TABLE "ClientProfile" ADD CONSTRAINT "ClientProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ClientProfile_assignedTherapistId_fkey') THEN
        ALTER TABLE "ClientProfile" ADD CONSTRAINT "ClientProfile_assignedTherapistId_fkey" FOREIGN KEY ("assignedTherapistId") REFERENCES "TherapistProfile"("userId") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Appointment_organizationId_fkey') THEN
        ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Appointment_therapistId_fkey') THEN
        ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Appointment_clientId_fkey') THEN
        ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ClinicalNote_organizationId_fkey') THEN
        ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ClinicalNote_appointmentId_fkey') THEN
        ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ClinicalNote_therapistId_fkey') THEN
        ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;


-- Migration: 20260224072505_add_reviews_table
CREATE TABLE IF NOT EXISTS "Review" (
    "id" SERIAL NOT NULL,
    "therapistId" INTEGER NOT NULL,
    "clientId" INTEGER,
    "appointmentId" INTEGER,
    "reviewerName" TEXT NOT NULL,
    "rating" DOUBLE PRECISION NOT NULL,
    "comment" TEXT,
    "isAnonymous" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Review_therapistId_idx" ON "Review"("therapistId");
CREATE INDEX IF NOT EXISTS "Review_clientId_idx" ON "Review"("clientId");
CREATE INDEX IF NOT EXISTS "Review_rating_idx" ON "Review"("rating");

DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Review_therapistId_fkey') THEN
        ALTER TABLE "Review" ADD CONSTRAINT "Review_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Review_clientId_fkey') THEN
        ALTER TABLE "Review" ADD CONSTRAINT "Review_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Review_appointmentId_fkey') THEN
        ALTER TABLE "Review" ADD CONSTRAINT "Review_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- Migration: 20260226034733_add_cognito_id
-- Add cognitoId column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'User' AND column_name = 'cognitoId') THEN
        ALTER TABLE "User" ADD COLUMN "cognitoId" TEXT;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "User_cognitoId_key" ON "User"("cognitoId");
CREATE INDEX IF NOT EXISTS "User_cognitoId_idx" ON "User"("cognitoId");
