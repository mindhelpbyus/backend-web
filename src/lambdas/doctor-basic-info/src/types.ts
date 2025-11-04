import { APIGatewayProxyResultV2, APIGatewayProxyEventV2 } from 'aws-lambda';

export interface ExtendedAPIGatewayProxyResultV2 extends Omit<APIGatewayProxyResultV2, 'body'> {
  statusCode: number;
  body: string;
  headers?: {
    [header: string]: boolean | number | string;
  };
}

export interface DoctorBasicInfo {
  doctorId: string;           // Primary Key
  name: string;               // Full name (Dr. Arlene McCoy)
  title: string;              // Clinical Psychologist
  location: string;           // New York, NY
  rating: number;             // 4.7
  yearsExperience: number;    // 8
  imagePath: string;          // public/images/doctor 1.png
  gender: string;             // Male, Female, Other, Prefer not to say
  language: string[];         // ['English', 'Spanish', 'French']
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