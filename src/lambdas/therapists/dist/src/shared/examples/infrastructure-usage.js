"use strict";
/**
 * Shared Infrastructure Usage Examples
 *
 * This file demonstrates how to use the new shared infrastructure components
 * in Lambda functions for consistent configuration, error handling, logging,
 * and referential integrity validation.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.exampleLambdaHandler = void 0;
exports.exampleConfigurationUsage = exampleConfigurationUsage;
exports.exampleErrorHandling = exampleErrorHandling;
exports.exampleReferentialIntegrity = exampleReferentialIntegrity;
exports.exampleEnhancedLogging = exampleEnhancedLogging;
exports.examplePerformanceMonitoring = examplePerformanceMonitoring;
const index_1 = require("../index");
// Example Lambda handler using all shared infrastructure components
exports.exampleLambdaHandler = (0, index_1.withEnhancedLogging)(async (event, context) => {
    const requestId = context.awsRequestId;
    // Initialize shared services
    const logger = (0, index_1.createEnhancedLogger)('example-service');
    const errorHandler = (0, index_1.createErrorHandler)('example-service');
    const dynamoClient = (0, index_1.getDynamoDBClient)();
    const referentialIntegrity = (0, index_1.getReferentialIntegrityService)('example-service');
    // Performance monitoring
    const monitor = (0, index_1.createEnhancedPerformanceMonitor)(logger, 'example_operation', { requestId });
    try {
        // Parse request
        const { doctorId, serviceType } = JSON.parse(event.body || '{}');
        // Validate input
        if (!doctorId || !serviceType) {
            return (0, index_1.withCorsHeaders)(errorHandler.handleValidationError(['doctorId and serviceType are required'], requestId, { operation: 'create_service' }));
        }
        // Check if doctor exists
        const doctorValidation = await (0, index_1.validateDoctorExists)(doctorId, {
            requestId,
            operation: 'validate_doctor',
        });
        if (!doctorValidation.isValid) {
            return (0, index_1.withCorsHeaders)(errorHandler.handleNotFoundError('Doctor', doctorId, requestId, { operation: 'validate_doctor' }));
        }
        // Check for duplicates
        const duplicateCheck = await (0, index_1.checkDuplicateConsultationService)(doctorId, serviceType, { requestId, operation: 'check_duplicate' });
        if (duplicateCheck.isDuplicate) {
            return (0, index_1.withCorsHeaders)(errorHandler.handleDuplicateError('Consultation Service', 'service type', requestId, { operation: 'check_duplicate' }));
        }
        // Perform business logic (example)
        const serviceData = {
            serviceId: `${doctorId}#${serviceType}`,
            doctorId,
            serviceType,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };
        // Log business event
        logger.logBusinessEvent('service_created', true, serviceData, {
            requestId,
            doctorId,
            serviceType,
        });
        // End performance monitoring
        monitor.end(true, { doctorId, serviceType });
        // Return success response
        return (0, index_1.withCorsHeaders)(errorHandler.formatSuccessResponse(serviceData, requestId, 'Service created successfully'));
    }
    catch (error) {
        monitor.endWithError(error);
        return (0, index_1.withCorsHeaders)(errorHandler.handleInternalError(requestId, error, { operation: 'example_operation' }));
    }
}, (0, index_1.createEnhancedLogger)('example-service'), 'example-service');
// Example of configuration usage
function exampleConfigurationUsage() {
    const config = (0, index_1.getConfig)();
    const logger = (0, index_1.createEnhancedLogger)('config-example');
    logger.info('Configuration loaded', {
        operation: 'config_load',
        environment: config.nodeEnv,
        isLocal: (0, index_1.isLocalEnvironment)(),
        tableNames: Object.keys(config.tableNames),
    });
    // Get specific table name
    const doctorTable = (0, index_1.getTableName)('doctorBasicInfo');
    logger.debug('Using doctor table', {
        operation: 'table_access',
        tableName: doctorTable,
    });
    // Get DynamoDB client
    const dynamoClient = (0, index_1.getDynamoDBClient)();
    logger.debug('DynamoDB client initialized', {
        operation: 'db_init',
        isLocal: (0, index_1.isLocalEnvironment)(),
    });
}
// Example of error handling patterns
function exampleErrorHandling() {
    const errorHandler = (0, index_1.createErrorHandler)('error-example');
    const requestId = 'example-request-123';
    // Validation error
    const validationResponse = errorHandler.handleValidationError(['Field is required', 'Invalid format'], requestId, { operation: 'validate_input' });
    // Not found error
    const notFoundResponse = errorHandler.handleNotFoundError('Doctor', 'doc-123', requestId, { operation: 'get_doctor' });
    // Success response
    const successResponse = errorHandler.formatSuccessResponse({ id: 'doc-123', name: 'Dr. Smith' }, requestId, 'Doctor retrieved successfully');
    return { validationResponse, notFoundResponse, successResponse };
}
// Example of referential integrity usage
async function exampleReferentialIntegrity() {
    const logger = (0, index_1.createEnhancedLogger)('integrity-example');
    const service = (0, index_1.getReferentialIntegrityService)('integrity-example');
    const doctorId = 'doc-123';
    const requestId = 'example-request-456';
    // Validate doctor exists
    const validation = await service.validateDoctorExists(doctorId, {
        requestId,
        operation: 'validate_doctor',
    });
    logger.info('Doctor validation result', {
        requestId,
        doctorId,
        operation: 'validate_doctor',
        isValid: validation.isValid,
        exists: validation.exists,
    });
    // Check for duplicate service
    const duplicateCheck = await service.checkDuplicateConsultationService(doctorId, 'consultation', { requestId, operation: 'check_duplicate' });
    logger.info('Duplicate check result', {
        requestId,
        doctorId,
        serviceType: 'consultation',
        operation: 'check_duplicate',
        isDuplicate: duplicateCheck.isDuplicate,
    });
    // Validate deletion
    const deletionValidation = await service.validateDoctorDeletion(doctorId, {
        requestId,
        operation: 'validate_deletion',
    });
    logger.info('Deletion validation result', {
        requestId,
        doctorId,
        operation: 'validate_deletion',
        canDelete: deletionValidation.canDelete,
        relatedTables: deletionValidation.relatedTables,
    });
    return { validation, duplicateCheck, deletionValidation };
}
// Example of enhanced logging usage
function exampleEnhancedLogging() {
    const logger = (0, index_1.createEnhancedLogger)('logging-example', {
        correlationId: 'corr-123',
        traceId: 'trace-456',
        tags: {
            component: 'example',
            version: '1.0.0',
        },
    });
    // Basic logging
    logger.info('Operation started', {
        operation: 'example_operation',
        userId: 'user-123',
    });
    // API logging
    logger.logApiRequest('POST', '/api/doctors', {
        requestId: 'req-123',
    });
    logger.logApiResponse('POST', '/api/doctors', 201, 150, {
        requestId: 'req-123',
        responseSize: 1024,
    });
    // Database logging
    logger.logDatabaseQuery('INSERT', 'DoctorBasicInfoTable', true, 45, {
        requestId: 'req-123',
        doctorId: 'doc-123',
    });
    // Business event logging
    logger.logBusinessEvent('doctor_created', true, {
        doctorId: 'doc-123',
        specialization: 'cardiology',
    }, {
        requestId: 'req-123',
    });
    // Security event logging
    logger.logSecurityEvent('authentication_failed', 'medium', {
        reason: 'invalid_credentials',
        attempts: 3,
    }, {
        requestId: 'req-123',
        userId: 'user-123',
    });
    // Performance metric logging
    logger.logPerformanceMetric('response_time', 150, 'ms', {
        requestId: 'req-123',
        endpoint: '/api/doctors',
    });
    // Child logger
    const childLogger = logger.createChildLogger({
        doctorId: 'doc-123',
        tags: {
            operation: 'doctor_management',
        },
    });
    childLogger.info('Using child logger with additional context');
}
// Example of performance monitoring
async function examplePerformanceMonitoring() {
    const logger = (0, index_1.createEnhancedLogger)('performance-example');
    const monitor = (0, index_1.createEnhancedPerformanceMonitor)(logger, 'database_operation', {
        requestId: 'req-123',
        operation: 'get_doctor',
        tags: {
            queryType: 'get_item',
        },
    });
    try {
        // Simulate some work
        await new Promise(resolve => setTimeout(resolve, 100));
        // End monitoring with success
        const duration = monitor.end(true, {
            recordsProcessed: 1,
            metrics: {
                recordCount: 1,
            },
        });
        logger.info(`Operation completed in ${duration}ms`);
        return duration;
    }
    catch (error) {
        // End monitoring with error
        const duration = monitor.endWithError(error, {
            errorDetails: 'Simulated error',
        });
        throw error;
    }
}
//# sourceMappingURL=infrastructure-usage.js.map