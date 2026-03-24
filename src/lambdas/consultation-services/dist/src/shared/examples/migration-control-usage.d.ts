/**
 * Migration Control and Validation Usage Examples
 *
 * This file demonstrates how to use the MigrationControlService and
 * MigrationValidationService for managing API-wise migration from DynamoDB to RDS.
 */
import { MigrationControlService } from '../../lib/migration-control-service';
import { MigrationValidationService } from '../../lib/migration-validation-service';
/**
 * Example 1: Initialize migration status for an API
 */
export declare function initializeMigrationExample(migrationControlService: MigrationControlService): Promise<void>;
/**
 * Example 2: Start migration for an API
 */
export declare function startMigrationExample(migrationControlService: MigrationControlService): Promise<void>;
/**
 * Example 3: Validate data consistency before completing migration
 */
export declare function validateDataConsistencyExample(migrationControlService: MigrationControlService): Promise<void>;
/**
 * Example 4: Complete migration for an API
 */
export declare function completeMigrationExample(migrationControlService: MigrationControlService): Promise<void>;
/**
 * Example 5: Initiate rollback if issues are detected
 */
export declare function initiateRollbackExample(migrationControlService: MigrationControlService): Promise<void>;
/**
 * Example 6: Execute rollback
 */
export declare function executeRollbackExample(migrationControlService: MigrationControlService, rollbackId: string): Promise<void>;
/**
 * Example 7: Get migration status for all APIs
 */
export declare function getMigrationReportExample(migrationControlService: MigrationControlService): Promise<void>;
/**
 * Example 8: Comprehensive validation with detailed report
 */
export declare function comprehensiveValidationExample(validationService: MigrationValidationService): Promise<void>;
/**
 * Example 9: Complete migration workflow
 */
export declare function completeMigrationWorkflowExample(migrationControlService: MigrationControlService, validationService: MigrationValidationService, apiName: string): Promise<void>;
/**
 * Example 10: Monitor migration progress across all APIs
 */
export declare function monitorMigrationProgressExample(migrationControlService: MigrationControlService): Promise<void>;
/**
 * Example 11: Handle migration failure and recovery
 */
export declare function handleMigrationFailureExample(migrationControlService: MigrationControlService, apiName: string, errorMessage: string): Promise<void>;
//# sourceMappingURL=migration-control-usage.d.ts.map