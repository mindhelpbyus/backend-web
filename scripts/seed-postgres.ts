
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('🌱 Seeding database...');

    // 1. Create Organization
    const org = await prisma.organization.upsert({
        where: { slug: 'default-org' },
        update: {},
        create: {
            name: 'Default Organization',
            slug: 'default-org',
            timezone: 'UTC'
        }
    });
    console.log('✅ Organization synced:', org.id);

    // 2. Create Therapist User (ID 1)
    const therapistUser = await prisma.user.upsert({
        where: { email: 'therapist@example.com' },
        update: {},
        create: {
            email: 'therapist@example.com',
            firstName: 'Test',
            lastName: 'Therapist',
            role: 'therapist',
            organizationId: org.id
        }
    });
    console.log('✅ Therapist User synced:', therapistUser.id);

    // 3. Create Therapist Profile
    const therapistProfile = await prisma.therapistProfile.upsert({
        where: { userId: therapistUser.id },
        update: {},
        create: {
            userId: therapistUser.id,
            bio: 'Experienced therapist.',
            clinicalSpecialties: ['anxiety', 'depression'],
            title: 'Clinical Psychologist',
            licenseNumber: 'LICSW-12345',
            yearsOfExperience: 10,
            sessionFees: 150.0
        }
    });
    console.log('✅ Therapist Profile synced:', therapistProfile.userId);

    // 4. Create Client User (ID 2)
    const clientUser = await prisma.user.upsert({
        where: { email: 'client@example.com' },
        update: {},
        create: {
            email: 'client@example.com',
            firstName: 'Test',
            lastName: 'Client',
            role: 'client',
            organizationId: org.id
        }
    });
    console.log('✅ Client User synced:', clientUser.id);

    // 5. Create Client Profile
    const clientProfile = await prisma.clientProfile.upsert({
        where: { userId: clientUser.id },
        update: {},
        create: {
            userId: clientUser.id,
        }
    });
    console.log('✅ Client Profile synced:', clientProfile.userId);

    console.log('🎉 Seeding completed successfully.');
    console.log(`\nUse these IDs in API Explorer:`);
    console.log(`Therapist ID: ${therapistUser.id}`);
    console.log(`Client ID: ${clientUser.id}`);
}

main()
    .catch((e) => {
        console.error('❌ Seeding failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
