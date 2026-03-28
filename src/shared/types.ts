// Core entity types matching Prisma schema
// NOTE: All properties use camelCase and client/therapist/appointment terminology

export interface Client {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  role: 'client';
  gender?: string;
  dateOfBirth?: Date;
  profilePhoto?: string;
  isActive: boolean;
  organizationId?: number;
  createdAt: Date;
  updatedAt: Date;
  clientProfile?: ClientProfile;  // Uses 'clientProfile', NOT 'patientProfile'
}

// NOTE: Uses 'assignedTherapistId', NOT 'assignedDoctorId' or 'assignedProviderId'
export interface ClientProfile {
  userId: number;
  assignedTherapistId?: number;  // Foreign key uses 'therapistId' convention
  medicalHistory?: Record<string, any>;
  treatmentPlan?: Record<string, any>;
  safetyRiskLevel?: string;
  safetyRiskAssessment?: Record<string, any>;
  emergencyContact?: Record<string, any>;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  insuranceGroupNumber?: string;
  preferredSessionLength?: number;
  preferredTherapyType?: string;
  createdAt: Date;
  updatedAt: Date;
}

// NOTE: All properties use 'therapist' terminology, NOT 'doctor' or 'provider'
export interface Therapist {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  role: 'therapist';
  gender?: string;
  dateOfBirth?: Date;
  profilePhoto?: string;
  isActive: boolean;
  organizationId?: number;
  createdAt: Date;
  updatedAt: Date;
  therapistProfile?: TherapistProfile;  // Uses 'therapistProfile', NOT 'doctorProfile'
}

export interface TherapistProfile {
  userId: number;
  title?: string;
  licenseNumber?: string;
  licenseState?: string;
  licenseExpiration?: Date;
  npi?: string;
  clinicalSpecialties: string[];
  therapeuticModalities: string[];
  languagesSpoken: string[];
  sessionLengthsOffered: number[];
  acceptedInsurances: string[];
  sessionFees?: number;
  introFee?: number;
  regularFee?: number;
  bio?: string;
  yearsOfExperience?: number;
  location?: string;
  rating?: number;
  acceptingNewClients: boolean;
  weeklySchedule?: Record<string, any>;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

// NOTE: All foreign keys use 'clientId' and 'therapistId', NOT 'patientId' or 'doctorId'
export interface Appointment {
  id: number;
  organizationId?: number;
  therapistId: number;  // Foreign key uses 'therapistId', NOT 'doctorId'
  clientId?: number;    // Foreign key uses 'clientId', NOT 'patientId'
  startTime: Date;
  endTime: Date;
  type: string;
  status: string;
  consultingReason?: string;
  sessionFees?: number;
  gst?: number;
  serviceCharge?: number;
  totalFees?: number;
  paymentTransactionId?: string;
  refundTransactionId?: string;
  notes?: string;
  videoRoomUrl?: string;
  videoRoomId?: string;
  cancelledAt?: Date;
  cancelledBy?: number;
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
  therapist?: Therapist;  // Nested object uses 'therapist', NOT 'doctor'
  client?: Client;        // Nested object uses 'client', NOT 'patient'
}

// API request/response types
// NOTE: All properties follow camelCase convention for TypeScript

export interface ClientCreateRequest {
  cognitoId?: string;
  email: string;
  firstName: string;
  lastName: string;
  gender?: string;
  dateOfBirth?: string;
  profilePhoto?: string;
  organizationId?: number;
  clientProfile?: Partial<ClientProfile>;  // Uses 'clientProfile', NOT 'patientProfile'
}

export interface ClientUpdateRequest {
  firstName?: string;
  lastName?: string;
  gender?: string;
  dateOfBirth?: string;
  profilePhoto?: string;
  organizationId?: number;
  clientProfile?: Partial<ClientProfile>;
}

export interface TherapistCreateRequest {
  email: string;
  firstName: string;
  lastName: string;
  gender?: string;
  dateOfBirth?: string;
  profilePhoto?: string;
  organizationId?: number;
  therapistProfile?: Partial<TherapistProfile>;  // Uses 'therapistProfile', NOT 'doctorProfile'
}

export interface TherapistUpdateRequest {
  firstName?: string;
  lastName?: string;
  gender?: string;
  dateOfBirth?: string;
  profilePhoto?: string;
  organizationId?: number;
  therapistProfile?: Partial<TherapistProfile>;
}

// NOTE: All foreign key parameters use 'clientId' and 'therapistId'
export interface AppointmentCreateRequest {
  therapistId: number;  // Uses 'therapistId', NOT 'doctorId'
  clientId?: number;    // Uses 'clientId', NOT 'patientId'
  startTime: string;
  endTime: string;
  type: string;
  consultingReason?: string;
  sessionFees?: number;
  notes?: string;
}

export interface AppointmentUpdateRequest {
  startTime?: string;
  endTime?: string;
  type?: string;
  status?: string;
  consultingReason?: string;
  sessionFees?: number;
  notes?: string;
  videoRoomUrl?: string;
  videoRoomId?: string;
}
