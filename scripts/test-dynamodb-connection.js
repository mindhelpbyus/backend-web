const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, GetCommand } = require("@aws-sdk/lib-dynamodb");

// Test both configurations
async function testDynamoDBConnections() {
  console.log("Testing DynamoDB connection configurations...");
  console.log("=" * 60);
  
  // Configuration 1: Without credentials (should fail)
  console.log("\n1. Testing without explicit credentials (should fail)...");
  try {
    const client1 = new DynamoDBClient({
      region: "us-east-1",
      endpoint: "http://localhost:8000"
    });
    const docClient1 = DynamoDBDocumentClient.from(client1);
    
    await docClient1.send(new GetCommand({
      TableName: "DoctorBasicInfoTable",
      Key: { doctorId: "test" }
    }));
    
    console.log("✅ Connection without credentials succeeded (unexpected)");
  } catch (error) {
    console.log("❌ Connection without credentials failed (expected):", error.name);
  }
  
  // Configuration 2: With credentials (should work)
  console.log("\n2. Testing with explicit credentials (should work)...");
  try {
    const client2 = new DynamoDBClient({
      region: "us-east-1",
      endpoint: "http://localhost:8000",
      credentials: {
        accessKeyId: "dummy",
        secretAccessKey: "dummy"
      }
    });
    const docClient2 = DynamoDBDocumentClient.from(client2);
    
    const result = await docClient2.send(new GetCommand({
      TableName: "DoctorBasicInfoTable",
      Key: { doctorId: "f36ac1a3-6728-4d11-89a6-4e9bd2edb415" }
    }));
    
    console.log("✅ Connection with credentials succeeded");
    if (result.Item) {
      console.log("✅ Doctor found:", result.Item.name);
    } else {
      console.log("⚠️  Doctor not found (but connection worked)");
    }
  } catch (error) {
    console.log("❌ Connection with credentials failed:", error.name, error.message);
  }
  
  // Configuration 3: Conditional credentials (like our fixed config)
  console.log("\n3. Testing conditional credentials configuration...");
  try {
    const clientConfig = {
      region: "us-east-1"
    };

    // Only set endpoint for local development (when DYNAMODB_ENDPOINT is set)
    if (process.env.DYNAMODB_ENDPOINT) {
      clientConfig.endpoint = process.env.DYNAMODB_ENDPOINT;
      // Only set explicit credentials for local development
      clientConfig.credentials = {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'dummy',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'dummy'
      };
    }

    const client3 = new DynamoDBClient(clientConfig);
    const docClient3 = DynamoDBDocumentClient.from(client3);
    
    const result = await docClient3.send(new GetCommand({
      TableName: "DoctorBasicInfoTable",
      Key: { doctorId: "f36ac1a3-6728-4d11-89a6-4e9bd2edb415" }
    }));
    
    console.log("✅ Conditional credentials configuration succeeded");
    if (result.Item) {
      console.log("✅ Doctor found:", result.Item.name);
    } else {
      console.log("⚠️  Doctor not found (but connection worked)");
    }
  } catch (error) {
    console.log("❌ Conditional credentials configuration failed:", error.name, error.message);
  }
}

// Set up environment variables
process.env.DYNAMODB_ENDPOINT = 'http://localhost:8000';
process.env.AWS_REGION = 'us-east-1';
process.env.AWS_ACCESS_KEY_ID = 'dummy';
process.env.AWS_SECRET_ACCESS_KEY = 'dummy';

testDynamoDBConnections().catch(console.error);