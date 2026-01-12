#!/usr/bin/env node

/**
 * Test Postgres-based Doctor API
 * This script tests the doctor basic API endpoints using Postgres integration
 */

const http = require('http');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const BASE_URL = process.env.API_URL || 'http://localhost:3001';

// Color codes for output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  log(`\n${'='.repeat(60)}`, 'cyan');
  log(`  ${title}`, 'cyan');
  log(`${'='.repeat(60)}\n`, 'cyan');
}

function logSuccess(message) {
  log(`✓ ${message}`, 'green');
}

function logError(message) {
  log(`✗ ${message}`, 'red');
}

function logInfo(message) {
  log(`ℹ ${message}`, 'blue');
}

function logWarning(message) {
  log(`⚠ ${message}`, 'yellow');
}

async function makeRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: parsed
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: data
          });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function testDoctorAPI() {
  logSection('Testing Doctor Basic API with Postgres Integration');

  try {
    // Test 1: Check database connection
    logInfo('Testing database connection...');
    try {
      await prisma.$queryRaw`SELECT 1`;
      logSuccess('Database connection successful');
    } catch (error) {
      logError(`Database connection failed: ${error.message}`);
      return;
    }

    // Test 2: Check if doctors table exists and is empty
    logInfo('Checking doctors table...');
    const doctorCount = await prisma.user.count({
      where: { role: 'therapist' }
    });
    logSuccess(`Found ${doctorCount} therapists in database`);

    // Test 3: Create a test doctor via API
    logSection('Test 1: Create Doctor');
    const createDoctorPayload = {
      firstName: 'John',
      lastName: 'Smith',
      email: `doctor-${Date.now()}@example.com`,
      role: 'therapist'
    };

    logInfo(`Creating doctor: ${createDoctorPayload.firstName} ${createDoctorPayload.lastName}`);
    const createResponse = await makeRequest('POST', '/doctors/basic', createDoctorPayload);
    
    if (createResponse.status === 201 || createResponse.status === 200) {
      logSuccess(`Doctor created with status ${createResponse.status}`);
      console.log('Response:', JSON.stringify(createResponse.body, null, 2));
    } else {
      logWarning(`Unexpected status: ${createResponse.status}`);
      console.log('Response:', JSON.stringify(createResponse.body, null, 2));
    }

    // Test 4: Get all doctors
    logSection('Test 2: Get All Doctors');
    logInfo('Fetching all doctors...');
    const getAllResponse = await makeRequest('GET', '/doctors/basic');
    
    if (getAllResponse.status === 200) {
      logSuccess(`Retrieved doctors with status ${getAllResponse.status}`);
      const doctors = getAllResponse.body.data || getAllResponse.body;
      logInfo(`Total doctors: ${Array.isArray(doctors) ? doctors.length : 'unknown'}`);
      console.log('Response:', JSON.stringify(getAllResponse.body, null, 2).substring(0, 500));
    } else {
      logWarning(`Unexpected status: ${getAllResponse.status}`);
      console.log('Response:', JSON.stringify(getAllResponse.body, null, 2));
    }

    // Test 5: Query database directly
    logSection('Test 3: Direct Database Query');
    logInfo('Querying therapists from database...');
    const therapists = await prisma.user.findMany({
      where: { role: 'therapist' },
      take: 5
    });
    
    if (therapists.length > 0) {
      logSuccess(`Found ${therapists.length} therapists in database`);
      therapists.forEach((therapist, index) => {
        logInfo(`  ${index + 1}. ${therapist.firstName} ${therapist.lastName} (${therapist.email})`);
      });
    } else {
      logWarning('No therapists found in database');
    }

    // Test 6: Check API health
    logSection('Test 4: API Health Check');
    logInfo('Checking API health...');
    try {
      const healthResponse = await makeRequest('GET', '/health');
      if (healthResponse.status === 200) {
        logSuccess('API is healthy');
        console.log('Response:', JSON.stringify(healthResponse.body, null, 2));
      } else {
        logWarning(`Health check returned status ${healthResponse.status}`);
      }
    } catch (error) {
      logError(`Health check failed: ${error.message}`);
    }

    logSection('Test Summary');
    logSuccess('All tests completed');
    logInfo('Database: Postgres');
    logInfo('ORM: Prisma');
    logInfo('API: Express/SAM Local');

  } catch (error) {
    logError(`Test failed: ${error.message}`);
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

// Run tests
testDoctorAPI().catch(error => {
  logError(`Fatal error: ${error.message}`);
  process.exit(1);
});
