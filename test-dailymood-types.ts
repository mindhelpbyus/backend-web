import { PrismaClient, DailyMood } from '@prisma/client';

const prisma = new PrismaClient();

// Test that DailyMood type exists
const testMood: DailyMood = {
  id: 1,
  userId: 1,
  mood: 'Happy',
  createdAt: new Date(),
  updatedAt: new Date(),
};

// Test that dailyMood delegate exists
async function testDailyMoodOperations() {
  // This should compile if types are properly generated
  const moods = await prisma.dailyMood.findMany();
  const mood = await prisma.dailyMood.create({
    data: {
      userId: 1,
      mood: 'Happy',
    },
  });
  
  console.log('DailyMood types are properly generated!');
}

export { testMood, testDailyMoodOperations };
