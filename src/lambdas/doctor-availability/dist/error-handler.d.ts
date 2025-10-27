export interface ApiErrorResponse {
    error: string;
    message: string;
    details?: any;
    timestamp: string;
    requestId: string;
}
export declare class ErrorHandler {
    static handleValidationError(errors: string[], requestId: string): ApiErrorResponse;
    static handleNotFoundError(resourceType: string, resourceId: string, requestId: string): ApiErrorResponse;
    static handleDuplicateError(resourceType: string, field: string, requestId: string): ApiErrorResponse;
    static handleReferentialIntegrityError(resourceId: string, relatedTables: string[], requestId: string): ApiErrorResponse;
    static handleSlotNotFoundError(slotId: string, requestId: string): ApiErrorResponse;
    static handleSlotUnavailableError(slotId: string, requestId: string): ApiErrorResponse;
    static handleInternalError(error: any, requestId: string): ApiErrorResponse;
}
//# sourceMappingURL=error-handler.d.ts.map