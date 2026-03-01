#!/usr/bin/env ts-node
/**
 * Data Management Utilities
 * Provides scripts for managing test data, database operations, and data validation
 */
interface DataManagementOptions {
    verbose: boolean;
    dryRun: boolean;
    backup: boolean;
    force: boolean;
}
interface DataStats {
    tableName: string;
    recordCount: number;
    sizeBytes: number;
    lastModified?: Date;
}
interface BackupInfo {
    timestamp: Date;
    tables: string[];
    location: string;
    size: number;
}
export declare class DataManagement {
    private config;
    private dynamoClient;
    private docClient;
    private testDataSeeder;
    private backupDir;
    constructor();
    /**
     * Get statistics for all tables
     */
    getDataStats(options?: Partial<DataManagementOptions>): Promise<DataStats[]>;
    /**
     * Backup all table data
     */
    backupData(options?: Partial<DataManagementOptions>): Promise<BackupInfo>;
    /**
     * Restore data from backup
     */
    restoreData(backupName: string, options?: Partial<DataManagementOptions>): Promise<void>;
    /**
     * List available backups
     */
    listBackups(options?: Partial<DataManagementOptions>): Promise<BackupInfo[]>;
    /**
     * Validate data integrity
     */
    validateData(options?: Partial<DataManagementOptions>): Promise<void>;
    /**
     * Clean old backups
     */
    cleanBackups(daysToKeep?: number, options?: Partial<DataManagementOptions>): Promise<void>;
    private formatBytes;
    private removeDirectory;
}
export { DataManagement, DataManagementOptions, DataStats, BackupInfo };
