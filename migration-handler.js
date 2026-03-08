const { Client } = require('pg');

exports.handler = async (event) => {
  console.log('Starting DailyMood migration...');
  
  const connectionString = process.env.DATABASE_URL;
  
  const client = new Client({ 
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    console.log('Connected to database');
    
    // Create DailyMood table
    console.log('Creating DailyMood table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS "DailyMood" (
          "id" SERIAL NOT NULL,
          "userId" INTEGER NOT NULL,
          "mood" TEXT NOT NULL,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL,
          CONSTRAINT "DailyMood_pkey" PRIMARY KEY ("id")
      );
    `);
    
    // Create indexes
    await client.query('CREATE INDEX IF NOT EXISTS "DailyMood_userId_idx" ON "DailyMood"("userId");');
    await client.query('CREATE INDEX IF NOT EXISTS "DailyMood_createdAt_idx" ON "DailyMood"("createdAt");');
    await client.query('CREATE INDEX IF NOT EXISTS "DailyMood_mood_idx" ON "DailyMood"("mood");');
    
    // Add foreign key
    await client.query(`
      DO $$ 
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'DailyMood_userId_fkey'
        ) THEN
          ALTER TABLE "DailyMood" ADD CONSTRAINT "DailyMood_userId_fkey" 
          FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
        END IF;
      END $$;
    `);
    
    // Record migration
    await client.query(`
      INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
      VALUES ('dailymood-migration', 'dailymood', NOW(), '20260307223818_add_daily_mood', NULL, NULL, NOW(), 1)
      ON CONFLICT (id) DO NOTHING;
    `);
    
    console.log('Migration completed successfully');
    
    return {
      statusCode: 200,
      body: JSON.stringify({ message: 'DailyMood migration completed successfully' })
    };
    
  } catch (error) {
    console.error('Migration error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message })
    };
  } finally {
    await client.end();
  }
};
