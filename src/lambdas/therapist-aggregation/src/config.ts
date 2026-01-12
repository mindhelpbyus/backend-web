import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export const config = {
  // DynamoDB table names
  tables: {
    doctorBasicInfo: process.env.DOCTOR_BASIC_INFO_TABLE || 'DoctorBasicInfoTable',
    doctorProfile: process.env.DOCTOR_PROFILE_TABLE || 'DoctorProfileTable',
    consultationServices: process.env.CONSULTATION_SERVICES_TABLE || 'ConsultationServicesTable',
    doctorAvailability: process.env.DOCTOR_AVAILABILITY_TABLE || 'DoctorAvailabilityTable',
  },

  // AWS configuration
  aws: {
    region: process.env.REGION || 'us-east-1',
  },

  // Cache configuration
  cache: {
    defaultTtl: parseInt(process.env.CACHE_TTL || '300000'), // 5 minutes default
    maxEntries: parseInt(process.env.CACHE_MAX_ENTRIES || '1000'),
  },

  // Application configuration
  app: {
    serviceName: process.env.SERVICE_NAME || 'doctor-aggregation',
    logLevel: process.env.LOG_LEVEL || 'INFO',
    nodeEnv: process.env.NODE_ENV || 'development',
  },

  // JWT configuration
  jwt: {
    secret: process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production',
  },

  // API configuration
  api: {
    corsOrigins: process.env.CORS_ORIGINS?.split(',') || ['*'],
    maxRequestSize: parseInt(process.env.MAX_REQUEST_SIZE || '1048576'), // 1MB
  },
};

// Table name mapping function
export const getTableName = (table: keyof typeof config.tables): string => {
  return config.tables[table];
};

// DynamoDB client factory
let dynamoClient: DynamoDBDocumentClient | null = null;

export const getDynamoDBClient = (): DynamoDBDocumentClient => {
  if (!dynamoClient) {
    const clientConfig: any = {
      region: config.aws.region
    };

    // Only set endpoint for local development (when DYNAMODB_ENDPOINT is set)
    if (process.env.DYNAMODB_ENDPOINT) {
      clientConfig.endpoint = process.env.DYNAMODB_ENDPOINT;
      // Only set explicit credentials for local development
      clientConfig.credentials = {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'dummy',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'dummy'
      };
    }

    const client = new DynamoDBClient(clientConfig);
    dynamoClient = DynamoDBDocumentClient.from(client, {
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
  
  return dynamoClient;
};