#!/usr/bin/env ts-node
"use strict";
/**
 * Data Management Utilities
 * Provides scripts for managing test data, database operations, and data validation
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataManagement = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const config_manager_1 = require("./config-manager");
const logger_1 = require("../../shared/logger");
const test_data_seeder_1 = require("./test-data-seeder");
const logger = (0, logger_1.createLogger)('data-management');
class DataManagement {
    constructor() {
        this.config = config_manager_1.configManager.loadConfig();
        this.dynamoClient = new client_dynamodb_1.DynamoDBClient({
            endpoint: this.config.database.endpoint,
            region: this.config.database.region || 'us-east-1',
            credentials: {
                accessKeyId: this.config.database.accessKeyId || 'local',
                secretAccessKey: this.config.database.secretAccessKey || 'local'
            }
        });
        this.docClient = lib_dynamodb_1.DynamoDBDocumentClient.from(this.dynamoClient);
        this.testDataSeeder = new test_data_seeder_1.TestDataSeeder();
        this.backupDir = path.join(__dirname, '../../data-backups');
        // Ensure backup directory exists
        if (!fs.existsSync(this.backupDir)) {
            fs.mkdirSync(this.backupDir, { recursive: true });
        }
    }
    /**
     * Get statistics for all tables
     */
    async getDataStats(options = {}) {
        var _a, _b, _c, _d;
        logger.info('Getting data statistics');
        try {
            const tableNames = Object.values(this.config.database.tables);
            const stats = [];
            for (const tableName of tableNames) {
                try {
                    const { ListTablesCommand, DescribeTableCommand } = await Promise.resolve().then(() => __importStar(require('@aws-sdk/client-dynamodb')));
                    // Check if table exists
                    const listResult = await this.dynamoClient.send(new ListTablesCommand({}));
                    if (!((_a = listResult.TableNames) === null || _a === void 0 ? void 0 : _a.includes(tableName))) {
                        if (options.verbose) {
                            console.log(`⚠️  Table ${tableName} does not exist`);
                        }
                        continue;
                    }
                    // Get table description
                    const describeResult = await this.dynamoClient.send(new DescribeTableCommand({
                        TableName: tableName
                    }));
                    const itemCount = ((_b = describeResult.Table) === null || _b === void 0 ? void 0 : _b.ItemCount) || 0;
                    const tableSize = ((_c = describeResult.Table) === null || _c === void 0 ? void 0 : _c.TableSizeBytes) || 0;
                    stats.push({
                        tableName,
                        recordCount: itemCount,
                        sizeBytes: tableSize,
                        lastModified: (_d = describeResult.Table) === null || _d === void 0 ? void 0 : _d.CreationDateTime
                    });
                    if (options.verbose) {
                        console.log(`📊 ${tableName}: ${itemCount} records, ${this.formatBytes(tableSize)}`);
                    }
                }
                catch (error) {
                    logger.warn(`Failed to get stats for table ${tableName}`, {}, error);
                    if (options.verbose) {
                        console.log(`❌ Failed to get stats for ${tableName}: ${error.message}`);
                    }
                }
            }
            return stats;
        }
        catch (error) {
            logger.error('Failed to get data statistics', {}, error);
            throw error;
        }
    }
    /**
     * Backup all table data
     */
    async backupData(options = {}) {
        logger.info('Starting data backup');
        try {
            const timestamp = new Date();
            const backupName = `backup-${timestamp.toISOString().replace(/[:.]/g, '-')}`;
            const backupPath = path.join(this.backupDir, backupName);
            if (!fs.existsSync(backupPath)) {
                fs.mkdirSync(backupPath, { recursive: true });
            }
            console.log(`💾 Creating backup: ${backupName}`);
            const tableNames = Object.values(this.config.database.tables);
            const backedUpTables = [];
            let totalSize = 0;
            for (const tableName of tableNames) {
                try {
                    console.log(`   📋 Backing up table: ${tableName}`);
                    const { ScanCommand } = await Promise.resolve().then(() => __importStar(require('@aws-sdk/lib-dynamodb')));
                    const scanResult = await this.docClient.send(new ScanCommand({
                        TableName: tableName
                    }));
                    const items = scanResult.Items || [];
                    const tableBackupPath = path.join(backupPath, `${tableName}.json`);
                    const backupData = {
                        tableName,
                        timestamp: timestamp.toISOString(),
                        itemCount: items.length,
                        items
                    };
                    fs.writeFileSync(tableBackupPath, JSON.stringify(backupData, null, 2));
                    const fileSize = fs.statSync(tableBackupPath).size;
                    totalSize += fileSize;
                    backedUpTables.push(tableName);
                    console.log(`   ✅ ${tableName}: ${items.length} records, ${this.formatBytes(fileSize)}`);
                }
                catch (error) {
                    logger.warn(`Failed to backup table ${tableName}`, {}, error);
                    console.log(`   ❌ Failed to backup ${tableName}: ${error.message}`);
                }
            }
            // Create backup metadata
            const backupInfo = {
                timestamp,
                tables: backedUpTables,
                location: backupPath,
                size: totalSize
            };
            fs.writeFileSync(path.join(backupPath, 'backup-info.json'), JSON.stringify(backupInfo, null, 2));
            console.log(`✅ Backup completed: ${backedUpTables.length} tables, ${this.formatBytes(totalSize)}`);
            console.log(`📁 Location: ${backupPath}`);
            return backupInfo;
        }
        catch (error) {
            logger.error('Data backup failed', {}, error);
            throw error;
        }
    }
    /**
     * Restore data from backup
     */
    async restoreData(backupName, options = {}) {
        logger.info('Starting data restore', { backupName });
        try {
            const backupPath = path.join(this.backupDir, backupName);
            if (!fs.existsSync(backupPath)) {
                throw new Error(`Backup not found: ${backupName}`);
            }
            const backupInfoPath = path.join(backupPath, 'backup-info.json');
            if (!fs.existsSync(backupInfoPath)) {
                throw new Error(`Backup info not found: ${backupName}`);
            }
            const backupInfo = JSON.parse(fs.readFileSync(backupInfoPath, 'utf8'));
            console.log(`📥 Restoring backup: ${backupName}`);
            console.log(`   📅 Created: ${backupInfo.timestamp}`);
            console.log(`   📋 Tables: ${backupInfo.tables.length}`);
            if (!options.force) {
                console.log('⚠️  This will overwrite existing data. Use --force to confirm.');
                return;
            }
            // Clear existing data first
            if (!options.dryRun) {
                console.log('🗑️  Clearing existing data...');
                await this.testDataSeeder.clearAllData();
            }
            let restoredTables = 0;
            let totalRecords = 0;
            for (const tableName of backupInfo.tables) {
                try {
                    const tableBackupPath = path.join(backupPath, `${tableName}.json`);
                    if (!fs.existsSync(tableBackupPath)) {
                        console.log(`   ⚠️  Backup file not found for table: ${tableName}`);
                        continue;
                    }
                    const backupData = JSON.parse(fs.readFileSync(tableBackupPath, 'utf8'));
                    const items = backupData.items || [];
                    console.log(`   📋 Restoring table: ${tableName} (${items.length} records)`);
                    if (!options.dryRun) {
                        // Restore items in batches
                        const batchSize = 25; // DynamoDB batch write limit
                        for (let i = 0; i < items.length; i += batchSize) {
                            const batch = items.slice(i, i + batchSize);
                            const { BatchWriteCommand } = await Promise.resolve().then(() => __importStar(require('@aws-sdk/lib-dynamodb')));
                            await this.docClient.send(new BatchWriteCommand({
                                RequestItems: {
                                    [tableName]: batch.map((item) => ({
                                        PutRequest: { Item: item }
                                    }))
                                }
                            }));
                        }
                    }
                    restoredTables++;
                    totalRecords += items.length;
                    console.log(`   ✅ ${tableName}: ${items.length} records restored`);
                }
                catch (error) {
                    logger.warn(`Failed to restore table ${tableName}`, {}, error);
                    console.log(`   ❌ Failed to restore ${tableName}: ${error.message}`);
                }
            }
            if (options.dryRun) {
                console.log(`🔍 Dry run completed: Would restore ${restoredTables} tables, ${totalRecords} records`);
            }
            else {
                console.log(`✅ Restore completed: ${restoredTables} tables, ${totalRecords} records`);
            }
        }
        catch (error) {
            logger.error('Data restore failed', {}, error);
            throw error;
        }
    }
    /**
     * List available backups
     */
    async listBackups(options = {}) {
        logger.info('Listing available backups');
        try {
            if (!fs.existsSync(this.backupDir)) {
                console.log('📁 No backups directory found');
                return [];
            }
            const backupDirs = fs.readdirSync(this.backupDir)
                .filter(dir => {
                const fullPath = path.join(this.backupDir, dir);
                return fs.statSync(fullPath).isDirectory();
            });
            const backups = [];
            console.log('📋 Available backups:');
            for (const backupDir of backupDirs) {
                try {
                    const backupInfoPath = path.join(this.backupDir, backupDir, 'backup-info.json');
                    if (fs.existsSync(backupInfoPath)) {
                        const backupInfo = JSON.parse(fs.readFileSync(backupInfoPath, 'utf8'));
                        backups.push(backupInfo);
                        console.log(`   📦 ${backupDir}`);
                        console.log(`      📅 Created: ${backupInfo.timestamp}`);
                        console.log(`      📋 Tables: ${backupInfo.tables.length}`);
                        console.log(`      💾 Size: ${this.formatBytes(backupInfo.size)}`);
                        if (options.verbose) {
                            console.log(`      📁 Location: ${backupInfo.location}`);
                            console.log(`      📋 Tables: ${backupInfo.tables.join(', ')}`);
                        }
                    }
                    else {
                        console.log(`   ❓ ${backupDir} (no backup info)`);
                    }
                }
                catch (error) {
                    console.log(`   ❌ ${backupDir} (invalid backup)`);
                }
            }
            if (backups.length === 0) {
                console.log('   (No valid backups found)');
            }
            return backups;
        }
        catch (error) {
            logger.error('Failed to list backups', {}, error);
            throw error;
        }
    }
    /**
     * Validate data integrity
     */
    async validateData(options = {}) {
        logger.info('Starting data validation');
        try {
            console.log('🔍 Validating data integrity...');
            const result = await this.testDataSeeder.validateData();
            if (result.valid) {
                console.log('✅ Data validation passed');
                if (result.summary) {
                    console.log('📊 Summary:');
                    Object.entries(result.summary).forEach(([key, value]) => {
                        console.log(`   ${key}: ${value}`);
                    });
                }
            }
            else {
                console.log('❌ Data validation failed');
                if (result.errors && result.errors.length > 0) {
                    console.log('🚨 Errors:');
                    result.errors.forEach(error => {
                        console.log(`   • ${error}`);
                    });
                }
                if (result.warnings && result.warnings.length > 0) {
                    console.log('⚠️  Warnings:');
                    result.warnings.forEach(warning => {
                        console.log(`   • ${warning}`);
                    });
                }
            }
        }
        catch (error) {
            logger.error('Data validation failed', {}, error);
            throw error;
        }
    }
    /**
     * Clean old backups
     */
    async cleanBackups(daysToKeep = 7, options = {}) {
        logger.info('Cleaning old backups', { daysToKeep });
        try {
            const cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
            console.log(`🧹 Cleaning backups older than ${daysToKeep} days (before ${cutoffDate.toISOString()})`);
            const backups = await this.listBackups({ verbose: false });
            let deletedCount = 0;
            let deletedSize = 0;
            for (const backup of backups) {
                if (new Date(backup.timestamp) < cutoffDate) {
                    console.log(`   🗑️  Deleting: ${path.basename(backup.location)}`);
                    if (!options.dryRun) {
                        await this.removeDirectory(backup.location);
                        deletedSize += backup.size;
                    }
                    deletedCount++;
                }
            }
            if (options.dryRun) {
                console.log(`🔍 Dry run: Would delete ${deletedCount} backups (${this.formatBytes(deletedSize)})`);
            }
            else {
                console.log(`✅ Cleaned ${deletedCount} old backups (${this.formatBytes(deletedSize)} freed)`);
            }
        }
        catch (error) {
            logger.error('Backup cleanup failed', {}, error);
            throw error;
        }
    }
    formatBytes(bytes) {
        if (bytes === 0)
            return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }
    async removeDirectory(dirPath) {
        if (fs.existsSync(dirPath)) {
            const files = fs.readdirSync(dirPath);
            for (const file of files) {
                const filePath = path.join(dirPath, file);
                const stats = fs.statSync(filePath);
                if (stats.isDirectory()) {
                    await this.removeDirectory(filePath);
                }
                else {
                    fs.unlinkSync(filePath);
                }
            }
            fs.rmdirSync(dirPath);
        }
    }
}
exports.DataManagement = DataManagement;
// CLI interface
async function main() {
    const args = process.argv.slice(2);
    if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
        displayHelp();
        return;
    }
    const dataManager = new DataManagement();
    const action = args[0];
    const options = {
        verbose: args.includes('--verbose') || args.includes('-v'),
        dryRun: args.includes('--dry-run'),
        backup: args.includes('--backup'),
        force: args.includes('--force')
    };
    try {
        switch (action) {
            case 'stats':
                await dataManager.getDataStats(options);
                break;
            case 'backup':
                await dataManager.backupData(options);
                break;
            case 'restore':
                const backupName = args[1];
                if (!backupName) {
                    console.error('❌ Backup name is required for restore');
                    process.exit(1);
                }
                await dataManager.restoreData(backupName, options);
                break;
            case 'list-backups':
                await dataManager.listBackups(options);
                break;
            case 'validate':
                await dataManager.validateData(options);
                break;
            case 'clean-backups':
                const days = args[1] ? parseInt(args[1]) : 7;
                await dataManager.cleanBackups(days, options);
                break;
            default:
                console.error(`Unknown action: ${action}`);
                displayHelp();
                process.exit(1);
        }
    }
    catch (error) {
        console.error(`❌ Error: ${error.message}`);
        if (options.verbose) {
            console.error(error.stack);
        }
        process.exit(1);
    }
}
function displayHelp() {
    console.log(`
💾 Data Management Utilities

Usage: npm run dev:data <action> [arguments] [options]

Actions:
  stats                       Show statistics for all tables
  backup                      Create backup of all table data
  restore <backup-name>       Restore data from backup
  list-backups               List available backups
  validate                   Validate data integrity
  clean-backups [days]       Clean backups older than specified days (default: 7)

Options:
  --verbose, -v              Enable verbose output
  --dry-run                  Show what would be done without making changes
  --backup                   Create backup before destructive operations
  --force                    Force operation without confirmation
  --help, -h                 Show this help message

Examples:
  npm run dev:data stats                    # Show table statistics
  npm run dev:data backup                   # Create backup
  npm run dev:data restore backup-2023-...  # Restore from specific backup
  npm run dev:data list-backups --verbose   # List backups with details
  npm run dev:data validate                 # Validate data integrity
  npm run dev:data clean-backups 14         # Clean backups older than 14 days

Environment Variables:
  DYNAMODB_ENDPOINT          DynamoDB endpoint URL
  AWS_REGION                 AWS region
  BACKUP_DIR                 Custom backup directory
`);
}
if (require.main === module) {
    main().catch((error) => {
        console.error('❌ Fatal error:', error.message);
        process.exit(1);
    });
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGF0YS1tYW5hZ2VtZW50LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiZGF0YS1tYW5hZ2VtZW50LnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7O0FBRUE7OztHQUdHOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFFSCx1Q0FBeUI7QUFDekIsMkNBQTZCO0FBQzdCLDhEQUEwRDtBQUMxRCx3REFBK0Q7QUFDL0QscURBQWlEO0FBQ2pELGdEQUFtRDtBQUNuRCx5REFBb0Q7QUFFcEQsTUFBTSxNQUFNLEdBQUcsSUFBQSxxQkFBWSxFQUFDLGlCQUFpQixDQUFDLENBQUM7QUF1Qi9DLE1BQWEsY0FBYztJQU96QjtRQU5RLFdBQU0sR0FBRyw4QkFBYSxDQUFDLFVBQVUsRUFBRSxDQUFDO1FBTzFDLElBQUksQ0FBQyxZQUFZLEdBQUcsSUFBSSxnQ0FBYyxDQUFDO1lBQ3JDLFFBQVEsRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLFFBQVEsQ0FBQyxRQUFRO1lBQ3ZDLE1BQU0sRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLFFBQVEsQ0FBQyxNQUFNLElBQUksV0FBVztZQUNsRCxXQUFXLEVBQUU7Z0JBQ1gsV0FBVyxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsUUFBUSxDQUFDLFdBQVcsSUFBSSxPQUFPO2dCQUN4RCxlQUFlLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxRQUFRLENBQUMsZUFBZSxJQUFJLE9BQU87YUFDakU7U0FDRixDQUFDLENBQUM7UUFFSCxJQUFJLENBQUMsU0FBUyxHQUFHLHFDQUFzQixDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsWUFBWSxDQUFDLENBQUM7UUFDaEUsSUFBSSxDQUFDLGNBQWMsR0FBRyxJQUFJLGlDQUFjLEVBQUUsQ0FBQztRQUMzQyxJQUFJLENBQUMsU0FBUyxHQUFHLElBQUksQ0FBQyxJQUFJLENBQUMsU0FBUyxFQUFFLG9CQUFvQixDQUFDLENBQUM7UUFFNUQsaUNBQWlDO1FBQ2pDLElBQUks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QUFPLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQyxDQUFDO0lBQ2xCLENBQUMsQ0FBQyxDQUFDO0FBQ0wsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbIiMhL3Vzci9iaW4vZW52IHRzLW5vZGVcblxuLyoqXG4gKiBEYXRhIE1hbmFnZW1lbnQgVXRpbGl0aWVzXG4gKiBQcm92aWRlcyBzY3JpcHRzIGZvciBtYW5hZ2luZyB0ZXN0IGRhdGEsIGRhdGFiYXNlIG9wZXJhdGlvbnMsIGFuZCBkYXRhIHZhbGlkYXRpb25cbiAqL1xuXG5pbXBvcnQgKiBhcyBmcyBmcm9tICdmcyc7XG5pbXBvcnQgKiBhcyBwYXRoIGZyb20gJ3BhdGgnO1xuaW1wb3J0IHsgRHluYW1vREJDbGllbnQgfSBmcm9tICdAYXdzLXNkay9jbGllbnQtZHluYW1vZGInO1xuaW1wb3J0IHsgRHluYW1vREJEb2N1bWVudENsaWVudCB9IGZyb20gJ0Bhd3Mtc2RrL2xpYi1keW5hbW9kYic7XG5pbXBvcnQgeyBjb25maWdNYW5hZ2VyIH0gZnJvbSAnLi9jb25maWctbWFuYWdlcic7XG5pbXBvcnQgeyBjcmVhdGVMb2dnZXIgfSBmcm9tICcuLi8uLi9zaGFyZWQvbG9nZ2VyJztcbmltcG9ydCB7IFRlc3REYXRhU2VlZGVyIH0gZnJvbSAnLi90ZXN0LWRhdGEtc2VlZGVyJztcblxuY29uc3QgbG9nZ2VyID0gY3JlYXRlTG9nZ2VyKCdkYXRhLW1hbmFnZW1lbnQnKTtcblxuaW50ZXJmYWNlIERhdGFNYW5hZ2VtZW50T3B0aW9ucyB7XG4gIHZlcmJvc2U6IGJvb2xlYW47XG4gIGRyeVJ1bjogYm9vbGVhbjtcbiAgYmFja3VwOiBib29sZWFuO1xuICBmb3JjZTogYm9vbGVhbjtcbn1cblxuaW50ZXJmYWNlIERhdGFTdGF0cyB7XG4gIHRhYmxlTmFtZTogc3RyaW5nO1xuICByZWNvcmRDb3VudDogbnVtYmVyO1xuICBzaXplQnl0ZXM6IG51bWJlcjtcbiAgbGFzdE1vZGlmaWVkPzogRGF0ZTtcbn1cblxuaW50ZXJmYWNlIEJhY2t1cEluZm8ge1xuICB0aW1lc3RhbXA6IERhdGU7XG4gIHRhYmxlczogc3RyaW5nW107XG4gIGxvY2F0aW9uOiBzdHJpbmc7XG4gIHNpemU6IG51bWJlcjtcbn1cblxuZXhwb3J0IGNsYXNzIERhdGFNYW5hZ2VtZW50IHtcbiAgcHJpdmF0ZSBjb25maWcgPSBjb25maWdNYW5hZ2VyLmxvYWRDb25maWcoKTtcbiAgcHJpdmF0ZSBkeW5hbW9DbGllbnQ6IER5bmFtb0RCQ2xpZW50O1xuICBwcml2YXRlIGRvY0NsaWVudDogRHluYW1vREJEb2N1bWVudENsaWVudDtcbiAgcHJpdmF0ZSB0ZXN0RGF0YVNlZWRlcjogVGVzdERhdGFTZWVkZXI7XG4gIHByaXZhdGUgYmFja3VwRGlyOiBzdHJpbmc7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5keW5hbW9DbGllbnQgPSBuZXcgRHluYW1vREJDbGllbnQoe1xuICAgICAgZW5kcG9pbnQ6IHRoaXMuY29uZmlnLmRhdGFiYXNlLmVuZHBvaW50LFxuICAgICAgcmVnaW9uOiB0aGlzLmNvbmZpZy5kYXRhYmFzZS5yZWdpb24gfHwgJ3VzLWVhc3QtMScsXG4gICAgICBjcmVkZW50aWFsczoge1xuICAgICAgICBhY2Nlc3NLZXlJZDogdGhpcy5jb25maWcuZGF0YWJhc2UuYWNjZXNzS2V5SWQgfHwgJ2xvY2FsJyxcbiAgICAgICAgc2VjcmV0QWNjZXNzS2V5OiB0aGlzLmNvbmZpZy5kYXRhYmFzZS5zZWNyZXRBY2Nlc3NLZXkgfHwgJ2xvY2FsJ1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy5kb2NDbGllbnQgPSBEeW5hbW9EQkRvY3VtZW50Q2xpZW50LmZyb20odGhpcy5keW5hbW9DbGllbnQpO1xuICAgIHRoaXMudGVzdERhdGFTZWVkZXIgPSBuZXcgVGVzdERhdGFTZWVkZXIoKTtcbiAgICB0aGlzLmJhY2t1cERpciA9IHBhdGguam9pbihfX2Rpcm5hbWUsICcuLi8uLi9kYXRhLWJhY2t1cHMnKTtcblxuICAgIC8vIEVuc3VyZSBiYWNrdXAgZGlyZWN0b3J5IGV4aXN0c1xuICAgIGlmICghZnMuZXhpc3RzU3luYyh0aGlzLmJhY2t1cERpcikpIHtcbiAgICAgIGZzLm1rZGlyU3luYyh0aGlzLmJhY2t1cERpciwgeyByZWN1cnNpdmU6IHRydWUgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCBzdGF0aXN0aWNzIGZvciBhbGwgdGFibGVzXG4gICAqL1xuICBhc3luYyBnZXREYXRhU3RhdHMob3B0aW9uczogUGFydGlhbDxEYXRhTWFuYWdlbWVudE9wdGlvbnM+ID0ge30pOiBQcm9taXNlPERhdGFTdGF0c1tdPiB7XG4gICAgbG9nZ2VyLmluZm8oJ0dldHRpbmcgZGF0YSBzdGF0aXN0aWNzJyk7XG5cbiAgICB0cnkge1xuICAgICAgY29uc3QgdGFibGVOYW1lcyA9IE9iamVjdC52YWx1ZXModGhpcy5jb25maWcuZGF0YWJhc2UudGFibGVzKTtcbiAgICAgIGNvbnN0IHN0YXRzOiBEYXRhU3RhdHNbXSA9IFtdO1xuXG4gICAgICBmb3IgKGNvbnN0IHRhYmxlTmFtZSBvZiB0YWJsZU5hbWVzKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgY29uc3QgeyBMaXN0VGFibGVzQ29tbWFuZCwgRGVzY3JpYmVUYWJsZUNvbW1hbmQgfSA9IGF3YWl0IGltcG9ydCgnQGF3cy1zZGsvY2xpZW50LWR5bmFtb2RiJyk7XG4gICAgICAgICAgXG4gICAgICAgICAgLy8gQ2hlY2sgaWYgdGFibGUgZXhpc3RzXG4gICAgICAgICAgY29uc3QgbGlzdFJlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQobmV3IExpc3RUYWJsZXNDb21tYW5kKHt9KSk7XG4gICAgICAgICAgaWYgKCFsaXN0UmVzdWx0LlRhYmxlTmFtZXM/LmluY2x1ZGVzKHRhYmxlTmFtZSkpIHtcbiAgICAgICAgICAgIGlmIChvcHRpb25zLnZlcmJvc2UpIHtcbiAgICAgICAgICAgICAgY29uc29sZS5sb2coYOKaoO+4jyAgVGFibGUgJHt0YWJsZU5hbWV9IGRvZXMgbm90IGV4aXN0YCk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgICB9XG5cbiAgICAgICAgICAvLyBHZXQgdGFibGUgZGVzY3JpcHRpb25cbiAgICAgICAgICBjb25zdCBkZXNjcmliZVJlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQobmV3IERlc2NyaWJlVGFibGVDb21tYW5kKHtcbiAgICAgICAgICAgIFRhYmxlTmFtZTogdGFibGVOYW1lXG4gICAgICAgICAgfSkpO1xuXG4gICAgICAgICAgY29uc3QgaXRlbUNvdW50ID0gZGVzY3JpYmVSZXN1bHQuVGFibGU/Lkl0ZW1Db3VudCB8fCAwO1xuICAgICAgICAgIGNvbnN0IHRhYmxlU2l6ZSA9IGRlc2NyaWJlUmVzdWx0LlRhYmxlPy5UYWJsZVNpemVCeXRlcyB8fCAwO1xuXG4gICAgICAgICAgc3RhdHMucHVzaCh7XG4gICAgICAgICAgICB0YWJsZU5hbWUsXG4gICAgICAgICAgICByZWNvcmRDb3VudDogaXRlbUNvdW50LFxuICAgICAgICAgICAgc2l6ZUJ5dGVzOiB0YWJsZVNpemUsXG4gICAgICAgICAgICBsYXN0TW9kaWZpZWQ6IGRlc2NyaWJlUmVzdWx0LlRhYmxlPy5DcmVhdGlvbkRhdGVUaW1lXG4gICAgICAgICAgfSk7XG5cbiAgICAgICAgICBpZiAob3B0aW9ucy52ZXJib3NlKSB7XG4gICAgICAgICAgICBjb25zb2xlLmxvZyhg8J+TiiAke3RhYmxlTmFtZX06ICR7aXRlbUNvdW50fSByZWNvcmRzLCAke3RoaXMuZm9ybWF0Qnl0ZXModGFibGVTaXplKX1gKTtcbiAgICAgICAgICB9XG5cbiAgICAgICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgICAgIGxvZ2dlci53YXJuKGBGYWlsZWQgdG8gZ2V0IHN0YXRzIGZvciB0YWJsZSAke3RhYmxlTmFtZX1gLCB7fSwgZXJyb3IpO1xuICAgICAgICAgIGlmIChvcHRpb25zLnZlcmJvc2UpIHtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGDinYwgRmFpbGVkIHRvIGdldCBzdGF0cyBmb3IgJHt0YWJsZU5hbWV9OiAke2Vycm9yLm1lc3NhZ2V9YCk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIHJldHVybiBzdGF0cztcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGdldCBkYXRhIHN0YXRpc3RpY3MnLCB7fSwgZXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEJhY2t1cCBhbGwgdGFibGUgZGF0YVxuICAgKi9cbiAgYXN5bmMgYmFja3VwRGF0YShvcHRpb25zOiBQYXJ0aWFsPERhdGFNYW5hZ2VtZW50T3B0aW9ucz4gPSB7fSk6IFByb21pc2U8QmFja3VwSW5mbz4ge1xuICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBkYXRhIGJhY2t1cCcpO1xuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHRpbWVzdGFtcCA9IG5ldyBEYXRlKCk7XG4gICAgICBjb25zdCBiYWNrdXBOYW1lID0gYGJhY2t1cC0ke3RpbWVzdGFtcC50b0lTT1N0cmluZygpLnJlcGxhY2UoL1s6Ll0vZywgJy0nKX1gO1xuICAgICAgY29uc3QgYmFja3VwUGF0aCA9IHBhdGguam9pbih0aGlzLmJhY2t1cERpciwgYmFja3VwTmFtZSk7XG5cbiAgICAgIGlmICghZnMuZXhpc3RzU3luYyhiYWNrdXBQYXRoKSkge1xuICAgICAgICBmcy5ta2RpclN5bmMoYmFja3VwUGF0aCwgeyByZWN1cnNpdmU6IHRydWUgfSk7XG4gICAgICB9XG5cbiAgICAgIGNvbnNvbGUubG9nKGDwn5K+IENyZWF0aW5nIGJhY2t1cDogJHtiYWNrdXBOYW1lfWApO1xuXG4gICAgICBjb25zdCB0YWJsZU5hbWVzID0gT2JqZWN0LnZhbHVlcyh0aGlzLmNvbmZpZy5kYXRhYmFzZS50YWJsZXMpO1xuICAgICAgY29uc3QgYmFja2VkVXBUYWJsZXM6IHN0cmluZ1tdID0gW107XG4gICAgICBsZXQgdG90YWxTaXplID0gMDtcblxuICAgICAgZm9yIChjb25zdCB0YWJsZU5hbWUgb2YgdGFibGVOYW1lcykge1xuICAgICAgICB0cnkge1xuICAgICAgICAgIGNvbnNvbGUubG9nKGAgICDwn5OLIEJhY2tpbmcgdXAgdGFibGU6ICR7dGFibGVOYW1lfWApO1xuICAgICAgICAgIFxuICAgICAgICAgIGNvbnN0IHsgU2NhbkNvbW1hbmQgfSA9IGF3YWl0IGltcG9ydCgnQGF3cy1zZGsvbGliLWR5bmFtb2RiJyk7XG4gICAgICAgICAgY29uc3Qgc2NhblJlc3VsdCA9IGF3YWl0IHRoaXMuZG9jQ2xpZW50LnNlbmQobmV3IFNjYW5Db21tYW5kKHtcbiAgICAgICAgICAgIFRhYmxlTmFtZTogdGFibGVOYW1lXG4gICAgICAgICAgfSkpO1xuXG4gICAgICAgICAgY29uc3QgaXRlbXMgPSBzY2FuUmVzdWx0Lkl0ZW1zIHx8IFtdO1xuICAgICAgICAgIGNvbnN0IHRhYmxlQmFja3VwUGF0aCA9IHBhdGguam9pbihiYWNrdXBQYXRoLCBgJHt0YWJsZU5hbWV9Lmpzb25gKTtcbiAgICAgICAgICBcbiAgICAgICAgICBjb25zdCBiYWNrdXBEYXRhID0ge1xuICAgICAgICAgICAgdGFibGVOYW1lLFxuICAgICAgICAgICAgdGltZXN0YW1wOiB0aW1lc3RhbXAudG9JU09TdHJpbmcoKSxcbiAgICAgICAgICAgIGl0ZW1Db3VudDogaXRlbXMubGVuZ3RoLFxuICAgICAgICAgICAgaXRlbXNcbiAgICAgICAgICB9O1xuXG4gICAgICAgICAgZnMud3JpdGVGaWxlU3luYyh0YWJsZUJhY2t1cFBhdGgsIEpTT04uc3RyaW5naWZ5KGJhY2t1cERhdGEsIG51bGwsIDIpKTtcbiAgICAgICAgICBcbiAgICAgICAgICBjb25zdCBmaWxlU2l6ZSA9IGZzLnN0YXRTeW5jKHRhYmxlQmFja3VwUGF0aCkuc2l6ZTtcbiAgICAgICAgICB0b3RhbFNpemUgKz0gZmlsZVNpemU7XG4gICAgICAgICAgYmFja2VkVXBUYWJsZXMucHVzaCh0YWJsZU5hbWUpO1xuXG4gICAgICAgICAgY29uc29sZS5sb2coYCAgIOKchSAke3RhYmxlTmFtZX06ICR7aXRlbXMubGVuZ3RofSByZWNvcmRzLCAke3RoaXMuZm9ybWF0Qnl0ZXMoZmlsZVNpemUpfWApO1xuXG4gICAgICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgICAgICBsb2dnZXIud2FybihgRmFpbGVkIHRvIGJhY2t1cCB0YWJsZSAke3RhYmxlTmFtZX1gLCB7fSwgZXJyb3IpO1xuICAgICAgICAgIGNvbnNvbGUubG9nKGAgICDinYwgRmFpbGVkIHRvIGJhY2t1cCAke3RhYmxlTmFtZX06ICR7ZXJyb3IubWVzc2FnZX1gKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBDcmVhdGUgYmFja3VwIG1ldGFkYXRhXG4gICAgICBjb25zdCBiYWNrdXBJbmZvOiBCYWNrdXBJbmZvID0ge1xuICAgICAgICB0aW1lc3RhbXAsXG4gICAgICAgIHRhYmxlczogYmFja2VkVXBUYWJsZXMsXG4gICAgICAgIGxvY2F0aW9uOiBiYWNrdXBQYXRoLFxuICAgICAgICBzaXplOiB0b3RhbFNpemVcbiAgICAgIH07XG5cbiAgICAgIGZzLndyaXRlRmlsZVN5bmMoXG4gICAgICAgIHBhdGguam9pbihiYWNrdXBQYXRoLCAnYmFja3VwLWluZm8uanNvbicpLFxuICAgICAgICBKU09OLnN0cmluZ2lmeShiYWNrdXBJbmZvLCBudWxsLCAyKVxuICAgICAgKTtcblxuICAgICAgY29uc29sZS5sb2coYOKchSBCYWNrdXAgY29tcGxldGVkOiAke2JhY2tlZFVwVGFibGVzLmxlbmd0aH0gdGFibGVzLCAke3RoaXMuZm9ybWF0Qnl0ZXModG90YWxTaXplKX1gKTtcbiAgICAgIGNvbnNvbGUubG9nKGDwn5OBIExvY2F0aW9uOiAke2JhY2t1cFBhdGh9YCk7XG5cbiAgICAgIHJldHVybiBiYWNrdXBJbmZvO1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgbG9nZ2VyLmVycm9yKCdEYXRhIGJhY2t1cCBmYWlsZWQnLCB7fSwgZXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlc3RvcmUgZGF0YSBmcm9tIGJhY2t1cFxuICAgKi9cbiAgYXN5bmMgcmVzdG9yZURhdGEoYmFja3VwTmFtZTogc3RyaW5nLCBvcHRpb25zOiBQYXJ0aWFsPERhdGFNYW5hZ2VtZW50T3B0aW9ucz4gPSB7fSk6IFByb21pc2U8dm9pZD4ge1xuICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBkYXRhIHJlc3RvcmUnLCB7IGJhY2t1cE5hbWUgfSk7XG5cbiAgICB0cnkge1xuICAgICAgY29uc3QgYmFja3VwUGF0aCA9IHBhdGguam9pbih0aGlzLmJhY2t1cERpciwgYmFja3VwTmFtZSk7XG4gICAgICBcbiAgICAgIGlmICghZnMuZXhpc3RzU3luYyhiYWNrdXBQYXRoKSkge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYEJhY2t1cCBub3QgZm91bmQ6ICR7YmFja3VwTmFtZX1gKTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgYmFja3VwSW5mb1BhdGggPSBwYXRoLmpvaW4oYmFja3VwUGF0aCwgJ2JhY2t1cC1pbmZvLmpzb24nKTtcbiAgICAgIGlmICghZnMuZXhpc3RzU3luYyhiYWNrdXBJbmZvUGF0aCkpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBCYWNrdXAgaW5mbyBub3QgZm91bmQ6ICR7YmFja3VwTmFtZX1gKTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgYmFja3VwSW5mbzogQmFja3VwSW5mbyA9IEpTT04ucGFyc2UoZnMucmVhZEZpbGVTeW5jKGJhY2t1cEluZm9QYXRoLCAndXRmOCcpKTtcbiAgICAgIFxuICAgICAgY29uc29sZS5sb2coYPCfk6UgUmVzdG9yaW5nIGJhY2t1cDogJHtiYWNrdXBOYW1lfWApO1xuICAgICAgY29uc29sZS5sb2coYCAgIPCfk4UgQ3JlYXRlZDogJHtiYWNrdXBJbmZvLnRpbWVzdGFtcH1gKTtcbiAgICAgIGNvbnNvbGUubG9nKGAgICDwn5OLIFRhYmxlczogJHtiYWNrdXBJbmZvLnRhYmxlcy5sZW5ndGh9YCk7XG5cbiAgICAgIGlmICghb3B0aW9ucy5mb3JjZSkge1xuICAgICAgICBjb25zb2xlLmxvZygn4pqg77iPICBUaGlzIHdpbGwgb3ZlcndyaXRlIGV4aXN0aW5nIGRhdGEuIFVzZSAtLWZvcmNlIHRvIGNvbmZpcm0uJyk7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cblxuICAgICAgLy8gQ2xlYXIgZXhpc3RpbmcgZGF0YSBmaXJzdFxuICAgICAgaWYgKCFvcHRpb25zLmRyeVJ1bikge1xuICAgICAgICBjb25zb2xlLmxvZygn8J+Xke+4jyAgQ2xlYXJpbmcgZXhpc3RpbmcgZGF0YS4uLicpO1xuICAgICAgICBhd2FpdCB0aGlzLnRlc3REYXRhU2VlZGVyLmNsZWFyQWxsRGF0YSgpO1xuICAgICAgfVxuXG4gICAgICBsZXQgcmVzdG9yZWRUYWJsZXMgPSAwO1xuICAgICAgbGV0IHRvdGFsUmVjb3JkcyA9IDA7XG5cbiAgICAgIGZvciAoY29uc3QgdGFibGVOYW1lIG9mIGJhY2t1cEluZm8udGFibGVzKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgY29uc3QgdGFibGVCYWNrdXBQYXRoID0gcGF0aC5qb2luKGJhY2t1cFBhdGgsIGAke3RhYmxlTmFtZX0uanNvbmApO1xuICAgICAgICAgIFxuICAgICAgICAgIGlmICghZnMuZXhpc3RzU3luYyh0YWJsZUJhY2t1cFBhdGgpKSB7XG4gICAgICAgICAgICBjb25zb2xlLmxvZyhgICAg4pqg77iPICBCYWNrdXAgZmlsZSBub3QgZm91bmQgZm9yIHRhYmxlOiAke3RhYmxlTmFtZX1gKTtcbiAgICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIGNvbnN0IGJhY2t1cERhdGEgPSBKU09OLnBhcnNlKGZzLnJlYWRGaWxlU3luYyh0YWJsZUJhY2t1cFBhdGgsICd1dGY4JykpO1xuICAgICAgICAgIGNvbnN0IGl0ZW1zID0gYmFja3VwRGF0YS5pdGVtcyB8fCBbXTtcblxuICAgICAgICAgIGNvbnNvbGUubG9nKGAgICDwn5OLIFJlc3RvcmluZyB0YWJsZTogJHt0YWJsZU5hbWV9ICgke2l0ZW1zLmxlbmd0aH0gcmVjb3JkcylgKTtcblxuICAgICAgICAgIGlmICghb3B0aW9ucy5kcnlSdW4pIHtcbiAgICAgICAgICAgIC8vIFJlc3RvcmUgaXRlbXMgaW4gYmF0Y2hlc1xuICAgICAgICAgICAgY29uc3QgYmF0Y2hTaXplID0gMjU7IC8vIER5bmFtb0RCIGJhdGNoIHdyaXRlIGxpbWl0XG4gICAgICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGl0ZW1zLmxlbmd0aDsgaSArPSBiYXRjaFNpemUpIHtcbiAgICAgICAgICAgICAgY29uc3QgYmF0Y2ggPSBpdGVtcy5zbGljZShpLCBpICsgYmF0Y2hTaXplKTtcbiAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgIGNvbnN0IHsgQmF0Y2hXcml0ZUNvbW1hbmQgfSA9IGF3YWl0IGltcG9ydCgnQGF3cy1zZGsvbGliLWR5bmFtb2RiJyk7XG4gICAgICAgICAgICAgIGF3YWl0IHRoaXMuZG9jQ2xpZW50LnNlbmQobmV3IEJhdGNoV3JpdGVDb21tYW5kKHtcbiAgICAgICAgICAgICAgICBSZXF1ZXN0SXRlbXM6IHtcbiAgICAgICAgICAgICAgICAgIFt0YWJsZU5hbWVdOiBiYXRjaC5tYXAoKGl0ZW06IGFueSkgPT4gKHtcbiAgICAgICAgICAgICAgICAgICAgUHV0UmVxdWVzdDogeyBJdGVtOiBpdGVtIH1cbiAgICAgICAgICAgICAgICAgIH0pKVxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfSkpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cblxuICAgICAgICAgIHJlc3RvcmVkVGFibGVzKys7XG4gICAgICAgICAgdG90YWxSZWNvcmRzICs9IGl0ZW1zLmxlbmd0aDtcbiAgICAgICAgICBjb25zb2xlLmxvZyhgICAg4pyFICR7dGFibGVOYW1lfTogJHtpdGVtcy5sZW5ndGh9IHJlY29yZHMgcmVzdG9yZWRgKTtcblxuICAgICAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICAgICAgbG9nZ2VyLndhcm4oYEZhaWxlZCB0byByZXN0b3JlIHRhYmxlICR7dGFibGVOYW1lfWAsIHt9LCBlcnJvcik7XG4gICAgICAgICAgY29uc29sZS5sb2coYCAgIOKdjCBGYWlsZWQgdG8gcmVzdG9yZSAke3RhYmxlTmFtZX06ICR7ZXJyb3IubWVzc2FnZX1gKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBpZiAob3B0aW9ucy5kcnlSdW4pIHtcbiAgICAgICAgY29uc29sZS5sb2coYPCflI0gRHJ5IHJ1biBjb21wbGV0ZWQ6IFdvdWxkIHJlc3RvcmUgJHtyZXN0b3JlZFRhYmxlc30gdGFibGVzLCAke3RvdGFsUmVjb3Jkc30gcmVjb3Jkc2ApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc29sZS5sb2coYOKchSBSZXN0b3JlIGNvbXBsZXRlZDogJHtyZXN0b3JlZFRhYmxlc30gdGFibGVzLCAke3RvdGFsUmVjb3Jkc30gcmVjb3Jkc2ApO1xuICAgICAgfVxuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgbG9nZ2VyLmVycm9yKCdEYXRhIHJlc3RvcmUgZmFpbGVkJywge30sIGVycm9yKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBMaXN0IGF2YWlsYWJsZSBiYWNrdXBzXG4gICAqL1xuICBhc3luYyBsaXN0QmFja3VwcyhvcHRpb25zOiBQYXJ0aWFsPERhdGFNYW5hZ2VtZW50T3B0aW9ucz4gPSB7fSk6IFByb21pc2U8QmFja3VwSW5mb1tdPiB7XG4gICAgbG9nZ2VyLmluZm8oJ0xpc3RpbmcgYXZhaWxhYmxlIGJhY2t1cHMnKTtcblxuICAgIHRyeSB7XG4gICAgICBpZiAoIWZzLmV4aXN0c1N5bmModGhpcy5iYWNrdXBEaXIpKSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCfwn5OBIE5vIGJhY2t1cHMgZGlyZWN0b3J5IGZvdW5kJyk7XG4gICAgICAgIHJldHVybiBbXTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgYmFja3VwRGlycyA9IGZzLnJlYWRkaXJTeW5jKHRoaXMuYmFja3VwRGlyKVxuICAgICAgICAuZmlsdGVyKGRpciA9PiB7XG4gICAgICAgICAgY29uc3QgZnVsbFBhdGggPSBwYXRoLmpvaW4odGhpcy5iYWNrdXBEaXIsIGRpcik7XG4gICAgICAgICAgcmV0dXJuIGZzLnN0YXRTeW5jKGZ1bGxQYXRoKS5pc0RpcmVjdG9yeSgpO1xuICAgICAgICB9KTtcblxuICAgICAgY29uc3QgYmFja3VwczogQmFja3VwSW5mb1tdID0gW107XG5cbiAgICAgIGNvbnNvbGUubG9nKCfwn5OLIEF2YWlsYWJsZSBiYWNrdXBzOicpO1xuXG4gICAgICBmb3IgKGNvbnN0IGJhY2t1cERpciBvZiBiYWNrdXBEaXJzKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgY29uc3QgYmFja3VwSW5mb1BhdGggPSBwYXRoLmpvaW4odGhpcy5iYWNrdXBEaXIsIGJhY2t1cERpciwgJ2JhY2t1cC1pbmZvLmpzb24nKTtcbiAgICAgICAgICBcbiAgICAgICAgICBpZiAoZnMuZXhpc3RzU3luYyhiYWNrdXBJbmZvUGF0aCkpIHtcbiAgICAgICAgICAgIGNvbnN0IGJhY2t1cEluZm86IEJhY2t1cEluZm8gPSBKU09OLnBhcnNlKGZzLnJlYWRGaWxlU3luYyhiYWNrdXBJbmZvUGF0aCwgJ3V0ZjgnKSk7XG4gICAgICAgICAgICBiYWNrdXBzLnB1c2goYmFja3VwSW5mbyk7XG5cbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGAgICDwn5OmICR7YmFja3VwRGlyfWApO1xuICAgICAgICAgICAgY29uc29sZS5sb2coYCAgICAgIPCfk4UgQ3JlYXRlZDogJHtiYWNrdXBJbmZvLnRpbWVzdGFtcH1gKTtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGAgICAgICDwn5OLIFRhYmxlczogJHtiYWNrdXBJbmZvLnRhYmxlcy5sZW5ndGh9YCk7XG4gICAgICAgICAgICBjb25zb2xlLmxvZyhgICAgICAg8J+SviBTaXplOiAke3RoaXMuZm9ybWF0Qnl0ZXMoYmFja3VwSW5mby5zaXplKX1gKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgaWYgKG9wdGlvbnMudmVyYm9zZSkge1xuICAgICAgICAgICAgICBjb25zb2xlLmxvZyhgICAgICAg8J+TgSBMb2NhdGlvbjogJHtiYWNrdXBJbmZvLmxvY2F0aW9ufWApO1xuICAgICAgICAgICAgICBjb25zb2xlLmxvZyhgICAgICAg8J+TiyBUYWJsZXM6ICR7YmFja3VwSW5mby50YWJsZXMuam9pbignLCAnKX1gKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgY29uc29sZS5sb2coYCAgIOKdkyAke2JhY2t1cERpcn0gKG5vIGJhY2t1cCBpbmZvKWApO1xuICAgICAgICAgIH1cbiAgICAgICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgICAgIGNvbnNvbGUubG9nKGAgICDinYwgJHtiYWNrdXBEaXJ9IChpbnZhbGlkIGJhY2t1cClgKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBpZiAoYmFja3Vwcy5sZW5ndGggPT09IDApIHtcbiAgICAgICAgY29uc29sZS5sb2coJyAgIChObyB2YWxpZCBiYWNrdXBzIGZvdW5kKScpO1xuICAgICAgfVxuXG4gICAgICByZXR1cm4gYmFja3VwcztcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGxpc3QgYmFja3VwcycsIHt9LCBlcnJvcik7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgZGF0YSBpbnRlZ3JpdHlcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlRGF0YShvcHRpb25zOiBQYXJ0aWFsPERhdGFNYW5hZ2VtZW50T3B0aW9ucz4gPSB7fSk6IFByb21pc2U8dm9pZD4ge1xuICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBkYXRhIHZhbGlkYXRpb24nKTtcblxuICAgIHRyeSB7XG4gICAgICBjb25zb2xlLmxvZygn8J+UjSBWYWxpZGF0aW5nIGRhdGEgaW50ZWdyaXR5Li4uJyk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMudGVzdERhdGFTZWVkZXIudmFsaWRhdGVEYXRhKCk7XG4gICAgICBcbiAgICAgIGlmIChyZXN1bHQudmFsaWQpIHtcbiAgICAgICAgY29uc29sZS5sb2coJ+KchSBEYXRhIHZhbGlkYXRpb24gcGFzc2VkJyk7XG4gICAgICAgIFxuICAgICAgICBpZiAocmVzdWx0LnN1bW1hcnkpIHtcbiAgICAgICAgICBjb25zb2xlLmxvZygn8J+TiiBTdW1tYXJ5OicpO1xuICAgICAgICAgIE9iamVjdC5lbnRyaWVzKHJlc3VsdC5zdW1tYXJ5KS5mb3JFYWNoKChba2V5LCB2YWx1ZV0pID0+IHtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGAgICAke2tleX06ICR7dmFsdWV9YCk7XG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCfinYwgRGF0YSB2YWxpZGF0aW9uIGZhaWxlZCcpO1xuICAgICAgICBcbiAgICAgICAgaWYgKHJlc3VsdC5lcnJvcnMgJiYgcmVzdWx0LmVycm9ycy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgY29uc29sZS5sb2coJ/CfmqggRXJyb3JzOicpO1xuICAgICAgICAgIHJlc3VsdC5lcnJvcnMuZm9yRWFjaChlcnJvciA9PiB7XG4gICAgICAgICAgICBjb25zb2xlLmxvZyhgICAg4oCiICR7ZXJyb3J9YCk7XG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIGlmIChyZXN1bHQud2FybmluZ3MgJiYgcmVzdWx0Lndhcm5pbmdzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICBjb25zb2xlLmxvZygn4pqg77iPICBXYXJuaW5nczonKTtcbiAgICAgICAgICByZXN1bHQud2FybmluZ3MuZm9yRWFjaCh3YXJuaW5nID0+IHtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGAgICDigKIgJHt3YXJuaW5nfWApO1xuICAgICAgICAgIH0pO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0RhdGEgdmFsaWRhdGlvbiBmYWlsZWQnLCB7fSwgZXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENsZWFuIG9sZCBiYWNrdXBzXG4gICAqL1xuICBhc3luYyBjbGVhbkJhY2t1cHMoZGF5c1RvS2VlcDogbnVtYmVyID0gNywgb3B0aW9uczogUGFydGlhbDxEYXRhTWFuYWdlbWVudE9wdGlvbnM+ID0ge30pOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBsb2dnZXIuaW5mbygnQ2xlYW5pbmcgb2xkIGJhY2t1cHMnLCB7IGRheXNUb0tlZXAgfSk7XG5cbiAgICB0cnkge1xuICAgICAgY29uc3QgY3V0b2ZmRGF0ZSA9IG5ldyBEYXRlKCk7XG4gICAgICBjdXRvZmZEYXRlLnNldERhdGUoY3V0b2ZmRGF0ZS5nZXREYXRlKCkgLSBkYXlzVG9LZWVwKTtcblxuICAgICAgY29uc29sZS5sb2coYPCfp7kgQ2xlYW5pbmcgYmFja3VwcyBvbGRlciB0aGFuICR7ZGF5c1RvS2VlcH0gZGF5cyAoYmVmb3JlICR7Y3V0b2ZmRGF0ZS50b0lTT1N0cmluZygpfSlgKTtcblxuICAgICAgY29uc3QgYmFja3VwcyA9IGF3YWl0IHRoaXMubGlzdEJhY2t1cHMoeyB2ZXJib3NlOiBmYWxzZSB9KTtcbiAgICAgIGxldCBkZWxldGVkQ291bnQgPSAwO1xuICAgICAgbGV0IGRlbGV0ZWRTaXplID0gMDtcblxuICAgICAgZm9yIChjb25zdCBiYWNrdXAgb2YgYmFja3Vwcykge1xuICAgICAgICBpZiAobmV3IERhdGUoYmFja3VwLnRpbWVzdGFtcCkgPCBjdXRvZmZEYXRlKSB7XG4gICAgICAgICAgY29uc29sZS5sb2coYCAgIPCfl5HvuI8gIERlbGV0aW5nOiAke3BhdGguYmFzZW5hbWUoYmFja3VwLmxvY2F0aW9uKX1gKTtcbiAgICAgICAgICBcbiAgICAgICAgICBpZiAoIW9wdGlvbnMuZHJ5UnVuKSB7XG4gICAgICAgICAgICBhd2FpdCB0aGlzLnJlbW92ZURpcmVjdG9yeShiYWNrdXAubG9jYXRpb24pO1xuICAgICAgICAgICAgZGVsZXRlZFNpemUgKz0gYmFja3VwLnNpemU7XG4gICAgICAgICAgfVxuICAgICAgICAgIFxuICAgICAgICAgIGRlbGV0ZWRDb3VudCsrO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmIChvcHRpb25zLmRyeVJ1bikge1xuICAgICAgICBjb25zb2xlLmxvZyhg8J+UjSBEcnkgcnVuOiBXb3VsZCBkZWxldGUgJHtkZWxldGVkQ291bnR9IGJhY2t1cHMgKCR7dGhpcy5mb3JtYXRCeXRlcyhkZWxldGVkU2l6ZSl9KWApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc29sZS5sb2coYOKchSBDbGVhbmVkICR7ZGVsZXRlZENvdW50fSBvbGQgYmFja3VwcyAoJHt0aGlzLmZvcm1hdEJ5dGVzKGRlbGV0ZWRTaXplKX0gZnJlZWQpYCk7XG4gICAgICB9XG5cbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0JhY2t1cCBjbGVhbnVwIGZhaWxlZCcsIHt9LCBlcnJvcik7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGZvcm1hdEJ5dGVzKGJ5dGVzOiBudW1iZXIpOiBzdHJpbmcge1xuICAgIGlmIChieXRlcyA9PT0gMCkgcmV0dXJuICcwIEInO1xuICAgIFxuICAgIGNvbnN0IGsgPSAxMDI0O1xuICAgIGNvbnN0IHNpemVzID0gWydCJywgJ0tCJywgJ01CJywgJ0dCJ107XG4gICAgY29uc3QgaSA9IE1hdGguZmxvb3IoTWF0aC5sb2coYnl0ZXMpIC8gTWF0aC5sb2coaykpO1xuICAgIFxuICAgIHJldHVybiBwYXJzZUZsb2F0KChieXRlcyAvIE1hdGgucG93KGssIGkpKS50b0ZpeGVkKDIpKSArICcgJyArIHNpemVzW2ldO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyByZW1vdmVEaXJlY3RvcnkoZGlyUGF0aDogc3RyaW5nKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgaWYgKGZzLmV4aXN0c1N5bmMoZGlyUGF0aCkpIHtcbiAgICAgIGNvbnN0IGZpbGVzID0gZnMucmVhZGRpclN5bmMoZGlyUGF0aCk7XG4gICAgICBmb3IgKGNvbnN0IGZpbGUgb2YgZmlsZXMpIHtcbiAgICAgICAgY29uc3QgZmlsZVBhdGggPSBwYXRoLmpvaW4oZGlyUGF0aCwgZmlsZSk7XG4gICAgICAgIGNvbnN0IHN0YXRzID0gZnMuc3RhdFN5bmMoZmlsZVBhdGgpO1xuICAgICAgICBpZiAoc3RhdHMuaXNEaXJlY3RvcnkoKSkge1xuICAgICAgICAgIGF3YWl0IHRoaXMucmVtb3ZlRGlyZWN0b3J5KGZpbGVQYXRoKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBmcy51bmxpbmtTeW5jKGZpbGVQYXRoKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgZnMucm1kaXJTeW5jKGRpclBhdGgpO1xuICAgIH1cbiAgfVxufVxuXG4vLyBDTEkgaW50ZXJmYWNlXG5hc3luYyBmdW5jdGlvbiBtYWluKCk6IFByb21pc2U8dm9pZD4ge1xuICBjb25zdCBhcmdzID0gcHJvY2Vzcy5hcmd2LnNsaWNlKDIpO1xuICBcbiAgaWYgKGFyZ3MubGVuZ3RoID09PSAwIHx8IGFyZ3MuaW5jbHVkZXMoJy0taGVscCcpIHx8IGFyZ3MuaW5jbHVkZXMoJy1oJykpIHtcbiAgICBkaXNwbGF5SGVscCgpO1xuICAgIHJldHVybjtcbiAgfVxuICBcbiAgY29uc3QgZGF0YU1hbmFnZXIgPSBuZXcgRGF0YU1hbmFnZW1lbnQoKTtcbiAgY29uc3QgYWN0aW9uID0gYXJnc1swXTtcbiAgXG4gIGNvbnN0IG9wdGlvbnM6IFBhcnRpYWw8RGF0YU1hbmFnZW1lbnRPcHRpb25zPiA9IHtcbiAgICB2ZXJib3NlOiBhcmdzLmluY2x1ZGVzKCctLXZlcmJvc2UnKSB8fCBhcmdzLmluY2x1ZGVzKCctdicpLFxuICAgIGRyeVJ1bjogYXJncy5pbmNsdWRlcygnLS1kcnktcnVuJyksXG4gICAgYmFja3VwOiBhcmdzLmluY2x1ZGVzKCctLWJhY2t1cCcpLFxuICAgIGZvcmNlOiBhcmdzLmluY2x1ZGVzKCctLWZvcmNlJylcbiAgfTtcbiAgXG4gIHRyeSB7XG4gICAgc3dpdGNoIChhY3Rpb24pIHtcbiAgICAgIGNhc2UgJ3N0YXRzJzpcbiAgICAgICAgYXdhaXQgZGF0YU1hbmFnZXIuZ2V0RGF0YVN0YXRzKG9wdGlvbnMpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ2JhY2t1cCc6XG4gICAgICAgIGF3YWl0IGRhdGFNYW5hZ2VyLmJhY2t1cERhdGEob3B0aW9ucyk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAncmVzdG9yZSc6XG4gICAgICAgIGNvbnN0IGJhY2t1cE5hbWUgPSBhcmdzWzFdO1xuICAgICAgICBpZiAoIWJhY2t1cE5hbWUpIHtcbiAgICAgICAgICBjb25zb2xlLmVycm9yKCfinYwgQmFja3VwIG5hbWUgaXMgcmVxdWlyZWQgZm9yIHJlc3RvcmUnKTtcbiAgICAgICAgICBwcm9jZXNzLmV4aXQoMSk7XG4gICAgICAgIH1cbiAgICAgICAgYXdhaXQgZGF0YU1hbmFnZXIucmVzdG9yZURhdGEoYmFja3VwTmFtZSwgb3B0aW9ucyk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAnbGlzdC1iYWNrdXBzJzpcbiAgICAgICAgYXdhaXQgZGF0YU1hbmFnZXIubGlzdEJhY2t1cHMob3B0aW9ucyk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAndmFsaWRhdGUnOlxuICAgICAgICBhd2FpdCBkYXRhTWFuYWdlci52YWxpZGF0ZURhdGEob3B0aW9ucyk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAnY2xlYW4tYmFja3Vwcyc6XG4gICAgICAgIGNvbnN0IGRheXMgPSBhcmdzWzFdID8gcGFyc2VJbnQoYXJnc1sxXSkgOiA3O1xuICAgICAgICBhd2FpdCBkYXRhTWFuYWdlci5jbGVhbkJhY2t1cHMoZGF5cywgb3B0aW9ucyk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgZGVmYXVsdDpcbiAgICAgICAgY29uc29sZS5lcnJvcihgVW5rbm93biBhY3Rpb246ICR7YWN0aW9ufWApO1xuICAgICAgICBkaXNwbGF5SGVscCgpO1xuICAgICAgICBwcm9jZXNzLmV4aXQoMSk7XG4gICAgfVxuICAgIFxuICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgY29uc29sZS5lcnJvcihg4p2MIEVycm9yOiAke2Vycm9yLm1lc3NhZ2V9YCk7XG4gICAgaWYgKG9wdGlvbnMudmVyYm9zZSkge1xuICAgICAgY29uc29sZS5lcnJvcihlcnJvci5zdGFjayk7XG4gICAgfVxuICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgfVxufVxuXG5mdW5jdGlvbiBkaXNwbGF5SGVscCgpOiB2b2lkIHtcbiAgY29uc29sZS5sb2coYFxu8J+SviBEYXRhIE1hbmFnZW1lbnQgVXRpbGl0aWVzXG5cblVzYWdlOiBucG0gcnVuIGRldjpkYXRhIDxhY3Rpb24+IFthcmd1bWVudHNdIFtvcHRpb25zXVxuXG5BY3Rpb25zOlxuICBzdGF0cyAgICAgICAgICAgICAgICAgICAgICAgU2hvdyBzdGF0aXN0aWNzIGZvciBhbGwgdGFibGVzXG4gIGJhY2t1cCAgICAgICAgICAgICAgICAgICAgICBDcmVhdGUgYmFja3VwIG9mIGFsbCB0YWJsZSBkYXRhXG4gIHJlc3RvcmUgPGJhY2t1cC1uYW1lPiAgICAgICBSZXN0b3JlIGRhdGEgZnJvbSBiYWNrdXBcbiAgbGlzdC1iYWNrdXBzICAgICAgICAgICAgICAgTGlzdCBhdmFpbGFibGUgYmFja3Vwc1xuICB2YWxpZGF0ZSAgICAgICAgICAgICAgICAgICBWYWxpZGF0ZSBkYXRhIGludGVncml0eVxuICBjbGVhbi1iYWNrdXBzIFtkYXlzXSAgICAgICBDbGVhbiBiYWNrdXBzIG9sZGVyIHRoYW4gc3BlY2lmaWVkIGRheXMgKGRlZmF1bHQ6IDcpXG5cbk9wdGlvbnM6XG4gIC0tdmVyYm9zZSwgLXYgICAgICAgICAgICAgIEVuYWJsZSB2ZXJib3NlIG91dHB1dFxuICAtLWRyeS1ydW4gICAgICAgICAgICAgICAgICBTaG93IHdoYXQgd291bGQgYmUgZG9uZSB3aXRob3V0IG1ha2luZyBjaGFuZ2VzXG4gIC0tYmFja3VwICAgICAgICAgICAgICAgICAgIENyZWF0ZSBiYWNrdXAgYmVmb3JlIGRlc3RydWN0aXZlIG9wZXJhdGlvbnNcbiAgLS1mb3JjZSAgICAgICAgICAgICAgICAgICAgRm9yY2Ugb3BlcmF0aW9uIHdpdGhvdXQgY29uZmlybWF0aW9uXG4gIC0taGVscCwgLWggICAgICAgICAgICAgICAgIFNob3cgdGhpcyBoZWxwIG1lc3NhZ2VcblxuRXhhbXBsZXM6XG4gIG5wbSBydW4gZGV2OmRhdGEgc3RhdHMgICAgICAgICAgICAgICAgICAgICMgU2hvdyB0YWJsZSBzdGF0aXN0aWNzXG4gIG5wbSBydW4gZGV2OmRhdGEgYmFja3VwICAgICAgICAgICAgICAgICAgICMgQ3JlYXRlIGJhY2t1cFxuICBucG0gcnVuIGRldjpkYXRhIHJlc3RvcmUgYmFja3VwLTIwMjMtLi4uICAjIFJlc3RvcmUgZnJvbSBzcGVjaWZpYyBiYWNrdXBcbiAgbnBtIHJ1biBkZXY6ZGF0YSBsaXN0LWJhY2t1cHMgLS12ZXJib3NlICAgIyBMaXN0IGJhY2t1cHMgd2l0aCBkZXRhaWxzXG4gIG5wbSBydW4gZGV2OmRhdGEgdmFsaWRhdGUgICAgICAgICAgICAgICAgICMgVmFsaWRhdGUgZGF0YSBpbnRlZ3JpdHlcbiAgbnBtIHJ1biBkZXY6ZGF0YSBjbGVhbi1iYWNrdXBzIDE0ICAgICAgICAgIyBDbGVhbiBiYWNrdXBzIG9sZGVyIHRoYW4gMTQgZGF5c1xuXG5FbnZpcm9ubWVudCBWYXJpYWJsZXM6XG4gIERZTkFNT0RCX0VORFBPSU5UICAgICAgICAgIER5bmFtb0RCIGVuZHBvaW50IFVSTFxuICBBV1NfUkVHSU9OICAgICAgICAgICAgICAgICBBV1MgcmVnaW9uXG4gIEJBQ0tVUF9ESVIgICAgICAgICAgICAgICAgIEN1c3RvbSBiYWNrdXAgZGlyZWN0b3J5XG5gKTtcbn1cblxuaWYgKHJlcXVpcmUubWFpbiA9PT0gbW9kdWxlKSB7XG4gIG1haW4oKS5jYXRjaCgoZXJyb3IpID0+IHtcbiAgICBjb25zb2xlLmVycm9yKCfinYwgRmF0YWwgZXJyb3I6JywgZXJyb3IubWVzc2FnZSk7XG4gICAgcHJvY2Vzcy5leGl0KDEpO1xuICB9KTtcbn1cblxuZXhwb3J0IHsgRGF0YU1hbmFnZW1lbnQsIERhdGFNYW5hZ2VtZW50T3B0aW9ucywgRGF0YVN0YXRzLCBCYWNrdXBJbmZvIH07Il19