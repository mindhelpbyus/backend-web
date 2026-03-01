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
    clientProfile?: ClientProfile;
}
export interface ClientProfile {
    userId: number;
    assignedTherapistId?: number;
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
    therapistProfile?: TherapistProfile;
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
export interface Appointment {
    id: number;
    organizationId?: number;
    therapistId: number;
    clientId?: number;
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
    therapist?: Therapist;
    client?: Client;
}
export interface ClientCreateRequest {
    cognitoId?: string;
    email: string;
    firstName: string;
    lastName: string;
    gender?: string;
    dateOfBirth?: string;
    profilePhoto?: string;
    organizationId?: number;
    clientProfile?: Partial<ClientProfile>;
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
    therapistProfile?: Partial<TherapistProfile>;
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
export interface AppointmentCreateRequest {
    therapistId: number;
    clientId?: number;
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
//# sourceMappingURL=types.d.ts.map