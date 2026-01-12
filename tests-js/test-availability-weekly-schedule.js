#!/usr/bin/env node

/**
 * Test script to verify therapist availability API with new workSchedule format
 * Tests both POST (create) and GET (retrieve) operations
 */

const http = require('http');

const BASE_URL = 'http://localhost:3000';
const THERAPIST_ID = 1; // Use an existing therapist ID

// Test data with new workSchedule format
const testAvailabilityData = {
  doctorId: THERAPIST_ID.toString(),
  workSchedule: {
    "Monday": { "start": "09:00", "end": "17:00" },
    "Tuesday": { "start": "09:00", "end": "17:00" },
    "Wednesday": { "start": "09:00", "end": "17:00" },
    "Thursday": { "start": "09:00", "end": "17:00" },
    "Friday": { "start": "09:00", "end": "17:00" },
    "Saturday": { "start": "10:00", "end": "14:00" }
  },
  timezone: "America/New_York",
  isRecurring: true
};

function makeRequest(method, path, data = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: parsed
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: body
          });
        }
      });
    });

    req.on('error', reject);

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Testing Therapist Availability API with New workSchedule Format\n');
  console.log(`Base URL: ${BASE_URL}`);
  console.log(`Therapist ID: ${THERAPIST_ID}\n`);

  try {
    // Test 1: Create availability
    console.log('📝 Test 1: Creating therapist availability...');
    const createResponse = await makeRequest(
      'POST',
      `/therapists/availability`,
      testAvailabilityData
    );
    
    console.log(`Status: ${createResponse.status}`);
    console.log(`Response:`, JSON.stringify(createResponse.body, null, 2));
    
    if (createResponse.status !== 201) {
      console.error('❌ Failed to create availability');
      return;
    }
    console.log('✅ Availability created successfully\n');

    // Test 2: Get availability
    console.log('📖 Test 2: Retrieving therapist availability...');
    const getResponse = await makeRequest(
      'GET',
      `/therapists/availability/${THERAPIST_ID}`
    );
    
    console.log(`Status: ${getResponse.status}`);
    console.log(`Response:`, JSON.stringify(getResponse.body, null, 2));
    
    if (getResponse.status !== 200) {
      console.error('❌ Failed to retrieve availability');
      return;
    }

    // Verify workSchedule is populated
    const availability = getResponse.body.data?.items?.[0] || getResponse.body.data?.[0];
    if (!availability) {
      console.error('❌ No availability data in response');
      return;
    }

    console.log('\n📊 Availability Details:');
    console.log(`  - Work Schedule Days: ${Object.keys(availability.workSchedule || {}).join(', ') || 'EMPTY'}`);
    console.log(`  - Timezone: ${availability.timezone}`);
    console.log(`  - Is Recurring: ${availability.isRecurring}`);
    console.log(`  - Full Schedule:`, JSON.stringify(availability.workSchedule, null, 2));

    if (!availability.workSchedule || Object.keys(availability.workSchedule).length === 0) {
      console.error('\n❌ ERROR: workSchedule is empty! Schedule not properly parsed.');
      return;
    }

    console.log('\n✅ All tests passed! New workSchedule format is working correctly.\n');

    // Test 3: Update availability
    console.log('✏️  Test 3: Updating therapist availability...');
    const updateData = {
      workSchedule: {
        "Monday": { "start": "10:00", "end": "18:00" },
        "Wednesday": { "start": "10:00", "end": "18:00" },
        "Friday": { "start": "10:00", "end": "18:00" }
      },
      timezone: "America/Los_Angeles"
    };

    const updateResponse = await makeRequest(
      'PUT',
      `/therapists/availability/${THERAPIST_ID}`,
      updateData
    );

    console.log(`Status: ${updateResponse.status}`);
    console.log(`Response:`, JSON.stringify(updateResponse.body, null, 2));

    if (updateResponse.status !== 200) {
      console.error('❌ Failed to update availability');
      return;
    }

    const updatedAvailability = updateResponse.body.data?.data || updateResponse.body.data;
    console.log('\n📊 Updated Availability Details:');
    console.log(`  - Work Schedule Days: ${Object.keys(updatedAvailability.workSchedule || {}).join(', ') || 'EMPTY'}`);
    console.log(`  - Timezone: ${updatedAvailability.timezone}`);
    console.log(`  - Full Schedule:`, JSON.stringify(updatedAvailability.workSchedule, null, 2));

    if (!updatedAvailability.workSchedule || Object.keys(updatedAvailability.workSchedule).length === 0) {
      console.error('\n❌ ERROR: workSchedule is empty after update!');
      return;
    }

    console.log('\n✅ Update test passed!\n');

  } catch (error) {
    console.error('❌ Test error:', error.message);
  }
}

runTests();
