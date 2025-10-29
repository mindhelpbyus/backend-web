/**
 * Enhanced Referential Integrity Service
 * 
 * Provides reliable cross-service data validation with caching and graceful error handling
 * across all Lambda functions in the telehealth platform.
 */

import { GetCommand, QueryCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient, getTableName, isLocalEnvironment } from '../config';
import { createLogger, Logger, LogContext } from '../logger';

export interface ValidationResult {
  isValid: boolean;
  exists?: boolean;
  error?: string;
  details?: any;
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  existingItem?: any;
  error?: string;
}

export interface DeletionValidationResult {
  canDelete: boolean;
  relatedTables: string[];
  relatedRecords?: any[];
  error?: string;
}

export class ReferentialIntegrityService {
  private logger: Logger;
  private dynamoClient = getDynamoDBClient();
  private cache = new Map<string, { data: any; timestamp: number }>();
  private cacheTimeout = 5 * 60 * 1000; // 5 minutes

  constructor(service: string = 'referential-integrity') {
    this.logger = createLogger(service);
  }

  private getCacheKey(operation: string, ...params: string[]): string {
    return `${operation}:${params.join(':')}`;
  }

  private getCachedResult<T>(key: string): T | null {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return cached.data as T;
    }
    this.cache.delete(key);
    return null;
  }

  private setCachedResult<T>(key: string, data: T): void {
    this.cache.set(key, { data, timestamp: Date.now() });
  }

  private clearCache(): void {
    this.cache.clear();
  }

  /**
   * Validate if a doctor exists in the basic info table
   */
  async validateDoctorExists(
    doctorId: string,
    context: LogContext = {}
  ): Promise<ValidationResult> {
    const cacheKey = this.getCacheKey('doctor_exists', doctorId);
    const cached = this.getCachedResult<ValidationResult>(cacheKey);
    
    if (cached) {
      this.logger.debug('Doctor existence check - cache hit', {
        ...context,
        doctorId,
        operation: 'validate_doctor_exists_cached',
      });
      return cached;
    }

    try {
      this.logger.debug('Validating doctor existence', {
        ...context,
        doctorId,
        operation: 'validate_doctor_exists',
      });

      const result = await this.dynamoClient.send(new GetCommand({
        TableName: getTableName('doctorBasicInfo'),
        Key: { doctorId },
      }));

      const validationResult: ValidationResult = {
        isValid: !!result.Item,
        exists: !!result.Item,
      };

      this.setCachedResult(cacheKey, validationResult);

      this.logger.info('Doctor existence validation completed', {
        ...context,
        doctorId,
        operation: 'validate_doctor_exists',
        exists: validationResult.exists,
      });

      return validationResult;

    } catch (error: any) {
      this.logger.error('Error validating doctor existence', {
        ...context,
        doctorId,
        operation: 'validate_doctor_exists',
      }, error);

      // Graceful handling for development/local environments
      if (this.shouldAllowInDevelopment(error)) {
        this.logger.warn('Doctor validation failed, allowing operation in development', {
          ...context,
          doctorId,
          operation: 'validate_doctor_exists_fallback',
          errorMessage: error.message,
        });

        const fallbackResult: ValidationResult = {
          isValid: true,
          exists: true,
          error: `Validation bypassed in development: ${error.message}`,
        };

        return fallbackResult;
      }

      return {
        isValid: false,
        exists: false,
        error: error.message,
        details: error,
      };
    }
  }

  /**
   * Check if a consultation service already exists for a doctor and service type
   */
  async checkDuplicateConsultationService(
    doctorId: string,
    serviceType: string,
    context: LogContext = {}
  ): Promise<DuplicateCheckResult> {
    const cacheKey = this.getCacheKey('duplicate_service', doctorId, serviceType);
    const cached = this.getCachedResult<DuplicateCheckResult>(cacheKey);
    
    if (cached) {
      return cached;
    }

    try {
      this.logger.debug('Checking for duplicate consultation service', {
        ...context,
        doctorId,
        serviceType,
        operation: 'check_duplicate_service',
      });

      const serviceId = `${doctorId}#${serviceType}`;
      const result = await this.dynamoClient.send(new GetCommand({
        TableName: getTableName('consultationServices'),
        Key: { serviceId },
      }));

      const duplicateResult: DuplicateCheckResult = {
        isDuplicate: !!result.Item,
        existingItem: result.Item,
      };

      this.setCachedResult(cacheKey, duplicateResult);

      this.logger.info('Duplicate service check completed', {
        ...context,
        doctorId,
        serviceType,
        operation: 'check_duplicate_service',
        isDuplicate: duplicateResult.isDuplicate,
      });

      return duplicateResult;

    } catch (error: any) {
      this.logger.error('Error checking duplicate service', {
        ...context,
        doctorId,
        serviceType,
        operation: 'check_duplicate_service',
      }, error);

      if (this.shouldAllowInDevelopment(error)) {
        return {
          isDuplicate: false,
          error: `Duplicate check bypassed in development: ${error.message}`,
        };
      }

      return {
        isDuplicate: false,
        error: error.message,
      };
    }
  }

  /**
   * Check if a doctor with the same name and location already exists
   */
  async checkDuplicateDoctor(
    name: string,
    location: string,
    context: LogContext = {},
    excludeDoctorId?: string
  ): Promise<DuplicateCheckResult> {
    const cacheKey = this.getCacheKey('duplicate_doctor', name, location, excludeDoctorId || '');
    const cached = this.getCachedResult<DuplicateCheckResult>(cacheKey);
    
    if (cached) {
      return cached;
    }

    try {
      this.logger.debug('Checking for duplicate doctor', {
        ...context,
        name,
        location,
        excludeDoctorId,
        operation: 'check_duplicate_doctor',
      });

      const scanResult = await this.dynamoClient.send(new ScanCommand({
        TableName: getTableName('doctorBasicInfo'),
        FilterExpression: "#name = :name AND #location = :location" + 
          (excludeDoctorId ? " AND doctorId <> :excludeId" : ""),
        ExpressionAttributeNames: {
          "#name": "name",
          "#location": "location"
        },
        ExpressionAttributeValues: {
          ":name": name,
          ":location": location,
          ...(excludeDoctorId && { ":excludeId": excludeDoctorId })
        },
      }));

      const duplicateResult: DuplicateCheckResult = {
        isDuplicate: !!(scanResult.Items && scanResult.Items.length > 0),
        existingItem: scanResult.Items?.[0],
      };

      this.setCachedResult(cacheKey, duplicateResult);

      this.logger.info('Duplicate doctor check completed', {
        ...context,
        name,
        location,
        excludeDoctorId,
        operation: 'check_duplicate_doctor',
        isDuplicate: duplicateResult.isDuplicate,
      });

      return duplicateResult;

    } catch (error: any) {
      this.logger.error('Error checking duplicate doctor', {
        ...context,
        name,
        location,
        excludeDoctorId,
        operation: 'check_duplicate_doctor',
      }, error);

      if (this.shouldAllowInDevelopment(error)) {
        return {
          isDuplicate: false,
          error: `Duplicate check bypassed in development: ${error.message}`,
        };
      }

      return {
        isDuplicate: false,
        error: error.message,
      };
    }
  }

  /**
   * Check if a doctor profile already exists
   */
  async checkDuplicateProfile(
    doctorId: string,
    context: LogContext = {}
  ): Promise<DuplicateCheckResult> {
    const cacheKey = this.getCacheKey('duplicate_profile', doctorId);
    const cached = this.getCachedResult<DuplicateCheckResult>(cacheKey);
    
    if (cached) {
      return cached;
    }

    try {
      this.logger.debug('Checking for duplicate doctor profile', {
        ...context,
        doctorId,
        operation: 'check_duplicate_profile',
      });

      const result = await this.dynamoClient.send(new GetCommand({
        TableName: getTableName('doctorProfile'),
        Key: { doctorId },
      }));

      const duplicateResult: DuplicateCheckResult = {
        isDuplicate: !!result.Item,
        existingItem: result.Item,
      };

      this.setCachedResult(cacheKey, duplicateResult);

      this.logger.info('Duplicate profile check completed', {
        ...context,
        doctorId,
        operation: 'check_duplicate_profile',
        isDuplicate: duplicateResult.isDuplicate,
      });

      return duplicateResult;

    } catch (error: any) {
      this.logger.error('Error checking duplicate profile', {
        ...context,
        doctorId,
        operation: 'check_duplicate_profile',
      }, error);

      if (this.shouldAllowInDevelopment(error)) {
        return {
          isDuplicate: false,
          error: `Duplicate check bypassed in development: ${error.message}`,
        };
      }

      return {
        isDuplicate: false,
        error: error.message,
      };
    }
  }

  /**
   * Check if a doctor availability slot already exists
   */
  async checkDuplicateAvailability(
    doctorId: string,
    date: string,
    timeSlot: string,
    context: LogContext = {}
  ): Promise<DuplicateCheckResult> {
    const cacheKey = this.getCacheKey('duplicate_availability', doctorId, date, timeSlot);
    const cached = this.getCachedResult<DuplicateCheckResult>(cacheKey);
    
    if (cached) {
      return cached;
    }

    try {
      this.logger.debug('Checking for duplicate availability', {
        ...context,
        doctorId,
        date,
        timeSlot,
        operation: 'check_duplicate_availability',
      });

      const availabilityId = `${doctorId}#${date}#${timeSlot}`;
      const result = await this.dynamoClient.send(new GetCommand({
        TableName: getTableName('doctorAvailability'),
        Key: { availabilityId },
      }));

      const duplicateResult: DuplicateCheckResult = {
        isDuplicate: !!result.Item,
        existingItem: result.Item,
      };

      this.setCachedResult(cacheKey, duplicateResult);

      this.logger.info('Duplicate availability check completed', {
        ...context,
        doctorId,
        date,
        timeSlot,
        operation: 'check_duplicate_availability',
        isDuplicate: duplicateResult.isDuplicate,
      });

      return duplicateResult;

    } catch (error: any) {
      this.logger.error('Error checking duplicate availability', {
        ...context,
        doctorId,
        date,
        timeSlot,
        operation: 'check_duplicate_availability',
      }, error);

      if (this.shouldAllowInDevelopment(error)) {
        return {
          isDuplicate: false,
          error: `Duplicate check bypassed in development: ${error.message}`,
        };
      }

      return {
        isDuplicate: false,
        error: error.message,
      };
    }
  }

  /**
   * Get all services for a doctor
   */
  async getDoctorServices(
    doctorId: string,
    context: LogContext = {}
  ): Promise<any[]> {
    const cacheKey = this.getCacheKey('doctor_services', doctorId);
    const cached = this.getCachedResult<any[]>(cacheKey);
    
    if (cached) {
      return cached;
    }

    try {
      this.logger.debug('Getting doctor services', {
        ...context,
        doctorId,
        operation: 'get_doctor_services',
      });

      const scanResult = await this.dynamoClient.send(new ScanCommand({
        TableName: getTableName('consultationServices'),
        FilterExpression: "doctorId = :doctorId",
        ExpressionAttributeValues: {
          ":doctorId": doctorId,
        },
      }));

      const services = scanResult.Items || [];
      this.setCachedResult(cacheKey, services);

      this.logger.info('Doctor services retrieved', {
        ...context,
        doctorId,
        operation: 'get_doctor_services',
        serviceCount: services.length,
      });

      return services;

    } catch (error: any) {
      this.logger.error('Error getting doctor services', {
        ...context,
        doctorId,
        operation: 'get_doctor_services',
      }, error);

      return [];
    }
  }

  /**
   * Validate if a doctor can be deleted (check for related records)
   */
  async validateDoctorDeletion(
    doctorId: string,
    context: LogContext = {}
  ): Promise<DeletionValidationResult> {
    try {
      this.logger.debug('Validating doctor deletion', {
        ...context,
        doctorId,
        operation: 'validate_doctor_deletion',
      });

      const relatedTables: string[] = [];
      const relatedRecords: any[] = [];

      // Check consultation services
      const services = await this.getDoctorServices(doctorId, context);
      if (services.length > 0) {
        relatedTables.push('consultation_services');
        relatedRecords.push(...services);
      }

      // Check doctor availability
      try {
        const availabilityResult = await this.dynamoClient.send(new ScanCommand({
          TableName: getTableName('doctorAvailability'),
          FilterExpression: "doctorId = :doctorId",
          ExpressionAttributeValues: {
            ":doctorId": doctorId,
          },
        }));

        if (availabilityResult.Items && availabilityResult.Items.length > 0) {
          relatedTables.push('doctor_availability');
          relatedRecords.push(...availabilityResult.Items);
        }
      } catch (error) {
        this.logger.warn('Could not check doctor availability for deletion validation', {
          ...context,
          doctorId,
          operation: 'validate_doctor_deletion',
        }, error as Error);
      }

      // Check appointments (if table exists)
      try {
        const appointmentsResult = await this.dynamoClient.send(new ScanCommand({
          TableName: getTableName('appointments'),
          FilterExpression: "doctorId = :doctorId",
          ExpressionAttributeValues: {
            ":doctorId": doctorId,
          },
        }));

        if (appointmentsResult.Items && appointmentsResult.Items.length > 0) {
          relatedTables.push('appointments');
          relatedRecords.push(...appointmentsResult.Items);
        }
      } catch (error) {
        this.logger.warn('Could not check appointments for deletion validation', {
          ...context,
          doctorId,
          operation: 'validate_doctor_deletion',
        }, error as Error);
      }

      const canDelete = relatedTables.length === 0;

      this.logger.info('Doctor deletion validation completed', {
        ...context,
        doctorId,
        operation: 'validate_doctor_deletion',
        canDelete,
        relatedTablesCount: relatedTables.length,
        relatedRecordsCount: relatedRecords.length,
      });

      return {
        canDelete,
        relatedTables,
        relatedRecords,
      };

    } catch (error: any) {
      this.logger.error('Error validating doctor deletion', {
        ...context,
        doctorId,
        operation: 'validate_doctor_deletion',
      }, error);

      return {
        canDelete: false,
        relatedTables: [],
        error: error.message,
      };
    }
  }

  /**
   * Clear all cached data
   */
  public clearAllCache(): void {
    this.clearCache();
    this.logger.info('Referential integrity cache cleared', {
      operation: 'clear_cache',
    });
  }

  /**
   * Determine if operation should be allowed in development environment
   */
  private shouldAllowInDevelopment(error: any): boolean {
    if (!isLocalEnvironment()) {
      return false;
    }

    const allowedErrors = [
      'ResourceNotFoundException',
      'UnrecognizedClientException',
      'security token',
      'credentials',
      'ECONNREFUSED',
      'ENOTFOUND',
    ];

    return allowedErrors.some(errorType => 
      error.name === errorType || 
      error.code === errorType ||
      (error.message && error.message.includes(errorType))
    );
  }
}

// Singleton instance for shared usage
let referentialIntegrityService: ReferentialIntegrityService | null = null;

export const getReferentialIntegrityService = (service?: string): ReferentialIntegrityService => {
  if (!referentialIntegrityService) {
    referentialIntegrityService = new ReferentialIntegrityService(service);
  }
  return referentialIntegrityService;
};

// Convenience functions for common operations
export const validateDoctorExists = (
  doctorId: string,
  context?: LogContext
): Promise<ValidationResult> => {
  return getReferentialIntegrityService().validateDoctorExists(doctorId, context);
};

export const checkDuplicateConsultationService = (
  doctorId: string,
  serviceType: string,
  context?: LogContext
): Promise<DuplicateCheckResult> => {
  return getReferentialIntegrityService().checkDuplicateConsultationService(
    doctorId,
    serviceType,
    context
  );
};

export const checkDuplicateDoctor = (
  name: string,
  location: string,
  context?: LogContext,
  excludeDoctorId?: string
): Promise<DuplicateCheckResult> => {
  return getReferentialIntegrityService().checkDuplicateDoctor(
    name,
    location,
    context,
    excludeDoctorId
  );
};

export const checkDuplicateProfile = (
  doctorId: string,
  context?: LogContext
): Promise<DuplicateCheckResult> => {
  return getReferentialIntegrityService().checkDuplicateProfile(doctorId, context);
};

export const checkDuplicateAvailability = (
  doctorId: string,
  date: string,
  timeSlot: string,
  context?: LogContext
): Promise<DuplicateCheckResult> => {
  return getReferentialIntegrityService().checkDuplicateAvailability(
    doctorId,
    date,
    timeSlot,
    context
  );
};