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

async function createPatientsTable() {
  try {
    if (await tableExists("PatientsTable")) {
      console.log("PatientsTable already exists");
      return;
    }

    const createTableParams = {
      TableName: "PatientsTable",
      KeySchema: [
        {
          AttributeName: "patientId",
          KeyType: "HASH"
        }
      ],
      AttributeDefinitions: [
        {
          AttributeName: "patientId",
          AttributeType: "S"
        },
        {
          AttributeName: "email",
          AttributeType: "S"
        },
        {
          AttributeName: "createdAt",
          AttributeType: "S"
        }
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: "email-index",
          KeySchema: [
            {
              AttributeName: "email",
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
    console.log("PatientsTable created successfully:", result.TableDescription.TableName);
    
    await waitForTableActive("PatientsTable");
    
  } catch (error) {
    console.error("Error creating PatientsTable:", error);
    process.exit(1);
  }
}

async function createDoctorsTable() {
  try {
    if (await tableExists("DoctorsTable")) {
      console.log("DoctorsTable already exists");
      return;
    }

    const createTableParams = {
      TableName: "DoctorsTable",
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
          AttributeName: "email",
          AttributeType: "S"
        },
        {
          AttributeName: "specialization",
          AttributeType: "S"
        },
        {
          AttributeName: "createdAt",
          AttributeType: "S"
        }
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: "email-index",
          KeySchema: [
            {
              AttributeName: "email",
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
        },
        {
          IndexName: "specialization-index",
          KeySchema: [
            {
              AttributeName: "specialization",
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
    console.log("DoctorsTable created successfully:", result.TableDescription.TableName);
    
    await waitForTableActive("DoctorsTable");
    
  } catch (error) {
    console.error("Error creating DoctorsTable:", error);
    process.exit(1);
  }
}

// ============================================================================
// NORMALIZED DOCTOR TABLES
// ============================================================================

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

// ============================================================================
// ADDITIONAL TABLES
// ============================================================================

async function createAppointmentsTable() {
  try {
    if (await tableExists("AppointmentsTable")) {
      console.log("AppointmentsTable already exists");
      return;
    }

    const createTableParams = {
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
          AttributeName: "scheduleDate",
          AttributeType: "S"
        },
        {
          AttributeName: "appointmentStatus",
          AttributeType: "S"
        },
        {
          AttributeName: "createdAt",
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
              AttributeName: "scheduleDate",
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
              AttributeName: "scheduleDate",
              KeyType: "RANGE"
            }
          ],
          Projection: {
            ProjectionType: "ALL"
          },
          BillingMode: "PAY_PER_REQUEST"
        },
        {
          IndexName: "status-index",
          KeySchema: [
            {
              AttributeName: "appointmentStatus",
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
    console.log("AppointmentsTable created successfully:", result.TableDescription.TableName);
    
    await waitForTableActive("AppointmentsTable");
    
  } catch (error) {
    console.error("Error creating AppointmentsTable:", error);
    process.exit(1);
  }
}

async function createChatSessionsTable() {
  try {
    if (await tableExists("ChatSessionsTable")) {
      console.log("ChatSessionsTable already exists");
      return;
    }

    const createTableParams = {
      TableName: "ChatSessionsTable",
      KeySchema: [
        {
          AttributeName: "sessionId",
          KeyType: "HASH"
        }
      ],
      AttributeDefinitions: [
        {
          AttributeName: "sessionId",
          AttributeType: "S"
        }
      ],
      BillingMode: "PAY_PER_REQUEST"
    };

    const result = await client.send(new CreateTableCommand(createTableParams));
    console.log("ChatSessionsTable created successfully:", result.TableDescription.TableName);
    
    await waitForTableActive("ChatSessionsTable");
    
  } catch (error) {
    console.error("Error creating ChatSessionsTable:", error);
    process.exit(1);
  }
}

async function createWebSocketConnectionsTable() {
  try {
    if (await tableExists("WebSocketConnectionsTable")) {
      console.log("WebSocketConnectionsTable already exists");
      return;
    }

    const createTableParams = {
      TableName: "WebSocketConnectionsTable",
      KeySchema: [
        {
          AttributeName: "connectionId",
          KeyType: "HASH"
        }
      ],
      AttributeDefinitions: [
        {
          AttributeName: "connectionId",
          AttributeType: "S"
        }
      ],
      BillingMode: "PAY_PER_REQUEST"
    };

    const result = await client.send(new CreateTableCommand(createTableParams));
    console.log("WebSocketConnectionsTable created successfully:", result.TableDescription.TableName);
    
    await waitForTableActive("WebSocketConnectionsTable");
    
  } catch (error) {
    console.error("Error creating WebSocketConnectionsTable:", error);
    process.exit(1);
  }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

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

async function deleteAllTables() {
  try {
    const tables = await listTables();
    console.log("Deleting all existing tables...");
    
    for (const tableName of tables) {
      try {
        await client.send(new DeleteTableCommand({ TableName: tableName }));
        console.log(`Deleted table: ${tableName}`);
      } catch (error) {
        console.error(`Error deleting table ${tableName}:`, error.message);
      }
    }
    
    // Wait a bit for deletions to complete
    await new Promise(resolve => setTimeout(resolve, 2000));
    console.log("All tables deleted successfully");
  } catch (error) {
    console.error("Error deleting tables:", error);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const shouldReset = args.includes('--reset') || args.includes('-r');
  
  console.log("Setting up local DynamoDB tables...");
  
  if (shouldReset) {
    console.log("Reset flag detected - deleting all existing tables first...");
    await deleteAllTables();
  }
  
  // Create legacy tables
  console.log("\n=== Creating Legacy Tables ===");
  await createPatientsTable();
  await createDoctorsTable();
  
  // Create normalized doctor tables
  console.log("\n=== Creating Normalized Doctor Tables ===");
  await createDoctorBasicInfoTable();
  await createDoctorProfileTable();
  await createConsultationServicesTable();
  await createDoctorAvailabilityTable();
  
  // Create additional tables
  console.log("\n=== Creating Additional Tables ===");
  await createAppointmentsTable();
  await createChatSessionsTable();
  await createWebSocketConnectionsTable();
  
  console.log("\n=== Final Table List ===");
  await listTables();
  console.log("\nSetup complete! All tables are ready for local development.");
  console.log("\nUsage:");
  console.log("  node scripts/setup-local-dynamodb.js        # Create tables (skip existing)");
  console.log("  node scripts/setup-local-dynamodb.js --reset # Delete all tables and recreate");
}

main().catch(console.error);
