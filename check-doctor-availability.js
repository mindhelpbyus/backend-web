const AWS = require('aws-sdk');
const dynamodb = new AWS.DynamoDB.DocumentClient({ region: 'us-east-1' });

async function checkDoctorAvailability() {
  const doctorId = 'd3d88369-2e7f-4016-b761-03bb312f0c13';
  
  console.log('Checking DoctorAvailabilityTable for doctorId:', doctorId);
  
  try {
    // First, let's scan the table to see what data exists
    const scanResult = await dynamodb.scan({
      TableName: 'DoctorAvailabilityTable',
      FilterExpression: 'doctorId = :doctorId',
      ExpressionAttributeValues: {
        ':doctorId': doctorId
      }
    }).promise();
    
    console.log('Scan results:', JSON.stringify(scanResult.Items, null, 2));
    console.log('Count:', scanResult.Count);
    
    // Now let's try the GSI query that the API uses
    const queryResult = await dynamodb.query({
      TableName: 'DoctorAvailabilityTable',
      IndexName: 'available-slots-index',
      KeyConditionExpression: 'doctorId = :doctorId',
      ExpressionAttributeValues: {
        ':doctorId': doctorId
      }
    }).promise();
    
    console.log('GSI Query results:', JSON.stringify(queryResult.Items, null, 2));
    console.log('GSI Query count:', queryResult.Count);
    
    // Let's also check if there are any items in the table at all
    const allItems = await dynamodb.scan({
      TableName: 'DoctorAvailabilityTable',
      Limit: 10
    }).promise();
    
    console.log('Sample items in table:');
    allItems.Items.forEach((item, index) => {
      console.log('Item ' + (index + 1) + ':', JSON.stringify(item, null, 2));
    });
    
  } catch (error) {
    console.error('Error:', error);
  }
}

checkDoctorAvailability();
