const AWS = require('aws-sdk');
const dynamodb = new AWS.DynamoDB.DocumentClient({ region: 'us-east-1' });

async function checkDoctorData() {
  const doctorId = 'd3d88369-2e7f-4016-b761-03bb312f0c13';
  
  console.log('=== COMPREHENSIVE DOCTOR DATA CHECK ===');
  console.log('Doctor ID:', doctorId);
  console.log('');
  
  try {
    // 1. Check if doctor exists in DoctorBasicInfoTable
    console.log('1. Checking DoctorBasicInfoTable...');
    try {
      const basicInfo = await dynamodb.get({
        TableName: 'DoctorBasicInfoTable',
        Key: { doctorId: doctorId }
      }).promise();
      
      if (basicInfo.Item) {
        console.log('✅ Doctor found in DoctorBasicInfoTable');
        console.log('Doctor Name:', basicInfo.Item.firstName, basicInfo.Item.lastName);
        console.log('Email:', basicInfo.Item.email);
        console.log('Specialization:', basicInfo.Item.specialization);
      } else {
        console.log('❌ Doctor NOT found in DoctorBasicInfoTable');
      }
    } catch (error) {
      console.log('❌ Error checking DoctorBasicInfoTable:', error.message);
    }
    
    // 2. Check if doctor exists in legacy DoctorsTable
    console.log('\n2. Checking legacy DoctorsTable...');
    try {
      const legacyDoctor = await dynamodb.get({
        TableName: 'DoctorsTable',
        Key: { doctorId: doctorId }
      }).promise();
      
      if (legacyDoctor.Item) {
        console.log('✅ Doctor found in legacy DoctorsTable');
        console.log('Doctor Name:', legacyDoctor.Item.firstName, legacyDoctor.Item.lastName);
      } else {
        console.log('❌ Doctor NOT found in legacy DoctorsTable');
      }
    } catch (error) {
      console.log('❌ Error checking DoctorsTable:', error.message);
    }
    
    // 3. Check for any availability data in DoctorAvailabilityTable
    console.log('\n3. Detailed check of DoctorAvailabilityTable...');
    try {
      // Check by availabilityId patterns
      const recurringId = `${doctorId}#recurring`;
      console.log('Checking for recurring availability with ID:', recurringId);
      
      const recurringCheck = await dynamodb.get({
        TableName: 'DoctorAvailabilityTable',
        Key: { availabilityId: recurringId }
      }).promise();
      
      if (recurringCheck.Item) {
        console.log('✅ Found recurring availability:', JSON.stringify(recurringCheck.Item, null, 2));
      } else {
        console.log('❌ No recurring availability found');
      }
      
      // Also scan entire table to see if there are ANY records
      const allAvailability = await dynamodb.scan({
        TableName: 'DoctorAvailabilityTable'
      }).promise();
      
      console.log('Total availability records in table:', allAvailability.Count);
      if (allAvailability.Count > 0) {
        console.log('Sample availability records:');
        allAvailability.Items.slice(0, 3).forEach((item, index) => {
          console.log(`Record ${index + 1}:`, JSON.stringify(item, null, 2));
        });
      }
      
    } catch (error) {
      console.log('❌ Error checking availability:', error.message);
    }
    
    // 4. Check if there are any doctors with similar IDs
    console.log('\n4. Checking for similar doctor IDs...');
    try {
      const allBasicInfo = await dynamodb.scan({
        TableName: 'DoctorBasicInfoTable',
        Limit: 20
      }).promise();
      
      console.log('All doctor IDs in DoctorBasicInfoTable:');
      allBasicInfo.Items.forEach((item, index) => {
        console.log(`${index + 1}. ${item.doctorId} - ${item.firstName} ${item.lastName}`);
      });
      
    } catch (error) {
      console.log('❌ Error listing all doctors:', error.message);
    }
    
  } catch (error) {
    console.error('Overall error:', error);
  }
}

checkDoctorData();
