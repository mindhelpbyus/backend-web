import { APIGatewayProxyResultV2 } from 'aws-lambda';
export interface ExtendedAPIGatewayProxyResultV2 extends Omit<APIGatewayProxyResultV2, 'body'> {
    statusCode: number;
    body: string;
    headers?: {
        [header: string]: boolean | number | string;
    };
}
export { DoctorProfile, DoctorProfileCreateRequest, DoctorProfileUpdateRequest, Review, ReviewCreateRequest, ReviewUpdateRequest } from '../../../shared/doctor-schemas';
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