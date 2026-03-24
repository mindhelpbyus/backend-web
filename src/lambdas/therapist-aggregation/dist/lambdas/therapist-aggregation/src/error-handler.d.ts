import { ExtendedAPIGatewayProxyResultV2 } from './types';
export interface ApiError {
    statusCode: number;
    error: string;
    message: string;
    details?: any;
}
export declare class ErrorHandler {
    static createErrorResponse(statusCode: number, error: string, message: string, details?: any, requestId?: string): ExtendedAPIGatewayProxyResultV2;
    static handleValidationError(errors: string[], requestId?: string): ExtendedAPIGatewayProxyResultV2;
    static handleNotFoundError(resource: string, id: string, requestId?: string): ExtendedAPIGatewayProxyResultV2;
    static handleInternalError(error: Error, requestId?: string): ExtendedAPIGatewayProxyResultV2;
    static handleDynamoDBError(error: any, operation: string, requestId?: string): ExtendedAPIGatewayProxyResultV2;
    static handleCacheError(error: Error, operation: string, requestId?: string): ExtendedAPIGatewayProxyResultV2;
    static handleAggregationError(error: Error, doctorId: string, requestId?: string): ExtendedAPIGatewayProxyResultV2;
    static handleTimeoutError(operation: string, requestId?: string): ExtendedAPIGatewayProxyResultV2;
    static handleAuthenticationError(message?: string, requestId?: string): ExtendedAPIGatewayProxyResultV2;
    static handleAuthorizationError(message?: string, requestId?: string): ExtendedAPIGatewayProxyResultV2;
}
//# sourceMappingURL=error-handler.d.ts.map