const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { 
  CreateTableCommand, 
  DescribeTableCommand,
  ListTablesCommand,
  DeleteTableCommand 
} = require("@aws-sdk/client-dynamodb");

const client = new DynamoDBClient({
  region: "us-east-1",
  endpoint: "http://localhost:8000",
  credentials: {
    accessKeyId: "dummy",
    secretAccessKey: "dummy"
  }
});

// Helper function to wait for table to be active
async function waitForTableActive(tableName) {
  let tableStatus = "CREATING";
  while (tableStatus !== "ACTIVE") {
    await new Promise(resolve => setTimeout(resolve, 1000));
    const describeResult = await client.send(new DescribeTableCommand({ TableName: tableName }));
    tableStatus = describeResult.Table.TableStatus;
    console.log(`${tableName} status: ${tableStatus}`);
  }
  console.log(`${tableName} is now active and ready to use!`);
}

// Helper function to check if table exists
async function tableExists(tableName) {
  try {
    await client.send(new DescribeTableCommand({ TableName: tableName }));
    return true;
  } catch (error) {
    return false;
  }
}

async function createDoctorBasicInfoTable() {
  try {
    if (await tableExists("DoctorBasicInfoTable")) {
      console.log("DoctorBasicInfoTable already exists");
      return;
    }

    const createTableParams = {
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
          AttributeName: "rating",
          AttributeType: "N"
        },
        {
          AttributeName: "yearsExperience",
          AttributeType: "N"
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
              AttributeName: "rating",
              KeyType: "RANGE"
            }
          ],
          Projection: {
            ProjectionType: "ALL"
          },
          BillingMode: "PAY_PER_REQUEST"
        },
        {
          IndexName: "rating-index",
          KeySchema: [
            {
              AttributeName: "rating",
              KeyType: "HASH"
            },
            {
              AttributeName: "yearsExperience",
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

    const result = await client.send(new CreateTableCommand(createTableParams));
    console.log("DoctorBasicInfoTable created successfully:", result.TableDescription.TableName);
    
    await waitForTableActive("DoctorBasicInfoTable");
    
  } catch (error) {
    console.error("Error creating DoctorBasicInfoTable:", error);
    process.exit(1);
  }
}

async function createDoctorProfileTable() {
  try {
    if (await tableExists("DoctorProfileTable")) {
      console.log("DoctorProfileTable already exists");
      return;
    }

    const createTableParams = {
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
        },
        {
          AttributeName: "specialty",
          AttributeType: "S"
        },
        {
          AttributeName: "createdAt",
          AttributeType: "S"
        }
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: "specialty-index",
          KeySchema: [
            {
              AttributeName: "specialty",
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

    const result = await client.send(new CreateTableCommand(createTableParams));
    console.log("DoctorProfileTable created successfully:", result.TableDescription.TableName);
    
    await waitForTableActive("DoctorProfileTable");
    
  } catch (error) {
    console.error("Error creating DoctorProfileTable:", error);
    process.exit(1);
  }
}

async function createConsultationServicesTable() {
  try {
    if (await tableExists("ConsultationServicesTable")) {
      console.log("ConsultationServicesTable already exists");
      return;
    }

    const createTableParams = {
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
          AttributeName: "isEnabled",
          AttributeType: "S"
        },
        {
          AttributeName: "type",
          AttributeType: "S"
        },
        {
          AttributeName: "pricePerHour",
          AttributeType: "N"
        }
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: "doctor-services-index",
          KeySchema: [
            {
              AttributeName: "doctorId",
              KeyType: "HASH"
            },
            {
              AttributeName: "isEnabled",
              KeyType: "RANGE"
            }
          ],
          Projection: {
            ProjectionType: "ALL"
          },
          BillingMode: "PAY_PER_REQUEST"
        },
        {
          IndexName: "service-type-index",
          KeySchema: [
            {
              AttributeName: "type",
              KeyType: "HASH"
            },
            {
              AttributeName: "pricePerHour",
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

    const result = await client.send(new CreateTableCommand(createTableParams));
    console.log("ConsultationServicesTable created successfully:", result.TableDescription.TableName);
    
    await waitForTableActive("ConsultationServicesTable");
    
  } catch (error) {
    console.error("Error creating ConsultationServicesTable:", error);
    process.exit(1);
  }
}

async function createDoctorAvailabilityTable() {
  try {
    if (await tableExists("DoctorAvailabilityTable")) {
      console.log("DoctorAvailabilityTable already exists");
      return;
    }

    const createTableParams = {
      TableName: "DoctorAvailabilityTable",
      KeySchema: [
        {
          AttributeName: "availabilityId",
          KeyType: "HASH"
        }
      ],
      AttributeDefinitions: [
        {
          AttributeName: "availabilityId",
          AttributeType: "S"
        },
        {
          AttributeName: "doctorId",
          AttributeType: "S"
        },
        {
          AttributeName: "specificDate",
          AttributeType: "S"
        },
        {
          AttributeName: "isRecurring",
          AttributeType: "S"
        }
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: "doctor-availability-index",
          KeySchema: [
            {
              AttributeName: "doctorId",
              KeyType: "HASH"
            },
            {
              AttributeName: "specificDate",
              KeyType: "RANGE"
            }
          ],
          Projection: {
            ProjectionType: "ALL"
          },
          BillingMode: "PAY_PER_REQUEST"
        },
        {
          IndexName: "available-slots-index",
          KeySchema: [
            {
              AttributeName: "doctorId",
              KeyType: "HASH"
            },
            {
              AttributeName: "isRecurring",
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

    const result = await client.send(new CreateTableCommand(createTableParams));
    console.log("DoctorAvailabilityTable created successfully:", result.TableDescription.TableName);
    
    await waitForTableActive("DoctorAvailabilityTable");
    
  } catch (error) {
    console.error("Error creating DoctorAvailabilityTable:", error);
    process.exit(1);
  }
}

async function listTables() {
  try {
    const result = await client.send(new ListTablesCommand({}));
    console.log("Available tables:", result.TableNames);
    return result.TableNames;
  } catch (error) {
    console.error("Error listing tables:", error);
    return [];
  }
}

async function main() {
  console.log("Setting up normalized doctor tables for local development...");
  
  // Create normalized doctor tables
  console.log("\n=== Creating Normalized Doctor Tables ===");
  await createDoctorBasicInfoTable();
  await createDoctorProfileTable();
  await createConsultationServicesTable();
  await createDoctorAvailabilityTable();
  
  console.log("\n=== Final Table List ===");
  await listTables();
  console.log("\nNormalized doctor tables setup complete! Ready for local development.");
}

main().catch(console.error);