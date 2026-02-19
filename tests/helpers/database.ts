import { 
  CreateTableCommand, 
  DeleteTableCommand, 
  DescribeTableCommand,
  ListTablesCommand,
  ResourceNotFoundException 
} from '@aws-sdk/client-dynamodb';
import { PutCommand, DeleteCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { TestTherapist, TestClient, TestConsultationService, TestTherapistAvailability } from './test-data';

export class DatabaseTestHelper {
  private client = global.testDynamoClient;
  private config = global.testConfig;

  async createTablesIfNotExist(): Promise<void> {
    const tableDefinitions = [
      {
        name: this.config.tableNames.therapistBasicInfo,
        schema: {
          TableName: this.config.tableNames.therapistBasicInfo,
          KeySchema: [{ AttributeName: 'therapistId', KeyType: 'HASH' }],
          AttributeDefinitions: [{ AttributeName: 'therapistId', AttributeType: 'S' }],
          BillingMode: 'PAY_PER_REQUEST'
        }
      },
      {
        name: this.config.tableNames.therapistProfile,
        schema: {
          TableName: this.config.tableNames.therapistProfile,
          KeySchema: [{ AttributeName: 'therapistId', KeyType: 'HASH' }],
          AttributeDefinitions: [{ AttributeName: 'therapistId', AttributeType: 'S' }],
          BillingMode: 'PAY_PER_REQUEST'
        }
      },
      {
        name: this.config.tableNames.consultationServices,
        schema: {
          TableName: this.config.tableNames.consultationServices,
          KeySchema: [
            { AttributeName: 'therapistId', KeyType: 'HASH' },
            { AttributeName: 'serviceId', KeyType: 'RANGE' }
          ],
          AttributeDefinitions: [
            { AttributeName: 'therapistId', AttributeType: 'S' },
            { AttributeName: 'serviceId', AttributeType: 'S' }
          ],
          BillingMode: 'PAY_PER_REQUEST'
        }
      },
      {
        name: this.config.tableNames.therapistAvailability,
        schema: {
          TableName: this.config.tableNames.therapistAvailability,
          KeySchema: [
            { AttributeName: 'therapistId', KeyType: 'HASH' },
            { AttributeName: 'availabilityId', KeyType: 'RANGE' }
          ],
          AttributeDefinitions: [
            { AttributeName: 'therapistId', AttributeType: 'S' },
            { AttributeName: 'availabilityId', AttributeType: 'S' }
          ],
          BillingMode: 'PAY_PER_REQUEST'
        }
      },
      {
        name: this.config.tableNames.clients,
        schema: {
          TableName: this.config.tableNames.clients,
          KeySchema: [{ AttributeName: 'clientId', KeyType: 'HASH' }],
          AttributeDefinitions: [{ AttributeName: 'clientId', AttributeType: 'S' }],
          BillingMode: 'PAY_PER_REQUEST'
        }
      },
      {
        name: this.config.tableNames.appointments,
        schema: {
          TableName: this.config.tableNames.appointments,
          KeySchema: [{ AttributeName: 'appointmentId', KeyType: 'HASH' }],
          AttributeDefinitions: [{ AttributeName: 'appointmentId', AttributeType: 'S' }],
          BillingMode: 'PAY_PER_REQUEST'
        }
      }
    ];

    for (const table of tableDefinitions) {
      await this.createTableIfNotExists(table.name, table.schema);
    }
  }

  private async createTableIfNotExists(tableName: string, schema: any): Promise<void> {
    try {
      await this.client.send(new DescribeTableCommand({ TableName: tableName }));
    } catch (error: any) {
      // Check if error is ResourceNotFoundException
      if (error?.name === 'ResourceNotFoundException' || error?.$metadata?.httpStatusCode === 400) {
        try {
          await this.client.send(new CreateTableCommand(schema));
          // Wait for table to be active
          await this.waitForTableActive(tableName);
        } catch (createError: any) {
          // Table might already exist, continue
          if (createError?.name !== 'ResourceInUseException') {
            throw createError;
          }
        }
      } else {
        // For other errors, just continue - table might already exist
        console.warn(`Warning checking table ${tableName}:`, error?.message);
      }
    }
  }

  private async waitForTableActive(tableName: string): Promise<void> {
    let attempts = 0;
    const maxAttempts = 30;
    
    while (attempts < maxAttempts) {
      try {
        const result = await this.client.send(new DescribeTableCommand({ TableName: tableName }));
        if (result.Table?.TableStatus === 'ACTIVE') {
          return;
        }
      } catch (error) {
        // Continue waiting
      }
      
      await new Promise(resolve => setTimeout(resolve, 1000));
      attempts++;
    }
    
    throw new Error(`Table ${tableName} did not become active within ${maxAttempts} seconds`);
  }

  async seedTherapist(therapist: TestTherapist): Promise<void> {
    await this.client.send(new PutCommand({
      TableName: this.config.tableNames.therapistBasicInfo,
      Item: therapist
    }));
  }

  async seedClient(client: TestClient): Promise<void> {
    await this.client.send(new PutCommand({
      TableName: this.config.tableNames.clients,
      Item: client
    }));
  }

  async seedConsultationService(service: TestConsultationService): Promise<void> {
    await this.client.send(new PutCommand({
      TableName: this.config.tableNames.consultationServices,
      Item: service
    }));
  }

  async seedTherapistAvailability(availability: TestTherapistAvailability): Promise<void> {
    await this.client.send(new PutCommand({
      TableName: this.config.tableNames.therapistAvailability,
      Item: availability
    }));
  }

  async cleanupAllTables(): Promise<void> {
    const tableNames = Object.values(this.config.tableNames);
    
    for (const tableName of tableNames) {
      await this.cleanupTable(tableName);
    }
  }

  private async cleanupTable(tableName: string): Promise<void> {
    try {
      const scanResult = await this.client.send(new ScanCommand({
        TableName: tableName
      }));

      if (scanResult.Items && scanResult.Items.length > 0) {
        for (const item of scanResult.Items) {
          // Determine the key structure based on table name
          let key: any;
          
          if (tableName.includes('ConsultationServices')) {
            key = { therapistId: item.therapistId, serviceId: item.serviceId };
          } else if (tableName.includes('TherapistAvailability')) {
            key = { therapistId: item.therapistId, availabilityId: item.availabilityId };
          } else if (tableName.includes('Therapist')) {
            key = { therapistId: item.therapistId };
          } else if (tableName.includes('Client')) {
            key = { clientId: item.clientId };
          } else if (tableName.includes('Appointment')) {
            key = { appointmentId: item.appointmentId };
          }

          if (key) {
            try {
              await this.client.send(new DeleteCommand({
                TableName: tableName,
                Key: key
              }));
            } catch (deleteError: any) {
              // Continue with next item even if delete fails
              console.warn(`Failed to delete item from ${tableName}:`, deleteError?.message);
            }
          }
        }
      }
    } catch (error: any) {
      // Silently ignore cleanup errors - table might not exist or be empty
      if (error?.name !== 'ResourceNotFoundException') {
        console.debug(`Cleanup info for ${tableName}:`, error?.message);
      }
    }
  }

  async verifyTherapistExists(therapistId: string): Promise<boolean> {
    try {
      const result = await this.client.send(new ScanCommand({
        TableName: this.config.tableNames.therapistBasicInfo,
        FilterExpression: 'therapistId = :therapistId',
        ExpressionAttributeValues: {
          ':therapistId': therapistId
        }
      }));
      
      return !!(result.Items && result.Items.length > 0);
    } catch (error) {
      return false;
    }
  }
}