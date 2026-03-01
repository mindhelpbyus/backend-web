const { Client } = require('pg');

exports.handler = async (event) => {
  console.log('Verifying RDS schema...');
  
  const connectionString = process.env.DATABASE_URL || 
    'postgresql://postgres:NafpOzsyw6FekBDaBJqt9Rf9h8ptM6go@telehealth-rds-proxy.proxy-cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432/bedrockhealth';
  
  const client = new Client({ 
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    console.log('Connected to database');
    
    const tables = ['Organization', 'User', 'TherapistProfile', 'ClientProfile', 'Appointment', 'ClinicalNote', 'Review'];
    const schema = {};
    
    for (const table of tables) {
      const result = await client.query(`
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns 
        WHERE table_name = $1
        ORDER BY ordinal_position
      `, [table]);
      
      schema[table] = result.rows;
      console.log(`${table}: ${result.rows.length} columns`);
    }
    
    // Check for missing columns based on Prisma schema
    const expectedColumns = {
      'User': ['id', 'cognitoId', 'email', 'firstName', 'lastName', 'role', 'gender', 'dateOfBirth', 'profilePhoto', 'isActive', 'organizationId', 'createdAt', 'updatedAt'],
      'Appointment': ['id', 'organizationId', 'therapistId', 'clientId', 'startTime', 'endTime', 'type', 'status', 'consultingReason', 'sessionFees', 'gst', 'serviceCharge', 'totalFees', 'paymentTransactionId', 'refundTransactionId', 'notes', 'videoRoomUrl', 'videoRoomId', 'cancelledAt', 'cancelledBy', 'cancellationReason', 'createdAt', 'updatedAt'],
      'Review': ['id', 'therapistId', 'clientId', 'appointmentId', 'reviewerName', 'rating', 'comment', 'isAnonymous', 'createdAt', 'updatedAt']
    };
    
    const missing = {};
    for (const [table, columns] of Object.entries(expectedColumns)) {
      const actualColumns = schema[table].map(c => c.column_name);
      const missingCols = columns.filter(c => !actualColumns.includes(c));
      if (missingCols.length > 0) {
        missing[table] = missingCols;
      }
    }
    
    return {
      statusCode: 200,
      body: JSON.stringify({ 
        message: 'Schema verification complete',
        schema,
        missing: Object.keys(missing).length > 0 ? missing : 'All columns present'
      }, null, 2)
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
