const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

exports.handler = async (event) => {
  console.log('Starting database initialization...');
  
  const connectionString = process.env.DATABASE_URL || 
    'postgresql://postgres:NafpOzsyw6FekBDaBJqt9Rf9h8ptM6go@telehealth-rds-proxy.proxy-cyl2i04gkykn.us-east-1.rds.amazonaws.com:5432/bedrockhealth';
  
  const client = new Client({ 
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    console.log('Connected to database');
    
    // If test mode, just query therapists
    if (event.test) {
      const result = await client.query(`
        SELECT u.id, u.email, u."firstName", u."lastName", u.role,
               tp.title, tp."licenseNumber", tp.bio, tp.rating
        FROM "User" u
        LEFT JOIN "TherapistProfile" tp ON u.id = tp."userId"
        WHERE u.role = 'therapist'
      `);
      
      return {
        statusCode: 200,
        body: JSON.stringify({ 
          message: 'Database query successful',
          therapists: result.rows
        })
      };
    }
    
    // Create Prisma migrations table first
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
    console.log('Prisma migrations table created');
    
    // Read and execute init SQL
    const sql = fs.readFileSync(path.join(__dirname, 'init-database.sql'), 'utf8');
    await client.query(sql);
    console.log('Schema created successfully');
    
    // Record migrations in Prisma table
    const migrations = [
      '20260210072218_init',
      '20260224072505_add_reviews_table',
      '20260226034733_add_cognito_id'
    ];
    
    for (const migration of migrations) {
      await client.query(`
        INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
        VALUES ($1, $2, $3, CURRENT_TIMESTAMP, 1)
        ON CONFLICT (id) DO NOTHING
      `, [
        require('crypto').randomUUID(),
        require('crypto').createHash('sha256').update(migration).digest('hex'),
        migration
      ]);
    }
    console.log('Migrations recorded');
    
    // Seed data if requested
    if (event.seed) {
      console.log('Seeding database...');
      
      // Create organization
      const orgResult = await client.query(`
        INSERT INTO "Organization" (name, slug, description, timezone, "updatedAt")
        VALUES ('Mental Health Clinic', 'mental-health-clinic', 'A comprehensive mental health clinic', 'UTC', CURRENT_TIMESTAMP)
        ON CONFLICT (slug) DO NOTHING
        RETURNING id
      `);
      const orgId = orgResult.rows[0]?.id || 1;
      
      // Create therapist users
      await client.query(`
        INSERT INTO "User" (email, "firstName", "lastName", role, gender, "dateOfBirth", "organizationId", "updatedAt")
        VALUES 
          ('dr.smith@clinic.com', 'John', 'Smith', 'therapist', 'male', '1980-05-15', $1, CURRENT_TIMESTAMP),
          ('dr.johnson@clinic.com', 'Sarah', 'Johnson', 'therapist', 'female', '1985-08-22', $1, CURRENT_TIMESTAMP)
        ON CONFLICT (email) DO NOTHING
      `, [orgId]);
      
      // Get therapist IDs
      const therapists = await client.query(`SELECT id, email FROM "User" WHERE role = 'therapist'`);
      
      // Create therapist profiles
      for (const therapist of therapists.rows) {
        await client.query(`
          INSERT INTO "TherapistProfile" (
            "userId", title, "licenseNumber", "licenseState", npi,
            "clinicalSpecialties", "therapeuticModalities", "languagesSpoken",
            "sessionLengthsOffered", "acceptedInsurances", "sessionFees",
            bio, "yearsOfExperience", location, rating, "acceptingNewClients", "updatedAt"
          ) VALUES (
            $1, 'Clinical Psychologist', 'PSY-12345', 'CA', '1234567890',
            ARRAY['Depression', 'Anxiety', 'PTSD'], ARRAY['CBT', 'DBT'], ARRAY['English', 'Spanish'],
            ARRAY[30, 45, 60], ARRAY['Blue Cross', 'Aetna'], 150.00,
            'Experienced clinical psychologist', 15, 'San Francisco, CA', 4.8, true, CURRENT_TIMESTAMP
          )
          ON CONFLICT ("userId") DO NOTHING
        `, [therapist.id]);
      }
      
      console.log('Database seeded successfully');
    }
    
    return {
      statusCode: 200,
      body: JSON.stringify({ message: 'Database initialized successfully' })
    };
    
  } catch (error) {
    console.error('Error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message })
    };
  } finally {
    await client.end();
  }
};
