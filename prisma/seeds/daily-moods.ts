import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Mood options as specified in the design
const MOODS = ['Happy', 'Sad', 'Anxious', 'Calm', 'Angry', 'Excited', 'Tired', 'Grateful'];

// Helper to get random mood
const getRandomMood = () => MOODS[Math.floor(Math.random() * MOODS.length)];

// Helper to get random date within last 30 days
const getRandomDateInLast30Days = () => {
  const now = new Date();
  const daysAgo = Math.floor(Math.random() * 30);
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  // Randomize time of day
  date.setHours(Math.floor(Math.random() * 24));
  date.setMinutes(Math.floor(Math.random() * 60));
  return date;
};

async function main() {
  console.log('Starting daily mood seeding...');

  // Get all users with role 'client'
  const clients = await prisma.user.findMany({
    where: { role: 'client' },
    select: { id: true, firstName: true, lastName: true }
  });

  if (clients.length === 0) {
    console.log('No clients found. Please seed users first.');
    return;
  }

  console.log(`Found ${clients.length} clients.`);

  let totalMoodsCreated = 0;

  for (const client of clients) {
    // Generate 10-20 mood entries per client spread across last 30 days
    const numMoods = Math.floor(Math.random() * 11) + 10; // 10 to 20 moods
    
    console.log(`Generating ${numMoods} mood entries for ${client.firstName} ${client.lastName} (ID: ${client.id})...`);
    
    const moodEntries = [];
    
    for (let i = 0; i < numMoods; i++) {
      const mood = getRandomMood();
      const createdAt = getRandomDateInLast30Days();
      
      moodEntries.push({
        userId: client.id,
        mood: mood,
        createdAt: createdAt,
        updatedAt: createdAt
      });
    }
    
    // Sort by date to maintain chronological order
    moodEntries.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    
    // Use upsert for idempotent seeding
    // Since we don't have a unique constraint on userId+createdAt, we'll use createMany with skipDuplicates
    // For true idempotency, we'll first delete existing moods for this user and recreate
    await prisma.dailyMood.deleteMany({
      where: { userId: client.id }
    });
    
    await prisma.dailyMood.createMany({
      data: moodEntries,
      skipDuplicates: true
    });
    
    totalMoodsCreated += numMoods;
    console.log(`  -> Created ${numMoods} mood entries`);
  }
  
  console.log(`\n✓ Daily mood seeding completed successfully!`);
  console.log(`  Total moods created: ${totalMoodsCreated}`);
  console.log(`  Clients seeded: ${clients.length}`);
}

main()
  .catch((e) => {
    console.error('Daily mood seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
