import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// ============================================================================
// DATA GENERATORS
// ============================================================================

interface TherapistData {
  firstName: string;
  lastName: string;
  email: string;
  licenseNumber: string;
  licenseState: string;
  npi: string;
  clinicalSpecialties: string[];
  therapeuticModalities: string[];
  languagesSpoken: string[];
  sessionLengthsOffered: number[];
  acceptedInsurances: string[];
  bio: string;
  yearsOfExperience: number;
}

interface ClientData {
  firstName: string;
  lastName: string;
  email: string;
  preferredTherapyType: string;
  insuranceProvider?: string;
}

const THERAPISTS: TherapistData[] = [
  {
    firstName: "Sarah",
    lastName: "Johnson",
    email: "sarah.johnson@therapists.com",
    licenseNumber: "LIC-001-NY",
    licenseState: "NY",
    npi: "1234567890",
    clinicalSpecialties: ["anxiety", "depression", "cognitive-behavioral-therapy"],
    therapeuticModalities: ["CBT", "mindfulness", "psychoeducation"],
    languagesSpoken: ["English", "Spanish"],
    sessionLengthsOffered: [30, 45, 60],
    acceptedInsurances: ["Aetna", "Blue Cross", "United Healthcare"],
    bio: "Licensed clinical psychologist with 8 years of experience specializing in anxiety and depression treatment using evidence-based approaches.",
    yearsOfExperience: 8,
  },
  {
    firstName: "Michael",
    lastName: "Chen",
    email: "michael.chen@therapists.com",
    licenseNumber: "LIC-002-CA",
    licenseState: "CA",
    npi: "1234567891",
    clinicalSpecialties: ["trauma", "PTSD", "grief-counseling"],
    therapeuticModalities: ["EMDR", "trauma-focused-CBT", "somatic-experiencing"],
    languagesSpoken: ["English", "Mandarin", "Cantonese"],
    sessionLengthsOffered: [45, 60],
    acceptedInsurances: ["Cigna", "Humana", "Kaiser"],
    bio: "Trauma-informed therapist with 12 years of experience helping clients process traumatic experiences and build resilience.",
    yearsOfExperience: 12,
  },
  {
    firstName: "Emily",
    lastName: "Rodriguez",
    email: "emily.rodriguez@therapists.com",
    licenseNumber: "LIC-003-TX",
    licenseState: "TX",
    npi: "1234567892",
    clinicalSpecialties: ["couples-therapy", "relationship-counseling", "family-therapy"],
    therapeuticModalities: ["Emotionally-Focused-Therapy", "Gottman-Method", "systemic-therapy"],
    languagesSpoken: ["English", "Spanish", "Portuguese"],
    sessionLengthsOffered: [60, 90],
    acceptedInsurances: ["Aetna", "Blue Cross", "Cigna"],
    bio: "Couples and family therapist specializing in improving communication and resolving relationship conflicts.",
    yearsOfExperience: 10,
  },
  {
    firstName: "David",
    lastName: "Williams",
    email: "david.williams@therapists.com",
    licenseNumber: "LIC-004-FL",
    licenseState: "FL",
    npi: "1234567893",
    clinicalSpecialties: ["addiction-recovery", "substance-abuse", "behavioral-health"],
    therapeuticModalities: ["motivational-interviewing", "cognitive-behavioral-therapy", "12-step-facilitation"],
    languagesSpoken: ["English"],
    sessionLengthsOffered: [45, 60],
    acceptedInsurances: ["United Healthcare", "Humana", "Medicaid"],
    bio: "Addiction specialist with 15 years of experience helping clients achieve and maintain recovery.",
    yearsOfExperience: 15,
  },
  {
    firstName: "Jessica",
    lastName: "Martinez",
    email: "jessica.martinez@therapists.com",
    licenseNumber: "LIC-005-IL",
    licenseState: "IL",
    npi: "1234567894",
    clinicalSpecialties: ["child-psychology", "adolescent-therapy", "parenting-support"],
    therapeuticModalities: ["play-therapy", "cognitive-behavioral-therapy", "parent-coaching"],
    languagesSpoken: ["English", "Spanish"],
    sessionLengthsOffered: [30, 45, 60],
    acceptedInsurances: ["Blue Cross", "Cigna", "Aetna"],
    bio: "Child and adolescent therapist dedicated to helping young people navigate developmental challenges and emotional difficulties.",
    yearsOfExperience: 7,
  },
];

const CLIENTS: ClientData[] = [
  {
    firstName: "John",
    lastName: "Smith",
    email: "john.smith@email.com",
    preferredTherapyType: "individual",
    insuranceProvider: "Blue Cross",
  },
  {
    firstName: "Lisa",
    lastName: "Anderson",
    email: "lisa.anderson@email.com",
    preferredTherapyType: "individual",
    insuranceProvider: "Aetna",
  },
  {
    firstName: "Robert",
    lastName: "Taylor",
    email: "robert.taylor@email.com",
    preferredTherapyType: "couples",
    insuranceProvider: "United Healthcare",
  },
  {
    firstName: "Maria",
    lastName: "Garcia",
    email: "maria.garcia@email.com",
    preferredTherapyType: "family",
    insuranceProvider: "Cigna",
  },
  {
    firstName: "James",
    lastName: "Brown",
    email: "james.brown@email.com",
    preferredTherapyType: "individual",
    insuranceProvider: "Humana",
  },
  {
    firstName: "Patricia",
    lastName: "Lee",
    email: "patricia.lee@email.com",
    preferredTherapyType: "individual",
    insuranceProvider: "Blue Cross",
  },
  {
    firstName: "Christopher",
    lastName: "White",
    email: "christopher.white@email.com",
    preferredTherapyType: "couples",
    insuranceProvider: "Aetna",
  },
  {
    firstName: "Jennifer",
    lastName: "Harris",
    email: "jennifer.harris@email.com",
    preferredTherapyType: "individual",
    insuranceProvider: "Cigna",
  },
];

// ============================================================================
// SEED FUNCTIONS
// ============================================================================

async function seedOrganization() {
  console.log("Creating organization...");

  const org = await prisma.organization.upsert({
    where: { slug: "mental-health-clinic" },
    update: {},
    create: {
      name: "Mental Health Clinic",
      slug: "mental-health-clinic",
      description: "A comprehensive mental health and therapy clinic",
      website: "https://mentalhealthclinic.com",
      phone: "+1-555-0100",
      email: "info@mentalhealthclinic.com",
      address: "123 Wellness Street",
      city: "New York",
      state: "NY",
      zipCode: "10001",
      country: "USA",
      timezone: "America/New_York",
      isActive: true,
    },
  });

  console.log(`✓ Organization created: ${org.name}`);
  return org;
}

async function seedTherapists(organizationId: number) {
  console.log("Creating therapist users and profiles...");

  const therapistIds: number[] = [];

  for (const therapistData of THERAPISTS) {
    // Create user
    const user = await prisma.user.upsert({
      where: { email: therapistData.email },
      update: {},
      create: {
        email: therapistData.email,
        firstName: therapistData.firstName,
        lastName: therapistData.lastName,
        role: "therapist",
        organizationId,
        isActive: true,
      },
    });

    // Create therapist profile
    const profile = await prisma.therapistProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        licenseNumber: therapistData.licenseNumber,
        licenseState: therapistData.licenseState,
        licenseExpiration: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
        npi: therapistData.npi,
        clinicalSpecialties: therapistData.clinicalSpecialties,
        therapeuticModalities: therapistData.therapeuticModalities,
        languagesSpoken: therapistData.languagesSpoken,
        sessionLengthsOffered: therapistData.sessionLengthsOffered,
        acceptedInsurances: therapistData.acceptedInsurances,
        bio: therapistData.bio,
        yearsOfExperience: therapistData.yearsOfExperience,
        acceptingNewClients: true,
        timezone: "America/New_York",
        weeklySchedule: {
          Monday: { start: "09:00", end: "17:00" },
          Tuesday: { start: "09:00", end: "17:00" },
          Wednesday: { start: "09:00", end: "17:00" },
          Thursday: { start: "09:00", end: "17:00" },
          Friday: { start: "09:00", end: "17:00" },
          Saturday: { start: "10:00", end: "14:00" },
        },
      },
    });

    therapistIds.push(user.id);
    console.log(`✓ Therapist created: ${therapistData.firstName} ${therapistData.lastName}`);
  }

  return therapistIds;
}

async function seedClients(organizationId: number, therapistIds: number[]) {
  console.log("Creating client users and profiles...");

  const clientIds: number[] = [];

  for (let i = 0; i < CLIENTS.length; i++) {
    const clientData = CLIENTS[i];

    // Create user
    const user = await prisma.user.upsert({
      where: { email: clientData.email },
      update: {},
      create: {
        email: clientData.email,
        firstName: clientData.firstName,
        lastName: clientData.lastName,
        role: "client",
        organizationId,
        isActive: true,
      },
    });

    // Assign to a therapist (round-robin)
    const assignedTherapistId = therapistIds[i % therapistIds.length];

    // Create client profile
    const profile = await prisma.clientProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        assignedTherapistId,
        medicalHistory: {
          conditions: ["anxiety", "depression"],
          medications: ["sertraline"],
          allergies: [],
        },
        treatmentPlan: {
          goals: ["Reduce anxiety symptoms", "Improve sleep quality"],
          startDate: new Date(),
          frequency: "weekly",
        },
        safetyRiskLevel: "low",
        safetyRiskAssessment: {
          suicidalIdeation: false,
          selfHarm: false,
          homicidalIdeation: false,
          lastAssessmentDate: new Date(),
        },
        emergencyContact: {
          name: "Emergency Contact",
          phone: "+1-555-0200",
          relationship: "Family",
        },
        insuranceProvider: clientData.insuranceProvider,
        insurancePolicyNumber: `POL-${String(i + 1).padStart(6, "0")}`,
        insuranceGroupNumber: `GRP-${String(i + 1).padStart(4, "0")}`,
        preferredSessionLength: 60,
        preferredTherapyType: clientData.preferredTherapyType,
      },
    });

    clientIds.push(user.id);
    console.log(`✓ Client created: ${clientData.firstName} ${clientData.lastName}`);
  }

  return clientIds;
}

async function seedAppointments(
  organizationId: number,
  therapistIds: number[],
  clientIds: number[]
) {
  console.log("Creating appointments...");

  const appointmentCount = Math.min(therapistIds.length * 3, clientIds.length * 2);

  for (let i = 0; i < appointmentCount; i++) {
    const therapistId = therapistIds[i % therapistIds.length];
    const clientId = clientIds[i % clientIds.length];

    // Create appointments at different times
    const daysFromNow = Math.floor(i / 2) + 1;
    const startTime = new Date();
    startTime.setDate(startTime.getDate() + daysFromNow);
    startTime.setHours(9 + (i % 8), 0, 0, 0);

    const endTime = new Date(startTime);
    endTime.setHours(endTime.getHours() + 1);

    const appointment = await prisma.appointment.create({
      data: {
        organizationId,
        therapistId,
        clientId,
        startTime,
        endTime,
        type: "individual",
        status: i % 3 === 0 ? "completed" : i % 3 === 1 ? "confirmed" : "scheduled",
        notes: `Session ${i + 1} - Regular therapy session`,
        videoRoomId: `room-${therapistId}-${clientId}-${i}`,
      },
    });

    console.log(
      `✓ Appointment created: ${new Date(startTime).toLocaleDateString()} at ${new Date(startTime).toLocaleTimeString()}`
    );
  }
}

async function seedClinicalNotes(
  organizationId: number,
  therapistIds: number[],
  clientIds: number[]
) {
  console.log("Creating clinical notes...");

  // Get completed appointments
  const completedAppointments = await prisma.appointment.findMany({
    where: {
      organizationId,
      status: "completed",
    },
    take: 5,
  });

  for (const appointment of completedAppointments) {
    const note = await prisma.clinicalNote.create({
      data: {
        organizationId,
        appointmentId: appointment.id,
        therapistId: appointment.therapistId,
        clientId: appointment.clientId,
        noteType: "SOAP",
        subjective:
          "Client reports feeling anxious about upcoming work presentation. Sleep has been disrupted.",
        objective:
          "Client appeared alert and engaged. Demonstrated good insight into anxiety triggers.",
        assessment:
          "Generalized anxiety disorder with situational triggers. Client responding well to CBT interventions.",
        plan: "Continue weekly sessions. Practice grounding techniques. Consider referral to psychiatry if symptoms worsen.",
        diagnoses: ["F41.1"], // ICD-10 code for Generalized Anxiety Disorder
        isSigned: true,
        signedAt: new Date(),
        signedBy: appointment.therapistId,
      },
    });

    console.log(`✓ Clinical note created for appointment ${appointment.id}`);
  }
}

// ============================================================================
// MAIN SEED FUNCTION
// ============================================================================

async function main() {
  try {
    console.log("\n=== Seeding Therapist Database ===\n");

    // Seed organization
    const org = await seedOrganization();

    // Seed therapists
    const therapistIds = await seedTherapists(org.id);

    // Seed clients
    const clientIds = await seedClients(org.id, therapistIds);

    // Seed appointments
    await seedAppointments(org.id, therapistIds, clientIds);

    // Seed clinical notes
    await seedClinicalNotes(org.id, therapistIds, clientIds);

    console.log("\n✅ Database seeding completed successfully!");
    console.log(`\nSummary:`);
    console.log(`  - Organization: 1`);
    console.log(`  - Therapists: ${therapistIds.length}`);
    console.log(`  - Clients: ${clientIds.length}`);
    console.log(`  - Appointments: ${Math.min(therapistIds.length * 3, clientIds.length * 2)}`);
    console.log(`  - Clinical Notes: 5`);
  } catch (error) {
    console.error("Error seeding database:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
