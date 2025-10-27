const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand, GetCommand } = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({
  region: "us-east-1",
  endpoint: "http://localhost:8000",
  credentials: {
    accessKeyId: "dummy",
    secretAccessKey: "dummy"
  }
});

const docClient = DynamoDBDocumentClient.from(client);

const DOCTOR_ID = "f36ac1a3-6728-4d11-89a6-4e9bd2edb415";

async function testDirectProfileCreation() {
  try {
    console.log(`Testing direct profile creation for doctor ID: ${DOCTOR_ID}`);
    console.log("=" * 60);
    
    // First verify the doctor exists in basic info
    console.log("\n1. Verifying doctor exists in DoctorBasicInfoTable...");
    const basicInfoResult = await docClient.send(new GetCommand({
      TableName: "DoctorBasicInfoTable",
      Key: { doctorId: DOCTOR_ID }
    }));
    
    if (!basicInfoResult.Item) {
      console.log("❌ Doctor not found in DoctorBasicInfoTable");
      return;
    }
    
    console.log("✅ Doctor found in DoctorBasicInfoTable:");
    console.log(JSON.stringify(basicInfoResult.Item, null, 2));
    
    // Check if profile already exists
    console.log("\n2. Checking if profile already exists...");
    const existingProfileResult = await docClient.send(new GetCommand({
      TableName: "DoctorProfileTable",
      Key: { doctorId: DOCTOR_ID }
    }));
    
    if (existingProfileResult.Item) {
      console.log("⚠️  Profile already exists:");
      console.log(JSON.stringify(existingProfileResult.Item, null, 2));
      return;
    }
    
    console.log("✅ No existing profile found, proceeding with creation...");
    
    // Create the profile directly
    console.log("\n3. Creating doctor profile directly...");
    const now = new Date().toISOString();
    
    const doctorProfile = {
      doctorId: DOCTOR_ID,
      educationalQualification: "MD, Psychiatry from Harvard Medical School",
      specialties: ["anxiety", "depression", "cognitive therapy"],
      bio: "Dr. Vign is an experienced psychiatrist with 6 years of practice specializing in anxiety and depression treatment.",
      profileImagePath: "public/images/doctor1_profile.png",
      reviews: [], // Start with empty reviews array
      createdAt: now
    };
    
    await docClient.send(new PutCommand({
      TableName: "DoctorProfileTable",
      Item: doctorProfile
    }));
    
    console.log("✅ Profile created successfully!");
    console.log(JSON.stringify(doctorProfile, null, 2));
    
    // Verify the profile was created
    console.log("\n4. Verifying profile creation...");
    const verifyResult = await docClient.send(new GetCommand({
      TableName: "DoctorProfileTable",
      Key: { doctorId: DOCTOR_ID }
    }));
    
    if (verifyResult.Item) {
      console.log("✅ Profile verification successful:");
      console.log(JSON.stringify(verifyResult.Item, null, 2));
    } else {
      console.log("❌ Profile verification failed - profile not found after creation");
    }
    
  } catch (error) {
    console.error("❌ Direct profile creation failed:", error);
  }
}

testDirectProfileCreation().catch(console.error);