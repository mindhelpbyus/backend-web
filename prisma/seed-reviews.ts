import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const reviewTexts = [
  "Very helpful and understanding therapist. Highly recommended!",
  "Listens carefully and provides great insights.",
  "I've made a lot of progress since starting sessions here.",
  "Compassionate and professional. The sessions are always productive.",
  "Creates a very safe and welcoming environment.",
  "Has really helped me manage my anxiety.",
  "A wonderful experience. I feel heard and validated.",
  "Practical advice and great coping strategies.",
];

const reviewerNames = [
  "Alice Smith", "Michael B.", "Sarah J.", "David W.", 
  "Emma T.", "James L.", "Olivia R.", "Robert C.", "Anonymous"
];

// Helper to get random item
const getRandom = (arr: any[]) => arr[Math.floor(Math.random() * arr.length)];

// Helper to get random rating between 3.5 and 5.0
const getRandomRating = () => Math.round((3.5 + Math.random() * 1.5) * 10) / 10;

async function main() {
  console.log('Starting review seeding...');

  // Get all therapists
  const therapists = await prisma.therapistProfile.findMany({ select: { userId: true } });
  console.log(`Found ${therapists.length} therapists.`);

  for (const therapist of therapists) {
    // Generate 3 to 7 reviews for each therapist
    const numReviews = Math.floor(Math.random() * 5) + 3;
    
    console.log(`Generating ${numReviews} reviews for therapist ${therapist.userId}...`);
    
    let totalRating = 0;
    
    for (let i = 0; i < numReviews; i++) {
      const name = getRandom(reviewerNames);
      const rating = getRandomRating();
      totalRating += rating;
      
      const date = new Date();
      // Random date within the last 3 months
      date.setDate(date.getDate() - Math.floor(Math.random() * 90));
      
      await prisma.review.create({
        data: {
          therapistId: therapist.userId,
          reviewerName: name,
          rating: rating,
          comment: getRandom(reviewTexts),
          isAnonymous: name === "Anonymous",
          createdAt: date,
          updatedAt: date,
        }
      });
    }
    
    // Update therapist average rating
    const avgRating = Math.round((totalRating / numReviews) * 10) / 10;
    await prisma.therapistProfile.update({
      where: { userId: therapist.userId },
      data: { rating: avgRating }
    });
    
    console.log(`  -> Average rating: ${avgRating}`);
  }
  
  console.log('Seeding finished.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
