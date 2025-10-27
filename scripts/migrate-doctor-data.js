const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, ScanCommand, PutCommand } = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({
  region: "us-east-1",
  endpoint: "http://localhost:8000",
  credentials: {
    accessKeyId: "dummy",
    secretAccessKey: "dummy"
  }
});

const docClient = DynamoDBDocumentClient.from(client);

async function migrateDoctorData() {
  try {
    console.log("Starting doctor data migration from DoctorsTable to DoctorBasicInfoTable...");
    
    // Scan all doctors from the legacy table
    const scanResult = await docClient.send(new ScanCommand({
      TableName: "DoctorsTable"
    }));
    
    const doctors = scanResult.Items || [];
    console.log(`Found ${doctors.length} doctors to migrate`);
    
    for (const doctor of doctors) {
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
      
      // Check if doctor already exists in basic info table
      try {
        const existingResult = await docClient.send(new ScanCommand({
          TableName: "DoctorBasicInfoTable",
          FilterExpression: "doctorId = :doctorId",
          ExpressionAttributeValues: {
            ":doctorId": doctor.doctorId
          }
        }));
        
        if (existingResult.Items && existingResult.Items.length > 0) {
          console.log(`Doctor ${doctor.doctorId} (${doctor.name}) already exists in DoctorBasicInfoTable, skipping...`);
          continue;
        }
      } catch (error) {
        console.warn(`Error checking existing doctor ${doctor.doctorId}:`, error.message);
      }
      
      // Insert into DoctorBasicInfoTable
      await docClient.send(new PutCommand({
        TableName: "DoctorBasicInfoTable",
        Item: basicInfo
      }));
      
      console.log(`Migrated doctor: ${doctor.doctorId} (${doctor.name})`);
    }
    
    console.log("Migration completed successfully!");
    
    // Verify migration
    const verifyResult = await docClient.send(new ScanCommand({
      TableName: "DoctorBasicInfoTable"
    }));
    
    console.log(`DoctorBasicInfoTable now contains ${verifyResult.Items?.length || 0} doctors`);
    
  } catch (error) {
    console.error("Migration failed:", error);
    process.exit(1);
  }
}

migrateDoctorData().catch(console.error);