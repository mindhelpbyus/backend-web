/**
 * Transaction Service for Doctor Schema Refactor
 *
 * This service provides atomic multi-table operations and transaction management
 * for doctor-related data. It ensures data consistency across normalized tables
 * and provides rollback mechanisms for failed operations.
 */
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DoctorBasicInfo, DoctorProfile, ConsultationService, DoctorAvailability, CompleteDoctorProfile } from "./doctor-schemas";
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
export declare class TransactionService {
    private doc;
    private integrityService;
    constructor(dynamoClient?: DynamoDBDocumentClient);
    /**
     * Creates a complete doctor profile atomically across all tables
     */
    createCompleteDoctor(doctorData: CompleteDoctorProfile): Promise<TransactionResult>;
    /**
     * Updates doctor data atomically across multiple tables
     */
    updateDoctorAtomic(doctorId: string, updates: {
        basicInfo?: Partial<DoctorBasicInfo>;
        profile?: Partial<DoctorProfile>;
        services?: ConsultationService[];
        availability?: DoctorAvailability;
    }): Promise<AtomicOperationResult>;
    /**
     * Creates rollback data for a given operation
     */
    createRollbackData(doctorId: string, operationType: string): Promise<RollbackData>;
    /**
     * Executes rollback using previously saved rollback data
     */
    executeRollback(rollbackData: RollbackData): Promise<AtomicOperationResult>;
    /**
     * Gets current doctor data from all tables
     */
    private getCurrentDoctorData;
    /**
     * Validates complete doctor data before transaction
     */
    private validateCompleteDoctorData;
}
//# sourceMappingURL=transaction-service.d.ts.map