import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
export interface TestDataSet {
    name: string;
    description: string;
    doctors: DoctorTestData[];
    scenarios: TestScenario[];
}
export interface DoctorTestData {
    doctorId: string;
    basicInfo: {
        name: string;
        title: string;
        location: string;
        rating: number;
        yearsExperience: number;
        imagePath: string;
    };
    profile?: {
        educationalQualification: string;
        specialties: string[];
        bio: string;
        profileImagePath: string;
        reviews: ReviewTestData[];
    };
    services?: ServiceTestData[];
    availability?: AvailabilityTestData[];
}
export interface ReviewTestData {
    reviewId: string;
    reviewerName: string;
    reviewerImagePath: string;
    rating: number;
    comment: string;
    timeAgo: string;
}
export interface ServiceTestData {
    type: 'video' | 'chat' | 'phone' | 'in-person';
    pricePerHour: number;
    isEnabled: boolean;
    iconPath: string;
    displayName: string;
    description?: string;
    duration?: number;
}
export interface AvailabilityTestData {
    availableDays: string[];
    workStartTime: string;
    workEndTime: string;
    timezone?: string;
    isRecurring: boolean;
    specificDate?: string;
}
export interface TestScenario {
    name: string;
    description: string;
    setup: () => Promise<void>;
    teardown: () => Promise<void>;
    expectedResults: {
        doctorCount: number;
        profileCount: number;
        serviceCount: number;
        availabilityCount: number;
    };
}
export declare class TestDataSeeder {
    private dynamoClient;
    private config;
    private createdDoctorIds;
    constructor(dynamoClient?: DynamoDBDocumentClient);
    /**
     * Seed data for a specific test data set
     */
    seedData(dataSet: TestDataSet): Promise<void>;
    /**
     * Seed a single doctor with all related data
     */
    private seedDoctor;
    /**
     * Clear all test data
     */
    clearAllData(): Promise<void>;
    /**
     * Clear a specific table
     */
    private clearTable;
    /**
     * Get table key schema
     */
    private getTableKeySchema;
    /**
     * Extract key from item based on table schema
     */
    private extractKey;
    /**
     * Reset to default test data
     */
    resetToDefaults(): Promise<void>;
    /**
     * Create custom test scenario
     */
    createCustomScenario(scenario: TestScenario): Promise<void>;
    /**
     * Get basic test data set
     */
    getBasicTestDataSet(): TestDataSet;
    /**
     * Get comprehensive test data set
     */
    getComprehensiveTestDataSet(): TestDataSet;
    /**
     * Get edge cases test data set
     */
    getEdgeCasesTestDataSet(): TestDataSet;
    /**
     * Get created doctor IDs
     */
    getCreatedDoctorIds(): string[];
    /**
     * Validate data integrity
     */
    validateDataIntegrity(): Promise<{
        isValid: boolean;
        errors: string[];
        warnings: string[];
    }>;
}
