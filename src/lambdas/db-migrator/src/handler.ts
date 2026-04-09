import { APIGatewayProxyResultV2 } from 'aws-lambda';
import { Client } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

export const handler = async (event: any): Promise<APIGatewayProxyResultV2 | any> => {
  console.log('Starting DB migration run...');

  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is missing');
  }

  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('Connected to the database.');

    // 1. Create Prisma migrations tracking table if not exists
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

    // 2. Fetch applied migrations
    const { rows } = await client.query(`SELECT migration_name FROM "_prisma_migrations" ORDER BY started_at ASC`);
    const applied = new Set(rows.map((r: any) => r.migration_name));

    // 3. Read migrations from disk (which we copied into dist/migrations)
    const migrationsDir = path.join(__dirname, 'migrations');
    
    if (!fs.existsSync(migrationsDir)) {
      console.log('No migrations directory found. Skipping.');
      return { statusCode: 200, body: 'No migrations to run.' };
    }

    const allMigrationFolders = fs.readdirSync(migrationsDir)
      .filter(f => fs.statSync(path.join(migrationsDir, f)).isDirectory())
      .sort();

    console.log(`Found ${allMigrationFolders.length} migration folders in ${migrationsDir}:`, allMigrationFolders);
    
    let appliedCount = 0;

    for (const folder of allMigrationFolders) {
      if (applied.has(folder)) {
        console.log(`Migration ${folder} already applied. Skipping.`);
        continue;
      }

      const sqlPath = path.join(migrationsDir, folder, 'migration.sql');
      if (!fs.existsSync(sqlPath)) {
        continue;
      }

      console.log(`Applying migration: ${folder}`);
      const sql = fs.readFileSync(sqlPath, 'utf8');

      // Calculate SHA256 sum of the SQL to mimic Prisma checksum
      const checksum = crypto.createHash('sha256').update(sql).digest('hex');

      await client.query('BEGIN');
      try {
        await client.query(sql);

        await client.query(`
          INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
          VALUES ($1, $2, NOW(), $3, NULL, NULL, NOW(), 1)
        `, [
          crypto.randomUUID(),
          checksum,
          folder,
        ]);

        await client.query('COMMIT');
        console.log(`Migration ${folder} applied successfully.`);
        appliedCount++;
      } catch (err: any) {
        await client.query('ROLLBACK');
        // If the error is "already exists" (42P07 = duplicate_table, 42P16 = invalid_table_definition,
        // 42710 = duplicate_object), mark the migration as applied and continue.
        const alreadyExistsCodes = ['42P07', '42710', '23505', '42701'];
        if (alreadyExistsCodes.includes(err.code)) {
          console.warn(`Migration ${folder} skipped (objects already exist). Marking as applied.`);
          await client.query(`
            INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
            VALUES ($1, $2, NOW(), $3, NULL, NULL, NOW(), 1)
            ON CONFLICT DO NOTHING
          `, [crypto.randomUUID(), checksum, folder]);
          appliedCount++;
        } else {
          console.error(`Error applying migration ${folder}:`, err);
          throw err;
        }
      }
    }

    return { 
      statusCode: 200, 
      body: JSON.stringify({ message: `Successfully applied ${appliedCount} migrations.` }) 
    };

  } catch (error) {
    console.error('Migration failed:', error);
    throw error;
  } finally {
    await client.end();
  }
};
