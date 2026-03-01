#!/usr/bin/env node

/**
 * Run database migrations using an existing Lambda function
 * The Lambda already has VPC access and database connectivity
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 Running database migrations via Lambda...\n');

// Read the migration SQL files
const migrationsDir = path.join(__dirname, 'prisma', 'migrations');
const migrations = fs.readdirSync(migrationsDir)
  .filter(f => f.match(/^\d{14}_/))
  .sort();

console.log(`Found ${migrations.length} migrations:\n`);
migrations.forEach(m => console.log(`  - ${m}`));

// Create a payload with SQL commands to execute
const sqlCommands = [];

// Read each migration's SQL
migrations.forEach(migration => {
  const sqlFile = path.join(migrationsDir, migration, 'migration.sql');
  if (fs.existsSync(sqlFile)) {
    const sql = fs.readFileSync(sqlFile, 'utf8');
    sqlCommands.push({
      migration: migration,
      sql: sql
    });
  }
});

// Create the Lambda payload
const payload = {
  action: 'run-migrations',
  migrations: sqlCommands,
  databaseUrl: 'postgresql://postgres:NafpOzsyw6FekBDaBJqt9Rf9h8ptM6go@telehealth-rds-proxy.proxy-cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432/bedrockhealth'
};

// Save payload to file
fs.writeFileSync('/tmp/migration-payload.json', JSON.stringify(payload, null, 2));

console.log('\n📦 Invoking Lambda function to run migrations...\n');

try {
  // Invoke the therapists Lambda with the migration payload
  const result = execSync(
    `aws lambda invoke \
      --function-name TelehealthBackend-dev-TherapistsLambda11902105-T9xmF0sqKMaO \
      --payload file:///tmp/migration-payload.json \
      --cli-binary-format raw-in-base64-out \
      /tmp/migration-response.json`,
    { encoding: 'utf8', stdio: 'inherit' }
  );

  // Read the response
  const response = JSON.parse(fs.readFileSync('/tmp/migration-response.json', 'utf8'));
  
  console.log('\n✅ Migration completed!');
  console.log('\nResponse:', JSON.stringify(response, null, 2));
  
} catch (error) {
  console.error('\n❌ Migration failed:', error.message);
  process.exit(1);
}
