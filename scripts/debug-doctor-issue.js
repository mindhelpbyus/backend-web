const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, ScanCommand, GetCommand, PutCommand } = require("@aws-sdk/lib-dynamodb");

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

async function debugDoctorIssue() {
  try {
    console.log(`Debugging doctor issue for ID: ${DOCTOR_ID}`);
    console.log("=" * 60);
    
    // Check if doctor exists in legacy DoctorsTable
    console.log("\n1. Checking legacy DoctorsTable...");
    try {
      const legacyResult = await docClient.send(new GetCommand({
        TableName: "DoctorsTable",
        Key: { doctorId: DOCTOR_ID }
      }));
      
      if (legacyResult.Item) {
        console.log("✅ Doctor found in DoctorsTable:");
        console.log(JSON.stringify(legacyResult.Item, null, 2));
      } else {
        console.log("❌ Doctor NOT found in DoctorsTable");
      }
    } catch (error) {
      console.log("❌ Error checking DoctorsTable:", error.message);
    }
    
    // Check if doctor exists in new DoctorBasicInfoTable
    console.log("\n2. Checking new DoctorBasicInfoTable...");
    try {
      const basicInfoResult = await docClient.send(new GetCommand({
        TableName: "DoctorBasicInfoTable",
        Key: { doctorId: DOCTOR_ID }
      }));
      
      if (basicInfoResult.Item) {
        console.log("✅ Doctor found in DoctorBasicInfoTable:");
        console.log(JSON.stringify(basicInfoResult.Item, null, 2));
      } else {
        console.log("❌ Doctor NOT found in DoctorBasicInfoTable");
        
        // Try to migrate this specific doctor
        console.log("\n3. Attempting to migrate doctor from legacy table...");
        await migrateSingleDoctor(DOCTOR_ID);
      }
    } catch (error) {
      console.log("❌ Error checking DoctorBasicInfoTable:", error.message);
    }
    
    // Check if doctor profile exists
    console.log("\n4. Checking DoctorProfileTable...");
    try {
      const profileResult = await docClient.send(new GetCommand({
        TableName: "DoctorProfileTable",
        Key: { doctorId: DOCTOR_ID }
      }));
      
      if (profileResult.Item) {
        console.log("✅ Doctor profile found in DoctorProfileTable:");
        console.log(JSON.stringify(profileResult.Item, null, 2));
      } else {
        console.log("❌ Doctor profile NOT found in DoctorProfileTable");
      }
    } catch (error) {
      console.log("❌ Error checking DoctorProfileTable:", error.message);
    }
    
  } catch (error) {
    console.error("Debug failed:", error);
  }
}

async function migrateSingleDoctor(doctorId) {
  try {
    // Get doctor from legacy table
    const legacyResult = await docClient.send(new GetCommand({
      TableName: "DoctorsTable",
      Key: { doctorId }
    }));
    
    if (!legacyResult.Item) {
      console.log("❌ Doctor not found in legacy table, cannot migrate");
      return;
    }
    
    const doctor = legacyResult.Item;
    
    // Transform legacy doctor data to normalized basic info format
    const fullName = doctor.name || 
                    (doctor.firstName && doctor.lastName ? `${doctor.firstName} ${doctor.lastName}` : 
                     doctor.firstName || doctor.lastName || "Unknown Doctor");
    
    const basicInfo = {
      doctorId: doctor.doctorId,
      name: fullName,
      title: doctor.title || doctor.specialization || "Doctor",
      location: doctor.location || doctor.address || "Unknown",
      rating: parseFloat(doctor.rating) || 0,
      yearsExperience: parseInt(doctor.yearsExperience || doctor.experience) || 0,
      imagePath: doctor.imagePath || doctor.image || "/images/default-doctor.jpg",
      isActive: doctor.isActive !== false, // Default to true if not specified
      createdAt: doctor.createdAt || new Date().toISOString()
    };
    
    // Insert into DoctorBasicInfoTable
    await docClient.send(new PutCommand({
      TableName: "DoctorBasicInfoTable",
      Item: basicInfo
    }));
    
    console.log("✅ Doctor migrated successfully to DoctorBasicInfoTable:");
    console.log(JSON.stringify(basicInfo, null, 2));
    
  } catch (error) {
    console.error("❌ Migration failed:", error);
  }
}

debugDoctorIssue().catch(console.error);