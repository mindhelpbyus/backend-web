/**
 * Test Data Seeder
 * Manages test data for local development environment
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
export interface TestDataSet {
    name: string;
    description: string;
    doctors: DoctorTestData[];
    patients?: PatientTestData[];
    appointments?: AppointmentTestData[];
}
export interface DoctorTestData {
    basicInfo: {
        doctorId: string;
        name: string;
        title: string;
        location: string;
        rating: number;
        yearsExperience: number;
        imagePath: string;
    };
    profile?: {
        doctorId: string;
        educationalQualification: string;
        specialties: string[];
        bio: string;
        profileImagePath: string;
        reviews: ReviewData[];
    };
    services?: ServiceData[];
    availability?: AvailabilityData;
}
export interface PatientTestData {
    patientId: string;
    email: string;
    firstName: string;
    lastName: string;
    dateOfBirth?: string;
    phone?: string;
}
export interface AppointmentTestData {
    appointmentId: string;
    patientId: string;
    doctorId: string;
    dateTime: string;
    status: string;
    serviceType: string;
}
export interface ReviewData {
    reviewerName: string;
    rating: number;
    comment: string;
    reviewerImagePath: string;
    date: string;
}
export interface ServiceData {
    doctorId: string;
    type: string;
    pricePerHour: number;
    displayName: string;
    description: string;
    duration: number;
    iconPath: string;
    isEnabled: boolean;
}
export interface AvailabilityData {
    doctorId: string;
    availableDays: string[];
    workStartTime: string;
    workEndTime: string;
    timezone: string;
    isRecurring: boolean;
    timeSlots: TimeSlot[];
}
export interface TimeSlot {
    startTime: string;
    endTime: string;
    isAvailable: boolean;
    date?: string;
}
export interface ValidationResult {
    valid: boolean;
    errors: string[];
    warnings: string[];
    summary: {
        totalRecords: number;
        validRecords: number;
        invalidRecords: number;
        tablesChecked: string[];
    };
}
export interface SeedResult {
    recordsCreated: number;
    tablesSeeded: string[];
    dataSetUsed: string;
}
export declare class TestDataSeeder {
    private dynamoClient;
    private tableNames;
    constructor(dynamoClient: DynamoDBClient, tableNames: any);
    seedData(type?: string): Promise<SeedResult>;
    clearAllData(): Promise<void>;
    validateData(): Promise<ValidationResult>;
    private getTestDataSet;
    private getBasicTestDataSet;
    private getComprehensiveTestDataSet;
    private getEdgeCasesTestDataSet;
    private seedDoctorBasicInfo;
    private seedDoctorProfile;
    private seedConsultationService;
    private seedDoctorAvailability;
    private seedPatient;
    private seedAppointment;
    private clearTable;
    private extractPrimaryKey;
    private scanTable;
    private validateDoctorBasicInfo;
    private validateDoctorProfile;
    private validateReferentialIntegrity;
}
