-- CreateEnum for User roles
CREATE TYPE "UserRole" AS ENUM ('therapist', 'client', 'admin');

-- CreateEnum for Appointment status
CREATE TYPE "AppointmentStatus" AS ENUM ('scheduled', 'confirmed', 'completed', 'cancelled', 'no-show');

-- CreateEnum for Appointment type
CREATE TYPE "AppointmentType" AS ENUM ('individual', 'couples', 'family', 'group');

-- CreateEnum for Clinical Note type
CREATE TYPE "ClinicalNoteType" AS ENUM ('SOAP', 'DAP', 'progress_note');

-- CreateEnum for Safety Risk Level
CREATE TYPE "SafetyRiskLevel" AS ENUM ('low', 'medium', 'high');

-- CreateTable Organization
CREATE TABLE "Organization" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "name" VARCHAR(255) NOT NULL UNIQUE,
    "slug" VARCHAR(255) NOT NULL UNIQUE,
    "description" TEXT,
    "logo" VARCHAR(500),
    "website" VARCHAR(500),
    "phone" VARCHAR(20),
    "email" VARCHAR(255),
    "address" VARCHAR(500),
    "city" VARCHAR(100),
    "state" VARCHAR(100),
    "zipCode" VARCHAR(20),
    "country" VARCHAR(100),
    "timezone" VARCHAR(50) NOT NULL DEFAULT 'UTC',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);

-- CreateIndex on Organization
CREATE INDEX "Organization_slug_idx" ON "Organization"("slug");
CREATE INDEX "Organization_isActive_idx" ON "Organization"("isActive");

-- CreateTable User
CREATE TABLE "User" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "email" VARCHAR(255) NOT NULL UNIQUE,
    "firstName" VARCHAR(100) NOT NULL,
    "lastName" VARCHAR(100) NOT NULL,
    "role" VARCHAR(50) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "organizationId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex on User
CREATE INDEX "User_email_idx" ON "User"("email");
CREATE INDEX "User_role_idx" ON "User"("role");
CREATE INDEX "User_organizationId_idx" ON "User"("organizationId");
CREATE INDEX "User_isActive_idx" ON "User"("isActive");

-- CreateTable TherapistProfile
CREATE TABLE "TherapistProfile" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "userId" INTEGER NOT NULL UNIQUE,
    "licenseNumber" VARCHAR(100),
    "licenseState" VARCHAR(50),
    "licenseExpiration" TIMESTAMP(3),
    "npi" VARCHAR(20),
    "clinicalSpecialties" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "therapeuticModalities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "languagesSpoken" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sessionLengthsOffered" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "acceptedInsurances" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "bio" TEXT,
    "profilePhoto" VARCHAR(500),
    "yearsOfExperience" INTEGER,
    "acceptingNewClients" BOOLEAN NOT NULL DEFAULT true,
    "weeklySchedule" JSONB,
    "timezone" VARCHAR(50) NOT NULL DEFAULT 'UTC',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TherapistProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex on TherapistProfile
CREATE INDEX "TherapistProfile_userId_idx" ON "TherapistProfile"("userId");
CREATE INDEX "TherapistProfile_acceptingNewClients_idx" ON "TherapistProfile"("acceptingNewClients");

-- CreateTable ClientProfile
CREATE TABLE "ClientProfile" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "userId" INTEGER NOT NULL UNIQUE,
    "assignedTherapistId" INTEGER,
    "medicalHistory" JSONB,
    "treatmentPlan" JSONB,
    "safetyRiskLevel" VARCHAR(50),
    "safetyRiskAssessment" JSONB,
    "emergencyContact" JSONB,
    "insuranceProvider" VARCHAR(255),
    "insurancePolicyNumber" VARCHAR(100),
    "insuranceGroupNumber" VARCHAR(100),
    "preferredSessionLength" INTEGER,
    "preferredTherapyType" VARCHAR(100),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClientProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClientProfile_assignedTherapistId_fkey" FOREIGN KEY ("assignedTherapistId") REFERENCES "TherapistProfile" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex on ClientProfile
CREATE INDEX "ClientProfile_userId_idx" ON "ClientProfile"("userId");
CREATE INDEX "ClientProfile_assignedTherapistId_idx" ON "ClientProfile"("assignedTherapistId");
CREATE INDEX "ClientProfile_safetyRiskLevel_idx" ON "ClientProfile"("safetyRiskLevel");

-- CreateTable Appointment
CREATE TABLE "Appointment" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "organizationId" INTEGER,
    "therapistId" INTEGER NOT NULL,
    "clientId" INTEGER,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "type" VARCHAR(50) NOT NULL,
    "status" VARCHAR(50) NOT NULL DEFAULT 'scheduled',
    "notes" TEXT,
    "videoRoomUrl" VARCHAR(500),
    "videoRoomId" VARCHAR(255),
    "cancelledAt" TIMESTAMP(3),
    "cancelledBy" INTEGER,
    "cancellationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Appointment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Appointment_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Appointment_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex on Appointment
CREATE INDEX "Appointment_therapistId_idx" ON "Appointment"("therapistId");
CREATE INDEX "Appointment_clientId_idx" ON "Appointment"("clientId");
CREATE INDEX "Appointment_organizationId_idx" ON "Appointment"("organizationId");
CREATE INDEX "Appointment_startTime_idx" ON "Appointment"("startTime");
CREATE INDEX "Appointment_status_idx" ON "Appointment"("status");

-- CreateTable ClinicalNote
CREATE TABLE "ClinicalNote" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "organizationId" INTEGER,
    "appointmentId" INTEGER,
    "therapistId" INTEGER NOT NULL,
    "clientId" INTEGER,
    "noteType" VARCHAR(50) NOT NULL,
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
    CONSTRAINT "ClinicalNote_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ClinicalNote_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ClinicalNote_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex on ClinicalNote
CREATE INDEX "ClinicalNote_organizationId_idx" ON "ClinicalNote"("organizationId");
CREATE INDEX "ClinicalNote_appointmentId_idx" ON "ClinicalNote"("appointmentId");
CREATE INDEX "ClinicalNote_therapistId_idx" ON "ClinicalNote"("therapistId");
CREATE INDEX "ClinicalNote_isSigned_idx" ON "ClinicalNote"("isSigned");

-- Create performance indexes
CREATE INDEX "User_email_role_idx" ON "User"("email", "role");
CREATE INDEX "Appointment_therapistId_startTime_idx" ON "Appointment"("therapistId", "startTime");
CREATE INDEX "Appointment_clientId_startTime_idx" ON "Appointment"("clientId", "startTime");
CREATE INDEX "ClinicalNote_therapistId_createdAt_idx" ON "ClinicalNote"("therapistId", "createdAt");
