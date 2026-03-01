import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seedData() {
  try {
    console.log('🌱 Starting seed process for client 18...');
    
    // Create client 18
    const client = await prisma.user.upsert({
      where: { id: 18 },
      update: {},
      create: {
        id: 18,
        email: 'client18@example.com',
        firstName: 'Test',
        lastName: 'Client',
        role: 'client',
        gender: 'female',
        isActive: true,
      },
    });
    console.log('✅ Client 18 created:', client.email);

    // Create client profile
    await prisma.clientProfile.upsert({
      where: { userId: 18 },
      update: {},
      create: {
        userId: 18,
        emergencyContact: {
          name: 'Emergency Contact',
          phone: '+1234567890',
          relationship: 'Family'
        },
      },
    });
    console.log('✅ Client profile created');

    // Create appointments
    const now = new Date();
    
    // Upcoming appointments
    const apt1 = await prisma.appointment.create({
      data: {
        clientId: 18,
        therapistId: 1,
        startTime: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
        endTime: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000),
        type: 'video',
        status: 'confirmed',
        consultingReason: 'Anxiety management session',
        sessionFees: 150.00,
        paymentTransactionId: 'txn_upcoming_001',
      },
    });
    console.log('✅ Appointment 1 created (upcoming):', apt1.id);

    const apt2 = await prisma.appointment.create({
      data: {
        clientId: 18,
        therapistId: 2,
        startTime: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000),
        endTime: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000 + 45 * 60 * 1000),
        type: 'video',
        status: 'confirmed',
        consultingReason: 'Depression counseling',
        sessionFees: 150.00,
        paymentTransactionId: 'txn_upcoming_002',
      },
    });
    console.log('✅ Appointment 2 created (upcoming):', apt2.id);

    // Past appointments
    const apt3 = await prisma.appointment.create({
      data: {
        clientId: 18,
        therapistId: 1,
        startTime: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
        endTime: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000),
        type: 'video',
        status: 'completed',
        consultingReason: 'Initial consultation',
        sessionFees: 150.00,
        paymentTransactionId: 'txn_past_001',
      },
    });
    console.log('✅ Appointment 3 created (past):', apt3.id);

    const apt4 = await prisma.appointment.create({
      data: {
        clientId: 18,
        therapistId: 2,
        startTime: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
        endTime: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000),
        type: 'video',
        status: 'completed',
        consultingReason: 'Follow-up session',
        sessionFees: 150.00,
        paymentTransactionId: 'txn_past_002',
      },
    });
    console.log('✅ Appointment 4 created (past):', apt4.id);

    // Cancelled appointment
    const apt5 = await prisma.appointment.create({
      data: {
        clientId: 18,
        therapistId: 1,
        startTime: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
        endTime: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000),
        type: 'video',
        status: 'cancelled',
        consultingReason: 'Stress management',
        cancellationReason: 'Client requested cancellation',
        sessionFees: 150.00,
        paymentTransactionId: 'txn_cancelled_001',
        refundTransactionId: 'refund_001',
      },
    });
    console.log('✅ Appointment 5 created (cancelled):', apt5.id);

    // Pending appointment
    const apt6 = await prisma.appointment.create({
      data: {
        clientId: 18,
        therapistId: 2,
        startTime: new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000),
        endTime: new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000),
        type: 'video',
        status: 'pending',
        consultingReason: 'Therapy session',
        sessionFees: 150.00,
      },
    });
    console.log('✅ Appointment 6 created (pending):', apt6.id);

    // Count appointments
    const count = await prisma.appointment.count({
      where: { clientId: 18 },
    });
    console.log('');
    console.log('🎉 Seed completed successfully!');
    console.log(`📊 Total appointments for client 18: ${count}`);
    
  } catch (error) {
    console.error('❌ Error seeding data:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seedData();
