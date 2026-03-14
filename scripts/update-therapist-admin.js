/**
 * One-off admin script to update a therapist's email and cognitoId in RDS.
 * Deploy as a Lambda or run via an existing Lambda invoke.
 *
 * Usage as Lambda payload:
 * { "firstName": "Sarah", "lastName": "Johnson", "email": "...", "cognitoId": "..." }
 */

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

exports.handler = async (event) => {
  const { firstName, lastName, email, cognitoId } = event;

  if (!firstName || !lastName || !email || !cognitoId) {
    return { statusCode: 400, body: 'Missing required fields: firstName, lastName, email, cognitoId' };
  }

  try {
    // Find the user first
    const user = await prisma.user.findFirst({
      where: { firstName, lastName, role: 'therapist' },
      select: { id: true, email: true, cognitoId: true }
    });

    if (!user) {
      return { statusCode: 404, body: `Therapist ${firstName} ${lastName} not found` };
    }

    console.log('Found therapist:', user);

    // Update email and cognitoId
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { email, cognitoId },
      select: { id: true, email: true, cognitoId: true, firstName: true, lastName: true }
    });

    console.log('Updated therapist:', updated);
    return { statusCode: 200, body: JSON.stringify(updated) };
  } finally {
    await prisma.$disconnect();
  }
};
