/**
 * Unified Configuration Service
 * 
 * Provides consistent environment management and DynamoDB client configuration
 * across all Lambda functions in the telehealth platform.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export interface EnvironmentConfig {
  nodeEnv: 'local' | 'development' | 'staging' | 'production';
  region: string;
  dynamoDbEndpoint?: string;
  tableNames: {
    doctorBasicInfo: string;
    doctorProfile: string;
    consultationServices: string;
    doctorAvailability: string;
    patients: string;
    appointments: string;
  };
  logging: {
    level: string;
    enableFileLogging: boolean;
  };
  aws: {
    accessKeyId?: string;
    secretAccessKey?: string;
  };
}

export class ConfigurationService {
  private static instance: ConfigurationService;
  private config: EnvironmentConfig;
  private dynamoClient: DynamoDBDocumentClient | null = null;

  private constructor() {
    this.config = this.loadConfiguration();
    this.validateConfiguration();
  }

  public static getInstance(): ConfigurationService {
    if (!ConfigurationService.instance) {
      ConfigurationService.instance = new ConfigurationService();
    }
    return ConfigurationService.instance;
  }

  private loadConfiguration(): EnvironmentConfig {
    const nodeEnv = (process.env.NODE_ENV || 'development') as EnvironmentConfig['nodeEnv'];
    
    return {
      nodeEnv,
      region: process.env.AWS_REGION || process.env.REGION || 'ap-south-1',
      dynamoDbEndpoint: process.env.DYNAMODB_ENDPOINT,
      tableNames: {
        doctorBasicInfo: process.env.DOCTOR_BASIC_INFO_TABLE || 'DoctorBasicInfoTable',
        doctorProfile: process.env.DOCTOR_PROFILE_TABLE || 'DoctorProfileTable',
        consultationServices: process.env.CONSULTATION_SERVICES_TABLE || 'ConsultationServicesTable',
        doctorAvailability: process.env.DOCTOR_AVAILABILITY_TABLE || 'DoctorAvailabilityTable',
        patients: process.env.PATIENTS_TABLE || 'PatientsTable',
        appointments: process.env.APPOINTMENTS_TABLE || 'AppointmentsTable',
      },
      logging: {
        level: process.env.LOG_LEVEL || 'INFO',
        enableFileLogging: process.env.ENABLE_FILE_LOGGING === 'true',
      },
      aws: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      },
    };
  }

  private validateConfiguration(): void {
    const required = ['region'];
    const missing = required.filter(key => !this.config[key as keyof EnvironmentConfig]);
    
    if (missing.length > 0) {
      throw new Error(`Missing required configuration: ${missing.join(', ')}`);
    }
  }

  public getConfig(): EnvironmentConfig {
    return { ...this.config };
  }

  public getTableName(table: keyof EnvironmentConfig['tableNames']): string {
    return this.config.tableNames[table];
  }

  public isLocalEnvironment(): boolean {
    return this.config.nodeEnv === 'local' || !!this.config.dynamoDbEndpoint;
  }

  public isProduction(): boolean {
    return this.config.nodeEnv === 'production';
  }

  public getDynamoDBClient(): DynamoDBDocumentClient {
    if (!this.dynamoClient) {
      this.dynamoClient = this.createDynamoDBClient();
    }
    return this.dynamoClient;
  }

  private createDynamoDBClient(): DynamoDBDocumentClient {
    const clientConfig: any = {
      region: this.config.region,
    };

    // Configure for local development
    if (this.isLocalEnvironment()) {
      if (this.config.dynamoDbEndpoint) {
        clientConfig.endpoint = this.config.dynamoDbEndpoint;
      }
      
      // Set dummy credentials for local development
      clientConfig.credentials = {
        accessKeyId: this.config.aws.accessKeyId || 'dummy',
        secretAccessKey: this.config.aws.secretAccessKey || 'dummy',
      };
    }

    const client = new DynamoDBClient(clientConfig);
    
    return DynamoDBDocumentClient.from(client, {
      marshallOptions: {
        convertEmptyValues: false,
        removeUndefinedValues: true,
        convertClassInstanceToMap: false,
      },
      unmarshallOptions: {
        wrapNumbers: false,
      },
    });
  }

  public refreshClient(): void {
    this.dynamoClient = null;
  }

  public updateConfig(updates: Partial<EnvironmentConfig>): void {
    this.config = { ...this.config, ...updates };
    this.refreshClient();
  }
}

// Convenience functions for common usage patterns
export const getConfig = (): EnvironmentConfig => {
  return ConfigurationService.getInstance().getConfig();
};

export const getDynamoDBClient = (): DynamoDBDocumentClient => {
  return ConfigurationService.getInstance().getDynamoDBClient();
};

export const getTableName = (table: keyof EnvironmentConfig['tableNames']): string => {
  return ConfigurationService.getInstance().getTableName(table);
};

export const isLocalEnvironment = (): boolean => {
  return ConfigurationService.getInstance().isLocalEnvironment();
};

export const isProduction = (): boolean => {
  return ConfigurationService.getInstance().isProduction();
};