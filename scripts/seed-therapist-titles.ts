import * as dotenv from "dotenv";
import * as path from "path";
import { PrismaClient } from "@prisma/client";

// Load environment variables from .env file
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const prisma = new PrismaClient();

// Sample professional titles
const TITLES = [
  "Clinical Psychologist",
  "Licensed Professional Counselor",
  "Licensed Marriage and Family Therapist",
  "Psychiatric Nurse Practitioner",
  "Licensed Clinical Social Worker",
  "Psychotherapist",
  "Mental Health Counselor",
  "Behavioral Health Specialist",
];

async function seedTherapistTitles() {
  console.log("Seeding professional titles for therapists...");

  const therapistProfiles = await prisma.therapistProfile.findMany();

  for (let i = 0; i < therapistProfiles.length; i++) {
    const title = TITLES[i % TITLES.length];

    await prisma.therapistProfile.update({
      where: { userId: therapistProfiles[i].userId },
      data: { title },
    });

    const user = await prisma.user.findUnique({
      where: { id: therapistProfiles[i].userId },
    });

    console.log(`✓ Therapist ${user?.firstName} ${user?.lastName} - title: ${title}`);
  }

  console.log(`✅ Title seeding completed for ${therapistProfiles.length} therapists\n`);
}

async function main() {
  try {
    console.log("\n=== Seeding Therapist Titles ===\n");

    await seedTherapistTitles();

    console.log("✅ All seeding completed successfully!");
  } catch (error) {
    console.error("Error seeding database:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
