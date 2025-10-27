const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, ScanCommand } = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({
  region: "us-east-1",
  endpoint: "http://localhost:8000",
  credentials: {
    accessKeyId: "dummy",
    secretAccessKey: "dummy"
  }
});

const docClient = DynamoDBDocumentClient.from(client);

async function debugDoctorData() {
  try {
    const scanResult = await docClient.send(new ScanCommand({
      TableName: "DoctorsTable",
      Limit: 1
    }));
    
    const doctor = scanResult.Items?.[0];
    if (doctor) {
      console.log("Sample doctor object:");
      console.log(JSON.stringify(doctor, null, 2));
      
      console.log("\nField analysis:");
      console.log("doctor.name:", doctor.name);
      console.log("doctor.firstName:", doctor.firstName);
      console.log("doctor.lastName:", doctor.lastName);
      console.log("doctor.specialization:", doctor.specialization);
      console.log("doctor.location:", doctor.location);
      console.log("doctor.address:", doctor.address);
      console.log("doctor.rating:", doctor.rating, typeof doctor.rating);
      console.log("doctor.experience:", doctor.experience, typeof doctor.experience);
    }
  } catch (error) {
    console.error("Error:", error);
  }
}

debugDoctorData();