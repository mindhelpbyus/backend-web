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
//# sourceMappingURL=migration-control-usage.js.map