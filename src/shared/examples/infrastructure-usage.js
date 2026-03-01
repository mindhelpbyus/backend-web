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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaW5mcmFzdHJ1Y3R1cmUtdXNhZ2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJpbmZyYXN0cnVjdHVyZS11c2FnZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7OztHQU1HOzs7QUEySUgsOERBd0JDO0FBR0Qsb0RBMkJDO0FBR0Qsa0VBbURDO0FBR0Qsd0RBZ0VDO0FBR0Qsb0VBc0NDO0FBaldELG9DQXNCa0I7QUFFbEIsb0VBQW9FO0FBQ3ZELFFBQUEsb0JBQW9CLEdBQUcsSUFBQSwyQkFBbUIsRUFDckQsS0FBSyxFQUFFLEtBQVUsRUFBRSxPQUFZLEVBQUUsRUFBRTtJQUNqQyxNQUFNLFNBQVMsR0FBRyxPQUFPLENBQUMsWUFBWSxDQUFDO0lBRXZDLDZCQUE2QjtJQUM3QixNQUFNLE1BQU0sR0FBRyxJQUFBLDRCQUFvQixFQUFDLGlCQUFpQixDQUFDLENBQUM7SUFDdkQsTUFBTSxZQUFZLEdBQUcsSUFBQSwwQkFBa0IsRUFBQyxpQkFBaUIsQ0FBQyxDQUFDO0lBQzNELE1BQU0sWUFBWSxHQUFHLElBQUEseUJBQWlCLEdBQUUsQ0FBQztJQUN6QyxNQUFNLG9CQUFvQixHQUFHLElBQUEsc0NBQThCLEVBQUMsaUJBQWlCLENBQUMsQ0FBQztJQUUvRSx5QkFBeUI7SUFDekIsTUFBTSxPQUFPLEdBQUcsSUFBQSx3Q0FBZ0MsRUFDOUMsTUFBTSxFQUNOLG1CQUFtQixFQUNuQixFQUFFLFNBQVMsRUFBRSxDQUNkLENBQUM7SUFFRixJQUFJLENBQUM7UUFDSCxnQkFBZ0I7UUFDaEIsTUFBTSxFQUFFLFFBQVEsRUFBRSxXQUFXLEVBQUUsR0FBRyxJQUFJLENBQUMsS0FBSyxDQUFDLEtBQUssQ0FBQyxJQUFJLElBQUksSUFBSSxDQUFDLENBQUM7UUFFakUsaUJBQWlCO1FBQ2pCLElBQUksQ0FBQyxRQUFRLElBQUksQ0FBQyxXQUFXLEVBQUUsQ0FBQztZQUM5QixPQUFPLElBQUEsdUJBQWUsRUFDcEIsWUFBWSxDQUFDLHFCQUFxQixDQUNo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Q0FBQyxPQUFPLENBQUMsRUFBRSxDQUFDLFVBQVUsQ0FBQyxPQUFPLEVBQUUsR0FBRyxDQUFDLENBQUMsQ0FBQztRQUV2RCw4QkFBOEI7UUFDOUIsTUFBTSxRQUFRLEdBQUcsT0FBTyxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUU7WUFDakMsZ0JBQWdCLEVBQUUsQ0FBQztZQUNuQixPQUFPLEVBQUU7Z0JBQ1AsV0FBVyxFQUFFLENBQUM7YUFDZjtTQUNGLENBQUMsQ0FBQztRQUVILE1BQU0sQ0FBQyxJQUFJLENBQUMsMEJBQTBCLFFBQVEsSUFBSSxDQUFDLENBQUM7UUFFcEQsT0FBTyxRQUFRLENBQUM7SUFDbEIsQ0FBQztJQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7UUFDZiw0QkFBNEI7UUFDNUIsTUFBTSxRQUFRLEdBQUcsT0FBTyxDQUFDLFlBQVksQ0FBQyxLQUFjLEVBQUU7WUFDcEQsWUFBWSxFQUFFLGlCQUFpQjtTQUNoQyxDQUFDLENBQUM7UUFFSCxNQUFNLEtBQUssQ0FBQztJQUNkLENBQUM7QUFDSCxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBTaGFyZWQgSW5mcmFzdHJ1Y3R1cmUgVXNhZ2UgRXhhbXBsZXNcbiAqIFxuICogVGhpcyBmaWxlIGRlbW9uc3RyYXRlcyBob3cgdG8gdXNlIHRoZSBuZXcgc2hhcmVkIGluZnJhc3RydWN0dXJlIGNvbXBvbmVudHNcbiAqIGluIExhbWJkYSBmdW5jdGlvbnMgZm9yIGNvbnNpc3RlbnQgY29uZmlndXJhdGlvbiwgZXJyb3IgaGFuZGxpbmcsIGxvZ2dpbmcsXG4gKiBhbmQgcmVmZXJlbnRpYWwgaW50ZWdyaXR5IHZhbGlkYXRpb24uXG4gKi9cblxuaW1wb3J0IHtcbiAgLy8gQ29uZmlndXJhdGlvblxuICBnZXREeW5hbW9EQkNsaWVudCxcbiAgZ2V0VGFibGVOYW1lLFxuICBnZXRDb25maWcsXG4gIGlzTG9jYWxFbnZpcm9ubWVudCxcbiAgXG4gIC8vIEVycm9yIEhhbmRsaW5nXG4gIGNyZWF0ZUVycm9ySGFuZGxlcixcbiAgd2l0aENvcnNIZWFkZXJzLFxuICBFcnJvclR5cGUsXG4gIFxuICAvLyBSZWZlcmVudGlhbCBJbnRlZ3JpdHlcbiAgdmFsaWRhdGVEb2N0b3JFeGlzdHMsXG4gIGNoZWNrRHVwbGljYXRlQ29uc3VsdGF0aW9uU2VydmljZSxcbiAgZ2V0UmVmZXJlbnRpYWxJbnRlZ3JpdHlTZXJ2aWNlLFxuICBcbiAgLy8gRW5oYW5jZWQgTG9nZ2luZ1xuICBjcmVhdGVFbmhhbmNlZExvZ2dlcixcbiAgY3JlYXRlRW5oYW5jZWRQZXJmb3JtYW5jZU1vbml0b3IsXG4gIHdpdGhFbmhhbmNlZExvZ2dpbmcsXG4gIEVuaGFuY2VkTG9nZ2VyLFxufSBmcm9tICcuLi9pbmRleCc7XG5cbi8vIEV4YW1wbGUgTGFtYmRhIGhhbmRsZXIgdXNpbmcgYWxsIHNoYXJlZCBpbmZyYXN0cnVjdHVyZSBjb21wb25lbnRzXG5leHBvcnQgY29uc3QgZXhhbXBsZUxhbWJkYUhhbmRsZXIgPSB3aXRoRW5oYW5jZWRMb2dnaW5nKFxuICBhc3luYyAoZXZlbnQ6IGFueSwgY29udGV4dDogYW55KSA9PiB7XG4gICAgY29uc3QgcmVxdWVzdElkID0gY29udGV4dC5hd3NSZXF1ZXN0SWQ7XG4gICAgXG4gICAgLy8gSW5pdGlhbGl6ZSBzaGFyZWQgc2VydmljZXNcbiAgICBjb25zdCBsb2dnZXIgPSBjcmVhdGVFbmhhbmNlZExvZ2dlcignZXhhbXBsZS1zZXJ2aWNlJyk7XG4gICAgY29uc3QgZXJyb3JIYW5kbGVyID0gY3JlYXRlRXJyb3JIYW5kbGVyKCdleGFtcGxlLXNlcnZpY2UnKTtcbiAgICBjb25zdCBkeW5hbW9DbGllbnQgPSBnZXREeW5hbW9EQkNsaWVudCgpO1xuICAgIGNvbnN0IHJlZmVyZW50aWFsSW50ZWdyaXR5ID0gZ2V0UmVmZXJlbnRpYWxJbnRlZ3JpdHlTZXJ2aWNlKCdleGFtcGxlLXNlcnZpY2UnKTtcbiAgICBcbiAgICAvLyBQZXJmb3JtYW5jZSBtb25pdG9yaW5nXG4gICAgY29uc3QgbW9uaXRvciA9IGNyZWF0ZUVuaGFuY2VkUGVyZm9ybWFuY2VNb25pdG9yKFxuICAgICAgbG9nZ2VyLFxuICAgICAgJ2V4YW1wbGVfb3BlcmF0aW9uJyxcbiAgICAgIHsgcmVxdWVzdElkIH1cbiAgICApO1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIFBhcnNlIHJlcXVlc3RcbiAgICAgIGNvbnN0IHsgZG9jdG9ySWQsIHNlcnZpY2VUeXBlIH0gPSBKU09OLnBhcnNlKGV2ZW50LmJvZHkgfHwgJ3t9Jyk7XG4gICAgICBcbiAgICAgIC8vIFZhbGlkYXRlIGlucHV0XG4gICAgICBpZiAoIWRvY3RvcklkIHx8ICFzZXJ2aWNlVHlwZSkge1xuICAgICAgICByZXR1cm4gd2l0aENvcnNIZWFkZXJzKFxuICAgICAgICAgIGVycm9ySGFuZGxlci5oYW5kbGVWYWxpZGF0aW9uRXJyb3IoXG4gICAgICAgICAgICBbJ2RvY3RvcklkIGFuZCBzZXJ2aWNlVHlwZSBhcmUgcmVxdWlyZWQnXSxcbiAgICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICAgIHsgb3BlcmF0aW9uOiAnY3JlYXRlX3NlcnZpY2UnIH1cbiAgICAgICAgICApXG4gICAgICAgICk7XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIGlmIGRvY3RvciBleGlzdHNcbiAgICAgIGNvbnN0IGRvY3RvclZhbGlkYXRpb24gPSBhd2FpdCB2YWxpZGF0ZURvY3RvckV4aXN0cyhkb2N0b3JJZCwge1xuICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgIG9wZXJhdGlvbjogJ3ZhbGlkYXRlX2RvY3RvcicsXG4gICAgICB9KTtcblxuICAgICAgaWYgKCFkb2N0b3JWYWxpZGF0aW9uLmlzVmFsaWQpIHtcbiAgICAgICAgcmV0dXJuIHdpdGhDb3JzSGVhZGVycyhcbiAgICAgICAgICBlcnJvckhhbmRsZXIuaGFuZGxlTm90Rm91bmRFcnJvcihcbiAgICAgICAgICAgICdEb2N0b3InLFxuICAgICAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgICAgICB7IG9wZXJhdGlvbjogJ3ZhbGlkYXRlX2RvY3RvcicgfVxuICAgICAgICAgIClcbiAgICAgICAgKTtcbiAgICAgIH1cblxuICAgICAgLy8gQ2hlY2sgZm9yIGR1cGxpY2F0ZXNcbiAgICAgIGNvbnN0IGR1cGxpY2F0ZUNoZWNrID0gYXdhaXQgY2hlY2tEdXBsaWNhdGVDb25zdWx0YXRpb25TZXJ2aWNlKFxuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgc2VydmljZVR5cGUsXG4gICAgICAgIHsgcmVxdWVzdElkLCBvcGVyYXRpb246ICdjaGVja19kdXBsaWNhdGUnIH1cbiAgICAgICk7XG5cbiAgICAgIGlmIChkdXBsaWNhdGVDaGVjay5pc0R1cGxpY2F0ZSkge1xuICAgICAgICByZXR1cm4gd2l0aENvcnNIZWFkZXJzKFxuICAgICAgICAgIGVycm9ySGFuZGxlci5oYW5kbGVEdXBsaWNhdGVFcnJvcihcbiAgICAgICAgICAgICdDb25zdWx0YXRpb24gU2VydmljZScsXG4gICAgICAgICAgICAnc2VydmljZSB0eXBlJyxcbiAgICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICAgIHsgb3BlcmF0aW9uOiAnY2hlY2tfZHVwbGljYXRlJyB9XG4gICAgICAgICAgKVxuICAgICAgICApO1xuICAgICAgfVxuXG4gICAgICAvLyBQZXJmb3JtIGJ1c2luZXNzIGxvZ2ljIChleGFtcGxlKVxuICAgICAgY29uc3Qgc2VydmljZURhdGEgPSB7XG4gICAgICAgIHNlcnZpY2VJZDogYCR7ZG9jdG9ySWR9IyR7c2VydmljZVR5cGV9YCxcbiAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgIHNlcnZpY2VUeXBlLFxuICAgICAgICBjcmVhdGVkQXQ6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICAgICAgdXBkYXRlZEF0OiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICB9O1xuXG4gICAgICAvLyBMb2cgYnVzaW5lc3MgZXZlbnRcbiAgICAgIGxvZ2dlci5sb2dCdXNpbmVzc0V2ZW50KCdzZXJ2aWNlX2NyZWF0ZWQnLCB0cnVlLCBzZXJ2aWNlRGF0YSwge1xuICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgIGRvY3RvcklkLFxuICAgICAgICBzZXJ2aWNlVHlwZSxcbiAgICAgIH0pO1xuXG4gICAgICAvLyBFbmQgcGVyZm9ybWFuY2UgbW9uaXRvcmluZ1xuICAgICAgbW9uaXRvci5lbmQodHJ1ZSwgeyBkb2N0b3JJZCwgc2VydmljZVR5cGUgfSk7XG5cbiAgICAgIC8vIFJldHVybiBzdWNjZXNzIHJlc3BvbnNlXG4gICAgICByZXR1cm4gd2l0aENvcnNIZWFkZXJzKFxuICAgICAgICBlcnJvckhhbmRsZXIuZm9ybWF0U3VjY2Vzc1Jlc3BvbnNlKFxuICAgICAgICAgIHNlcnZpY2VEYXRhLFxuICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICAnU2VydmljZSBjcmVhdGVkIHN1Y2Nlc3NmdWxseSdcbiAgICAgICAgKVxuICAgICAgKTtcblxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBtb25pdG9yLmVuZFdpdGhFcnJvcihlcnJvciBhcyBFcnJvcik7XG4gICAgICBcbiAgICAgIHJldHVybiB3aXRoQ29yc0hlYWRlcnMoXG4gICAgICAgIGVycm9ySGFuZGxlci5oYW5kbGVJbnRlcm5hbEVycm9yKFxuICAgICAgICAgIHJlcXVlc3RJZCxcbiAgICAgICAgICBlcnJvciBhcyBFcnJvcixcbiAgICAgICAgICB7IG9wZXJhdGlvbjogJ2V4YW1wbGVfb3BlcmF0aW9uJyB9XG4gICAgICAgIClcbiAgICAgICk7XG4gICAgfVxuICB9LFxuICBjcmVhdGVFbmhhbmNlZExvZ2dlcignZXhhbXBsZS1zZXJ2aWNlJyksXG4gICdleGFtcGxlLXNlcnZpY2UnXG4pO1xuXG4vLyBFeGFtcGxlIG9mIGNvbmZpZ3VyYXRpb24gdXNhZ2VcbmV4cG9ydCBmdW5jdGlvbiBleGFtcGxlQ29uZmlndXJhdGlvblVzYWdlKCkge1xuICBjb25zdCBjb25maWcgPSBnZXRDb25maWcoKTtcbiAgY29uc3QgbG9nZ2VyID0gY3JlYXRlRW5oYW5jZWRMb2dnZXIoJ2NvbmZpZy1leGFtcGxlJyk7XG4gIFxuICBsb2dnZXIuaW5mbygnQ29uZmlndXJhdGlvbiBsb2FkZWQnLCB7XG4gICAgb3BlcmF0aW9uOiAnY29uZmlnX2xvYWQnLFxuICAgIGVudmlyb25tZW50OiBjb25maWcubm9kZUVudixcbiAgICBpc0xvY2FsOiBpc0xvY2FsRW52aXJvbm1lbnQoKSxcbiAgICB0YWJsZU5hbWVzOiBPYmplY3Qua2V5cyhjb25maWcudGFibGVOYW1lcyksXG4gIH0pO1xuXG4gIC8vIEdldCBzcGVjaWZpYyB0YWJsZSBuYW1lXG4gIGNvbnN0IGRvY3RvclRhYmxlID0gZ2V0VGFibGVOYW1lKCdkb2N0b3JCYXNpY0luZm8nKTtcbiAgbG9nZ2VyLmRlYnVnKCdVc2luZyBkb2N0b3IgdGFibGUnLCB7XG4gICAgb3BlcmF0aW9uOiAndGFibGVfYWNjZXNzJyxcbiAgICB0YWJsZU5hbWU6IGRvY3RvclRhYmxlLFxuICB9KTtcblxuICAvLyBHZXQgRHluYW1vREIgY2xpZW50XG4gIGNvbnN0IGR5bmFtb0NsaWVudCA9IGdldER5bmFtb0RCQ2xpZW50KCk7XG4gIGxvZ2dlci5kZWJ1ZygnRHluYW1vREIgY2xpZW50IGluaXRpYWxpemVkJywge1xuICAgIG9wZXJhdGlvbjogJ2RiX2luaXQnLFxuICAgIGlzTG9jYWw6IGlzTG9jYWxFbnZpcm9ubWVudCgpLFxuICB9KTtcbn1cblxuLy8gRXhhbXBsZSBvZiBlcnJvciBoYW5kbGluZyBwYXR0ZXJuc1xuZXhwb3J0IGZ1bmN0aW9uIGV4YW1wbGVFcnJvckhhbmRsaW5nKCkge1xuICBjb25zdCBlcnJvckhhbmRsZXIgPSBjcmVhdGVFcnJvckhhbmRsZXIoJ2Vycm9yLWV4YW1wbGUnKTtcbiAgY29uc3QgcmVxdWVzdElkID0gJ2V4YW1wbGUtcmVxdWVzdC0xMjMnO1xuXG4gIC8vIFZhbGlkYXRpb24gZXJyb3JcbiAgY29uc3QgdmFsaWRhdGlvblJlc3BvbnNlID0gZXJyb3JIYW5kbGVyLmhhbmRsZVZhbGlkYXRpb25FcnJvcihcbiAgICBbJ0ZpZWxkIGlzIHJlcXVpcmVkJywgJ0ludmFsaWQgZm9ybWF0J10sXG4gICAgcmVxdWVzdElkLFxuICAgIHsgb3BlcmF0aW9uOiAndmFsaWRhdGVfaW5wdXQnIH1cbiAgKTtcblxuICAvLyBOb3QgZm91bmQgZXJyb3JcbiAgY29uc3Qgbm90Rm91bmRSZXNwb25zZSA9IGVycm9ySGFuZGxlci5oYW5kbGVOb3RGb3VuZEVycm9yKFxuICAgICdEb2N0b3InLFxuICAgICdkb2MtMTIzJyxcbiAgICByZXF1ZXN0SWQsXG4gICAgeyBvcGVyYXRpb246ICdnZXRfZG9jdG9yJyB9XG4gICk7XG5cbiAgLy8gU3VjY2VzcyByZXNwb25zZVxuICBjb25zdCBzdWNjZXNzUmVzcG9uc2UgPSBlcnJvckhhbmRsZXIuZm9ybWF0U3VjY2Vzc1Jlc3BvbnNlKFxuICAgIHsgaWQ6ICdkb2MtMTIzJywgbmFtZTogJ0RyLiBTbWl0aCcgfSxcbiAgICByZXF1ZXN0SWQsXG4gICAgJ0RvY3RvciByZXRyaWV2ZWQgc3VjY2Vzc2Z1bGx5J1xuICApO1xuXG4gIHJldHVybiB7IHZhbGlkYXRpb25SZXNwb25zZSwgbm90Rm91bmRSZXNwb25zZSwgc3VjY2Vzc1Jlc3BvbnNlIH07XG59XG5cbi8vIEV4YW1wbGUgb2YgcmVmZXJlbnRpYWwgaW50ZWdyaXR5IHVzYWdlXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gZXhhbXBsZVJlZmVyZW50aWFsSW50ZWdyaXR5KCkge1xuICBjb25zdCBsb2dnZXIgPSBjcmVhdGVFbmhhbmNlZExvZ2dlcignaW50ZWdyaXR5LWV4YW1wbGUnKTtcbiAgY29uc3Qgc2VydmljZSA9IGdldFJlZmVyZW50aWFsSW50ZWdyaXR5U2VydmljZSgnaW50ZWdyaXR5LWV4YW1wbGUnKTtcblxuICBjb25zdCBkb2N0b3JJZCA9ICdkb2MtMTIzJztcbiAgY29uc3QgcmVxdWVzdElkID0gJ2V4YW1wbGUtcmVxdWVzdC00NTYnO1xuXG4gIC8vIFZhbGlkYXRlIGRvY3RvciBleGlzdHNcbiAgY29uc3QgdmFsaWRhdGlvbiA9IGF3YWl0IHNlcnZpY2UudmFsaWRhdGVEb2N0b3JFeGlzdHMoZG9jdG9ySWQsIHtcbiAgICByZXF1ZXN0SWQsXG4gICAgb3BlcmF0aW9uOiAndmFsaWRhdGVfZG9jdG9yJyxcbiAgfSk7XG5cbiAgbG9nZ2VyLmluZm8oJ0RvY3RvciB2YWxpZGF0aW9uIHJlc3VsdCcsIHtcbiAgICByZXF1ZXN0SWQsXG4gICAgZG9jdG9ySWQsXG4gICAgb3BlcmF0aW9uOiAndmFsaWRhdGVfZG9jdG9yJyxcbiAgICBpc1ZhbGlkOiB2YWxpZGF0aW9uLmlzVmFsaWQsXG4gICAgZXhpc3RzOiB2YWxpZGF0aW9uLmV4aXN0cyxcbiAgfSk7XG5cbiAgLy8gQ2hlY2sgZm9yIGR1cGxpY2F0ZSBzZXJ2aWNlXG4gIGNvbnN0IGR1cGxpY2F0ZUNoZWNrID0gYXdhaXQgc2VydmljZS5jaGVja0R1cGxpY2F0ZUNvbnN1bHRhdGlvblNlcnZpY2UoXG4gICAgZG9jdG9ySWQsXG4gICAgJ2NvbnN1bHRhdGlvbicsXG4gICAgeyByZXF1ZXN0SWQsIG9wZXJhdGlvbjogJ2NoZWNrX2R1cGxpY2F0ZScgfVxuICApO1xuXG4gIGxvZ2dlci5pbmZvKCdEdXBsaWNhdGUgY2hlY2sgcmVzdWx0Jywge1xuICAgIHJlcXVlc3RJZCxcbiAgICBkb2N0b3JJZCxcbiAgICBzZXJ2aWNlVHlwZTogJ2NvbnN1bHRhdGlvbicsXG4gICAgb3BlcmF0aW9uOiAnY2hlY2tfZHVwbGljYXRlJyxcbiAgICBpc0R1cGxpY2F0ZTogZHVwbGljYXRlQ2hlY2suaXNEdXBsaWNhdGUsXG4gIH0pO1xuXG4gIC8vIFZhbGlkYXRlIGRlbGV0aW9uXG4gIGNvbnN0IGRlbGV0aW9uVmFsaWRhdGlvbiA9IGF3YWl0IHNlcnZpY2UudmFsaWRhdGVEb2N0b3JEZWxldGlvbihkb2N0b3JJZCwge1xuICAgIHJlcXVlc3RJZCxcbiAgICBvcGVyYXRpb246ICd2YWxpZGF0ZV9kZWxldGlvbicsXG4gIH0pO1xuXG4gIGxvZ2dlci5pbmZvKCdEZWxldGlvbiB2YWxpZGF0aW9uIHJlc3VsdCcsIHtcbiAgICByZXF1ZXN0SWQsXG4gICAgZG9jdG9ySWQsXG4gICAgb3BlcmF0aW9uOiAndmFsaWRhdGVfZGVsZXRpb24nLFxuICAgIGNhbkRlbGV0ZTogZGVsZXRpb25WYWxpZGF0aW9uLmNhbkRlbGV0ZSxcbiAgICByZWxhdGVkVGFibGVzOiBkZWxldGlvblZhbGlkYXRpb24ucmVsYXRlZFRhYmxlcyxcbiAgfSk7XG5cbiAgcmV0dXJuIHsgdmFsaWRhdGlvbiwgZHVwbGljYXRlQ2hlY2ssIGRlbGV0aW9uVmFsaWRhdGlvbiB9O1xufVxuXG4vLyBFeGFtcGxlIG9mIGVuaGFuY2VkIGxvZ2dpbmcgdXNhZ2VcbmV4cG9ydCBmdW5jdGlvbiBleGFtcGxlRW5oYW5jZWRMb2dnaW5nKCkge1xuICBjb25zdCBsb2dnZXIgPSBjcmVhdGVFbmhhbmNlZExvZ2dlcignbG9nZ2luZy1leGFtcGxlJywge1xuICAgIGNvcnJlbGF0aW9uSWQ6ICdjb3JyLTEyMycsXG4gICAgdHJhY2VJZDogJ3RyYWNlLTQ1NicsXG4gICAgdGFnczoge1xuICAgICAgY29tcG9uZW50OiAnZXhhbXBsZScsXG4gICAgICB2ZXJzaW9uOiAnMS4wLjAnLFxuICAgIH0sXG4gIH0pO1xuXG4gIC8vIEJhc2ljIGxvZ2dpbmdcbiAgbG9nZ2VyLmluZm8oJ09wZXJhdGlvbiBzdGFydGVkJywge1xuICAgIG9wZXJhdGlvbjogJ2V4YW1wbGVfb3BlcmF0aW9uJyxcbiAgICB1c2VySWQ6ICd1c2VyLTEyMycsXG4gIH0pO1xuXG4gIC8vIEFQSSBsb2dnaW5nXG4gIGxvZ2dlci5sb2dBcGlSZXF1ZXN0KCdQT1NUJywgJy9hcGkvZG9jdG9ycycsIHtcbiAgICByZXF1ZXN0SWQ6ICdyZXEtMTIzJyxcbiAgfSk7XG5cbiAgbG9nZ2VyLmxvZ0FwaVJlc3BvbnNlKCdQT1NUJywgJy9hcGkvZG9jdG9ycycsIDIwMSwgMTUwLCB7XG4gICAgcmVxdWVzdElkOiAncmVxLTEyMycsXG4gICAgcmVzcG9uc2VTaXplOiAxMDI0LFxuICB9KTtcblxuICAvLyBEYXRhYmFzZSBsb2dnaW5nXG4gIGxvZ2dlci5sb2dEYXRhYmFzZVF1ZXJ5KCdJTlNFUlQnLCAnRG9jdG9yQmFzaWNJbmZvVGFibGUnLCB0cnVlLCA0NSwge1xuICAgIHJlcXVlc3RJZDogJ3JlcS0xMjMnLFxuICAgIGRvY3RvcklkOiAnZG9jLTEyMycsXG4gIH0pO1xuXG4gIC8vIEJ1c2luZXNzIGV2ZW50IGxvZ2dpbmdcbiAgbG9nZ2VyLmxvZ0J1c2luZXNzRXZlbnQoJ2RvY3Rvcl9jcmVhdGVkJywgdHJ1ZSwge1xuICAgIGRvY3RvcklkOiAnZG9jLTEyMycsXG4gICAgc3BlY2lhbGl6YXRpb246ICdjYXJkaW9sb2d5JyxcbiAgfSwge1xuICAgIHJlcXVlc3RJZDogJ3JlcS0xMjMnLFxuICB9KTtcblxuICAvLyBTZWN1cml0eSBldmVudCBsb2dnaW5nXG4gIGxvZ2dlci5sb2dTZWN1cml0eUV2ZW50KCdhdXRoZW50aWNhdGlvbl9mYWlsZWQnLCAnbWVkaXVtJywge1xuICAgIHJlYXNvbjogJ2ludmFsaWRfY3JlZGVudGlhbHMnLFxuICAgIGF0dGVtcHRzOiAzLFxuICB9LCB7XG4gICAgcmVxdWVzdElkOiAncmVxLTEyMycsXG4gICAgdXNlcklkOiAndXNlci0xMjMnLFxuICB9KTtcblxuICAvLyBQZXJmb3JtYW5jZSBtZXRyaWMgbG9nZ2luZ1xuICBsb2dnZXIubG9nUGVyZm9ybWFuY2VNZXRyaWMoJ3Jlc3BvbnNlX3RpbWUnLCAxNTAsICdtcycsIHtcbiAgICByZXF1ZXN0SWQ6ICdyZXEtMTIzJyxcbiAgICBlbmRwb2ludDogJy9hcGkvZG9jdG9ycycsXG4gIH0pO1xuXG4gIC8vIENoaWxkIGxvZ2dlclxuICBjb25zdCBjaGlsZExvZ2dlciA9IGxvZ2dlci5jcmVhdGVDaGlsZExvZ2dlcih7XG4gICAgZG9jdG9ySWQ6ICdkb2MtMTIzJyxcbiAgICB0YWdzOiB7XG4gICAgICBvcGVyYXRpb246ICdkb2N0b3JfbWFuYWdlbWVudCcsXG4gICAgfSxcbiAgfSk7XG5cbiAgY2hpbGRMb2dnZXIuaW5mbygnVXNpbmcgY2hpbGQgbG9nZ2VyIHdpdGggYWRkaXRpb25hbCBjb250ZXh0Jyk7XG59XG5cbi8vIEV4YW1wbGUgb2YgcGVyZm9ybWFuY2UgbW9uaXRvcmluZ1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGV4YW1wbGVQZXJmb3JtYW5jZU1vbml0b3JpbmcoKSB7XG4gIGNvbnN0IGxvZ2dlciA9IGNyZWF0ZUVuaGFuY2VkTG9nZ2VyKCdwZXJmb3JtYW5jZS1leGFtcGxlJyk7XG4gIFxuICBjb25zdCBtb25pdG9yID0gY3JlYXRlRW5oYW5jZWRQZXJmb3JtYW5jZU1vbml0b3IoXG4gICAgbG9nZ2VyLFxuICAgICdkYXRhYmFzZV9vcGVyYXRpb24nLFxuICAgIHtcbiAgICAgIHJlcXVlc3RJZDogJ3JlcS0xMjMnLFxuICAgICAgb3BlcmF0aW9uOiAnZ2V0X2RvY3RvcicsXG4gICAgICB0YWdzOiB7XG4gICAgICAgIHF1ZXJ5VHlwZTogJ2dldF9pdGVtJyxcbiAgICAgIH0sXG4gICAgfVxuICApO1xuXG4gIHRyeSB7XG4gICAgLy8gU2ltdWxhdGUgc29tZSB3b3JrXG4gICAgYXdhaXQgbmV3IFByb21pc2UocmVzb2x2ZSA9PiBzZXRUaW1lb3V0KHJlc29sdmUsIDEwMCkpO1xuICAgIFxuICAgIC8vIEVuZCBtb25pdG9yaW5nIHdpdGggc3VjY2Vzc1xuICAgIGNvbnN0IGR1cmF0aW9uID0gbW9uaXRvci5lbmQodHJ1ZSwge1xuICAgICAgcmVjb3Jkc1Byb2Nlc3NlZDogMSxcbiAgICAgIG1ldHJpY3M6IHtcbiAgICAgICAgcmVjb3JkQ291bnQ6IDEsXG4gICAgICB9LFxuICAgIH0pO1xuXG4gICAgbG9nZ2VyLmluZm8oYE9wZXJhdGlvbiBjb21wbGV0ZWQgaW4gJHtkdXJhdGlvbn1tc2ApO1xuICAgIFxuICAgIHJldHVybiBkdXJhdGlvbjtcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAvLyBFbmQgbW9uaXRvcmluZyB3aXRoIGVycm9yXG4gICAgY29uc3QgZHVyYXRpb24gPSBtb25pdG9yLmVuZFdpdGhFcnJvcihlcnJvciBhcyBFcnJvciwge1xuICAgICAgZXJyb3JEZXRhaWxzOiAnU2ltdWxhdGVkIGVycm9yJyxcbiAgICB9KTtcblxuICAgIHRocm93IGVycm9yO1xuICB9XG59Il19