#!/usr/bin/env ts-node

/**
 * Data Management Utilities
 * Provides scripts for managing test data, database operations, and data validation
 */

import * as fs from 'fs';
import * as path from 'path';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { configManager } from './config-manager';
import { createLogger } from '../../shared/logger';
import { TestDataSeeder } from './test-data-seeder';

const logger = createLogger('data-management');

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

export class DataManagement {
  private config = configManager.loadConfig();
  private dynamoClient: DynamoDBClient;
  private docClient: DynamoDBDocumentClient;
  private testDataSeeder: TestDataSeeder;
  private backupDir: string;

  constructor() {
    this.dynamoClient = new DynamoDBClient({
      endpoint: this.config.database.endpoint,
      region: this.config.database.region || 'us-east-1',
      credentials: {
        accessKeyId: this.config.database.accessKeyId || 'local',
        secretAccessKey: this.config.database.secretAccessKey || 'local'
      }
    });

    this.docClient = DynamoDBDocumentClient.from(this.dynamoClient);
    this.testDataSeeder = new TestDataSeeder();
    this.backupDir = path.join(__dirname, '../../data-backups');

    // Ensure backup directory exists
    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
    }
  }

  /**
   * Get statistics for all tables
   */
  async getDataStats(options: Partial<DataManagementOptions> = {}): Promise<DataStats[]> {
    logger.info('Getting data statistics');

    try {
      const tableNames = Object.values(this.config.database.tables);
      const stats: DataStats[] = [];

      for (const tableName of tableNames) {
        try {
          const { ListTablesCommand, DescribeTableCommand } = await import('@aws-sdk/client-dynamodb');
          
          // Check if table exists
          const listResult = await this.dynamoClient.send(new ListTablesCommand({}));
          if (!listResult.TableNames?.includes(tableName)) {
            if (options.verbose) {
              console.log(`⚠️  Table ${tableName} does not exist`);
            }
            continue;
          }

          // Get table description
          const describeResult = await this.dynamoClient.send(new DescribeTableCommand({
            TableName: tableName
          }));

          const itemCount = describeResult.Table?.ItemCount || 0;
          const tableSize = describeResult.Table?.TableSizeBytes || 0;

          stats.push({
            tableName,
            recordCount: itemCount,
            sizeBytes: tableSize,
            lastModified: describeResult.Table?.CreationDateTime
          });

          if (options.verbose) {
            console.log(`📊 ${tableName}: ${itemCount} records, ${this.formatBytes(tableSize)}`);
          }

        } catch (error: any) {
          logger.warn(`Failed to get stats for table ${tableName}`, {}, error);
          if (options.verbose) {
            console.log(`❌ Failed to get stats for ${tableName}: ${error.message}`);
          }
        }
      }

      return stats;

    } catch (error: any) {
      logger.error('Failed to get data statistics', {}, error);
      throw error;
    }
  }

  /**
   * Backup all table data
   */
  async backupData(options: Partial<DataManagementOptions> = {}): Promise<BackupInfo> {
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
      const backedUpTables: string[] = [];
      let totalSize = 0;

      for (const tableName of tableNames) {
        try {
          console.log(`   📋 Backing up table: ${tableName}`);
          
          const { ScanCommand } = await import('@aws-sdk/lib-dynamodb');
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

        } catch (error: any) {
          logger.warn(`Failed to backup table ${tableName}`, {}, error);
          console.log(`   ❌ Failed to backup ${tableName}: ${error.message}`);
        }
      }

      // Create backup metadata
      const backupInfo: BackupInfo = {
        timestamp,
        tables: backedUpTables,
        location: backupPath,
        size: totalSize
      };

      fs.writeFileSync(
        path.join(backupPath, 'backup-info.json'),
        JSON.stringify(backupInfo, null, 2)
      );

      console.log(`✅ Backup completed: ${backedUpTables.length} tables, ${this.formatBytes(totalSize)}`);
      console.log(`📁 Location: ${backupPath}`);

      return backupInfo;

    } catch (error: any) {
      logger.error('Data backup failed', {}, error);
      throw error;
    }
  }

  /**
   * Restore data from backup
   */
  async restoreData(backupName: string, options: Partial<DataManagementOptions> = {}): Promise<void> {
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

      const backupInfo: BackupInfo = JSON.parse(fs.readFileSync(backupInfoPath, 'utf8'));
      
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
              
              const { BatchWriteCommand } = await import('@aws-sdk/lib-dynamodb');
              await this.docClient.send(new BatchWriteCommand({
                RequestItems: {
                  [tableName]: batch.map((item: any) => ({
                    PutRequest: { Item: item }
                  }))
                }
              }));
            }
          }

          restoredTables++;
          totalRecords += items.length;
          console.log(`   ✅ ${tableName}: ${items.length} records restored`);

        } catch (error: any) {
          logger.warn(`Failed to restore table ${tableName}`, {}, error);
          console.log(`   ❌ Failed to restore ${tableName}: ${error.message}`);
        }
      }

      if (options.dryRun) {
        console.log(`🔍 Dry run completed: Would restore ${restoredTables} tables, ${totalRecords} records`);
      } else {
        console.log(`✅ Restore completed: ${restoredTables} tables, ${totalRecords} records`);
      }

    } catch (error: any) {
      logger.error('Data restore failed', {}, error);
      throw error;
    }
  }

  /**
   * List available backups
   */
  async listBackups(options: Partial<DataManagementOptions> = {}): Promise<BackupInfo[]> {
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

      const backups: BackupInfo[] = [];

      console.log('📋 Available backups:');

      for (const backupDir of backupDirs) {
        try {
          const backupInfoPath = path.join(this.backupDir, backupDir, 'backup-info.json');
          
          if (fs.existsSync(backupInfoPath)) {
            const backupInfo: BackupInfo = JSON.parse(fs.readFileSync(backupInfoPath, 'utf8'));
            backups.push(backupInfo);

            console.log(`   📦 ${backupDir}`);
            console.log(`      📅 Created: ${backupInfo.timestamp}`);
            console.log(`      📋 Tables: ${backupInfo.tables.length}`);
            console.log(`      💾 Size: ${this.formatBytes(backupInfo.size)}`);
            
            if (options.verbose) {
              console.log(`      📁 Location: ${backupInfo.location}`);
              console.log(`      📋 Tables: ${backupInfo.tables.join(', ')}`);
            }
          } else {
            console.log(`   ❓ ${backupDir} (no backup info)`);
          }
        } catch (error: any) {
          console.log(`   ❌ ${backupDir} (invalid backup)`);
        }
      }

      if (backups.length === 0) {
        console.log('   (No valid backups found)');
      }

      return backups;

    } catch (error: any) {
      logger.error('Failed to list backups', {}, error);
      throw error;
    }
  }

  /**
   * Validate data integrity
   */
  async validateData(options: Partial<DataManagementOptions> = {}): Promise<void> {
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
      } else {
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

    } catch (error: any) {
      logger.error('Data validation failed', {}, error);
      throw error;
    }
  }

  /**
   * Clean old backups
   */
  async cleanBackups(daysToKeep: number = 7, options: Partial<DataManagementOptions> = {}): Promise<void> {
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
      } else {
        console.log(`✅ Cleaned ${deletedCount} old backups (${this.formatBytes(deletedSize)} freed)`);
      }

    } catch (error: any) {
      logger.error('Backup cleanup failed', {}, error);
      throw error;
    }
  }

  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  private async removeDirectory(dirPath: string): Promise<void> {
    if (fs.existsSync(dirPath)) {
      const files = fs.readdirSync(dirPath);
      for (const file of files) {
        const filePath = path.join(dirPath, file);
        const stats = fs.statSync(filePath);
        if (stats.isDirectory()) {
          await this.removeDirectory(filePath);
        } else {
          fs.unlinkSync(filePath);
        }
      }
      fs.rmdirSync(dirPath);
    }
  }
}

// CLI interface
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    displayHelp();
    return;
  }
  
  const dataManager = new DataManagement();
  const action = args[0];
  
  const options: Partial<DataManagementOptions> = {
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
    
  } catch (error: any) {
    console.error(`❌ Error: ${error.message}`);
    if (options.verbose) {
      console.error(error.stack);
    }
    process.exit(1);
  }
}

function displayHelp(): void {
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

export { DataManagement, DataManagementOptions, DataStats, BackupInfo };