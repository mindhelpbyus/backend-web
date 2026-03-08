import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const body = { "therapistId": "999999", "clientId": "18", "startTime": "2026-03-09T21:00:00.000Z", "endTime": "2026-03-09T22:00:00.000Z", "type": "video", "status": "initiated", "consultingReason": "First time · Career" };
  try {
    await prisma.appointment.create({
      data: {
        therapistId: parseInt(body.therapistId, 10),
        clientId: parseInt(body.clientId, 10),
        startTime: new Date(body.startTime),
        endTime: new Date(body.endTime),
        type: body.type,
        status: body.status,
        consultingReason: body.consultingReason || null,
        notes: null
      }
    });
  } catch (e: any) {
    console.error(e.message);
  } finally {
    await prisma.$disconnect();
  }
}
main();
