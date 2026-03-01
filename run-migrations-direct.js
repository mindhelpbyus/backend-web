#!/usr/bin/env node

/**
 * Direct database migration script
 * Reads migration SQL files and executes them via Lambda
 */

const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const DATABASE_URL = 'postgresql://postgres:NafpOzsyw6FekBDaBJqt9Rf9h8ptM6go@telehealth-rds-proxy.proxy-cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432/bedrockhealth';

async function runMigrations() {
  console.log('🔗 Connecting to RDS database via Proxy...\n');
  
  const client = new Client({
    connectionString: DATABASE_URL,
    ssl: {
      rejectUnauthorized: false
    }
  });

  try {
    await client.connect();
    console.log('✅ Connected to database\n');

    // Create migrations table if it doesn't exist
    await client.query(`
      CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
        id VARCHAR(36) PRIMARY KEY,
        checksum VARCHAR(64) NOT NULL,
        finished_at TIMESTAMPTZ,
        migration_name VARCHAR(255) NOT NULL,
        logs TEXT,
        rolled_back_at TIMESTAMPTZ,
        started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        applied_steps_count INTEGER NOT NULL DEFAULT 0
      );
    `);

    // Read migrations directory
    const migrationsDir = path.join(__dirname, 'prisma', 'migrations');
    const migrations = fs.readdirSync(migrationsDir)
      .filter(f => f.match(/^\d{14}_/))
      .sort();

    console.log(`Found ${migrations.length} migrations:\n`);

    for (const migration of migrations) {
      // Check if migration already applied
      const result = await client.query(
        'SELECT * FROM "_prisma_migrations" WHERE migration_name = $1',
        [migration]
      );

      if (result.rows.length > 0) {
        console.log(`  ⏭️  ${migration} (already applied)`);
        continue;
      }

      console.log(`  🔄 ${migration}`);

      // Read migration SQL
      const sqlFile = path.join(migrationsDir, migration, 'migration.sql');
      if (!fs.existsSync(sqlFile)) {
        console.log(`     ⚠️  No migration.sql found, skipping`);
        continue;
      }

      const sql = fs.readFileSync(sqlFile, 'utf8');

      // Execute migration
      try {
        await client.query('BEGIN');
        await client.query(sql);
        
        // Record migration
        await client.query(
          `INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
           VALUES ($1, $2, $3, now(), 1)`,
          [
            require('crypto').randomUUID(),
            require('crypto').createHash('sha256').update(sql).digest('hex'),
            migration
          ]
        );
        
        await client.query('COMMIT');
        console.log(`     ✅ Applied successfully`);
      } catch (error) {
        await client.query('ROLLBACK');
        console.error(`     ❌ Failed:`, error.message);
        throw error;
      }
    }

    console.log('\n✅ All migrations completed!\n');

  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    throw error;
  } finally {
    await client.end();
  }
}

// Run if called directly
if (require.main === module) {
  runMigrations()
    .then(() => {
      console.log('🎉 Database setup complete!');
      process.exit(0);
    })
    .catch(error => {
      console.error('💥 Error:', error);
      process.exit(1);
    });
}

module.exports = { runMigrations };
