#!/usr/bin/env node

/**
 * Test script for PUT /appointments/{id} endpoint
 * Validates the enriched snake_case response format
 * Task 6.6: Test PUT /appointments/{id} endpoint response
 */

const axios = require('axios');

const API_BASE_URL = 'http://localhost:3001';

// ANSI color codes for output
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

function logSuccess(message) {
  log(`✓ ${message}`, 'green');
}

function logError(message) {
  log(`✗ ${message}`, 'red');
}

function logInfo(message) {
  log(`ℹ ${message}`, 'cyan');
}

function logWarning(message) {
  log(`⚠ ${message}`, 'yellow');
}

/**
 * Validate that all required root-level fields are present
 */
function validateRootLevelFields(appointment) {
  const requiredFields = [
    'appointment_id',
    'therapist_id',
    'client_id',
    'session_time',
    'duration',
    'status',
    'session_topic',
    'notes',
    'video_session_name',
    'created_at',
    'client_name',
    'client_image_path',
    'client',
    'therapist',
    'type',
    'session_fees',
    'total_fees',
    'cancelled_at',
    'cancelled_by',
    'cancellation_reason'
  ];

  const missingFields = requiredFields.filter(field => !(field in appointment));
  
  if (missingFields.length > 0) {
    logError(`Missing required fields: ${missingFields.join(', ')}`);
    return false;
  }

  logSuccess('All required root-level fields are present');
  return true;
}

/**
 * Validate snake_case naming convention
 */
function validateSnakeCaseNaming(appointment) {
  const camelCaseFields = [
    'appointmentId',
    'therapistId',
    'clientId',
    'startTime',
    'endTime',
    'videoRoomId',
    'createdAt',
    'sessionFees',
    'totalFees',
    'cancelledAt',
    'cancelledBy',
    'cancellationReason'
  ];

  const foundCamelCase = camelCaseFields.filter(field => field in appointment);
  
  if (foundCamelCase.length > 0) {
    logError(`Found camelCase fields (should be snake_case): ${foundCamelCase.join(', ')}`);
    return false;
  }

  logSuccess('All fields use snake_case naming convention');
  return true;
}

/**
 * Validate client object structure
 */
function validateClientObject(client) {
  if (client === null) {
    logWarning('Client object is null (this is acceptable if no client is assigned)');
    return true;
  }

  const requiredFields = ['id', 'name', 'gender', 'dateOfBirth', 'profilePhoto'];
  const missingFields = requiredFields.filter(field => !(field in client));
  
  if (missingFields.length > 0) {
    logError(`Client object missing fields: ${missingFields.join(', ')}`);
    return false;
  }

  // Validate field types
  if (typeof client.id !== 'string') {
    logError('Client id should be a string');
    return false;
  }

  if (typeof client.name !== 'string') {
    logError('Client name should be a string');
    return false;
  }

  logSuccess('Client object structure is valid');
  return true;
}

/**
 * Validate therapist object structure
 */
function validateTherapistObject(therapist) {
  if (therapist === null) {
    logError('Therapist object should not be null');
    return false;
  }

  const requiredFields = ['id', 'name', 'title', 'location', 'profilePhoto'];
  const missingFields = requiredFields.filter(field => !(field in therapist));
  
  if (missingFields.length > 0) {
    logError(`Therapist object missing fields: ${missingFields.join(', ')}`);
    return false;
  }

  // Validate field types
  if (typeof therapist.id !== 'string') {
    logError('Therapist id should be a string');
    return false;
  }

  if (typeof therapist.name !== 'string') {
    logError('Therapist name should be a string');
    return false;
  }

  logSuccess('Therapist object structure is valid');
  return true;
}

/**
 * Validate computed fields
 */
function validateComputedFields(appointment) {
  // Validate duration is a number
  if (typeof appointment.duration !== 'number') {
    logError('Duration should be a number');
    return false;
  }

  if (appointment.duration < 0) {
    logError('Duration should not be negative');
    return false;
  }

  // Validate client_name is aggregated correctly
  if (appointment.client && appointment.client_name) {
    if (appointment.client_name !== appointment.client.name) {
      logError(`client_name (${appointment.client_name}) does not match client.name (${appointment.client.name})`);
      return false;
    }
  }

  // Validate client_image_path matches client.profilePhoto
  if (appointment.client) {
    if (appointment.client_image_path !== appointment.client.profilePhoto) {
      logError(`client_image_path does not match client.profilePhoto`);
      return false;
    }
  }

  logSuccess('Computed fields are valid');
  return true;
}

/**
 * Validate field value types
 */
function validateFieldTypes(appointment) {
  const typeChecks = [
    { field: 'appointment_id', type: 'string' },
    { field: 'therapist_id', type: 'string' },
    { field: 'session_time', type: 'string' },
    { field: 'duration', type: 'number' },
    { field: 'status', type: 'string' },
    { field: 'notes', type: 'string' },
    { field: 'video_session_name', type: 'string' },
    { field: 'created_at', type: 'string' },
    { field: 'type', type: 'string' },
    { field: 'cancellation_reason', type: 'string' }
  ];

  for (const check of typeChecks) {
    const value = appointment[check.field];
    if (value !== null && typeof value !== check.type) {
      logError(`${check.field} should be ${check.type}, got ${typeof value}`);
      return false;
    }
  }

  logSuccess('All field types are correct');
  return true;
}

/**
 * Main test function
 */
async function testPutAppointmentEndpoint() {
  log('\n' + '='.repeat(60), 'blue');
  log('Testing PUT /appointments/{id} endpoint', 'blue');
  log('Task 6.6: Verify enriched snake_case response format', 'blue');
  log('='.repeat(60) + '\n', 'blue');

  try {
    // Step 1: Get an existing appointment to update
    logInfo('Step 1: Fetching an existing appointment...');
    const getResponse = await axios.get(`${API_BASE_URL}/appointments`, {
      params: { limit: 1 }
    });

    if (!getResponse.data.data || getResponse.data.data.length === 0) {
      logError('No appointments found in database to test with');
      return false;
    }

    const existingAppointment = getResponse.data.data[0];
    const appointmentId = existingAppointment.appointment_id;
    logSuccess(`Found appointment ID: ${appointmentId}`);
    logInfo(`Current status: ${existingAppointment.status}`);
    logInfo(`Current notes: ${existingAppointment.notes || '(empty)'}`);

    // Step 2: Update the appointment
    log('\n' + '-'.repeat(60), 'cyan');
    logInfo('Step 2: Updating appointment...');
    
    const updateData = {
      status: 'confirmed',
      notes: 'Updated via test script - Task 6.6'
    };
    
    logInfo(`Sending PUT request with data: ${JSON.stringify(updateData)}`);
    
    const putResponse = await axios.put(
      `${API_BASE_URL}/appointments/${appointmentId}`,
      updateData
    );

    if (putResponse.status !== 200) {
      logError(`Expected status 200, got ${putResponse.status}`);
      return false;
    }
    logSuccess('Endpoint returned status 200');

    // Validate response structure
    if (!putResponse.data.success) {
      logError('Response success field is not true');
      return false;
    }
    logSuccess('Response has success: true');

    if (!putResponse.data.data) {
      logError('Response data is missing');
      return false;
    }
    logSuccess('Response contains appointment data');

    // Step 3: Validate the updated appointment structure
    log('\n' + '-'.repeat(60), 'cyan');
    logInfo('Step 3: Validating updated appointment structure...\n');

    const updatedAppointment = putResponse.data.data;

    const validations = [
      validateRootLevelFields(updatedAppointment),
      validateSnakeCaseNaming(updatedAppointment),
      validateClientObject(updatedAppointment.client),
      validateTherapistObject(updatedAppointment.therapist),
      validateComputedFields(updatedAppointment),
      validateFieldTypes(updatedAppointment)
    ];

    const allValid = validations.every(v => v);

    // Step 4: Verify the update was applied
    log('\n' + '-'.repeat(60), 'cyan');
    logInfo('Step 4: Verifying update was applied...\n');

    if (updatedAppointment.status !== updateData.status) {
      logError(`Status was not updated. Expected: ${updateData.status}, Got: ${updatedAppointment.status}`);
      return false;
    }
    logSuccess(`Status successfully updated to: ${updatedAppointment.status}`);

    if (updatedAppointment.notes !== updateData.notes) {
      logError(`Notes were not updated. Expected: ${updateData.notes}, Got: ${updatedAppointment.notes}`);
      return false;
    }
    logSuccess(`Notes successfully updated to: ${updatedAppointment.notes}`);

    // Print sample response
    log('\n' + '-'.repeat(60), 'cyan');
    logInfo('Sample PUT response:');
    console.log(JSON.stringify(putResponse.data.data, null, 2));

    // Final result
    log('\n' + '='.repeat(60), 'blue');
    if (allValid) {
      logSuccess('✓ All tests passed! PUT /appointments/{id} endpoint is working correctly.');
      log('✓ Response format matches enriched snake_case specification', 'green');
      log('✓ All required fields are present', 'green');
      log('✓ Nested client and therapist objects are properly structured', 'green');
      log('✓ Computed fields (duration, client_name, client_image_path) are correct', 'green');
      log('✓ Update was successfully applied', 'green');
    } else {
      logError('✗ Some tests failed. Please review the errors above.');
    }
    log('='.repeat(60) + '\n', 'blue');

    return allValid;

  } catch (error) {
    logError(`Error testing endpoint: ${error.message}`);
    if (error.response) {
      console.error('Response data:', error.response.data);
      console.error('Response status:', error.response.status);
    }
    return false;
  }
}

// Run the test
testPutAppointmentEndpoint()
  .then(success => {
    process.exit(success ? 0 : 1);
  })
  .catch(error => {
    logError(`Unhandled error: ${error.message}`);
    process.exit(1);
  });
