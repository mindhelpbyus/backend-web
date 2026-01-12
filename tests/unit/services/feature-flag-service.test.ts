import { FeatureFlagService } from '../../../src/lib/feature-flag-service';

describe('FeatureFlagService', () => {
  let featureFlagService: FeatureFlagService;

  beforeEach(() => {
    // Clear environment variables before each test
    Object.keys(process.env).forEach((key) => {
      if (key.endsWith('_RDS')) {
        delete process.env[key];
      }
    });

    // Create fresh instance for each test
    featureFlagService = new FeatureFlagService();
  });

  describe('initialization', () => {
    it('should initialize all feature flags from environment variables', () => {
      process.env.USERS_RDS = 'true';
      process.env.APPOINTMENTS_RDS = 'false';

      const service = new FeatureFlagService();
      const flags = service.getAllFlags();

      expect(flags['users-rds']).toBe(true);
      expect(flags['appointments-rds']).toBe(false);
    });

    it('should default to false for unset environment variables', () => {
      const service = new FeatureFlagService();
      const flags = service.getAllFlags();

      expect(flags['users-rds']).toBe(false);
      expect(flags['appointments-rds']).toBe(false);
    });

    it('should handle "1" as true for environment variables', () => {
      process.env.USERS_RDS = '1';

      const service = new FeatureFlagService();
      const flags = service.getAllFlags();

      expect(flags['users-rds']).toBe(true);
    });

    it('should handle any non-true value as false', () => {
      process.env.USERS_RDS = 'false';
      process.env.APPOINTMENTS_RDS = '0';
      process.env.CLINICAL_NOTES_RDS = 'random';

      const service = new FeatureFlagService();
      const flags = service.getAllFlags();

      expect(flags['users-rds']).toBe(false);
      expect(flags['appointments-rds']).toBe(false);
      expect(flags['clinical-notes-rds']).toBe(false);
    });
  });

  describe('isEnabled', () => {
    it('should return true for enabled flags', () => {
      process.env.USERS_RDS = 'true';
      const service = new FeatureFlagService();

      expect(service.isEnabled('users-rds')).toBe(true);
    });

    it('should return false for disabled flags', () => {
      process.env.USERS_RDS = 'false';
      const service = new FeatureFlagService();

      expect(service.isEnabled('users-rds')).toBe(false);
    });

    it('should return false for non-existent flags', () => {
      const service = new FeatureFlagService();

      expect(service.isEnabled('non-existent-flag')).toBe(false);
    });
  });

  describe('setFlag', () => {
    it('should update a flag at runtime', () => {
      expect(featureFlagService.isEnabled('users-rds')).toBe(false);

      featureFlagService.setFlag('users-rds', true);

      expect(featureFlagService.isEnabled('users-rds')).toBe(true);
    });

    it('should allow toggling flags multiple times', () => {
      featureFlagService.setFlag('users-rds', true);
      expect(featureFlagService.isEnabled('users-rds')).toBe(true);

      featureFlagService.setFlag('users-rds', false);
      expect(featureFlagService.isEnabled('users-rds')).toBe(false);

      featureFlagService.setFlag('users-rds', true);
      expect(featureFlagService.isEnabled('users-rds')).toBe(true);
    });

    it('should create new flags when setting non-existent ones', () => {
      featureFlagService.setFlag('custom-flag', true);

      expect(featureFlagService.isEnabled('custom-flag')).toBe(true);
    });
  });

  describe('getAllFlags', () => {
    it('should return all flags as a record', () => {
      process.env.USERS_RDS = 'true';
      process.env.APPOINTMENTS_RDS = 'false';

      const service = new FeatureFlagService();
      const flags = service.getAllFlags();

      expect(typeof flags).toBe('object');
      expect(flags['users-rds']).toBe(true);
      expect(flags['appointments-rds']).toBe(false);
    });

    it('should include all configured API flags', () => {
      const service = new FeatureFlagService();
      const flags = service.getAllFlags();

      expect(flags['users-rds']).toBeDefined();
      expect(flags['therapist-profiles-rds']).toBeDefined();
      expect(flags['client-profiles-rds']).toBeDefined();
      expect(flags['appointments-rds']).toBeDefined();
      expect(flags['clinical-notes-rds']).toBeDefined();
      expect(flags['organizations-rds']).toBeDefined();
      expect(flags['doctor-basic-info-rds']).toBeDefined();
      expect(flags['doctor-profile-rds']).toBeDefined();
      expect(flags['consultation-services-rds']).toBeDefined();
      expect(flags['doctor-availability-rds']).toBeDefined();
    });
  });

  describe('shouldUseRds', () => {
    it('should return true when API flag is enabled', () => {
      process.env.USERS_RDS = 'true';
      const service = new FeatureFlagService();

      expect(service.shouldUseRds('users')).toBe(true);
    });

    it('should return false when API flag is disabled', () => {
      process.env.USERS_RDS = 'false';
      const service = new FeatureFlagService();

      expect(service.shouldUseRds('users')).toBe(false);
    });

    it('should handle API names with hyphens', () => {
      process.env.THERAPIST_PROFILES_RDS = 'true';
      const service = new FeatureFlagService();

      expect(service.shouldUseRds('therapist-profiles')).toBe(true);
    });

    it('should return false for non-existent API flags', () => {
      const service = new FeatureFlagService();

      expect(service.shouldUseRds('non-existent-api')).toBe(false);
    });
  });

  describe('getMigrationStatus', () => {
    it('should return migration status for all APIs', () => {
      process.env.USERS_RDS = 'true';
      process.env.APPOINTMENTS_RDS = 'false';

      const service = new FeatureFlagService();
      const status = service.getMigrationStatus();

      expect(Array.isArray(status)).toBe(true);
      expect(status.length).toBeGreaterThan(0);
    });

    it('should include all expected APIs in migration status', () => {
      const service = new FeatureFlagService();
      const status = service.getMigrationStatus();

      const apiNames = status.map((s) => s.api);

      expect(apiNames).toContain('users');
      expect(apiNames).toContain('therapist-profiles');
      expect(apiNames).toContain('client-profiles');
      expect(apiNames).toContain('appointments');
      expect(apiNames).toContain('clinical-notes');
      expect(apiNames).toContain('organizations');
      expect(apiNames).toContain('doctor-basic-info');
      expect(apiNames).toContain('doctor-profile');
      expect(apiNames).toContain('consultation-services');
      expect(apiNames).toContain('doctor-availability');
    });

    it('should correctly reflect migration status for each API', () => {
      process.env.USERS_RDS = 'true';
      process.env.APPOINTMENTS_RDS = 'false';

      const service = new FeatureFlagService();
      const status = service.getMigrationStatus();

      const usersStatus = status.find((s) => s.api === 'users');
      const appointmentsStatus = status.find((s) => s.api === 'appointments');

      expect(usersStatus?.migratedToRds).toBe(true);
      expect(appointmentsStatus?.migratedToRds).toBe(false);
    });

    it('should show all APIs as not migrated by default', () => {
      const service = new FeatureFlagService();
      const status = service.getMigrationStatus();

      const allNotMigrated = status.every((s) => s.migratedToRds === false);

      expect(allNotMigrated).toBe(true);
    });
  });

  describe('per-API endpoint flag control', () => {
    it('should support independent flag control for each API', () => {
      process.env.USERS_RDS = 'true';
      process.env.APPOINTMENTS_RDS = 'false';
      process.env.CLINICAL_NOTES_RDS = 'true';

      const service = new FeatureFlagService();

      expect(service.shouldUseRds('users')).toBe(true);
      expect(service.shouldUseRds('appointments')).toBe(false);
      expect(service.shouldUseRds('clinical-notes')).toBe(true);
    });

    it('should allow runtime changes to individual API flags', () => {
      const service = new FeatureFlagService();

      expect(service.shouldUseRds('users')).toBe(false);

      service.setFlag('users-rds', true);
      expect(service.shouldUseRds('users')).toBe(true);

      service.setFlag('users-rds', false);
      expect(service.shouldUseRds('users')).toBe(false);
    });

    it('should not affect other APIs when changing one flag', () => {
      const service = new FeatureFlagService();

      service.setFlag('users-rds', true);
      service.setFlag('appointments-rds', false);

      expect(service.shouldUseRds('users')).toBe(true);
      expect(service.shouldUseRds('appointments')).toBe(false);
      expect(service.shouldUseRds('clinical-notes')).toBe(false);

      service.setFlag('clinical-notes-rds', true);

      expect(service.shouldUseRds('users')).toBe(true);
      expect(service.shouldUseRds('appointments')).toBe(false);
      expect(service.shouldUseRds('clinical-notes')).toBe(true);
    });
  });
});
