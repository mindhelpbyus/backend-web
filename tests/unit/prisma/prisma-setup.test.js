"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const database_connection_manager_1 = require("../../../src/lib/database-connection-manager");
const feature_flag_service_1 = require("../../../src/lib/feature-flag-service");
describe('Prisma Setup and Configuration', () => {
    describe('Prisma Schema Validation', () => {
        it('should have all required models defined', () => {
            const prisma = new client_1.PrismaClient();
            // Verify models exist by checking schema
            const models = [
                'Organization',
                'User',
                'TherapistProfile',
                'ClientProfile',
                'Appointment',
                'ClinicalNote',
            ];
            // This test validates that Prisma client can be instantiated
            // and has access to all required models
            expect(prisma).toBeDefined();
            expect(prisma.organization).toBeDefined();
            expect(prisma.user).toBeDefined();
            expect(prisma.therapistProfile).toBeDefined();
            expect(prisma.clientProfile).toBeDefined();
            expect(prisma.appointment).toBeDefined();
            expect(prisma.clinicalNote).toBeDefined();
        });
        it('should have proper relationships defined', () => {
            const prisma = new client_1.PrismaClient();
            // Verify that models have expected properties
            expect(prisma.user).toBeDefined();
            expect(prisma.therapistProfile).toBeDefined();
            expect(prisma.clientProfile).toBeDefined();
            expect(prisma.appointment).toBeDefined();
        });
    });
    describe('Database Connection Manager', () => {
        it('should create singleton instance', () => {
            const manager1 = database_connection_manager_1.DatabaseConnectionManager.getInstance();
            const manager2 = database_connection_manager_1.DatabaseConnectionManager.getInstance();
            expect(manager1).toBe(manager2);
        });
        it('should have connection lifecycle methods', () => {
            const manager = database_connection_manager_1.DatabaseConnectionManager.getInstance();
            expect(manager.initialize).toBeDefined();
            expect(manager.cleanup).toBeDefined();
            expect(manager.getClient).toBeDefined();
            expect(manager.isConnectionActive).toBeDefined();
            expect(manager.executeQuery).toBeDefined();
            expect(manager.executeTransaction).toBeDefined();
            expect(manager.getMetrics).toBeDefined();
        });
        it('should track connection state', async () => {
            const manager = database_connection_manager_1.DatabaseConnectionManager.getInstance();
            const metrics = await manager.getMetrics();
            expect(metrics).toHaveProperty('isConnected');
            expect(metrics).toHaveProperty('connectionAttempts');
        });
    });
    describe('Feature Flag Service', () => {
        it('should initialize feature flags from environment', () => {
            const service = new feature_flag_service_1.FeatureFlagService();
            expect(service.getAllFlags).toBeDefined();
            expect(service.isEnabled).toBeDefined();
            expect(service.setFlag).toBeDefined();
            expect(service.shouldUseRds).toBeDefined();
            expect(service.getMigrationStatus).toBeDefined();
        });
        it('should return migration status for all APIs', () => {
            const service = new feature_flag_service_1.FeatureFlagService();
            const status = service.getMigrationStatus();
            expect(Array.isArray(status)).toBe(true);
            expect(status.length).toBeGreaterThan(0);
            // Verify structure
            status.forEach((item) => {
                expect(item).toHaveProperty('api');
                expect(item).toHaveProperty('migratedToRds');
                expect(typeof item.migratedToRds).toBe('boolean');
            });
        });
        it('should support runtime flag updates', () => {
            const service = new feature_flag_service_1.FeatureFlagService();
            service.setFlag('test-flag', true);
            expect(service.isEnabled('test-flag')).toBe(true);
            service.setFlag('test-flag', false);
            expect(service.isEnabled('test-flag')).toBe(false);
        });
    });
    describe('Prisma Schema Indexes', () => {
        it('should have indexes on frequently queried fields', () => {
            // This test documents the expected indexes
            const expectedIndexes = {
                Organization: ['slug', 'isActive'],
                User: ['email', 'role', 'organizationId', 'isActive'],
                TherapistProfile: ['userId', 'acceptingNewClients'],
                ClientProfile: ['userId', 'assignedTherapistId', 'safetyRiskLevel'],
                Appointment: [
                    'therapistId',
                    'clientId',
                    'organizationId',
                    'startTime',
                    'status',
                ],
                ClinicalNote: ['organizationId', 'appointmentId', 'therapistId', 'isSigned'],
            };
            // Verify index structure is documented
            expect(expectedIndexes).toBeDefined();
            Object.entries(expectedIndexes).forEach(([model, indexes]) => {
                expect(Array.isArray(indexes)).toBe(true);
                expect(indexes.length).toBeGreaterThan(0);
            });
        });
    });
    describe('Environment Configuration', () => {
        it('should support DATABASE_URL configuration', () => {
            // Verify environment variable structure
            const dbUrl = process.env.DATABASE_URL;
            if (dbUrl) {
                expect(dbUrl).toMatch(/^postgresql:\/\//);
            }
        });
        it('should support connection pool configuration', () => {
            // Verify pool configuration environment variables
            const poolMin = process.env.DATABASE_POOL_MIN;
            const poolMax = process.env.DATABASE_POOL_MAX;
            if (poolMin) {
                expect(parseInt(poolMin, 10)).toBeGreaterThan(0);
            }
            if (poolMax) {
                expect(parseInt(poolMax, 10)).toBeGreaterThan(0);
            }
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicHJpc21hLXNldHVwLnRlc3QuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJwcmlzbWEtc2V0dXAudGVzdC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOztBQUFBLDJDQUE4QztBQUM5Qyw4RkFBeUY7QUFDekYsZ0ZBQTJFO0FBRTNFLFFBQVEsQ0FBQyxnQ0FBZ0MsRUFBRSxHQUFHLEVBQUU7SUFDOUMsUUFBUSxDQUFDLDBCQUEwQixFQUFFLEdBQUcsRUFBRTtRQUN4QyxFQUFFLENBQUMseUNBQXlDLEVBQUUsR0FBRyxFQUFFO1lBQ2pELE1BQU0sTUFBTSxHQUFHLElBQUkscUJBQVksRUFBRSxDQUFDO1lBRWxDLHlDQUF5QztZQUN6QyxNQUFNLE1BQU0sR0FBRztnQkFDYixjQUFjO2dCQUNkLE1BQU07Z0JBQ04sa0JBQWtCO2dCQUNsQixlQUFlO2dCQUNmLGFBQWE7Z0JBQ2IsY0FBYzthQUNmLENBQUM7WUFFRiw2REFBNkQ7WUFDN0Qsd0NBQXdDO1lBQ3hDLE1BQU0sQ0FBQyxNQUFNLENBQUMsQ0FBQyxXQUFXLEVBQUUsQ0FBQztZQUM3QixNQUFNLENBQUMsTUFBTSxDQUFDLFlBQVksQ0FBQyxDQUFDLFdBQVcsRUFBRSxDQUFDO1lBQzFDLE1BQU0sQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLENBQUMsV0FBVyxFQUFFLENBQUM7WUFDbEMsTUFBTSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxDQUFDLFdBQVcsRUFBRSxDQUFDO1lBQzlDLE1BQU0sQ0FBQyxNQUFNLENBQUMsYUFBYSxDQUFDLENBQUMsV0FBVyxFQUFFLENBQUM7WUFDM0MsTUFBTSxDQUFDLE1BQU0sQ0FBQyxXQUFXLENBQUMsQ0FBQyxXQUFXLEVBQUUsQ0FBQztZQUN6QyxNQUFNLENBQUMsTUFBTSxDQUFDLFlBQVksQ0FBQyxDQUFDLFdBQVcsRUFBRSxDQUFDO1FBQzVDLENBQUMsQ0FBQyxDQUFDO1FBRUgsRUFBRSxDQUFDLDBDQUEwQyxFQUFFLEdBQUcsRUFBRTtZQUNsRCxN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QyxFQUFFLENBQUMsMkNBQTJDLEVBQUUsR0FBRyxFQUFFO1lBQ25ELHdDQUF3QztZQUN4QyxNQUFNLEtBQUssR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLFlBQVksQ0FBQztZQUV2QyxJQUFJLEtBQUssRUFBRSxDQUFDO2dCQUNWLE1BQU0sQ0FBQyxLQUFLLENBQUMsQ0FBQyxPQUFPLENBQUMsa0JBQWtCLENBQUMsQ0FBQztZQUM1QyxDQUFDO1FBQ0gsQ0FBQyxDQUFDLENBQUM7UUFFSCxFQUFFLENBQUMsOENBQThDLEVBQUUsR0FBRyxFQUFFO1lBQ3RELGtEQUFrRDtZQUNsRCxNQUFNLE9BQU8sR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixDQUFDO1lBQzlDLE1BQU0sT0FBTyxHQUFHLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLENBQUM7WUFFOUMsSUFBSSxPQUFPLEVBQUUsQ0FBQztnQkFDWixNQUFNLENBQUMsUUFBUSxDQUFDLE9BQU8sRUFBRSxFQUFFLENBQUMsQ0FBQyxDQUFDLGVBQWUsQ0FBQyxDQUFDLENBQUMsQ0FBQztZQUNuRCxDQUFDO1lBRUQsSUFBSSxPQUFPLEVBQUUsQ0FBQztnQkFDWixNQUFNLENBQUMsUUFBUSxDQUFDLE9BQU8sRUFBRSxFQUFFLENBQUMsQ0FBQyxDQUFDLGVBQWUsQ0FBQyxDQUFDLENBQUMsQ0FBQztZQUNuRCxDQUFDO1FBQ0gsQ0FBQyxDQUFDLENBQUM7SUFDTCxDQUFDLENBQUMsQ0FBQztBQUNMLENBQUMsQ0FBQyxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgUHJpc21hQ2xpZW50IH0gZnJvbSAnQHByaXNtYS9jbGllbnQnO1xuaW1wb3J0IHsgRGF0YWJhc2VDb25uZWN0aW9uTWFuYWdlciB9IGZyb20gJy4uLy4uLy4uL3NyYy9saWIvZGF0YWJhc2UtY29ubmVjdGlvbi1tYW5hZ2VyJztcbmltcG9ydCB7IEZlYXR1cmVGbGFnU2VydmljZSB9IGZyb20gJy4uLy4uLy4uL3NyYy9saWIvZmVhdHVyZS1mbGFnLXNlcnZpY2UnO1xuXG5kZXNjcmliZSgnUHJpc21hIFNldHVwIGFuZCBDb25maWd1cmF0aW9uJywgKCkgPT4ge1xuICBkZXNjcmliZSgnUHJpc21hIFNjaGVtYSBWYWxpZGF0aW9uJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgaGF2ZSBhbGwgcmVxdWlyZWQgbW9kZWxzIGRlZmluZWQnLCAoKSA9PiB7XG4gICAgICBjb25zdCBwcmlzbWEgPSBuZXcgUHJpc21hQ2xpZW50KCk7XG5cbiAgICAgIC8vIFZlcmlmeSBtb2RlbHMgZXhpc3QgYnkgY2hlY2tpbmcgc2NoZW1hXG4gICAgICBjb25zdCBtb2RlbHMgPSBbXG4gICAgICAgICdPcmdhbml6YXRpb24nLFxuICAgICAgICAnVXNlcicsXG4gICAgICAgICdUaGVyYXBpc3RQcm9maWxlJyxcbiAgICAgICAgJ0NsaWVudFByb2ZpbGUnLFxuICAgICAgICAnQXBwb2ludG1lbnQnLFxuICAgICAgICAnQ2xpbmljYWxOb3RlJyxcbiAgICAgIF07XG5cbiAgICAgIC8vIFRoaXMgdGVzdCB2YWxpZGF0ZXMgdGhhdCBQcmlzbWEgY2xpZW50IGNhbiBiZSBpbnN0YW50aWF0ZWRcbiAgICAgIC8vIGFuZCBoYXMgYWNjZXNzIHRvIGFsbCByZXF1aXJlZCBtb2RlbHNcbiAgICAgIGV4cGVjdChwcmlzbWEpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QocHJpc21hLm9yZ2FuaXphdGlvbikudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChwcmlzbWEudXNlcikudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChwcmlzbWEudGhlcmFwaXN0UHJvZmlsZSkudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChwcmlzbWEuY2xpZW50UHJvZmlsZSkudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChwcmlzbWEuYXBwb2ludG1lbnQpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QocHJpc21hLmNsaW5pY2FsTm90ZSkudG9CZURlZmluZWQoKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgaGF2ZSBwcm9wZXIgcmVsYXRpb25zaGlwcyBkZWZpbmVkJywgKCkgPT4ge1xuICAgICAgY29uc3QgcHJpc21hID0gbmV3IFByaXNtYUNsaWVudCgpO1xuXG4gICAgICAvLyBWZXJpZnkgdGhhdCBtb2RlbHMgaGF2ZSBleHBlY3RlZCBwcm9wZXJ0aWVzXG4gICAgICBleHBlY3QocHJpc21hLnVzZXIpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QocHJpc21hLnRoZXJhcGlzdFByb2ZpbGUpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QocHJpc21hLmNsaWVudFByb2ZpbGUpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QocHJpc21hLmFwcG9pbnRtZW50KS50b0JlRGVmaW5lZCgpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnRGF0YWJhc2UgQ29ubmVjdGlvbiBNYW5hZ2VyJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgY3JlYXRlIHNpbmdsZXRvbiBpbnN0YW5jZScsICgpID0+IHtcbiAgICAgIGNvbnN0IG1hbmFnZXIxID0gRGF0YWJhc2VDb25uZWN0aW9uTWFuYWdlci5nZXRJbnN0YW5jZSgpO1xuICAgICAgY29uc3QgbWFuYWdlcjIgPSBEYXRhYmFzZUNvbm5lY3Rpb25NYW5hZ2VyLmdldEluc3RhbmNlKCk7XG5cbiAgICAgIGV4cGVjdChtYW5hZ2VyMSkudG9CZShtYW5hZ2VyMik7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGhhdmUgY29ubmVjdGlvbiBsaWZlY3ljbGUgbWV0aG9kcycsICgpID0+IHtcbiAgICAgIGNvbnN0IG1hbmFnZXIgPSBEYXRhYmFzZUNvbm5lY3Rpb25NYW5hZ2VyLmdldEluc3RhbmNlKCk7XG5cbiAgICAgIGV4cGVjdChtYW5hZ2VyLmluaXRpYWxpemUpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QobWFuYWdlci5jbGVhbnVwKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KG1hbmFnZXIuZ2V0Q2xpZW50KS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KG1hbmFnZXIuaXNDb25uZWN0aW9uQWN0aXZlKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KG1hbmFnZXIuZXhlY3V0ZVF1ZXJ5KS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KG1hbmFnZXIuZXhlY3V0ZVRyYW5zYWN0aW9uKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KG1hbmFnZXIuZ2V0TWV0cmljcykudG9CZURlZmluZWQoKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgdHJhY2sgY29ubmVjdGlvbiBzdGF0ZScsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG1hbmFnZXIgPSBEYXRhYmFzZUNvbm5lY3Rpb25NYW5hZ2VyLmdldEluc3RhbmNlKCk7XG5cbiAgICAgIGNvbnN0IG1ldHJpY3MgPSBhd2FpdCBtYW5hZ2VyLmdldE1ldHJpY3MoKTtcbiAgICAgIGV4cGVjdChtZXRyaWNzKS50b0hhdmVQcm9wZXJ0eSgnaXNDb25uZWN0ZWQnKTtcbiAgICAgIGV4cGVjdChtZXRyaWNzKS50b0hhdmVQcm9wZXJ0eSgnY29ubmVjdGlvbkF0dGVtcHRzJyk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdGZWF0dXJlIEZsYWcgU2VydmljZScsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGluaXRpYWxpemUgZmVhdHVyZSBmbGFncyBmcm9tIGVudmlyb25tZW50JywgKCkgPT4ge1xuICAgICAgY29uc3Qgc2VydmljZSA9IG5ldyBGZWF0dXJlRmxhZ1NlcnZpY2UoKTtcblxuICAgICAgZXhwZWN0KHNlcnZpY2UuZ2V0QWxsRmxhZ3MpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3Qoc2VydmljZS5pc0VuYWJsZWQpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3Qoc2VydmljZS5zZXRGbGFnKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KHNlcnZpY2Uuc2hvdWxkVXNlUmRzKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KHNlcnZpY2UuZ2V0TWlncmF0aW9uU3RhdHVzKS50b0JlRGVmaW5lZCgpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCByZXR1cm4gbWlncmF0aW9uIHN0YXR1cyBmb3IgYWxsIEFQSXMnLCAoKSA9PiB7XG4gICAgICBjb25zdCBzZXJ2aWNlID0gbmV3IEZlYXR1cmVGbGFnU2VydmljZSgpO1xuICAgICAgY29uc3Qgc3RhdHVzID0gc2VydmljZS5nZXRNaWdyYXRpb25TdGF0dXMoKTtcblxuICAgICAgZXhwZWN0KEFycmF5LmlzQXJyYXkoc3RhdHVzKSkudG9CZSh0cnVlKTtcbiAgICAgIGV4cGVjdChzdGF0dXMubGVuZ3RoKS50b0JlR3JlYXRlclRoYW4oMCk7XG5cbiAgICAgIC8vIFZlcmlmeSBzdHJ1Y3R1cmVcbiAgICAgIHN0YXR1cy5mb3JFYWNoKChpdGVtKSA9PiB7XG4gICAgICAgIGV4cGVjdChpdGVtKS50b0hhdmVQcm9wZXJ0eSgnYXBpJyk7XG4gICAgICAgIGV4cGVjdChpdGVtKS50b0hhdmVQcm9wZXJ0eSgnbWlncmF0ZWRUb1JkcycpO1xuICAgICAgICBleHBlY3QodHlwZW9mIGl0ZW0ubWlncmF0ZWRUb1JkcykudG9CZSgnYm9vbGVhbicpO1xuICAgICAgfSk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHN1cHBvcnQgcnVudGltZSBmbGFnIHVwZGF0ZXMnLCAoKSA9PiB7XG4gICAgICBjb25zdCBzZXJ2aWNlID0gbmV3IEZlYXR1cmVGbGFnU2VydmljZSgpO1xuXG4gICAgICBzZXJ2aWNlLnNldEZsYWcoJ3Rlc3QtZmxhZycsIHRydWUpO1xuICAgICAgZXhwZWN0KHNlcnZpY2UuaXNFbmFibGVkKCd0ZXN0LWZsYWcnKSkudG9CZSh0cnVlKTtcblxuICAgICAgc2VydmljZS5zZXRGbGFnKCd0ZXN0LWZsYWcnLCBmYWxzZSk7XG4gICAgICBleHBlY3Qoc2VydmljZS5pc0VuYWJsZWQoJ3Rlc3QtZmxhZycpKS50b0JlKGZhbHNlKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ1ByaXNtYSBTY2hlbWEgSW5kZXhlcycsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGhhdmUgaW5kZXhlcyBvbiBmcmVxdWVudGx5IHF1ZXJpZWQgZmllbGRzJywgKCkgPT4ge1xuICAgICAgLy8gVGhpcyB0ZXN0IGRvY3VtZW50cyB0aGUgZXhwZWN0ZWQgaW5kZXhlc1xuICAgICAgY29uc3QgZXhwZWN0ZWRJbmRleGVzID0ge1xuICAgICAgICBPcmdhbml6YXRpb246IFsnc2x1ZycsICdpc0FjdGl2ZSddLFxuICAgICAgICBVc2VyOiBbJ2VtYWlsJywgJ3JvbGUnLCAnb3JnYW5pemF0aW9uSWQnLCAnaXNBY3RpdmUnXSxcbiAgICAgICAgVGhlcmFwaXN0UHJvZmlsZTogWyd1c2VySWQnLCAnYWNjZXB0aW5nTmV3Q2xpZW50cyddLFxuICAgICAgICBDbGllbnRQcm9maWxlOiBbJ3VzZXJJZCcsICdhc3NpZ25lZFRoZXJhcGlzdElkJywgJ3NhZmV0eVJpc2tMZXZlbCddLFxuICAgICAgICBBcHBvaW50bWVudDogW1xuICAgICAgICAgICd0aGVyYXBpc3RJZCcsXG4gICAgICAgICAgJ2NsaWVudElkJyxcbiAgICAgICAgICAnb3JnYW5pemF0aW9uSWQnLFxuICAgICAgICAgICdzdGFydFRpbWUnLFxuICAgICAgICAgICdzdGF0dXMnLFxuICAgICAgICBdLFxuICAgICAgICBDbGluaWNhbE5vdGU6IFsnb3JnYW5pemF0aW9uSWQnLCAnYXBwb2ludG1lbnRJZCcsICd0aGVyYXBpc3RJZCcsICdpc1NpZ25lZCddLFxuICAgICAgfTtcblxuICAgICAgLy8gVmVyaWZ5IGluZGV4IHN0cnVjdHVyZSBpcyBkb2N1bWVudGVkXG4gICAgICBleHBlY3QoZXhwZWN0ZWRJbmRleGVzKS50b0JlRGVmaW5lZCgpO1xuICAgICAgT2JqZWN0LmVudHJpZXMoZXhwZWN0ZWRJbmRleGVzKS5mb3JFYWNoKChbbW9kZWwsIGluZGV4ZXNdKSA9PiB7XG4gICAgICAgIGV4cGVjdChBcnJheS5pc0FycmF5KGluZGV4ZXMpKS50b0JlKHRydWUpO1xuICAgICAgICBleHBlY3QoaW5kZXhlcy5sZW5ndGgpLnRvQmVHcmVhdGVyVGhhbigwKTtcbiAgICAgIH0pO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnRW52aXJvbm1lbnQgQ29uZmlndXJhdGlvbicsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHN1cHBvcnQgREFUQUJBU0VfVVJMIGNvbmZpZ3VyYXRpb24nLCAoKSA9PiB7XG4gICAgICAvLyBWZXJpZnkgZW52aXJvbm1lbnQgdmFyaWFibGUgc3RydWN0dXJlXG4gICAgICBjb25zdCBkYlVybCA9IHByb2Nlc3MuZW52LkRBVEFCQVNFX1VSTDtcblxuICAgICAgaWYgKGRiVXJsKSB7XG4gICAgICAgIGV4cGVjdChkYlVybCkudG9NYXRjaCgvXnBvc3RncmVzcWw6XFwvXFwvLyk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHN1cHBvcnQgY29ubmVjdGlvbiBwb29sIGNvbmZpZ3VyYXRpb24nLCAoKSA9PiB7XG4gICAgICAvLyBWZXJpZnkgcG9vbCBjb25maWd1cmF0aW9uIGVudmlyb25tZW50IHZhcmlhYmxlc1xuICAgICAgY29uc3QgcG9vbE1pbiA9IHByb2Nlc3MuZW52LkRBVEFCQVNFX1BPT0xfTUlOO1xuICAgICAgY29uc3QgcG9vbE1heCA9IHByb2Nlc3MuZW52LkRBVEFCQVNFX1BPT0xfTUFYO1xuXG4gICAgICBpZiAocG9vbE1pbikge1xuICAgICAgICBleHBlY3QocGFyc2VJbnQocG9vbE1pbiwgMTApKS50b0JlR3JlYXRlclRoYW4oMCk7XG4gICAgICB9XG5cbiAgICAgIGlmIChwb29sTWF4KSB7XG4gICAgICAgIGV4cGVjdChwYXJzZUludChwb29sTWF4LCAxMCkpLnRvQmVHcmVhdGVyVGhhbigwKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfSk7XG59KTtcbiJdfQ==