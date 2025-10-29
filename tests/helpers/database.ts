import { 
  CreateTableCommand, 
  DeleteTableCommand, 
  DescribeTableCommand,
  ListTablesCommand,
  ResourceNotFoundException 
} from '@aws-sdk/client-dynamodb';
import { PutCommand, DeleteCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { TestDoctor, TestPatient, TestConsultationService, TestDoctorAvailability } from './test-data';

export class DatabaseTestHelper {
  private client = global.testDynamoClient;
  private config = global.testConfig;

  async createTablesIfNotExist(): Promise<void> {
    const tableDefinitions = [
      {
        name: this.config.tableNames.doctorBasicInfo,
        schema: {
          TableName: this.config.tableNames.doctorBasicInfo,
          KeySchema: [{ AttributeName: 'doctorId', KeyType: 'HASH' }],
          AttributeDefinitions: [{ AttributeName: 'doctorId', AttributeType: 'S' }],
          BillingMode: 'PAY_PER_REQUEST'
        }
      },
      {
        name: this.config.tableNames.doctorProfile,
        schema: {
          TableName: this.config.tableNames.doctorProfile,
          KeySchema: [{ AttributeName: 'doctorId', KeyType: 'HASH' }],
          AttributeDefinitions: [{ AttributeName: 'doctorId', AttributeType: 'S' }],
          BillingMode: 'PAY_PER_REQUEST'
        }
      },
      {
        name: this.config.tableNames.consultationServices,
        schema: {
          TableName: this.config.tableNames.consultationServices,
          KeySchema: [
            { AttributeName: 'doctorId', KeyType: 'HASH' },
            { AttributeName: 'serviceId', KeyType: 'RANGE' }
          ],
          AttributeDefinitions: [
            { AttributeName: 'doctorId', AttributeType: 'S' },
            { AttributeName: 'serviceId', AttributeType: 'S' }
          ],
          BillingMode: 'PAY_PER_REQUEST'
        }
      },
      {
        name: this.config.tableNames.doctorAvailability,
        schema: {
          TableName: this.config.tableNames.doctorAvailability,
          KeySchema: [
            { AttributeName: 'doctorId', KeyType: 'HASH' },
            { AttributeName: 'availabilityId', KeyType: 'RANGE' }
          ],
          AttributeDefinitions: [
            { AttributeName: 'doctorId', AttributeType: 'S' },
            { AttributeName: 'availabilityId', AttributeType: 'S' }
          ],
          BillingMode: 'PAY_PER_REQUEST'
        }
      },
      {
        name: this.config.tableNames.patients,
        schema: {
          TableName: this.config.tableNames.patients,
          KeySchema: [{ AttributeName: 'patientId', KeyType: 'HASH' }],
          AttributeDefinitions: [{ AttributeName: 'patientId', AttributeType: 'S' }],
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
    } catch (error) {
      if (error instanceof ResourceNotFoundException) {
        await this.client.send(new CreateTableCommand(schema));
        // Wait for table to be active
        await this.waitForTableActive(tableName);
      } else {
        throw error;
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

  async seedDoctor(doctor: TestDoctor): Promise<void> {
    await this.client.send(new PutCommand({
      TableName: this.config.tableNames.doctorBasicInfo,
      Item: doctor
    }));
  }

  async seedPatient(patient: TestPatient): Promise<void> {
    await this.client.send(new PutCommand({
      TableName: this.config.tableNames.patients,
      Item: patient
    }));
  }

  async seedConsultationService(service: TestConsultationService): Promise<void> {
    await this.client.send(new PutCommand({
      TableName: this.config.tableNames.consultationServices,
      Item: service
    }));
  }

  async seedDoctorAvailability(availability: TestDoctorAvailability): Promise<void> {
    await this.client.send(new PutCommand({
      TableName: this.config.tableNames.doctorAvailability,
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
            key = { doctorId: item.doctorId, serviceId: item.serviceId };
          } else if (tableName.includes('DoctorAvailability')) {
            key = { doctorId: item.doctorId, availabilityId: item.availabilityId };
          } else if (tableName.includes('Doctor')) {
            key = { doctorId: item.doctorId };
          } else if (tableName.includes('Patient')) {
            key = { patientId: item.patientId };
          } else if (tableName.includes('Appointment')) {
            key = { appointmentId: item.appointmentId };
          }

          if (key) {
            await this.client.send(new DeleteCommand({
              TableName: tableName,
              Key: key
            }));
          }
        }
      }
    } catch (error) {
      console.warn(`Failed to cleanup table ${tableName}:`, error);
    }
  }

  async verifyDoctorExists(doctorId: string): Promise<boolean> {
    try {
      const result = await this.client.send(new ScanCommand({
        TableName: this.config.tableNames.doctorBasicInfo,
        FilterExpression: 'doctorId = :doctorId',
        ExpressionAttributeValues: {
          ':doctorId': doctorId
        }
      }));
      
      return !!(result.Items && result.Items.length > 0);
    } catch (error) {
      return false;
    }
  }
}