/**
 * Transaction Service for Doctor Schema Refactor
 * 
 * This service provides atomic multi-table operations and transaction management
 * for doctor-related data. It ensures data consistency across normalized tables
 * and provides rollback mechanisms for failed operations.
 */

import { 
  TransactWriteCommand,
  TransactWriteCommandInput,
  TransactGetCommand,
  TransactGetCommandInput,
  GetCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand
} from "@aws-sdk/lib-dynamodb";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { 
  DoctorBasicInfo,
  DoctorProfile,
  ConsultationService,
  DoctorAvailability,
  CompleteDoctorProfile
} from "./doctor-schemas";
import { DataIntegrityService } from "./data-integrity-service";

// Table name constants
const DOCTOR_BASIC_INFO_TABLE = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
const DOCTOR_PROFILE_TABLE = process.env.DOCTOR_PROFILE_TABLE || "DoctorProfileTable";
const CONSULTATION_SERVICES_TABLE = process.env.CONSULTATION_SERVICES_TABLE || "ConsultationServicesTable";
const DOCTOR_AVAILABILITY_TABLE = process.env.DOCTOR_AVAILABILITY_TABLE || "DoctorAvailabilityTable";

export interface TransactionResult {
  success: boolean;
  doctorId?: string;
  errors?: string[];
  rollbackData?: any;
}

export interface AtomicOperationResult {
  success: boolean;
  affectedTables: string[];
  operationId: string;
  errors?: string[];
}

export interface RollbackData {
  operationId: string;
  timestamp: string;
  operations: {
    tableName: string;
    operation: 'PUT' | 'UPDATE' | 'DELETE';
    key: any;
    previousData?: any;
  }[];
}

export class TransactionService {
  private doc: DynamoDBDocumentClient;
  private integrityService: DataIntegrityService;

  constructor(dynamoClient?: DynamoDBDocumentClient) {
    if (dynamoClient) {
      this.doc = dynamoClient;
    } else {
      // Create default client
      const client = new DynamoDBClient({
        region: process.env.AWS_REGION || 'us-east-1',
        ...(process.env.DYNAMODB_ENDPOINT && {
          endpoint: process.env.DYNAMODB_ENDPOINT
        })
      });
      this.doc = DynamoDBDocumentClient.from(client);
    }
    
    this.integrityService = new DataIntegrityService(this.doc);
  }

  // ============================================================================
  // ATOMIC DOCTOR CREATION
  // ============================================================================

  /**
   * Creates a complete doctor profile atomically across all tables
   */
  async createCompleteDoctor(doctorData: CompleteDoctorProfile): Promise<TransactionResult> {
    const operationId = uuidv4();
    const doctorId = doctorData.doctorId || uuidv4();
    const now = new Date().toISOString();

    try {
      // Validate input data
      const validationResult = await this.validateCompleteDoctorData(doctorData);
      if (!validationResult.isValid) {
        return {
          success: false,
          errors: validationResult.errors
        };
      }

      // Check for duplicates
      const duplicateCheck = await this.integrityService.checkDuplicateDoctor(
        doctorData.name, 
        doctorData.location
      );
      
      if (duplicateCheck) {
        return {
          success: false,
          errors: [`Doctor with name "${doctorData.name}" already exists in location "${doctorData.location}"`]
        };
      }

      // Prepare transaction items
      const transactionItems: TransactWriteCommandInput['TransactItems'] = [];

      // 1. Basic Info
      const basicInfo: DoctorBasicInfo = {
        doctorId,
        name: doctorData.name,
        title: doctorData.title,
        location: doctorData.location,
        rating: doctorData.rating,
        yearsExperience: doctorData.yearsExperience,
        imagePath: doctorData.imagePath,
        createdAt: now,
        isActive: true
      };

      transactionItems.push({
        Put: {
          TableName: DOCTOR_BASIC_INFO_TABLE,
          Item: basicInfo,
          ConditionExpression: "attribute_not_exists(doctorId)"
        }
      });

      // 2. Profile (if provided)
      if (doctorData.educationalQualification && doctorData.specialties && doctorData.bio) {
        const profile: DoctorProfile = {
          doctorId,
          educationalQualification: doctorData.educationalQualification,
          specialties: doctorData.specialties,
          bio: doctorData.bio,
          profileImagePath: doctorData.profileImagePath || doctorData.imagePath,
          reviews: doctorData.reviews || [],
          createdAt: now
        };

        transactionItems.push({
          Put: {
            TableName: DOCTOR_PROFILE_TABLE,
            Item: profile,
            ConditionExpression: "attribute_not_exists(doctorId)"
          }
        });
      }

      // 3. Consultation Services (if provided)
      if (doctorData.consultationServices && doctorData.consultationServices.length > 0) {
        for (const service of doctorData.consultationServices) {
          const serviceId = `${doctorId}#${service.type}`;
          const consultationService: ConsultationService = {
            serviceId,
            doctorId,
            type: service.type,
            pricePerHour: service.pricePerHour,
            isEnabled: service.isEnabled !== false,
            iconPath: service.iconPath,
            displayName: service.displayName,
            description: service.description,
            duration: service.duration,
            createdAt: now
          };

          transactionItems.push({
            Put: {
              TableName: CONSULTATION_SERVICES_TABLE,
              Item: consultationService,
              ConditionExpression: "attribute_not_exists(serviceId)"
            }
          });
        }
      }

      // 4. Availability (if provided)
      if (doctorData.availability) {
        const availabilityId = doctorData.availability.isRecurring 
          ? `${doctorId}#recurring` 
          : `${doctorId}#${doctorData.availability.specificDate}`;

        const availability: DoctorAvailability = {
          availabilityId,
          doctorId,
          availableDays: doctorData.availability.availableDays,
          workStartTime: doctorData.availability.workStartTime,
          workEndTime: doctorData.availability.workEndTime,
          timeSlots: doctorData.availability.timeSlots || [],
          timezone: doctorData.availability.timezone,
          isRecurring: doctorData.availability.isRecurring,
          specificDate: doctorData.availability.specificDate,
          createdAt: now
        };

        transactionItems.push({
          Put: {
            TableName: DOCTOR_AVAILABILITY_TABLE,
            Item: availability,
            ConditionExpression: "attribute_not_exists(availabilityId)"
          }
        });
      }

      // Execute transaction
      await this.doc.send(new TransactWriteCommand({
        TransactItems: transactionItems
      }));

      return {
        success: true,
        doctorId
      };

    } catch (error: any) {
      console.error('Error creating complete doctor:', error);
      
      // Handle specific DynamoDB errors
      if (error.name === 'TransactionCanceledException') {
        const cancellationReasons = error.CancellationReasons || [];
        const errors = cancellationReasons
          .filter((reason: any) => reason.Code !== 'None')
          .map((reason: any) => `${reason.Code}: ${reason.Message || 'Transaction condition failed'}`);
        
        return {
          success: false,
          errors: errors.length > 0 ? errors : ['Transaction was cancelled due to condition failures']
        };
      }

      return {
        success: false,
        errors: [`Failed to create complete doctor: ${error.message}`]
      };
    }
  }

  // ============================================================================
  // ATOMIC DOCTOR UPDATE
  // ============================================================================

  /**
   * Updates doctor data atomically across multiple tables
   */
  async updateDoctorAtomic(
    doctorId: string, 
    updates: {
      basicInfo?: Partial<DoctorBasicInfo>;
      profile?: Partial<DoctorProfile>;
      services?: ConsultationService[];
      availability?: DoctorAvailability;
    }
  ): Promise<AtomicOperationResult> {
    const operationId = uuidv4();
    const now = new Date().toISOString();
    const affectedTables: string[] = [];

    try {
      // Validate doctor exists
      const doctorExists = await this.integrityService.validateDoctorExists(doctorId);
      if (!doctorExists) {
        return {
          success: false,
          affectedTables: [],
          operationId,
          errors: [`Doctor with ID ${doctorId} does not exist`]
        };
      }

      // Get current data for rollback purposes
      const currentData = await this.getCurrentDoctorData(doctorId);
      
      const transactionItems: TransactWriteCommandInput['TransactItems'] = [];

      // 1. Update Basic Info
      if (updates.basicInfo && Object.keys(updates.basicInfo).length > 0) {
        const updateExpressions: string[] = [];
        const expressionAttributeNames: any = {};
        const expressionAttributeValues: any = {};
        
        let attrIndex = 0;
        for (const [key, value] of Object.entries(updates.basicInfo)) {
          if (value !== undefined && key !== 'doctorId' && key !== 'createdAt') {
            attrIndex++;
            const nameKey = `#attr${attrIndex}`;
            const valueKey = `:val${attrIndex}`;
            
            updateExpressions.push(`${nameKey} = ${valueKey}`);
            expressionAttributeNames[nameKey] = key;
            expressionAttributeValues[valueKey] = value;
          }
        }

        if (updateExpressions.length > 0) {
          // Add updatedAt
          attrIndex++;
          updateExpressions.push(`#attr${attrIndex} = :val${attrIndex}`);
          expressionAttributeNames[`#attr${attrIndex}`] = 'updatedAt';
          expressionAttributeValues[`:val${attrIndex}`] = now;

          transactionItems.push({
            Update: {
              TableName: DOCTOR_BASIC_INFO_TABLE,
              Key: { doctorId },
              UpdateExpression: `SET ${updateExpressions.join(', ')}`,
              ExpressionAttributeNames: expressionAttributeNames,
              ExpressionAttributeValues: expressionAttributeValues,
              ConditionExpression: "attribute_exists(doctorId)"
            }
          });
          
          affectedTables.push(DOCTOR_BASIC_INFO_TABLE);
        }
      }

      // 2. Update Profile
      if (updates.profile && Object.keys(updates.profile).length > 0) {
        const updateExpressions: string[] = [];
        const expressionAttributeNames: any = {};
        const expressionAttributeValues: any = {};
        
        let attrIndex = 0;
        for (const [key, value] of Object.entries(updates.profile)) {
          if (value !== undefined && key !== 'doctorId' && key !== 'createdAt') {
            attrIndex++;
            const nameKey = `#attr${attrIndex}`;
            const valueKey = `:val${attrIndex}`;
            
            updateExpressions.push(`${nameKey} = ${valueKey}`);
            expressionAttributeNames[nameKey] = key;
            expressionAttributeValues[valueKey] = value;
          }
        }

        if (updateExpressions.length > 0) {
          // Add updatedAt
          attrIndex++;
          updateExpressions.push(`#attr${attrIndex} = :val${attrIndex}`);
          expressionAttributeNames[`#attr${attrIndex}`] = 'updatedAt';
          expressionAttributeValues[`:val${attrIndex}`] = now;

          transactionItems.push({
            Update: {
              TableName: DOCTOR_PROFILE_TABLE,
              Key: { doctorId },
              UpdateExpression: `SET ${updateExpressions.join(', ')}`,
              ExpressionAttributeNames: expressionAttributeNames,
              ExpressionAttributeValues: expressionAttributeValues,
              ConditionExpression: "attribute_exists(doctorId)"
            }
          });
          
          affectedTables.push(DOCTOR_PROFILE_TABLE);
        }
      }

      // Execute transaction if there are items
      if (transactionItems.length > 0) {
        await this.doc.send(new TransactWriteCommand({
          TransactItems: transactionItems
        }));
      }

      return {
        success: true,
        affectedTables,
        operationId
      };

    } catch (error: any) {
      console.error('Error updating doctor atomically:', error);
      
      return {
        success: false,
        affectedTables,
        operationId,
        errors: [`Failed to update doctor atomically: ${error.message}`]
      };
    }
  }

  // ============================================================================
  // ROLLBACK MECHANISMS
  // ============================================================================

  /**
   * Creates rollback data for a given operation
   */
  async createRollbackData(doctorId: string, operationType: string): Promise<RollbackData> {
    const operationId = uuidv4();
    const timestamp = new Date().toISOString();
    const operations: RollbackData['operations'] = [];

    try {
      // Get current data from all tables
      const currentData = await this.getCurrentDoctorData(doctorId);

      if (currentData.basicInfo) {
        operations.push({
          tableName: DOCTOR_BASIC_INFO_TABLE,
          operation: 'PUT',
          key: { doctorId },
          previousData: currentData.basicInfo
        });
      }

      if (currentData.profile) {
        operations.push({
          tableName: DOCTOR_PROFILE_TABLE,
          operation: 'PUT',
          key: { doctorId },
          previousData: currentData.profile
        });
      }

      if (currentData.services) {
        for (const service of currentData.services) {
          operations.push({
            tableName: CONSULTATION_SERVICES_TABLE,
            operation: 'PUT',
            key: { serviceId: service.serviceId },
            previousData: service
          });
        }
      }

      if (currentData.availability) {
        for (const availability of currentData.availability) {
          operations.push({
            tableName: DOCTOR_AVAILABILITY_TABLE,
            operation: 'PUT',
            key: { availabilityId: availability.availabilityId },
            previousData: availability
          });
        }
      }

    } catch (error) {
      console.error('Error creating rollback data:', error);
    }

    return {
      operationId,
      timestamp,
      operations
    };
  }

  /**
   * Executes rollback using previously saved rollback data
   */
  async executeRollback(rollbackData: RollbackData): Promise<AtomicOperationResult> {
    try {
      const transactionItems: TransactWriteCommandInput['TransactItems'] = [];

      for (const operation of rollbackData.operations) {
        switch (operation.operation) {
          case 'PUT':
            if (operation.previousData) {
              transactionItems.push({
                Put: {
                  TableName: operation.tableName,
                  Item: operation.previousData
                }
              });
            } else {
              // If no previous data, delete the record
              transactionItems.push({
                Delete: {
                  TableName: operation.tableName,
                  Key: operation.key
                }
              });
            }
            break;

          case 'DELETE':
            if (operation.previousData) {
              transactionItems.push({
                Put: {
                  TableName: operation.tableName,
                  Item: operation.previousData
                }
              });
            }
            break;
        }
      }

      if (transactionItems.length > 0) {
        await this.doc.send(new TransactWriteCommand({
          TransactItems: transactionItems
        }));
      }

      return {
        success: true,
        affectedTables: rollbackData.operations.map(op => op.tableName),
        operationId: rollbackData.operationId
      };

    } catch (error: any) {
      console.error('Error executing rollback:', error);
      
      return {
        success: false,
        affectedTables: [],
        operationId: rollbackData.operationId,
        errors: [`Failed to execute rollback: ${error.message}`]
      };
    }
  }

  // ============================================================================
  // UTILITY METHODS
  // ============================================================================

  /**
   * Gets current doctor data from all tables
   */
  private async getCurrentDoctorData(doctorId: string): Promise<{
    basicInfo?: DoctorBasicInfo;
    profile?: DoctorProfile;
    services?: ConsultationService[];
    availability?: DoctorAvailability[];
  }> {
    const result: any = {};

    try {
      // Get basic info
      const basicInfoResult = await this.doc.send(new GetCommand({
        TableName: DOCTOR_BASIC_INFO_TABLE,
        Key: { doctorId }
      }));
      if (basicInfoResult.Item) {
        result.basicInfo = basicInfoResult.Item;
      }

      // Get profile
      const profileResult = await this.doc.send(new GetCommand({
        TableName: DOCTOR_PROFILE_TABLE,
        Key: { doctorId }
      }));
      if (profileResult.Item) {
        result.profile = profileResult.Item;
      }

      // Get services
      const servicesResult = await this.doc.send(new TransactGetCommand({
        TransactItems: [
          {
            Get: {
              TableName: CONSULTATION_SERVICES_TABLE,
              Key: { serviceId: `${doctorId}#video` }
            }
          },
          {
            Get: {
              TableName: CONSULTATION_SERVICES_TABLE,
              Key: { serviceId: `${doctorId}#chat` }
            }
          },
          {
            Get: {
              TableName: CONSULTATION_SERVICES_TABLE,
              Key: { serviceId: `${doctorId}#phone` }
            }
          },
          {
            Get: {
              TableName: CONSULTATION_SERVICES_TABLE,
              Key: { serviceId: `${doctorId}#in-person` }
            }
          }
        ]
      }));

      if (servicesResult.Responses) {
        result.services = servicesResult.Responses
          .map(response => response.Item)
          .filter(item => item !== undefined);
      }

      // Get availability
      const availabilityResult = await this.doc.send(new TransactGetCommand({
        TransactItems: [
          {
            Get: {
              TableName: DOCTOR_AVAILABILITY_TABLE,
              Key: { availabilityId: `${doctorId}#recurring` }
            }
          }
        ]
      }));

      if (availabilityResult.Responses) {
        result.availability = availabilityResult.Responses
          .map(response => response.Item)
          .filter(item => item !== undefined);
      }

    } catch (error) {
      console.error('Error getting current doctor data:', error);
    }

    return result;
  }

  /**
   * Validates complete doctor data before transaction
   */
  private async validateCompleteDoctorData(doctorData: CompleteDoctorProfile): Promise<{
    isValid: boolean;
    errors: string[];
  }> {
    const errors: string[] = [];

    // Basic validation
    if (!doctorData.name || doctorData.name.trim().length === 0) {
      errors.push('Doctor name is required');
    }

    if (!doctorData.title || doctorData.title.trim().length === 0) {
      errors.push('Doctor title is required');
    }

    if (!doctorData.location || doctorData.location.trim().length === 0) {
      errors.push('Doctor location is required');
    }

    if (doctorData.rating < 0 || doctorData.rating > 5) {
      errors.push('Doctor rating must be between 0 and 5');
    }

    if (doctorData.yearsExperience < 0) {
      errors.push('Years of experience cannot be negative');
    }

    // Validate consultation services if provided
    if (doctorData.consultationServices) {
      for (const service of doctorData.consultationServices) {
        if (!['video', 'chat', 'phone', 'in-person'].includes(service.type)) {
          errors.push(`Invalid consultation service type: ${service.type}`);
        }
        
        if (service.pricePerHour < 0) {
          errors.push(`Price per hour cannot be negative for service: ${service.type}`);
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }
}