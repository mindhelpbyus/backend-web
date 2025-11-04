import { APIGatewayProxyResultV2 } from 'aws-lambda';
export interface ExtendedAPIGatewayProxyResultV2 extends Omit<APIGatewayProxyResultV2, 'body'> {
    statusCode: number;
    body: string;
    headers?: {
        [header: string]: boolean | number | string;
    };
}
export interface DoctorBasicInfo {
    doctorId: string;
    name: string;
    title: string;
    location: string;
    rating: number;
    yearsExperience: number;
    imagePath: string;
    gender: string;
    language: string[];
    createdAt: string;
    updatedAt?: string;
    isActive: boolean;
}
export interface DoctorBasicInfoCreateRequest {
    name: string;
    title: string;
    location: string;
    rating: number;
    yearsExperience: number;
    imagePath: string;
    gender: string;
    language: string[];
}
export interface DoctorBasicInfoUpdateRequest {
    name?: string;
    title?: string;
    location?: string;
    rating?: number;
    yearsExperience?: number;
    imagePath?: string;
    gender?: string;
    language?: string[];
    isActive?: boolean;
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