import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const date = new Date('2026-04-12');
  let startTime = new Date(date);
  startTime.setHours(0, 0, 0, 0);
  let endTime = new Date(date);
  endTime.setHours(23, 59, 59, 999);

  const appointments = await prisma.appointment.findMany({
    where: {
      startTime: {
        gte: startTime,
        lt: endTime,
      }
    },
    include: {
      therapist: { select: { id: true, firstName: true } }
    }
  });

  console.log("Appointments for April 12:");
  for (const apt of appointments) {
    console.log(`- ID: ${apt.id}, Therapist: ${apt.therapistId} (${apt.therapist?.firstName}), Start: ${apt.startTime.toISOString()}, End: ${apt.endTime.toISOString()}, Status: ${apt.status}`);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
