const AWS = require('aws-sdk');
const dynamodb = new AWS.DynamoDB.DocumentClient({ region: 'us-east-1' });

async function createDoctorAndAvailability() {
  const doctorId = 'd3d88369-2e7f-4016-b761-03bb312f0c13';
  
  console.log('=== CREATING DOCTOR AND AVAILABILITY DATA ===');
  console.log('Doctor ID:', doctorId);
  console.log('');
  
  try {
    // 1. First create the doctor in DoctorBasicInfoTable
    console.log('1. Creating doctor in DoctorBasicInfoTable...');
    const doctorData = {
      doctorId: doctorId,
      firstName: 'Test',
      lastName: 'Doctor',
      email: 'test.doctor@example.com',
      specialization: 'Mental Health',
      phone: '+1234567890',
      rating: 4.5,
      yearsExperience: 10,
      location: 'New York',
      createdAt: new Date().toISOString()
    };
    
    await dynamodb.put({
      TableName: 'DoctorBasicInfoTable',
      Item: doctorData
    }).promise();
    
    console.log('✅ Doctor created successfully');
    
    // 2. Create availability data
    console.log('\n2. Creating availability data...');
    const availabilityData = {
      availabilityId: `${doctorId}#recurring`,
      doctorId: doctorId,
      availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      workStartTime: '09:00 AM',
      workEndTime: '05:00 PM',
      timezone: 'EST',
      isRecurring: 'true', // Store as string for DynamoDB compatibility
      timeSlots: [],
      createdAt: new Date().toISOString()
    };
    
    await dynamodb.put({
      TableName: 'DoctorAvailabilityTable',
      Item: availabilityData
    }).promise();
    
    console.log('✅ Availability data created successfully');
    
    // 3. Verify the data was created
    console.log('\n3. Verifying data creation...');
    
    const doctorCheck = await dynamodb.get({
      TableName: 'DoctorBasicInfoTable',
      Key: { doctorId: doctorId }
    }).promise();
    
    const availabilityCheck = await dynamodb.get({
      TableName: 'DoctorAvailabilityTable',
      Key: { availabilityId: `${doctorId}#recurring` }
    }).promise();
    
    console.log('Doctor check:', doctorCheck.Item ? '✅ Found' : '❌ Not found');
    console.log('Availability check:', availabilityCheck.Item ? '✅ Found' : '❌ Not found');
    
    if (availabilityCheck.Item) {
      console.log('Availability data:', JSON.stringify(availabilityCheck.Item, null, 2));
    }
    
    // 4. Test the GSI query that the API uses
    console.log('\n4. Testing GSI query...');
    const gsiQuery = await dynamodb.query({
      TableName: 'DoctorAvailabilityTable',
      IndexName: 'available-slots-index',
      KeyConditionExpression: 'doctorId = :doctorId',
      ExpressionAttributeValues: {
        ':doctorId': doctorId
      }
    }).promise();
    
    console.log('GSI Query results:', gsiQuery.Count);
    if (gsiQuery.Items && gsiQuery.Items.length > 0) {
      console.log('✅ GSI query successful:', JSON.stringify(gsiQuery.Items, null, 2));
    } else {
      console.log('❌ GSI query returned no results');
    }
    
  } catch (error) {
    console.error('Error:', error);
  }
}

createDoctorAndAvailability();
