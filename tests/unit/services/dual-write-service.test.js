"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const dual_write_service_1 = require("../../../src/lib/dual-write-service");
jest.mock('../../../src/lib/feature-flag-service');
describe('DualWriteService', () => {
    let dualWriteService;
    let mockPrisma;
    let mockDynamoClient;
    let mockFeatureFlagService;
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
        dualWriteService = new dual_write_service_1.DualWriteService(mockPrisma, mockDynamoClient, mockFeatureFlagService);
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
            await expect(dualWriteService.writeUser('user-1', userData, 'user')).rejects.toThrow('RDS error');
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
            await expect(dualWriteService.writeUser('user-1', userData, 'user')).rejects.toThrow('DynamoDB error');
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
            expect(mockPrisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
                data: expect.objectContaining({
                    email: userData.email,
                    firstName: userData.firstName,
                    lastName: userData.lastName,
                    role: userData.role,
                }),
            }));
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
            await expect(dualWriteService.writeUser('id-1', {}, 'unknown-entity')).rejects.toThrow('Unknown entity type');
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZHVhbC13cml0ZS1zZXJ2aWNlLnRlc3QuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJkdWFsLXdyaXRlLXNlcnZpY2UudGVzdC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOztBQUFBLDRFQUF1RTtBQUt2RSxJQUFJLENBQUMsSUFBSSxDQUFDLHVDQUF1QyxDQUFDLENBQUM7QUFFbkQsUUFBUSxDQUFDLGtCQUFrQixFQUFFLEdBQUcsRUFBRTtJQUNoQyxJQUFJLGdCQUFrQyxDQUFDO0lBQ3ZDLElBQUksVUFBZSxDQUFDO0lBQ3BCLElBQUksZ0JBQXFCLENBQUM7SUFDMUIsSUFBSSxzQkFBMkIsQ0FBQztJQUVoQyxVQUFVLENBQUMsR0FBRyxFQUFFO1FBQ2QscUJBQXFCO1FBQ3JCLFVBQVUsR0FBRztZQUNYLElBQUksRUFBRTtnQkFDSixNQUFNLEVBQUUsSUFBSSxDQUFDLEVBQUUsRUFBRTtnQkFDakIsVUFBVSxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7YUFDdEI7WUFDRCxnQkFBZ0IsRUFBRTtnQkFDaEIsTUFBTSxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7Z0JBQ2pCLFVBQVUsRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFO2FBQ3RCO1lBQ0QsYUFBYSxFQUFFO2dCQUNiLE1BQU0sRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFO2dCQUNqQixVQUFVLEVBQUUsSUFBSSxDQUFDLEVBQUUsRUFBRTthQUN0QjtZQUNELFdBQVcsRUFBRTtnQkFDWCxNQUFNLEVBQUUsSUFBSSxDQUFDLEVBQUUsRUFBRTtnQkFDakIsVUFBVSxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7YUFDdEI7WUFDRCxZQUFZLEVBQUU7Z0JBQ1osTUFBTSxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7Z0JBQ2pCLFVBQVUsRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFO2FBQ3RCO1NBQ0YsQ0FBQztRQUVGLHVCQUF1QjtRQUN2QixnQkFBZ0IsR0FBRztZQUNqQixJQUFJLEVBQUUsSUFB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QyxNQUFNLEVBQUUsRUFBRSxFQUFFLGdCQUFnQixDQUFDLENBQ3pELENBQUMsT0FBTyxDQUFDLE9BQU8sQ0FBQyxxQkFBcUIsQ0FBQyxDQUFDO1FBQzNDLENBQUMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQyxDQUFDLENBQUM7QUFDTCxDQUFDLENBQUMsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IER1YWxXcml0ZVNlcnZpY2UgfSBmcm9tICcuLi8uLi8uLi9zcmMvbGliL2R1YWwtd3JpdGUtc2VydmljZSc7XG5pbXBvcnQgeyBGZWF0dXJlRmxhZ1NlcnZpY2UgfSBmcm9tICcuLi8uLi8uLi9zcmMvbGliL2ZlYXR1cmUtZmxhZy1zZXJ2aWNlJztcbmltcG9ydCB7IFByaXNtYUNsaWVudCB9IGZyb20gJ0BwcmlzbWEvY2xpZW50JztcbmltcG9ydCB7IER5bmFtb0RCRG9jdW1lbnRDbGllbnQgfSBmcm9tICdAYXdzLXNkay9saWItZHluYW1vZGInO1xuXG5qZXN0Lm1vY2soJy4uLy4uLy4uL3NyYy9saWIvZmVhdHVyZS1mbGFnLXNlcnZpY2UnKTtcblxuZGVzY3JpYmUoJ0R1YWxXcml0ZVNlcnZpY2UnLCAoKSA9PiB7XG4gIGxldCBkdWFsV3JpdGVTZXJ2aWNlOiBEdWFsV3JpdGVTZXJ2aWNlO1xuICBsZXQgbW9ja1ByaXNtYTogYW55O1xuICBsZXQgbW9ja0R5bmFtb0NsaWVudDogYW55O1xuICBsZXQgbW9ja0ZlYXR1cmVGbGFnU2VydmljZTogYW55O1xuXG4gIGJlZm9yZUVhY2goKCkgPT4ge1xuICAgIC8vIE1vY2sgUHJpc21hIGNsaWVudFxuICAgIG1vY2tQcmlzbWEgPSB7XG4gICAgICB1c2VyOiB7XG4gICAgICAgIGNyZWF0ZTogamVzdC5mbigpLFxuICAgICAgICBmaW5kVW5pcXVlOiBqZXN0LmZuKCksXG4gICAgICB9LFxuICAgICAgdGhlcmFwaXN0UHJvZmlsZToge1xuICAgICAgICBjcmVhdGU6IGplc3QuZm4oKSxcbiAgICAgICAgZmluZFVuaXF1ZTogamVzdC5mbigpLFxuICAgICAgfSxcbiAgICAgIGNsaWVudFByb2ZpbGU6IHtcbiAgICAgICAgY3JlYXRlOiBqZXN0LmZuKCksXG4gICAgICAgIGZpbmRVbmlxdWU6IGplc3QuZm4oKSxcbiAgICAgIH0sXG4gICAgICBhcHBvaW50bWVudDoge1xuICAgICAgICBjcmVhdGU6IGplc3QuZm4oKSxcbiAgICAgICAgZmluZFVuaXF1ZTogamVzdC5mbigpLFxuICAgICAgfSxcbiAgICAgIGNsaW5pY2FsTm90ZToge1xuICAgICAgICBjcmVhdGU6IGplc3QuZm4oKSxcbiAgICAgICAgZmluZFVuaXF1ZTogamVzdC5mbigpLFxuICAgICAgfSxcbiAgICB9O1xuXG4gICAgLy8gTW9jayBEeW5hbW9EQiBjbGllbnRcbiAgICBtb2NrRHluYW1vQ2xpZW50ID0ge1xuICAgICAgc2VuZDogamVzdC5mbigpLFxuICAgIH07XG5cbiAgICAvLyBNb2NrIGZlYXR1cmUgZmxhZyBzZXJ2aWNlXG4gICAgbW9ja0ZlYXR1cmVGbGFnU2VydmljZSA9IHtcbiAgICAgIGlzRW5hYmxlZDogamVzdC5mbigpLFxuICAgIH07XG5cbiAgICBkdWFsV3JpdGVTZXJ2aWNlID0gbmV3IER1YWxXcml0ZVNlcnZpY2UoXG4gICAgICBtb2NrUHJpc21hLFxuICAgICAgbW9ja0R5bmFtb0NsaWVudCxcbiAgICAgIG1vY2tGZWF0dXJlRmxhZ1NlcnZpY2VcbiAgICApO1xuICB9KTtcblxuICBhZnRlckVhY2goKCkgPT4ge1xuICAgIGplc3QuY2xlYXJBbGxNb2NrcygpO1xuICB9KTtcblxuICBkZXNjcmliZSgnd3JpdGVVc2VyIC0gUkRTIHByaW1hcnknLCAoKSA9PiB7XG4gICAgYmVmb3JlRWFjaCgoKSA9PiB7XG4gICAgICBtb2NrRmVhdHVyZUZsYWdTZXJ2aWNlLmlzRW5hYmxlZC5tb2NrUmV0dXJuVmFsdWUodHJ1ZSk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHdyaXRlIHRvIFJEUyBmaXJzdCB3aGVuIGZsYWcgaXMgZW5hYmxlZCcsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IHVzZXJEYXRhID0ge1xuICAgICAgICBlbWFpbDogJ3VzZXJAZXhhbXBsZS5jb20nLFxuICAgICAgICBmaXJzdE5hbWU6ICdKb2huJyxcbiAgICAgICAgbGFzdE5hbWU6ICdEb2UnLFxuICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IG1vY2tSZHNSZXN1bHQgPSB7XG4gICAgICAgIGlkOiAxLFxuICAgICAgICAuLi51c2VyRGF0YSxcbiAgICAgICAgaXNBY3RpdmU6IHRydWUsXG4gICAgICB9O1xuXG4gICAgICBtb2NrUHJpc21hLnVzZXIuY3JlYXRlLm1vY2tSZXNvbHZlZFZhbHVlKG1vY2tSZHNSZXN1bHQpO1xuICAgICAgbW9ja0R5bmFtb0NsaWVudC5zZW5kLm1vY2tSZXNvbHZlZFZhbHVlKHt9KTtcblxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgZHVhbFdyaXRlU2VydmljZS53cml0ZVVzZXIoJ3VzZXItMScsIHVzZXJEYXRhLCAndXNlcicpO1xuXG4gICAgICBleHBlY3QocmVzdWx0KS50b0VxdWFsKG1vY2tSZHNSZXN1bHQpO1xuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEudXNlci5jcmVhdGUpLnRvSGF2ZUJlZW5DYWxsZWQoKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgYXR0ZW1wdCBzZWNvbmRhcnkgd3JpdGUgdG8gRHluYW1vREIgZXZlbiBpZiBpdCBmYWlscycsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IHVzZXJEYXRhID0ge1xuICAgICAgICBlbWFpbDogJ3VzZXJAZXhhbXBsZS5jb20nLFxuICAgICAgICBmaXJzdE5hbWU6ICdKb2huJyxcbiAgICAgICAgbGFzdE5hbWU6ICdEb2UnLFxuICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IG1vY2tSZHNSZXN1bHQgPSB7XG4gICAgICAgIGlkOiAxLFxuICAgICAgICAuLi51c2VyRGF0YSxcbiAgICAgICAgaXNBY3RpdmU6IHRydWUsXG4gICAgICB9O1xuXG4gICAgICBtb2NrUHJpc21hLnVzZXIuY3JlYXRlLm1vY2tSZXNvbHZlZFZhbHVlKG1vY2tSZHNSZXN1bHQpO1xuICAgICAgbW9ja0R5bmFtb0NsaWVudC5zZW5kLm1vY2tSZWplY3RlZFZhbHVlKG5ldyBFcnJvcignRHluYW1vREIgZXJyb3InKSk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGR1YWxXcml0ZVNlcnZpY2Uud3JpdGVVc2VyKCd1c2VyLTEnLCB1c2VyRGF0YSwgJ3VzZXInKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdCkudG9FcXVhbChtb2NrUmRzUmVzdWx0KTtcbiAgICAgIGV4cGVjdChtb2NrUHJpc21hLnVzZXIuY3JlYXRlKS50b0hhdmVCZWVuQ2FsbGVkKCk7XG4gICAgICBleHBlY3QobW9ja0R5bmFtb0NsaWVudC5zZW5kKS50b0hhdmVCZWVuQ2FsbGVkKCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHRocm93IGVycm9yIGlmIHByaW1hcnkgUkRTIHdyaXRlIGZhaWxzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgdXNlckRhdGEgPSB7XG4gICAgICAgIGVtYWlsOiAndXNlckBleGFtcGxlLmNvbScsXG4gICAgICAgIGZpcnN0TmFtZTogJ0pvaG4nLFxuICAgICAgICBsYXN0TmFtZTogJ0RvZScsXG4gICAgICAgIHJvbGU6ICd0aGVyYXBpc3QnLFxuICAgICAgfTtcblxuICAgICAgbW9ja1ByaXNtYS51c2VyLmNyZWF0ZS5tb2NrUmVqZWN0ZWRWYWx1ZShuZXcgRXJyb3IoJ1JEUyBlcnJvcicpKTtcblxuICAgICAgYXdhaXQgZXhwZWN0KFxuICAgICAgICBkdWFsV3JpdGVTZXJ2aWNlLndyaXRlVXNlcigndXNlci0xJywgdXNlckRhdGEsICd1c2VyJylcbiAgICAgICkucmVqZWN0cy50b1Rocm93KCdSRFMgZXJyb3InKTtcblxuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEudXNlci5jcmVhdGUpLnRvSGF2ZUJlZW5DYWxsZWQoKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgc3VwcG9ydCBkaWZmZXJlbnQgZW50aXR5IHR5cGVzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgdXNlckRhdGEgPSB7IG5hbWU6ICdUZXN0JyB9O1xuICAgICAgY29uc3QgbW9ja1Jlc3VsdCA9IHsgaWQ6IDEsIC4uLnVzZXJEYXRhIH07XG5cbiAgICAgIG1vY2tQcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5jcmVhdGUubW9ja1Jlc29sdmVkVmFsdWUobW9ja1Jlc3VsdCk7XG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQubW9ja1Jlc29sdmVkVmFsdWUoe30pO1xuXG4gICAgICBhd2FpdCBkdWFsV3JpdGVTZXJ2aWNlLndyaXRlVXNlcigndXNlci0xJywgdXNlckRhdGEsICd0aGVyYXBpc3QtcHJvZmlsZScpO1xuXG4gICAgICBleHBlY3QobW9ja1ByaXNtYS50aGVyYXBpc3RQcm9maWxlLmNyZWF0ZSkudG9IYXZlQmVlbkNhbGxlZCgpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnd3JpdGVVc2VyIC0gRHluYW1vREIgcHJpbWFyeScsICgpID0+IHtcbiAgICBiZWZvcmVFYWNoKCgpID0+IHtcbiAgICAgIG1vY2tGZWF0dXJlRmxhZ1NlcnZpY2UuaXNFbmFibGVkLm1vY2tSZXR1cm5WYWx1ZShmYWxzZSk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHdyaXRlIHRvIER5bmFtb0RCIGZpcnN0IHdoZW4gZmxhZyBpcyBkaXNhYmxlZCcsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IHVzZXJEYXRhID0ge1xuICAgICAgICBlbWFpbDogJ3VzZXJAZXhhbXBsZS5jb20nLFxuICAgICAgICBmaXJzdE5hbWU6ICdKb2huJyxcbiAgICAgICAgbGFzdE5hbWU6ICdEb2UnLFxuICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgIH07XG5cbiAgICAgIG1vY2tEeW5hbW9DbGllbnQuc2VuZC5tb2NrUmVzb2x2ZWRWYWx1ZSh7fSk7XG4gICAgICBtb2NrUHJpc21hLnVzZXIuY3JlYXRlLm1vY2tSZXNvbHZlZFZhbHVlKHt9KTtcblxuICAgICAgYXdhaXQgZHVhbFdyaXRlU2VydmljZS53cml0ZVVzZXIoJ3VzZXItMScsIHVzZXJEYXRhLCAndXNlcicpO1xuXG4gICAgICBleHBlY3QobW9ja0R5bmFtb0NsaWVudC5zZW5kKS50b0hhdmVCZWVuQ2FsbGVkKCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGF0dGVtcHQgc2Vjb25kYXJ5IHdyaXRlIHRvIFJEUyBldmVuIGlmIGl0IGZhaWxzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgdXNlckRhdGEgPSB7XG4gICAgICAgIGVtYWlsOiAndXNlckBleGFtcGxlLmNvbScsXG4gICAgICAgIGZpcnN0TmFtZTogJ0pvaG4nLFxuICAgICAgICBsYXN0TmFtZTogJ0RvZScsXG4gICAgICAgIHJvbGU6ICd0aGVyYXBpc3QnLFxuICAgICAgfTtcblxuICAgICAgbW9ja0R5bmFtb0NsaWVudC5zZW5kLm1vY2tSZXNvbHZlZFZhbHVlKHt9KTtcbiAgICAgIG1vY2tQcmlzbWEudXNlci5jcmVhdGUubW9ja1JlamVjdGVkVmFsdWUobmV3IEVycm9yKCdSRFMgZXJyb3InKSk7XG5cbiAgICAgIGF3YWl0IGR1YWxXcml0ZVNlcnZpY2Uud3JpdGVVc2VyKCd1c2VyLTEnLCB1c2VyRGF0YSwgJ3VzZXInKTtcblxuICAgICAgZXhwZWN0KG1vY2tEeW5hbW9DbGllbnQuc2VuZCkudG9IYXZlQmVlbkNhbGxlZCgpO1xuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEudXNlci5jcmVhdGUpLnRvSGF2ZUJlZW5DYWxsZWQoKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgdGhyb3cgZXJyb3IgaWYgcHJpbWFyeSBEeW5hbW9EQiB3cml0ZSBmYWlscycsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IHVzZXJEYXRhID0ge1xuICAgICAgICBlbWFpbDogJ3VzZXJAZXhhbXBsZS5jb20nLFxuICAgICAgICBmaXJzdE5hbWU6ICdKb2huJyxcbiAgICAgICAgbGFzdE5hbWU6ICdEb2UnLFxuICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgIH07XG5cbiAgICAgIG1vY2tEeW5hbW9DbGllbnQuc2VuZC5tb2NrUmVqZWN0ZWRWYWx1ZShuZXcgRXJyb3IoJ0R5bmFtb0RCIGVycm9yJykpO1xuXG4gICAgICBhd2FpdCBleHBlY3QoXG4gICAgICAgIGR1YWxXcml0ZVNlcnZpY2Uud3JpdGVVc2VyKCd1c2VyLTEnLCB1c2VyRGF0YSwgJ3VzZXInKVxuICAgICAgKS5yZWplY3RzLnRvVGhyb3coJ0R5bmFtb0RCIGVycm9yJyk7XG5cbiAgICAgIGV4cGVjdChtb2NrRHluYW1vQ2xpZW50LnNlbmQpLnRvSGF2ZUJlZW5DYWxsZWQoKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ3JlYWRVc2VyJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgcmVhZCBmcm9tIFJEUyB3aGVuIGZsYWcgaXMgZW5hYmxlZCcsIGFzeW5jICgpID0+IHtcbiAgICAgIG1vY2tGZWF0dXJlRmxhZ1NlcnZpY2UuaXNFbmFibGVkLm1vY2tSZXR1cm5WYWx1ZSh0cnVlKTtcblxuICAgICAgY29uc3QgbW9ja1VzZXIgPSB7XG4gICAgICAgIGlkOiAxLFxuICAgICAgICBlbWFpbDogJ3VzZXJAZXhhbXBsZS5jb20nLFxuICAgICAgICBmaXJzdE5hbWU6ICdKb2huJyxcbiAgICAgICAgbGFzdE5hbWU6ICdEb2UnLFxuICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgIH07XG5cbiAgICAgIG1vY2tQcmlzbWEudXNlci5maW5kVW5pcXVlLm1vY2tSZXNvbHZlZFZhbHVlKG1vY2tVc2VyKTtcblxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgZHVhbFdyaXRlU2VydmljZS5yZWFkVXNlcignMScsICd1c2VyJyk7XG5cbiAgICAgIGV4cGVjdChyZXN1bHQpLnRvRXF1YWwobW9ja1VzZXIpO1xuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEudXNlci5maW5kVW5pcXVlKS50b0hhdmVCZWVuQ2FsbGVkKCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHJlYWQgZnJvbSBEeW5hbW9EQiB3aGVuIGZsYWcgaXMgZGlzYWJsZWQnLCBhc3luYyAoKSA9PiB7XG4gICAgICBtb2NrRmVhdHVyZUZsYWdTZXJ2aWNlLmlzRW5hYmxlZC5tb2NrUmV0dXJuVmFsdWUoZmFsc2UpO1xuXG4gICAgICBjb25zdCBtb2NrVXNlciA9IHtcbiAgICAgICAgaWQ6ICd1c2VyLTEnLFxuICAgICAgICBlbWFpbDogJ3VzZXJAZXhhbXBsZS5jb20nLFxuICAgICAgICBmaXJzdE5hbWU6ICdKb2huJyxcbiAgICAgICAgbGFzdE5hbWU6ICdEb2UnLFxuICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgIH07XG5cbiAgICAgIG1vY2tEeW5hbW9DbGllbnQuc2VuZC5tb2NrUmVzb2x2ZWRWYWx1ZSh7IEl0ZW06IG1vY2tVc2VyIH0pO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBkdWFsV3JpdGVTZXJ2aWNlLnJlYWRVc2VyKCd1c2VyLTEnLCAndXNlcicpO1xuXG4gICAgICBleHBlY3QocmVzdWx0KS50b0VxdWFsKG1vY2tVc2VyKTtcbiAgICAgIGV4cGVjdChtb2NrRHluYW1vQ2xpZW50LnNlbmQpLnRvSGF2ZUJlZW5DYWxsZWQoKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgcmV0dXJuIG51bGwgaWYgaXRlbSBub3QgZm91bmQgaW4gUkRTJywgYXN5bmMgKCkgPT4ge1xuICAgICAgbW9ja0ZlYXR1cmVGbGFnU2VydmljZS5pc0VuYWJsZWQubW9ja1JldHVyblZhbHVlKHRydWUpO1xuICAgICAgbW9ja1ByaXNtYS51c2VyLmZpbmRVbmlxdWUubW9ja1Jlc29sdmVkVmFsdWUobnVsbCk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGR1YWxXcml0ZVNlcnZpY2UucmVhZFVzZXIoJzk5OScsICd1c2VyJyk7XG5cbiAgICAgIGV4cGVjdChyZXN1bHQpLnRvQmVOdWxsKCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHJldHVybiBudWxsIGlmIGl0ZW0gbm90IGZvdW5kIGluIER5bmFtb0RCJywgYXN5bmMgKCkgPT4ge1xuICAgICAgbW9ja0ZlYXR1cmVGbGFnU2VydmljZS5pc0VuYWJsZWQubW9ja1JldHVyblZhbHVlKGZhbHNlKTtcbiAgICAgIG1vY2tEeW5hbW9DbGllbnQuc2VuZC5tb2NrUmVzb2x2ZWRWYWx1ZSh7fSk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGR1YWxXcml0ZVNlcnZpY2UucmVhZFVzZXIoJ3VzZXItOTk5JywgJ3VzZXInKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdCkudG9CZU51bGwoKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgc3VwcG9ydCBkaWZmZXJlbnQgZW50aXR5IHR5cGVzIGZvciByZWFkaW5nJywgYXN5bmMgKCkgPT4ge1xuICAgICAgbW9ja0ZlYXR1cmVGbGFnU2VydmljZS5pc0VuYWJsZWQubW9ja1JldHVyblZhbHVlKHRydWUpO1xuXG4gICAgICBjb25zdCBtb2NrUHJvZmlsZSA9IHsgaWQ6IDEsIHVzZXJJZDogMSB9O1xuICAgICAgbW9ja1ByaXNtYS50aGVyYXBpc3RQcm9maWxlLmZpbmRVbmlxdWUubW9ja1Jlc29sdmVkVmFsdWUobW9ja1Byb2ZpbGUpO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBkdWFsV3JpdGVTZXJ2aWNlLnJlYWRVc2VyKCcxJywgJ3RoZXJhcGlzdC1wcm9maWxlJyk7XG5cbiAgICAgIGV4cGVjdChyZXN1bHQpLnRvRXF1YWwobW9ja1Byb2ZpbGUpO1xuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEudGhlcmFwaXN0UHJvZmlsZS5maW5kVW5pcXVlKS50b0hhdmVCZWVuQ2FsbGVkKCk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdkYXRhIHRyYW5zZm9ybWF0aW9uJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgdHJhbnNmb3JtIHVzZXIgZGF0YSB0byBQcmlzbWEgZm9ybWF0JywgYXN5bmMgKCkgPT4ge1xuICAgICAgbW9ja0ZlYXR1cmVGbGFnU2VydmljZS5pc0VuYWJsZWQubW9ja1JldHVyblZhbHVlKHRydWUpO1xuXG4gICAgICBjb25zdCB1c2VyRGF0YSA9IHtcbiAgICAgICAgZW1haWw6ICd1c2VyQGV4YW1wbGUuY29tJyxcbiAgICAgICAgZmlyc3ROYW1lOiAnSm9obicsXG4gICAgICAgIGxhc3ROYW1lOiAnRG9lJyxcbiAgICAgICAgcm9sZTogJ3RoZXJhcGlzdCcsXG4gICAgICB9O1xuXG4gICAgICBtb2NrUHJpc21hLnVzZXIuY3JlYXRlLm1vY2tSZXNvbHZlZFZhbHVlKHtcbiAgICAgICAgaWQ6IDEsXG4gICAgICAgIC4uLnVzZXJEYXRhLFxuICAgICAgICBpc0FjdGl2ZTogdHJ1ZSxcbiAgICAgIH0pO1xuICAgICAgbW9ja0R5bmFtb0NsaWVudC5zZW5kLm1vY2tSZXNvbHZlZFZhbHVlKHt9KTtcblxuICAgICAgYXdhaXQgZHVhbFdyaXRlU2VydmljZS53cml0ZVVzZXIoJ3VzZXItMScsIHVzZXJEYXRhLCAndXNlcicpO1xuXG4gICAgICBleHBlY3QobW9ja1ByaXNtYS51c2VyLmNyZWF0ZSkudG9IYXZlQmVlbkNhbGxlZFdpdGgoXG4gICAgICAgIGV4cGVjdC5vYmplY3RDb250YWluaW5nKHtcbiAgICAgICAgICBkYXRhOiBleHBlY3Qub2JqZWN0Q29udGFpbmluZyh7XG4gICAgICAgICAgICBlbWFpbDogdXNlckRhdGEuZW1haWwsXG4gICAgICAgICAgICBmaXJzdE5hbWU6IHVzZXJEYXRhLmZpcnN0TmFtZSxcbiAgICAgICAgICAgIGxhc3ROYW1lOiB1c2VyRGF0YS5sYXN0TmFtZSxcbiAgICAgICAgICAgIHJvbGU6IHVzZXJEYXRhLnJvbGUsXG4gICAgICAgICAgfSksXG4gICAgICAgIH0pXG4gICAgICApO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBoYW5kbGUgbWlzc2luZyBvcHRpb25hbCBmaWVsZHMgaW4gdHJhbnNmb3JtYXRpb24nLCBhc3luYyAoKSA9PiB7XG4gICAgICBtb2NrRmVhdHVyZUZsYWdTZXJ2aWNlLmlzRW5hYmxlZC5tb2NrUmV0dXJuVmFsdWUodHJ1ZSk7XG5cbiAgICAgIGNvbnN0IHVzZXJEYXRhID0ge1xuICAgICAgICBlbWFpbDogJ3VzZXJAZXhhbXBsZS5jb20nLFxuICAgICAgfTtcblxuICAgICAgbW9ja1ByaXNtYS51c2VyLmNyZWF0ZS5tb2NrUmVzb2x2ZWRWYWx1ZSh7XG4gICAgICAgIGlkOiAxLFxuICAgICAgICBlbWFpbDogdXNlckRhdGEuZW1haWwsXG4gICAgICAgIGZpcnN0TmFtZTogJycsXG4gICAgICAgIGxhc3ROYW1lOiAnJyxcbiAgICAgICAgcm9sZTogJ2NsaWVudCcsXG4gICAgICAgIGlzQWN0aXZlOiB0cnVlLFxuICAgICAgfSk7XG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQubW9ja1Jlc29sdmVkVmFsdWUoe30pO1xuXG4gICAgICBhd2FpdCBkdWFsV3JpdGVTZXJ2aWNlLndyaXRlVXNlcigndXNlci0xJywgdXNlckRhdGEsICd1c2VyJyk7XG5cbiAgICAgIGV4cGVjdChtb2NrUHJpc21hLnVzZXIuY3JlYXRlKS50b0hhdmVCZWVuQ2FsbGVkKCk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdjb25zaXN0ZW5jeSB2YWxpZGF0aW9uJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgd3JpdGUgdG8gYm90aCBzeXN0ZW1zIGZvciBjb25zaXN0ZW5jeSBkdXJpbmcgUkRTIHByaW1hcnknLCBhc3luYyAoKSA9PiB7XG4gICAgICBtb2NrRmVhdHVyZUZsYWdTZXJ2aWNlLmlzRW5hYmxlZC5tb2NrUmV0dXJuVmFsdWUodHJ1ZSk7XG5cbiAgICAgIGNvbnN0IHVzZXJEYXRhID0ge1xuICAgICAgICBlbWFpbDogJ3VzZXJAZXhhbXBsZS5jb20nLFxuICAgICAgICBmaXJzdE5hbWU6ICdKb2huJyxcbiAgICAgICAgbGFzdE5hbWU6ICdEb2UnLFxuICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgIH07XG5cbiAgICAgIG1vY2tQcmlzbWEudXNlci5jcmVhdGUubW9ja1Jlc29sdmVkVmFsdWUoe1xuICAgICAgICBpZDogMSxcbiAgICAgICAgLi4udXNlckRhdGEsXG4gICAgICAgIGlzQWN0aXZlOiB0cnVlLFxuICAgICAgfSk7XG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQubW9ja1Jlc29sdmVkVmFsdWUoe30pO1xuXG4gICAgICBhd2FpdCBkdWFsV3JpdGVTZXJ2aWNlLndyaXRlVXNlcigndXNlci0xJywgdXNlckRhdGEsICd1c2VyJyk7XG5cbiAgICAgIC8vIEJvdGggc3lzdGVtcyBzaG91bGQgYmUgd3JpdHRlbiB0b1xuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEudXNlci5jcmVhdGUpLnRvSGF2ZUJlZW5DYWxsZWQoKTtcbiAgICAgIGV4cGVjdChtb2NrRHluYW1vQ2xpZW50LnNlbmQpLnRvSGF2ZUJlZW5DYWxsZWQoKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgd3JpdGUgdG8gYm90aCBzeXN0ZW1zIGZvciBjb25zaXN0ZW5jeSBkdXJpbmcgRHluYW1vREIgcHJpbWFyeScsIGFzeW5jICgpID0+IHtcbiAgICAgIG1vY2tGZWF0dXJlRmxhZ1NlcnZpY2UuaXNFbmFibGVkLm1vY2tSZXR1cm5WYWx1ZShmYWxzZSk7XG5cbiAgICAgIGNvbnN0IHVzZXJEYXRhID0ge1xuICAgICAgICBlbWFpbDogJ3VzZXJAZXhhbXBsZS5jb20nLFxuICAgICAgICBmaXJzdE5hbWU6ICdKb2huJyxcbiAgICAgICAgbGFzdE5hbWU6ICdEb2UnLFxuICAgICAgICByb2xlOiAndGhlcmFwaXN0JyxcbiAgICAgIH07XG5cbiAgICAgIG1vY2tEeW5hbW9DbGllbnQuc2VuZC5tb2NrUmVzb2x2ZWRWYWx1ZSh7fSk7XG4gICAgICBtb2NrUHJpc21hLnVzZXIuY3JlYXRlLm1vY2tSZXNvbHZlZFZhbHVlKHtcbiAgICAgICAgaWQ6IDEsXG4gICAgICAgIC4uLnVzZXJEYXRhLFxuICAgICAgICBpc0FjdGl2ZTogdHJ1ZSxcbiAgICAgIH0pO1xuXG4gICAgICBhd2FpdCBkdWFsV3JpdGVTZXJ2aWNlLndyaXRlVXNlcigndXNlci0xJywgdXNlckRhdGEsICd1c2VyJyk7XG5cbiAgICAgIC8vIEJvdGggc3lzdGVtcyBzaG91bGQgYmUgd3JpdHRlbiB0b1xuICAgICAgZXhwZWN0KG1vY2tEeW5hbW9DbGllbnQuc2VuZCkudG9IYXZlQmVlbkNhbGxlZCgpO1xuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEudXNlci5jcmVhdGUpLnRvSGF2ZUJlZW5DYWxsZWQoKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgY29udGludWUgd2l0aCBwcmltYXJ5IHdyaXRlIGV2ZW4gaWYgc2Vjb25kYXJ5IHdyaXRlIGZhaWxzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgbW9ja0ZlYXR1cmVGbGFnU2VydmljZS5pc0VuYWJsZWQubW9ja1JldHVyblZhbHVlKHRydWUpO1xuXG4gICAgICBjb25zdCB1c2VyRGF0YSA9IHtcbiAgICAgICAgZW1haWw6ICd1c2VyQGV4YW1wbGUuY29tJyxcbiAgICAgICAgZmlyc3ROYW1lOiAnSm9obicsXG4gICAgICAgIGxhc3ROYW1lOiAnRG9lJyxcbiAgICAgICAgcm9sZTogJ3RoZXJhcGlzdCcsXG4gICAgICB9O1xuXG4gICAgICBjb25zdCBtb2NrUmRzUmVzdWx0ID0ge1xuICAgICAgICBpZDogMSxcbiAgICAgICAgLi4udXNlckRhdGEsXG4gICAgICAgIGlzQWN0aXZlOiB0cnVlLFxuICAgICAgfTtcblxuICAgICAgbW9ja1ByaXNtYS51c2VyLmNyZWF0ZS5tb2NrUmVzb2x2ZWRWYWx1ZShtb2NrUmRzUmVzdWx0KTtcbiAgICAgIG1vY2tEeW5hbW9DbGllbnQuc2VuZC5tb2NrUmVqZWN0ZWRWYWx1ZShuZXcgRXJyb3IoJ0R5bmFtb0RCIGVycm9yJykpO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBkdWFsV3JpdGVTZXJ2aWNlLndyaXRlVXNlcigndXNlci0xJywgdXNlckRhdGEsICd1c2VyJyk7XG5cbiAgICAgIC8vIFByaW1hcnkgd3JpdGUgc2hvdWxkIHN1Y2NlZWQgZXZlbiB0aG91Z2ggc2Vjb25kYXJ5IGZhaWxlZFxuICAgICAgZXhwZWN0KHJlc3VsdCkudG9FcXVhbChtb2NrUmRzUmVzdWx0KTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ2VudGl0eSB0eXBlIHN1cHBvcnQnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBzdXBwb3J0IHVzZXIgZW50aXR5IHR5cGUnLCBhc3luYyAoKSA9PiB7XG4gICAgICBtb2NrRmVhdHVyZUZsYWdTZXJ2aWNlLmlzRW5hYmxlZC5tb2NrUmV0dXJuVmFsdWUodHJ1ZSk7XG4gICAgICBtb2NrUHJpc21hLnVzZXIuY3JlYXRlLm1vY2tSZXNvbHZlZFZhbHVlKHsgaWQ6IDEgfSk7XG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQubW9ja1Jlc29sdmVkVmFsdWUoe30pO1xuXG4gICAgICBhd2FpdCBkdWFsV3JpdGVTZXJ2aWNlLndyaXRlVXNlcigndXNlci0xJywge30sICd1c2VyJyk7XG5cbiAgICAgIGV4cGVjdChtb2NrUHJpc21hLnVzZXIuY3JlYXRlKS50b0hhdmVCZWVuQ2FsbGVkKCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHN1cHBvcnQgdGhlcmFwaXN0LXByb2ZpbGUgZW50aXR5IHR5cGUnLCBhc3luYyAoKSA9PiB7XG4gICAgICBtb2NrRmVhdHVyZUZsYWdTZXJ2aWNlLmlzRW5hYmxlZC5tb2NrUmV0dXJuVmFsdWUodHJ1ZSk7XG4gICAgICBtb2NrUHJpc21hLnRoZXJhcGlzdFByb2ZpbGUuY3JlYXRlLm1vY2tSZXNvbHZlZFZhbHVlKHsgaWQ6IDEgfSk7XG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQubW9ja1Jlc29sdmVkVmFsdWUoe30pO1xuXG4gICAgICBhd2FpdCBkdWFsV3JpdGVTZXJ2aWNlLndyaXRlVXNlcigncHJvZmlsZS0xJywge30sICd0aGVyYXBpc3QtcHJvZmlsZScpO1xuXG4gICAgICBleHBlY3QobW9ja1ByaXNtYS50aGVyYXBpc3RQcm9maWxlLmNyZWF0ZSkudG9IYXZlQmVlbkNhbGxlZCgpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBzdXBwb3J0IGNsaWVudC1wcm9maWxlIGVudGl0eSB0eXBlJywgYXN5bmMgKCkgPT4ge1xuICAgICAgbW9ja0ZlYXR1cmVGbGFnU2VydmljZS5pc0VuYWJsZWQubW9ja1JldHVyblZhbHVlKHRydWUpO1xuICAgICAgbW9ja1ByaXNtYS5jbGllbnRQcm9maWxlLmNyZWF0ZS5tb2NrUmVzb2x2ZWRWYWx1ZSh7IGlkOiAxIH0pO1xuICAgICAgbW9ja0R5bmFtb0NsaWVudC5zZW5kLm1vY2tSZXNvbHZlZFZhbHVlKHt9KTtcblxuICAgICAgYXdhaXQgZHVhbFdyaXRlU2VydmljZS53cml0ZVVzZXIoJ3Byb2ZpbGUtMScsIHt9LCAnY2xpZW50LXByb2ZpbGUnKTtcblxuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEuY2xpZW50UHJvZmlsZS5jcmVhdGUpLnRvSGF2ZUJlZW5DYWxsZWQoKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgc3VwcG9ydCBhcHBvaW50bWVudCBlbnRpdHkgdHlwZScsIGFzeW5jICgpID0+IHtcbiAgICAgIG1vY2tGZWF0dXJlRmxhZ1NlcnZpY2UuaXNFbmFibGVkLm1vY2tSZXR1cm5WYWx1ZSh0cnVlKTtcbiAgICAgIG1vY2tQcmlzbWEuYXBwb2ludG1lbnQuY3JlYXRlLm1vY2tSZXNvbHZlZFZhbHVlKHsgaWQ6IDEgfSk7XG4gICAgICBtb2NrRHluYW1vQ2xpZW50LnNlbmQubW9ja1Jlc29sdmVkVmFsdWUoe30pO1xuXG4gICAgICBhd2FpdCBkdWFsV3JpdGVTZXJ2aWNlLndyaXRlVXNlcignYXB0LTEnLCB7fSwgJ2FwcG9pbnRtZW50Jyk7XG5cbiAgICAgIGV4cGVjdChtb2NrUHJpc21hLmFwcG9pbnRtZW50LmNyZWF0ZSkudG9IYXZlQmVlbkNhbGxlZCgpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBzdXBwb3J0IGNsaW5pY2FsLW5vdGUgZW50aXR5IHR5cGUnLCBhc3luYyAoKSA9PiB7XG4gICAgICBtb2NrRmVhdHVyZUZsYWdTZXJ2aWNlLmlzRW5hYmxlZC5tb2NrUmV0dXJuVmFsdWUodHJ1ZSk7XG4gICAgICBtb2NrUHJpc21hLmNsaW5pY2FsTm90ZS5jcmVhdGUubW9ja1Jlc29sdmVkVmFsdWUoeyBpZDogMSB9KTtcbiAgICAgIG1vY2tEeW5hbW9DbGllbnQuc2VuZC5tb2NrUmVzb2x2ZWRWYWx1ZSh7fSk7XG5cbiAgICAgIGF3YWl0IGR1YWxXcml0ZVNlcnZpY2Uud3JpdGVVc2VyKCdub3RlLTEnLCB7fSwgJ2NsaW5pY2FsLW5vdGUnKTtcblxuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEuY2xpbmljYWxOb3RlLmNyZWF0ZSkudG9IYXZlQmVlbkNhbGxlZCgpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCB0aHJvdyBlcnJvciBmb3IgdW5rbm93biBlbnRpdHkgdHlwZScsIGFzeW5jICgpID0+IHtcbiAgICAgIG1vY2tGZWF0dXJlRmxhZ1NlcnZpY2UuaXNFbmFibGVkLm1vY2tSZXR1cm5WYWx1ZSh0cnVlKTtcblxuICAgICAgYXdhaXQgZXhwZWN0KFxuICAgICAgICBkdWFsV3JpdGVTZXJ2aWNlLndyaXRlVXNlcignaWQtMScsIHt9LCAndW5rbm93bi1lbnRpdHknKVxuICAgICAgKS5yZWplY3RzLnRvVGhyb3coJ1Vua25vd24gZW50aXR5IHR5cGUnKTtcbiAgICB9KTtcbiAgfSk7XG59KTtcbiJdfQ==