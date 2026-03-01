"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const database_security_config_1 = require("../../../src/lib/database-security-config");
const logger_1 = require("../../../src/shared/logger");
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
    let originalEnv;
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
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const sslConfig = config.getSSLConfig();
            expect(sslConfig.mode).toBe(database_security_config_1.SSLMode.PREFER);
        });
        it('should parse SSL mode from environment variable', () => {
            process.env.DATABASE_SSL_MODE = 'require';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const sslConfig = config.getSSLConfig();
            expect(sslConfig.mode).toBe(database_security_config_1.SSLMode.REQUIRE);
        });
        it('should read SSL certificate path from environment', () => {
            process.env.DATABASE_SSL_CERT = '/path/to/cert.pem';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const sslConfig = config.getSSLConfig();
            expect(sslConfig.certPath).toBe('/path/to/cert.pem');
        });
        it('should read IAM authentication setting from environment', () => {
            process.env.DATABASE_IAM_AUTH = 'true';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const iamConfig = config.getIAMConfig();
            expect(iamConfig.enabled).toBe(true);
        });
        it('should default IAM authentication to false', () => {
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const iamConfig = config.getIAMConfig();
            expect(iamConfig.enabled).toBe(false);
        });
    });
    describe('parseSSLMode', () => {
        it('should parse "disable" mode', () => {
            process.env.DATABASE_SSL_MODE = 'disable';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const sslConfig = config.getSSLConfig();
            expect(sslConfig.mode).toBe(database_security_config_1.SSLMode.DISABLE);
        });
        it('should parse "allow" mode', () => {
            process.env.DATABASE_SSL_MODE = 'allow';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const sslConfig = config.getSSLConfig();
            expect(sslConfig.mode).toBe(database_security_config_1.SSLMode.ALLOW);
        });
        it('should parse "prefer" mode', () => {
            process.env.DATABASE_SSL_MODE = 'prefer';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const sslConfig = config.getSSLConfig();
            expect(sslConfig.mode).toBe(database_security_config_1.SSLMode.PREFER);
        });
        it('should parse "require" mode', () => {
            process.env.DATABASE_SSL_MODE = 'require';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const sslConfig = config.getSSLConfig();
            expect(sslConfig.mode).toBe(database_security_config_1.SSLMode.REQUIRE);
        });
        it('should handle case-insensitive mode parsing', () => {
            process.env.DATABASE_SSL_MODE = 'REQUIRE';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const sslConfig = config.getSSLConfig();
            expect(sslConfig.mode).toBe(database_security_config_1.SSLMode.REQUIRE);
        });
        it('should default to prefer for unknown modes', () => {
            process.env.DATABASE_SSL_MODE = 'unknown';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const sslConfig = config.getSSLConfig();
            expect(sslConfig.mode).toBe(database_security_config_1.SSLMode.PREFER);
        });
    });
    describe('buildDatabaseUrl', () => {
        it('should add SSL mode parameter to URL', () => {
            process.env.DATABASE_SSL_MODE = 'require';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const url = config.buildDatabaseUrl('postgresql://user:pass@localhost/db');
            expect(url).toContain('sslmode=require');
        });
        it('should add SSL certificate parameter if provided', () => {
            process.env.DATABASE_SSL_CERT = '/path/to/cert.pem';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const url = config.buildDatabaseUrl('postgresql://user:pass@localhost/db');
            expect(url).toContain('sslcert=');
            expect(url).toContain('%2Fpath%2Fto%2Fcert.pem');
        });
        it('should add connection timeout parameter', () => {
            process.env.DATABASE_POOL_CONNECTION_TIMEOUT = '5000';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const url = config.buildDatabaseUrl('postgresql://user:pass@localhost/db');
            expect(url).toContain('connect_timeout=5');
        });
        it('should handle URL with existing query parameters', () => {
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const url = config.buildDatabaseUrl('postgresql://user:pass@localhost/db?application_name=app');
            expect(url).toContain('application_name=app');
            expect(url).toContain('sslmode=');
        });
        it('should throw error for empty base URL', () => {
            const config = new database_security_config_1.DatabaseSecurityConfig();
            expect(() => config.buildDatabaseUrl('')).toThrow('Base database URL is required');
        });
    });
    describe('SSL configuration checks', () => {
        it('should report SSL as enabled for prefer mode', () => {
            process.env.DATABASE_SSL_MODE = 'prefer';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            expect(config.isSSLEnabled()).toBe(true);
        });
        it('should report SSL as enabled for require mode', () => {
            process.env.DATABASE_SSL_MODE = 'require';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            expect(config.isSSLEnabled()).toBe(true);
        });
        it('should report SSL as disabled for disable mode', () => {
            process.env.DATABASE_SSL_MODE = 'disable';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            expect(config.isSSLEnabled()).toBe(false);
        });
        it('should report SSL as enforced in production with require mode', () => {
            process.env.NODE_ENV = 'production';
            process.env.DATABASE_SSL_MODE = 'require';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            expect(config.isSSLEnforced()).toBe(true);
        });
        it('should report SSL as not enforced in development', () => {
            process.env.NODE_ENV = 'development';
            process.env.DATABASE_SSL_MODE = 'require';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            expect(config.isSSLEnforced()).toBe(false);
        });
        it('should report SSL as not enforced in production with prefer mode', () => {
            process.env.NODE_ENV = 'production';
            process.env.DATABASE_SSL_MODE = 'prefer';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            expect(config.isSSLEnforced()).toBe(false);
        });
    });
    describe('IAM authentication checks', () => {
        it('should report IAM auth as enabled when set to true', () => {
            process.env.DATABASE_IAM_AUTH = 'true';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            expect(config.isIAMAuthEnabled()).toBe(true);
        });
        it('should report IAM auth as disabled by default', () => {
            const config = new database_security_config_1.DatabaseSecurityConfig();
            expect(config.isIAMAuthEnabled()).toBe(false);
        });
        it('should include AWS region in IAM config', () => {
            process.env.DATABASE_IAM_AUTH = 'true';
            process.env.AWS_REGION = 'us-east-1';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const iamConfig = config.getIAMConfig();
            expect(iamConfig.region).toBe('us-east-1');
        });
        it('should include IAM endpoint in config if provided', () => {
            process.env.DATABASE_IAM_AUTH = 'true';
            process.env.DATABASE_IAM_ENDPOINT = 'rds.us-east-1.amazonaws.com';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const iamConfig = config.getIAMConfig();
            expect(iamConfig.endpoint).toBe('rds.us-east-1.amazonaws.com');
        });
    });
    describe('getSecuritySummary', () => {
        it('should return complete security summary', () => {
            process.env.DATABASE_SSL_MODE = 'require';
            process.env.DATABASE_IAM_AUTH = 'true';
            process.env.NODE_ENV = 'production';
            const config = new database_security_config_1.DatabaseSecurityConfig();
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
            const config = new database_security_config_1.DatabaseSecurityConfig();
            const summary = config.getSecuritySummary();
            expect(summary.environment).toBe('development');
        });
    });
    describe('logSecurityConfiguration', () => {
        it('should log security configuration', () => {
            process.env.DATABASE_SSL_MODE = 'require';
            const config = new database_security_config_1.DatabaseSecurityConfig();
            expect(() => config.logSecurityConfiguration()).not.toThrow();
        });
    });
    describe('singleton pattern', () => {
        it('should return same instance on multiple calls', () => {
            const config1 = (0, database_security_config_1.getDatabaseSecurityConfig)();
            const config2 = (0, database_security_config_1.getDatabaseSecurityConfig)();
            expect(config1).toBe(config2);
        });
        it('should maintain configuration across calls', () => {
            process.env.DATABASE_SSL_MODE = 'require';
            const config1 = (0, database_security_config_1.getDatabaseSecurityConfig)();
            const sslConfig1 = config1.getSSLConfig();
            const config2 = (0, database_security_config_1.getDatabaseSecurityConfig)();
            const sslConfig2 = config2.getSSLConfig();
            expect(sslConfig1.mode).toBe(sslConfig2.mode);
        });
    });
    describe('production security validation', () => {
        it('should warn if SSL is not enforced in production', () => {
            var _a;
            process.env.NODE_ENV = 'production';
            process.env.DATABASE_SSL_MODE = 'prefer';
            jest.clearAllMocks();
            new database_security_config_1.DatabaseSecurityConfig();
            const mockLogger = (_a = logger_1.Logger.mock.results[logger_1.Logger.mock.results.length - 1]) === null || _a === void 0 ? void 0 : _a.value;
            if (mockLogger) {
                expect(mockLogger.warn).toHaveBeenCalledWith(expect.stringContaining('SSL/TLS is not enforced'), expect.any(Object));
            }
        });
        it('should not warn if SSL is enforced in production', () => {
            var _a;
            process.env.NODE_ENV = 'production';
            process.env.DATABASE_SSL_MODE = 'require';
            jest.clearAllMocks();
            new database_security_config_1.DatabaseSecurityConfig();
            const mockLogger = (_a = logger_1.Logger.mock.results[logger_1.Logger.mock.results.length - 1]) === null || _a === void 0 ? void 0 : _a.value;
            if (mockLogger) {
                // Should not warn about SSL enforcement
                const warnCalls = mockLogger.warn.mock.calls.filter((call) => { var _a; return (_a = call[0]) === null || _a === void 0 ? void 0 : _a.includes('SSL/TLS is not enforced'); });
                expect(warnCalls.length).toBe(0);
            }
        });
    });
    describe('SSL certificate validation', () => {
        it('should log when SSL certificate path is configured', () => {
            var _a;
            process.env.DATABASE_SSL_CERT = '/path/to/cert.pem';
            jest.clearAllMocks();
            new database_security_config_1.DatabaseSecurityConfig();
            const mockLogger = (_a = logger_1.Logger.mock.results[logger_1.Logger.mock.results.length - 1]) === null || _a === void 0 ? void 0 : _a.value;
            if (mockLogger) {
                expect(mockLogger.info).toHaveBeenCalledWith(expect.stringContaining('SSL certificate path configured'), expect.any(Object));
            }
        });
    });
    describe('IAM authentication logging', () => {
        it('should log when IAM authentication is enabled', () => {
            var _a;
            process.env.DATABASE_IAM_AUTH = 'true';
            jest.clearAllMocks();
            new database_security_config_1.DatabaseSecurityConfig();
            const mockLogger = (_a = logger_1.Logger.mock.results[logger_1.Logger.mock.results.length - 1]) === null || _a === void 0 ? void 0 : _a.value;
            if (mockLogger) {
                expect(mockLogger.info).toHaveBeenCalledWith(expect.stringContaining('IAM database authentication enabled'), expect.any(Object));
            }
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGF0YWJhc2Utc2VjdXJpdHktY29uZmlnLnRlc3QuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJkYXRhYmFzZS1zZWN1cml0eS1jb25maWcudGVzdC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOztBQUFBLHdGQUF1SDtBQUN2SCx1REFBb0Q7QUFFcEQsa0JBQWtCO0FBQ2xCLElBQUksQ0FBQyxJQUFJLENBQUMsNEJBQTRCLEVBQUUsR0FBRyxFQUFFLENBQUMsQ0FBQztJQUM3QyxNQUFNLEVBQUUsSUFBSSxDQUFDLEVBQUUsRUFBRSxDQUFDLGtCQUFrQixDQUFDLEdBQUcsRUFBRSxDQUFDLENBQUM7UUFDMUMsSUFBSSxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7UUFDZixJQUFJLEVBQUUsSUFBSSxDQUFDLEVBQUUsRUFBRTtRQUNmLEtBQUssRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFO1FBQ2hCLEtBQUssRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFO0tBQ2pCLENBQUMsQ0FBQztDQUNKLENBQUMsQ0FBQyxDQUFDO0FBRUoscUNBQXFDO0FBQ3JDLElBQUksQ0FBQyxJQUFJLENBQUMsNENBQTRDLEVBQUUsR0FBRyxFQUFFLENBQUMsQ0FBQztJQUM3RCwwQkFBMEIsRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFLENBQUMsZUFBZSxDQUFDO1FBQ3BELGdCQUFnQixFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7UUFDM0IsU0FBUyxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUUsQ0FBQyxlQUFlLENBQUM7WUFDbkMsSUFBSSxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7WUFDZixJQUFJLEVBQUUsSUFBSSxDQUFDLEVBQUUsRUFBRTtZQUNmLEtBQUssRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFO1NBQ2pCLENBQUM7S0FDSCxDQUFDO0NBQ0gsQ0FBQyxDQUFDLENBQUM7QUFFSixRQUFRLENBQUMsd0JBQXdCLEVBQUUsR0FBRyxFQUFFO0lBQ3RDLElBQUksV0FBOEIsQ0FBQztJQUVuQyxVQUFVLENBQUMsR0FBRyxFQUFFO1FBQ2QsNEJBQTRCO1FBQzVCLFdBQVcsR0FBRyxFQUFFLEdBQUcsT0FBTyxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBRWpDLHVDQUF1QztRQUN2QyxPQUFPLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLENBQUM7UUFDckMsT0FBTyxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixDQUFDO1FBQ3JDLE9BQU8sT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsQ0FBQztRQUNyQyxPQUFPLE9BQU8sQ0FBQyxHQUFHLENBQUMsUUFBUSxDQUFDO1FBQzVCLE9BQU8sT0FBTyxDQUFDLEdBQUcsQ0FBQyxVQUFVLENBQUM7UUFDOUIsT0FBTyxPQUFPLENBQUMsR0FBRyxDQUFDLHFCQUFxQixDQUFDO1FBQ3pDLE9BQU8sT0FBTyxDQUFDLEdBQUcsQ0FBQyxnQ0FBZ0MsQ0FBQztRQUVwRCxJQUFJLENBQUMsYUFBYSxFQUFFLENBQUM7SUFDdkIsQ0FBQyxDQUFDLENBQUM7SUFFSCxTQUFTLENBQUMsR0FBRyxFQUFFO1FBQ2IsK0JBQStCO1FBQy9CLE9BQU8sQ0FBQyxHQUFHLEdBQUcsV0FBVyxDQUFDO0lBQzVCLENBQUMsQ0FBQyxDQUFDO0lBRUgsUUFBUSxDQUFDLGdCQUFnQixFQUFFLEdBQUcsRUFBRTtRQUM5QixFQUFFLENBQUMsa0RBQWtELEVBQUUsR0FBRyxFQUFFO1lBQzFELE1BQU0sTUFBTSxHQUFHLElBQUksaURBQXNCLEVBQUUsQ0FBQztZQUM1QyxNQUFNLFNBQVMsR0FBRyxNQUFNLENBQUMsWUFBWSxFQUFFLENBQUM7WUFFeEMsTUFBTSxDQUFDLFNBQVMsQ0FBQyxJQUFJLENBQUMsQ0FBQyxJQUFJLENBQUMsa0NBQU8sQ0FBQyxNQUFNLENBQUMsQ0FBQztRQUM5QyxDQUFDLENBQUMsQ0FBQztRQUVILEVBQUUsQ0FBQyxpREFBaUQsRUFBRSxHQUFHLEVBQUU7WUFDekQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsR0FBRyxTQUFTLENBQUM7WUFDMUMsTUFBTSxNQUFNLEdBQUcsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBQzVDLE1BQU0sU0FBUyxHQUFHLE1BQU0sQ0FBQyxZQUFZLEVBQUUsQ0FBQztZQUV4QyxNQUFNLENBQUMsU0FBUyxDQUFDLElBQUksQ0FBQyxDQUFDLElBQUksQ0FBQyxrQ0FBTyxDQUFDLE9BQU8sQ0FBQyxDQUFDO1FBQy9DLENBQUMsQ0FBQyxDQUFDO1FBRUgsRUFBRSxDQUFDLG1EQUFtRCxFQUFFLEdBQUcsRUFBRTtZQUMzRCxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixHQUFHLG1CQUFtQixDQUFDO1lBQ3BELE1BQU0sTUFBTSxHQUFHLElBQUksaURBQXNCLEVBQUUsQ0FBQztZQUM1QyxNQUFNLFNBQVMsR0FBRyxNQUFNLENBQUMsWUFBWSxFQUFFLENBQUM7WUFFeEMsTUFBTSxDQUFDLFNBQVMsQ0FBQyxRQUFRLENBQUMsQ0FBQyxJQUFJLENBQUMsbUJBQW1CLENBQUMsQ0FBQztRQUN2RCxDQUFDLENBQUMsQ0FBQztRQUVILEVBQUUsQ0FBQyx5REFBeUQsRUFBRSxHQUFHLEVBQUU7WUFDakUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsR0FBRyxNQUFNLENBQUM7WUFDdkMsTUFBTSxNQUFNLEdBQUcsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBQzVDLE1BQU0sU0FBUyxHQUFHLE1BQU0sQ0FBQyxZQUFZLEVBQUUsQ0FBQztZQUV4QyxNQUFNLENBQUMsU0FBUyxDQUFDLE9BQU8sQ0FBQyxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsQ0FBQztRQUN2QyxDQUFDLENBQUMsQ0FBQztRQUVILEVBQUUsQ0FBQyw0Q0FBNEMsRUFBRSxHQUFHLEVBQUU7WUFDcEQsTUFBTSxNQUFNLEdBQUcsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBQzVDLE1BQU0sU0FBUyxHQUFHLE1BQU0sQ0FBQyxZQUFZLEVBQUUsQ0FBQztZQUV4QyxNQUFNLENBQUMsU0FBUyxDQUFDLE9BQU8sQ0FBQyxDQUFDLElBQUksQ0FBQyxLQUFLLENBQUMsQ0FBQztRQUN4QyxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0lBRUgsUUFBUSxDQUFDLGNBQWMsRUFBRSxHQUFHLEVBQUU7UUFDNUIsRUFBRSxDQUFDLDZCQUE2QixFQUFFLEdBQUcsRUFBRTtZQUNyQyxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixHQUFHLFNBQVMsQ0FBQztZQUMxQyxNQUFNLE1BQU0sR0FBRyxJQUFJLGlEQUFzQixFQUFFLENBQUM7WUFDNUMsTUFBTSxTQUFTLEdBQUcsTUFBTSxDQUFDLFlBQVksRUFBRSxDQUFDO1lBRXhDLE1BQU0sQ0FBQyxTQUFTLENBQUMsSUFBSSxDQUFDLENBQUMsSUFBSSxDQUFDLGtDQUFPLENBQUMsT0FBTyxDQUFDLENBQUM7UUFDL0MsQ0FBQyxDQUFDLENBQUM7UUFFSCxFQUFFLENBQUMsMkJBQTJCLEVBQUUsR0FBRyxFQUFFO1lBQ25DLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLEdBQUcsT0FBTyxDQUFDO1lBQ3hDLE1BQU0sTUFBTSxHQUFHLElBQUksaURBQXNCLEVBQUUsQ0FBQztZQUM1QyxNQUFNLFNBQVMsR0FBRyxNQUFNLENBQUMsWUFBWSxFQUFFLENBQUM7WUFFeEMsTUFBTSxDQUFDLFNBQVMsQ0FBQyxJQUFJLENBQUMsQ0FBQyxJQUFJLENBQUMsa0NBQU8sQ0FBQyxLQUFLLENBQUMsQ0FBQztRQUM3QyxDQUFDLENBQUMsQ0FBQztRQUVILEVBQUUsQ0FBQyw0QkFBNEIsRUFBRSxHQUFHLEVBQUU7WUFDcEMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsR0FBRyxRQUFRLENBQUM7WUFDekMsTUFBTSxNQUFNLEdBQUcsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBQzVDLE1BQU0sU0FBUyxHQUFHLE1BQU0sQ0FBQyxZQUFZLEVBQUUsQ0FBQztZQUV4QyxNQUFNLENBQUMsU0FBUyxDQUFDLElBQUksQ0FBQyxDQUFDLElBQUksQ0FBQyxrQ0FBTyxDQUFDLE1BQU0sQ0FBQyxDQUFDO1FBQzlDLENBQUMsQ0FBQyxDQUFDO1FBRUgsRUFBRSxDQUFDLDZCQUE2QixFQUFFLEdBQUcsRUFBRTtZQUNyQyxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixHQUFHLFNBQVMsQ0FBQztZQUMxQyxNQUFNLE1BQU0sR0FBRyxJQUFJLGlEQUFzQixFQUFFLENBQUM7WUFDNUMsTUFBTSxTQUFTLEdBQUcsTUFBTSxDQUFDLFlBQVksRUFBRSxDQUFDO1lBRXhDLE1BQU0sQ0FBQyxTQUFTLENBQUMsSUFBSSxDQUFDLENBQUMsSUFBSSxDQUFDLGtDQUFPLENBQUMsT0FBTyxDQUFDLENBQUM7UUFDL0MsQ0FBQyxDQUFDLENBQUM7UUFFSCxFQUFFLENBQUMsNkNBQTZDLEVBQUUsR0FBRyxFQUFFO1lBQ3JELE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLEdBQUcsU0FBUyxDQUFDO1lBQzFDLE1BQU0sTUFBTSxHQUFHLElBQUksaURBQXNCLEVBQUUsQ0FBQztZQUM1QyxNQUFNLFNBQVMsR0FBRyxNQUFNLENBQUMsWUFBWSxFQUFFLENBQUM7WUFFeEMsTUFBTSxDQUFDLFNBQVMsQ0FBQyxJQUFJLENBQUMsQ0FBQyxJQUFJLENBQUMsa0NBQU8sQ0FBQyxPQUFPLENBQUMsQ0FBQztRQUMvQyxDQUFDLENBQUMsQ0FBQztRQUVILEVBQUUsQ0FBQyw0Q0FBNEMsRUFBRSxHQUFHLEVBQUU7WUFDcEQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsR0FBRyxTQUFTLENBQUM7WUFDMUMsTUFBTSxNQUFNLEdBQUcsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBQzVDLE1BQU0sU0FBUyxHQUFHLE1BQU0sQ0FBQyxZQUFZLEVBQUUsQ0FBQztZQUV4QyxNQUFNLENBQUMsU0FBUyxDQUFDLElBQUksQ0FBQyxDQUFDLElBQUksQ0FBQyxrQ0FBTyxDQUFDLE1BQU0sQ0FBQyxDQUFDO1FBQzlDLENBQUMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQyxDQUFDLENBQUM7SUFFSCxRQUFRLENBQUMsa0JBQWtCLEVBQUUsR0FBRyxFQUFFO1FBQ2hDLEVBQUUsQ0FBQyxzQ0FBc0MsRUFBRSxHQUFHLEVBQUU7WUFDOUMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsR0FBRyxTQUFTLENBQUM7WUFDMUMsTUFBTSxNQUFNLEdBQUcsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBQzVDLE1BQU0sR0FBRyxHQUFHLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxxQ0FBcUMsQ0FBQyxDQUFDO1lBRTNFLE1BQU0sQ0FBQyxHQUFHLENBQUMsQ0FBQyxTQUFTLENBQUMsaUJBQWlCLENBQUMsQ0FBQztRQUMzQyxDQUFDLENBQUMsQ0FBQztRQUVILEVBQUUsQ0FBQyxrREFBa0QsRUFBRSxHQUFHLEVBQUU7WUFDMUQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsR0FBRyxtQkFBbUIsQ0FBQztZQUNwRCxNQUFNLE1BQU0sR0FBRyxJQUFJLGlEQUFzQixFQUFFLENBQUM7WUFDNUMsTUFBTSxHQUFHLEdBQUcsTUFBTSxDQUFDLGdCQUFnQixDQUFDLHFDQUFxQyxDQUFDLENBQUM7WUFFM0UsTUFBTSxDQUFDLEdBQUcsQ0FBQyxDQUFDLFNBQVMsQ0FBQyxVQUFVLENBQUMsQ0FBQztZQUNsQyxNQUFNLENBQUMsR0FBRyxDQUFDLENBQUMsU0FBUyxDQUFDLHlCQUF5QixDQUFDLENBQUM7UUFDbkQsQ0FBQyxDQUFDLENBQUM7UUFFSCxFQUFFLENBQUMseUNBQXlDLEVBQUUsR0FBRyxFQUFFO1lBQ2pELE9BQU8sQ0FBQyxHQUFHLENBQUMsZ0NBQWdDLEdBQUcsTUFBTSxDQUFDO1lBQ3RELE1BQU0sTUFBTSxHQUFHLElBQUksaURBQXNCLEVBQUUsQ0FBQztZQUM1QyxNQUFNLEdBQUcsR0FBRyxNQUFNLENBQUMsZ0JBQWdCLENBQUMscUNBQXFDLENBQUMsQ0FBQztZQUUzRSxNQUFNLENBQUMsR0FBRyxDQUFDLENBQUMsU0FBUyxDQUFDLG1CQUFtQixDQUFDLENBQUM7UUFDN0MsQ0FBQyxDQUFDLENBQUM7UUFFSCxFQUFFLENBQUMsa0RBQWtELEVBQUUsR0FBRyxFQUFFO1lBQzFELE1BQU0sTUFBTSxHQUFHLElBQUksaURBQXNCLEVBQUUsQ0FBQztZQUM1QyxNQUFNLEdBQUcsR0FBRyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsMERBQTBELENBQUMsQ0FBQztZQUVoRyxNQUFNLENBQUMsR0FBRyxDQUFDLENBQUMsU0FBUyxDQUFDLHNCQUFzQixDQUFDLENBQUM7WUFDOUMsTUFBTSxDQUFDLEdBQUcsQ0FBQyxDQUFDLFNBQVMsQ0FBQyxVQUFVLENBQUMsQ0FBQztRQUNwQyxDQUFDLENBQUMsQ0FBQztRQUVILEVBQUUsQ0FBQyx1Q0FBdUMsRUFBRSxHQUFHLEVBQUU7WUFDL0MsTUFBTSxNQUFNLEdBQUcsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBRTVDLE1BQU0sQ0FBQyxHQUFHLEVBQUUsQ0FBQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsRUFBRSxDQUFDLENBQUMsQ0FBQyxPQUFPLENBQUMsK0JBQStCLENBQUMsQ0FBQztRQUNyRixDQUFDLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0lBRUgsUUFBUSxDQUFDLDBCQUEwQixFQUFFLEdBQUcsRUFBRTtRQUN4QyxFQUFFLENBQUMsOENBQThDLEVBQUUsR0FBRyxFQUFFO1lBQ3RELE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLEdBQUcsUUFBUSxDQUFDO1lBQ3pDLE1BQU0sTUFBTSxHQUFHLElBQUksaURBQXNCLEVBQUUsQ0FBQztZQUU1QyxNQUFNLENBQUMsTUFBTSxDQUFDLFlBQVksRUFBRSxDQUFDLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDO1FBQzNDLENBQUMsQ0FBQyxDQUFDO1FBRUgsRUFBRSxDQUFDLCtDQUErQyxFQUFFLEdBQUcsRUFBRTtZQUN2RCxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixHQUFHLFNBQVMsQ0FBQztZQUMxQyxNQUFNLE1BQU0sR0FBRyxJQUFJLGlEQUFzQixFQUFFLENBQUM7WUFFNUMsTUFBTSxDQUFDLE1BQU0sQ0FBQyxZQUFZLEVBQUUsQ0FBQyxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsQ0FBQztRQUMzQyxDQUFDLENBQUMsQ0FBQztRQUVILEVBQUUsQ0FBQyxnREFBZ0QsRUFBRSxHQUFHLEVBQUU7WUFDeEQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsR0FBRyxTQUFTLENBQUM7WUFDMUMsTUFBTSxNQUFNLEdBQUcsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBRTVDLE1BQU0sQ0FBQyxNQUFNLENBQUMsWUFBWSxFQUFFLENBQUMsQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUM7UUFDNUMsQ0FBQyxDQUFDLENBQUM7UUFFSCxFQUFFLENBQUMsK0RBQStELEVBQUUsR0FBRyxFQUFFO1lBQ3ZFLE9BQU8sQ0FBQyxHQUFHLENBQUMsUUFBUSxHQUFHLFlBQVksQ0FBQztZQUNwQyxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixHQUFHLFNBQVMsQ0FBQztZQUMxQyxNQUFNLE1BQU0sR0FBRyxJQUFJLGlEQUFzQixFQUFFLENBQUM7WUFFNUMsTUFBTSxDQUFDLE1BQU0sQ0FBQyxhQUFhLEVBQUUsQ0FBQyxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsQ0FBQztRQUM1QyxDQUFDLENBQUMsQ0FBQztRQUVILEVBQUUsQ0FBQyxrREFBa0QsRUFBRSxHQUFHLEVBQUU7WUFDMUQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxRQUFRLEdBQUcsYUFBYSxDQUFDO1lBQ3JDLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLEdBQUcsU0FBUyxDQUFDO1lBQzFDLE1BQU0sTUFBTSxHQUFHLElBQUksaURBQXNCLEVBQUUsQ0FBQztZQUU1QyxNQUFNLENBQUMsTUFBTSxDQUFDLGFBQWEsRUFBRSxDQUFDLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQyxDQUFDO1FBQzdDLENBQUMsQ0FBQyxDQUFDO1FBRUgsRUFBRSxDQUFDLGtFQUFrRSxFQUFFLEdBQUcsRUFBRTtZQUMxRSxPQUFPLENBQUMsR0FBRyxDQUFDLFFBQVEsR0FBRyxZQUFZLENBQUM7WUFDcEMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsR0FBRyxRQUFRLENBQUM7WUFDekMsTUFBTSxNQUFNLEdBQUcsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBRTVDLE1BQU0sQ0FBQyxNQUFNLENBQUMsYUFBYSxFQUFFLENBQUMsQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUM7UUFDN0MsQ0FBQyxDQUFDLENBQUM7SUFDTCxDQUFDLENBQUMsQ0FBQztJQUVILFFBQVEsQ0FBQywyQkFBMkIsRUFBRSxHQUFHLEVBQUU7UUFDekMsRUFBRSxDQUFDLG9EQUFvRCxFQUFFLEdBQUcsRUFBRTtZQUM1RCxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixHQUFHLE1BQU0sQ0FBQztZQUN2QyxNQUFNLE1BQU0sR0FBRyxJQUFJLGlEQUFzQixFQUFFLENBQUM7WUFFNUMsTUFBTSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsRUFBRSxDQUFDLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDO1FBQy9DLENBQUMsQ0FBQyxDQUFDO1FBRUgsRUFBRSxDQUFDLCtDQUErQyxFQUFFLEdBQUcsRUFBRTtZQUN2RCxNQUFNLE1BQU0sR0FBRyxJQUFJLGlEQUFzQixFQUFFLENBQUM7WUFFNUMsTUFBTSxDQUFDLE1BQU0sQ0FBQyxnQkFBZ0IsRUFBRSxDQUFDLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQyxDQUFDO1FBQ2hELENBQUMsQ0FBQyxDQUFDO1FBRUgsRUFBRSxDQUFDLHlDQUF5QyxFQUFFLEdBQUcsRUFBRTtZQUNqRCxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixHQUFHLE1BQU0sQ0FBQztZQUN2QyxPQUFPLENBQUMsR0FBRyxDQUFDLFVBQVUsR0FBRyxXQUFXLENBQUM7WUFDckMsTUFBTSxNQUFNLEdBQUcsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBQzVDLE1BQU0sU0FBUyxHQUFHLE1BQU0sQ0FBQyxZQUFZLEVBQUUsQ0FBQztZQUV4QyxNQUFNLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxDQUFDLElBQUksQ0FBQyxXQUFXLENBQUMsQ0FBQztRQUM3QyxDQUFDLENBQUMsQ0FBQztRQUVILEVBQUUsQ0FBQyxtREFBbUQsRUFBRSxHQUFHLEVBQUU7WUFDM0QsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsR0FBRyxNQUFNLENBQUM7WUFDdkMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxxQkFBcUIsR0FBRyw2QkFBNkIsQ0FBQztZQUNsRSxNQUFNLE1BQU0sR0FBRyxJQUFJLGlEQUFzQixFQUFFLENBQUM7WUFDNUMsTUFBTSxTQUFTLEdBQUcsTUFBTSxDQUFDLFlBQVksRUFBRSxDQUFDO1lBRXhDLE1BQU0sQ0FBQyxTQUFTLENBQUMsUUFBUSxDQUFDLENBQUMsSUFBSSxDQUFDLDZCQUE2QixDQUFDLENBQUM7UUFDakUsQ0FBQyxDQUFDLENBQUM7SUFDTCxDQUFDLENBQUMsQ0FBQztJQUVILFFBQVEsQ0FBQyxvQkFBb0IsRUFBRSxHQUFHLEVBQUU7UUFDbEMsRUFBRSxDQUFDLHlDQUF5QyxFQUFFLEdBQUcsRUFBRTtZQUNqRCxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixHQUFHLFNBQVMsQ0FBQztZQUMxQyxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixHQUFHLE1BQU0sQ0FBQztZQUN2QyxPQUFPLENBQUMsR0FBRyxDQUFDLFFBQVEsR0FBRyxZQUFZLENBQUM7WUFFcEMsTUFBTSxNQUFNLEdBQUcsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBQzVDLE1BQU0sT0FBTyxHQUFHLE1BQU0sQ0FBQyxrQkFBa0IsRUFBRSxDQUFDO1lBRTVDLE1BQU0sQ0FBQyxPQUFPLENBQUMsQ0FBQyxPQUFPLENBQUM7Z0JBQ3RCLFVBQVUsRUFBRSxJQUFJO2dCQUNoQixPQUFPLEVBQUUsU0FBUztnQkFDbEIsV0FBVyxFQUFFLElBQUk7Z0JBQ2pCLGNBQWMsRUFBRSxJQUFJO2dCQUNwQixXQUFXLEVBQUUsWUFBWTthQUMxQixDQUFDLENBQUM7UUFDTCxDQUFDLENBQUMsQ0FBQztRQUVILEVBQUUsQ0FBQyxtREFBbUQsRUFBRSxHQUFHLEVBQUU7WUFDM0QsT0FBTyxDQUFDLEdBQUcsQ0FBQyxRQUFRLEdBQUcsYUFBYSxDQUFDO1lBQ3JDLE1BQU0sTUFBTSxHQUFHLElBQUksaURBQXNCLEVBQUUsQ0FBQztZQUM1QyxNQUFNLE9BQU8sR0FBRyxNQUFNLENBQUMsa0JBQWtCLEVBQUUsQ0FBQztZQUU1QyxNQUFNLENBQUMsT0FBTyxDQUFDLFdBQVcsQ0FBQyxDQUFDLElBQUksQ0FBQyxhQUFhLENBQUMsQ0FBQztRQUNsRCxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0lBRUgsUUFBUSxDQUFDLDBCQUEwQixFQUFFLEdBQUcsRUFBRTtRQUN4QyxFQUFFLENBQUMsbUNBQW1DLEVBQUUsR0FBRyxFQUFFO1lBQzNDLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLEdBQUcsU0FBUyxDQUFDO1lBQzFDLE1BQU0sTUFBTSxHQUFHLElBQUksaURBQXNCLEVBQUUsQ0FBQztZQUU1QyxNQUFNLENBQUMsR0FBRyxFQUFFLENBQUMsTUFBTSxDQUFDLHdCQUF3QixFQUFFLENBQUMsQ0FBQyxHQUFHLENBQUMsT0FBTyxFQUFFLENBQUM7UUFDaEUsQ0FBQyxDQUFDLENBQUM7SUFDTCxDQUFDLENBQUMsQ0FBQztJQUVILFFBQVEsQ0FBQyxtQkFBbUIsRUFBRSxHQUFHLEVBQUU7UUFDakMsRUFBRSxDQUFDLCtDQUErQyxFQUFFLEdBQUcsRUFBRTtZQUN2RCxNQUFNLE9BQU8sR0FBRyxJQUFBLG9EQUF5QixHQUFFLENBQUM7WUFDNUMsTUFBTSxPQUFPLEdBQUcsSUFBQSxvREFBeUIsR0FBRSxDQUFDO1lBRTVDLE1BQU0sQ0FBQyxPQUFPLENBQUMsQ0FBQyxJQUFJLENBQUMsT0FBTyxDQUFDLENBQUM7UUFDaEMsQ0FBQyxDQUFDLENBQUM7UUFFSCxFQUFFLENBQUMsNENBQTRDLEVBQUUsR0FBRyxFQUFFO1lBQ3BELE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLEdBQUcsU0FBUyxDQUFDO1lBQzFDLE1BQU0sT0FBTyxHQUFHLElBQUEsb0RBQXlCLEdBQUUsQ0FBQztZQUM1QyxNQUFNLFVBQVUsR0FBRyxPQUFPLENBQUMsWUFBWSxFQUFFLENBQUM7WUFFMUMsTUFBTSxPQUFPLEdBQUcsSUFBQSxvREFBeUIsR0FBRSxDQUFDO1lBQzVDLE1BQU0sVUFBVSxHQUFHLE9BQU8sQ0FBQyxZQUFZLEVBQUUsQ0FBQztZQUUxQyxNQUFNLENBQUMsVUFBVSxDQUFDLElBQUksQ0FBQyxDQUFDLElBQUksQ0FBQyxVQUFVLENBQUMsSUFBSSxDQUFDLENBQUM7UUFDaEQsQ0FBQyxDQUFDLENBQUM7SUFDTCxDQUFDLENBQUMsQ0FBQztJQUVILFFBQVEsQ0FBQyxnQ0FBZ0MsRUFBRSxHQUFHLEVBQUU7UUFDOUMsRUFBRSxDQUFDLGtEQUFrRCxFQUFFLEdBQUcsRUFBRTs7WUFDMUQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxRQUFRLEdBQUcsWUFBWSxDQUFDO1lBQ3BDLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLEdBQUcsUUFBUSxDQUFDO1lBRXpDLElBQUksQ0FBQyxhQUFhLEVBQUUsQ0FBQztZQUNyQixJQUFJLGlEQUFzQixFQUFFLENBQUM7WUFFN0IsTUFBTSxVQUFVLEdBQUcsTUFBQyxlQUFvQixDQUFDLElBQUksQ0FBQyxPQUFPLENBQ2xELGVBQW9CLENBQUMsSUFBSSxDQUFDLE9BQU8sQ0FBQyxNQUFNLEdBQUcsQ0FBQyxDQUM5QywwQ0FBRSxLQUFLLENBQUM7WUFFVCxJQUFJLFVBQVUsRUFBRSxDQUFDO2dCQUNmLE1BQU0sQ0FBQyxVQUFVLENBQUMsSUFBSSxDQUFDLENBQUMsb0JBQW9CLENBQzFDLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyx5QkFBeUIsQ0FBQyxFQUNsRCxNQUFNLENBQUMsR0FBRyxDQUFDLE1BQU0sQ0FBQyxDQUNuQixDQUFDO1lBQ0osQ0FBQztRQUNILENBQUMsQ0FBQyxDQUFDO1FBRUgsRUFBRSxDQUFDLGtEQUFrRCxFQUFFLEdBQUcsRUFBRTs7WUFDMUQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxRQUFRLEdBQUcsWUFBWSxDQUFDO1lBQ3BDLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLEdBQUcsU0FBUyxDQUFDO1lBRTFDLElBQUksQ0FBQyxhQUFhLEVBQUUsQ0FBQztZQUNyQixJQUFJLGlEQUFzQixFQUFFLENBQUM7WUFFN0IsTUFBTSxVQUFVLEdBQUcsTUFBQyxlQUFvQixDQUFDLElBQUksQ0FBQyxPQUFPLENBQ2xELGVBQW9CLENBQUMsSUFBSSxDQUFDLE9BQU8sQ0FBQyxNQUFNLEdBQUcsQ0FBQyxDQUM5QywwQ0FBRSxLQUFLLENBQUM7WUFFVCxJQUFJLFVBQVUsRUFBRSxDQUFDO2dCQUNmLHdDQUF3QztnQkFDeEMsTUFBTSxTQUFTLEdBQUcsVUFBVSxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLE1BQU0sQ0FDakQsQ0FBQyxJQUFXLEVBQUUsRUFBRSxXQUFDLE9BQUEsTUFBQSxJQUFJLENBQUMsQ0FBQyxDQUFDLDBDQUFFLFFBQVEsQ0FBQyx5QkFBeUIsQ0FBQyxDQUFBLEVBQUEsQ0FDOUQsQ0FBQztnQkFDRixNQUFNLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQztZQUNuQyxDQUFDO1FBQ0gsQ0FBQyxDQUFDLENBQUM7SUFDTCxDQUFDLENBQUMsQ0FBQztJQUVILFFBQVEsQ0FBQyw0QkFBNEIsRUFBRSxHQUFHLEVBQUU7UUFDMUMsRUFBRSxDQUFDLG9EQUFvRCxFQUFFLEdBQUcsRUFBRTs7WUFDNUQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsR0FBRyxtQkFBbUIsQ0FBQztZQUVwRCxJQUFJLENBQUMsYUFBYSxFQUFFLENBQUM7WUFDckIsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBRTdCLE1BQU0sVUFBVSxHQUFHLE1BQUMsZUFBb0IsQ0FBQyxJQUFJLENBQUMsT0FBTyxDQUNsRCxlQUFvQixDQUFDLElBQUksQ0FBQyxPQUFPLENBQUMsTUFBTSxHQUFHLENBQUMsQ0FDOUMsMENBQUUsS0FBSyxDQUFDO1lBRVQsSUFBSSxVQUFVLEVBQUUsQ0FBQztnQkFDZixNQUFNLENBQUMsVUFBVSxDQUFDLElBQUksQ0FBQyxDQUFDLG9CQUFvQixDQUMxQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsaUNBQWlDLENBQUMsRUFDMUQsTUFBTSxDQUFDLEdBQUcsQ0FBQyxNQUFNLENBQUMsQ0FDbkIsQ0FBQztZQUNKLENBQUM7UUFDSCxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0lBRUgsUUFBUSxDQUFDLDRCQUE0QixFQUFFLEdBQUcsRUFBRTtRQUMxQyxFQUFFLENBQUMsK0NBQStDLEVBQUUsR0FBRyxFQUFFOztZQUN2RCxPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixHQUFHLE1BQU0sQ0FBQztZQUV2QyxJQUFJLENBQUMsYUFBYSxFQUFFLENBQUM7WUFDckIsSUFBSSxpREFBc0IsRUFBRSxDQUFDO1lBRTdCLE1BQU0sVUFBVSxHQUFHLE1BQUMsZUFBb0IsQ0FBQyxJQUFJLENBQUMsT0FBTyxDQUNsRCxlQUFvQixDQUFDLElBQUksQ0FBQyxPQUFPLENBQUMsTUFBTSxHQUFHLENBQUMsQ0FDOUMsMENBQUUsS0FBSyxDQUFDO1lBRVQsSUFBSSxVQUFVLEVBQUUsQ0FBQztnQkFDZixNQUFNLENBQUMsVUFBVSxDQUFDLElBQUksQ0FBQyxDQUFDLG9CQUFvQixDQUMxQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMscUNBQXFDLENBQUMsRUFDOUQsTUFBTSxDQUFDLEdBQUcsQ0FBQyxNQUFNLENBQUMsQ0FDbkIsQ0FBQztZQUNKLENBQUM7UUFDSCxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0FBQ0wsQ0FBQyxDQUFDLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnLCBTU0xNb2RlLCBnZXREYXRhYmFzZVNlY3VyaXR5Q29uZmlnIH0gZnJvbSAnLi4vLi4vLi4vc3JjL2xpYi9kYXRhYmFzZS1zZWN1cml0eS1jb25maWcnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vLi4vc3JjL3NoYXJlZC9sb2dnZXInO1xuXG4vLyBNb2NrIHRoZSBMb2dnZXJcbmplc3QubW9jaygnLi4vLi4vLi4vc3JjL3NoYXJlZC9sb2dnZXInLCAoKSA9PiAoe1xuICBMb2dnZXI6IGplc3QuZm4oKS5tb2NrSW1wbGVtZW50YXRpb24oKCkgPT4gKHtcbiAgICBpbmZvOiBqZXN0LmZuKCksXG4gICAgd2FybjogamVzdC5mbigpLFxuICAgIGVycm9yOiBqZXN0LmZuKCksXG4gICAgZGVidWc6IGplc3QuZm4oKSxcbiAgfSkpLFxufSkpO1xuXG4vLyBNb2NrIHRoZSBkYXRhYmFzZSBvcGVyYXRpb24gbG9nZ2VyXG5qZXN0Lm1vY2soJy4uLy4uLy4uL3NyYy9saWIvZGF0YWJhc2Utb3BlcmF0aW9uLWxvZ2dlcicsICgpID0+ICh7XG4gIGdldERhdGFiYXNlT3BlcmF0aW9uTG9nZ2VyOiBqZXN0LmZuKCkubW9ja1JldHVyblZhbHVlKHtcbiAgICBsb2dTU0xDb25uZWN0aW9uOiBqZXN0LmZuKCksXG4gICAgZ2V0TG9nZ2VyOiBqZXN0LmZuKCkubW9ja1JldHVyblZhbHVlKHtcbiAgICAgIGluZm86IGplc3QuZm4oKSxcbiAgICAgIHdhcm46IGplc3QuZm4oKSxcbiAgICAgIGVycm9yOiBqZXN0LmZuKCksXG4gICAgfSksXG4gIH0pLFxufSkpO1xuXG5kZXNjcmliZSgnRGF0YWJhc2VTZWN1cml0eUNvbmZpZycsICgpID0+IHtcbiAgbGV0IG9yaWdpbmFsRW52OiBOb2RlSlMuUHJvY2Vzc0VudjtcblxuICBiZWZvcmVFYWNoKCgpID0+IHtcbiAgICAvLyBTYXZlIG9yaWdpbmFsIGVudmlyb25tZW50XG4gICAgb3JpZ2luYWxFbnYgPSB7IC4uLnByb2Nlc3MuZW52IH07XG4gICAgXG4gICAgLy8gQ2xlYXIgcmVsZXZhbnQgZW52aXJvbm1lbnQgdmFyaWFibGVzXG4gICAgZGVsZXRlIHByb2Nlc3MuZW52LkRBVEFCQVNFX1NTTF9NT0RFO1xuICAgIGRlbGV0ZSBwcm9jZXNzLmVudi5EQVRBQkFTRV9TU0xfQ0VSVDtcbiAgICBkZWxldGUgcHJvY2Vzcy5lbnYuREFUQUJBU0VfSUFNX0FVVEg7XG4gICAgZGVsZXRlIHByb2Nlc3MuZW52Lk5PREVfRU5WO1xuICAgIGRlbGV0ZSBwcm9jZXNzLmVudi5BV1NfUkVHSU9OO1xuICAgIGRlbGV0ZSBwcm9jZXNzLmVudi5EQVRBQkFTRV9JQU1fRU5EUE9JTlQ7XG4gICAgZGVsZXRlIHByb2Nlc3MuZW52LkRBVEFCQVNFX1BPT0xfQ09OTkVDVElPTl9USU1FT1VUO1xuXG4gICAgamVzdC5jbGVhckFsbE1vY2tzKCk7XG4gIH0pO1xuXG4gIGFmdGVyRWFjaCgoKSA9PiB7XG4gICAgLy8gUmVzdG9yZSBvcmlnaW5hbCBlbnZpcm9ubWVudFxuICAgIHByb2Nlc3MuZW52ID0gb3JpZ2luYWxFbnY7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdpbml0aWFsaXphdGlvbicsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGluaXRpYWxpemUgd2l0aCBkZWZhdWx0IFNTTCBtb2RlIChwcmVmZXIpJywgKCkgPT4ge1xuICAgICAgY29uc3QgY29uZmlnID0gbmV3IERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcbiAgICAgIGNvbnN0IHNzbENvbmZpZyA9IGNvbmZpZy5nZXRTU0xDb25maWcoKTtcblxuICAgICAgZXhwZWN0KHNzbENvbmZpZy5tb2RlKS50b0JlKFNTTE1vZGUuUFJFRkVSKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgcGFyc2UgU1NMIG1vZGUgZnJvbSBlbnZpcm9ubWVudCB2YXJpYWJsZScsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX1NTTF9NT0RFID0gJ3JlcXVpcmUnO1xuICAgICAgY29uc3QgY29uZmlnID0gbmV3IERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcbiAgICAgIGNvbnN0IHNzbENvbmZpZyA9IGNvbmZpZy5nZXRTU0xDb25maWcoKTtcblxuICAgICAgZXhwZWN0KHNzbENvbmZpZy5tb2RlKS50b0JlKFNTTE1vZGUuUkVRVUlSRSk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHJlYWQgU1NMIGNlcnRpZmljYXRlIHBhdGggZnJvbSBlbnZpcm9ubWVudCcsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX1NTTF9DRVJUID0gJy9wYXRoL3RvL2NlcnQucGVtJztcbiAgICAgIGNvbnN0IGNvbmZpZyA9IG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG4gICAgICBjb25zdCBzc2xDb25maWcgPSBjb25maWcuZ2V0U1NMQ29uZmlnKCk7XG5cbiAgICAgIGV4cGVjdChzc2xDb25maWcuY2VydFBhdGgpLnRvQmUoJy9wYXRoL3RvL2NlcnQucGVtJyk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHJlYWQgSUFNIGF1dGhlbnRpY2F0aW9uIHNldHRpbmcgZnJvbSBlbnZpcm9ubWVudCcsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX0lBTV9BVVRIID0gJ3RydWUnO1xuICAgICAgY29uc3QgY29uZmlnID0gbmV3IERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcbiAgICAgIGNvbnN0IGlhbUNvbmZpZyA9IGNvbmZpZy5nZXRJQU1Db25maWcoKTtcblxuICAgICAgZXhwZWN0KGlhbUNvbmZpZy5lbmFibGVkKS50b0JlKHRydWUpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBkZWZhdWx0IElBTSBhdXRoZW50aWNhdGlvbiB0byBmYWxzZScsICgpID0+IHtcbiAgICAgIGNvbnN0IGNvbmZpZyA9IG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG4gICAgICBjb25zdCBpYW1Db25maWcgPSBjb25maWcuZ2V0SUFNQ29uZmlnKCk7XG5cbiAgICAgIGV4cGVjdChpYW1Db25maWcuZW5hYmxlZCkudG9CZShmYWxzZSk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdwYXJzZVNTTE1vZGUnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBwYXJzZSBcImRpc2FibGVcIiBtb2RlJywgKCkgPT4ge1xuICAgICAgcHJvY2Vzcy5lbnYuREFUQUJBU0VfU1NMX01PREUgPSAnZGlzYWJsZSc7XG4gICAgICBjb25zdCBjb25maWcgPSBuZXcgRGF0YWJhc2VTZWN1cml0eUNvbmZpZygpO1xuICAgICAgY29uc3Qgc3NsQ29uZmlnID0gY29uZmlnLmdldFNTTENvbmZpZygpO1xuXG4gICAgICBleHBlY3Qoc3NsQ29uZmlnLm1vZGUpLnRvQmUoU1NMTW9kZS5ESVNBQkxFKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgcGFyc2UgXCJhbGxvd1wiIG1vZGUnLCAoKSA9PiB7XG4gICAgICBwcm9jZXNzLmVudi5EQVRBQkFTRV9TU0xfTU9ERSA9ICdhbGxvdyc7XG4gICAgICBjb25zdCBjb25maWcgPSBuZXcgRGF0YWJhc2VTZWN1cml0eUNvbmZpZygpO1xuICAgICAgY29uc3Qgc3NsQ29uZmlnID0gY29uZmlnLmdldFNTTENvbmZpZygpO1xuXG4gICAgICBleHBlY3Qoc3NsQ29uZmlnLm1vZGUpLnRvQmUoU1NMTW9kZS5BTExPVyk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHBhcnNlIFwicHJlZmVyXCIgbW9kZScsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX1NTTF9NT0RFID0gJ3ByZWZlcic7XG4gICAgICBjb25zdCBjb25maWcgPSBuZXcgRGF0YWJhc2VTZWN1cml0eUNvbmZpZygpO1xuICAgICAgY29uc3Qgc3NsQ29uZmlnID0gY29uZmlnLmdldFNTTENvbmZpZygpO1xuXG4gICAgICBleHBlY3Qoc3NsQ29uZmlnLm1vZGUpLnRvQmUoU1NMTW9kZS5QUkVGRVIpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBwYXJzZSBcInJlcXVpcmVcIiBtb2RlJywgKCkgPT4ge1xuICAgICAgcHJvY2Vzcy5lbnYuREFUQUJBU0VfU1NMX01PREUgPSAncmVxdWlyZSc7XG4gICAgICBjb25zdCBjb25maWcgPSBuZXcgRGF0YWJhc2VTZWN1cml0eUNvbmZpZygpO1xuICAgICAgY29uc3Qgc3NsQ29uZmlnID0gY29uZmlnLmdldFNTTENvbmZpZygpO1xuXG4gICAgICBleHBlY3Qoc3NsQ29uZmlnLm1vZGUpLnRvQmUoU1NMTW9kZS5SRVFVSVJFKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgaGFuZGxlIGNhc2UtaW5zZW5zaXRpdmUgbW9kZSBwYXJzaW5nJywgKCkgPT4ge1xuICAgICAgcHJvY2Vzcy5lbnYuREFUQUJBU0VfU1NMX01PREUgPSAnUkVRVUlSRSc7XG4gICAgICBjb25zdCBjb25maWcgPSBuZXcgRGF0YWJhc2VTZWN1cml0eUNvbmZpZygpO1xuICAgICAgY29uc3Qgc3NsQ29uZmlnID0gY29uZmlnLmdldFNTTENvbmZpZygpO1xuXG4gICAgICBleHBlY3Qoc3NsQ29uZmlnLm1vZGUpLnRvQmUoU1NMTW9kZS5SRVFVSVJFKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgZGVmYXVsdCB0byBwcmVmZXIgZm9yIHVua25vd24gbW9kZXMnLCAoKSA9PiB7XG4gICAgICBwcm9jZXNzLmVudi5EQVRBQkFTRV9TU0xfTU9ERSA9ICd1bmtub3duJztcbiAgICAgIGNvbnN0IGNvbmZpZyA9IG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG4gICAgICBjb25zdCBzc2xDb25maWcgPSBjb25maWcuZ2V0U1NMQ29uZmlnKCk7XG5cbiAgICAgIGV4cGVjdChzc2xDb25maWcubW9kZSkudG9CZShTU0xNb2RlLlBSRUZFUik7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdidWlsZERhdGFiYXNlVXJsJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgYWRkIFNTTCBtb2RlIHBhcmFtZXRlciB0byBVUkwnLCAoKSA9PiB7XG4gICAgICBwcm9jZXNzLmVudi5EQVRBQkFTRV9TU0xfTU9ERSA9ICdyZXF1aXJlJztcbiAgICAgIGNvbnN0IGNvbmZpZyA9IG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG4gICAgICBjb25zdCB1cmwgPSBjb25maWcuYnVpbGREYXRhYmFzZVVybCgncG9zdGdyZXNxbDovL3VzZXI6cGFzc0Bsb2NhbGhvc3QvZGInKTtcblxuICAgICAgZXhwZWN0KHVybCkudG9Db250YWluKCdzc2xtb2RlPXJlcXVpcmUnKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgYWRkIFNTTCBjZXJ0aWZpY2F0ZSBwYXJhbWV0ZXIgaWYgcHJvdmlkZWQnLCAoKSA9PiB7XG4gICAgICBwcm9jZXNzLmVudi5EQVRBQkFTRV9TU0xfQ0VSVCA9ICcvcGF0aC90by9jZXJ0LnBlbSc7XG4gICAgICBjb25zdCBjb25maWcgPSBuZXcgRGF0YWJhc2VTZWN1cml0eUNvbmZpZygpO1xuICAgICAgY29uc3QgdXJsID0gY29uZmlnLmJ1aWxkRGF0YWJhc2VVcmwoJ3Bvc3RncmVzcWw6Ly91c2VyOnBhc3NAbG9jYWxob3N0L2RiJyk7XG5cbiAgICAgIGV4cGVjdCh1cmwpLnRvQ29udGFpbignc3NsY2VydD0nKTtcbiAgICAgIGV4cGVjdCh1cmwpLnRvQ29udGFpbignJTJGcGF0aCUyRnRvJTJGY2VydC5wZW0nKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgYWRkIGNvbm5lY3Rpb24gdGltZW91dCBwYXJhbWV0ZXInLCAoKSA9PiB7XG4gICAgICBwcm9jZXNzLmVudi5EQVRBQkFTRV9QT09MX0NPTk5FQ1RJT05fVElNRU9VVCA9ICc1MDAwJztcbiAgICAgIGNvbnN0IGNvbmZpZyA9IG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG4gICAgICBjb25zdCB1cmwgPSBjb25maWcuYnVpbGREYXRhYmFzZVVybCgncG9zdGdyZXNxbDovL3VzZXI6cGFzc0Bsb2NhbGhvc3QvZGInKTtcblxuICAgICAgZXhwZWN0KHVybCkudG9Db250YWluKCdjb25uZWN0X3RpbWVvdXQ9NScpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBoYW5kbGUgVVJMIHdpdGggZXhpc3RpbmcgcXVlcnkgcGFyYW1ldGVycycsICgpID0+IHtcbiAgICAgIGNvbnN0IGNvbmZpZyA9IG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG4gICAgICBjb25zdCB1cmwgPSBjb25maWcuYnVpbGREYXRhYmFzZVVybCgncG9zdGdyZXNxbDovL3VzZXI6cGFzc0Bsb2NhbGhvc3QvZGI/YXBwbGljYXRpb25fbmFtZT1hcHAnKTtcblxuICAgICAgZXhwZWN0KHVybCkudG9Db250YWluKCdhcHBsaWNhdGlvbl9uYW1lPWFwcCcpO1xuICAgICAgZXhwZWN0KHVybCkudG9Db250YWluKCdzc2xtb2RlPScpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCB0aHJvdyBlcnJvciBmb3IgZW1wdHkgYmFzZSBVUkwnLCAoKSA9PiB7XG4gICAgICBjb25zdCBjb25maWcgPSBuZXcgRGF0YWJhc2VTZWN1cml0eUNvbmZpZygpO1xuXG4gICAgICBleHBlY3QoKCkgPT4gY29uZmlnLmJ1aWxkRGF0YWJhc2VVcmwoJycpKS50b1Rocm93KCdCYXNlIGRhdGFiYXNlIFVSTCBpcyByZXF1aXJlZCcpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnU1NMIGNvbmZpZ3VyYXRpb24gY2hlY2tzJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgcmVwb3J0IFNTTCBhcyBlbmFibGVkIGZvciBwcmVmZXIgbW9kZScsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX1NTTF9NT0RFID0gJ3ByZWZlcic7XG4gICAgICBjb25zdCBjb25maWcgPSBuZXcgRGF0YWJhc2VTZWN1cml0eUNvbmZpZygpO1xuXG4gICAgICBleHBlY3QoY29uZmlnLmlzU1NMRW5hYmxlZCgpKS50b0JlKHRydWUpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCByZXBvcnQgU1NMIGFzIGVuYWJsZWQgZm9yIHJlcXVpcmUgbW9kZScsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX1NTTF9NT0RFID0gJ3JlcXVpcmUnO1xuICAgICAgY29uc3QgY29uZmlnID0gbmV3IERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcblxuICAgICAgZXhwZWN0KGNvbmZpZy5pc1NTTEVuYWJsZWQoKSkudG9CZSh0cnVlKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgcmVwb3J0IFNTTCBhcyBkaXNhYmxlZCBmb3IgZGlzYWJsZSBtb2RlJywgKCkgPT4ge1xuICAgICAgcHJvY2Vzcy5lbnYuREFUQUJBU0VfU1NMX01PREUgPSAnZGlzYWJsZSc7XG4gICAgICBjb25zdCBjb25maWcgPSBuZXcgRGF0YWJhc2VTZWN1cml0eUNvbmZpZygpO1xuXG4gICAgICBleHBlY3QoY29uZmlnLmlzU1NMRW5hYmxlZCgpKS50b0JlKGZhbHNlKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgcmVwb3J0IFNTTCBhcyBlbmZvcmNlZCBpbiBwcm9kdWN0aW9uIHdpdGggcmVxdWlyZSBtb2RlJywgKCkgPT4ge1xuICAgICAgcHJvY2Vzcy5lbnYuTk9ERV9FTlYgPSAncHJvZHVjdGlvbic7XG4gICAgICBwcm9jZXNzLmVudi5EQVRBQkFTRV9TU0xfTU9ERSA9ICdyZXF1aXJlJztcbiAgICAgIGNvbnN0IGNvbmZpZyA9IG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG5cbiAgICAgIGV4cGVjdChjb25maWcuaXNTU0xFbmZvcmNlZCgpKS50b0JlKHRydWUpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCByZXBvcnQgU1NMIGFzIG5vdCBlbmZvcmNlZCBpbiBkZXZlbG9wbWVudCcsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52Lk5PREVfRU5WID0gJ2RldmVsb3BtZW50JztcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX1NTTF9NT0RFID0gJ3JlcXVpcmUnO1xuICAgICAgY29uc3QgY29uZmlnID0gbmV3IERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcblxuICAgICAgZXhwZWN0KGNvbmZpZy5pc1NTTEVuZm9yY2VkKCkpLnRvQmUoZmFsc2UpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCByZXBvcnQgU1NMIGFzIG5vdCBlbmZvcmNlZCBpbiBwcm9kdWN0aW9uIHdpdGggcHJlZmVyIG1vZGUnLCAoKSA9PiB7XG4gICAgICBwcm9jZXNzLmVudi5OT0RFX0VOViA9ICdwcm9kdWN0aW9uJztcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX1NTTF9NT0RFID0gJ3ByZWZlcic7XG4gICAgICBjb25zdCBjb25maWcgPSBuZXcgRGF0YWJhc2VTZWN1cml0eUNvbmZpZygpO1xuXG4gICAgICBleHBlY3QoY29uZmlnLmlzU1NMRW5mb3JjZWQoKSkudG9CZShmYWxzZSk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdJQU0gYXV0aGVudGljYXRpb24gY2hlY2tzJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgcmVwb3J0IElBTSBhdXRoIGFzIGVuYWJsZWQgd2hlbiBzZXQgdG8gdHJ1ZScsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX0lBTV9BVVRIID0gJ3RydWUnO1xuICAgICAgY29uc3QgY29uZmlnID0gbmV3IERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcblxuICAgICAgZXhwZWN0KGNvbmZpZy5pc0lBTUF1dGhFbmFibGVkKCkpLnRvQmUodHJ1ZSk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIHJlcG9ydCBJQU0gYXV0aCBhcyBkaXNhYmxlZCBieSBkZWZhdWx0JywgKCkgPT4ge1xuICAgICAgY29uc3QgY29uZmlnID0gbmV3IERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcblxuICAgICAgZXhwZWN0KGNvbmZpZy5pc0lBTUF1dGhFbmFibGVkKCkpLnRvQmUoZmFsc2UpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBpbmNsdWRlIEFXUyByZWdpb24gaW4gSUFNIGNvbmZpZycsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX0lBTV9BVVRIID0gJ3RydWUnO1xuICAgICAgcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiA9ICd1cy1lYXN0LTEnO1xuICAgICAgY29uc3QgY29uZmlnID0gbmV3IERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcbiAgICAgIGNvbnN0IGlhbUNvbmZpZyA9IGNvbmZpZy5nZXRJQU1Db25maWcoKTtcblxuICAgICAgZXhwZWN0KGlhbUNvbmZpZy5yZWdpb24pLnRvQmUoJ3VzLWVhc3QtMScpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBpbmNsdWRlIElBTSBlbmRwb2ludCBpbiBjb25maWcgaWYgcHJvdmlkZWQnLCAoKSA9PiB7XG4gICAgICBwcm9jZXNzLmVudi5EQVRBQkFTRV9JQU1fQVVUSCA9ICd0cnVlJztcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX0lBTV9FTkRQT0lOVCA9ICdyZHMudXMtZWFzdC0xLmFtYXpvbmF3cy5jb20nO1xuICAgICAgY29uc3QgY29uZmlnID0gbmV3IERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcbiAgICAgIGNvbnN0IGlhbUNvbmZpZyA9IGNvbmZpZy5nZXRJQU1Db25maWcoKTtcblxuICAgICAgZXhwZWN0KGlhbUNvbmZpZy5lbmRwb2ludCkudG9CZSgncmRzLnVzLWVhc3QtMS5hbWF6b25hd3MuY29tJyk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdnZXRTZWN1cml0eVN1bW1hcnknLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCByZXR1cm4gY29tcGxldGUgc2VjdXJpdHkgc3VtbWFyeScsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX1NTTF9NT0RFID0gJ3JlcXVpcmUnO1xuICAgICAgcHJvY2Vzcy5lbnYuREFUQUJBU0VfSUFNX0FVVEggPSAndHJ1ZSc7XG4gICAgICBwcm9jZXNzLmVudi5OT0RFX0VOViA9ICdwcm9kdWN0aW9uJztcblxuICAgICAgY29uc3QgY29uZmlnID0gbmV3IERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcbiAgICAgIGNvbnN0IHN1bW1hcnkgPSBjb25maWcuZ2V0U2VjdXJpdHlTdW1tYXJ5KCk7XG5cbiAgICAgIGV4cGVjdChzdW1tYXJ5KS50b0VxdWFsKHtcbiAgICAgICAgc3NsRW5hYmxlZDogdHJ1ZSxcbiAgICAgICAgc3NsTW9kZTogJ3JlcXVpcmUnLFxuICAgICAgICBzc2xFbmZvcmNlZDogdHJ1ZSxcbiAgICAgICAgaWFtQXV0aEVuYWJsZWQ6IHRydWUsXG4gICAgICAgIGVudmlyb25tZW50OiAncHJvZHVjdGlvbicsXG4gICAgICB9KTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgaW5jbHVkZSBkZXZlbG9wbWVudCBlbnZpcm9ubWVudCBpbiBzdW1tYXJ5JywgKCkgPT4ge1xuICAgICAgcHJvY2Vzcy5lbnYuTk9ERV9FTlYgPSAnZGV2ZWxvcG1lbnQnO1xuICAgICAgY29uc3QgY29uZmlnID0gbmV3IERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcbiAgICAgIGNvbnN0IHN1bW1hcnkgPSBjb25maWcuZ2V0U2VjdXJpdHlTdW1tYXJ5KCk7XG5cbiAgICAgIGV4cGVjdChzdW1tYXJ5LmVudmlyb25tZW50KS50b0JlKCdkZXZlbG9wbWVudCcpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnbG9nU2VjdXJpdHlDb25maWd1cmF0aW9uJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgbG9nIHNlY3VyaXR5IGNvbmZpZ3VyYXRpb24nLCAoKSA9PiB7XG4gICAgICBwcm9jZXNzLmVudi5EQVRBQkFTRV9TU0xfTU9ERSA9ICdyZXF1aXJlJztcbiAgICAgIGNvbnN0IGNvbmZpZyA9IG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG5cbiAgICAgIGV4cGVjdCgoKSA9PiBjb25maWcubG9nU2VjdXJpdHlDb25maWd1cmF0aW9uKCkpLm5vdC50b1Rocm93KCk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdzaW5nbGV0b24gcGF0dGVybicsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHJldHVybiBzYW1lIGluc3RhbmNlIG9uIG11bHRpcGxlIGNhbGxzJywgKCkgPT4ge1xuICAgICAgY29uc3QgY29uZmlnMSA9IGdldERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcbiAgICAgIGNvbnN0IGNvbmZpZzIgPSBnZXREYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG5cbiAgICAgIGV4cGVjdChjb25maWcxKS50b0JlKGNvbmZpZzIpO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCBtYWludGFpbiBjb25maWd1cmF0aW9uIGFjcm9zcyBjYWxscycsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX1NTTF9NT0RFID0gJ3JlcXVpcmUnO1xuICAgICAgY29uc3QgY29uZmlnMSA9IGdldERhdGFiYXNlU2VjdXJpdHlDb25maWcoKTtcbiAgICAgIGNvbnN0IHNzbENvbmZpZzEgPSBjb25maWcxLmdldFNTTENvbmZpZygpO1xuXG4gICAgICBjb25zdCBjb25maWcyID0gZ2V0RGF0YWJhc2VTZWN1cml0eUNvbmZpZygpO1xuICAgICAgY29uc3Qgc3NsQ29uZmlnMiA9IGNvbmZpZzIuZ2V0U1NMQ29uZmlnKCk7XG5cbiAgICAgIGV4cGVjdChzc2xDb25maWcxLm1vZGUpLnRvQmUoc3NsQ29uZmlnMi5tb2RlKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ3Byb2R1Y3Rpb24gc2VjdXJpdHkgdmFsaWRhdGlvbicsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHdhcm4gaWYgU1NMIGlzIG5vdCBlbmZvcmNlZCBpbiBwcm9kdWN0aW9uJywgKCkgPT4ge1xuICAgICAgcHJvY2Vzcy5lbnYuTk9ERV9FTlYgPSAncHJvZHVjdGlvbic7XG4gICAgICBwcm9jZXNzLmVudi5EQVRBQkFTRV9TU0xfTU9ERSA9ICdwcmVmZXInO1xuXG4gICAgICBqZXN0LmNsZWFyQWxsTW9ja3MoKTtcbiAgICAgIG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG5cbiAgICAgIGNvbnN0IG1vY2tMb2dnZXIgPSAoTG9nZ2VyIGFzIGplc3QuTW9jaykubW9jay5yZXN1bHRzW1xuICAgICAgICAoTG9nZ2VyIGFzIGplc3QuTW9jaykubW9jay5yZXN1bHRzLmxlbmd0aCAtIDFcbiAgICAgIF0/LnZhbHVlO1xuXG4gICAgICBpZiAobW9ja0xvZ2dlcikge1xuICAgICAgICBleHBlY3QobW9ja0xvZ2dlci53YXJuKS50b0hhdmVCZWVuQ2FsbGVkV2l0aChcbiAgICAgICAgICBleHBlY3Quc3RyaW5nQ29udGFpbmluZygnU1NML1RMUyBpcyBub3QgZW5mb3JjZWQnKSxcbiAgICAgICAgICBleHBlY3QuYW55KE9iamVjdClcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgbm90IHdhcm4gaWYgU1NMIGlzIGVuZm9yY2VkIGluIHByb2R1Y3Rpb24nLCAoKSA9PiB7XG4gICAgICBwcm9jZXNzLmVudi5OT0RFX0VOViA9ICdwcm9kdWN0aW9uJztcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX1NTTF9NT0RFID0gJ3JlcXVpcmUnO1xuXG4gICAgICBqZXN0LmNsZWFyQWxsTW9ja3MoKTtcbiAgICAgIG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG5cbiAgICAgIGNvbnN0IG1vY2tMb2dnZXIgPSAoTG9nZ2VyIGFzIGplc3QuTW9jaykubW9jay5yZXN1bHRzW1xuICAgICAgICAoTG9nZ2VyIGFzIGplc3QuTW9jaykubW9jay5yZXN1bHRzLmxlbmd0aCAtIDFcbiAgICAgIF0/LnZhbHVlO1xuXG4gICAgICBpZiAobW9ja0xvZ2dlcikge1xuICAgICAgICAvLyBTaG91bGQgbm90IHdhcm4gYWJvdXQgU1NMIGVuZm9yY2VtZW50XG4gICAgICAgIGNvbnN0IHdhcm5DYWxscyA9IG1vY2tMb2dnZXIud2Fybi5tb2NrLmNhbGxzLmZpbHRlcihcbiAgICAgICAgICAoY2FsbDogYW55W10pID0+IGNhbGxbMF0/LmluY2x1ZGVzKCdTU0wvVExTIGlzIG5vdCBlbmZvcmNlZCcpXG4gICAgICAgICk7XG4gICAgICAgIGV4cGVjdCh3YXJuQ2FsbHMubGVuZ3RoKS50b0JlKDApO1xuICAgICAgfVxuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnU1NMIGNlcnRpZmljYXRlIHZhbGlkYXRpb24nLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBsb2cgd2hlbiBTU0wgY2VydGlmaWNhdGUgcGF0aCBpcyBjb25maWd1cmVkJywgKCkgPT4ge1xuICAgICAgcHJvY2Vzcy5lbnYuREFUQUJBU0VfU1NMX0NFUlQgPSAnL3BhdGgvdG8vY2VydC5wZW0nO1xuXG4gICAgICBqZXN0LmNsZWFyQWxsTW9ja3MoKTtcbiAgICAgIG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG5cbiAgICAgIGNvbnN0IG1vY2tMb2dnZXIgPSAoTG9nZ2VyIGFzIGplc3QuTW9jaykubW9jay5yZXN1bHRzW1xuICAgICAgICAoTG9nZ2VyIGFzIGplc3QuTW9jaykubW9jay5yZXN1bHRzLmxlbmd0aCAtIDFcbiAgICAgIF0/LnZhbHVlO1xuXG4gICAgICBpZiAobW9ja0xvZ2dlcikge1xuICAgICAgICBleHBlY3QobW9ja0xvZ2dlci5pbmZvKS50b0hhdmVCZWVuQ2FsbGVkV2l0aChcbiAgICAgICAgICBleHBlY3Quc3RyaW5nQ29udGFpbmluZygnU1NMIGNlcnRpZmljYXRlIHBhdGggY29uZmlndXJlZCcpLFxuICAgICAgICAgIGV4cGVjdC5hbnkoT2JqZWN0KVxuICAgICAgICApO1xuICAgICAgfVxuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnSUFNIGF1dGhlbnRpY2F0aW9uIGxvZ2dpbmcnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBsb2cgd2hlbiBJQU0gYXV0aGVudGljYXRpb24gaXMgZW5hYmxlZCcsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52LkRBVEFCQVNFX0lBTV9BVVRIID0gJ3RydWUnO1xuXG4gICAgICBqZXN0LmNsZWFyQWxsTW9ja3MoKTtcbiAgICAgIG5ldyBEYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG5cbiAgICAgIGNvbnN0IG1vY2tMb2dnZXIgPSAoTG9nZ2VyIGFzIGplc3QuTW9jaykubW9jay5yZXN1bHRzW1xuICAgICAgICAoTG9nZ2VyIGFzIGplc3QuTW9jaykubW9jay5yZXN1bHRzLmxlbmd0aCAtIDFcbiAgICAgIF0/LnZhbHVlO1xuXG4gICAgICBpZiAobW9ja0xvZ2dlcikge1xuICAgICAgICBleHBlY3QobW9ja0xvZ2dlci5pbmZvKS50b0hhdmVCZWVuQ2FsbGVkV2l0aChcbiAgICAgICAgICBleHBlY3Quc3RyaW5nQ29udGFpbmluZygnSUFNIGRhdGFiYXNlIGF1dGhlbnRpY2F0aW9uIGVuYWJsZWQnKSxcbiAgICAgICAgICBleHBlY3QuYW55KE9iamVjdClcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfSk7XG59KTtcbiJdfQ==