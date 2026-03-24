import { APIGatewayProxyResultV2 } from 'aws-lambda';
export interface ExtendedAPIGatewayProxyResultV2 extends Omit<APIGatewayProxyResultV2, 'body'> {
    statusCode: number;
    body: string;
    headers?: {
        [header: string]: boolean | number | string;
    };
}
export type ConsultationType = 'video' | 'chat' | 'phone' | 'in-person';
export interface ConsultationService {
    serviceId: string;
    doctorId: string;
    type: ConsultationType;
    pricePerHour: number;
    isEnabled: boolean;
    iconPath: string;
    displayName: string;
    description?: string;
    duration?: number;
    createdAt: string;
    updatedAt?: string;
}
export interface ConsultationServiceCreateRequest {
    doctorId: string;
    type: ConsultationType;
    pricePerHour: number;
    iconPath: string;
    displayName: string;
    description?: string;
    duration?: number;
}
export interface ConsultationServiceUpdateRequest {
    pricePerHour?: number;
    isEnabled?: boolean;
    iconPath?: string;
    displayName?: string;
    description?: string;
    duration?: number;
}
export interface PaginationParams {
    limit?: number;
    lastEvaluatedKey?: string;
}
export interface PaginatedResponse<T> {
    items: T[];
    lastEvaluatedKey?: string;
    count: number;
}
//# sourceMappingURL=types.d.ts.map