// Lambda function to run Prisma migrations from within the VPC
// This script will be executed by invoking a Lambda function

const { execSync } = require('child_process');
const fs = require('fs');

exports.handler = async (event) => {
  console.log('Starting database migration...');
  
  const DATABASE_URL = process.env.DATABASE_URL || 
    'postgresql://postgres:NafpOzsyw6FekBDaBJqt9Rf9h8ptM6go@telehealth-rds-proxy.proxy-cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432/bedrockhealth';
  
  try {
    // Run Prisma migrate deploy
    console.log('Running Prisma migrations...');
    const migrateOutput = execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL },
      cwd: '/var/task/prisma',
      encoding: 'utf8'
    });
    console.log('Migration output:', migrateOutput);
    
    // Run seed if requested
    if (event.seed) {
      console.log('Seeding database...');
      const seedOutput = execSync('node seed.js', {
        env: { ...process.env, DATABASE_URL },
        cwd: '/var/task/prisma',
        encoding: 'utf8'
      });
      console.log('Seed output:', seedOutput);
    }
    
    return {
      statusCode: 200,
      body: JSON.stringify({
        message: 'Database setup completed successfully',
        migration: migrateOutput
      })
    };
  } catch (error) {
    console.error('Error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({
        message: 'Database setup failed',
        error: error.message,
        stderr: error.stderr?.toString()
      })
    };
  }
};
