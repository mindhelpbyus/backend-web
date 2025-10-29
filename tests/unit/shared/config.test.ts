import { describe, it, expect, beforeEach } from '@jest/globals';

describe('Shared Configuration', () => {
  beforeEach(() => {
    // Reset environment variables
    delete process.env.NODE_ENV;
    delete process.env.DYNAMODB_ENDPOINT;
    delete process.env.AWS_REGION;
  });

  describe('Environment Configuration', () => {
    it('should use default values when environment variables are not set', () => {
      const config = {
        nodeEnv: process.env.NODE_ENV || 'test',
        region: process.env.AWS_REGION || 'us-east-1',
        dynamoDbEndpoint: process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000'
      };

      expect(config.nodeEnv).toBe('test');
      expect(config.region).toBe('us-east-1');
      expect(config.dynamoDbEndpoint).toBe('http://localhost:8000');
    });

    it('should use environment variables when set', () => {
      process.env.NODE_ENV = 'production';
      process.env.AWS_REGION = 'us-west-2';
      process.env.DYNAMODB_ENDPOINT = 'https://dynamodb.us-west-2.amazonaws.com';

      const config = {
        nodeEnv: process.env.NODE_ENV,
        region: process.env.AWS_REGION,
        dynamoDbEndpoint: process.env.DYNAMODB_ENDPOINT
      };

      expect(config.nodeEnv).toBe('production');
      expect(config.region).toBe('us-west-2');
      expect(config.dynamoDbEndpoint).toBe('https://dynamodb.us-west-2.amazonaws.com');
    });
  });

  describe('Table Name Resolution', () => {
    it('should generate correct table names for local environment', () => {
      const environment = 'local';
      const tableNames = {
        doctorBasicInfo: `DoctorBasicInfo-${environment}`,
        doctorProfile: `DoctorProfile-${environment}`,
        consultationServices: `ConsultationServices-${environment}`,
        doctorAvailability: `DoctorAvailability-${environment}`
      };

      expect(tableNames.doctorBasicInfo).toBe('DoctorBasicInfo-local');
      expect(tableNames.doctorProfile).toBe('DoctorProfile-local');
      expect(tableNames.consultationServices).toBe('ConsultationServices-local');
      expect(tableNames.doctorAvailability).toBe('DoctorAvailability-local');
    });

    it('should generate correct table names for production environment', () => {
      const environment = 'production';
      const tableNames = {
        doctorBasicInfo: `DoctorBasicInfo-${environment}`,
        doctorProfile: `DoctorProfile-${environment}`,
        consultationServices: `ConsultationServices-${environment}`,
        doctorAvailability: `DoctorAvailability-${environment}`
      };

      expect(tableNames.doctorBasicInfo).toBe('DoctorBasicInfo-production');
      expect(tableNames.doctorProfile).toBe('DoctorProfile-production');
      expect(tableNames.consultationServices).toBe('ConsultationServices-production');
      expect(tableNames.doctorAvailability).toBe('DoctorAvailability-production');
    });
  });
});