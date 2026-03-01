"use strict";
/**
 * Migration Control and Validation Usage Examples
 *
 * This file demonstrates how to use the MigrationControlService and
 * MigrationValidationService for managing API-wise migration from DynamoDB to RDS.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.initializeMigrationExample = initializeMigrationExample;
exports.startMigrationExample = startMigrationExample;
exports.validateDataConsistencyExample = validateDataConsistencyExample;
exports.completeMigrationExample = completeMigrationExample;
exports.initiateRollbackExample = initiateRollbackExample;
exports.executeRollbackExample = executeRollbackExample;
exports.getMigrationReportExample = getMigrationReportExample;
exports.comprehensiveValidationExample = comprehensiveValidationExample;
exports.completeMigrationWorkflowExample = completeMigrationWorkflowExample;
exports.monitorMigrationProgressExample = monitorMigrationProgressExample;
exports.handleMigrationFailureExample = handleMigrationFailureExample;
const logger_1 = require("../logger");
const logger = new logger_1.Logger('MigrationControlUsage');
/**
 * Example 1: Initialize migration status for an API
 */
async function initializeMigrationExample(migrationControlService) {
    logger.info('Example 1: Initialize migration status');
    try {
        // Initialize migration status for the users API
        const status = await migrationControlService.initializeMigrationStatus('users');
        logger.info('Migration status initialized', {
            apiName: status.apiName,
            status: status.status,
            migratedToRds: status.migratedToRds,
        });
    }
    catch (error) {
        logger.error('Failed to initialize migration status', { error });
    }
}
/**
 * Example 2: Start migration for an API
 */
async function startMigrationExample(migrationControlService) {
    logger.info('Example 2: Start migration');
    try {
        // Start migration for the users API
        const status = await migrationControlService.startMigration('users');
        logger.info('Migration started', {
            apiName: status.apiName,
            status: status.status,
            startTime: status.startTime,
        });
    }
    catch (error) {
        logger.error('Failed to start migration', { error });
    }
}
/**
 * Example 3: Validate data consistency before completing migration
 */
async function validateDataConsistencyExample(migrationControlService) {
    logger.info('Example 3: Validate data consistency');
    try {
        // Validate data consistency for the users API
        // Sample 100 records from RDS and compare with DynamoDB
        const result = await migrationControlService.validateDataConsistency('users', 100);
        logger.info('Data consistency validation completed', {
            apiName: result.apiName,
            totalRecords: result.totalRecords,
            isValid: result.isValid,
            inconsistencies: result.inconsistencies.length,
        });
        if (!result.isValid) {
            logger.warn('Data inconsistencies detected', {
                inconsistencies: result.inconsistencies.slice(0, 5), // Show first 5
            });
        }
    }
    catch (error) {
        logger.error('Failed to validate data consistency', { error });
    }
}
/**
 * Example 4: Complete migration for an API
 */
async function completeMigrationExample(migrationControlService) {
    logger.info('Example 4: Complete migration');
    try {
        // Complete migration for the users API
        const status = await migrationControlService.completeMigration('users');
        logger.info('Migration completed', {
            apiName: status.apiName,
            status: status.status,
            migratedToRds: status.migratedToRds,
            completionTime: status.completionTime,
        });
    }
    catch (error) {
        logger.error('Failed to complete migration', { error });
    }
}
/**
 * Example 5: Initiate rollback if issues are detected
 */
async function initiateRollbackExample(migrationControlService) {
    logger.info('Example 5: Initiate rollback');
    try {
        // Initiate rollback for the users API due to data inconsistency
        const procedure = await migrationControlService.initiateRollback('users', 'Critical data inconsistencies detected during validation');
        logger.info('Rollback initiated', {
            apiName: procedure.apiName,
            rollbackId: procedure.rollbackId,
            reason: procedure.reason,
        });
    }
    catch (error) {
        logger.error('Failed to initiate rollback', { error });
    }
}
/**
 * Example 6: Execute rollback
 */
async function executeRollbackExample(migrationControlService, rollbackId) {
    logger.info('Example 6: Execute rollback');
    try {
        // Execute the rollback procedure
        const procedure = await migrationControlService.executeRollback(rollbackId);
        logger.info('Rollback executed', {
            apiName: procedure.apiName,
            status: procedure.status,
            completedAt: procedure.completedAt,
        });
        logger.info('API reverted to DynamoDB', {
            apiName: procedure.apiName,
        });
    }
    catch (error) {
        logger.error('Failed to execute rollback', { error });
    }
}
/**
 * Example 7: Get migration status for all APIs
 */
async function getMigrationReportExample(migrationControlService) {
    logger.info('Example 7: Get migration report');
    try {
        // Get comprehensive migration report
        const report = await migrationControlService.getMigrationReport();
        logger.info('Migration report', {
            timestamp: report.timestamp,
            totalApis: report.totalApis,
            migratedApis: report.migratedApis,
            inProgressApis: report.inProgressApis,
            failedApis: report.failedApis,
        });
        // Log status of each API
        for (const status of report.statuses) {
            logger.info('API migration status', {
                api: status.apiName,
                status: status.status,
                migratedToRds: status.migratedToRds,
                validationStatus: status.dataValidationStatus,
            });
        }
    }
    catch (error) {
        logger.error('Failed to get migration report', { error });
    }
}
/**
 * Example 8: Comprehensive validation with detailed report
 */
async function comprehensiveValidationExample(validationService) {
    logger.info('Example 8: Comprehensive validation');
    try {
        // Validate all records for the users API
        const report = await validationService.validateAllRecords('users', 1000);
        logger.info('Validation report', {
            apiName: report.apiName,
            totalRecords: report.totalRecords,
            validRecords: report.validRecords,
            invalidRecords: report.invalidRecords,
            recordsWithWarnings: report.recordsWithWarnings,
            overallStatus: report.summary.overallStatus,
        });
        logger.info('Validation summary', {
            dataIntegrity: report.summary.dataIntegrity,
            schemaCompliance: report.summary.schemaCompliance,
            referentialIntegrity: report.summary.referentialIntegrity,
        });
        // Log details of invalid records
        if (report.invalidRecords > 0) {
            const invalidDetails = report.validationDetails.filter((d) => !d.isValid);
            logger.warn('Invalid records found', {
                count: invalidDetails.length,
                samples: invalidDetails.slice(0, 3).map((d) => ({
                    recordId: d.recordId,
                    errors: d.errors.map((e) => e.message),
                })),
            });
        }
    }
    catch (error) {
        logger.error('Failed to perform comprehensive validation', { error });
    }
}
/**
 * Example 9: Complete migration workflow
 */
async function completeMigrationWorkflowExample(migrationControlService, validationService, apiName) {
    logger.info('Example 9: Complete migration workflow', { apiName });
    try {
        // Step 1: Initialize migration status
        logger.info('Step 1: Initializing migration status');
        await migrationControlService.initializeMigrationStatus(apiName);
        // Step 2: Start migration
        logger.info('Step 2: Starting migration');
        await migrationControlService.startMigration(apiName);
        // Step 3: Validate data consistency
        logger.info('Step 3: Validating data consistency');
        const consistencyResult = await migrationControlService.validateDataConsistency(apiName, 100);
        if (!consistencyResult.isValid) {
            logger.error('Data consistency validation failed', {
                inconsistencies: consistencyResult.inconsistencies.length,
            });
            // Initiate rollback
            logger.info('Step 4a: Initiating rollback due to validation failure');
            const rollbackProcedure = await migrationControlService.initiateRollback(apiName, 'Data consistency validation failed');
            // Execute rollback
            await migrationControlService.executeRollback(rollbackProcedure.rollbackId);
            logger.info('Rollback completed');
            return;
        }
        // Step 4: Comprehensive validation
        logger.info('Step 4: Performing comprehensive validation');
        const validationReport = await validationService.validateAllRecords(apiName, 1000);
        if (validationReport.summary.overallStatus === 'failed') {
            logger.error('Comprehensive validation failed', {
                invalidRecords: validationReport.invalidRecords,
            });
            // Initiate rollback
            logger.info('Step 5a: Initiating rollback due to validation failure');
            const rollbackProcedure = await migrationControlService.initiateRollback(apiName, 'Comprehensive validation failed');
            // Execute rollback
            await migrationControlService.executeRollback(rollbackProcedure.rollbackId);
            logger.info('Rollback completed');
            return;
        }
        // Step 5: Complete migration
        logger.info('Step 5: Completing migration');
        const finalStatus = await migrationControlService.completeMigration(apiName);
        logger.info('Migration workflow completed successfully', {
            apiName: finalStatus.apiName,
            status: finalStatus.status,
            migratedToRds: finalStatus.migratedToRds,
        });
    }
    catch (error) {
        logger.error('Migration workflow failed', { apiName, error });
    }
}
/**
 * Example 10: Monitor migration progress across all APIs
 */
async function monitorMigrationProgressExample(migrationControlService) {
    logger.info('Example 10: Monitor migration progress');
    try {
        // Get migration report
        const report = await migrationControlService.getMigrationReport();
        // Calculate progress percentage
        const progressPercentage = (report.migratedApis / report.totalApis) * 100;
        logger.info('Migration progress', {
            timestamp: report.timestamp,
            progressPercentage: progressPercentage.toFixed(2),
            migratedApis: report.migratedApis,
            inProgressApis: report.inProgressApis,
            failedApis: report.failedApis,
            totalApis: report.totalApis,
        });
        // Log status of each API
        logger.info('API-wise migration status:');
        for (const status of report.statuses) {
            const statusEmoji = status.status === 'completed' ? '✓' : status.status === 'failed' ? '✗' : '→';
            logger.info(`${statusEmoji} ${status.apiName}: ${status.status}`, {
                migratedToRds: status.migratedToRds,
                validationStatus: status.dataValidationStatus,
            });
        }
    }
    catch (error) {
        logger.error('Failed to monitor migration progress', { error });
    }
}
/**
 * Example 11: Handle migration failure and recovery
 */
async function handleMigrationFailureExample(migrationControlService, apiName, errorMessage) {
    logger.info('Example 11: Handle migration failure and recovery', { apiName });
    try {
        // Mark migration as failed
        logger.info('Marking migration as failed');
        const failedStatus = await migrationControlService.failMigration(apiName, errorMessage);
        logger.info('Migration marked as failed', {
            apiName: failedStatus.apiName,
            status: failedStatus.status,
            errorMessage: failedStatus.errorMessage,
        });
        // Initiate rollback
        logger.info('Initiating rollback');
        const rollbackProcedure = await migrationControlService.initiateRollback(apiName, `Migration failed: ${errorMessage}`);
        // Execute rollback
        logger.info('Executing rollback');
        const completedRollback = await migrationControlService.executeRollback(rollbackProcedure.rollbackId);
        logger.info('Recovery completed', {
            apiName: completedRollback.apiName,
            rollbackStatus: completedRollback.status,
        });
    }
    catch (error) {
        logger.error('Failed to handle migration failure', { apiName, error });
    }
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibWlncmF0aW9uLWNvbnRyb2wtdXNhZ2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJtaWdyYXRpb24tY29udHJvbC11c2FnZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7O0dBS0c7O0FBWUgsZ0VBaUJDO0FBS0Qsc0RBaUJDO0FBS0Qsd0VBeUJDO0FBS0QsNERBa0JDO0FBS0QsMERBb0JDO0FBS0Qsd0RBc0JDO0FBS0QsOERBNkJDO0FBS0Qsd0VBc0NDO0FBS0QsNEVBd0VDO0FBS0QsMEVBaUNDO0FBS0Qsc0VBc0NDO0FBbFlELHNDQUFtQztBQUVuQyxNQUFNLE1BQU0sR0FBRyxJQUFJLGVBQU0sQ0FBQyx1QkFBdUIsQ0FBQyxDQUFDO0FBRW5EOztHQUVHO0FBQ0ksS0FBSyxVQUFVLDBCQUEwQixDQUM5Qyx1QkFBZ0Q7SUFFaEQsTUFBTSxDQUFDLElBQUksQ0FBQyx3Q0FBd0MsQ0FBQyxDQUFDO0lBRXRELElBQUksQ0FBQztRQUNILGdEQUFnRDtRQUNoRCxNQUFNLE1BQU0sR0FBRyxNQUFNLHVCQUF1QixDQUFDLHlCQUF5QixDQUFDLE9BQU8sQ0FBQyxDQUFDO1FBRWhGLE1BQU0sQ0FBQyxJQUFJLENBQUMsOEJBQThCLEVBQUU7WUFDMUMsT0FBTyxFQUFFLE1BQU0sQ0FBQyxPQUFPO1lBQ3ZCLE1BQU0sRUFBRSxNQUFNLENBQUMsTUFBTTtZQUNyQixhQUFhLEVBQUUsTUFBTSxDQUFDLGFBQWE7U0FDcEMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7UUFDZixNQUFNLENBQUMsS0FBSyxDQUFDLHVDQUF1QyxFQUFFLEVBQUUsS0FBSyxFQUFFLENBQUMsQ0FBQztJQUNuRSxDQUFDO0FBQ0gsQ0FBQztBQUVEOztHQUVHO0FBQ0ksS0FBSyxVQUFVLHFCQUFxQixDQUN6Qyx1QkFBZ0Q7SUFFaEQsTUFBTSxDQUFDLElBQUksQ0FBQyw0QkFBNEIsQ0FBQyxDQUFDO0lBRTFDLElBQUksQ0FBQztRQUNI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QUF1QixDQUFDLGVBQWUsQ0FDckUsaUJBQWlCLENBQUMsVUFBVSxDQUM3QixDQUFDO1FBRUYsTUFBTSxDQUFDLElBQUksQ0FBQyxvQkFBb0IsRUFBRTtZQUNoQyxPQUFPLEVBQUUsaUJBQWlCLENBQUMsT0FBTztZQUNsQyxjQUFjLEVBQUUsaUJBQWlCLENBQUMsTUFBTTtTQUN6QyxDQUFDLENBQUM7SUFDTCxDQUFDO0lBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztRQUNmLE1BQU0sQ0FBQyxLQUFLLENBQUMsb0NBQW9DLEVBQUUsRUFBRSxPQUFPLEVBQUUsS0FBSyxFQUFFLENBQUMsQ0FBQztJQUN6RSxDQUFDO0FBQ0gsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbIi8qKlxuICogTWlncmF0aW9uIENvbnRyb2wgYW5kIFZhbGlkYXRpb24gVXNhZ2UgRXhhbXBsZXNcbiAqIFxuICogVGhpcyBmaWxlIGRlbW9uc3RyYXRlcyBob3cgdG8gdXNlIHRoZSBNaWdyYXRpb25Db250cm9sU2VydmljZSBhbmRcbiAqIE1pZ3JhdGlvblZhbGlkYXRpb25TZXJ2aWNlIGZvciBtYW5hZ2luZyBBUEktd2lzZSBtaWdyYXRpb24gZnJvbSBEeW5hbW9EQiB0byBSRFMuXG4gKi9cblxuaW1wb3J0IHsgTWlncmF0aW9uQ29udHJvbFNlcnZpY2UgfSBmcm9tICcuLi8uLi9saWIvbWlncmF0aW9uLWNvbnRyb2wtc2VydmljZSc7XG5pbXBvcnQgeyBNaWdyYXRpb25WYWxpZGF0aW9uU2VydmljZSB9IGZyb20gJy4uLy4uL2xpYi9taWdyYXRpb24tdmFsaWRhdGlvbi1zZXJ2aWNlJztcbmltcG9ydCB7IERhdGFTZXJ2aWNlRmFjdG9yeSB9IGZyb20gJy4uLy4uL2xpYi9kYXRhLXNlcnZpY2UtZmFjdG9yeSc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9sb2dnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBuZXcgTG9nZ2VyKCdNaWdyYXRpb25Db250cm9sVXNhZ2UnKTtcblxuLyoqXG4gKiBFeGFtcGxlIDE6IEluaXRpYWxpemUgbWlncmF0aW9uIHN0YXR1cyBmb3IgYW4gQVBJXG4gKi9cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBpbml0aWFsaXplTWlncmF0aW9uRXhhbXBsZShcbiAgbWlncmF0aW9uQ29udHJvbFNlcnZpY2U6IE1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlXG4pOiBQcm9taXNlPHZvaWQ+IHtcbiAgbG9nZ2VyLmluZm8oJ0V4YW1wbGUgMTogSW5pdGlhbGl6ZSBtaWdyYXRpb24gc3RhdHVzJyk7XG5cbiAgdHJ5IHtcbiAgICAvLyBJbml0aWFsaXplIG1pZ3JhdGlvbiBzdGF0dXMgZm9yIHRoZSB1c2VycyBBUElcbiAgICBjb25zdCBzdGF0dXMgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS5pbml0aWFsaXplTWlncmF0aW9uU3RhdHVzKCd1c2VycycpO1xuXG4gICAgbG9nZ2VyLmluZm8oJ01pZ3JhdGlvbiBzdGF0dXMgaW5pdGlhbGl6ZWQnLCB7XG4gICAgICBhcGlOYW1lOiBzdGF0dXMuYXBpTmFtZSxcbiAgICAgIHN0YXR1czogc3RhdHVzLnN0YXR1cyxcbiAgICAgIG1pZ3JhdGVkVG9SZHM6IHN0YXR1cy5taWdyYXRlZFRvUmRzLFxuICAgIH0pO1xuICB9IGNhdGNoIChlcnJvcikge1xuICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGluaXRpYWxpemUgbWlncmF0aW9uIHN0YXR1cycsIHsgZXJyb3IgfSk7XG4gIH1cbn1cblxuLyoqXG4gKiBFeGFtcGxlIDI6IFN0YXJ0IG1pZ3JhdGlvbiBmb3IgYW4gQVBJXG4gKi9cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBzdGFydE1pZ3JhdGlvbkV4YW1wbGUoXG4gIG1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlOiBNaWdyYXRpb25Db250cm9sU2VydmljZVxuKTogUHJvbWlzZTx2b2lkPiB7XG4gIGxvZ2dlci5pbmZvKCdFeGFtcGxlIDI6IFN0YXJ0IG1pZ3JhdGlvbicpO1xuXG4gIHRyeSB7XG4gICAgLy8gU3RhcnQgbWlncmF0aW9uIGZvciB0aGUgdXNlcnMgQVBJXG4gICAgY29uc3Qgc3RhdHVzID0gYXdhaXQgbWlncmF0aW9uQ29udHJvbFNlcnZpY2Uuc3RhcnRNaWdyYXRpb24oJ3VzZXJzJyk7XG5cbiAgICBsb2dnZXIuaW5mbygnTWlncmF0aW9uIHN0YXJ0ZWQnLCB7XG4gICAgICBhcGlOYW1lOiBzdGF0dXMuYXBpTmFtZSxcbiAgICAgIHN0YXR1czogc3RhdHVzLnN0YXR1cyxcbiAgICAgIHN0YXJ0VGltZTogc3RhdHVzLnN0YXJ0VGltZSxcbiAgICB9KTtcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBzdGFydCBtaWdyYXRpb24nLCB7IGVycm9yIH0pO1xuICB9XG59XG5cbi8qKlxuICogRXhhbXBsZSAzOiBWYWxpZGF0ZSBkYXRhIGNvbnNpc3RlbmN5IGJlZm9yZSBjb21wbGV0aW5nIG1pZ3JhdGlvblxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gdmFsaWRhdGVEYXRhQ29uc2lzdGVuY3lFeGFtcGxlKFxuICBtaWdyYXRpb25Db250cm9sU2VydmljZTogTWlncmF0aW9uQ29udHJvbFNlcnZpY2Vcbik6IFByb21pc2U8dm9pZD4ge1xuICBsb2dnZXIuaW5mbygnRXhhbXBsZSAzOiBWYWxpZGF0ZSBkYXRhIGNvbnNpc3RlbmN5Jyk7XG5cbiAgdHJ5IHtcbiAgICAvLyBWYWxpZGF0ZSBkYXRhIGNvbnNpc3RlbmN5IGZvciB0aGUgdXNlcnMgQVBJXG4gICAgLy8gU2FtcGxlIDEwMCByZWNvcmRzIGZyb20gUkRTIGFuZCBjb21wYXJlIHdpdGggRHluYW1vREJcbiAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS52YWxpZGF0ZURhdGFDb25zaXN0ZW5jeSgndXNlcnMnLCAxMDApO1xuXG4gICAgbG9nZ2VyLmluZm8oJ0RhdGEgY29uc2lzdGVuY3kgdmFsaWRhdGlvbiBjb21wbGV0ZWQnLCB7XG4gICAgICBhcGlOYW1lOiByZXN1bHQuYXBpTmFtZSxcbiAgICAgIHRvdGFsUmVjb3JkczogcmVzdWx0LnRvdGFsUmVjb3JkcyxcbiAgICAgIGlzVmFsaWQ6IHJlc3VsdC5pc1ZhbGlkLFxuICAgICAgaW5jb25zaXN0ZW5jaWVzOiByZXN1bHQuaW5jb25zaXN0ZW5jaWVzLmxlbmd0aCxcbiAgICB9KTtcblxuICAgIGlmICghcmVzdWx0LmlzVmFsaWQpIHtcbiAgICAgIGxvZ2dlci53YXJuKCdEYXRhIGluY29uc2lzdGVuY2llcyBkZXRlY3RlZCcsIHtcbiAgICAgICAgaW5jb25zaXN0ZW5jaWVzOiByZXN1bHQuaW5jb25zaXN0ZW5jaWVzLnNsaWNlKDAsIDUpLCAvLyBTaG93IGZpcnN0IDVcbiAgICAgIH0pO1xuICAgIH1cbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byB2YWxpZGF0ZSBkYXRhIGNvbnNpc3RlbmN5JywgeyBlcnJvciB9KTtcbiAgfVxufVxuXG4vKipcbiAqIEV4YW1wbGUgNDogQ29tcGxldGUgbWlncmF0aW9uIGZvciBhbiBBUElcbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGNvbXBsZXRlTWlncmF0aW9uRXhhbXBsZShcbiAgbWlncmF0aW9uQ29udHJvbFNlcnZpY2U6IE1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlXG4pOiBQcm9taXNlPHZvaWQ+IHtcbiAgbG9nZ2VyLmluZm8oJ0V4YW1wbGUgNDogQ29tcGxldGUgbWlncmF0aW9uJyk7XG5cbiAgdHJ5IHtcbiAgICAvLyBDb21wbGV0ZSBtaWdyYXRpb24gZm9yIHRoZSB1c2VycyBBUElcbiAgICBjb25zdCBzdGF0dXMgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS5jb21wbGV0ZU1pZ3JhdGlvbigndXNlcnMnKTtcblxuICAgIGxvZ2dlci5pbmZvKCdNaWdyYXRpb24gY29tcGxldGVkJywge1xuICAgICAgYXBpTmFtZTogc3RhdHVzLmFwaU5hbWUsXG4gICAgICBzdGF0dXM6IHN0YXR1cy5zdGF0dXMsXG4gICAgICBtaWdyYXRlZFRvUmRzOiBzdGF0dXMubWlncmF0ZWRUb1JkcyxcbiAgICAgIGNvbXBsZXRpb25UaW1lOiBzdGF0dXMuY29tcGxldGlvblRpbWUsXG4gICAgfSk7XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gY29tcGxldGUgbWlncmF0aW9uJywgeyBlcnJvciB9KTtcbiAgfVxufVxuXG4vKipcbiAqIEV4YW1wbGUgNTogSW5pdGlhdGUgcm9sbGJhY2sgaWYgaXNzdWVzIGFyZSBkZXRlY3RlZFxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gaW5pdGlhdGVSb2xsYmFja0V4YW1wbGUoXG4gIG1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlOiBNaWdyYXRpb25Db250cm9sU2VydmljZVxuKTogUHJvbWlzZTx2b2lkPiB7XG4gIGxvZ2dlci5pbmZvKCdFeGFtcGxlIDU6IEluaXRpYXRlIHJvbGxiYWNrJyk7XG5cbiAgdHJ5IHtcbiAgICAvLyBJbml0aWF0ZSByb2xsYmFjayBmb3IgdGhlIHVzZXJzIEFQSSBkdWUgdG8gZGF0YSBpbmNvbnNpc3RlbmN5XG4gICAgY29uc3QgcHJvY2VkdXJlID0gYXdhaXQgbWlncmF0aW9uQ29udHJvbFNlcnZpY2UuaW5pdGlhdGVSb2xsYmFjayhcbiAgICAgICd1c2VycycsXG4gICAgICAnQ3JpdGljYWwgZGF0YSBpbmNvbnNpc3RlbmNpZXMgZGV0ZWN0ZWQgZHVyaW5nIHZhbGlkYXRpb24nXG4gICAgKTtcblxuICAgIGxvZ2dlci5pbmZvKCdSb2xsYmFjayBpbml0aWF0ZWQnLCB7XG4gICAgICBhcGlOYW1lOiBwcm9jZWR1cmUuYXBpTmFtZSxcbiAgICAgIHJvbGxiYWNrSWQ6IHByb2NlZHVyZS5yb2xsYmFja0lkLFxuICAgICAgcmVhc29uOiBwcm9jZWR1cmUucmVhc29uLFxuICAgIH0pO1xuICB9IGNhdGNoIChlcnJvcikge1xuICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGluaXRpYXRlIHJvbGxiYWNrJywgeyBlcnJvciB9KTtcbiAgfVxufVxuXG4vKipcbiAqIEV4YW1wbGUgNjogRXhlY3V0ZSByb2xsYmFja1xuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gZXhlY3V0ZVJvbGxiYWNrRXhhbXBsZShcbiAgbWlncmF0aW9uQ29udHJvbFNlcnZpY2U6IE1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlLFxuICByb2xsYmFja0lkOiBzdHJpbmdcbik6IFByb21pc2U8dm9pZD4ge1xuICBsb2dnZXIuaW5mbygnRXhhbXBsZSA2OiBFeGVjdXRlIHJvbGxiYWNrJyk7XG5cbiAgdHJ5IHtcbiAgICAvLyBFeGVjdXRlIHRoZSByb2xsYmFjayBwcm9jZWR1cmVcbiAgICBjb25zdCBwcm9jZWR1cmUgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS5leGVjdXRlUm9sbGJhY2socm9sbGJhY2tJZCk7XG5cbiAgICBsb2dnZXIuaW5mbygnUm9sbGJhY2sgZXhlY3V0ZWQnLCB7XG4gICAgICBhcGlOYW1lOiBwcm9jZWR1cmUuYXBpTmFtZSxcbiAgICAgIHN0YXR1czogcHJvY2VkdXJlLnN0YXR1cyxcbiAgICAgIGNvbXBsZXRlZEF0OiBwcm9jZWR1cmUuY29tcGxldGVkQXQsXG4gICAgfSk7XG5cbiAgICBsb2dnZXIuaW5mbygnQVBJIHJldmVydGVkIHRvIER5bmFtb0RCJywge1xuICAgICAgYXBpTmFtZTogcHJvY2VkdXJlLmFwaU5hbWUsXG4gICAgfSk7XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gZXhlY3V0ZSByb2xsYmFjaycsIHsgZXJyb3IgfSk7XG4gIH1cbn1cblxuLyoqXG4gKiBFeGFtcGxlIDc6IEdldCBtaWdyYXRpb24gc3RhdHVzIGZvciBhbGwgQVBJc1xuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gZ2V0TWlncmF0aW9uUmVwb3J0RXhhbXBsZShcbiAgbWlncmF0aW9uQ29udHJvbFNlcnZpY2U6IE1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlXG4pOiBQcm9taXNlPHZvaWQ+IHtcbiAgbG9nZ2VyLmluZm8oJ0V4YW1wbGUgNzogR2V0IG1pZ3JhdGlvbiByZXBvcnQnKTtcblxuICB0cnkge1xuICAgIC8vIEdldCBjb21wcmVoZW5zaXZlIG1pZ3JhdGlvbiByZXBvcnRcbiAgICBjb25zdCByZXBvcnQgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS5nZXRNaWdyYXRpb25SZXBvcnQoKTtcblxuICAgIGxvZ2dlci5pbmZvKCdNaWdyYXRpb24gcmVwb3J0Jywge1xuICAgICAgdGltZXN0YW1wOiByZXBvcnQudGltZXN0YW1wLFxuICAgICAgdG90YWxBcGlzOiByZXBvcnQudG90YWxBcGlzLFxuICAgICAgbWlncmF0ZWRBcGlzOiByZXBvcnQubWlncmF0ZWRBcGlzLFxuICAgICAgaW5Qcm9ncmVzc0FwaXM6IHJlcG9ydC5pblByb2dyZXNzQXBpcyxcbiAgICAgIGZhaWxlZEFwaXM6IHJlcG9ydC5mYWlsZWRBcGlzLFxuICAgIH0pO1xuXG4gICAgLy8gTG9nIHN0YXR1cyBvZiBlYWNoIEFQSVxuICAgIGZvciAoY29uc3Qgc3RhdHVzIG9mIHJlcG9ydC5zdGF0dXNlcykge1xuICAgICAgbG9nZ2VyLmluZm8oJ0FQSSBtaWdyYXRpb24gc3RhdHVzJywge1xuICAgICAgICBhcGk6IHN0YXR1cy5hcGlOYW1lLFxuICAgICAgICBzdGF0dXM6IHN0YXR1cy5zdGF0dXMsXG4gICAgICAgIG1pZ3JhdGVkVG9SZHM6IHN0YXR1cy5taWdyYXRlZFRvUmRzLFxuICAgICAgICB2YWxpZGF0aW9uU3RhdHVzOiBzdGF0dXMuZGF0YVZhbGlkYXRpb25TdGF0dXMsXG4gICAgICB9KTtcbiAgICB9XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gZ2V0IG1pZ3JhdGlvbiByZXBvcnQnLCB7IGVycm9yIH0pO1xuICB9XG59XG5cbi8qKlxuICogRXhhbXBsZSA4OiBDb21wcmVoZW5zaXZlIHZhbGlkYXRpb24gd2l0aCBkZXRhaWxlZCByZXBvcnRcbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGNvbXByZWhlbnNpdmVWYWxpZGF0aW9uRXhhbXBsZShcbiAgdmFsaWRhdGlvblNlcnZpY2U6IE1pZ3JhdGlvblZhbGlkYXRpb25TZXJ2aWNlXG4pOiBQcm9taXNlPHZvaWQ+IHtcbiAgbG9nZ2VyLmluZm8oJ0V4YW1wbGUgODogQ29tcHJlaGVuc2l2ZSB2YWxpZGF0aW9uJyk7XG5cbiAgdHJ5IHtcbiAgICAvLyBWYWxpZGF0ZSBhbGwgcmVjb3JkcyBmb3IgdGhlIHVzZXJzIEFQSVxuICAgIGNvbnN0IHJlcG9ydCA9IGF3YWl0IHZhbGlkYXRpb25TZXJ2aWNlLnZhbGlkYXRlQWxsUmVjb3JkcygndXNlcnMnLCAxMDAwKTtcblxuICAgIGxvZ2dlci5pbmZvKCdWYWxpZGF0aW9uIHJlcG9ydCcsIHtcbiAgICAgIGFwaU5hbWU6IHJlcG9ydC5hcGlOYW1lLFxuICAgICAgdG90YWxSZWNvcmRzOiByZXBvcnQudG90YWxSZWNvcmRzLFxuICAgICAgdmFsaWRSZWNvcmRzOiByZXBvcnQudmFsaWRSZWNvcmRzLFxuICAgICAgaW52YWxpZFJlY29yZHM6IHJlcG9ydC5pbnZhbGlkUmVjb3JkcyxcbiAgICAgIHJlY29yZHNXaXRoV2FybmluZ3M6IHJlcG9ydC5yZWNvcmRzV2l0aFdhcm5pbmdzLFxuICAgICAgb3ZlcmFsbFN0YXR1czogcmVwb3J0LnN1bW1hcnkub3ZlcmFsbFN0YXR1cyxcbiAgICB9KTtcblxuICAgIGxvZ2dlci5pbmZvKCdWYWxpZGF0aW9uIHN1bW1hcnknLCB7XG4gICAgICBkYXRhSW50ZWdyaXR5OiByZXBvcnQuc3VtbWFyeS5kYXRhSW50ZWdyaXR5LFxuICAgICAgc2NoZW1hQ29tcGxpYW5jZTogcmVwb3J0LnN1bW1hcnkuc2NoZW1hQ29tcGxpYW5jZSxcbiAgICAgIHJlZmVyZW50aWFsSW50ZWdyaXR5OiByZXBvcnQuc3VtbWFyeS5yZWZlcmVudGlhbEludGVncml0eSxcbiAgICB9KTtcblxuICAgIC8vIExvZyBkZXRhaWxzIG9mIGludmFsaWQgcmVjb3Jkc1xuICAgIGlmIChyZXBvcnQuaW52YWxpZFJlY29yZHMgPiAwKSB7XG4gICAgICBjb25zdCBpbnZhbGlkRGV0YWlscyA9IHJlcG9ydC52YWxpZGF0aW9uRGV0YWlscy5maWx0ZXIoKGQpID0+ICFkLmlzVmFsaWQpO1xuICAgICAgbG9nZ2VyLndhcm4oJ0ludmFsaWQgcmVjb3JkcyBmb3VuZCcsIHtcbiAgICAgICAgY291bnQ6IGludmFsaWREZXRhaWxzLmxlbmd0aCxcbiAgICAgICAgc2FtcGxlczogaW52YWxpZERldGFpbHMuc2xpY2UoMCwgMykubWFwKChkKSA9PiAoe1xuICAgICAgICAgIHJlY29yZElkOiBkLnJlY29yZElkLFxuICAgICAgICAgIGVycm9yczogZC5lcnJvcnMubWFwKChlKSA9PiBlLm1lc3NhZ2UpLFxuICAgICAgICB9KSksXG4gICAgICB9KTtcbiAgICB9XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gcGVyZm9ybSBjb21wcmVoZW5zaXZlIHZhbGlkYXRpb24nLCB7IGVycm9yIH0pO1xuICB9XG59XG5cbi8qKlxuICogRXhhbXBsZSA5OiBDb21wbGV0ZSBtaWdyYXRpb24gd29ya2Zsb3dcbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGNvbXBsZXRlTWlncmF0aW9uV29ya2Zsb3dFeGFtcGxlKFxuICBtaWdyYXRpb25Db250cm9sU2VydmljZTogTWlncmF0aW9uQ29udHJvbFNlcnZpY2UsXG4gIHZhbGlkYXRpb25TZXJ2aWNlOiBNaWdyYXRpb25WYWxpZGF0aW9uU2VydmljZSxcbiAgYXBpTmFtZTogc3RyaW5nXG4pOiBQcm9taXNlPHZvaWQ+IHtcbiAgbG9nZ2VyLmluZm8oJ0V4YW1wbGUgOTogQ29tcGxldGUgbWlncmF0aW9uIHdvcmtmbG93JywgeyBhcGlOYW1lIH0pO1xuXG4gIHRyeSB7XG4gICAgLy8gU3RlcCAxOiBJbml0aWFsaXplIG1pZ3JhdGlvbiBzdGF0dXNcbiAgICBsb2dnZXIuaW5mbygnU3RlcCAxOiBJbml0aWFsaXppbmcgbWlncmF0aW9uIHN0YXR1cycpO1xuICAgIGF3YWl0IG1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlLmluaXRpYWxpemVNaWdyYXRpb25TdGF0dXMoYXBpTmFtZSk7XG5cbiAgICAvLyBTdGVwIDI6IFN0YXJ0IG1pZ3JhdGlvblxuICAgIGxvZ2dlci5pbmZvKCdTdGVwIDI6IFN0YXJ0aW5nIG1pZ3JhdGlvbicpO1xuICAgIGF3YWl0IG1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlLnN0YXJ0TWlncmF0aW9uKGFwaU5hbWUpO1xuXG4gICAgLy8gU3RlcCAzOiBWYWxpZGF0ZSBkYXRhIGNvbnNpc3RlbmN5XG4gICAgbG9nZ2VyLmluZm8oJ1N0ZXAgMzogVmFsaWRhdGluZyBkYXRhIGNvbnNpc3RlbmN5Jyk7XG4gICAgY29uc3QgY29uc2lzdGVuY3lSZXN1bHQgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS52YWxpZGF0ZURhdGFDb25zaXN0ZW5jeShhcGlOYW1lLCAxMDApO1xuXG4gICAgaWYgKCFjb25zaXN0ZW5jeVJlc3VsdC5pc1ZhbGlkKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0RhdGEgY29uc2lzdGVuY3kgdmFsaWRhdGlvbiBmYWlsZWQnLCB7XG4gICAgICAgIGluY29uc2lzdGVuY2llczogY29uc2lzdGVuY3lSZXN1bHQuaW5jb25zaXN0ZW5jaWVzLmxlbmd0aCxcbiAgICAgIH0pO1xuXG4gICAgICAvLyBJbml0aWF0ZSByb2xsYmFja1xuICAgICAgbG9nZ2VyLmluZm8oJ1N0ZXAgNGE6IEluaXRpYXRpbmcgcm9sbGJhY2sgZHVlIHRvIHZhbGlkYXRpb24gZmFpbHVyZScpO1xuICAgICAgY29uc3Qgcm9sbGJhY2tQcm9jZWR1cmUgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS5pbml0aWF0ZVJvbGxiYWNrKFxuICAgICAgICBhcGlOYW1lLFxuICAgICAgICAnRGF0YSBjb25zaXN0ZW5jeSB2YWxpZGF0aW9uIGZhaWxlZCdcbiAgICAgICk7XG5cbiAgICAgIC8vIEV4ZWN1dGUgcm9sbGJhY2tcbiAgICAgIGF3YWl0IG1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlLmV4ZWN1dGVSb2xsYmFjayhyb2xsYmFja1Byb2NlZHVyZS5yb2xsYmFja0lkKTtcbiAgICAgIGxvZ2dlci5pbmZvKCdSb2xsYmFjayBjb21wbGV0ZWQnKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBTdGVwIDQ6IENvbXByZWhlbnNpdmUgdmFsaWRhdGlvblxuICAgIGxvZ2dlci5pbmZvKCdTdGVwIDQ6IFBlcmZvcm1pbmcgY29tcHJlaGVuc2l2ZSB2YWxpZGF0aW9uJyk7XG4gICAgY29uc3QgdmFsaWRhdGlvblJlcG9ydCA9IGF3YWl0IHZhbGlkYXRpb25TZXJ2aWNlLnZhbGlkYXRlQWxsUmVjb3JkcyhhcGlOYW1lLCAxMDAwKTtcblxuICAgIGlmICh2YWxpZGF0aW9uUmVwb3J0LnN1bW1hcnkub3ZlcmFsbFN0YXR1cyA9PT0gJ2ZhaWxlZCcpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignQ29tcHJlaGVuc2l2ZSB2YWxpZGF0aW9uIGZhaWxlZCcsIHtcbiAgICAgICAgaW52YWxpZFJlY29yZHM6IHZhbGlkYXRpb25SZXBvcnQuaW52YWxpZFJlY29yZHMsXG4gICAgICB9KTtcblxuICAgICAgLy8gSW5pdGlhdGUgcm9sbGJhY2tcbiAgICAgIGxvZ2dlci5pbmZvKCdTdGVwIDVhOiBJbml0aWF0aW5nIHJvbGxiYWNrIGR1ZSB0byB2YWxpZGF0aW9uIGZhaWx1cmUnKTtcbiAgICAgIGNvbnN0IHJvbGxiYWNrUHJvY2VkdXJlID0gYXdhaXQgbWlncmF0aW9uQ29udHJvbFNlcnZpY2UuaW5pdGlhdGVSb2xsYmFjayhcbiAgICAgICAgYXBpTmFtZSxcbiAgICAgICAgJ0NvbXByZWhlbnNpdmUgdmFsaWRhdGlvbiBmYWlsZWQnXG4gICAgICApO1xuXG4gICAgICAvLyBFeGVjdXRlIHJvbGxiYWNrXG4gICAgICBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS5leGVjdXRlUm9sbGJhY2socm9sbGJhY2tQcm9jZWR1cmUucm9sbGJhY2tJZCk7XG4gICAgICBsb2dnZXIuaW5mbygnUm9sbGJhY2sgY29tcGxldGVkJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgLy8gU3RlcCA1OiBDb21wbGV0ZSBtaWdyYXRpb25cbiAgICBsb2dnZXIuaW5mbygnU3RlcCA1OiBDb21wbGV0aW5nIG1pZ3JhdGlvbicpO1xuICAgIGNvbnN0IGZpbmFsU3RhdHVzID0gYXdhaXQgbWlncmF0aW9uQ29udHJvbFNlcnZpY2UuY29tcGxldGVNaWdyYXRpb24oYXBpTmFtZSk7XG5cbiAgICBsb2dnZXIuaW5mbygnTWlncmF0aW9uIHdvcmtmbG93IGNvbXBsZXRlZCBzdWNjZXNzZnVsbHknLCB7XG4gICAgICBhcGlOYW1lOiBmaW5hbFN0YXR1cy5hcGlOYW1lLFxuICAgICAgc3RhdHVzOiBmaW5hbFN0YXR1cy5zdGF0dXMsXG4gICAgICBtaWdyYXRlZFRvUmRzOiBmaW5hbFN0YXR1cy5taWdyYXRlZFRvUmRzLFxuICAgIH0pO1xuICB9IGNhdGNoIChlcnJvcikge1xuICAgIGxvZ2dlci5lcnJvcignTWlncmF0aW9uIHdvcmtmbG93IGZhaWxlZCcsIHsgYXBpTmFtZSwgZXJyb3IgfSk7XG4gIH1cbn1cblxuLyoqXG4gKiBFeGFtcGxlIDEwOiBNb25pdG9yIG1pZ3JhdGlvbiBwcm9ncmVzcyBhY3Jvc3MgYWxsIEFQSXNcbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIG1vbml0b3JNaWdyYXRpb25Qcm9ncmVzc0V4YW1wbGUoXG4gIG1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlOiBNaWdyYXRpb25Db250cm9sU2VydmljZVxuKTogUHJvbWlzZTx2b2lkPiB7XG4gIGxvZ2dlci5pbmZvKCdFeGFtcGxlIDEwOiBNb25pdG9yIG1pZ3JhdGlvbiBwcm9ncmVzcycpO1xuXG4gIHRyeSB7XG4gICAgLy8gR2V0IG1pZ3JhdGlvbiByZXBvcnRcbiAgICBjb25zdCByZXBvcnQgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS5nZXRNaWdyYXRpb25SZXBvcnQoKTtcblxuICAgIC8vIENhbGN1bGF0ZSBwcm9ncmVzcyBwZXJjZW50YWdlXG4gICAgY29uc3QgcHJvZ3Jlc3NQZXJjZW50YWdlID0gKHJlcG9ydC5taWdyYXRlZEFwaXMgLyByZXBvcnQudG90YWxBcGlzKSAqIDEwMDtcblxuICAgIGxvZ2dlci5pbmZvKCdNaWdyYXRpb24gcHJvZ3Jlc3MnLCB7XG4gICAgICB0aW1lc3RhbXA6IHJlcG9ydC50aW1lc3RhbXAsXG4gICAgICBwcm9ncmVzc1BlcmNlbnRhZ2U6IHByb2dyZXNzUGVyY2VudGFnZS50b0ZpeGVkKDIpLFxuICAgICAgbWlncmF0ZWRBcGlzOiByZXBvcnQubWlncmF0ZWRBcGlzLFxuICAgICAgaW5Qcm9ncmVzc0FwaXM6IHJlcG9ydC5pblByb2dyZXNzQXBpcyxcbiAgICAgIGZhaWxlZEFwaXM6IHJlcG9ydC5mYWlsZWRBcGlzLFxuICAgICAgdG90YWxBcGlzOiByZXBvcnQudG90YWxBcGlzLFxuICAgIH0pO1xuXG4gICAgLy8gTG9nIHN0YXR1cyBvZiBlYWNoIEFQSVxuICAgIGxvZ2dlci5pbmZvKCdBUEktd2lzZSBtaWdyYXRpb24gc3RhdHVzOicpO1xuICAgIGZvciAoY29uc3Qgc3RhdHVzIG9mIHJlcG9ydC5zdGF0dXNlcykge1xuICAgICAgY29uc3Qgc3RhdHVzRW1vamkgPSBzdGF0dXMuc3RhdHVzID09PSAnY29tcGxldGVkJyA/ICfinJMnIDogc3RhdHVzLnN0YXR1cyA9PT0gJ2ZhaWxlZCcgPyAn4pyXJyA6ICfihpInO1xuICAgICAgbG9nZ2VyLmluZm8oYCR7c3RhdHVzRW1vaml9ICR7c3RhdHVzLmFwaU5hbWV9OiAke3N0YXR1cy5zdGF0dXN9YCwge1xuICAgICAgICBtaWdyYXRlZFRvUmRzOiBzdGF0dXMubWlncmF0ZWRUb1JkcyxcbiAgICAgICAgdmFsaWRhdGlvblN0YXR1czogc3RhdHVzLmRhdGFWYWxpZGF0aW9uU3RhdHVzLFxuICAgICAgfSk7XG4gICAgfVxuICB9IGNhdGNoIChlcnJvcikge1xuICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIG1vbml0b3IgbWlncmF0aW9uIHByb2dyZXNzJywgeyBlcnJvciB9KTtcbiAgfVxufVxuXG4vKipcbiAqIEV4YW1wbGUgMTE6IEhhbmRsZSBtaWdyYXRpb24gZmFpbHVyZSBhbmQgcmVjb3ZlcnlcbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGhhbmRsZU1pZ3JhdGlvbkZhaWx1cmVFeGFtcGxlKFxuICBtaWdyYXRpb25Db250cm9sU2VydmljZTogTWlncmF0aW9uQ29udHJvbFNlcnZpY2UsXG4gIGFwaU5hbWU6IHN0cmluZyxcbiAgZXJyb3JNZXNzYWdlOiBzdHJpbmdcbik6IFByb21pc2U8dm9pZD4ge1xuICBsb2dnZXIuaW5mbygnRXhhbXBsZSAxMTogSGFuZGxlIG1pZ3JhdGlvbiBmYWlsdXJlIGFuZCByZWNvdmVyeScsIHsgYXBpTmFtZSB9KTtcblxuICB0cnkge1xuICAgIC8vIE1hcmsgbWlncmF0aW9uIGFzIGZhaWxlZFxuICAgIGxvZ2dlci5pbmZvKCdNYXJraW5nIG1pZ3JhdGlvbiBhcyBmYWlsZWQnKTtcbiAgICBjb25zdCBmYWlsZWRTdGF0dXMgPSBhd2FpdCBtaWdyYXRpb25Db250cm9sU2VydmljZS5mYWlsTWlncmF0aW9uKGFwaU5hbWUsIGVycm9yTWVzc2FnZSk7XG5cbiAgICBsb2dnZXIuaW5mbygnTWlncmF0aW9uIG1hcmtlZCBhcyBmYWlsZWQnLCB7XG4gICAgICBhcGlOYW1lOiBmYWlsZWRTdGF0dXMuYXBpTmFtZSxcbiAgICAgIHN0YXR1czogZmFpbGVkU3RhdHVzLnN0YXR1cyxcbiAgICAgIGVycm9yTWVzc2FnZTogZmFpbGVkU3RhdHVzLmVycm9yTWVzc2FnZSxcbiAgICB9KTtcblxuICAgIC8vIEluaXRpYXRlIHJvbGxiYWNrXG4gICAgbG9nZ2VyLmluZm8oJ0luaXRpYXRpbmcgcm9sbGJhY2snKTtcbiAgICBjb25zdCByb2xsYmFja1Byb2NlZHVyZSA9IGF3YWl0IG1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlLmluaXRpYXRlUm9sbGJhY2soXG4gICAgICBhcGlOYW1lLFxuICAgICAgYE1pZ3JhdGlvbiBmYWlsZWQ6ICR7ZXJyb3JNZXNzYWdlfWBcbiAgICApO1xuXG4gICAgLy8gRXhlY3V0ZSByb2xsYmFja1xuICAgIGxvZ2dlci5pbmZvKCdFeGVjdXRpbmcgcm9sbGJhY2snKTtcbiAgICBjb25zdCBjb21wbGV0ZWRSb2xsYmFjayA9IGF3YWl0IG1pZ3JhdGlvbkNvbnRyb2xTZXJ2aWNlLmV4ZWN1dGVSb2xsYmFjayhcbiAgICAgIHJvbGxiYWNrUHJvY2VkdXJlLnJvbGxiYWNrSWRcbiAgICApO1xuXG4gICAgbG9nZ2VyLmluZm8oJ1JlY292ZXJ5IGNvbXBsZXRlZCcsIHtcbiAgICAgIGFwaU5hbWU6IGNvbXBsZXRlZFJvbGxiYWNrLmFwaU5hbWUsXG4gICAgICByb2xsYmFja1N0YXR1czogY29tcGxldGVkUm9sbGJhY2suc3RhdHVzLFxuICAgIH0pO1xuICB9IGNhdGNoIChlcnJvcikge1xuICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGhhbmRsZSBtaWdyYXRpb24gZmFpbHVyZScsIHsgYXBpTmFtZSwgZXJyb3IgfSk7XG4gIH1cbn1cbiJdfQ==