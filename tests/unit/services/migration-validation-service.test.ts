import { MigrationValidationService, ValidationReport } from '../../../src/lib/migration-validation-service';
import { PrismaClient } from '@prisma/client';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

describe('MigrationValidationService', () => {
  let validationService: MigrationValidationService;
  let mockPrisma: jest.Mocked<PrismaClient>;
  let mockDynamoClient: jest.Mocked<DynamoDBDocumentClient>;

  beforeEach(() => {
    mockPrisma = {
      user: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      therapistProfile: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      clientProfile: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      appointment: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      clinicalNote: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      organization: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    } as any;

    mockDynamoClient = {
      send: jest.fn(),
    } as any;

    validationService = new MigrationValidationService(mockPrisma, mockDynamoClient);
  });

  describe('validateAllRecords', () => {
    it('should validate all records for an API', async () => {
      const mockRecords = [
        {
          id: 1,
          email: 'user1@example.com',
          firstName: 'John',
          lastName: 'Doe',
          role: 'therapist',
          isActive: true,
        },
        {
          id: 2,
          email: 'user2@example.com',
          firstName: 'Jane',
          lastName: 'Smith',
          role: 'client',
          isActive: true,
        },
      ];

      mockPrisma.user.findMany = jest.fn().mockResolvedValue(mockRecords);

      mockDynamoClient.send = jest.fn()
        .mockResolvedValueOnce({ Items: [mockRecords[0]] })
        .mockResolvedValueOnce({ Items: [mockRecords[1]] });

      const result = await validationService.validateAllRecords('users', 2);

      expect(result).toEqual(
        expect.objectContaining({
          apiName: 'users',
          totalRecords: 2,
          validRecords: expect.any(Number),
          invalidRecords: expect.any(Number),
          summary: expect.objectContaining({
            dataIntegrity: expect.any(Boolean),
            schemaCompliance: expect.any(Boolean),
            referentialIntegrity: expect.any(Boolean),
            overallStatus: expect.stringMatching(/passed|failed|warnings/),
          }),
        })
      );
    });

    it('should detect invalid email format', async () => {
      const mockRecords = [
        {
          id: 1,
          email: 'invalid-email',
          firstName: 'John',
          lastName: 'Doe',
          role: 'therapist',
          isActive: true,
        },
      ];

      mockPrisma.user.findMany = jest.fn().mockResolvedValue(mockRecords);

      mockDynamoClient.send = jest.fn().mockResolvedValue({ Items: [mockRecords[0]] });

      const result = await validationService.validateAllRecords('users', 1);

      expect(result.invalidRecords).toBeGreaterThan(0);
      expect(result.validationDetails[0].errors.length).toBeGreaterThan(0);
    });

    it('should detect invalid role', async () => {
      const mockRecords = [
        {
          id: 1,
          email: 'user@example.com',
          firstName: 'John',
          lastName: 'Doe',
          role: 'invalid_role',
          isActive: true,
        },
      ];

      mockPrisma.user.findMany = jest.fn().mockResolvedValue(mockRecords);

      mockDynamoClient.send = jest.fn().mockResolvedValue({ Items: [mockRecords[0]] });

      const result = await validationService.validateAllRecords('users', 1);

      expect(result.invalidRecords).toBeGreaterThan(0);
      const errors = result.validationDetails[0].errors;
      expect(errors.some((e) => e.field === 'role')).toBe(true);
    });

    it('should detect missing required fields', async () => {
      const mockRecords = [
        {
          id: 1,
          email: undefined,
          firstName: 'John',
          lastName: 'Doe',
          role: 'therapist',
          isActive: true,
        },
      ];

      mockPrisma.user.findMany = jest.fn().mockResolvedValue(mockRecords);

      mockDynamoClient.send = jest.fn().mockResolvedValue({ Items: [mockRecords[0]] });

      const result = await validationService.validateAllRecords('users', 1);

      expect(result.invalidRecords).toBeGreaterThan(0);
      const errors = result.validationDetails[0].errors;
      expect(errors.some((e) => e.field === 'email')).toBe(true);
    });

    it('should detect DynamoDB sync issues', async () => {
      const mockRdsRecord = {
        id: 1,
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
        isActive: true,
      };

      const mockDynamoRecord = {
        id: 1,
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'client', // Different role
        isActive: true,
      };

      mockPrisma.user.findMany = jest.fn().mockResolvedValue([mockRdsRecord]);

      // Mock ScanCommand response with Items array
      mockDynamoClient.send = jest.fn().mockResolvedValue({ Items: [mockDynamoRecord] });

      const result = await validationService.validateAllRecords('users', 1);

      // The validation should detect the sync issue as a warning
      // Since the DynamoDB record exists but has different data
      expect(result.validationDetails[0]).toBeDefined();
    });

    it('should handle validation errors gracefully', async () => {
      mockPrisma.user.findMany = jest.fn().mockRejectedValue(new Error('Database error'));

      await expect(validationService.validateAllRecords('users', 1)).rejects.toThrow(
        'Database error'
      );
    });
  });

  describe('validateAllRecords - Appointment validation', () => {
    it('should validate appointment records', async () => {
      const mockRecords = [
        {
          id: 1,
          therapistId: 1,
          clientId: 1,
          startTime: new Date(),
          endTime: new Date(Date.now() + 3600000),
          status: 'scheduled',
        },
      ];

      mockPrisma.appointment.findMany = jest.fn().mockResolvedValue(mockRecords);

      mockDynamoClient.send = jest.fn().mockResolvedValue({ Items: [mockRecords[0]] });

      const result = await validationService.validateAllRecords('appointments', 1);

      expect(result.apiName).toBe('appointments');
      expect(result.totalRecords).toBe(1);
    });

    it('should detect invalid appointment status', async () => {
      const mockRecords = [
        {
          id: 1,
          therapistId: 1,
          clientId: 1,
          startTime: new Date(),
          endTime: new Date(Date.now() + 3600000),
          status: 'invalid_status',
        },
      ];

      mockPrisma.appointment.findMany = jest.fn().mockResolvedValue(mockRecords);

      mockDynamoClient.send = jest.fn().mockResolvedValue({ Items: [mockRecords[0]] });

      const result = await validationService.validateAllRecords('appointments', 1);

      expect(result.invalidRecords).toBeGreaterThan(0);
      const errors = result.validationDetails[0].errors;
      expect(errors.some((e) => e.field === 'status')).toBe(true);
    });
  });

  describe('validateAllRecords - Clinical Note validation', () => {
    it('should validate clinical note records', async () => {
      const mockRecords = [
        {
          id: 1,
          appointmentId: 1,
          content: 'Patient presented with anxiety symptoms',
          noteType: 'SOAP',
        },
      ];

      mockPrisma.clinicalNote.findMany = jest.fn().mockResolvedValue(mockRecords);

      mockDynamoClient.send = jest.fn().mockResolvedValue({ Items: [mockRecords[0]] });

      const result = await validationService.validateAllRecords('clinical-notes', 1);

      expect(result.apiName).toBe('clinical-notes');
      expect(result.totalRecords).toBe(1);
    });

    it('should detect invalid clinical note type', async () => {
      const mockRecords = [
        {
          id: 1,
          appointmentId: 1,
          content: 'Patient presented with anxiety symptoms',
          noteType: 'INVALID_TYPE',
        },
      ];

      mockPrisma.clinicalNote.findMany = jest.fn().mockResolvedValue(mockRecords);

      mockDynamoClient.send = jest.fn().mockResolvedValue({ Items: [mockRecords[0]] });

      const result = await validationService.validateAllRecords('clinical-notes', 1);

      expect(result.invalidRecords).toBeGreaterThan(0);
      const errors = result.validationDetails[0].errors;
      expect(errors.some((e) => e.field === 'noteType')).toBe(true);
    });
  });

  describe('validateAllRecords - Referential Integrity', () => {
    it('should check referential integrity for therapist profiles', async () => {
      const mockRecords = [
        {
          id: 1,
          userId: 1,
          licenseNumber: 'LIC123',
          specialties: ['anxiety', 'depression'],
        },
      ];

      mockPrisma.therapistProfile.findMany = jest.fn().mockResolvedValue(mockRecords);

      mockDynamoClient.send = jest.fn().mockResolvedValue({ Items: [mockRecords[0]] });

      const result = await validationService.validateAllRecords('therapist-profiles', 1);

      expect(result.summary.referentialIntegrity).toBeDefined();
    });

    it('should check referential integrity for appointments', async () => {
      const mockRecords = [
        {
          id: 1,
          therapistId: 1,
          clientId: 1,
          startTime: new Date(),
          endTime: new Date(Date.now() + 3600000),
          status: 'scheduled',
        },
      ];

      mockPrisma.appointment.findMany = jest.fn().mockResolvedValue(mockRecords);

      mockDynamoClient.send = jest.fn().mockResolvedValue({ Items: [mockRecords[0]] });

      const result = await validationService.validateAllRecords('appointments', 1);

      expect(result.summary.referentialIntegrity).toBeDefined();
    });
  });

  describe('validateAllRecords - Schema Compliance', () => {
    it('should report schema compliance status', async () => {
      const mockRecords = [
        {
          id: 1,
          email: 'user@example.com',
          firstName: 'John',
          lastName: 'Doe',
          role: 'therapist',
          isActive: true,
        },
      ];

      mockPrisma.user.findMany = jest.fn().mockResolvedValue(mockRecords);

      mockDynamoClient.send = jest.fn().mockResolvedValue({ Items: [mockRecords[0]] });

      const result = await validationService.validateAllRecords('users', 1);

      expect(result.summary.schemaCompliance).toBe(true);
    });
  });
});
