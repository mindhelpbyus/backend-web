import { MigrationControlService, MigrationEndpointStatus, RollbackProcedure } from '../../../src/lib/migration-control-service';
import { FeatureFlagService } from '../../../src/lib/feature-flag-service';
import { PrismaClient } from '@prisma/client';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

describe('MigrationControlService', () => {
  let migrationControlService: MigrationControlService;
  let mockPrisma: jest.Mocked<PrismaClient>;
  let mockDynamoClient: jest.Mocked<DynamoDBDocumentClient>;
  let mockFeatureFlagService: jest.Mocked<FeatureFlagService>;

  beforeEach(() => {
    // Create mock implementations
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

    mockFeatureFlagService = {
      isEnabled: jest.fn().mockReturnValue(false),
      setFlag: jest.fn(),
      getAllFlags: jest.fn().mockReturnValue({}),
      shouldUseRds: jest.fn().mockReturnValue(false),
      getMigrationStatus: jest.fn().mockReturnValue([]),
    } as any;

    migrationControlService = new MigrationControlService(
      mockPrisma,
      mockDynamoClient,
      mockFeatureFlagService,
      'migration-status',
      'migration-rollbacks'
    );
  });

  describe('initializeMigrationStatus', () => {
    it('should initialize migration status for an API', async () => {
      mockDynamoClient.send = jest.fn().mockResolvedValue({});

      const result = await migrationControlService.initializeMigrationStatus('users');

      expect(result).toEqual(
        expect.objectContaining({
          apiName: 'users',
          status: 'not_started',
          migratedToRds: false,
          dataValidationStatus: 'pending',
        })
      );

      expect(mockDynamoClient.send).toHaveBeenCalled();
    });

    it('should throw error if DynamoDB write fails', async () => {
      mockDynamoClient.send = jest.fn().mockRejectedValue(new Error('DynamoDB error'));

      await expect(migrationControlService.initializeMigrationStatus('users')).rejects.toThrow(
        'DynamoDB error'
      );
    });
  });

  describe('getMigrationStatus', () => {
    it('should retrieve migration status for an API', async () => {
      const mockStatus: MigrationEndpointStatus = {
        apiName: 'users',
        status: 'in_progress',
        migratedToRds: false,
        lastModified: new Date().toISOString(),
      };

      mockDynamoClient.send = jest.fn().mockResolvedValue({
        Item: mockStatus,
      });

      const result = await migrationControlService.getMigrationStatus('users');

      expect(result).toEqual(mockStatus);
    });

    it('should return null if status not found', async () => {
      mockDynamoClient.send = jest.fn().mockResolvedValue({});

      const result = await migrationControlService.getMigrationStatus('users');

      expect(result).toBeNull();
    });
  });

  describe('updateMigrationStatus', () => {
    it('should update migration status', async () => {
      const mockStatus: MigrationEndpointStatus = {
        apiName: 'users',
        status: 'not_started',
        migratedToRds: false,
        lastModified: new Date().toISOString(),
      };

      mockDynamoClient.send = jest.fn()
        .mockResolvedValueOnce({ Item: mockStatus })
        .mockResolvedValueOnce({});

      const result = await migrationControlService.updateMigrationStatus('users', {
        status: 'in_progress',
      });

      expect(result.status).toBe('in_progress');
      expect(mockDynamoClient.send).toHaveBeenCalledTimes(2);
    });

    it('should throw error if status not found', async () => {
      mockDynamoClient.send = jest.fn().mockResolvedValue({});

      await expect(
        migrationControlService.updateMigrationStatus('users', { status: 'in_progress' })
      ).rejects.toThrow('Migration status not found');
    });
  });

  describe('startMigration', () => {
    it('should start migration for an API', async () => {
      const mockStatus: MigrationEndpointStatus = {
        apiName: 'users',
        status: 'not_started',
        migratedToRds: false,
        lastModified: new Date().toISOString(),
      };

      mockDynamoClient.send = jest.fn()
        .mockResolvedValueOnce({ Item: mockStatus })
        .mockResolvedValueOnce({});

      const result = await migrationControlService.startMigration('users');

      expect(result.status).toBe('in_progress');
      expect(result.startTime).toBeDefined();
    });
  });

  describe('completeMigration', () => {
    it('should complete migration for an API', async () => {
      const mockStatus: MigrationEndpointStatus = {
        apiName: 'users',
        status: 'in_progress',
        migratedToRds: false,
        lastModified: new Date().toISOString(),
        startTime: new Date().toISOString(),
      };

      mockDynamoClient.send = jest.fn()
        .mockResolvedValueOnce({ Item: mockStatus })
        .mockResolvedValueOnce({});

      const result = await migrationControlService.completeMigration('users');

      expect(result.status).toBe('completed');
      expect(result.migratedToRds).toBe(true);
      expect(result.completionTime).toBeDefined();
    });
  });

  describe('initiateRollback', () => {
    it('should initiate rollback for an API', async () => {
      mockDynamoClient.send = jest.fn().mockResolvedValue({});

      const result = await migrationControlService.initiateRollback('users', 'Data inconsistency detected');

      expect(result).toEqual(
        expect.objectContaining({
          apiName: 'users',
          status: 'pending',
          reason: 'Data inconsistency detected',
        })
      );

      expect(result.rollbackId).toBeDefined();
      expect(result.initiatedAt).toBeDefined();
    });
  });

  describe('executeRollback', () => {
    it('should execute rollback and disable RDS flag', async () => {
      const mockProcedure: RollbackProcedure = {
        apiName: 'users',
        rollbackId: 'rollback-users-123',
        initiatedAt: new Date().toISOString(),
        status: 'pending',
        reason: 'Data inconsistency',
      };

      const mockStatus: MigrationEndpointStatus = {
        apiName: 'users',
        status: 'completed',
        migratedToRds: true,
        lastModified: new Date().toISOString(),
      };

      // Sequence of calls:
      // 1. Get rollback procedure
      // 2. Update rollback to in_progress
      // 3. Update rollback to completed
      // 4. Get migration status (from updateMigrationStatus)
      // 5. Update migration status to rolled_back
      mockDynamoClient.send = jest.fn()
        .mockResolvedValueOnce({ Item: mockProcedure })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ Item: mockStatus })
        .mockResolvedValueOnce({});

      const result = await migrationControlService.executeRollback('rollback-users-123');

      expect(result.status).toBe('completed');
      expect(result.completedAt).toBeDefined();
      expect(mockFeatureFlagService.setFlag).toHaveBeenCalledWith('users-rds', false);
    });

    it('should throw error if rollback procedure not found', async () => {
      mockDynamoClient.send = jest.fn().mockResolvedValue({});

      await expect(migrationControlService.executeRollback('invalid-rollback-id')).rejects.toThrow(
        'Rollback procedure not found'
      );
    });
  });

  describe('validateDataConsistency', () => {
    it('should validate data consistency for an API', async () => {
      const mockRdsRecords = [
        { id: '1', email: 'user1@example.com', status: 'active' },
        { id: '2', email: 'user2@example.com', status: 'active' },
      ];

      const mockStatus: MigrationEndpointStatus = {
        apiName: 'users',
        status: 'in_progress',
        migratedToRds: false,
        lastModified: new Date().toISOString(),
      };

      mockPrisma.user.findMany = jest.fn().mockResolvedValue(mockRdsRecords);

      mockDynamoClient.send = jest.fn()
        .mockResolvedValueOnce({ Item: mockRdsRecords[0] })
        .mockResolvedValueOnce({ Item: mockRdsRecords[1] })
        .mockResolvedValueOnce({ Item: mockStatus })
        .mockResolvedValueOnce({});

      const result = await migrationControlService.validateDataConsistency('users', 2);

      expect(result.apiName).toBe('users');
      expect(result.totalRecords).toBe(2);
      expect(result.isValid).toBe(true);
    });

    it('should detect inconsistencies between RDS and DynamoDB', async () => {
      const mockRdsRecords = [
        { id: '1', email: 'user1@example.com', status: 'active' },
      ];

      const mockStatus: MigrationEndpointStatus = {
        apiName: 'users',
        status: 'in_progress',
        migratedToRds: false,
        lastModified: new Date().toISOString(),
      };

      mockPrisma.user.findMany = jest.fn().mockResolvedValue(mockRdsRecords);

      mockDynamoClient.send = jest.fn()
        .mockResolvedValueOnce({ Item: { id: '1', email: 'user1@example.com', status: 'inactive' } })
        .mockResolvedValueOnce({ Item: mockStatus })
        .mockResolvedValueOnce({});

      const result = await migrationControlService.validateDataConsistency('users', 1);

      expect(result.totalRecords).toBe(1);
      expect(result.inconsistencies.length).toBeGreaterThan(0);
    });
  });

  describe('getMigrationReport', () => {
    it('should generate migration report for all APIs', async () => {
      const mockStatuses: MigrationEndpointStatus[] = [
        {
          apiName: 'users',
          status: 'completed',
          migratedToRds: true,
          lastModified: new Date().toISOString(),
        },
        {
          apiName: 'appointments',
          status: 'in_progress',
          migratedToRds: false,
          lastModified: new Date().toISOString(),
        },
      ];

      // Mock all 10 API status calls
      mockDynamoClient.send = jest.fn()
        .mockResolvedValueOnce({ Item: mockStatuses[0] })
        .mockResolvedValueOnce({ Item: mockStatuses[1] })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ Item: mockStatuses[0] })
        .mockResolvedValueOnce({ Item: mockStatuses[1] });

      const report = await migrationControlService.getMigrationReport();

      expect(report).toEqual(
        expect.objectContaining({
          timestamp: expect.any(String),
          totalApis: expect.any(Number),
          migratedApis: expect.any(Number),
          inProgressApis: expect.any(Number),
          failedApis: expect.any(Number),
        })
      );
    });
  });
});
