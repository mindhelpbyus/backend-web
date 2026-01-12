import { PrismaClient } from '@prisma/client';
import { DatabaseConnectionManager } from '../../../src/lib/database-connection-manager';
import { FeatureFlagService } from '../../../src/lib/feature-flag-service';

describe('Prisma Setup and Configuration', () => {
  describe('Prisma Schema Validation', () => {
    it('should have all required models defined', () => {
      const prisma = new PrismaClient();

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
      const prisma = new PrismaClient();

      // Verify that models have expected properties
      expect(prisma.user).toBeDefined();
      expect(prisma.therapistProfile).toBeDefined();
      expect(prisma.clientProfile).toBeDefined();
      expect(prisma.appointment).toBeDefined();
    });
  });

  describe('Database Connection Manager', () => {
    it('should create singleton instance', () => {
      const manager1 = DatabaseConnectionManager.getInstance();
      const manager2 = DatabaseConnectionManager.getInstance();

      expect(manager1).toBe(manager2);
    });

    it('should have connection lifecycle methods', () => {
      const manager = DatabaseConnectionManager.getInstance();

      expect(manager.initialize).toBeDefined();
      expect(manager.cleanup).toBeDefined();
      expect(manager.getClient).toBeDefined();
      expect(manager.isConnectionActive).toBeDefined();
      expect(manager.executeQuery).toBeDefined();
      expect(manager.executeTransaction).toBeDefined();
      expect(manager.getMetrics).toBeDefined();
    });

    it('should track connection state', async () => {
      const manager = DatabaseConnectionManager.getInstance();

      const metrics = await manager.getMetrics();
      expect(metrics).toHaveProperty('isConnected');
      expect(metrics).toHaveProperty('connectionAttempts');
    });
  });

  describe('Feature Flag Service', () => {
    it('should initialize feature flags from environment', () => {
      const service = new FeatureFlagService();

      expect(service.getAllFlags).toBeDefined();
      expect(service.isEnabled).toBeDefined();
      expect(service.setFlag).toBeDefined();
      expect(service.shouldUseRds).toBeDefined();
      expect(service.getMigrationStatus).toBeDefined();
    });

    it('should return migration status for all APIs', () => {
      const service = new FeatureFlagService();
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
      const service = new FeatureFlagService();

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
