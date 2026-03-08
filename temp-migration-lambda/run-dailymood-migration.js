const { Client } = require('pg');

exports.handler = async (event) => {
  console.log('Starting DailyMood migration...');
  
  // Get database connection details from environment or event
  const dbHost = process.env.DB_HOST || 'telehealth-db-dev.cyl2i04gkykn.us-east-1.rds.amazonaws.com';
  const dbPassword = process.env.DB_PASSWORD || 'n5psGEO9eqU9Ac3xGz9X5LVVP4LcGYca';
  
  const connectionString = `postgresql://postgres:${dbPassword}@${dbHost}:5432/telehealth_db?sslmode=require`;
  
  const client = new Client({ 
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    console.log('Connected to database');
    
    // Create _prisma_migrations table if it doesn't exist
    console.log('Creating _prisma_migrations table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
        "id" VARCHAR(36) NOT NULL,
        "checksum" VARCHAR(64) NOT NULL,
        "finished_at" TIMESTAMP(3),
        "migration_name" VARCHAR(255) NOT NULL,
        "logs" TEXT,
        "rolled_back_at" TIMESTAMP(3),
        "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "applied_steps_count" INTEGER NOT NULL DEFAULT 0,
        CONSTRAINT "_prisma_migrations_pkey" PRIMARY KEY ("id")
      );
    `);
    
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
    console.log('Creating indexes...');
    await client.query('CREATE INDEX IF NOT EXISTS "DailyMood_userId_idx" ON "DailyMood"("userId");');
    await client.query('CREATE INDEX IF NOT EXISTS "DailyMood_createdAt_idx" ON "DailyMood"("createdAt");');
    await client.query('CREATE INDEX IF NOT EXISTS "DailyMood_mood_idx" ON "DailyMood"("mood");');
    
    // Add foreign key
    console.log('Adding foreign key...');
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
    console.log('Recording migration...');
    await client.query(`
      INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
      VALUES ('dailymood-migration', 'dailymood', NOW(), '20260307223818_add_daily_mood', NULL, NULL, NOW(), 1)
      ON CONFLICT (id) DO NOTHING;
    `);
    
    console.log('Migration completed successfully');
    
    return {
      statusCode: 200,
      body: JSON.stringify({ 
        success: true,
        message: 'DailyMood migration completed successfully' 
      })
    };
    
  } catch (error) {
    console.error('Migration error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ 
        success: false,
        error: error.message 
      })
    };
  } finally {
    await client.end();
  }
};
