import { PrismaClient } from '@prisma/client';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { Logger } from '../shared/logger';
import { FeatureFlagService } from './feature-flag-service';

const logger = new Logger('DualWriteService');

/**
 * Dual-write service for managing writes to both DynamoDB and RDS during migration
 * Ensures data consistency between the two systems during the transition period
 */
export class DualWriteService {
  private prisma: PrismaClient;
  private dynamoClient: DynamoDBDocumentClient;
  private featureFlagService: FeatureFlagService;

  constructor(
    prisma: PrismaClient,
    dynamoClient: DynamoDBDocumentClient,
    featureFlagService: FeatureFlagService
  ) {
    this.prisma = prisma;
    this.dynamoClient = dynamoClient;
    this.featureFlagService = featureFlagService;
  }

  /**
   * Write user data to both DynamoDB and RDS based on feature flag
   */
  async writeUser(
    userId: string,
    userData: Record<string, any>,
    entityType: string
  ): Promise<any> {
    const flagName = `${entityType}-rds`;
    const useRds = this.featureFlagService.isEnabled(flagName);

    logger.info('Writing user data', {
      userId,
      entityType,
      useRds,
    });

    if (useRds) {
      // Primary write to RDS via Prisma
      try {
        const rdsResult = await this.writeToRds(userData, entityType);
        logger.info('Primary write to RDS successful', {
          userId,
          entityType,
        });

        // Secondary write to DynamoDB for consistency
        try {
          await this.writeToDynamoDB(userId, userData, entityType);
          logger.info('Secondary write to DynamoDB successful', {
            userId,
            entityType,
          });
        } catch (error) {
          logger.warn('Secondary write to DynamoDB failed', {
            userId,
            entityType,
            error: error instanceof Error ? error.message : String(error),
          });
          // Don't throw - primary write succeeded
        }

        return rdsResult;
      } catch (error) {
        logger.error('Primary write to RDS failed', {
          userId,
          entityType,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    } else {
      // Primary write to DynamoDB
      try {
        const dynamoResult = await this.writeToDynamoDB(userId, userData, entityType);
        logger.info('Primary write to DynamoDB successful', {
          userId,
          entityType,
        });

        // Secondary write to RDS for preparation
        try {
          await this.writeToRds(userData, entityType);
          logger.info('Secondary write to RDS successful', {
            userId,
            entityType,
          });
        } catch (error) {
          logger.warn('Secondary write to RDS failed', {
            userId,
            entityType,
            error: error instanceof Error ? error.message : String(error),
          });
          // Don't throw - primary write succeeded
        }

        return dynamoResult;
      } catch (error) {
        logger.error('Primary write to DynamoDB failed', {
          userId,
          entityType,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    }
  }

  /**
   * Read user data from appropriate source based on feature flag
   */
  async readUser(
    userId: string,
    entityType: string
  ): Promise<Record<string, any> | null> {
    const flagName = `${entityType}-rds`;
    const useRds = this.featureFlagService.isEnabled(flagName);

    logger.info('Reading user data', {
      userId,
      entityType,
      useRds,
    });

    if (useRds) {
      return await this.readFromRds(userId, entityType);
    } else {
      return await this.readFromDynamoDB(userId, entityType);
    }
  }

  /**
   * Write data to RDS via Prisma
   */
  private async writeToRds(
    data: Record<string, any>,
    entityType: string
  ): Promise<any> {
    try {
      // Transform data format if needed
      const transformedData = this.transformToPrismaFormat(data, entityType);

      // Write based on entity type
      switch (entityType) {
        case 'user':
          return await this.prisma.user.create({
            data: transformedData as any,
          });
        case 'therapist-profile':
          return await this.prisma.therapistProfile.create({
            data: transformedData as any,
          });
        case 'client-profile':
          return await this.prisma.clientProfile.create({
            data: transformedData as any,
          });
        case 'appointment':
          return await this.prisma.appointment.create({
            data: transformedData as any,
          });
        case 'clinical-note':
          return await this.prisma.clinicalNote.create({
            data: transformedData as any,
          });
        default:
          throw new Error(`Unknown entity type: ${entityType}`);
      }
    } catch (error) {
      logger.error('RDS write failed', {
        entityType,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Write data to DynamoDB
   */
  private async writeToDynamoDB(
    id: string,
    data: Record<string, any>,
    entityType: string
  ): Promise<any> {
    try {
      const tableName = this.getTableName(entityType);
      const item = {
        id,
        ...data,
        timestamp: new Date().toISOString(),
      };

      await this.dynamoClient.send(
        new PutCommand({
          TableName: tableName,
          Item: item,
        })
      );

      return item;
    } catch (error) {
      logger.error('DynamoDB write failed', {
        entityType,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Read data from RDS via Prisma
   */
  private async readFromRds(
    id: string,
    entityType: string
  ): Promise<Record<string, any> | null> {
    try {
      const numId = parseInt(id, 10);

      switch (entityType) {
        case 'user':
          return await this.prisma.user.findUnique({
            where: { id: numId },
          });
        case 'therapist-profile':
          return await this.prisma.therapistProfile.findUnique({
            where: { userId: numId },
          });
        case 'client-profile':
          return await this.prisma.clientProfile.findUnique({
            where: { userId: numId },
          });
        case 'appointment':
          return await this.prisma.appointment.findUnique({
            where: { id: numId },
          });
        case 'clinical-note':
          return await this.prisma.clinicalNote.findUnique({
            where: { id: numId },
          });
        default:
          throw new Error(`Unknown entity type: ${entityType}`);
      }
    } catch (error) {
      logger.error('RDS read failed', {
        entityType,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Read data from DynamoDB
   */
  private async readFromDynamoDB(
    id: string,
    entityType: string
  ): Promise<Record<string, any> | null> {
    try {
      const tableName = this.getTableName(entityType);

      const result = await this.dynamoClient.send(
        new GetCommand({
          TableName: tableName,
          Key: { id },
        })
      );

      return result.Item || null;
    } catch (error) {
      logger.error('DynamoDB read failed', {
        entityType,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Transform data from DynamoDB format to Prisma format
   */
  private transformToPrismaFormat(
    data: Record<string, any>,
    entityType: string
  ): Record<string, any> {
    // Add entity-specific transformations as needed
    switch (entityType) {
      case 'user':
        return {
          email: data.email,
          firstName: data.firstName || '',
          lastName: data.lastName || '',
          role: data.role || 'client',
          isActive: data.isActive !== false,
        };
      default:
        return data;
    }
  }

  /**
   * Get DynamoDB table name for entity type
   */
  private getTableName(entityType: string): string {
    const tableMap: Record<string, string> = {
      user: process.env.USERS_TABLE || 'users',
      'therapist-profile': process.env.THERAPIST_PROFILES_TABLE || 'therapist-profiles',
      'client-profile': process.env.CLIENT_PROFILES_TABLE || 'client-profiles',
      appointment: process.env.APPOINTMENTS_TABLE || 'appointments',
      'clinical-note': process.env.CLINICAL_NOTES_TABLE || 'clinical-notes',
    };

    return tableMap[entityType] || entityType;
  }
}
