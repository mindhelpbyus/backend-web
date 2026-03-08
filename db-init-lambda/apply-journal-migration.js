const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

exports.handler = async (event) => {
  console.log('Applying JournalEntry table migration...');
  
  const connectionString = process.env.DATABASE_URL || 
    'postgresql://postgres:n5psGEO9eqU9Ac3xGz9X5LVVP4LcGYca@telehealth-db-dev.cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432/telehealth_db';
  
  const client = new Client({ 
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    console.log('Connected to database');
    
    // Read and execute migration SQL
    const sql = fs.readFileSync(path.join(__dirname, 'add-journal-entry-table.sql'), 'utf8');
    await client.query(sql);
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
        message: 'JournalEntry table migration applied successfully',
        columns: result.rows
      })
    };
    
  } catch (error) {
    console.error('Error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message, stack: error.stack })
    };
  } finally {
    await client.end();
  }
};

// Allow running directly from command line
if (require.main === module) {
  exports.handler({}).then(result => {
    console.log('Result:', result);
    process.exit(result.statusCode === 200 ? 0 : 1);
  }).catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
  });
}
