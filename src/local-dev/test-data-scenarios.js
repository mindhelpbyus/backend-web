"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TestDataSeeder = void 0;
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const logger_1 = require("../shared/logger");
const config_manager_1 = require("./config-manager");
const logger = (0, logger_1.createLogger)('test-data-scenarios');
class TestDataSeeder {
    constructor(dynamoClient) {
        this.createdDoctorIds = [];
        if (dynamoClient) {
            this.dynamoClient = dynamoClient;
        }
        else {
            const client = new client_dynamodb_1.DynamoDBClient({
                endpoint: config_manager_1.configManager.get('database.endpoint'),
                region: config_manager_1.configManager.get('database.region'),
                credentials: {
                    accessKeyId: config_manager_1.configManager.get('database.accessKeyId'),
                    secretAccessKey: config_manager_1.configManager.get('database.secretAccessKey')
                }
            });
            this.dynamoClient = lib_dynamodb_1.DynamoDBDocumentClient.from(client);
        }
        this.config = config_manager_1.configManager.loadConfig();
    }
    /**
     * Seed data for a specific test data set
     */
    async seedData(dataSet) {
        logger.info('Starting data seeding', {
            dataSetName: dataSet.name,
            doctorCount: dataSet.doctors.length
        });
        try {
            // Clear existing test data first
            await this.clearAllData();
            // Seed doctors in order to maintain referential integrity
            for (const doctorData of dataSet.doctors) {
                await this.seedDoctor(doctorData);
                this.createdDoctorIds.push(doctorData.doctorId);
            }
            logger.info('Data seeding completed successfully', {
                dataSetName: dataSet.name,
                doctorsCreated: this.createdDoctorIds.length
            });
        }
        catch (error) {
            logger.error('Data seeding failed', { dataSetName: dataSet.name }, error);
            throw error;
        }
    }
    /**
     * Seed a single doctor with all related data
     */
    async seedDoctor(doctorData) {
        const now = new Date().toISOString();
        // 1. Create basic info
        const basicInfo = {
            doctorId: doctorData.doctorId,
            ...doctorData.basicInfo,
            createdAt: now,
            isActive: true
        };
        await this.dynamoClient.send(new lib_dynamodb_1.PutCommand({
            TableName: this.config.tables.doctorBasicInfo,
            Item: basicInfo
        }));
        logger.debug('Created doctor basic info', { doctorId: doctorData.doctorId });
        // 2. Create profile if provided
        if (doctorData.profile) {
            const profile = {
                doctorId: doctorData.doctorId,
                ...doctorData.profile,
                createdAt: now
            };
            await this.dynamoClient.send(new lib_dynamodb_1.PutCommand({
                TableName: this.config.tables.doctorProfile,
                Item: profile
            }));
            logger.debug('Created doctor profile', { doctorId: doctorData.doctorId });
        }
        // 3. Create services if provided
        if (doctorData.services) {
            for (const serviceData of doctorData.services) {
                const service = {
                    serviceId: `${doctorData.doctorId}#${serviceData.type}`,
                    doctorId: doctorData.doctorId,
                    ...serviceData,
                    createdAt: now
                };
                await this.dynamoClient.send(new lib_dynamodb_1.PutCommand({
                    TableName: this.config.tables.consultationServices,
                    Item: service
                }));
                logger.debug('Created consultation service', {
                    doctorId: doctorData.doctorId,
                    serviceType: serviceData.type
                });
            }
        }
        // 4. Create availability if provided
        if (doctorData.availability) {
            for (const availabilityData of doctorData.availability) {
                const availabilityId = availabilityData.isRecurring
                    ? `${doctorData.doctorId}#recurring`
                    : `${doctorData.doctorId}#${availabilityData.specificDate}`;
                const availability = {
                    availabilityId,
                    doctorId: doctorData.doctorId,
                    ...availabilityData,
                    timeSlots: [], // Generate time slots based on work hours
                    createdAt: now
                };
                await this.dynamoClient.send(new lib_dynamodb_1.PutCommand({
                    TableName: this.config.tables.doctorAvailability,
                    Item: availability
                }));
                logger.debug('Created doctor availability', {
                    doctorId: doctorData.doctorId,
                    isRecurring: availabilityData.isRecurring
                });
            }
        }
    }
    /**
     * Clear all test data
     */
    async clearAllData() {
        logger.info('Clearing all test data');
        const tables = [
            this.config.tables.doctorBasicInfo,
            this.config.tables.doctorProfile,
            this.config.tables.consultationServices,
            this.config.tables.doctorAvailability
        ];
        for (const tableName of tables) {
            await this.clearTable(tableName);
        }
        this.createdDoctorIds = [];
        logger.info('All test data cleared');
    }
    /**
     * Clear a specific table
     */
    async clearTable(tableName) {
        try {
            const scanResult = await this.dynamoClient.send(new lib_dynamodb_1.ScanCommand({
                TableName: tableName,
                ProjectionExpression: Object.keys(this.getTableKeySchema(tableName)).join(', ')
            }));
            if (scanResult.Items && scanResult.Items.length > 0) {
                for (const item of scanResult.Items) {
                    const key = this.extractKey(item, tableName);
                    await this.dynamoClient.send(new lib_dynamodb_1.DeleteCommand({
                        TableName: tableName,
                        Key: key
                    }));
                }
                logger.debug('Cleared table', { tableName, itemsDeleted: scanResult.Items.length });
            }
        }
        catch (error) {
            logger.warn('Failed to clear table', { tableName }, error);
        }
    }
    /**
     * Get table key schema
     */
    getTableKeySchema(tableName) {
        const tableSchemas = {
            [this.config.tables.doctorBasicInfo]: { doctorId: 'S' },
            [this.config.tables.doctorProfile]: { doctorId: 'S' },
            [this.config.tables.consultationServices]: { serviceId: 'S' },
            [this.config.tables.doctorAvailability]: { availabilityId: 'S' }
        };
        return tableSchemas[tableName] || { id: 'S' };
    }
    /**
     * Extract key from item based on table schema
     */
    extractKey(item, tableName) {
        const keySchema = this.getTableKeySchema(tableName);
        const key = {};
        for (const keyName of Object.keys(keySchema)) {
            key[keyName] = item[keyName];
        }
        return key;
    }
    /**
     * Reset to default test data
     */
    async resetToDefaults() {
        const defaultDataSet = this.getBasicTestDataSet();
        await this.seedData(defaultDataSet);
    }
    /**
     * Create custom test scenario
     */
    async createCustomScenario(scenario) {
        logger.info('Creating custom test scenario', { scenarioName: scenario.name });
        try {
            await scenario.setup();
            logger.info('Custom scenario setup completed', { scenarioName: scenario.name });
        }
        catch (error) {
            logger.error('Custom scenario setup failed', { scenarioName: scenario.name }, error);
            throw error;
        }
    }
    /**
     * Get basic test data set
     */
    getBasicTestDataSet() {
        return {
            name: 'Basic Test Data',
            description: 'Basic test data set with minimal doctors for API validation',
            doctors: [
                {
                    doctorId: 'test-doctor-1',
                    basicInfo: {
                        name: 'Dr. Sarah Johnson',
                        title: 'Clinical Psychologist',
                        location: 'New York, NY',
                        rating: 4.8,
                        yearsExperience: 12,
                        imagePath: 'public/images/test-doctor-1.png'
                    },
                    profile: {
                        educationalQualification: 'PhD in Clinical Psychology, Harvard University',
                        specialties: ['Anxiety Disorders', 'Depression', 'Cognitive Behavioral Therapy'],
                        bio: 'Dr. Sarah Johnson is a licensed clinical psychologist with over 12 years of experience treating anxiety and depression.',
                        profileImagePath: 'public/images/test-profile-1.png',
                        reviews: [
                            {
                                reviewId: 'review-1',
                                reviewerName: 'John Smith',
                                reviewerImagePath: 'public/images/reviewer-1.png',
                                rating: 5,
                                comment: 'Excellent therapist, very understanding and helpful.',
                                timeAgo: '2 weeks ago'
                            }
                        ]
                    },
                    services: [
                        {
                            type: 'video',
                            pricePerHour: 15000, // $150.00
                            isEnabled: true,
                            iconPath: 'public/images/videocam.svg',
                            displayName: 'Video Consultation',
                            description: 'Secure video consultation from the comfort of your home',
                            duration: 50
                        },
                        {
                            type: 'chat',
                            pricePerHour: 8000, // $80.00
                            isEnabled: true,
                            iconPath: 'public/images/chat.svg',
                            displayName: 'Chat Consultation',
                            description: 'Text-based consultation for ongoing support',
                            duration: 30
                        }
                    ],
                    availability: [
                        {
                            availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
                            workStartTime: '09:00 AM',
                            workEndTime: '05:00 PM',
                            timezone: 'America/New_York',
                            isRecurring: true
                        }
                    ]
                },
                {
                    doctorId: 'test-doctor-2',
                    basicInfo: {
                        name: 'Dr. Michael Chen',
                        title: 'Psychiatrist',
                        location: 'San Francisco, CA',
                        rating: 4.6,
                        yearsExperience: 8,
                        imagePath: 'public/images/test-doctor-2.png'
                    },
                    profile: {
                        educationalQualification: 'MD, Stanford University School of Medicine',
                        specialties: ['ADHD', 'Bipolar Disorder', 'Medication Management'],
                        bio: 'Dr. Michael Chen specializes in psychiatric medication management and treatment of ADHD and mood disorders.',
                        profileImagePath: 'public/images/test-profile-2.png',
                        reviews: []
                    },
                    services: [
                        {
                            type: 'video',
                            pricePerHour: 20000, // $200.00
                            isEnabled: true,
                            iconPath: 'public/images/videocam.svg',
                            displayName: 'Video Consultation',
                            duration: 45
                        }
                    ],
                    availability: [
                        {
                            availableDays: ['Monday', 'Wednesday', 'Friday'],
                            workStartTime: '10:00 AM',
                            workEndTime: '04:00 PM',
                            timezone: 'America/Los_Angeles',
                            isRecurring: true
                        }
                    ]
                }
            ],
            scenarios: []
        };
    }
    /**
     * Get comprehensive test data set
     */
    getComprehensiveTestDataSet() {
        return {
            name: 'Comprehensive Test Data',
            description: 'Comprehensive test data set with various scenarios for thorough API validation',
            doctors: [
                ...this.getBasicTestDataSet().doctors,
                {
                    doctorId: 'test-doctor-3',
                    basicInfo: {
                        name: 'Dr. Emily Rodriguez',
                        title: 'Marriage and Family Therapist',
                        location: 'Austin, TX',
                        rating: 4.9,
                        yearsExperience: 15,
                        imagePath: 'public/images/test-doctor-3.png'
                    },
                    profile: {
                        educationalQualification: 'MA in Marriage and Family Therapy, University of Texas',
                        specialties: ['Couples Therapy', 'Family Counseling', 'Relationship Issues'],
                        bio: 'Dr. Emily Rodriguez has been helping couples and families for over 15 years.',
                        profileImagePath: 'public/images/test-profile-3.png',
                        reviews: [
                            {
                                reviewId: 'review-3-1',
                                reviewerName: 'Maria Garcia',
                                reviewerImagePath: 'public/images/reviewer-3-1.png',
                                rating: 5,
                                comment: 'Saved our marriage! Highly recommend.',
                                timeAgo: '1 month ago'
                            },
                            {
                                reviewId: 'review-3-2',
                                reviewerName: 'David Wilson',
                                reviewerImagePath: 'public/images/reviewer-3-2.png',
                                rating: 4,
                                comment: 'Very professional and insightful.',
                                timeAgo: '3 weeks ago'
                            }
                        ]
                    },
                    services: [
                        {
                            type: 'video',
                            pricePerHour: 18000, // $180.00
                            isEnabled: true,
                            iconPath: 'public/images/videocam.svg',
                            displayName: 'Video Consultation',
                            duration: 60
                        },
                        {
                            type: 'in-person',
                            pricePerHour: 20000, // $200.00
                            isEnabled: true,
                            iconPath: 'public/images/person.svg',
                            displayName: 'In-Person Session',
                            duration: 60
                        }
                    ],
                    availability: [
                        {
                            availableDays: ['Tuesday', 'Thursday', 'Saturday'],
                            workStartTime: '11:00 AM',
                            workEndTime: '07:00 PM',
                            timezone: 'America/Chicago',
                            isRecurring: true
                        }
                    ]
                },
                {
                    doctorId: 'test-doctor-4',
                    basicInfo: {
                        name: 'Dr. James Thompson',
                        title: 'Child Psychologist',
                        location: 'Seattle, WA',
                        rating: 4.7,
                        yearsExperience: 10,
                        imagePath: 'public/images/test-doctor-4.png'
                    }
                    // Minimal data - only basic info, no profile/services/availability
                }
            ],
            scenarios: [
                {
                    name: 'Complete Doctor Profile',
                    description: 'Test scenario with doctors having complete profiles',
                    setup: async () => {
                        // Setup logic for complete profiles
                    },
                    teardown: async () => {
                        // Cleanup logic
                    },
                    expectedResults: {
                        doctorCount: 4,
                        profileCount: 3,
                        serviceCount: 6,
                        availabilityCount: 3
                    }
                }
            ]
        };
    }
    /**
     * Get edge cases test data set
     */
    getEdgeCasesTestDataSet() {
        return {
            name: 'Edge Cases Test Data',
            description: 'Test data set with edge cases and boundary conditions',
            doctors: [
                {
                    doctorId: 'edge-doctor-1',
                    basicInfo: {
                        name: 'Dr. A', // Minimal name
                        title: 'Specialist',
                        location: 'X, Y',
                        rating: 0, // Minimum rating
                        yearsExperience: 0, // Minimum experience
                        imagePath: ''
                    }
                },
                {
                    doctorId: 'edge-doctor-2',
                    basicInfo: {
                        name: 'Dr. ' + 'X'.repeat(100), // Very long name
                        title: 'Very Long Title That Exceeds Normal Length Expectations',
                        location: 'Very Long Location Name That Tests Boundary Conditions',
                        rating: 5.0, // Maximum rating
                        yearsExperience: 50, // High experience
                        imagePath: 'public/images/very-long-path-name-that-tests-boundary-conditions.png'
                    },
                    profile: {
                        educationalQualification: 'Very long educational qualification that tests the system boundaries and ensures proper handling of extensive text content',
                        specialties: Array(20).fill(0).map((_, i) => `Specialty ${i + 1}`), // Many specialties
                        bio: 'Very long bio '.repeat(100), // Very long bio
                        profileImagePath: 'public/images/very-long-profile-path.png',
                        reviews: Array(50).fill(0).map((_, i) => ({
                            reviewId: `edge-review-${i}`,
                            reviewerName: `Reviewer ${i + 1}`,
                            reviewerImagePath: `public/images/reviewer-${i}.png`,
                            rating: Math.floor(Math.random() * 5) + 1,
                            comment: `Review comment ${i + 1}`,
                            timeAgo: `${i + 1} days ago`
                        }))
                    }
                }
            ],
            scenarios: []
        };
    }
    /**
     * Get created doctor IDs
     */
    getCreatedDoctorIds() {
        return [...this.createdDoctorIds];
    }
    /**
     * Validate data integrity
     */
    async validateDataIntegrity() {
        var _a;
        const errors = [];
        const warnings = [];
        logger.info('Validating data integrity');
        try {
            // Check referential integrity
            const basicInfoResult = await this.dynamoClient.send(new lib_dynamodb_1.ScanCommand({
                TableName: this.config.tables.doctorBasicInfo
            }));
            const doctorIds = new Set(((_a = basicInfoResult.Items) === null || _a === void 0 ? void 0 : _a.map(item => item.doctorId)) || []);
            // Check profiles reference valid doctors
            const profileResult = await this.dynamoClient.send(new lib_dynamodb_1.ScanCommand({
                TableName: this.config.tables.doctorProfile
            }));
            for (const profile of profileResult.Items || []) {
                if (!doctorIds.has(profile.doctorId)) {
                    errors.push(`Profile references non-existent doctor: ${profile.doctorId}`);
                }
            }
            // Check services reference valid doctors
            const servicesResult = await this.dynamoClient.send(new lib_dynamodb_1.ScanCommand({
                TableName: this.config.tables.consultationServices
            }));
            for (const service of servicesResult.Items || []) {
                if (!doctorIds.has(service.doctorId)) {
                    errors.push(`Service references non-existent doctor: ${service.doctorId}`);
                }
            }
            // Check availability references valid doctors
            const availabilityResult = await this.dynamoClient.send(new lib_dynamodb_1.ScanCommand({
                TableName: this.config.tables.doctorAvailability
            }));
            for (const availability of availabilityResult.Items || []) {
                if (!doctorIds.has(availability.doctorId)) {
                    errors.push(`Availability references non-existent doctor: ${availability.doctorId}`);
                }
            }
            logger.info('Data integrity validation completed', {
                errors: errors.length,
                warnings: warnings.length
            });
        }
        catch (error) {
            logger.error('Data integrity validation failed', {}, error);
            errors.push(`Validation failed: ${error}`);
        }
        return {
            isValid: errors.length === 0,
            errors,
            warnings
        };
    }
}
exports.TestDataSeeder = TestDataSeeder;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGVzdC1kYXRhLXNjZW5hcmlvcy5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInRlc3QtZGF0YS1zY2VuYXJpb3MudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBQ0EsOERBQTBEO0FBQzFELHdEQUF1RztBQUN2Ryw2Q0FBZ0Q7QUFDaEQscURBQWlEO0FBRWpELE1BQU0sTUFBTSxHQUFHLElBQUEscUJBQVksRUFBQyxxQkFBcUIsQ0FBQyxDQUFDO0FBdUVuRCxNQUFhLGNBQWM7SUFLekIsWUFBWSxZQUFxQztRQUZ6QyxxQkFBZ0IsR0FBYSxFQUFFLENBQUM7UUFHdEMsSUFBSSxZQUFZLEVBQUUsQ0FBQztZQUNqQixJQUFJLENBQUMsWUFBWSxHQUFHLFlBQVksQ0FBQztRQUNuQyxDQUFDO2FBQU0sQ0FBQztZQUNOLE1BQU0sTUFBTSxHQUFHLElBQUksZ0NBQWMsQ0FBQztnQkFDaEMsUUFBUSxFQUFFLDhCQUFhLENBQUMsR0FBRyxDQUFDLG1CQUFtQixDQUFDO2dCQUNoRCxNQUFNLEVBQUUsOEJBQWEsQ0FBQyxHQUFHLENBQUMsaUJBQWlCLENBQUM7Z0JBQzVDLFdBQVcsRUFBRTtvQkFDWCxXQUFXLEVBQUUsOEJBQWEsQ0FBQyxHQUFHLENBQUMsc0JBQXNCLENBQUM7b0JBQ3RELGVBQWUsRUFBRSw4QkFBYSxDQUFDLEdBQUcsQ0FBQywwQkFBMEIsQ0FBQztpQkFDL0Q7YUFDRixDQUFDLENBQUM7WUFDSCxJQUFJLENBQUMsWUFBWSxHQUFHLHFDQUFzQixDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsQ0FBQztRQUMxRCxDQUFDO1FBQ0QsSUFBSSxDQUFDLE1BQU0sR0FBRyw4QkFBYSxDQUFDLFVBQVUsRUFBRSxDQUFDO0lBQzNDLENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxRQUFRLENBQUMsT0FBb0I7UUFDakMsTUFBTSxDQUFDLElBQUksQ0FBQyx1QkFBdUIsRUFBRTtZQUNuQyxXQUFXLEVBQUUsT0FBTyxDQUFDLElBQUk7WUFDekIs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cG9ydCB7IER5bmFtb0RCQ2xpZW50IH0gZnJvbSAnQGF3cy1zZGsvY2xpZW50LWR5bmFtb2RiJztcbmltcG9ydCB7IER5bmFtb0RCRG9jdW1lbnRDbGllbnQsIFB1dENvbW1hbmQsIERlbGV0ZUNvbW1hbmQsIFNjYW5Db21tYW5kIH0gZnJvbSAnQGF3cy1zZGsvbGliLWR5bmFtb2RiJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgY29uZmlnTWFuYWdlciB9IGZyb20gJy4vY29uZmlnLW1hbmFnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ3Rlc3QtZGF0YS1zY2VuYXJpb3MnKTtcblxuZXhwb3J0IGludGVyZmFjZSBUZXN0RGF0YVNldCB7XG4gIG5hbWU6IHN0cmluZztcbiAgZGVzY3JpcHRpb246IHN0cmluZztcbiAgZG9jdG9yczogRG9jdG9yVGVzdERhdGFbXTtcbiAgc2NlbmFyaW9zOiBUZXN0U2NlbmFyaW9bXTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBEb2N0b3JUZXN0RGF0YSB7XG4gIGRvY3RvcklkOiBzdHJpbmc7XG4gIGJhc2ljSW5mbzoge1xuICAgIG5hbWU6IHN0cmluZztcbiAgICB0aXRsZTogc3RyaW5nO1xuICAgIGxvY2F0aW9uOiBzdHJpbmc7XG4gICAgcmF0aW5nOiBudW1iZXI7XG4gICAgeWVhcnNFeHBlcmllbmNlOiBudW1iZXI7XG4gICAgaW1hZ2VQYXRoOiBzdHJpbmc7XG4gIH07XG4gIHByb2ZpbGU/OiB7XG4gICAgZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uOiBzdHJpbmc7XG4gICAgc3BlY2lhbHRpZXM6IHN0cmluZ1tdO1xuICAgIGJpbzogc3RyaW5nO1xuICAgIHByb2ZpbGVJbWFnZVBhdGg6IHN0cmluZztcbiAgICByZXZpZXdzOiBSZXZpZXdUZXN0RGF0YVtdO1xuICB9O1xuICBzZXJ2aWNlcz86IFNlcnZpY2VUZXN0RGF0YVtdO1xuICBhdmFpbGFiaWxpdHk/OiBBdmFpbGFiaWxpdHlUZXN0RGF0YVtdO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFJldmlld1Rlc3REYXRhIHtcbiAgcmV2aWV3SWQ6IHN0cmluZztcbiAgcmV2aWV3ZXJOYW1lOiBzdHJpbmc7XG4gIHJldmlld2VySW1hZ2VQYXRoOiBzdHJpbmc7XG4gIHJhdGluZzogbnVtYmVyO1xuICBjb21tZW50OiBzdHJpbmc7XG4gIHRpbWVBZ286IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBTZXJ2aWNlVGVzdERhdGEge1xuICB0eXBlOiAndmlkZW8nIHwgJ2NoYXQnIHwgJ3Bob25lJyB8ICdpbi1wZXJzb24nO1xuICBwcmljZVBlckhvdXI6IG51bWJlcjtcbiAgaXNFbmFibGVkOiBib29sZWFuO1xuICBpY29uUGF0aDogc3RyaW5nO1xuICBkaXNwbGF5TmFtZTogc3RyaW5nO1xuICBkZXNjcmlwdGlvbj86IHN0cmluZztcbiAgZHVyYXRpb24/OiBudW1iZXI7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgQXZhaWxhYmlsaXR5VGVzdERhdGEge1xuICBhdmFpbGFibGVEYXlzOiBzdHJpbmdbXTtcbiAgd29ya1N0YXJ0VGltZTogc3RyaW5nO1xuICB3b3JrRW5kVGltZTogc3RyaW5nO1xuICB0aW1lem9uZT86IHN0cmluZztcbiAgaXNSZWN1cnJpbmc6IGJvb2xlYW47XG4gIHNwZWNpZmljRGF0ZT86IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBUZXN0U2NlbmFyaW8ge1xuICBuYW1lOiBzdHJpbmc7XG4gIGRlc2NyaXB0aW9uOiBzdHJpbmc7XG4gIHNldHVwOiAoKSA9PiBQcm9taXNlPHZvaWQ+O1xuICB0ZWFyZG93bjogKCkgPT4gUHJvbWlzZTx2b2lkPjtcbiAgZXhwZWN0ZWRSZXN1bHRzOiB7XG4gICAgZG9jdG9yQ291bnQ6IG51bWJlcjtcbiAgICBwcm9maWxlQ291bnQ6IG51bWJlcjtcbiAgICBzZXJ2aWNlQ291bnQ6IG51bWJlcjtcbiAgICBhdmFpbGFiaWxpdHlDb3VudDogbnVtYmVyO1xuICB9O1xufVxuXG5leHBvcnQgY2xhc3MgVGVzdERhdGFTZWVkZXIge1xuICBwcml2YXRlIGR5bmFtb0NsaWVudDogRHluYW1vREJEb2N1bWVudENsaWVudDtcbiAgcHJpdmF0ZSBjb25maWc6IGFueTtcbiAgcHJpdmF0ZSBjcmVhdGVkRG9jdG9ySWRzOiBzdHJpbmdbXSA9IFtdO1xuXG4gIGNvbnN0cnVjdG9yKGR5bmFtb0NsaWVudD86IER5bmFtb0RCRG9jdW1lbnRDbGllbnQpIHtcbiAgICBpZiAoZHluYW1vQ2xpZW50KSB7XG4gICAgICB0aGlzLmR5bmFtb0NsaWVudCA9IGR5bmFtb0NsaWVudDtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3QgY2xpZW50ID0gbmV3IER5bmFtb0RCQ2xpZW50KHtcbiAgICAgICAgZW5kcG9pbnQ6IGNvbmZpZ01hbmFnZXIuZ2V0KCdkYXRhYmFzZS5lbmRwb2ludCcpLFxuICAgICAgICByZWdpb246IGNvbmZpZ01hbmFnZXIuZ2V0KCdkYXRhYmFzZS5yZWdpb24nKSxcbiAgICAgICAgY3JlZGVudGlhbHM6IHtcbiAgICAgICAgICBhY2Nlc3NLZXlJZDogY29uZmlnTWFuYWdlci5nZXQoJ2RhdGFiYXNlLmFjY2Vzc0tleUlkJyksXG4gICAgICAgICAgc2VjcmV0QWNjZXNzS2V5OiBjb25maWdNYW5hZ2VyLmdldCgnZGF0YWJhc2Uuc2VjcmV0QWNjZXNzS2V5JylcbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgICB0aGlzLmR5bmFtb0NsaWVudCA9IER5bmFtb0RCRG9jdW1lbnRDbGllbnQuZnJvbShjbGllbnQpO1xuICAgIH1cbiAgICB0aGlzLmNvbmZpZyA9IGNvbmZpZ01hbmFnZXIubG9hZENvbmZpZygpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNlZWQgZGF0YSBmb3IgYSBzcGVjaWZpYyB0ZXN0IGRhdGEgc2V0XG4gICAqL1xuICBhc3luYyBzZWVkRGF0YShkYXRhU2V0OiBUZXN0RGF0YVNldCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBkYXRhIHNlZWRpbmcnLCB7IFxuICAgICAgZGF0YVNldE5hbWU6IGRhdGFTZXQubmFtZSxcbiAgICAgIGRvY3RvckNvdW50OiBkYXRhU2V0LmRvY3RvcnMubGVuZ3RoIFxuICAgIH0pO1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIENsZWFyIGV4aXN0aW5nIHRlc3QgZGF0YSBmaXJzdFxuICAgICAgYXdhaXQgdGhpcy5jbGVhckFsbERhdGEoKTtcblxuICAgICAgLy8gU2VlZCBkb2N0b3JzIGluIG9yZGVyIHRvIG1haW50YWluIHJlZmVyZW50aWFsIGludGVncml0eVxuICAgICAgZm9yIChjb25zdCBkb2N0b3JEYXRhIG9mIGRhdGFTZXQuZG9jdG9ycykge1xuICAgICAgICBhd2FpdCB0aGlzLnNlZWREb2N0b3IoZG9jdG9yRGF0YSk7XG4gICAgICAgIHRoaXMuY3JlYXRlZERvY3Rvcklkcy5wdXNoKGRvY3RvckRhdGEuZG9jdG9ySWQpO1xuICAgICAgfVxuXG4gICAgICBsb2dnZXIuaW5mbygnRGF0YSBzZWVkaW5nIGNvbXBsZXRlZCBzdWNjZXNzZnVsbHknLCB7XG4gICAgICAgIGRhdGFTZXROYW1lOiBkYXRhU2V0Lm5hbWUsXG4gICAgICAgIGRvY3RvcnNDcmVhdGVkOiB0aGlzLmNyZWF0ZWREb2N0b3JJZHMubGVuZ3RoXG4gICAgICB9KTtcblxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0RhdGEgc2VlZGluZyBmYWlsZWQnLCB7IGRhdGFTZXROYW1lOiBkYXRhU2V0Lm5hbWUgfSwgZXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNlZWQgYSBzaW5nbGUgZG9jdG9yIHdpdGggYWxsIHJlbGF0ZWQgZGF0YVxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBzZWVkRG9jdG9yKGRvY3RvckRhdGE6IERvY3RvclRlc3REYXRhKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3Qgbm93ID0gbmV3IERhdGUoKS50b0lTT1N0cmluZygpO1xuXG4gICAgLy8gMS4gQ3JlYXRlIGJhc2ljIGluZm9cbiAgICBjb25zdCBiYXNpY0luZm8gPSB7XG4gICAgICBkb2N0b3JJZDogZG9jdG9yRGF0YS5kb2N0b3JJZCxcbiAgICAgIC4uLmRvY3RvckRhdGEuYmFzaWNJbmZvLFxuICAgICAgY3JlYXRlZEF0OiBub3csXG4gICAgICBpc0FjdGl2ZTogdHJ1ZVxuICAgIH07XG5cbiAgICBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKG5ldyBQdXRDb21tYW5kKHtcbiAgICAgIFRhYmxlTmFtZTogdGhpcy5jb25maWcudGFibGVzLmRvY3RvckJhc2ljSW5mbyxcbiAgICAgIEl0ZW06IGJhc2ljSW5mb1xuICAgIH0pKTtcblxuICAgIGxvZ2dlci5kZWJ1ZygnQ3JlYXRlZCBkb2N0b3IgYmFzaWMgaW5mbycsIHsgZG9jdG9ySWQ6IGRvY3RvckRhdGEuZG9jdG9ySWQgfSk7XG5cbiAgICAvLyAyLiBDcmVhdGUgcHJvZmlsZSBpZiBwcm92aWRlZFxuICAgIGlmIChkb2N0b3JEYXRhLnByb2ZpbGUpIHtcbiAgICAgIGNvbnN0IHByb2ZpbGUgPSB7XG4gICAgICAgIGRvY3RvcklkOiBkb2N0b3JEYXRhLmRvY3RvcklkLFxuICAgICAgICAuLi5kb2N0b3JEYXRhLnByb2ZpbGUsXG4gICAgICAgIGNyZWF0ZWRBdDogbm93XG4gICAgICB9O1xuXG4gICAgICBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKG5ldyBQdXRDb21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiB0aGlzLmNvbmZpZy50YWJsZXMuZG9jdG9yUHJvZmlsZSxcbiAgICAgICAgSXRlbTogcHJvZmlsZVxuICAgICAgfSkpO1xuXG4gICAgICBsb2dnZXIuZGVidWcoJ0NyZWF0ZWQgZG9jdG9yIHByb2ZpbGUnLCB7IGRvY3RvcklkOiBkb2N0b3JEYXRhLmRvY3RvcklkIH0pO1xuICAgIH1cblxuICAgIC8vIDMuIENyZWF0ZSBzZXJ2aWNlcyBpZiBwcm92aWRlZFxuICAgIGlmIChkb2N0b3JEYXRhLnNlcnZpY2VzKSB7XG4gICAgICBmb3IgKGNvbnN0IHNlcnZpY2VEYXRhIG9mIGRvY3RvckRhdGEuc2VydmljZXMpIHtcbiAgICAgICAgY29uc3Qgc2VydmljZSA9IHtcbiAgICAgICAgICBzZXJ2aWNlSWQ6IGAke2RvY3RvckRhdGEuZG9jdG9ySWR9IyR7c2VydmljZURhdGEudHlwZX1gLFxuICAgICAgICAgIGRvY3RvcklkOiBkb2N0b3JEYXRhLmRvY3RvcklkLFxuICAgICAgICAgIC4uLnNlcnZpY2VEYXRhLFxuICAgICAgICAgIGNyZWF0ZWRBdDogbm93XG4gICAgICAgIH07XG5cbiAgICAgICAgYXdhaXQgdGhpcy5keW5hbW9DbGllbnQuc2VuZChuZXcgUHV0Q29tbWFuZCh7XG4gICAgICAgICAgVGFibGVOYW1lOiB0aGlzLmNvbmZpZy50YWJsZXMuY29uc3VsdGF0aW9uU2VydmljZXMsXG4gICAgICAgICAgSXRlbTogc2VydmljZVxuICAgICAgICB9KSk7XG5cbiAgICAgICAgbG9nZ2VyLmRlYnVnKCdDcmVhdGVkIGNvbnN1bHRhdGlvbiBzZXJ2aWNlJywgeyBcbiAgICAgICAgICBkb2N0b3JJZDogZG9jdG9yRGF0YS5kb2N0b3JJZCxcbiAgICAgICAgICBzZXJ2aWNlVHlwZTogc2VydmljZURhdGEudHlwZSBcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gNC4gQ3JlYXRlIGF2YWlsYWJpbGl0eSBpZiBwcm92aWRlZFxuICAgIGlmIChkb2N0b3JEYXRhLmF2YWlsYWJpbGl0eSkge1xuICAgICAgZm9yIChjb25zdCBhdmFpbGFiaWxpdHlEYXRhIG9mIGRvY3RvckRhdGEuYXZhaWxhYmlsaXR5KSB7XG4gICAgICAgIGNvbnN0IGF2YWlsYWJpbGl0eUlkID0gYXZhaWxhYmlsaXR5RGF0YS5pc1JlY3VycmluZyBcbiAgICAgICAgICA/IGAke2RvY3RvckRhdGEuZG9jdG9ySWR9I3JlY3VycmluZ2BcbiAgICAgICAgICA6IGAke2RvY3RvckRhdGEuZG9jdG9ySWR9IyR7YXZhaWxhYmlsaXR5RGF0YS5zcGVjaWZpY0RhdGV9YDtcblxuICAgICAgICBjb25zdCBhdmFpbGFiaWxpdHkgPSB7XG4gICAgICAgICAgYXZhaWxhYmlsaXR5SWQsXG4gICAgICAgICAgZG9jdG9ySWQ6IGRvY3RvckRhdGEuZG9jdG9ySWQsXG4gICAgICAgICAgLi4uYXZhaWxhYmlsaXR5RGF0YSxcbiAgICAgICAgICB0aW1lU2xvdHM6IFtdLCAvLyBHZW5lcmF0ZSB0aW1lIHNsb3RzIGJhc2VkIG9uIHdvcmsgaG91cnNcbiAgICAgICAgICBjcmVhdGVkQXQ6IG5vd1xuICAgICAgICB9O1xuXG4gICAgICAgIGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQobmV3IFB1dENvbW1hbmQoe1xuICAgICAgICAgIFRhYmxlTmFtZTogdGhpcy5jb25maWcudGFibGVzLmRvY3RvckF2YWlsYWJpbGl0eSxcbiAgICAgICAgICBJdGVtOiBhdmFpbGFiaWxpdHlcbiAgICAgICAgfSkpO1xuXG4gICAgICAgIGxvZ2dlci5kZWJ1ZygnQ3JlYXRlZCBkb2N0b3IgYXZhaWxhYmlsaXR5JywgeyBcbiAgICAgICAgICBkb2N0b3JJZDogZG9jdG9yRGF0YS5kb2N0b3JJZCxcbiAgICAgICAgICBpc1JlY3VycmluZzogYXZhaWxhYmlsaXR5RGF0YS5pc1JlY3VycmluZyBcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENsZWFyIGFsbCB0ZXN0IGRhdGFcbiAgICovXG4gIGFzeW5jIGNsZWFyQWxsRGF0YSgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBsb2dnZXIuaW5mbygnQ2xlYXJpbmcgYWxsIHRlc3QgZGF0YScpO1xuXG4gICAgY29uc3QgdGFibGVzID0gW1xuICAgICAgdGhpcy5jb25maWcudGFibGVzLmRvY3RvckJhc2ljSW5mbyxcbiAgICAgIHRoaXMuY29uZmlnLnRhYmxlcy5kb2N0b3JQcm9maWxlLFxuICAgICAgdGhpcy5jb25maWcudGFibGVzLmNvbnN1bHRhdGlvblNlcnZpY2VzLFxuICAgICAgdGhpcy5jb25maWcudGFibGVzLmRvY3RvckF2YWlsYWJpbGl0eVxuICAgIF07XG5cbiAgICBmb3IgKGNvbnN0IHRhYmxlTmFtZSBvZiB0YWJsZXMpIHtcbiAgICAgIGF3YWl0IHRoaXMuY2xlYXJUYWJsZSh0YWJsZU5hbWUpO1xuICAgIH1cblxuICAgIHRoaXMuY3JlYXRlZERvY3RvcklkcyA9IFtdO1xuICAgIGxvZ2dlci5pbmZvKCdBbGwgdGVzdCBkYXRhIGNsZWFyZWQnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhciBhIHNwZWNpZmljIHRhYmxlXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIGNsZWFyVGFibGUodGFibGVOYW1lOiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3Qgc2NhblJlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQobmV3IFNjYW5Db21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiB0YWJsZU5hbWUsXG4gICAgICAgIFByb2plY3Rpb25FeHByZXNzaW9uOiBPYmplY3Qua2V5cyh0aGlzLmdldFRhYmxlS2V5U2NoZW1hKHRhYmxlTmFtZSkpLmpvaW4oJywgJylcbiAgICAgIH0pKTtcblxuICAgICAgaWYgKHNjYW5SZXN1bHQuSXRlbXMgJiYgc2NhblJlc3VsdC5JdGVtcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGZvciAoY29uc3QgaXRlbSBvZiBzY2FuUmVzdWx0Lkl0ZW1zKSB7XG4gICAgICAgICAgY29uc3Qga2V5ID0gdGhpcy5leHRyYWN0S2V5KGl0ZW0sIHRhYmxlTmFtZSk7XG4gICAgICAgICAgYXdhaXQgdGhpcy5keW5hbW9DbGllbnQuc2VuZChuZXcgRGVsZXRlQ29tbWFuZCh7XG4gICAgICAgICAgICBUYWJsZU5hbWU6IHRhYmxlTmFtZSxcbiAgICAgICAgICAgIEtleToga2V5XG4gICAgICAgICAgfSkpO1xuICAgICAgICB9XG4gICAgICAgIGxvZ2dlci5kZWJ1ZygnQ2xlYXJlZCB0YWJsZScsIHsgdGFibGVOYW1lLCBpdGVtc0RlbGV0ZWQ6IHNjYW5SZXN1bHQuSXRlbXMubGVuZ3RoIH0pO1xuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIud2FybignRmFpbGVkIHRvIGNsZWFyIHRhYmxlJywgeyB0YWJsZU5hbWUgfSwgZXJyb3IpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgdGFibGUga2V5IHNjaGVtYVxuICAgKi9cbiAgcHJpdmF0ZSBnZXRUYWJsZUtleVNjaGVtYSh0YWJsZU5hbWU6IHN0cmluZyk6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4ge1xuICAgIGNvbnN0IHRhYmxlU2NoZW1hczogUmVjb3JkPHN0cmluZywgUmVjb3JkPHN0cmluZywgc3RyaW5nPj4gPSB7XG4gICAgICBbdGhpcy5jb25maWcudGFibGVzLmRvY3RvckJhc2ljSW5mb106IHsgZG9jdG9ySWQ6ICdTJyB9LFxuICAgICAgW3RoaXMuY29uZmlnLnRhYmxlcy5kb2N0b3JQcm9maWxlXTogeyBkb2N0b3JJZDogJ1MnIH0sXG4gICAgICBbdGhpcy5jb25maWcudGFibGVzLmNvbnN1bHRhdGlvblNlcnZpY2VzXTogeyBzZXJ2aWNlSWQ6ICdTJyB9LFxuICAgICAgW3RoaXMuY29uZmlnLnRhYmxlcy5kb2N0b3JBdmFpbGFiaWxpdHldOiB7IGF2YWlsYWJpbGl0eUlkOiAnUycgfVxuICAgIH07XG5cbiAgICByZXR1cm4gdGFibGVTY2hlbWFzW3RhYmxlTmFtZV0gfHwgeyBpZDogJ1MnIH07XG4gIH1cblxuICAvKipcbiAgICogRXh0cmFjdCBrZXkgZnJvbSBpdGVtIGJhc2VkIG9uIHRhYmxlIHNjaGVtYVxuICAgKi9cbiAgcHJpdmF0ZSBleHRyYWN0S2V5KGl0ZW06IGFueSwgdGFibGVOYW1lOiBzdHJpbmcpOiBSZWNvcmQ8c3RyaW5nLCBhbnk+IHtcbiAgICBjb25zdCBrZXlTY2hlbWEgPSB0aGlzLmdldFRhYmxlS2V5U2NoZW1hKHRhYmxlTmFtZSk7XG4gICAgY29uc3Qga2V5OiBSZWNvcmQ8c3RyaW5nLCBhbnk+ID0ge307XG5cbiAgICBmb3IgKGNvbnN0IGtleU5hbWUgb2YgT2JqZWN0LmtleXMoa2V5U2NoZW1hKSkge1xuICAgICAga2V5W2tleU5hbWVdID0gaXRlbVtrZXlOYW1lXTtcbiAgICB9XG5cbiAgICByZXR1cm4ga2V5O1xuICB9XG5cbiAgLyoqXG4gICAqIFJlc2V0IHRvIGRlZmF1bHQgdGVzdCBkYXRhXG4gICAqL1xuICBhc3luYyByZXNldFRvRGVmYXVsdHMoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgZGVmYXVsdERhdGFTZXQgPSB0aGlzLmdldEJhc2ljVGVzdERhdGFTZXQoKTtcbiAgICBhd2FpdCB0aGlzLnNlZWREYXRhKGRlZmF1bHREYXRhU2V0KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGUgY3VzdG9tIHRlc3Qgc2NlbmFyaW9cbiAgICovXG4gIGFzeW5jIGNyZWF0ZUN1c3RvbVNjZW5hcmlvKHNjZW5hcmlvOiBUZXN0U2NlbmFyaW8pOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBsb2dnZXIuaW5mbygnQ3JlYXRpbmcgY3VzdG9tIHRlc3Qgc2NlbmFyaW8nLCB7IHNjZW5hcmlvTmFtZTogc2NlbmFyaW8ubmFtZSB9KTtcblxuICAgIHRyeSB7XG4gICAgICBhd2FpdCBzY2VuYXJpby5zZXR1cCgpO1xuICAgICAgbG9nZ2VyLmluZm8oJ0N1c3RvbSBzY2VuYXJpbyBzZXR1cCBjb21wbGV0ZWQnLCB7IHNjZW5hcmlvTmFtZTogc2NlbmFyaW8ubmFtZSB9KTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdDdXN0b20gc2NlbmFyaW8gc2V0dXAgZmFpbGVkJywgeyBzY2VuYXJpb05hbWU6IHNjZW5hcmlvLm5hbWUgfSwgZXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCBiYXNpYyB0ZXN0IGRhdGEgc2V0XG4gICAqL1xuICBnZXRCYXNpY1Rlc3REYXRhU2V0KCk6IFRlc3REYXRhU2V0IHtcbiAgICByZXR1cm4ge1xuICAgICAgbmFtZTogJ0Jhc2ljIFRlc3QgRGF0YScsXG4gICAgICBkZXNjcmlwdGlvbjogJ0Jhc2ljIHRlc3QgZGF0YSBzZXQgd2l0aCBtaW5pbWFsIGRvY3RvcnMgZm9yIEFQSSB2YWxpZGF0aW9uJyxcbiAgICAgIGRvY3RvcnM6IFtcbiAgICAgICAge1xuICAgICAgICAgIGRvY3RvcklkOiAndGVzdC1kb2N0b3ItMScsXG4gICAgICAgICAgYmFzaWNJbmZvOiB7XG4gICAgICAgICAgICBuYW1lOiAnRHIuIFNhcmFoIEpvaG5zb24nLFxuICAgICAgICAgICAgdGl0bGU6ICdDbGluaWNhbCBQc3ljaG9sb2dpc3QnLFxuICAgICAgICAgICAgbG9jYXRpb246ICdOZXcgWW9yaywgTlknLFxuICAgICAgICAgICAgcmF0aW5nOiA0LjgsXG4gICAgICAgICAgICB5ZWFyc0V4cGVyaWVuY2U6IDEyLFxuICAgICAgICAgICAgaW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy90ZXN0LWRvY3Rvci0xLnBuZydcbiAgICAgICAgICB9LFxuICAgICAgICAgIHByb2ZpbGU6IHtcbiAgICAgICAgICAgIGVkdWNhdGlvbmFsUXVhbGlmaWNhdGlvbjogJ1BoRCBpbiBDbGluaWNhbCBQc3ljaG9sb2d5LCBIYXJ2YXJkIFVuaXZlcnNpdHknLFxuICAgICAgICAgICAgc3BlY2lhbHRpZXM6IFsnQW54aWV0eSBEaXNvcmRlcnMnLCAnRGVwcmVzc2lvbicsICdDb2duaXRpdmUgQmVoYXZpb3JhbCBUaGVyYXB5J10sXG4gICAgICAgICAgICBiaW86ICdEci4gU2FyYWggSm9obnNvbiBpcyBhIGxpY2Vuc2VkIGNsaW5pY2FsIHBzeWNob2xvZ2lzdCB3aXRoIG92ZXIgMTIgeWVhcnMgb2YgZXhwZXJpZW5jZSB0cmVhdGluZyBhbnhpZXR5IGFuZCBkZXByZXNzaW9uLicsXG4gICAgICAgICAgICBwcm9maWxlSW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy90ZXN0LXByb2ZpbGUtMS5wbmcnLFxuICAgICAgICAgICAgcmV2aWV3czogW1xuICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgcmV2aWV3SWQ6ICdyZXZpZXctMScsXG4gICAgICAgICAgICAgICAgcmV2aWV3ZXJOYW1lOiAnSm9obiBTbWl0aCcsXG4gICAgICAgICAgICAgICAgcmV2aWV3ZXJJbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL3Jldmlld2VyLTEucG5nJyxcbiAgICAgICAgICAgICAgICByYXRpbmc6IDUsXG4gICAgICAgICAgICAgICAgY29tbWVudDogJ0V4Y2VsbGVudCB0aGVyYXBpc3QsIHZlcnkgdW5kZXJzdGFuZGluZyBhbmQgaGVscGZ1bC4nLFxuICAgICAgICAgICAgICAgIHRpbWVBZ286ICcyIHdlZWtzIGFnbydcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXVxuICAgICAgICAgIH0sXG4gICAgICAgICAgc2VydmljZXM6IFtcbiAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgdHlwZTogJ3ZpZGVvJyxcbiAgICAgICAgICAgICAgcHJpY2VQZXJIb3VyOiAxNTAwMCwgLy8gJDE1MC4wMFxuICAgICAgICAgICAgICBpc0VuYWJsZWQ6IHRydWUsXG4gICAgICAgICAgICAgIGljb25QYXRoOiAncHVibGljL2ltYWdlcy92aWRlb2NhbS5zdmcnLFxuICAgICAgICAgICAgICBkaXNwbGF5TmFtZTogJ1ZpZGVvIENvbnN1bHRhdGlvbicsXG4gICAgICAgICAgICAgIGRlc2NyaXB0aW9uOiAnU2VjdXJlIHZpZGVvIGNvbnN1bHRhdGlvbiBmcm9tIHRoZSBjb21mb3J0IG9mIHlvdXIgaG9tZScsXG4gICAgICAgICAgICAgIGR1cmF0aW9uOiA1MFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgdHlwZTogJ2NoYXQnLFxuICAgICAgICAgICAgICBwcmljZVBlckhvdXI6IDgwMDAsIC8vICQ4MC4wMFxuICAgICAgICAgICAgICBpc0VuYWJsZWQ6IHRydWUsXG4gICAgICAgICAgICAgIGljb25QYXRoOiAncHVibGljL2ltYWdlcy9jaGF0LnN2ZycsXG4gICAgICAgICAgICAgIGRpc3BsYXlOYW1lOiAnQ2hhdCBDb25zdWx0YXRpb24nLFxuICAgICAgICAgICAgICBkZXNjcmlwdGlvbjogJ1RleHQtYmFzZWQgY29uc3VsdGF0aW9uIGZvciBvbmdvaW5nIHN1cHBvcnQnLFxuICAgICAgICAgICAgICBkdXJhdGlvbjogMzBcbiAgICAgICAgICAgIH1cbiAgICAgICAgICBdLFxuICAgICAgICAgIGF2YWlsYWJpbGl0eTogW1xuICAgICAgICAgICAge1xuICAgICAgICAgICAgICBhdmFpbGFibGVEYXlzOiBbJ01vbmRheScsICdUdWVzZGF5JywgJ1dlZG5lc2RheScsICdUaHVyc2RheScsICdGcmlkYXknXSxcbiAgICAgICAgICAgICAgd29ya1N0YXJ0VGltZTogJzA5OjAwIEFNJyxcbiAgICAgICAgICAgICAgd29ya0VuZFRpbWU6ICcwNTowMCBQTScsXG4gICAgICAgICAgICAgIHRpbWV6b25lOiAnQW1lcmljYS9OZXdfWW9yaycsXG4gICAgICAgICAgICAgIGlzUmVjdXJyaW5nOiB0cnVlXG4gICAgICAgICAgICB9XG4gICAgICAgICAgXVxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgZG9jdG9ySWQ6ICd0ZXN0LWRvY3Rvci0yJyxcbiAgICAgICAgICBiYXNpY0luZm86IHtcbiAgICAgICAgICAgIG5hbWU6ICdEci4gTWljaGFlbCBDaGVuJyxcbiAgICAgICAgICAgIHRpdGxlOiAnUHN5Y2hpYXRyaXN0JyxcbiAgICAgICAgICAgIGxvY2F0aW9uOiAnU2FuIEZyYW5jaXNjbywgQ0EnLFxuICAgICAgICAgICAgcmF0aW5nOiA0LjYsXG4gICAgICAgICAgICB5ZWFyc0V4cGVyaWVuY2U6IDgsXG4gICAgICAgICAgICBpbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL3Rlc3QtZG9jdG9yLTIucG5nJ1xuICAgICAgICAgIH0sXG4gICAgICAgICAgcHJvZmlsZToge1xuICAgICAgICAgICAgZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uOiAnTUQsIFN0YW5mb3JkIFVuaXZlcnNpdHkgU2Nob29sIG9mIE1lZGljaW5lJyxcbiAgICAgICAgICAgIHNwZWNpYWx0aWVzOiBbJ0FESEQnLCAnQmlwb2xhciBEaXNvcmRlcicsICdNZWRpY2F0aW9uIE1hbmFnZW1lbnQnXSxcbiAgICAgICAgICAgIGJpbzogJ0RyLiBNaWNoYWVsIENoZW4gc3BlY2lhbGl6ZXMgaW4gcHN5Y2hpYXRyaWMgbWVkaWNhdGlvbiBtYW5hZ2VtZW50IGFuZCB0cmVhdG1lbnQgb2YgQURIRCBhbmQgbW9vZCBkaXNvcmRlcnMuJyxcbiAgICAgICAgICAgIHByb2ZpbGVJbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL3Rlc3QtcHJvZmlsZS0yLnBuZycsXG4gICAgICAgICAgICByZXZpZXdzOiBbXVxuICAgICAgICAgIH0sXG4gICAgICAgICAgc2VydmljZXM6IFtcbiAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgdHlwZTogJ3ZpZGVvJyxcbiAgICAgICAgICAgICAgcHJpY2VQZXJIb3VyOiAyMDAwMCwgLy8gJDIwMC4wMFxuICAgICAgICAgICAgICBpc0VuYWJsZWQ6IHRydWUsXG4gICAgICAgICAgICAgIGljb25QYXRoOiAncHVibGljL2ltYWdlcy92aWRlb2NhbS5zdmcnLFxuICAgICAgICAgICAgICBkaXNwbGF5TmFtZTogJ1ZpZGVvIENvbnN1bHRhdGlvbicsXG4gICAgICAgICAgICAgIGR1cmF0aW9uOiA0NVxuICAgICAgICAgICAgfVxuICAgICAgICAgIF0sXG4gICAgICAgICAgYXZhaWxhYmlsaXR5OiBbXG4gICAgICAgICAgICB7XG4gICAgICAgICAgICAgIGF2YWlsYWJsZURheXM6IFsnTW9uZGF5JywgJ1dlZG5lc2RheScsICdGcmlkYXknXSxcbiAgICAgICAgICAgICAgd29ya1N0YXJ0VGltZTogJzEwOjAwIEFNJyxcbiAgICAgICAgICAgICAgd29ya0VuZFRpbWU6ICcwNDowMCBQTScsXG4gICAgICAgICAgICAgIHRpbWV6b25lOiAnQW1lcmljYS9Mb3NfQW5nZWxlcycsXG4gICAgICAgICAgICAgIGlzUmVjdXJyaW5nOiB0cnVlXG4gICAgICAgICAgICB9XG4gICAgICAgICAgXVxuICAgICAgICB9XG4gICAgICBdLFxuICAgICAgc2NlbmFyaW9zOiBbXVxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogR2V0IGNvbXByZWhlbnNpdmUgdGVzdCBkYXRhIHNldFxuICAgKi9cbiAgZ2V0Q29tcHJlaGVuc2l2ZVRlc3REYXRhU2V0KCk6IFRlc3REYXRhU2V0IHtcbiAgICByZXR1cm4ge1xuICAgICAgbmFtZTogJ0NvbXByZWhlbnNpdmUgVGVzdCBEYXRhJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnQ29tcHJlaGVuc2l2ZSB0ZXN0IGRhdGEgc2V0IHdpdGggdmFyaW91cyBzY2VuYXJpb3MgZm9yIHRob3JvdWdoIEFQSSB2YWxpZGF0aW9uJyxcbiAgICAgIGRvY3RvcnM6IFtcbiAgICAgICAgLi4udGhpcy5nZXRCYXNpY1Rlc3REYXRhU2V0KCkuZG9jdG9ycyxcbiAgICAgICAge1xuICAgICAgICAgIGRvY3RvcklkOiAndGVzdC1kb2N0b3ItMycsXG4gICAgICAgICAgYmFzaWNJbmZvOiB7XG4gICAgICAgICAgICBuYW1lOiAnRHIuIEVtaWx5IFJvZHJpZ3VleicsXG4gICAgICAgICAgICB0aXRsZTogJ01hcnJpYWdlIGFuZCBGYW1pbHkgVGhlcmFwaXN0JyxcbiAgICAgICAgICAgIGxvY2F0aW9uOiAnQXVzdGluLCBUWCcsXG4gICAgICAgICAgICByYXRpbmc6IDQuOSxcbiAgICAgICAgICAgIHllYXJzRXhwZXJpZW5jZTogMTUsXG4gICAgICAgICAgICBpbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL3Rlc3QtZG9jdG9yLTMucG5nJ1xuICAgICAgICAgIH0sXG4gICAgICAgICAgcHJvZmlsZToge1xuICAgICAgICAgICAgZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uOiAnTUEgaW4gTWFycmlhZ2UgYW5kIEZhbWlseSBUaGVyYXB5LCBVbml2ZXJzaXR5IG9mIFRleGFzJyxcbiAgICAgICAgICAgIHNwZWNpYWx0aWVzOiBbJ0NvdXBsZXMgVGhlcmFweScsICdGYW1pbHkgQ291bnNlbGluZycsICdSZWxhdGlvbnNoaXAgSXNzdWVzJ10sXG4gICAgICAgICAgICBiaW86ICdEci4gRW1pbHkgUm9kcmlndWV6IGhhcyBiZWVuIGhlbHBpbmcgY291cGxlcyBhbmQgZmFtaWxpZXMgZm9yIG92ZXIgMTUgeWVhcnMuJyxcbiAgICAgICAgICAgIHByb2ZpbGVJbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL3Rlc3QtcHJvZmlsZS0zLnBuZycsXG4gICAgICAgICAgICByZXZpZXdzOiBbXG4gICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICByZXZpZXdJZDogJ3Jldmlldy0zLTEnLFxuICAgICAgICAgICAgICAgIHJldmlld2VyTmFtZTogJ01hcmlhIEdhcmNpYScsXG4gICAgICAgICAgICAgICAgcmV2aWV3ZXJJbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL3Jldmlld2VyLTMtMS5wbmcnLFxuICAgICAgICAgICAgICAgIHJhdGluZzogNSxcbiAgICAgICAgICAgICAgICBjb21tZW50OiAnU2F2ZWQgb3VyIG1hcnJpYWdlISBIaWdobHkgcmVjb21tZW5kLicsXG4gICAgICAgICAgICAgICAgdGltZUFnbzogJzEgbW9udGggYWdvJ1xuICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgcmV2aWV3SWQ6ICdyZXZpZXctMy0yJyxcbiAgICAgICAgICAgICAgICByZXZpZXdlck5hbWU6ICdEYXZpZCBXaWxzb24nLFxuICAgICAgICAgICAgICAgIHJldmlld2VySW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy9yZXZpZXdlci0zLTIucG5nJyxcbiAgICAgICAgICAgICAgICByYXRpbmc6IDQsXG4gICAgICAgICAgICAgICAgY29tbWVudDogJ1ZlcnkgcHJvZmVzc2lvbmFsIGFuZCBpbnNpZ2h0ZnVsLicsXG4gICAgICAgICAgICAgICAgdGltZUFnbzogJzMgd2Vla3MgYWdvJ1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzZXJ2aWNlczogW1xuICAgICAgICAgICAge1xuICAgICAgICAgICAgICB0eXBlOiAndmlkZW8nLFxuICAgICAgICAgICAgICBwcmljZVBlckhvdXI6IDE4MDAwLCAvLyAkMTgwLjAwXG4gICAgICAgICAgICAgIGlzRW5hYmxlZDogdHJ1ZSxcbiAgICAgICAgICAgICAgaWNvblBhdGg6ICdwdWJsaWMvaW1hZ2VzL3ZpZGVvY2FtLnN2ZycsXG4gICAgICAgICAgICAgIGRpc3BsYXlOYW1lOiAnVmlkZW8gQ29uc3VsdGF0aW9uJyxcbiAgICAgICAgICAgICAgZHVyYXRpb246IDYwXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAge1xuICAgICAgICAgICAgICB0eXBlOiAnaW4tcGVyc29uJyxcbiAgICAgICAgICAgICAgcHJpY2VQZXJIb3VyOiAyMDAwMCwgLy8gJDIwMC4wMFxuICAgICAgICAgICAgICBpc0VuYWJsZWQ6IHRydWUsXG4gICAgICAgICAgICAgIGljb25QYXRoOiAncHVibGljL2ltYWdlcy9wZXJzb24uc3ZnJyxcbiAgICAgICAgICAgICAgZGlzcGxheU5hbWU6ICdJbi1QZXJzb24gU2Vzc2lvbicsXG4gICAgICAgICAgICAgIGR1cmF0aW9uOiA2MFxuICAgICAgICAgICAgfVxuICAgICAgICAgIF0sXG4gICAgICAgICAgYXZhaWxhYmlsaXR5OiBbXG4gICAgICAgICAgICB7XG4gICAgICAgICAgICAgIGF2YWlsYWJsZURheXM6IFsnVHVlc2RheScsICdUaHVyc2RheScsICdTYXR1cmRheSddLFxuICAgICAgICAgICAgICB3b3JrU3RhcnRUaW1lOiAnMTE6MDAgQU0nLFxuICAgICAgICAgICAgICB3b3JrRW5kVGltZTogJzA3OjAwIFBNJyxcbiAgICAgICAgICAgICAgdGltZXpvbmU6ICdBbWVyaWNhL0NoaWNhZ28nLFxuICAgICAgICAgICAgICBpc1JlY3VycmluZzogdHJ1ZVxuICAgICAgICAgICAgfVxuICAgICAgICAgIF1cbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIGRvY3RvcklkOiAndGVzdC1kb2N0b3ItNCcsXG4gICAgICAgICAgYmFzaWNJbmZvOiB7XG4gICAgICAgICAgICBuYW1lOiAnRHIuIEphbWVzIFRob21wc29uJyxcbiAgICAgICAgICAgIHRpdGxlOiAnQ2hpbGQgUHN5Y2hvbG9naXN0JyxcbiAgICAgICAgICAgIGxvY2F0aW9uOiAnU2VhdHRsZSwgV0EnLFxuICAgICAgICAgICAgcmF0aW5nOiA0LjcsXG4gICAgICAgICAgICB5ZWFyc0V4cGVyaWVuY2U6IDEwLFxuICAgICAgICAgICAgaW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy90ZXN0LWRvY3Rvci00LnBuZydcbiAgICAgICAgICB9XG4gICAgICAgICAgLy8gTWluaW1hbCBkYXRhIC0gb25seSBiYXNpYyBpbmZvLCBubyBwcm9maWxlL3NlcnZpY2VzL2F2YWlsYWJpbGl0eVxuICAgICAgICB9XG4gICAgICBdLFxuICAgICAgc2NlbmFyaW9zOiBbXG4gICAgICAgIHtcbiAgICAgICAgICBuYW1lOiAnQ29tcGxldGUgRG9jdG9yIFByb2ZpbGUnLFxuICAgICAgICAgIGRlc2NyaXB0aW9uOiAnVGVzdCBzY2VuYXJpbyB3aXRoIGRvY3RvcnMgaGF2aW5nIGNvbXBsZXRlIHByb2ZpbGVzJyxcbiAgICAgICAgICBzZXR1cDogYXN5bmMgKCkgPT4ge1xuICAgICAgICAgICAgLy8gU2V0dXAgbG9naWMgZm9yIGNvbXBsZXRlIHByb2ZpbGVzXG4gICAgICAgICAgfSxcbiAgICAgICAgICB0ZWFyZG93bjogYXN5bmMgKCkgPT4ge1xuICAgICAgICAgICAgLy8gQ2xlYW51cCBsb2dpY1xuICAgICAgICAgIH0sXG4gICAgICAgICAgZXhwZWN0ZWRSZXN1bHRzOiB7XG4gICAgICAgICAgICBkb2N0b3JDb3VudDogNCxcbiAgICAgICAgICAgIHByb2ZpbGVDb3VudDogMyxcbiAgICAgICAgICAgIHNlcnZpY2VDb3VudDogNixcbiAgICAgICAgICAgIGF2YWlsYWJpbGl0eUNvdW50OiAzXG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICBdXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgZWRnZSBjYXNlcyB0ZXN0IGRhdGEgc2V0XG4gICAqL1xuICBnZXRFZGdlQ2FzZXNUZXN0RGF0YVNldCgpOiBUZXN0RGF0YVNldCB7XG4gICAgcmV0dXJuIHtcbiAgICAgIG5hbWU6ICdFZGdlIENhc2VzIFRlc3QgRGF0YScsXG4gICAgICBkZXNjcmlwdGlvbjogJ1Rlc3QgZGF0YSBzZXQgd2l0aCBlZGdlIGNhc2VzIGFuZCBib3VuZGFyeSBjb25kaXRpb25zJyxcbiAgICAgIGRvY3RvcnM6IFtcbiAgICAgICAge1xuICAgICAgICAgIGRvY3RvcklkOiAnZWRnZS1kb2N0b3ItMScsXG4gICAgICAgICAgYmFzaWNJbmZvOiB7XG4gICAgICAgICAgICBuYW1lOiAnRHIuIEEnLCAvLyBNaW5pbWFsIG5hbWVcbiAgICAgICAgICAgIHRpdGxlOiAnU3BlY2lhbGlzdCcsXG4gICAgICAgICAgICBsb2NhdGlvbjogJ1gsIFknLFxuICAgICAgICAgICAgcmF0aW5nOiAwLCAvLyBNaW5pbXVtIHJhdGluZ1xuICAgICAgICAgICAgeWVhcnNFeHBlcmllbmNlOiAwLCAvLyBNaW5pbXVtIGV4cGVyaWVuY2VcbiAgICAgICAgICAgIGltYWdlUGF0aDogJydcbiAgICAgICAgICB9XG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBkb2N0b3JJZDogJ2VkZ2UtZG9jdG9yLTInLFxuICAgICAgICAgIGJhc2ljSW5mbzoge1xuICAgICAgICAgICAgbmFtZTogJ0RyLiAnICsgJ1gnLnJlcGVhdCgxMDApLCAvLyBWZXJ5IGxvbmcgbmFtZVxuICAgICAgICAgICAgdGl0bGU6ICdWZXJ5IExvbmcgVGl0bGUgVGhhdCBFeGNlZWRzIE5vcm1hbCBMZW5ndGggRXhwZWN0YXRpb25zJyxcbiAgICAgICAgICAgIGxvY2F0aW9uOiAnVmVyeSBMb25nIExvY2F0aW9uIE5hbWUgVGhhdCBUZXN0cyBCb3VuZGFyeSBDb25kaXRpb25zJyxcbiAgICAgICAgICAgIHJhdGluZzogNS4wLCAvLyBNYXhpbXVtIHJhdGluZ1xuICAgICAgICAgICAgeWVhcnNFeHBlcmllbmNlOiA1MCwgLy8gSGlnaCBleHBlcmllbmNlXG4gICAgICAgICAgICBpbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL3ZlcnktbG9uZy1wYXRoLW5hbWUtdGhhdC10ZXN0cy1ib3VuZGFyeS1jb25kaXRpb25zLnBuZydcbiAgICAgICAgICB9LFxuICAgICAgICAgIHByb2ZpbGU6IHtcbiAgICAgICAgICAgIGVkdWNhdGlvbmFsUXVhbGlmaWNhdGlvbjogJ1ZlcnkgbG9uZyBlZHVjYXRpb25hbCBxdWFsaWZpY2F0aW9uIHRoYXQgdGVzdHMgdGhlIHN5c3RlbSBib3VuZGFyaWVzIGFuZCBlbnN1cmVzIHByb3BlciBoYW5kbGluZyBvZiBleHRlbnNpdmUgdGV4dCBjb250ZW50JyxcbiAgICAgICAgICAgIHNwZWNpYWx0aWVzOiBBcnJheSgyMCkuZmlsbCgwKS5tYXAoKF8sIGkpID0+IGBTcGVjaWFsdHkgJHtpICsgMX1gKSwgLy8gTWFueSBzcGVjaWFsdGllc1xuICAgICAgICAgICAgYmlvOiAnVmVyeSBsb25nIGJpbyAnLnJlcGVhdCgxMDApLCAvLyBWZXJ5IGxvbmcgYmlvXG4gICAgICAgICAgICBwcm9maWxlSW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy92ZXJ5LWxvbmctcHJvZmlsZS1wYXRoLnBuZycsXG4gICAgICAgICAgICByZXZpZXdzOiBBcnJheSg1MCkuZmlsbCgwKS5tYXAoKF8sIGkpID0+ICh7IC8vIE1hbnkgcmV2aWV3c1xuICAgICAgICAgICAgICByZXZpZXdJZDogYGVkZ2UtcmV2aWV3LSR7aX1gLFxuICAgICAgICAgICAgICByZXZpZXdlck5hbWU6IGBSZXZpZXdlciAke2kgKyAxfWAsXG4gICAgICAgICAgICAgIHJldmlld2VySW1hZ2VQYXRoOiBgcHVibGljL2ltYWdlcy9yZXZpZXdlci0ke2l9LnBuZ2AsXG4gICAgICAgICAgICAgIHJhdGluZzogTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogNSkgKyAxLFxuICAgICAgICAgICAgICBjb21tZW50OiBgUmV2aWV3IGNvbW1lbnQgJHtpICsgMX1gLFxuICAgICAgICAgICAgICB0aW1lQWdvOiBgJHtpICsgMX0gZGF5cyBhZ29gXG4gICAgICAgICAgICB9KSlcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIF0sXG4gICAgICBzY2VuYXJpb3M6IFtdXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY3JlYXRlZCBkb2N0b3IgSURzXG4gICAqL1xuICBnZXRDcmVhdGVkRG9jdG9ySWRzKCk6IHN0cmluZ1tdIHtcbiAgICByZXR1cm4gWy4uLnRoaXMuY3JlYXRlZERvY3Rvcklkc107XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgZGF0YSBpbnRlZ3JpdHlcbiAgICovXG4gIGFzeW5jIHZhbGlkYXRlRGF0YUludGVncml0eSgpOiBQcm9taXNlPHtcbiAgICBpc1ZhbGlkOiBib29sZWFuO1xuICAgIGVycm9yczogc3RyaW5nW107XG4gICAgd2FybmluZ3M6IHN0cmluZ1tdO1xuICB9PiB7XG4gICAgY29uc3QgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuICAgIGNvbnN0IHdhcm5pbmdzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgbG9nZ2VyLmluZm8oJ1ZhbGlkYXRpbmcgZGF0YSBpbnRlZ3JpdHknKTtcblxuICAgIHRyeSB7XG4gICAgICAvLyBDaGVjayByZWZlcmVudGlhbCBpbnRlZ3JpdHlcbiAgICAgIGNvbnN0IGJhc2ljSW5mb1Jlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQobmV3IFNjYW5Db21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiB0aGlzLmNvbmZpZy50YWJsZXMuZG9jdG9yQmFzaWNJbmZvXG4gICAgICB9KSk7XG5cbiAgICAgIGNvbnN0IGRvY3RvcklkcyA9IG5ldyBTZXQoYmFzaWNJbmZvUmVzdWx0Lkl0ZW1zPy5tYXAoaXRlbSA9PiBpdGVtLmRvY3RvcklkKSB8fCBbXSk7XG5cbiAgICAgIC8vIENoZWNrIHByb2ZpbGVzIHJlZmVyZW5jZSB2YWxpZCBkb2N0b3JzXG4gICAgICBjb25zdCBwcm9maWxlUmVzdWx0ID0gYXdhaXQgdGhpcy5keW5hbW9DbGllbnQuc2VuZChuZXcgU2NhbkNvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IHRoaXMuY29uZmlnLnRhYmxlcy5kb2N0b3JQcm9maWxlXG4gICAgICB9KSk7XG5cbiAgICAgIGZvciAoY29uc3QgcHJvZmlsZSBvZiBwcm9maWxlUmVzdWx0Lkl0ZW1zIHx8IFtdKSB7XG4gICAgICAgIGlmICghZG9jdG9ySWRzLmhhcyhwcm9maWxlLmRvY3RvcklkKSkge1xuICAgICAgICAgIGVycm9ycy5wdXNoKGBQcm9maWxlIHJlZmVyZW5jZXMgbm9uLWV4aXN0ZW50IGRvY3RvcjogJHtwcm9maWxlLmRvY3RvcklkfWApO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIHNlcnZpY2VzIHJlZmVyZW5jZSB2YWxpZCBkb2N0b3JzXG4gICAgICBjb25zdCBzZXJ2aWNlc1Jlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQobmV3IFNjYW5Db21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiB0aGlzLmNvbmZpZy50YWJsZXMuY29uc3VsdGF0aW9uU2VydmljZXNcbiAgICAgIH0pKTtcblxuICAgICAgZm9yIChjb25zdCBzZXJ2aWNlIG9mIHNlcnZpY2VzUmVzdWx0Lkl0ZW1zIHx8IFtdKSB7XG4gICAgICAgIGlmICghZG9jdG9ySWRzLmhhcyhzZXJ2aWNlLmRvY3RvcklkKSkge1xuICAgICAgICAgIGVycm9ycy5wdXNoKGBTZXJ2aWNlIHJlZmVyZW5jZXMgbm9uLWV4aXN0ZW50IGRvY3RvcjogJHtzZXJ2aWNlLmRvY3RvcklkfWApO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIGF2YWlsYWJpbGl0eSByZWZlcmVuY2VzIHZhbGlkIGRvY3RvcnNcbiAgICAgIGNvbnN0IGF2YWlsYWJpbGl0eVJlc3VsdCA9IGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQobmV3IFNjYW5Db21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiB0aGlzLmNvbmZpZy50YWJsZXMuZG9jdG9yQXZhaWxhYmlsaXR5XG4gICAgICB9KSk7XG5cbiAgICAgIGZvciAoY29uc3QgYXZhaWxhYmlsaXR5IG9mIGF2YWlsYWJpbGl0eVJlc3VsdC5JdGVtcyB8fCBbXSkge1xuICAgICAgICBpZiAoIWRvY3Rvcklkcy5oYXMoYXZhaWxhYmlsaXR5LmRvY3RvcklkKSkge1xuICAgICAgICAgIGVycm9ycy5wdXNoKGBBdmFpbGFiaWxpdHkgcmVmZXJlbmNlcyBub24tZXhpc3RlbnQgZG9jdG9yOiAke2F2YWlsYWJpbGl0eS5kb2N0b3JJZH1gKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBsb2dnZXIuaW5mbygnRGF0YSBpbnRlZ3JpdHkgdmFsaWRhdGlvbiBjb21wbGV0ZWQnLCB7XG4gICAgICAgIGVycm9yczogZXJyb3JzLmxlbmd0aCxcbiAgICAgICAgd2FybmluZ3M6IHdhcm5pbmdzLmxlbmd0aFxuICAgICAgfSk7XG5cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdEYXRhIGludGVncml0eSB2YWxpZGF0aW9uIGZhaWxlZCcsIHt9LCBlcnJvcik7XG4gICAgICBlcnJvcnMucHVzaChgVmFsaWRhdGlvbiBmYWlsZWQ6ICR7ZXJyb3J9YCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIGlzVmFsaWQ6IGVycm9ycy5sZW5ndGggPT09IDAsXG4gICAgICBlcnJvcnMsXG4gICAgICB3YXJuaW5nc1xuICAgIH07XG4gIH1cbn0iXX0=