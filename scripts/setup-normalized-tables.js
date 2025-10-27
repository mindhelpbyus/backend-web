const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { 
  CreateTableCommand, 
  DescribeTableCommand,
  ListTablesCommand 
} = require("@aws-sdk/client-dynamodb");

const client = new DynamoDBClient({
  region: "us-east-1",
  endpoint: "http://localhost:8000",
  credentials: {
    accessKeyId: "dummy",
    secretAccessKey: "dummy"
  }
});

async function createTableIfNotExists(tableName, tableParams) {
  try {
    // Check if table already exists
    try {
      await client.send(new DescribeTableCommand({ TableName: tableName }));
      console.log(`${tableName} already exists`);
      return;
    } catch (error) {
      // Table doesn't exist, create it
    }

    const result = await client.send(new CreateTableCommand(tableParams));
    console.log(`${tableName} created successfully:`, result.TableDescription.TableName);
    
    // Wait for table to be active
    let tableStatus = "CREATING";
    while (tableStatus !== "ACTIVE") {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const describeResult = await client.send(new DescribeTableCommand({ TableName: tableName }));
      tableStatus = describeResult.Table.TableStatus;
      console.log(`${tableName} status:`, tableStatus);
    }
    
    console.log(`${tableName} is now active and ready to use!`);
    
  } catch (error) {
    console.error(`Error creating ${tableName}:`, error);
    throw error;
  }
}

async function createDoctorBasicInfoTable() {
  const tableParams = {
    TableName: "DoctorBasicInfoTable",
    KeySchema: [
      {
        AttributeName: "doctorId",
        KeyType: "HASH"
      }
    ],
    AttributeDefinitions: [
      {
        AttributeName: "doctorId",
        AttributeType: "S"
      },
      {
        AttributeName: "location",
        AttributeType: "S"
      },
      {
        AttributeName: "createdAt",
        AttributeType: "S"
      }
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "location-index",
        KeySchema: [
          {
            AttributeName: "location",
            KeyType: "HASH"
          },
          {
            AttributeName: "createdAt",
            KeyType: "RANGE"
          }
        ],
        Projection: {
          ProjectionType: "ALL"
        },
        BillingMode: "PAY_PER_REQUEST"
      }
    ],
    BillingMode: "PAY_PER_REQUEST"
  };

  await createTableIfNotExists("DoctorBasicInfoTable", tableParams);
}

async function createDoctorProfileTable() {
  const tableParams = {
    TableName: "DoctorProfileTable",
    KeySchema: [
      {
        AttributeName: "doctorId",
        KeyType: "HASH"
      }
    ],
    AttributeDefinitions: [
      {
        AttributeName: "doctorId",
        AttributeType: "S"
      }
    ],
    BillingMode: "PAY_PER_REQUEST"
  };

  await createTableIfNotExists("DoctorProfileTable", tableParams);
}

async function createConsultationServicesTable() {
  const tableParams = {
    TableName: "ConsultationServicesTable",
    KeySchema: [
      {
        AttributeName: "serviceId",
        KeyType: "HASH"
      }
    ],
    AttributeDefinitions: [
      {
        AttributeName: "serviceId",
        AttributeType: "S"
      },
      {
        AttributeName: "doctorId",
        AttributeType: "S"
      },
      {
        AttributeName: "createdAt",
        AttributeType: "S"
      }
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "doctor-index",
        KeySchema: [
          {
            AttributeName: "doctorId",
            KeyType: "HASH"
          },
          {
            AttributeName: "createdAt",
            KeyType: "RANGE"
          }
        ],
        Projection: {
          ProjectionType: "ALL"
        },
        BillingMode: "PAY_PER_REQUEST"
      }
    ],
    BillingMode: "PAY_PER_REQUEST"
  };

  await createTableIfNotExists("ConsultationServicesTable", tableParams);
}

async function createDoctorAvailabilityTable() {
  const tableParams = {
    TableName: "DoctorAvailabilityTable",
    KeySchema: [
      {
        AttributeName: "doctorId",
        KeyType: "HASH"
      }
    ],
    AttributeDefinitions: [
      {
        AttributeName: "doctorId",
        AttributeType: "S"
      }
    ],
    BillingMode: "PAY_PER_REQUEST"
  };

  await createTableIfNotExists("DoctorAvailabilityTable", tableParams);
}

async function createAppointmentsTable() {
  const tableParams = {
    TableName: "AppointmentsTable",
    KeySchema: [
      {
        AttributeName: "appointmentId",
        KeyType: "HASH"
      }
    ],
    AttributeDefinitions: [
      {
        AttributeName: "appointmentId",
        AttributeType: "S"
      },
      {
        AttributeName: "patientId",
        AttributeType: "S"
      },
      {
        AttributeName: "doctorId",
        AttributeType: "S"
      },
      {
        AttributeName: "appointmentDate",
        AttributeType: "S"
      }
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "patient-index",
        KeySchema: [
          {
            AttributeName: "patientId",
            KeyType: "HASH"
          },
          {
            AttributeName: "appointmentDate",
            KeyType: "RANGE"
          }
        ],
        Projection: {
          ProjectionType: "ALL"
        },
        BillingMode: "PAY_PER_REQUEST"
      },
      {
        IndexName: "doctor-index",
        KeySchema: [
          {
            AttributeName: "doctorId",
            KeyType: "HASH"
          },
          {
            AttributeName: "appointmentDate",
            KeyType: "RANGE"
          }
        ],
        Projection: {
          ProjectionType: "ALL"
        },
        BillingMode: "PAY_PER_REQUEST"
      }
    ],
    BillingMode: "PAY_PER_REQUEST"
  };

  await createTableIfNotExists("AppointmentsTable", tableParams);
}

async function listTables() {
  try {
    const result = await client.send(new ListTablesCommand({}));
    console.log("Available tables:", result.TableNames);
  } catch (error) {
    console.error("Error listing tables:", error);
  }
}

async function main() {
  console.log("Setting up normalized schema DynamoDB tables...");
  
  try {
    await createDoctorBasicInfoTable();
    await createDoctorProfileTable();
    await createConsultationServicesTable();
    await createDoctorAvailabilityTable();
    await createAppointmentsTable();
    await listTables();
    console.log("Normalized schema setup complete!");
  } catch (error) {
    console.error("Setup failed:", error);
    process.exit(1);
  }
}

main().catch(console.error);