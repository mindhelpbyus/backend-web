import { DatabaseOperationLogger, DatabaseOperationType } from '../../../src/lib/database-operation-logger';
import { Logger } from '../../../src/shared/logger';

// Mock the Logger
jest.mock('../../../src/shared/logger', () => ({
  Logger: jest.fn().mockImplementation(() => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  })),
  PerformanceMonitor: jest.fn().mockImplementation((logger, operation, context) => ({
    end: jest.fn().mockReturnValue(100),
    endWithError: jest.fn().mockReturnValue(100),
  })),
}));

describe('DatabaseOperationLogger', () => {
  let logger: DatabaseOperationLogger;
  let mockLogger: any;

  beforeEach(() => {
    jest.clearAllMocks();
    logger = new DatabaseOperationLogger('TestService');
    mockLogger = (Logger as jest.Mock).mock.results[0].value;
  });

  describe('initialization', () => {
    it('should create a logger instance with default service name', () => {
      const testLogger = new DatabaseOperationLogger();
      expect(testLogger).toBeDefined();
    });

    it('should create a logger instance with custom service name', () => {
      const testLogger = new DatabaseOperationLogger('CustomService');
      expect(testLogger).toBeDefined();
    });
  });

  describe('logSuccess', () => {
    it('should log successful database operation', () => {
      logger.logSuccess(DatabaseOperationType.CREATE, 'User', 50, 1, {
        userId: '123',
      });

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('CREATE'),
        expect.objectContaining({
          operation: 'db_create',
          model: 'User',
          duration: 50,
          success: true,
          rowsAffected: 1,
          userId: '123',
        })
      );
    });

    it('should log successful operation without rowsAffected', () => {
      logger.logSuccess(DatabaseOperationType.READ, 'Appointment', 30);

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('READ'),
        expect.objectContaining({
          operation: 'db_read',
          model: 'Appointment',
          duration: 30,
          success: true,
        })
      );
    });

    it('should include context in log', () => {
      const context = { requestId: 'req-123', userId: 'user-456' };
      logger.logSuccess(DatabaseOperationType.UPDATE, 'Profile', 75, 1, context);

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          ...context,
          operation: 'db_update',
          model: 'Profile',
        })
      );
    });
  });

  describe('logError', () => {
    it('should log failed database operation', () => {
      const error = new Error('Connection timeout');
      logger.logError(DatabaseOperationType.CREATE, 'User', 100, error, {
        userId: '123',
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.stringContaining('failed'),
        expect.objectContaining({
          operation: 'db_create',
          model: 'User',
          duration: 100,
          success: false,
          errorMessage: 'Connection timeout',
        }),
        error
      );
    });

    it('should include error code in log', () => {
      const error = new Error('Constraint violation') as any;
      error.code = 'UNIQUE_VIOLATION';

      logger.logError(DatabaseOperationType.UPDATE, 'Appointment', 50, error);

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          errorCode: 'UNIQUE_VIOLATION',
          errorMessage: 'Constraint violation',
        }),
        error
      );
    });
  });

  describe('logQueryMetrics', () => {
    it('should log query metrics for fast queries', () => {
      logger.logQueryMetrics('SELECT * FROM users WHERE id = $1', 50, 1);

      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.stringContaining('Query executed'),
        expect.objectContaining({
          operation: 'db_query',
          duration: 50,
          rowsReturned: 1,
        })
      );
    });

    it('should log slow queries at WARN level', () => {
      logger.logQueryMetrics('SELECT * FROM users', 1500, 100);

      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.stringContaining('Slow query'),
        expect.objectContaining({
          operation: 'db_query',
          duration: 1500,
          rowsReturned: 100,
        })
      );
    });

    it('should truncate long queries in log', () => {
      const longQuery = 'SELECT * FROM users WHERE ' + 'id = $1 OR '.repeat(50);
      logger.logQueryMetrics(longQuery, 100);

      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          queryLength: longQuery.length,
        })
      );
    });
  });

  describe('logConnectionPoolMetrics', () => {
    it('should log connection pool metrics', () => {
      logger.logConnectionPoolMetrics(5, 3, 10, { requestId: 'req-123' });

      expect(mockLogger.debug).toHaveBeenCalledWith(
        'Connection pool metrics',
        expect.objectContaining({
          operation: 'db_connection_pool',
          activeConnections: 5,
          idleConnections: 3,
          totalConnections: 10,
          utilizationPercent: 50,
        })
      );
    });

    it('should calculate utilization percentage correctly', () => {
      logger.logConnectionPoolMetrics(8, 2, 10);

      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          utilizationPercent: 80,
        })
      );
    });
  });

  describe('logTransactionStart', () => {
    it('should log transaction start', () => {
      logger.logTransactionStart('txn-123', { requestId: 'req-456' });

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('Transaction started'),
        expect.objectContaining({
          operation: 'db_transaction_start',
          transactionId: 'txn-123',
          requestId: 'req-456',
        })
      );
    });
  });

  describe('logTransactionCommit', () => {
    it('should log transaction commit', () => {
      logger.logTransactionCommit('txn-123', 150, { requestId: 'req-456' });

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('Transaction committed'),
        expect.objectContaining({
          operation: 'db_transaction_commit',
          transactionId: 'txn-123',
          duration: 150,
        })
      );
    });
  });

  describe('logTransactionRollback', () => {
    it('should log transaction rollback', () => {
      logger.logTransactionRollback('txn-123', 100, 'Constraint violation');

      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.stringContaining('Transaction rolled back'),
        expect.objectContaining({
          operation: 'db_transaction_rollback',
          transactionId: 'txn-123',
          duration: 100,
          reason: 'Constraint violation',
        })
      );
    });
  });

  describe('logBatchOperation', () => {
    it('should log successful batch operation', () => {
      logger.logBatchOperation(
        DatabaseOperationType.CREATE,
        'User',
        100,
        500,
        true,
        { requestId: 'req-123' }
      );

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('Batch CREATE'),
        expect.objectContaining({
          operation: 'db_batch_create',
          model: 'User',
          itemCount: 100,
          duration: 500,
          success: true,
          itemsPerSecond: 200,
        })
      );
    });

    it('should log failed batch operation', () => {
      logger.logBatchOperation(
        DatabaseOperationType.UPDATE,
        'Appointment',
        50,
        1000,
        false
      );

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.stringContaining('Batch UPDATE'),
        expect.objectContaining({
          operation: 'db_batch_update',
          model: 'Appointment',
          itemCount: 50,
          duration: 1000,
          success: false,
        })
      );
    });

    it('should calculate items per second correctly', () => {
      logger.logBatchOperation(
        DatabaseOperationType.DELETE,
        'ClinicalNote',
        1000,
        2000,
        true
      );

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          itemsPerSecond: 500,
        })
      );
    });
  });

  describe('logDataValidation', () => {
    it('should log successful data validation', () => {
      logger.logDataValidation('User', true, undefined, { requestId: 'req-123' });

      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.stringContaining('Data validation passed'),
        expect.objectContaining({
          operation: 'db_validation',
          model: 'User',
          isValid: true,
        })
      );
    });

    it('should log failed data validation with errors', () => {
      const errors = ['Email is required', 'Name is too short'];
      logger.logDataValidation('User', false, errors);

      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.stringContaining('Data validation failed'),
        expect.objectContaining({
          operation: 'db_validation',
          model: 'User',
          isValid: false,
          errors,
          errorCount: 2,
        })
      );
    });
  });

  describe('logConstraintViolation', () => {
    it('should log constraint violation', () => {
      logger.logConstraintViolation('User', 'UNIQUE_EMAIL', 'test@example.com');

      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.stringContaining('Constraint violation'),
        expect.objectContaining({
          operation: 'db_constraint_violation',
          model: 'User',
          constraint: 'UNIQUE_EMAIL',
          value: 'test@example.com',
        })
      );
    });

    it('should stringify object values', () => {
      const value = { email: 'test@example.com', id: 123 };
      logger.logConstraintViolation('User', 'FOREIGN_KEY', value);

      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          value: JSON.stringify(value),
        })
      );
    });
  });

  describe('logConnectionError', () => {
    it('should log connection error', () => {
      const error = new Error('Connection refused') as any;
      error.code = 'ECONNREFUSED';

      logger.logConnectionError(error, { sslEnabled: true });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Database connection error',
        expect.objectContaining({
          operation: 'db_connection_error',
          errorCode: 'ECONNREFUSED',
          errorMessage: 'Connection refused',
          sslEnabled: true,
        }),
        error
      );
    });
  });

  describe('logAuthenticationError', () => {
    it('should log authentication error', () => {
      logger.logAuthenticationError('Invalid credentials', { userId: 'user-123' });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Database authentication failed',
        expect.objectContaining({
          operation: 'db_authentication_error',
          reason: 'Invalid credentials',
          userId: 'user-123',
        })
      );
    });
  });

  describe('logSSLConnection', () => {
    it('should log SSL connection', () => {
      logger.logSSLConnection('require', 'TLS 1.2+', { iamAuthEnabled: true });

      expect(mockLogger.info).toHaveBeenCalledWith(
        'Secure database connection established',
        expect.objectContaining({
          operation: 'db_ssl_connection',
          protocol: 'require',
          cipher: 'TLS 1.2+',
          iamAuthEnabled: true,
        })
      );
    });
  });

  describe('getLogger', () => {
    it('should return the underlying logger instance', () => {
      const underlyingLogger = logger.getLogger();
      expect(underlyingLogger).toBeDefined();
      expect(underlyingLogger.info).toBeDefined();
      expect(underlyingLogger.error).toBeDefined();
    });
  });

  describe('startOperation', () => {
    it('should start a performance-monitored operation', () => {
      const monitor = logger.startOperation(
        DatabaseOperationType.CREATE,
        'User',
        { requestId: 'req-123' }
      );

      expect(monitor).toBeDefined();
      expect(monitor.end).toBeDefined();
    });
  });
});
