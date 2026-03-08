const { Client } = require('pg');

exports.handler = async (event) => {
  console.log('Running JournalEntry table migration...');
  
  // Get database credentials from environment
  const dbHost = process.env.DB_HOST;
  const dbPassword = process.env.DB_PASSWORD;
  const dbName = process.env.DB_NAME || 'telehealth_db';
  
  const connectionString = `postgresql://postgres:${dbPassword}@${dbHost}:5432/${dbName}?sslmode=require`;
  
  const client = new Client({ 
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  const migrationSQL = `
-- Create JournalEntry table
CREATE TABLE IF NOT EXISTS "JournalEntry" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "mood" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);

-- Create indexes
CREATE INDEX IF NOT EXISTS "JournalEntry_userId_idx" ON "JournalEntry"("userId");
CREATE INDEX IF NOT EXISTS "JournalEntry_createdAt_idx" ON "JournalEntry"("createdAt");
CREATE INDEX IF NOT EXISTS "JournalEntry_mood_idx" ON "JournalEntry"("mood");

-- Add foreign key
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'JournalEntry_userId_fkey'
    ) THEN
        ALTER TABLE "JournalEntry" 
        ADD CONSTRAINT "JournalEntry_userId_fkey" 
        FOREIGN KEY ("userId") REFERENCES "User"("id") 
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
`;
  
  try {
    await client.connect();
    console.log('Connected to database');
    
    // Execute migration SQL
    await client.query(migrationSQL);
    console.log('JournalEntry table migration applied successfully');
    
    // Verify the table was created
    const result = await client.query(`
      SELECT column_name, data_type
      FROM information_schema.columns 
      WHERE table_name = 'JournalEntry'
      ORDER BY ordinal_position
    `);
    
    console.log('JournalEntry table columns:', result.rows);
    
    return {
      statusCode: 200,
      body: JSON.stringify({ 
        success: true,
        message: 'JournalEntry table migration applied successfully',
        columns: result.rows
      })
    };
    
  } catch (error) {
    console.error('Migration error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ 
        success: false,
        error: error.message, 
        stack: error.stack 
      })
    };
  } finally {
    await client.end();
  }
};
