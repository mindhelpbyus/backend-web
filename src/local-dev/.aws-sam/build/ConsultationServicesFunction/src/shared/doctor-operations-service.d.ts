/**
 * Doctor Operations Service
 *
 * This service provides high-level operations for complete doctor management,
 * integrating data integrity validation and transaction management.
 * It serves as the main interface for atomic doctor operations.
 */
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { RollbackData } from "./transaction-service";
import { DoctorBasicInfo, DoctorProfile, ConsultationService, DoctorAvailability } from "./doctor-schemas";
export interface DoctorOperationResult {
    success: boolean;
    doctorId?: string;
    operationId?: string;
    errors?: string[];
    warnings?: string[];
    rollbackData?: RollbackData;
}
export interface DoctorCreationRequest {
    basicInfo: {
        name: string;
        title: string;
        location: string;
        rating: number;
        yearsExperience: number;
        imagePath: string;
    };
    profile?: {
        educationalQualification: string;
        specialties: string[];
        bio: string;
        profileImagePath?: string;
    };
    services?: {
        type: 'video' | 'chat' | 'phone' | 'in-person';
        pricePerHour: number;
        iconPath: string;
        displayName: string;
        description?: string;
        duration?: number;
    }[];
    availability?: {
        availableDays: string[];
        workStartTime: string;
        workEndTime: string;
        timezone?: string;
        isRecurring: boolean;
        specificDate?: string;
    };
}
export interface DoctorUpdateRequest {
    basicInfo?: Partial<DoctorBasicInfo>;
    profile?: Partial<DoctorProfile>;
    services?: ConsultationService[];
    availability?: DoctorAvailability;
}
export declare class DoctorOperationsService {
    private integrityService;
    private transactionService;
    private doc;
    constructor(dynamoClient?: DynamoDBDocumentClient);
    /**
     * Creates a complete doctor profile with full validation and transaction support
     */
    createCompleteDoctor(request: DoctorCreationRequest): Promise<DoctorOperationResult>;
    /**
     * Updates a doctor atomically across multiple tables with rollback support
     */
    updateDoctorAtomic(doctorId: string, updates: DoctorUpdateRequest): Promise<DoctorOperationResult>;
    /**
     * Deletes a doctor with cascade operations and full validation
     */
    deleteDoctorWithCascade(doctorId: string): Promise<DoctorOperationResult>;
    /**
     * Executes rollback for a failed operation
     */
    executeRollback(rollbackData: RollbackData): Promise<DoctorOperationResult>;
    /**
     * Pre-validates doctor creation request
     */
    private preValidateCreation;
    /**
     * Validates foreign keys for update operations
     */
    private validateUpdateForeignKeys;
    /**
     * Transforms creation request to complete doctor profile
     */
    private transformRequestToProfile;
}
//# sourceMappingURL=doctor-operations-service.d.ts.map