export interface ApiErrorResponse {
    error: string;
    message: string;
    details?: any;
    timestamp: string;
    requestId?: string;
}
export declare class ErrorHandler {
    static handleValidationError(errors: string[], requestId?: string): ApiErrorResponse;
    static handleNotFoundError(resource: string, id: string, requestId?: string): ApiErrorResponse;
    static handleDuplicateError(resource: string, field: string, requestId?: string): ApiErrorResponse;
    static handleReferentialIntegrityError(doctorId: string, relatedTables: string[], requestId?: string): ApiErrorResponse;
    static handleInternalError(error: Error, requestId?: string): ApiErrorResponse;
    static handleDatabaseError(operation: string, tableName: string, error: Error, requestId?: string): ApiErrorResponse;
}
//# sourceMappingURL=error-handler.d.ts.map