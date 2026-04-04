import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function test() {
  try {
    const therapists = await prisma.user.findMany({
      where: { role: 'therapist' },
      include: { therapistProfile: true },
      take: 1
    });
    console.log(JSON.stringify(therapists, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    await prisma.$disconnect();
  }
}
test();
