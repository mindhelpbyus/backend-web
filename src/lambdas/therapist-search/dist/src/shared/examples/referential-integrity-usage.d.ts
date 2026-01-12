/**
 * Usage Examples for Referential Integrity and Transaction Management
 *
 * This file demonstrates how to use the new data integrity and transaction
 * services for managing doctor data across normalized tables.
 */
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DataIntegrityService, TransactionService, DoctorOperationsService, DataConsistencyValidator } from "../index";
export declare function initializeServices(dynamoClient: DynamoDBDocumentClient): {
    integrityService: DataIntegrityService;
    transactionService: TransactionService;
    operationsService: DoctorOperationsService;
    consistencyValidator: DataConsistencyValidator;
};
export declare function createCompleteDoctorExample(operationsService: DoctorOperationsService): Promise<void>;
export declare function validateDeletionExample(integrityService: DataIntegrityService, doctorId: string): Promise<void>;
export declare function cascadeDeleteExample(operationsService: DoctorOperationsService, doctorId: string): Promise<void>;
export declare function validateConsistencyExample(consistencyValidator: DataConsistencyValidator): Promise<void>;
export declare function updateDoctorWithRollbackExample(operationsService: DoctorOperationsService, doctorId: string): Promise<void>;
export declare function checkDuplicateExample(integrityService: DataIntegrityService): Promise<void>;
export declare function validateSingleDoctorExample(consistencyValidator: DataConsistencyValidator, doctorId: string): Promise<void>;
//# sourceMappingURL=referential-integrity-usage.d.ts.map