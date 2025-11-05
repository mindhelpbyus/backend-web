import { APIGatewayProxyResultV2 } from 'aws-lambda';

export interface ExtendedAPIGatewayProxyResultV2 extends Omit<APIGatewayProxyResultV2, 'body'> {
  statusCode: number;
  body: string;
  headers?: {
    [header: string]: boolean | number | string;
  };
}

// Shared types - copied locally to avoid path issues
export interface Review {
  reviewId: string;
  reviewerName: string;
  reviewerImagePath: string;
  rating: number;
  comment: string;
  timeAgo: string;
  createdAt: string;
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

export interface DoctorProfile {
  doctorId: string;
  educationalQualification: string;
  specialties: string[];
  bio: string;
  profileImagePath: string;
  reviews: Review[];
  createdAt: string;
  updatedAt?: string;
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

export interface TimeSlot {
  slotId: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  isBooked: boolean;
  appointmentId?: string;
}

export interface DoctorAvailability {
  availabilityId: string;
  doctorId: string;
  availableDays: string[];
  workStartTime: string;
  workEndTime: string;
  timeSlots: TimeSlot[];
  timezone?: string;
  isRecurring: boolean;
  specificDate?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CompleteDoctorProfile {
  // Basic Information
  doctorId: string;
  name: string;
  title: string;
  location: string;
  rating: number;
  yearsExperience: number;
  imagePath: string;
  gender: string;
  language: string[];
  
  // Profile Information
  educationalQualification: string;
  specialties: string[];
  bio: string;
  profileImagePath: string;
  reviews: Review[];
  
  // Consultation Services
  consultationServices: ConsultationService[];
  
  // Availability
  availability: DoctorAvailability;
  
  // Metadata
  createdAt: string;
  updatedAt?: string;
  isActive: boolean;
}

export interface LegacyDoctor {
  doctorId: string;
  email: string;
  firstName: string;
  lastName: string;
  specialization: string;
  licenseNumber: string;
  phoneNumber?: string;
  address?: string;
  bio?: string;
  experience?: number;
  education?: string[];
  certifications?: string[];
  availability?: {
    [day: string]: {
      start: string;
      end: string;
    };
  };
  rating?: number;
  reviewCount?: number;
  createdAt: string;
  updatedAt?: string;
  isActive: boolean;
}

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number; // Time to live in milliseconds
}

export interface AggregationOptions {
  includeInactiveServices?: boolean;
  includeUnavailableSlots?: boolean;
  useCache?: boolean;
  cacheTtl?: number; // Cache TTL in milliseconds
}

export interface AggregationResult<T> {
  data: T;
  cached: boolean;
  timestamp: number;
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