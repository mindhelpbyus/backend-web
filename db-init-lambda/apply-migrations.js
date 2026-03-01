const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

exports.handler = async (event) => {
  console.log('Applying missing migrations...');
  
  const connectionString = process.env.DATABASE_URL || 
    'postgresql://postgres:NafpOzsyw6FekBDaBJqt9Rf9h8ptM6go@telehealth-rds-proxy.proxy-cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432/bedrockhealth';
  
  const client = new Client({ 
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    console.log('Connected to database');
    
    // Read and execute migration SQL
    const sql = fs.readFileSync(path.join(__dirname, 'apply-missing-migrations-simple.sql'), 'utf8');
    await client.query(sql);
    console.log('Migrations applied successfully');
    
    // Verify the columns were added
    const result = await client.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'Appointment' 
      AND column_name IN ('paymentTransactionId', 'refundTransactionId')
      ORDER BY column_name
    `);
    
    console.log('Verified columns:', result.rows);
    
    return {
      statusCode: 200,
      body: JSON.stringify({ 
        message: 'Migrations applied successfully',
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
