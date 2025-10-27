import { APIGatewayProxyResultV2, APIGatewayProxyEventV2 } from 'aws-lambda';

export interface ExtendedAPIGatewayProxyResultV2 extends Omit<APIGatewayProxyResultV2, 'body'> {
  statusCode: number;
  body: string;
  headers?: {
    [header: string]: boolean | number | string;
  };
}

export type ConsultationType = 'video' | 'chat' | 'phone' | 'in-person';

export interface ConsultationService {
  serviceId: string;           // Primary Key (doctorId#serviceType)
  doctorId: string;            // Foreign Key to DoctorBasicInfo
  type: ConsultationType;      // Service type
  pricePerHour: number;        // Price in cents (1200 = $12.00)
  isEnabled: boolean;          // Service availability
  iconPath: string;            // public/images/videocam.svg
  displayName: string;         // Video Consultation
  description?: string;        // Optional service description
  duration?: number;           // Default duration in minutes
  createdAt: string;           // ISO timestamp
  updatedAt?: string;          // ISO timestamp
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