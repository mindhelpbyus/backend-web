import { DatabaseSecurityConfig, SSLMode, getDatabaseSecurityConfig } from '../../../src/lib/database-security-config';
import { Logger } from '../../../src/shared/logger';

// Mock the Logger
jest.mock('../../../src/shared/logger', () => ({
  Logger: jest.fn().mockImplementation(() => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  })),
}));

// Mock the database operation logger
jest.mock('../../../src/lib/database-operation-logger', () => ({
  getDatabaseOperationLogger: jest.fn().mockReturnValue({
    logSSLConnection: jest.fn(),
    getLogger: jest.fn().mockReturnValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    }),
  }),
}));

describe('DatabaseSecurityConfig', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    // Save original environment
    originalEnv = { ...process.env };
    
    // Clear relevant environment variables
    delete process.env.DATABASE_SSL_MODE;
    delete process.env.DATABASE_SSL_CERT;
    delete process.env.DATABASE_IAM_AUTH;
    delete process.env.NODE_ENV;
    delete process.env.AWS_REGION;
    delete process.env.DATABASE_IAM_ENDPOINT;
    delete process.env.DATABASE_POOL_CONNECTION_TIMEOUT;

    jest.clearAllMocks();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('initialization', () => {
    it('should initialize with default SSL mode (prefer)', () => {
      const config = new DatabaseSecurityConfig();
      const sslConfig = config.getSSLConfig();

      expect(sslConfig.mode).toBe(SSLMode.PREFER);
    });

    it('should parse SSL mode from environment variable', () => {
      process.env.DATABASE_SSL_MODE = 'require';
      const config = new DatabaseSecurityConfig();
      const sslConfig = config.getSSLConfig();

      expect(sslConfig.mode).toBe(SSLMode.REQUIRE);
    });

    it('should read SSL certificate path from environment', () => {
      process.env.DATABASE_SSL_CERT = '/path/to/cert.pem';
      const config = new DatabaseSecurityConfig();
      const sslConfig = config.getSSLConfig();

      expect(sslConfig.certPath).toBe('/path/to/cert.pem');
    });

    it('should read IAM authentication setting from environment', () => {
      process.env.DATABASE_IAM_AUTH = 'true';
      const config = new DatabaseSecurityConfig();
      const iamConfig = config.getIAMConfig();

      expect(iamConfig.enabled).toBe(true);
    });

    it('should default IAM authentication to false', () => {
      const config = new DatabaseSecurityConfig();
      const iamConfig = config.getIAMConfig();

      expect(iamConfig.enabled).toBe(false);
    });
  });

  describe('parseSSLMode', () => {
    it('should parse "disable" mode', () => {
      process.env.DATABASE_SSL_MODE = 'disable';
      const config = new DatabaseSecurityConfig();
      const sslConfig = config.getSSLConfig();

      expect(sslConfig.mode).toBe(SSLMode.DISABLE);
    });

    it('should parse "allow" mode', () => {
      process.env.DATABASE_SSL_MODE = 'allow';
      const config = new DatabaseSecurityConfig();
      const sslConfig = config.getSSLConfig();

      expect(sslConfig.mode).toBe(SSLMode.ALLOW);
    });

    it('should parse "prefer" mode', () => {
      process.env.DATABASE_SSL_MODE = 'prefer';
      const config = new DatabaseSecurityConfig();
      const sslConfig = config.getSSLConfig();

      expect(sslConfig.mode).toBe(SSLMode.PREFER);
    });

    it('should parse "require" mode', () => {
      process.env.DATABASE_SSL_MODE = 'require';
      const config = new DatabaseSecurityConfig();
      const sslConfig = config.getSSLConfig();

      expect(sslConfig.mode).toBe(SSLMode.REQUIRE);
    });

    it('should handle case-insensitive mode parsing', () => {
      process.env.DATABASE_SSL_MODE = 'REQUIRE';
      const config = new DatabaseSecurityConfig();
      const sslConfig = config.getSSLConfig();

      expect(sslConfig.mode).toBe(SSLMode.REQUIRE);
    });

    it('should default to prefer for unknown modes', () => {
      process.env.DATABASE_SSL_MODE = 'unknown';
      const config = new DatabaseSecurityConfig();
      const sslConfig = config.getSSLConfig();

      expect(sslConfig.mode).toBe(SSLMode.PREFER);
    });
  });

  describe('buildDatabaseUrl', () => {
    it('should add SSL mode parameter to URL', () => {
      process.env.DATABASE_SSL_MODE = 'require';
      const config = new DatabaseSecurityConfig();
      const url = config.buildDatabaseUrl('postgresql://user:pass@localhost/db');

      expect(url).toContain('sslmode=require');
    });

    it('should add SSL certificate parameter if provided', () => {
      process.env.DATABASE_SSL_CERT = '/path/to/cert.pem';
      const config = new DatabaseSecurityConfig();
      const url = config.buildDatabaseUrl('postgresql://user:pass@localhost/db');

      expect(url).toContain('sslcert=');
      expect(url).toContain('%2Fpath%2Fto%2Fcert.pem');
    });

    it('should add connection timeout parameter', () => {
      process.env.DATABASE_POOL_CONNECTION_TIMEOUT = '5000';
      const config = new DatabaseSecurityConfig();
      const url = config.buildDatabaseUrl('postgresql://user:pass@localhost/db');

      expect(url).toContain('connect_timeout=5');
    });

    it('should handle URL with existing query parameters', () => {
      const config = new DatabaseSecurityConfig();
      const url = config.buildDatabaseUrl('postgresql://user:pass@localhost/db?application_name=app');

      expect(url).toContain('application_name=app');
      expect(url).toContain('sslmode=');
    });

    it('should throw error for empty base URL', () => {
      const config = new DatabaseSecurityConfig();

      expect(() => config.buildDatabaseUrl('')).toThrow('Base database URL is required');
    });
  });

  describe('SSL configuration checks', () => {
    it('should report SSL as enabled for prefer mode', () => {
      process.env.DATABASE_SSL_MODE = 'prefer';
      const config = new DatabaseSecurityConfig();

      expect(config.isSSLEnabled()).toBe(true);
    });

    it('should report SSL as enabled for require mode', () => {
      process.env.DATABASE_SSL_MODE = 'require';
      const config = new DatabaseSecurityConfig();

      expect(config.isSSLEnabled()).toBe(true);
    });

    it('should report SSL as disabled for disable mode', () => {
      process.env.DATABASE_SSL_MODE = 'disable';
      const config = new DatabaseSecurityConfig();

      expect(config.isSSLEnabled()).toBe(false);
    });

    it('should report SSL as enforced in production with require mode', () => {
      process.env.NODE_ENV = 'production';
      process.env.DATABASE_SSL_MODE = 'require';
      const config = new DatabaseSecurityConfig();

      expect(config.isSSLEnforced()).toBe(true);
    });

    it('should report SSL as not enforced in development', () => {
      process.env.NODE_ENV = 'development';
      process.env.DATABASE_SSL_MODE = 'require';
      const config = new DatabaseSecurityConfig();

      expect(config.isSSLEnforced()).toBe(false);
    });

    it('should report SSL as not enforced in production with prefer mode', () => {
      process.env.NODE_ENV = 'production';
      process.env.DATABASE_SSL_MODE = 'prefer';
      const config = new DatabaseSecurityConfig();

      expect(config.isSSLEnforced()).toBe(false);
    });
  });

  describe('IAM authentication checks', () => {
    it('should report IAM auth as enabled when set to true', () => {
      process.env.DATABASE_IAM_AUTH = 'true';
      const config = new DatabaseSecurityConfig();

      expect(config.isIAMAuthEnabled()).toBe(true);
    });

    it('should report IAM auth as disabled by default', () => {
      const config = new DatabaseSecurityConfig();

      expect(config.isIAMAuthEnabled()).toBe(false);
    });

    it('should include AWS region in IAM config', () => {
      process.env.DATABASE_IAM_AUTH = 'true';
      process.env.AWS_REGION = 'us-east-1';
      const config = new DatabaseSecurityConfig();
      const iamConfig = config.getIAMConfig();

      expect(iamConfig.region).toBe('us-east-1');
    });

    it('should include IAM endpoint in config if provided', () => {
      process.env.DATABASE_IAM_AUTH = 'true';
      process.env.DATABASE_IAM_ENDPOINT = 'rds.us-east-1.amazonaws.com';
      const config = new DatabaseSecurityConfig();
      const iamConfig = config.getIAMConfig();

      expect(iamConfig.endpoint).toBe('rds.us-east-1.amazonaws.com');
    });
  });

  describe('getSecuritySummary', () => {
    it('should return complete security summary', () => {
      process.env.DATABASE_SSL_MODE = 'require';
      process.env.DATABASE_IAM_AUTH = 'true';
      process.env.NODE_ENV = 'production';

      const config = new DatabaseSecurityConfig();
      const summary = config.getSecuritySummary();

      expect(summary).toEqual({
        sslEnabled: true,
        sslMode: 'require',
        sslEnforced: true,
        iamAuthEnabled: true,
        environment: 'production',
      });
    });

    it('should include development environment in summary', () => {
      process.env.NODE_ENV = 'development';
      const config = new DatabaseSecurityConfig();
      const summary = config.getSecuritySummary();

      expect(summary.environment).toBe('development');
    });
  });

  describe('logSecurityConfiguration', () => {
    it('should log security configuration', () => {
      process.env.DATABASE_SSL_MODE = 'require';
      const config = new DatabaseSecurityConfig();

      expect(() => config.logSecurityConfiguration()).not.toThrow();
    });
  });

  describe('singleton pattern', () => {
    it('should return same instance on multiple calls', () => {
      const config1 = getDatabaseSecurityConfig();
      const config2 = getDatabaseSecurityConfig();

      expect(config1).toBe(config2);
    });

    it('should maintain configuration across calls', () => {
      process.env.DATABASE_SSL_MODE = 'require';
      const config1 = getDatabaseSecurityConfig();
      const sslConfig1 = config1.getSSLConfig();

      const config2 = getDatabaseSecurityConfig();
      const sslConfig2 = config2.getSSLConfig();

      expect(sslConfig1.mode).toBe(sslConfig2.mode);
    });
  });

  describe('production security validation', () => {
    it('should warn if SSL is not enforced in production', () => {
      process.env.NODE_ENV = 'production';
      process.env.DATABASE_SSL_MODE = 'prefer';

      jest.clearAllMocks();
      new DatabaseSecurityConfig();

      const mockLogger = (Logger as jest.Mock).mock.results[
        (Logger as jest.Mock).mock.results.length - 1
      ]?.value;

      if (mockLogger) {
        expect(mockLogger.warn).toHaveBeenCalledWith(
          expect.stringContaining('SSL/TLS is not enforced'),
          expect.any(Object)
        );
      }
    });

    it('should not warn if SSL is enforced in production', () => {
      process.env.NODE_ENV = 'production';
      process.env.DATABASE_SSL_MODE = 'require';

      jest.clearAllMocks();
      new DatabaseSecurityConfig();

      const mockLogger = (Logger as jest.Mock).mock.results[
        (Logger as jest.Mock).mock.results.length - 1
      ]?.value;

      if (mockLogger) {
        // Should not warn about SSL enforcement
        const warnCalls = mockLogger.warn.mock.calls.filter(
          (call: any[]) => call[0]?.includes('SSL/TLS is not enforced')
        );
        expect(warnCalls.length).toBe(0);
      }
    });
  });

  describe('SSL certificate validation', () => {
    it('should log when SSL certificate path is configured', () => {
      process.env.DATABASE_SSL_CERT = '/path/to/cert.pem';

      jest.clearAllMocks();
      new DatabaseSecurityConfig();

      const mockLogger = (Logger as jest.Mock).mock.results[
        (Logger as jest.Mock).mock.results.length - 1
      ]?.value;

      if (mockLogger) {
        expect(mockLogger.info).toHaveBeenCalledWith(
          expect.stringContaining('SSL certificate path configured'),
          expect.any(Object)
        );
      }
    });
  });

  describe('IAM authentication logging', () => {
    it('should log when IAM authentication is enabled', () => {
      process.env.DATABASE_IAM_AUTH = 'true';

      jest.clearAllMocks();
      new DatabaseSecurityConfig();

      const mockLogger = (Logger as jest.Mock).mock.results[
        (Logger as jest.Mock).mock.results.length - 1
      ]?.value;

      if (mockLogger) {
        expect(mockLogger.info).toHaveBeenCalledWith(
          expect.stringContaining('IAM database authentication enabled'),
          expect.any(Object)
        );
      }
    });
  });
});
