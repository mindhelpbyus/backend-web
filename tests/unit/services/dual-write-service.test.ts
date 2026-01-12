import { DualWriteService } from '../../../src/lib/dual-write-service';
import { FeatureFlagService } from '../../../src/lib/feature-flag-service';
import { PrismaClient } from '@prisma/client';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

jest.mock('../../../src/lib/feature-flag-service');

describe('DualWriteService', () => {
  let dualWriteService: DualWriteService;
  let mockPrisma: any;
  let mockDynamoClient: any;
  let mockFeatureFlagService: any;

  beforeEach(() => {
    // Mock Prisma client
    mockPrisma = {
      user: {
        create: jest.fn(),
        findUnique: jest.fn(),
      },
      therapistProfile: {
        create: jest.fn(),
        findUnique: jest.fn(),
      },
      clientProfile: {
        create: jest.fn(),
        findUnique: jest.fn(),
      },
      appointment: {
        create: jest.fn(),
        findUnique: jest.fn(),
      },
      clinicalNote: {
        create: jest.fn(),
        findUnique: jest.fn(),
      },
    };

    // Mock DynamoDB client
    mockDynamoClient = {
      send: jest.fn(),
    };

    // Mock feature flag service
    mockFeatureFlagService = {
      isEnabled: jest.fn(),
    };

    dualWriteService = new DualWriteService(
      mockPrisma,
      mockDynamoClient,
      mockFeatureFlagService
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('writeUser - RDS primary', () => {
    beforeEach(() => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);
    });

    it('should write to RDS first when flag is enabled', async () => {
      const userData = {
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      const mockRdsResult = {
        id: 1,
        ...userData,
        isActive: true,
      };

      mockPrisma.user.create.mockResolvedValue(mockRdsResult);
      mockDynamoClient.send.mockResolvedValue({});

      const result = await dualWriteService.writeUser('user-1', userData, 'user');

      expect(result).toEqual(mockRdsResult);
      expect(mockPrisma.user.create).toHaveBeenCalled();
    });

    it('should attempt secondary write to DynamoDB even if it fails', async () => {
      const userData = {
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      const mockRdsResult = {
        id: 1,
        ...userData,
        isActive: true,
      };

      mockPrisma.user.create.mockResolvedValue(mockRdsResult);
      mockDynamoClient.send.mockRejectedValue(new Error('DynamoDB error'));

      const result = await dualWriteService.writeUser('user-1', userData, 'user');

      expect(result).toEqual(mockRdsResult);
      expect(mockPrisma.user.create).toHaveBeenCalled();
      expect(mockDynamoClient.send).toHaveBeenCalled();
    });

    it('should throw error if primary RDS write fails', async () => {
      const userData = {
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      mockPrisma.user.create.mockRejectedValue(new Error('RDS error'));

      await expect(
        dualWriteService.writeUser('user-1', userData, 'user')
      ).rejects.toThrow('RDS error');

      expect(mockPrisma.user.create).toHaveBeenCalled();
    });

    it('should support different entity types', async () => {
      const userData = { name: 'Test' };
      const mockResult = { id: 1, ...userData };

      mockPrisma.therapistProfile.create.mockResolvedValue(mockResult);
      mockDynamoClient.send.mockResolvedValue({});

      await dualWriteService.writeUser('user-1', userData, 'therapist-profile');

      expect(mockPrisma.therapistProfile.create).toHaveBeenCalled();
    });
  });

  describe('writeUser - DynamoDB primary', () => {
    beforeEach(() => {
      mockFeatureFlagService.isEnabled.mockReturnValue(false);
    });

    it('should write to DynamoDB first when flag is disabled', async () => {
      const userData = {
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      mockDynamoClient.send.mockResolvedValue({});
      mockPrisma.user.create.mockResolvedValue({});

      await dualWriteService.writeUser('user-1', userData, 'user');

      expect(mockDynamoClient.send).toHaveBeenCalled();
    });

    it('should attempt secondary write to RDS even if it fails', async () => {
      const userData = {
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      mockDynamoClient.send.mockResolvedValue({});
      mockPrisma.user.create.mockRejectedValue(new Error('RDS error'));

      await dualWriteService.writeUser('user-1', userData, 'user');

      expect(mockDynamoClient.send).toHaveBeenCalled();
      expect(mockPrisma.user.create).toHaveBeenCalled();
    });

    it('should throw error if primary DynamoDB write fails', async () => {
      const userData = {
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      mockDynamoClient.send.mockRejectedValue(new Error('DynamoDB error'));

      await expect(
        dualWriteService.writeUser('user-1', userData, 'user')
      ).rejects.toThrow('DynamoDB error');

      expect(mockDynamoClient.send).toHaveBeenCalled();
    });
  });

  describe('readUser', () => {
    it('should read from RDS when flag is enabled', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);

      const mockUser = {
        id: 1,
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      mockPrisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await dualWriteService.readUser('1', 'user');

      expect(result).toEqual(mockUser);
      expect(mockPrisma.user.findUnique).toHaveBeenCalled();
    });

    it('should read from DynamoDB when flag is disabled', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(false);

      const mockUser = {
        id: 'user-1',
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      mockDynamoClient.send.mockResolvedValue({ Item: mockUser });

      const result = await dualWriteService.readUser('user-1', 'user');

      expect(result).toEqual(mockUser);
      expect(mockDynamoClient.send).toHaveBeenCalled();
    });

    it('should return null if item not found in RDS', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);
      mockPrisma.user.findUnique.mockResolvedValue(null);

      const result = await dualWriteService.readUser('999', 'user');

      expect(result).toBeNull();
    });

    it('should return null if item not found in DynamoDB', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(false);
      mockDynamoClient.send.mockResolvedValue({});

      const result = await dualWriteService.readUser('user-999', 'user');

      expect(result).toBeNull();
    });

    it('should support different entity types for reading', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);

      const mockProfile = { id: 1, userId: 1 };
      mockPrisma.therapistProfile.findUnique.mockResolvedValue(mockProfile);

      const result = await dualWriteService.readUser('1', 'therapist-profile');

      expect(result).toEqual(mockProfile);
      expect(mockPrisma.therapistProfile.findUnique).toHaveBeenCalled();
    });
  });

  describe('data transformation', () => {
    it('should transform user data to Prisma format', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);

      const userData = {
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      mockPrisma.user.create.mockResolvedValue({
        id: 1,
        ...userData,
        isActive: true,
      });
      mockDynamoClient.send.mockResolvedValue({});

      await dualWriteService.writeUser('user-1', userData, 'user');

      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: userData.email,
            firstName: userData.firstName,
            lastName: userData.lastName,
            role: userData.role,
          }),
        })
      );
    });

    it('should handle missing optional fields in transformation', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);

      const userData = {
        email: 'user@example.com',
      };

      mockPrisma.user.create.mockResolvedValue({
        id: 1,
        email: userData.email,
        firstName: '',
        lastName: '',
        role: 'client',
        isActive: true,
      });
      mockDynamoClient.send.mockResolvedValue({});

      await dualWriteService.writeUser('user-1', userData, 'user');

      expect(mockPrisma.user.create).toHaveBeenCalled();
    });
  });

  describe('consistency validation', () => {
    it('should write to both systems for consistency during RDS primary', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);

      const userData = {
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      mockPrisma.user.create.mockResolvedValue({
        id: 1,
        ...userData,
        isActive: true,
      });
      mockDynamoClient.send.mockResolvedValue({});

      await dualWriteService.writeUser('user-1', userData, 'user');

      // Both systems should be written to
      expect(mockPrisma.user.create).toHaveBeenCalled();
      expect(mockDynamoClient.send).toHaveBeenCalled();
    });

    it('should write to both systems for consistency during DynamoDB primary', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(false);

      const userData = {
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      mockDynamoClient.send.mockResolvedValue({});
      mockPrisma.user.create.mockResolvedValue({
        id: 1,
        ...userData,
        isActive: true,
      });

      await dualWriteService.writeUser('user-1', userData, 'user');

      // Both systems should be written to
      expect(mockDynamoClient.send).toHaveBeenCalled();
      expect(mockPrisma.user.create).toHaveBeenCalled();
    });

    it('should continue with primary write even if secondary write fails', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);

      const userData = {
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
      };

      const mockRdsResult = {
        id: 1,
        ...userData,
        isActive: true,
      };

      mockPrisma.user.create.mockResolvedValue(mockRdsResult);
      mockDynamoClient.send.mockRejectedValue(new Error('DynamoDB error'));

      const result = await dualWriteService.writeUser('user-1', userData, 'user');

      // Primary write should succeed even though secondary failed
      expect(result).toEqual(mockRdsResult);
    });
  });

  describe('entity type support', () => {
    it('should support user entity type', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);
      mockPrisma.user.create.mockResolvedValue({ id: 1 });
      mockDynamoClient.send.mockResolvedValue({});

      await dualWriteService.writeUser('user-1', {}, 'user');

      expect(mockPrisma.user.create).toHaveBeenCalled();
    });

    it('should support therapist-profile entity type', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);
      mockPrisma.therapistProfile.create.mockResolvedValue({ id: 1 });
      mockDynamoClient.send.mockResolvedValue({});

      await dualWriteService.writeUser('profile-1', {}, 'therapist-profile');

      expect(mockPrisma.therapistProfile.create).toHaveBeenCalled();
    });

    it('should support client-profile entity type', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);
      mockPrisma.clientProfile.create.mockResolvedValue({ id: 1 });
      mockDynamoClient.send.mockResolvedValue({});

      await dualWriteService.writeUser('profile-1', {}, 'client-profile');

      expect(mockPrisma.clientProfile.create).toHaveBeenCalled();
    });

    it('should support appointment entity type', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);
      mockPrisma.appointment.create.mockResolvedValue({ id: 1 });
      mockDynamoClient.send.mockResolvedValue({});

      await dualWriteService.writeUser('apt-1', {}, 'appointment');

      expect(mockPrisma.appointment.create).toHaveBeenCalled();
    });

    it('should support clinical-note entity type', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);
      mockPrisma.clinicalNote.create.mockResolvedValue({ id: 1 });
      mockDynamoClient.send.mockResolvedValue({});

      await dualWriteService.writeUser('note-1', {}, 'clinical-note');

      expect(mockPrisma.clinicalNote.create).toHaveBeenCalled();
    });

    it('should throw error for unknown entity type', async () => {
      mockFeatureFlagService.isEnabled.mockReturnValue(true);

      await expect(
        dualWriteService.writeUser('id-1', {}, 'unknown-entity')
      ).rejects.toThrow('Unknown entity type');
    });
  });
});
