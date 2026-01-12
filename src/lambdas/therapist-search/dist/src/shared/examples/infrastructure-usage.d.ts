/**
 * Shared Infrastructure Usage Examples
 *
 * This file demonstrates how to use the new shared infrastructure components
 * in Lambda functions for consistent configuration, error handling, logging,
 * and referential integrity validation.
 */
export declare const exampleLambdaHandler: (event: any, context: any) => Promise<any>;
export declare function exampleConfigurationUsage(): void;
export declare function exampleErrorHandling(): {
    validationResponse: {
        statusCode: number;
        body: string;
    };
    notFoundResponse: {
        statusCode: number;
        body: string;
    };
    successResponse: {
        statusCode: number;
        body: string;
    };
};
export declare function exampleReferentialIntegrity(): Promise<{
    validation: import("../referential-integrity").ValidationResult;
    duplicateCheck: import("../referential-integrity").DuplicateCheckResult;
    deletionValidation: import("../referential-integrity").DeletionValidationResult;
}>;
export declare function exampleEnhancedLogging(): void;
export declare function examplePerformanceMonitoring(): Promise<number>;
//# sourceMappingURL=infrastructure-usage.d.ts.map