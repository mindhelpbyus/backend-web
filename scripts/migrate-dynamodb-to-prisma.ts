import { PrismaClient } from "@prisma/client";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";

const prisma = new PrismaClient();

// Initialize DynamoDB client for local development
const dynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION || "us-east-1",
  endpoint: process.env.DYNAMODB_ENDPOINT || "http://localhost:8000",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "dummy",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "dummy",
  },
});

const docClient = DynamoDBDocumentClient.from(dynamoClient);

// ============================================================================
// MIGRATION STATISTICS
// ============================================================================

interface MigrationStats {
  therapistsCreated: number;
  clientsCreated: number;
  appointmentsMigrated: number;
  clinicalNotesMigrated: number;
  consultationServicesMigrated: number;
  errors: Array<{ entity: string; id: string; error: string }>;
}

const stats: MigrationStats = {
  therapistsCreated: 0,
  clientsCreated: 0,
  appointmentsMigrated: 0,
  clinicalNotesMigrated: 0,
  consultationServicesMigrated: 0,
  errors: [],
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function logProgress(message: string) {
  console.log(`[${new Date().toISOString()}] ${message}`);
}

function logError(message: string) {
  console.error(`[${new Date().toISOString()}] ERROR: ${message}`);
}

// ============================================================================
// MIGRATION FUNCTIONS
// ============================================================================

/**
 * Migrate Doctor records from DynamoDB to Therapist/TherapistProfile in Prisma
 */
async function migrateDoctors(organizationId: number) {
  logProgress("Starting Doctor → Therapist migration...");

  try {
    // Scan all doctors from DynamoDB
    const scanResult = await docClient.send(
      new ScanCommand({
        TableName: process.env.DOCTORS_TABLE || "DoctorsTable",
      })
    );

    const doctors = scanResult.Items || [];
    logProgress(`Found ${doctors.length} doctors to migrate`);

    for (const doctor of doctors) {
      try {
        // Extract doctor data
        const doctorId = doctor.doctorId || doctor.id;
        const email = doctor.email || `doctor-${doctorId}@example.com`;
        const firstName = doctor.firstName || doctor.name?.split(" ")[0] || "Unknown";
        const lastName = doctor.lastName || doctor.name?.split(" ")[1] || "Doctor";

        // Check if therapist already exists
        const existingTherapist = await prisma.user.findUnique({
          where: { email },
        });

        if (existingTherapist) {
          logProgress(`Therapist ${email} already exists, skipping...`);
          continue;
        }

        // Create user with therapist role
        const user = await prisma.user.create({
          data: {
            email,
            firstName,
            lastName,
            role: "therapist",
            organizationId,
            isActive: doctor.isActive !== false,
          },
        });

        // Create therapist profile
        await prisma.therapistProfile.create({
          data: {
            userId: user.id,
            licenseNumber: doctor.licenseNumber,
            licenseState: doctor.licenseState,
            npi: doctor.npi,
            clinicalSpecialties: doctor.specialties || doctor.clinicalSpecialties || [],
            therapeuticModalities: doctor.modalities || doctor.therapeuticModalities || [],
            languagesSpoken: doctor.languages || doctor.languagesSpoken || ["English"],
            sessionLengthsOffered: doctor.sessionLengths || [60],
            acceptedInsurances: doctor.insurances || doctor.acceptedInsurances || [],
            bio: doctor.bio || doctor.description,
            profilePhoto: doctor.imagePath || doctor.profilePhoto,
            yearsOfExperience: doctor.yearsExperience || doctor.experience || 0,
            acceptingNewClients: doctor.acceptingNewClients !== false,
            timezone: doctor.timezone || "America/New_York",
            weeklySchedule: doctor.weeklySchedule || {
              Monday: { start: "09:00", end: "17:00" },
              Tuesday: { start: "09:00", end: "17:00" },
              Wednesday: { start: "09:00", end: "17:00" },
              Thursday: { start: "09:00", end: "17:00" },
              Friday: { start: "09:00", end: "17:00" },
              Saturday: { start: "10:00", end: "14:00" },
            },
          },
        });

        stats.therapistsCreated++;
        logProgress(`✓ Migrated doctor: ${firstName} ${lastName} (${email})`);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        logError(`Failed to migrate doctor ${doctor.doctorId}: ${errorMsg}`);
        stats.errors.push({
          entity: "Doctor",
          id: doctor.doctorId || "unknown",
          error: errorMsg,
        });
      }
    }

    logProgress(`Doctor migration completed: ${stats.therapistsCreated} therapists created`);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    logError(`Doctor migration failed: ${errorMsg}`);
    throw error;
  }
}

/**
 * Migrate Patient records from DynamoDB to Client/ClientProfile in Prisma
 */
async function migratePatients(organizationId: number) {
  logProgress("Starting Patient → Client migration...");

  try {
    // Scan all patients from DynamoDB
    const scanResult = await docClient.send(
      new ScanCommand({
        TableName: process.env.PATIENTS_TABLE || "PatientsTable",
      })
    );

    const patients = scanResult.Items || [];
    logProgress(`Found ${patients.length} patients to migrate`);

    // Get all therapists for assignment
    const therapists = await prisma.therapistProfile.findMany({
      take: 1,
    });

    const defaultTherapistId = therapists[0]?.id;

    for (const patient of patients) {
      try {
        // Extract patient data
        const patientId = patient.patientId || patient.id;
        const email = patient.email || `patient-${patientId}@example.com`;
        const firstName = patient.firstName || patient.name?.split(" ")[0] || "Unknown";
        const lastName = patient.lastName || patient.name?.split(" ")[1] || "Patient";

        // Check if client already exists
        const existingClient = await prisma.user.findUnique({
          where: { email },
        });

        if (existingClient) {
          logProgress(`Client ${email} already exists, skipping...`);
          continue;
        }

        // Create user with client role
        const user = await prisma.user.create({
          data: {
            email,
            firstName,
            lastName,
            role: "client",
            organizationId,
            isActive: patient.isActive !== false,
          },
        });

        // Create client profile
        await prisma.clientProfile.create({
          data: {
            userId: user.id,
            assignedTherapistId: defaultTherapistId,
            medicalHistory: patient.medicalHistory || {
              conditions: [],
              medications: [],
              allergies: [],
            },
            treatmentPlan: patient.treatmentPlan || {
              goals: [],
              startDate: new Date(),
              frequency: "weekly",
            },
            safetyRiskLevel: patient.safetyRiskLevel || "low",
            safetyRiskAssessment: patient.safetyRiskAssessment || {
              suicidalIdeation: false,
              selfHarm: false,
              homicidalIdeation: false,
              lastAssessmentDate: new Date(),
            },
            emergencyContact: patient.emergencyContact || {
              name: "Emergency Contact",
              phone: "",
              relationship: "",
            },
            insuranceProvider: patient.insuranceProvider,
            insurancePolicyNumber: patient.insurancePolicyNumber,
            insuranceGroupNumber: patient.insuranceGroupNumber,
            preferredSessionLength: patient.preferredSessionLength || 60,
            preferredTherapyType: patient.preferredTherapyType || "individual",
          },
        });

        stats.clientsCreated++;
        logProgress(`✓ Migrated patient: ${firstName} ${lastName} (${email})`);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        logError(`Failed to migrate patient ${patient.patientId}: ${errorMsg}`);
        stats.errors.push({
          entity: "Patient",
          id: patient.patientId || "unknown",
          error: errorMsg,
        });
      }
    }

    logProgress(`Patient migration completed: ${stats.clientsCreated} clients created`);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    logError(`Patient migration failed: ${errorMsg}`);
    throw error;
  }
}

/**
 * Migrate Appointment records from DynamoDB to Prisma
 */
async function migrateAppointments(organizationId: number) {
  logProgress("Starting Appointment migration...");

  try {
    // Scan all appointments from DynamoDB
    const scanResult = await docClient.send(
      new ScanCommand({
        TableName: process.env.APPOINTMENTS_TABLE || "AppointmentsTable",
      })
    );

    const appointments = scanResult.Items || [];
    logProgress(`Found ${appointments.length} appointments to migrate`);

    for (const appointment of appointments) {
      try {
        // Find therapist by ID
        const therapist = await prisma.user.findFirst({
          where: {
            role: "therapist",
            therapistProfile: {
              isNot: null,
            },
          },
        });

        if (!therapist) {
          logProgress("No therapist found, skipping appointment migration");
          continue;
        }

        // Find client by ID if exists
        let clientId: number | null = null;
        if (appointment.clientId || appointment.patientId) {
          const client = await prisma.user.findFirst({
            where: {
              role: "client",
              clientProfile: {
                isNot: null,
              },
            },
          });
          clientId = client?.id || null;
        }

        // Parse dates
        const startTime = new Date(appointment.startTime || appointment.start);
        const endTime = new Date(appointment.endTime || appointment.end);

        // Check if appointment already exists
        const existingAppointment = await prisma.appointment.findFirst({
          where: {
            therapistId: therapist.id,
            startTime,
          },
        });

        if (existingAppointment) {
          logProgress(`Appointment on ${startTime} already exists, skipping...`);
          continue;
        }

        // Create appointment
        await prisma.appointment.create({
          data: {
            organizationId,
            therapistId: therapist.id,
            clientId,
            startTime,
            endTime,
            type: appointment.type || "individual",
            status: appointment.status || "scheduled",
            notes: appointment.notes,
            videoRoomUrl: appointment.videoRoomUrl,
            videoRoomId: appointment.videoRoomId,
          },
        });

        stats.appointmentsMigrated++;
        logProgress(`✓ Migrated appointment: ${startTime.toISOString()}`);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        logError(`Failed to migrate appointment: ${errorMsg}`);
        stats.errors.push({
          entity: "Appointment",
          id: appointment.appointmentId || "unknown",
          error: errorMsg,
        });
      }
    }

    logProgress(`Appointment migration completed: ${stats.appointmentsMigrated} appointments migrated`);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    logError(`Appointment migration failed: ${errorMsg}`);
    throw error;
  }
}

/**
 * Migrate Consultation Services from DynamoDB to TherapistProfile fields
 */
async function migrateConsultationServices(organizationId: number) {
  logProgress("Starting Consultation Services migration...");

  try {
    // Scan all consultation services from DynamoDB
    const scanResult = await docClient.send(
      new ScanCommand({
        TableName: process.env.CONSULTATION_SERVICES_TABLE || "ConsultationServicesTable",
      })
    );

    const services = scanResult.Items || [];
    logProgress(`Found ${services.length} consultation services to migrate`);

    for (const service of services) {
      try {
        // Find therapist by ID
        const therapist = await prisma.user.findFirst({
          where: {
            role: "therapist",
            therapistProfile: {
              isNot: null,
            },
          },
        });

        if (!therapist || !therapist.therapistProfile) {
          logProgress("No therapist found, skipping service migration");
          continue;
        }

        // Update therapist profile with service information
        await prisma.therapistProfile.update({
          where: { userId: therapist.id },
          data: {
            sessionLengthsOffered: service.sessionLengths || [60],
            acceptedInsurances: service.insurances || [],
            therapeuticModalities: service.modalities || [],
          },
        });

        stats.consultationServicesMigrated++;
        logProgress(`✓ Migrated consultation service for therapist ${therapist.id}`);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        logError(`Failed to migrate consultation service: ${errorMsg}`);
        stats.errors.push({
          entity: "ConsultationService",
          id: service.serviceId || "unknown",
          error: errorMsg,
        });
      }
    }

    logProgress(
      `Consultation Services migration completed: ${stats.consultationServicesMigrated} services migrated`
    );
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    logError(`Consultation Services migration failed: ${errorMsg}`);
    throw error;
  }
}

/**
 * Migrate Clinical Notes from DynamoDB to Prisma
 */
async function migrateClinicalNotes(organizationId: number) {
  logProgress("Starting Clinical Notes migration...");

  try {
    // Scan all clinical notes from DynamoDB
    const scanResult = await docClient.send(
      new ScanCommand({
        TableName: process.env.CLINICAL_NOTES_TABLE || "ClinicalNotesTable",
      })
    );

    const notes = scanResult.Items || [];
    logProgress(`Found ${notes.length} clinical notes to migrate`);

    for (const note of notes) {
      try {
        // Find therapist
        const therapist = await prisma.user.findFirst({
          where: {
            role: "therapist",
            therapistProfile: {
              isNot: null,
            },
          },
        });

        if (!therapist) {
          logProgress("No therapist found, skipping clinical note migration");
          continue;
        }

        // Find appointment if exists
        let appointmentId: number | null = null;
        if (note.appointmentId) {
          const appointment = await prisma.appointment.findUnique({
            where: { id: note.appointmentId },
          });
          appointmentId = appointment?.id || null;
        }

        // Create clinical note
        await prisma.clinicalNote.create({
          data: {
            organizationId,
            appointmentId,
            therapistId: therapist.id,
            clientId: note.clientId,
            noteType: note.noteType || "SOAP",
            subjective: note.subjective,
            objective: note.objective,
            assessment: note.assessment,
            plan: note.plan,
            diagnoses: note.diagnoses || [],
            isSigned: note.isSigned || false,
            signedAt: note.signedAt ? new Date(note.signedAt) : null,
            signedBy: note.signedBy,
          },
        });

        stats.clinicalNotesMigrated++;
        logProgress(`✓ Migrated clinical note: ${note.noteId || "unknown"}`);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        logError(`Failed to migrate clinical note: ${errorMsg}`);
        stats.errors.push({
          entity: "ClinicalNote",
          id: note.noteId || "unknown",
          error: errorMsg,
        });
      }
    }

    logProgress(`Clinical Notes migration completed: ${stats.clinicalNotesMigrated} notes migrated`);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    logError(`Clinical Notes migration failed: ${errorMsg}`);
    throw error;
  }
}

// ============================================================================
// MAIN MIGRATION FUNCTION
// ============================================================================

async function main() {
  try {
    logProgress("=== Starting DynamoDB to Prisma Migration ===");

    // Create or get organization
    const org = await prisma.organization.upsert({
      where: { slug: "bedrockhealth" },
      update: {},
      create: {
        name: "Bedrockhealth",
        slug: "bedrockhealth",
        description: "Mental health organization",
        timezone: "America/New_York",
        isActive: true,
      },
    });

    logProgress(`Using organization: ${org.name} (ID: ${org.id})`);

    // Run migrations in order
    await migrateDoctors(org.id);
    await migratePatients(org.id);
    await migrateAppointments(org.id);
    await migrateConsultationServices(org.id);
    await migrateClinicalNotes(org.id);

    // Print summary
    logProgress("\n=== Migration Summary ===");
    logProgress(`Therapists created: ${stats.therapistsCreated}`);
    logProgress(`Clients created: ${stats.clientsCreated}`);
    logProgress(`Appointments migrated: ${stats.appointmentsMigrated}`);
    logProgress(`Consultation services migrated: ${stats.consultationServicesMigrated}`);
    logProgress(`Clinical notes migrated: ${stats.clinicalNotesMigrated}`);

    if (stats.errors.length > 0) {
      logProgress(`\nErrors encountered: ${stats.errors.length}`);
      stats.errors.forEach((err) => {
        logError(`  - ${err.entity} (${err.id}): ${err.error}`);
      });
    }

    logProgress("\n✅ Migration completed successfully!");
  } catch (error) {
    logError(`Migration failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
