import * as dotenv from "dotenv";
import * as path from "path";
import { PrismaClient } from "@prisma/client";

// Load environment variables from .env file
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const prisma = new PrismaClient();

// Sample data for genders and therapist locations/ratings
const GENDERS = ["male", "female", "non-binary", "prefer_not_to_say"];

const THERAPIST_LOCATIONS = [
  "New York, NY",
  "San Francisco, CA",
  "Austin, TX",
  "Miami, FL",
  "Chicago, IL",
];

const RATINGS = [4.2, 4.5, 4.8, 4.3, 4.7];

async function seedGenderForUsers() {
  console.log("Seeding gender attribute for existing users...");

  const users = await prisma.user.findMany();

  for (let i = 0; i < users.length; i++) {
    const gender = GENDERS[i % GENDERS.length];

    await prisma.user.update({
      where: { id: users[i].id },
      data: { gender },
    });

    console.log(`✓ User ${users[i].email} - gender set to: ${gender}`);
  }

  console.log(`✅ Gender seeding completed for ${users.length} users\n`);
}

async function seedLocationAndRatingForTherapists() {
  console.log("Seeding location and rating for existing therapist profiles...");

  const therapistProfiles = await prisma.therapistProfile.findMany();

  for (let i = 0; i < therapistProfiles.length; i++) {
    const location = THERAPIST_LOCATIONS[i % THERAPIST_LOCATIONS.length];
    const rating = RATINGS[i % RATINGS.length];

    await prisma.therapistProfile.update({
      where: { userId: therapistProfiles[i].userId },
      data: {
        location,
        rating,
      },
    });

    const user = await prisma.user.findUnique({
      where: { id: therapistProfiles[i].userId },
    });

    console.log(
      `✓ Therapist ${user?.firstName} ${user?.lastName} - location: ${location}, rating: ${rating}`
    );
  }

  console.log(
    `✅ Location and rating seeding completed for ${therapistProfiles.length} therapists\n`
  );
}

async function main() {
  try {
    console.log("\n=== Seeding Gender, Location, and Rating ===\n");

    await seedGenderForUsers();
    await seedLocationAndRatingForTherapists();

    console.log("✅ All seeding completed successfully!");
  } catch (error) {
    console.error("Error seeding database:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
