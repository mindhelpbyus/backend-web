const { Client } = require('pg');

async function runMigration() {
  const connectionString = 'postgresql://postgres:n5psGEO9eqU9Ac3xGz9X5LVVP4LcGYca@telehealth-db-dev.cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432/telehealth_db?sslmode=require';
  
  const client = new Client({ 
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    console.log('Connecting to database...');
    await client.connect();
    console.log('Connected successfully');
    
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
    console.log('DailyMood table created');
    
    // Create indexes
    console.log('Creating indexes...');
    await client.query('CREATE INDEX IF NOT EXISTS "DailyMood_userId_idx" ON "DailyMood"("userId");');
    await client.query('CREATE INDEX IF NOT EXISTS "DailyMood_createdAt_idx" ON "DailyMood"("createdAt");');
    await client.query('CREATE INDEX IF NOT EXISTS "DailyMood_mood_idx" ON "DailyMood"("mood");');
    console.log('Indexes created');
    
    // Add foreign key
    console.log('Adding foreign key constraint...');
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
    console.log('Foreign key constraint added');
    
    // Record migration in _prisma_migrations table
    console.log('Recording migration...');
    await client.query(`
      INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
      VALUES ('dailymood-migration', 'dailymood', NOW(), '20260307223818_add_daily_mood', NULL, NULL, NOW(), 1)
      ON CONFLICT (id) DO NOTHING;
    `);
    console.log('Migration recorded');
    
    console.log('Migration completed successfully!');
    
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

runMigration();
