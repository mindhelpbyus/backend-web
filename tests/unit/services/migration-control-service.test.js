"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const migration_control_service_1 = require("../../../src/lib/migration-control-service");
describe('MigrationControlService', () => {
    let migrationControlService;
    let mockPrisma;
    let mockDynamoClient;
    let mockFeatureFlagService;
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
        };
        mockDynamoClient = {
            send: jest.fn(),
        };
        mockFeatureFlagService = {
            isEnabled: jest.fn().mockReturnValue(false),
            setFlag: jest.fn(),
            getAllFlags: jest.fn().mockReturnValue({}),
            shouldUseRds: jest.fn().mockReturnValue(false),
            getMigrationStatus: jest.fn().mockReturnValue([]),
        };
        migrationControlService = new migration_control_service_1.MigrationControlService(mockPrisma, mockDynamoClient, mockFeatureFlagService, 'migration-status', 'migration-rollbacks');
    });
    describe('initializeMigrationStatus', () => {
        it('should initialize migration status for an API', async () => {
            mockDynamoClient.send = jest.fn().mockResolvedValue({});
            const result = await migrationControlService.initializeMigrationStatus('users');
            expect(result).toEqual(expect.objectContaining({
                apiName: 'users',
                status: 'not_started',
                migratedToRds: false,
                dataValidationStatus: 'pending',
            }));
            expect(mockDynamoClient.send).toHaveBeenCalled();
        });
        it('should throw error if DynamoDB write fails', async () => {
            mockDynamoClient.send = jest.fn().mockRejectedValue(new Error('DynamoDB error'));
            await expect(migrationControlService.initializeMigrationStatus('users')).rejects.toThrow('DynamoDB error');
        });
    });
    describe('getMigrationStatus', () => {
        it('should retrieve migration status for an API', async () => {
            const mockStatus = {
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
            const mockStatus = {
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
            await expect(migrationControlService.updateMigrationStatus('users', { status: 'in_progress' })).rejects.toThrow('Migration status not found');
        });
    });
    describe('startMigration', () => {
        it('should start migration for an API', async () => {
            const mockStatus = {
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
            const mockStatus = {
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
            expect(result).toEqual(expect.objectContaining({
                apiName: 'users',
                status: 'pending',
                reason: 'Data inconsistency detected',
            }));
            expect(result.rollbackId).toBeDefined();
            expect(result.initiatedAt).toBeDefined();
        });
    });
    describe('executeRollback', () => {
        it('should execute rollback and disable RDS flag', async () => {
            const mockProcedure = {
                apiName: 'users',
                rollbackId: 'rollback-users-123',
                initiatedAt: new Date().toISOString(),
                status: 'pending',
                reason: 'Data inconsistency',
            };
            const mockStatus = {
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
            await expect(migrationControlService.executeRollback('invalid-rollback-id')).rejects.toThrow('Rollback procedure not found');
        });
    });
    describe('validateDataConsistency', () => {
        it('should validate data consistency for an API', async () => {
            const mockRdsRecords = [
                { id: '1', email: 'user1@example.com', status: 'active' },
                { id: '2', email: 'user2@example.com', status: 'active' },
            ];
            const mockStatus = {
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
            const mockStatus = {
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
            const mockStatuses = [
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
            expect(report).toEqual(expect.objectContaining({
                timestamp: expect.any(String),
                totalApis: expect.any(Number),
                migratedApis: expect.any(Number),
                inProgressApis: expect.any(Number),
                failedApis: expect.any(Number),
            }));
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibWlncmF0aW9uLWNvbnRyb2wtc2VydmljZS50ZXN0LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsibWlncmF0aW9uLWNvbnRyb2wtc2VydmljZS50ZXN0LnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7O0FBQUEsMEZBQWlJO0FBS2pJLFFBQVEsQ0FBQyx5QkFBeUIsRUFBRSxHQUFHLEVBQUU7SUFDdkMsSUFBSSx1QkFBZ0QsQ0FBQztJQUNyRCxJQUFJLFVBQXFDLENBQUM7SUFDMUMsSUFBSSxnQkFBcUQsQ0FBQztJQUMxRCxJQUFJLHNCQUF1RCxDQUFDO0lBRTVELFVBQVUsQ0FBQyxHQUFHLEVBQUU7UUFDZCw4QkFBOEI7UUFDOUIsVUFBVSxHQUFHO1lBQ1gsSUFBSSxFQUFFO2dCQUNKLFFBQVEsRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFLENBQUMsaUJBQWlCLENBQUMsRUFBRSxDQUFDO2FBQzFDO1lBQ0QsZ0JBQWdCLEVBQUU7Z0JBQ2hCLFFBQVEsRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFLENBQUMsaUJBQWlCLENBQUMsRUFBRSxDQUFDO2FBQzFDO1lBQ0QsYUFBYSxFQUFFO2dCQUNiLFFBQVEsRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFLENBQUMsaUJBQWlCLENBQUMsRUFBRSxDQUFDO2FBQzFDO1lBQ0QsV0FBVyxFQUFFO2dCQUNYLFFBQVEsRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFLENBQUMsaUJBQWlCLENBQUMsRUFBRSxDQUFDO2FBQzFDO1lBQ0QsWUFBWSxFQUFFO2dCQUNaLFFBQVEsRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFLENBQUMsaUJBQWlCLENBQUMsRUFBRSxDQUFDO2FBQzFDO1lBQ0QsWUFBWSxFQUFFO2dCQUNaLFFBQVEsRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFLENBQUMsaUJBQWlCLENBQUMsRUFBRSxDQUFDO2FBQzFDO1NBQ0ssQ0FBQztRQUVULGdCQUFnQixHQUFHO1lBQ2pCLElBQUksRUFBRSxJQUFJLENBQUMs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TUFBTSxDQUFDO2dCQUM3QixZQUFZLEVBQUUsTUFBTSxDQUFDLEdBQUcsQ0FBQyxNQUFNLENBQUM7Z0JBQ2hDLGNBQWMsRUFBRSxNQUFNLENBQUMsR0FBRyxDQUFDLE1BQU0sQ0FBQztnQkFDbEMsVUFBVSxFQUFFLE1BQU0sQ0FBQyxHQUFHLENBQUMsTUFBTSxDQUFDO2FBQy9CLENBQUMsQ0FDSCxDQUFDO1FBQ0osQ0FBQyxDQUFDLENBQUM7SUFDTCxDQUFDLENBQUMsQ0FBQztBQUNMLENBQUMsQ0FBQyxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgTWlncmF0aW9uQ29udHJvbFNlcnZpY2UsIE1pZ3JhdGlvbkVuZHBvaW50U3RhdHVzLCBSb2xsYmFja1Byb2NlZHVyZSB9IGZyb20gJy4uLy4uLy4uL3NyYy9saWIvbWlncmF0aW9uLWNvbnRyb2wtc2VydmljZSc7XG5pbXBvcnQgeyBGZWF0dXJlRmxhZ1NlcnZpY2UgfSBmcm9tICcuLi8uLi8uLi9zcmMvbGliL2ZlYXR1cmUtZmxhZy1zZXJ2aWNlJztcbmltcG9ydCB7IFByaXNtYUNsaWVudCB9IGZyb20gJ0BwcmlzbWEvY2xpZW50JztcbmltcG9ydCB7IER5bmFtb0RCRG9jdW1lbnRDbGllbnQgfSBmcm9tICdAYXdzLXNkay9saWItZHluYW1vZGInO1xuXG5kZXNjcmliZSgnTWlncmF0aW9uQ29udHJvbFNlcnZpY2UnLCAoKSA9PiB7XG4gIGxldCBtaWdyYXRpb25Db250cm9sU2VydmljZTogTWlncmF0aW9uQ29udHJvbFNlcnZpY2U7XG4gIGxldCBtb2NrUHJpc21hOiBqZXN0Lk1vY2tlZDxQcmlzbWFDbGllbnQ+O1xuICBsZXQgbW9ja0R5bmFtb0NsaWVudDogamVzdC5Nb2NrZWQ8RHluYW1vREJEb2N1bWVudENsaWVudD47XG4gIGxldCBtb2NrRmVhdHVyZUZsYWdTZXJ2aWNlOiBqZXN0Lk1vY2tlZDxGZWF0dXJlRmxhZ1NlcnZpY2U+O1xuXG4gIGJlZm9yZUVhY2goKCkgPT4ge1xuICAgIC8vIENyZWF0ZSBtb2NrIGltcGxlbWVudGF0aW9uc1xuICAgIG1vY2tQcmlzbWEgPSB7XG4gICAgICB1c2VyOiB7XG4gICAgICAgIGZpbmRNYW55OiBqZXN0LmZuKCkubW9ja1Jlc29sdmVkVmFsdWUoW10pLFxuICAgICAgfSxcbiAgICAgIHRoZXJhcGlzdFByb2ZpbGU6IHtcbiAgICAgICAgZmluZE1hbnk6IGplc3QuZm4oKS5tb2NrUmVzb2x2ZWRWYWx1ZShbXSksXG4gICAgICB9LFxuICAgICAgY2xpZW50UHJvZmlsZToge1xuICAgICAgICBmaW5kTWFueTogamVzdC5mbigpLm1vY2tSZXNvbHZlZFZhbHVlKFtdKSxcbiAgICAgIH0sXG4gICAgICBhcHBvaW50bWVudDoge1xuICAgICAgICBmaW5kTWFueTogamVzdC5mbigpLm1vY2tSZXNvbHZlZFZhbHVlKFtdKSxcbiAgICAgIH0sXG4gICAgICBjbGluaWNhbE5vdGU6IHtcbiAgICAgICAgZmluZE1hbnk6IGplc3QuZm4oKS5tb2NrUmVzb2x2ZWRWYWx1ZShbXSksXG4gICAgICB9LFxuICAgICAgb3JnYW5pemF0aW9uOiB7XG4gICAgICAgIGZpbmRNYW55OiBqZXN0LmZuKCkubW9ja1Jlc29sdmVkVmFsdWUoW10pLFxuICAgICAgfSxcbiAgICB9IGFzIGFueTtcblxuICAgIG1vY2tEeW5hbW9DbGllbnQgPSB7XG4gICAgICBzZW5kOiBqZXN0LmZuKCksXG4gICAgfSBhcyBhbnk7XG5cbiAgICBtb2NrRmVhdHVyZUZsYWdTZXJ2aWNlID0ge1xuICAgICAgaXNFbmFibGVkOiBqZXN0LmZuKCkubW9ja1JldHVyblZhbHVlKGZhbHNlKSxcbiAgICAgIHNldEZsYWc6IGplc3QuZm4oKSxcbiAgICAgIGdldEFsbEZsYWdzOiBqZXN0LmZuKCkubW9ja1JldHVyblZhbHVlKHt9KSxcbiAgICAgIHNob3VsZFVzZVJkczogamVzdC5mbigpLm1vY2tSZXR1cm5WYWx1ZShmYWxzZSksXG4gICAgICBnZXRNaWdyYXRpb25TdGF0dXM6IGplc3QuZm4oKS5tb2NrUmV0dXJuVmFsdWUoW10pLFxuICAgIH0gYXMgYW55O1xuXG4gICAgbWlncmF0aW9uQ29udHJvbFNlcnZpY2UgPSBuZXcgTWlncmF0aW9uQ29udHJvbFNlcnZpY2UoXG4gICAgICBtb2NrUHJpc21hLFxuICAgICAgbW9ja0R5bmFtb0NsaWVudCxcbiAgICAgIG1vY2tGZWF0dXJlRmxhZ1NlcnZpY2UsXG4gICAgICAnbWlncmF0aW9uLXN0YXR1cycsXG4gICAgICAnbWlncmF0aW9uLXJvbGxiYWNrcydcbiAgICApO1xuICB9KTtcblxuICBkZXNjcmliZSgnaW5pdGlhbGl6ZU1pZ3JhdGlvblN0YXR1cycsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGluaXRpYWxpemUgbWlncmF0aW9uIHN0YXR1cyBmb3IgYW4gQVBJJywgYXN5bmMgKCkgPT4ge1xuICAgICAgbW9ja0R5bmFtb0NsaWVudC5zZW5kID0gamVzdC5mbigpLm1vY2tSZXNvbHZlZFZhbHVlKHt9KTtcblxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgbWlncmF0aW9uQ29udHJvbFNlcnZpY2UuaW5pdGlhbGl6ZU1pZ3JhdGlvblN0YXR1cygndXNlcnMnKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdCkudG9FcXVhbChcbiAgICAgICAgZXhwZWN0Lm9iamVjdENvbnRhaW5pbmcoe1xuICAgICAgICAgIGFwaU5hbWU6ICd1c2VycycsXG4gICAgICAgICAgc3RhdHVzOiAnbm90X3N0YXJ0ZWQnLFxuICAgICAgICAgIG1pZ3JhdGVkVG9SZHM6IGZhbHNlLFxuICAgICAgICAgIGRhdGFWYWxpZGF0aW9uU3RhdHVzOiAncGVuZGluZycsXG4gICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgICBleHBlY3QobW9ja0R5bmFtb0NsaWVudC5zZW5kKS50b0hhdmVCZWVuQ2FsbGVkKCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHRocm93IGVycm9yIGlmIER5bmFtb0RCIHdyaXRlIGZhaWxzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgbW9ja0R5bmFtb0NsaWVudC5zZW5kID0gamVzdC5mbigpLm1vY2tSZWplY3RlZFZhbHVlKG5ldyBFcnJvcignRHluYW1vREIgZXJyb3InKSk7XG5cbiAgICAgIGF3YWl0IGV4cGVjdChtaWdyYXRpb25Db250cm9sU2VydmljZS5pbml0aWFsaXplTWlncmF0aW9uU3RhdHVzKCd1c2VycycpKS5yZWplY3RzLnRvVGhyb3coXG4gICAgICAgICdEeW5hbW9EQiBlcnJvcidcbiAgICAgICk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdnZXRNaWdyYXRpb25TdGF0dXMnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCByZXRyaWV2ZSBtaWdyYXRpb24gc3RhdHVzIGZvciBhbiBBUEknLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBtb2NrU3RhdHVzOiBNaWdyYXRpb25FbmRwb2ludFN0YXR1cyA9IHtcbiAgICAgICAgYXBpTmFtZTogJ3VzZXJzJyxcbiAgICAgICAgc3RhdHVzOiAnaW5fcHJvZ3Jlc3MnLFxuICAgICAgICBtaWdyYXRlZFRvUmRzOiBmYWxzZSxcbiAgICAgICAgbGFzdE1vZGlmaWVkOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICB9O1xuXG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQgPSBqZXN0LmZuKCkubW9ja1Jlc29sdmVkVmFsdWUoe1xuICAgICAgICBJdGVtOiBtb2NrU3RhdHVzLFxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IG1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlLmdldE1pZ3JhdGlvblN0YXR1cygndXNlcnMnKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdCkudG9FcXVhbChtb2NrU3RhdHVzKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgcmV0dXJuIG51bGwgaWYgc3RhdHVzIG5vdCBmb3VuZCcsIGFzeW5jICgpID0+IHtcbiAgICAgIG1vY2tEeW5hbW9DbGllbnQuc2VuZCA9IGplc3QuZm4oKS5tb2NrUmVzb2x2ZWRWYWx1ZSh7fSk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IG1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlLmdldE1pZ3JhdGlvblN0YXR1cygndXNlcnMnKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdCkudG9CZU51bGwoKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ3VwZGF0ZU1pZ3JhdGlvblN0YXR1cycsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHVwZGF0ZSBtaWdyYXRpb24gc3RhdHVzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgbW9ja1N0YXR1czogTWlncmF0aW9uRW5kcG9pbnRTdGF0dXMgPSB7XG4gICAgICAgIGFwaU5hbWU6ICd1c2VycycsXG4gICAgICAgIHN0YXR1czogJ25vdF9zdGFydGVkJyxcbiAgICAgICAgbWlncmF0ZWRUb1JkczogZmFsc2UsXG4gICAgICAgIGxhc3RNb2RpZmllZDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgICAgfTtcblxuICAgICAgbW9ja0R5bmFtb0NsaWVudC5zZW5kID0gamVzdC5mbigpXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2UoeyBJdGVtOiBtb2NrU3RhdHVzIH0pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS51cGRhdGVNaWdyYXRpb25TdGF0dXMoJ3VzZXJzJywge1xuICAgICAgICBzdGF0dXM6ICdpbl9wcm9ncmVzcycsXG4gICAgICB9KTtcblxuICAgICAgZXhwZWN0KHJlc3VsdC5zdGF0dXMpLnRvQmUoJ2luX3Byb2dyZXNzJyk7XG4gICAgICBleHBlY3QobW9ja0R5bmFtb0NsaWVudC5zZW5kKS50b0hhdmVCZWVuQ2FsbGVkVGltZXMoMik7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHRocm93IGVycm9yIGlmIHN0YXR1cyBub3QgZm91bmQnLCBhc3luYyAoKSA9PiB7XG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQgPSBqZXN0LmZuKCkubW9ja1Jlc29sdmVkVmFsdWUoe30pO1xuXG4gICAgICBhd2FpdCBleHBlY3QoXG4gICAgICAgIG1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlLnVwZGF0ZU1pZ3JhdGlvblN0YXR1cygndXNlcnMnLCB7IHN0YXR1czogJ2luX3Byb2dyZXNzJyB9KVxuICAgICAgKS5yZWplY3RzLnRvVGhyb3coJ01pZ3JhdGlvbiBzdGF0dXMgbm90IGZvdW5kJyk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdzdGFydE1pZ3JhdGlvbicsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHN0YXJ0IG1pZ3JhdGlvbiBmb3IgYW4gQVBJJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgbW9ja1N0YXR1czogTWlncmF0aW9uRW5kcG9pbnRTdGF0dXMgPSB7XG4gICAgICAgIGFwaU5hbWU6ICd1c2VycycsXG4gICAgICAgIHN0YXR1czogJ25vdF9zdGFydGVkJyxcbiAgICAgICAgbWlncmF0ZWRUb1JkczogZmFsc2UsXG4gICAgICAgIGxhc3RNb2RpZmllZDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgICAgfTtcblxuICAgICAgbW9ja0R5bmFtb0NsaWVudC5zZW5kID0gamVzdC5mbigpXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2UoeyBJdGVtOiBtb2NrU3RhdHVzIH0pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS5zdGFydE1pZ3JhdGlvbigndXNlcnMnKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdC5zdGF0dXMpLnRvQmUoJ2luX3Byb2dyZXNzJyk7XG4gICAgICBleHBlY3QocmVzdWx0LnN0YXJ0VGltZSkudG9CZURlZmluZWQoKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ2NvbXBsZXRlTWlncmF0aW9uJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgY29tcGxldGUgbWlncmF0aW9uIGZvciBhbiBBUEknLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBtb2NrU3RhdHVzOiBNaWdyYXRpb25FbmRwb2ludFN0YXR1cyA9IHtcbiAgICAgICAgYXBpTmFtZTogJ3VzZXJzJyxcbiAgICAgICAgc3RhdHVzOiAnaW5fcHJvZ3Jlc3MnLFxuICAgICAgICBtaWdyYXRlZFRvUmRzOiBmYWxzZSxcbiAgICAgICAgbGFzdE1vZGlmaWVkOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIHN0YXJ0VGltZTogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgICAgfTtcblxuICAgICAgbW9ja0R5bmFtb0NsaWVudC5zZW5kID0gamVzdC5mbigpXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2UoeyBJdGVtOiBtb2NrU3RhdHVzIH0pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS5jb21wbGV0ZU1pZ3JhdGlvbigndXNlcnMnKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdC5zdGF0dXMpLnRvQmUoJ2NvbXBsZXRlZCcpO1xuICAgICAgZXhwZWN0KHJlc3VsdC5taWdyYXRlZFRvUmRzKS50b0JlKHRydWUpO1xuICAgICAgZXhwZWN0KHJlc3VsdC5jb21wbGV0aW9uVGltZSkudG9CZURlZmluZWQoKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ2luaXRpYXRlUm9sbGJhY2snLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBpbml0aWF0ZSByb2xsYmFjayBmb3IgYW4gQVBJJywgYXN5bmMgKCkgPT4ge1xuICAgICAgbW9ja0R5bmFtb0NsaWVudC5zZW5kID0gamVzdC5mbigpLm1vY2tSZXNvbHZlZFZhbHVlKHt9KTtcblxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgbWlncmF0aW9uQ29udHJvbFNlcnZpY2UuaW5pdGlhdGVSb2xsYmFjaygndXNlcnMnLCAnRGF0YSBpbmNvbnNpc3RlbmN5IGRldGVjdGVkJyk7XG5cbiAgICAgIGV4cGVjdChyZXN1bHQpLnRvRXF1YWwoXG4gICAgICAgIGV4cGVjdC5vYmplY3RDb250YWluaW5nKHtcbiAgICAgICAgICBhcGlOYW1lOiAndXNlcnMnLFxuICAgICAgICAgIHN0YXR1czogJ3BlbmRpbmcnLFxuICAgICAgICAgIHJlYXNvbjogJ0RhdGEgaW5jb25zaXN0ZW5jeSBkZXRlY3RlZCcsXG4gICAgICAgIH0pXG4gICAgICApO1xuXG4gICAgICBleHBlY3QocmVzdWx0LnJvbGxiYWNrSWQpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QocmVzdWx0LmluaXRpYXRlZEF0KS50b0JlRGVmaW5lZCgpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnZXhlY3V0ZVJvbGxiYWNrJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgZXhlY3V0ZSByb2xsYmFjayBhbmQgZGlzYWJsZSBSRFMgZmxhZycsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG1vY2tQcm9jZWR1cmU6IFJvbGxiYWNrUHJvY2VkdXJlID0ge1xuICAgICAgICBhcGlOYW1lOiAndXNlcnMnLFxuICAgICAgICByb2xsYmFja0lkOiAncm9sbGJhY2stdXNlcnMtMTIzJyxcbiAgICAgICAgaW5pdGlhdGVkQXQ6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICAgICAgc3RhdHVzOiAncGVuZGluZycsXG4gICAgICAgIHJlYXNvbjogJ0RhdGEgaW5jb25zaXN0ZW5jeScsXG4gICAgICB9O1xuXG4gICAgICBjb25zdCBtb2NrU3RhdHVzOiBNaWdyYXRpb25FbmRwb2ludFN0YXR1cyA9IHtcbiAgICAgICAgYXBpTmFtZTogJ3VzZXJzJyxcbiAgICAgICAgc3RhdHVzOiAnY29tcGxldGVkJyxcbiAgICAgICAgbWlncmF0ZWRUb1JkczogdHJ1ZSxcbiAgICAgICAgbGFzdE1vZGlmaWVkOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICB9O1xuXG4gICAgICAvLyBTZXF1ZW5jZSBvZiBjYWxsczpcbiAgICAgIC8vIDEuIEdldCByb2xsYmFjayBwcm9jZWR1cmVcbiAgICAgIC8vIDIuIFVwZGF0ZSByb2xsYmFjayB0byBpbl9wcm9ncmVzc1xuICAgICAgLy8gMy4gVXBkYXRlIHJvbGxiYWNrIHRvIGNvbXBsZXRlZFxuICAgICAgLy8gNC4gR2V0IG1pZ3JhdGlvbiBzdGF0dXMgKGZyb20gdXBkYXRlTWlncmF0aW9uU3RhdHVzKVxuICAgICAgLy8gNS4gVXBkYXRlIG1pZ3JhdGlvbiBzdGF0dXMgdG8gcm9sbGVkX2JhY2tcbiAgICAgIG1vY2tEeW5hbW9DbGllbnQuc2VuZCA9IGplc3QuZm4oKVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKHsgSXRlbTogbW9ja1Byb2NlZHVyZSB9KVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKHt9KVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKHt9KVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKHsgSXRlbTogbW9ja1N0YXR1cyB9KVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKHt9KTtcblxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgbWlncmF0aW9uQ29udHJvbFNlcnZpY2UuZXhlY3V0ZVJvbGxiYWNrKCdyb2xsYmFjay11c2Vycy0xMjMnKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdC5zdGF0dXMpLnRvQmUoJ2NvbXBsZXRlZCcpO1xuICAgICAgZXhwZWN0KHJlc3VsdC5jb21wbGV0ZWRBdCkudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChtb2NrRmVhdHVyZUZsYWdTZXJ2aWNlLnNldEZsYWcpLnRvSGF2ZUJlZW5DYWxsZWRXaXRoKCd1c2Vycy1yZHMnLCBmYWxzZSk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHRocm93IGVycm9yIGlmIHJvbGxiYWNrIHByb2NlZHVyZSBub3QgZm91bmQnLCBhc3luYyAoKSA9PiB7XG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQgPSBqZXN0LmZuKCkubW9ja1Jlc29sdmVkVmFsdWUoe30pO1xuXG4gICAgICBhd2FpdCBleHBlY3QobWlncmF0aW9uQ29udHJvbFNlcnZpY2UuZXhlY3V0ZVJvbGxiYWNrKCdpbnZhbGlkLXJvbGxiYWNrLWlkJykpLnJlamVjdHMudG9UaHJvdyhcbiAgICAgICAgJ1JvbGxiYWNrIHByb2NlZHVyZSBub3QgZm91bmQnXG4gICAgICApO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgndmFsaWRhdGVEYXRhQ29uc2lzdGVuY3knLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCB2YWxpZGF0ZSBkYXRhIGNvbnNpc3RlbmN5IGZvciBhbiBBUEknLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBtb2NrUmRzUmVjb3JkcyA9IFtcbiAgICAgICAgeyBpZDogJzEnLCBlbWFpbDogJ3VzZXIxQGV4YW1wbGUuY29tJywgc3RhdHVzOiAnYWN0aXZlJyB9LFxuICAgICAgICB7IGlkOiAnMicsIGVtYWlsOiAndXNlcjJAZXhhbXBsZS5jb20nLCBzdGF0dXM6ICdhY3RpdmUnIH0sXG4gICAgICBdO1xuXG4gICAgICBjb25zdCBtb2NrU3RhdHVzOiBNaWdyYXRpb25FbmRwb2ludFN0YXR1cyA9IHtcbiAgICAgICAgYXBpTmFtZTogJ3VzZXJzJyxcbiAgICAgICAgc3RhdHVzOiAnaW5fcHJvZ3Jlc3MnLFxuICAgICAgICBtaWdyYXRlZFRvUmRzOiBmYWxzZSxcbiAgICAgICAgbGFzdE1vZGlmaWVkOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICB9O1xuXG4gICAgICBtb2NrUHJpc21hLnVzZXIuZmluZE1hbnkgPSBqZXN0LmZuKCkubW9ja1Jlc29sdmVkVmFsdWUobW9ja1Jkc1JlY29yZHMpO1xuXG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQgPSBqZXN0LmZuKClcbiAgICAgICAgLm1vY2tSZXNvbHZlZFZhbHVlT25jZSh7IEl0ZW06IG1vY2tSZHNSZWNvcmRzWzBdIH0pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2UoeyBJdGVtOiBtb2NrUmRzUmVjb3Jkc1sxXSB9KVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKHsgSXRlbTogbW9ja1N0YXR1cyB9KVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKHt9KTtcblxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgbWlncmF0aW9uQ29udHJvbFNlcnZpY2UudmFsaWRhdGVEYXRhQ29uc2lzdGVuY3koJ3VzZXJzJywgMik7XG5cbiAgICAgIGV4cGVjdChyZXN1bHQuYXBpTmFtZSkudG9CZSgndXNlcnMnKTtcbiAgICAgIGV4cGVjdChyZXN1bHQudG90YWxSZWNvcmRzKS50b0JlKDIpO1xuICAgICAgZXhwZWN0KHJlc3VsdC5pc1ZhbGlkKS50b0JlKHRydWUpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBkZXRlY3QgaW5jb25zaXN0ZW5jaWVzIGJldHdlZW4gUkRTIGFuZCBEeW5hbW9EQicsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG1vY2tSZHNSZWNvcmRzID0gW1xuICAgICAgICB7IGlkOiAnMScsIGVtYWlsOiAndXNlcjFAZXhhbXBsZS5jb20nLCBzdGF0dXM6ICdhY3RpdmUnIH0sXG4gICAgICBdO1xuXG4gICAgICBjb25zdCBtb2NrU3RhdHVzOiBNaWdyYXRpb25FbmRwb2ludFN0YXR1cyA9IHtcbiAgICAgICAgYXBpTmFtZTogJ3VzZXJzJyxcbiAgICAgICAgc3RhdHVzOiAnaW5fcHJvZ3Jlc3MnLFxuICAgICAgICBtaWdyYXRlZFRvUmRzOiBmYWxzZSxcbiAgICAgICAgbGFzdE1vZGlmaWVkOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICB9O1xuXG4gICAgICBtb2NrUHJpc21hLnVzZXIuZmluZE1hbnkgPSBqZXN0LmZuKCkubW9ja1Jlc29sdmVkVmFsdWUobW9ja1Jkc1JlY29yZHMpO1xuXG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQgPSBqZXN0LmZuKClcbiAgICAgICAgLm1vY2tSZXNvbHZlZFZhbHVlT25jZSh7IEl0ZW06IHsgaWQ6ICcxJywgZW1haWw6ICd1c2VyMUBleGFtcGxlLmNvbScsIHN0YXR1czogJ2luYWN0aXZlJyB9IH0pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2UoeyBJdGVtOiBtb2NrU3RhdHVzIH0pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS52YWxpZGF0ZURhdGFDb25zaXN0ZW5jeSgndXNlcnMnLCAxKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdC50b3RhbFJlY29yZHMpLnRvQmUoMSk7XG4gICAgICBleHBlY3QocmVzdWx0LmluY29uc2lzdGVuY2llcy5sZW5ndGgpLnRvQmVHcmVhdGVyVGhhbigwKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ2dldE1pZ3JhdGlvblJlcG9ydCcsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGdlbmVyYXRlIG1pZ3JhdGlvbiByZXBvcnQgZm9yIGFsbCBBUElzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgbW9ja1N0YXR1c2VzOiBNaWdyYXRpb25FbmRwb2ludFN0YXR1c1tdID0gW1xuICAgICAgICB7XG4gICAgICAgICAgYXBpTmFtZTogJ3VzZXJzJyxcbiAgICAgICAgICBzdGF0dXM6ICdjb21wbGV0ZWQnLFxuICAgICAgICAgIG1pZ3JhdGVkVG9SZHM6IHRydWUsXG4gICAgICAgICAgbGFzdE1vZGlmaWVkOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBhcGlOYW1lOiAnYXBwb2ludG1lbnRzJyxcbiAgICAgICAgICBzdGF0dXM6ICdpbl9wcm9ncmVzcycsXG4gICAgICAgICAgbWlncmF0ZWRUb1JkczogZmFsc2UsXG4gICAgICAgICAgbGFzdE1vZGlmaWVkOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIH0sXG4gICAgICBdO1xuXG4gICAgICAvLyBNb2NrIGFsbCAxMCBBUEkgc3RhdHVzIGNhbGxzXG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQgPSBqZXN0LmZuKClcbiAgICAgICAgLm1vY2tSZXNvbHZlZFZhbHVlT25jZSh7IEl0ZW06IG1vY2tTdGF0dXNlc1swXSB9KVxuICAgICAgICAubW9ja1Jlc29sdmVkVmFsdWVPbmNlKHsgSXRlbTogbW9ja1N0YXR1c2VzWzFdIH0pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2Uoe30pXG4gICAgICAgIC5tb2NrUmVzb2x2ZWRWYWx1ZU9uY2UoeyBJdGVtOiBtb2NrU3RhdHVzZXNbMF0gfSlcbiAgICAgICAgLm1vY2tSZXNvbHZlZFZhbHVlT25jZSh7IEl0ZW06IG1vY2tTdGF0dXNlc1sxXSB9KTtcblxuICAgICAgY29uc3QgcmVwb3J0ID0gYXdhaXQgbWlncmF0aW9uQ29udHJvbFNlcnZpY2UuZ2V0TWlncmF0aW9uUmVwb3J0KCk7XG5cbiAgICAgIGV4cGVjdChyZXBvcnQpLnRvRXF1YWwoXG4gICAgICAgIGV4cGVjdC5vYmplY3RDb250YWluaW5nKHtcbiAgICAgICAgICB0aW1lc3RhbXA6IGV4cGVjdC5hbnkoU3RyaW5nKSxcbiAgICAgICAgICB0b3RhbEFwaXM6IGV4cGVjdC5hbnkoTnVtYmVyKSxcbiAgICAgICAgICBtaWdyYXRlZEFwaXM6IGV4cGVjdC5hbnkoTnVtYmVyKSxcbiAgICAgICAgICBpblByb2dyZXNzQXBpczogZXhwZWN0LmFueShOdW1iZXIpLFxuICAgICAgICAgIGZhaWxlZEFwaXM6IGV4cGVjdC5hbnkoTnVtYmVyKSxcbiAgICAgICAgfSlcbiAgICAgICk7XG4gICAgfSk7XG4gIH0pO1xufSk7XG4iXX0=