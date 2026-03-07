import { Context, PostConfirmationTriggerEvent } from "aws-lambda";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const handler = async (
  event: PostConfirmationTriggerEvent,
  context: Context,
): Promise<PostConfirmationTriggerEvent> => {
  console.log(
    "Received PostConfirmation event:",
    JSON.stringify(event, null, 2),
  );

  try {
    const { userAttributes } = event.request;
    const cognitoId = userAttributes.sub;
    const email = userAttributes.email;
    const firstName = userAttributes.given_name || "Unknown";
    const lastName = userAttributes.family_name || "User";

    if (!email) {
      console.warn("Skipping user sync: No email provided in user attributes.");
      return event;
    }

    console.log(`Syncing user to database: ${email} -> ${cognitoId}`);

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      // Update existing user with cognitoId
      console.log(
        `User ${email} already exists (ID: ${existingUser.id}). Updating cognitoId.`,
      );
      await prisma.user.update({
        where: { email },
        data: { cognitoId },
      });
    } else {
      // Determine role from group or default to client
      // Note: In post-confirmation, groups usually aren't finalized yet, but we'll default to 'client'
      const role = "client";

      // Create new user
      console.log(`User ${email} does not exist. Creating new user record.`);
      await prisma.user.create({
        data: {
          email,
          firstName,
          lastName,
          role,
          cognitoId,
          isActive: true,
        },
      });
    }

    console.log("Successfully synced user to database.");
  } catch (error) {
    console.error("Error syncing user to database:", error);
    // Don't throw the error back to Cognito, let the user sign up succeed.
    // They just won't be mapped in Postgres until we manually fix it.
  }

  // Return the event to Cognito so it knows we're done
  return event;
};
