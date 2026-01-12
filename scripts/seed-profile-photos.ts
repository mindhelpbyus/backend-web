import * as dotenv from "dotenv";
import * as path from "path";
import { PrismaClient } from "@prisma/client";

// Load environment variables from .env file
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const prisma = new PrismaClient();

// Sample profile photo URLs
const PROFILE_PHOTOS = [
  "https://api.example.com/photos/therapist-1.jpg",
  "https://api.example.com/photos/therapist-2.jpg",
  "https://api.example.com/photos/therapist-3.jpg",
  "https://api.example.com/photos/therapist-4.jpg",
  "https://api.example.com/photos/therapist-5.jpg",
  "https://api.example.com/photos/client-1.jpg",
  "https://api.example.com/photos/client-2.jpg",
  "https://api.example.com/photos/client-3.jpg",
];

async function seedProfilePhotos() {
  console.log("Seeding profile photos for existing users...");

  const users = await prisma.user.findMany();

  for (let i = 0; i < users.length; i++) {
    const profilePhoto = PROFILE_PHOTOS[i % PROFILE_PHOTOS.length];

    await prisma.user.update({
      where: { id: users[i].id },
      data: { profilePhoto },
    });

    console.log(`✓ User ${users[i].email} - profile photo set`);
  }

  console.log(`✅ Profile photo seeding completed for ${users.length} users\n`);
}

async function main() {
  try {
    console.log("\n=== Seeding Profile Photos ===\n");

    await seedProfilePhotos();

    console.log("✅ All seeding completed successfully!");
  } catch (error) {
    console.error("Error seeding database:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
