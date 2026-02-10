const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Create organization
  const org = await prisma.organization.create({
    data: {
      name: 'Mental Health Clinic',
      slug: 'mental-health-clinic',
      description: 'A comprehensive mental health clinic',
      timezone: 'UTC'
    }
  });
  console.log('✓ Organization created:', org.id);

  // Create therapists
  const therapist1 = await prisma.user.create({
    data: {
      email: 'dr.smith@clinic.com',
      firstName: 'John',
      lastName: 'Smith',
      role: 'therapist',
      gender: 'male',
      dateOfBirth: new Date('1980-05-15'),
      organizationId: org.id
    }
  });
  console.log('✓ Therapist 1 created:', therapist1.id);

  const therapist2 = await prisma.user.create({
    data: {
      email: 'dr.johnson@clinic.com',
      firstName: 'Sarah',
      lastName: 'Johnson',
      role: 'therapist',
      gender: 'female',
      dateOfBirth: new Date('1985-08-22'),
      organizationId: org.id
    }
  });
  console.log('✓ Therapist 2 created:', therapist2.id);

  // Create therapist profiles
  const profile1 = await prisma.therapistProfile.create({
    data: {
      userId: therapist1.id,
      title: 'Clinical Psychologist',
      licenseNumber: 'PSY-12345',
      licenseState: 'CA',
      npi: '1234567890',
      clinicalSpecialties: ['Depression', 'Anxiety', 'PTSD'],
      therapeuticModalities: ['CBT', 'DBT', 'Psychodynamic'],
      languagesSpoken: ['English', 'Spanish'],
      sessionLengthsOffered: [30, 45, 60],
      acceptedInsurances: ['Blue Cross', 'Aetna', 'United'],
      sessionFees: 150.00,
      bio: 'Experienced clinical psychologist with 15 years of practice',
      yearsOfExperience: 15,
      location: 'San Francisco, CA',
      rating: 4.8,
      acceptingNewClients: true,
      timezone: 'America/Los_Angeles'
    }
  });
  console.log('✓ Therapist profile 1 created');

  const profile2 = await prisma.therapistProfile.create({
    data: {
      userId: therapist2.id,
      title: 'Licensed Marriage and Family Therapist',
      licenseNumber: 'LMFT-54321',
      licenseState: 'CA',
      npi: '0987654321',
      clinicalSpecialties: ['Couples Therapy', 'Family Therapy', 'Relationship Issues'],
      therapeuticModalities: ['Emotionally Focused Therapy', 'Systemic Therapy'],
      languagesSpoken: ['English', 'French'],
      sessionLengthsOffered: [45, 60],
      acceptedInsurances: ['Blue Cross', 'Cigna'],
      sessionFees: 175.00,
      bio: 'Specialized in couples and family dynamics',
      yearsOfExperience: 12,
      location: 'Oakland, CA',
      rating: 4.9,
      acceptingNewClients: true,
      timezone: 'America/Los_Angeles'
    }
  });
  console.log('✓ Therapist profile 2 created');

  // Create clients
  const client1 = await prisma.user.create({
    data: {
      email: 'client1@example.com',
      firstName: 'Alice',
      lastName: 'Brown',
      role: 'client',
      gender: 'female',
      dateOfBirth: new Date('1990-03-10'),
      organizationId: org.id
    }
  });
  console.log('✓ Client 1 created:', client1.id);

  const client2 = await prisma.user.create({
    data: {
      email: 'client2@example.com',
      firstName: 'Bob',
      lastName: 'Wilson',
      role: 'client',
      gender: 'male',
      dateOfBirth: new Date('1988-07-20'),
      organizationId: org.id
    }
  });
  console.log('✓ Client 2 created:', client2.id);

  // Create client profiles
  await prisma.clientProfile.create({
    data: {
      userId: client1.id,
      assignedTherapistId: therapist1.id,
      safetyRiskLevel: 'low',
      insuranceProvider: 'Blue Cross',
      insurancePolicyNumber: 'BC123456',
      preferredSessionLength: 60,
      preferredTherapyType: 'individual'
    }
  });
  console.log('✓ Client profile 1 created');

  await prisma.clientProfile.create({
    data: {
      userId: client2.id,
      assignedTherapistId: therapist2.id,
      safetyRiskLevel: 'low',
      insuranceProvider: 'Cigna',
      insurancePolicyNumber: 'CG789012',
      preferredSessionLength: 45,
      preferredTherapyType: 'couples'
    }
  });
  console.log('✓ Client profile 2 created');

  // Create appointments
  const now = new Date();
  const appointment1 = await prisma.appointment.create({
    data: {
      organizationId: org.id,
      therapistId: therapist1.id,
      clientId: client1.id,
      startTime: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
      endTime: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000), // 1 hour session
      type: 'individual',
      status: 'scheduled',
      consultingReason: 'Anxiety management',
      sessionFees: 150.00,
      gst: 15.00,
      serviceCharge: 5.00,
      totalFees: 170.00,
      notes: 'First session - intake'
    }
  });
  console.log('✓ Appointment 1 created');

  const appointment2 = await prisma.appointment.create({
    data: {
      organizationId: org.id,
      therapistId: therapist2.id,
      clientId: client2.id,
      startTime: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000), // 14 days from now
      endTime: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000 + 45 * 60 * 1000), // 45 min session
      type: 'couples',
      status: 'scheduled',
      consultingReason: 'Relationship counseling',
      sessionFees: 175.00,
      gst: 17.50,
      serviceCharge: 5.00,
      totalFees: 197.50,
      notes: 'Couples therapy session'
    }
  });
  console.log('✓ Appointment 2 created');

  // Create clinical notes
  await prisma.clinicalNote.create({
    data: {
      organizationId: org.id,
      appointmentId: appointment1.id,
      therapistId: therapist1.id,
      clientId: client1.id,
      noteType: 'SOAP',
      subjective: 'Client reports increased anxiety over the past week',
      objective: 'Client appeared calm during session, good eye contact',
      assessment: 'Generalized Anxiety Disorder',
      plan: 'Continue CBT techniques, prescribe relaxation exercises',
      diagnoses: ['F41.1'],
      isSigned: false
    }
  });
  console.log('✓ Clinical note 1 created');

  console.log('\n✓ Database seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
