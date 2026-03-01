"use strict";
/**
 * Test Data Seeder
 * Manages test data for local development environment
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TestDataSeeder = void 0;
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const util_dynamodb_1 = require("@aws-sdk/util-dynamodb");
class TestDataSeeder {
    constructor(dynamoClient, tableNames) {
        this.dynamoClient = dynamoClient;
        this.tableNames = tableNames;
    }
    async seedData(type = 'basic') {
        const dataSet = this.getTestDataSet(type);
        let recordsCreated = 0;
        const tablesSeeded = [];
        try {
            // Clear existing data first
            await this.clearAllData();
            // Seed doctor data
            for (const doctor of dataSet.doctors) {
                // Seed basic info
                if (doctor.basicInfo) {
                    await this.seedDoctorBasicInfo(doctor.basicInfo);
                    recordsCreated++;
                    if (!tablesSeeded.includes('DoctorBasicInfo')) {
                        tablesSeeded.push('DoctorBasicInfo');
                    }
                }
                // Seed profile
                if (doctor.profile) {
                    await this.seedDoctorProfile(doctor.profile);
                    recordsCreated++;
                    if (!tablesSeeded.includes('DoctorProfile')) {
                        tablesSeeded.push('DoctorProfile');
                    }
                }
                // Seed services
                if (doctor.services) {
                    for (const service of doctor.services) {
                        await this.seedConsultationService(service);
                        recordsCreated++;
                    }
                    if (!tablesSeeded.includes('ConsultationServices')) {
                        tablesSeeded.push('ConsultationServices');
                    }
                }
                // Seed availability
                if (doctor.availability) {
                    await this.seedDoctorAvailability(doctor.availability);
                    recordsCreated++;
                    if (!tablesSeeded.includes('DoctorAvailability')) {
                        tablesSeeded.push('DoctorAvailability');
                    }
                }
            }
            // Seed patient data if provided
            if (dataSet.patients) {
                for (const patient of dataSet.patients) {
                    await this.seedPatient(patient);
                    recordsCreated++;
                }
                if (!tablesSeeded.includes('Patients')) {
                    tablesSeeded.push('Patients');
                }
            }
            // Seed appointment data if provided
            if (dataSet.appointments) {
                for (const appointment of dataSet.appointments) {
                    await this.seedAppointment(appointment);
                    recordsCreated++;
                }
                if (!tablesSeeded.includes('Appointments')) {
                    tablesSeeded.push('Appointments');
                }
            }
            return {
                recordsCreated,
                tablesSeeded,
                dataSetUsed: dataSet.name
            };
        }
        catch (error) {
            throw new Error(`Failed to seed test data: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
    async clearAllData() {
        const tables = [
            this.tableNames.doctorBasicInfo,
            this.tableNames.doctorProfile,
            this.tableNames.consultationServices,
            this.tableNames.doctorAvailability,
            this.tableNames.patients,
            this.tableNames.appointments
        ];
        for (const tableName of tables) {
            try {
                await this.clearTable(tableName);
            }
            catch (error) {
                console.warn(`Failed to clear table ${tableName}:`, error);
            }
        }
    }
    async validateData() {
        const errors = [];
        const warnings = [];
        let totalRecords = 0;
        let validRecords = 0;
        const tablesChecked = [];
        try {
            // Validate doctor basic info
            const basicInfoRecords = await this.scanTable(this.tableNames.doctorBasicInfo);
            totalRecords += basicInfoRecords.length;
            tablesChecked.push('DoctorBasicInfo');
            for (const record of basicInfoRecords) {
                const validation = this.validateDoctorBasicInfo(record);
                if (validation.valid) {
                    validRecords++;
                }
                else {
                    errors.push(...validation.errors);
                }
                warnings.push(...validation.warnings);
            }
            // Validate doctor profiles
            const profileRecords = await this.scanTable(this.tableNames.doctorProfile);
            totalRecords += profileRecords.length;
            tablesChecked.push('DoctorProfile');
            for (const record of profileRecords) {
                const validation = this.validateDoctorProfile(record);
                if (validation.valid) {
                    validRecords++;
                }
                else {
                    errors.push(...validation.errors);
                }
                warnings.push(...validation.warnings);
            }
            // Validate referential integrity
            const integrityErrors = await this.validateReferentialIntegrity();
            errors.push(...integrityErrors);
            return {
                valid: errors.length === 0,
                errors,
                warnings,
                summary: {
                    totalRecords,
                    validRecords,
                    invalidRecords: totalRecords - validRecords,
                    tablesChecked
                }
            };
        }
        catch (error) {
            return {
                valid: false,
                errors: [`Validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`],
                warnings,
                summary: {
                    totalRecords,
                    validRecords,
                    invalidRecords: totalRecords - validRecords,
                    tablesChecked
                }
            };
        }
    }
    getTestDataSet(type) {
        switch (type) {
            case 'basic':
                return this.getBasicTestDataSet();
            case 'comprehensive':
                return this.getComprehensiveTestDataSet();
            case 'edge-cases':
                return this.getEdgeCasesTestDataSet();
            default:
                return this.getBasicTestDataSet();
        }
    }
    getBasicTestDataSet() {
        return {
            name: 'Basic Test Data',
            description: 'Basic set of test data for development',
            doctors: [
                {
                    basicInfo: {
                        doctorId: 'doc-001',
                        name: 'Dr. Sarah Johnson',
                        title: 'Clinical Psychologist',
                        location: 'New York, NY',
                        rating: 4.8,
                        yearsExperience: 12,
                        imagePath: 'public/images/doctor1.png'
                    },
                    profile: {
                        doctorId: 'doc-001',
                        educationalQualification: 'PhD Clinical Psychology, Columbia University',
                        specialties: ['anxiety', 'depression', 'cognitive therapy'],
                        bio: 'Dr. Johnson is a licensed clinical psychologist with over 12 years of experience helping patients overcome anxiety and depression.',
                        profileImagePath: 'public/images/doctor1_profile.png',
                        reviews: [
                            {
                                reviewerName: 'John Smith',
                                rating: 5,
                                comment: 'Excellent therapist, very understanding and helpful.',
                                reviewerImagePath: 'public/images/patient1.png',
                                date: '2024-01-15'
                            }
                        ]
                    },
                    services: [
                        {
                            doctorId: 'doc-001',
                            type: 'video',
                            pricePerHour: 15000,
                            displayName: 'Video Consultation',
                            description: 'High-quality video consultation with screen sharing',
                            duration: 60,
                            iconPath: 'public/images/videocam.svg',
                            isEnabled: true
                        },
                        {
                            doctorId: 'doc-001',
                            type: 'chat',
                            pricePerHour: 10000,
                            displayName: 'Chat Consultation',
                            description: 'Text-based consultation for ongoing support',
                            duration: 45,
                            iconPath: 'public/images/chat.svg',
                            isEnabled: true
                        }
                    ],
                    availability: {
                        doctorId: 'doc-001',
                        availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
                        workStartTime: '09:00 AM',
                        workEndTime: '05:00 PM',
                        timezone: 'America/New_York',
                        isRecurring: true,
                        timeSlots: []
                    }
                },
                {
                    basicInfo: {
                        doctorId: 'doc-002',
                        name: 'Dr. Michael Chen',
                        title: 'Psychiatrist',
                        location: 'San Francisco, CA',
                        rating: 4.6,
                        yearsExperience: 8,
                        imagePath: 'public/images/doctor2.png'
                    },
                    profile: {
                        doctorId: 'doc-002',
                        educationalQualification: 'MD Psychiatry, UCSF',
                        specialties: ['bipolar disorder', 'ADHD', 'medication management'],
                        bio: 'Dr. Chen specializes in psychiatric medication management and treatment of mood disorders.',
                        profileImagePath: 'public/images/doctor2_profile.png',
                        reviews: []
                    },
                    services: [
                        {
                            doctorId: 'doc-002',
                            type: 'video',
                            pricePerHour: 20000,
                            displayName: 'Psychiatric Consultation',
                            description: 'Comprehensive psychiatric evaluation and medication management',
                            duration: 60,
                            iconPath: 'public/images/videocam.svg',
                            isEnabled: true
                        }
                    ],
                    availability: {
                        doctorId: 'doc-002',
                        availableDays: ['Monday', 'Wednesday', 'Friday'],
                        workStartTime: '10:00 AM',
                        workEndTime: '04:00 PM',
                        timezone: 'America/Los_Angeles',
                        isRecurring: true,
                        timeSlots: []
                    }
                }
            ],
            patients: [
                {
                    patientId: 'pat-001',
                    email: 'test-patient@example.com',
                    firstName: 'Test',
                    lastName: 'Patient',
                    dateOfBirth: '1990-01-01',
                    phone: '+1-555-0123'
                }
            ]
        };
    }
    getComprehensiveTestDataSet() {
        var _a;
        const basicData = this.getBasicTestDataSet();
        // Add more doctors and comprehensive data
        basicData.doctors.push({
            basicInfo: {
                doctorId: 'doc-003',
                name: 'Dr. Emily Rodriguez',
                title: 'Marriage and Family Therapist',
                location: 'Austin, TX',
                rating: 4.9,
                yearsExperience: 15,
                imagePath: 'public/images/doctor3.png'
            },
            profile: {
                doctorId: 'doc-003',
                educationalQualification: 'MS Marriage and Family Therapy, University of Texas',
                specialties: ['couples therapy', 'family therapy', 'relationship counseling'],
                bio: 'Dr. Rodriguez has extensive experience in helping couples and families improve their relationships.',
                profileImagePath: 'public/images/doctor3_profile.png',
                reviews: [
                    {
                        reviewerName: 'Jane Doe',
                        rating: 5,
                        comment: 'Saved our marriage! Highly recommend.',
                        reviewerImagePath: 'public/images/patient2.png',
                        date: '2024-02-01'
                    },
                    {
                        reviewerName: 'Bob Wilson',
                        rating: 4,
                        comment: 'Very professional and insightful.',
                        reviewerImagePath: 'public/images/patient3.png',
                        date: '2024-01-20'
                    }
                ]
            },
            services: [
                {
                    doctorId: 'doc-003',
                    type: 'video',
                    pricePerHour: 18000,
                    displayName: 'Couples Therapy',
                    description: 'Video-based couples therapy sessions',
                    duration: 90,
                    iconPath: 'public/images/videocam.svg',
                    isEnabled: true
                },
                {
                    doctorId: 'doc-003',
                    type: 'in-person',
                    pricePerHour: 22000,
                    displayName: 'In-Person Family Therapy',
                    description: 'In-person family therapy sessions',
                    duration: 90,
                    iconPath: 'public/images/person.svg',
                    isEnabled: true
                }
            ],
            availability: {
                doctorId: 'doc-003',
                availableDays: ['Tuesday', 'Thursday', 'Saturday'],
                workStartTime: '11:00 AM',
                workEndTime: '07:00 PM',
                timezone: 'America/Chicago',
                isRecurring: true,
                timeSlots: []
            }
        });
        // Add more patients
        (_a = basicData.patients) === null || _a === void 0 ? void 0 : _a.push({
            patientId: 'pat-002',
            email: 'patient2@example.com',
            firstName: 'Alice',
            lastName: 'Johnson',
            dateOfBirth: '1985-05-15',
            phone: '+1-555-0124'
        }, {
            patientId: 'pat-003',
            email: 'patient3@example.com',
            firstName: 'Bob',
            lastName: 'Smith',
            dateOfBirth: '1992-08-22',
            phone: '+1-555-0125'
        });
        // Add appointments
        basicData.appointments = [
            {
                appointmentId: 'apt-001',
                patientId: 'pat-001',
                doctorId: 'doc-001',
                dateTime: '2024-03-15T10:00:00Z',
                status: 'scheduled',
                serviceType: 'video'
            },
            {
                appointmentId: 'apt-002',
                patientId: 'pat-002',
                doctorId: 'doc-003',
                dateTime: '2024-03-16T14:00:00Z',
                status: 'scheduled',
                serviceType: 'video'
            }
        ];
        return {
            ...basicData,
            name: 'Comprehensive Test Data',
            description: 'Comprehensive set of test data with multiple doctors, patients, and appointments'
        };
    }
    getEdgeCasesTestDataSet() {
        return {
            name: 'Edge Cases Test Data',
            description: 'Test data with edge cases and boundary conditions',
            doctors: [
                {
                    basicInfo: {
                        doctorId: 'doc-edge-001',
                        name: 'Dr. Test Edge-Case',
                        title: 'Specialist with Very Long Title That Tests UI Boundaries',
                        location: 'Very Long Location Name That Tests Database Limits, State',
                        rating: 5.0,
                        yearsExperience: 50,
                        imagePath: 'public/images/doctor_edge.png'
                    },
                    profile: {
                        doctorId: 'doc-edge-001',
                        educationalQualification: 'Multiple degrees with very long qualification text that tests field limits',
                        specialties: ['specialty1', 'specialty2', 'specialty3', 'specialty4', 'specialty5'],
                        bio: 'This is a very long biography that tests the limits of the bio field and ensures that the system can handle large amounts of text without breaking. '.repeat(10),
                        profileImagePath: 'public/images/doctor_edge_profile.png',
                        reviews: []
                    },
                    services: [],
                    availability: {
                        doctorId: 'doc-edge-001',
                        availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
                        workStartTime: '00:00 AM',
                        workEndTime: '11:59 PM',
                        timezone: 'UTC',
                        isRecurring: true,
                        timeSlots: []
                    }
                }
            ]
        };
    }
    async seedDoctorBasicInfo(data) {
        const command = new client_dynamodb_1.PutItemCommand({
            TableName: this.tableNames.doctorBasicInfo,
            Item: (0, util_dynamodb_1.marshall)(data)
        });
        await this.dynamoClient.send(command);
    }
    async seedDoctorProfile(data) {
        const command = new client_dynamodb_1.PutItemCommand({
            TableName: this.tableNames.doctorProfile,
            Item: (0, util_dynamodb_1.marshall)(data)
        });
        await this.dynamoClient.send(command);
    }
    async seedConsultationService(data) {
        const command = new client_dynamodb_1.PutItemCommand({
            TableName: this.tableNames.consultationServices,
            Item: (0, util_dynamodb_1.marshall)(data)
        });
        await this.dynamoClient.send(command);
    }
    async seedDoctorAvailability(data) {
        const command = new client_dynamodb_1.PutItemCommand({
            TableName: this.tableNames.doctorAvailability,
            Item: (0, util_dynamodb_1.marshall)(data)
        });
        await this.dynamoClient.send(command);
    }
    async seedPatient(data) {
        const command = new client_dynamodb_1.PutItemCommand({
            TableName: this.tableNames.patients,
            Item: (0, util_dynamodb_1.marshall)(data)
        });
        await this.dynamoClient.send(command);
    }
    async seedAppointment(data) {
        const command = new client_dynamodb_1.PutItemCommand({
            TableName: this.tableNames.appointments,
            Item: (0, util_dynamodb_1.marshall)(data)
        });
        await this.dynamoClient.send(command);
    }
    async clearTable(tableName) {
        const scanCommand = new client_dynamodb_1.ScanCommand({
            TableName: tableName,
            ProjectionExpression: 'doctorId, patientId, appointmentId' // Get primary keys
        });
        const result = await this.dynamoClient.send(scanCommand);
        if (result.Items && result.Items.length > 0) {
            // Delete items in batches
            const batchSize = 25; // DynamoDB batch write limit
            for (let i = 0; i < result.Items.length; i += batchSize) {
                const batch = result.Items.slice(i, i + batchSize);
                const deleteRequests = batch.map(item => ({
                    DeleteRequest: {
                        Key: this.extractPrimaryKey(item, tableName)
                    }
                }));
                const batchCommand = new client_dynamodb_1.BatchWriteItemCommand({
                    RequestItems: {
                        [tableName]: deleteRequests
                    }
                });
                await this.dynamoClient.send(batchCommand);
            }
        }
    }
    extractPrimaryKey(item, tableName) {
        // Extract primary key based on table name
        if (tableName.includes('DoctorBasicInfo') ||
            tableName.includes('DoctorProfile') ||
            tableName.includes('DoctorAvailability')) {
            return { doctorId: item.doctorId };
        }
        else if (tableName.includes('ConsultationServices')) {
            return {
                doctorId: item.doctorId,
                type: item.type
            };
        }
        else if (tableName.includes('Patients')) {
            return { patientId: item.patientId };
        }
        else if (tableName.includes('Appointments')) {
            return { appointmentId: item.appointmentId };
        }
        // Default: return the first key
        const keys = Object.keys(item);
        return { [keys[0]]: item[keys[0]] };
    }
    async scanTable(tableName) {
        const command = new client_dynamodb_1.ScanCommand({
            TableName: tableName
        });
        const result = await this.dynamoClient.send(command);
        return result.Items ? result.Items.map(item => (0, util_dynamodb_1.unmarshall)(item)) : [];
    }
    validateDoctorBasicInfo(record) {
        const errors = [];
        const warnings = [];
        if (!record.doctorId)
            errors.push('Missing doctorId');
        if (!record.name)
            errors.push('Missing name');
        if (!record.title)
            errors.push('Missing title');
        if (!record.location)
            errors.push('Missing location');
        if (typeof record.rating !== 'number' || record.rating < 0 || record.rating > 5) {
            errors.push('Invalid rating (must be 0-5)');
        }
        if (typeof record.yearsExperience !== 'number' || record.yearsExperience < 0) {
            errors.push('Invalid years of experience');
        }
        if (record.rating < 3)
            warnings.push('Low rating detected');
        if (record.yearsExperience > 40)
            warnings.push('Very high experience years');
        return {
            valid: errors.length === 0,
            errors,
            warnings
        };
    }
    validateDoctorProfile(record) {
        const errors = [];
        const warnings = [];
        if (!record.doctorId)
            errors.push('Missing doctorId');
        if (!record.educationalQualification)
            errors.push('Missing educational qualification');
        if (!Array.isArray(record.specialties) || record.specialties.length === 0) {
            errors.push('Missing or invalid specialties');
        }
        if (!record.bio || record.bio.length < 50) {
            warnings.push('Bio is very short');
        }
        return {
            valid: errors.length === 0,
            errors,
            warnings
        };
    }
    async validateReferentialIntegrity() {
        const errors = [];
        try {
            // Get all doctor IDs from basic info
            const basicInfoRecords = await this.scanTable(this.tableNames.doctorBasicInfo);
            const doctorIds = new Set(basicInfoRecords.map(r => r.doctorId));
            // Check if all profiles reference valid doctors
            const profileRecords = await this.scanTable(this.tableNames.doctorProfile);
            for (const profile of profileRecords) {
                if (!doctorIds.has(profile.doctorId)) {
                    errors.push(`Profile references non-existent doctor: ${profile.doctorId}`);
                }
            }
            // Check if all services reference valid doctors
            const serviceRecords = await this.scanTable(this.tableNames.consultationServices);
            for (const service of serviceRecords) {
                if (!doctorIds.has(service.doctorId)) {
                    errors.push(`Service references non-existent doctor: ${service.doctorId}`);
                }
            }
            // Check if all availability records reference valid doctors
            const availabilityRecords = await this.scanTable(this.tableNames.doctorAvailability);
            for (const availability of availabilityRecords) {
                if (!doctorIds.has(availability.doctorId)) {
                    errors.push(`Availability references non-existent doctor: ${availability.doctorId}`);
                }
            }
        }
        catch (error) {
            errors.push(`Failed to validate referential integrity: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
        return errors;
    }
}
exports.TestDataSeeder = TestDataSeeder;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGVzdC1kYXRhLXNlZWRlci5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInRlc3QtZGF0YS1zZWVkZXIudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7R0FHRzs7O0FBRUgsOERBQWlJO0FBQ2pJLDBEQUE4RDtBQXdHOUQsTUFBYSxjQUFjO0lBV3pCLFlBQVksWUFBNEIsRUFBRSxVQUFlO1FBQ3ZELElBQUksQ0FBQyxZQUFZLEdBQUcsWUFBWSxDQUFDO1FBQ2pDLElBQUksQ0FBQyxVQUFVLEdBQUcsVUFBVSxDQUFDO0lBQy9CLENBQUM7SUFFTSxLQUFLLENBQUMsUUFBUSxDQUFDLE9BQWUsT0FBTztRQUMxQyxNQUFNLE9BQU8sR0FBRyxJQUFJLENBQUMsY0FBYyxDQUFDLElBQUksQ0FBQyxDQUFDO1FBQzFDLElBQUksY0FBYyxHQUFHLENBQUMsQ0FBQztRQUN2QixNQUFNLFlBQVksR0FBYSxFQUFFLENBQUM7UUFFbEMsSUFBSSxDQUFDO1lBQ0gsNEJBQTRCO1lBQzVCLE1BQU0sSUFBSSxDQUFDLFlBQVksRUFBRSxDQUFDO1lBRTFCLG1CQUFtQjtZQUNuQixLQUFLLE1BQU0sTUFBTSxJQUFJLE9BQU8sQ0FBQyxPQUFPLEVBQUUsQ0FBQztnQkFDckMsa0JBQWtCO2dCQUNsQixJQUFJLE1BQU0sQ0FBQyxTQUFTLEVBQUUsQ0FBQztvQkFDckIsTUFBTSxJQUFJLENBQUMsbUJBQW1CLENBQUMsTUFBTSxDQUFDLFNBQVMsQ0FBQyxDQUFDO29CQUNqRCxjQUFjLEVBQUUsQ0FBQztvQkFDakIsSUFBSSxDQUFDLFlBQVksQ0FBQyxRQUFRLENBQUMsaUJBQWlCLENBQUMsRUFBRSxDQUFDO3dCQUM5QyxZQUFZLENBQUMsSUFBSSxDQUFDLGlCQUFpQixDQUFDLENBQUM7b0JBQ3ZDLENBQUM7Z0JBQ0gsQ0FBQztnQkFFRCxlQUFlO2dCQUNmLElBQUksTUFBTSxDQUFDLE9BQU8sRUFBRSxDQUFDO29CQUNuQixNQUFNLElBQUksQ0FBQyxpQkFBaUIsQ0FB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REFBZ0QsWUFBWSxDQUFDLFFBQVEsRUFBRSxDQUFDLENBQUM7Z0JBQ3ZGLENBQUM7WUFDSCxDQUFDO1FBQ0gsQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixNQUFNLENBQUMsSUFBSSxDQUFDLDZDQUE2QyxLQUFLLFlBQVksS0FBSyxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxlQUFlLEVBQUUsQ0FBQyxDQUFDO1FBQ3ZILENBQUM7UUFFRCxPQUFPLE1BQU0sQ0FBQztJQUNoQixDQUFDO0NBQ0Y7QUF4cEJELHdDQXdwQkMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIFRlc3QgRGF0YSBTZWVkZXJcbiAqIE1hbmFnZXMgdGVzdCBkYXRhIGZvciBsb2NhbCBkZXZlbG9wbWVudCBlbnZpcm9ubWVudFxuICovXG5cbmltcG9ydCB7IER5bmFtb0RCQ2xpZW50LCBQdXRJdGVtQ29tbWFuZCwgU2NhbkNvbW1hbmQsIERlbGV0ZUl0ZW1Db21tYW5kLCBCYXRjaFdyaXRlSXRlbUNvbW1hbmQgfSBmcm9tICdAYXdzLXNkay9jbGllbnQtZHluYW1vZGInO1xuaW1wb3J0IHsgbWFyc2hhbGwsIHVubWFyc2hhbGwgfSBmcm9tICdAYXdzLXNkay91dGlsLWR5bmFtb2RiJztcblxuZXhwb3J0IGludGVyZmFjZSBUZXN0RGF0YVNldCB7XG4gIG5hbWU6IHN0cmluZztcbiAgZGVzY3JpcHRpb246IHN0cmluZztcbiAgZG9jdG9yczogRG9jdG9yVGVzdERhdGFbXTtcbiAgcGF0aWVudHM/OiBQYXRpZW50VGVzdERhdGFbXTtcbiAgYXBwb2ludG1lbnRzPzogQXBwb2ludG1lbnRUZXN0RGF0YVtdO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIERvY3RvclRlc3REYXRhIHtcbiAgYmFzaWNJbmZvOiB7XG4gICAgZG9jdG9ySWQ6IHN0cmluZztcbiAgICBuYW1lOiBzdHJpbmc7XG4gICAgdGl0bGU6IHN0cmluZztcbiAgICBsb2NhdGlvbjogc3RyaW5nO1xuICAgIHJhdGluZzogbnVtYmVyO1xuICAgIHllYXJzRXhwZXJpZW5jZTogbnVtYmVyO1xuICAgIGltYWdlUGF0aDogc3RyaW5nO1xuICB9O1xuICBwcm9maWxlPzoge1xuICAgIGRvY3RvcklkOiBzdHJpbmc7XG4gICAgZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uOiBzdHJpbmc7XG4gICAgc3BlY2lhbHRpZXM6IHN0cmluZ1tdO1xuICAgIGJpbzogc3RyaW5nO1xuICAgIHByb2ZpbGVJbWFnZVBhdGg6IHN0cmluZztcbiAgICByZXZpZXdzOiBSZXZpZXdEYXRhW107XG4gIH07XG4gIHNlcnZpY2VzPzogU2VydmljZURhdGFbXTtcbiAgYXZhaWxhYmlsaXR5PzogQXZhaWxhYmlsaXR5RGF0YTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBQYXRpZW50VGVzdERhdGEge1xuICBwYXRpZW50SWQ6IHN0cmluZztcbiAgZW1haWw6IHN0cmluZztcbiAgZmlyc3ROYW1lOiBzdHJpbmc7XG4gIGxhc3ROYW1lOiBzdHJpbmc7XG4gIGRhdGVPZkJpcnRoPzogc3RyaW5nO1xuICBwaG9uZT86IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBBcHBvaW50bWVudFRlc3REYXRhIHtcbiAgYXBwb2ludG1lbnRJZDogc3RyaW5nO1xuICBwYXRpZW50SWQ6IHN0cmluZztcbiAgZG9jdG9ySWQ6IHN0cmluZztcbiAgZGF0ZVRpbWU6IHN0cmluZztcbiAgc3RhdHVzOiBzdHJpbmc7XG4gIHNlcnZpY2VUeXBlOiBzdHJpbmc7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgUmV2aWV3RGF0YSB7XG4gIHJldmlld2VyTmFtZTogc3RyaW5nO1xuICByYXRpbmc6IG51bWJlcjtcbiAgY29tbWVudDogc3RyaW5nO1xuICByZXZpZXdlckltYWdlUGF0aDogc3RyaW5nO1xuICBkYXRlOiBzdHJpbmc7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgU2VydmljZURhdGEge1xuICBkb2N0b3JJZDogc3RyaW5nO1xuICB0eXBlOiBzdHJpbmc7XG4gIHByaWNlUGVySG91cjogbnVtYmVyO1xuICBkaXNwbGF5TmFtZTogc3RyaW5nO1xuICBkZXNjcmlwdGlvbjogc3RyaW5nO1xuICBkdXJhdGlvbjogbnVtYmVyO1xuICBpY29uUGF0aDogc3RyaW5nO1xuICBpc0VuYWJsZWQ6IGJvb2xlYW47XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgQXZhaWxhYmlsaXR5RGF0YSB7XG4gIGRvY3RvcklkOiBzdHJpbmc7XG4gIGF2YWlsYWJsZURheXM6IHN0cmluZ1tdO1xuICB3b3JrU3RhcnRUaW1lOiBzdHJpbmc7XG4gIHdvcmtFbmRUaW1lOiBzdHJpbmc7XG4gIHRpbWV6b25lOiBzdHJpbmc7XG4gIGlzUmVjdXJyaW5nOiBib29sZWFuO1xuICB0aW1lU2xvdHM6IFRpbWVTbG90W107XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgVGltZVNsb3Qge1xuICBzdGFydFRpbWU6IHN0cmluZztcbiAgZW5kVGltZTogc3RyaW5nO1xuICBpc0F2YWlsYWJsZTogYm9vbGVhbjtcbiAgZGF0ZT86IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBWYWxpZGF0aW9uUmVzdWx0IHtcbiAgdmFsaWQ6IGJvb2xlYW47XG4gIGVycm9yczogc3RyaW5nW107XG4gIHdhcm5pbmdzOiBzdHJpbmdbXTtcbiAgc3VtbWFyeToge1xuICAgIHRvdGFsUmVjb3JkczogbnVtYmVyO1xuICAgIHZhbGlkUmVjb3JkczogbnVtYmVyO1xuICAgIGludmFsaWRSZWNvcmRzOiBudW1iZXI7XG4gICAgdGFibGVzQ2hlY2tlZDogc3RyaW5nW107XG4gIH07XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgU2VlZFJlc3VsdCB7XG4gIHJlY29yZHNDcmVhdGVkOiBudW1iZXI7XG4gIHRhYmxlc1NlZWRlZDogc3RyaW5nW107XG4gIGRhdGFTZXRVc2VkOiBzdHJpbmc7XG59XG5cbmV4cG9ydCBjbGFzcyBUZXN0RGF0YVNlZWRlciB7XG4gIHByaXZhdGUgZHluYW1vQ2xpZW50OiBEeW5hbW9EQkNsaWVudDtcbiAgcHJpdmF0ZSB0YWJsZU5hbWVzOiB7XG4gICAgZG9jdG9yQmFzaWNJbmZvOiBzdHJpbmc7XG4gICAgZG9jdG9yUHJvZmlsZTogc3RyaW5nO1xuICAgIGNvbnN1bHRhdGlvblNlcnZpY2VzOiBzdHJpbmc7XG4gICAgZG9jdG9yQXZhaWxhYmlsaXR5OiBzdHJpbmc7XG4gICAgcGF0aWVudHM6IHN0cmluZztcbiAgICBhcHBvaW50bWVudHM6IHN0cmluZztcbiAgfTtcblxuICBjb25zdHJ1Y3RvcihkeW5hbW9DbGllbnQ6IER5bmFtb0RCQ2xpZW50LCB0YWJsZU5hbWVzOiBhbnkpIHtcbiAgICB0aGlzLmR5bmFtb0NsaWVudCA9IGR5bmFtb0NsaWVudDtcbiAgICB0aGlzLnRhYmxlTmFtZXMgPSB0YWJsZU5hbWVzO1xuICB9XG5cbiAgcHVibGljIGFzeW5jIHNlZWREYXRhKHR5cGU6IHN0cmluZyA9ICdiYXNpYycpOiBQcm9taXNlPFNlZWRSZXN1bHQ+IHtcbiAgICBjb25zdCBkYXRhU2V0ID0gdGhpcy5nZXRUZXN0RGF0YVNldCh0eXBlKTtcbiAgICBsZXQgcmVjb3Jkc0NyZWF0ZWQgPSAwO1xuICAgIGNvbnN0IHRhYmxlc1NlZWRlZDogc3RyaW5nW10gPSBbXTtcblxuICAgIHRyeSB7XG4gICAgICAvLyBDbGVhciBleGlzdGluZyBkYXRhIGZpcnN0XG4gICAgICBhd2FpdCB0aGlzLmNsZWFyQWxsRGF0YSgpO1xuXG4gICAgICAvLyBTZWVkIGRvY3RvciBkYXRhXG4gICAgICBmb3IgKGNvbnN0IGRvY3RvciBvZiBkYXRhU2V0LmRvY3RvcnMpIHtcbiAgICAgICAgLy8gU2VlZCBiYXNpYyBpbmZvXG4gICAgICAgIGlmIChkb2N0b3IuYmFzaWNJbmZvKSB7XG4gICAgICAgICAgYXdhaXQgdGhpcy5zZWVkRG9jdG9yQmFzaWNJbmZvKGRvY3Rvci5iYXNpY0luZm8pO1xuICAgICAgICAgIHJlY29yZHNDcmVhdGVkKys7XG4gICAgICAgICAgaWYgKCF0YWJsZXNTZWVkZWQuaW5jbHVkZXMoJ0RvY3RvckJhc2ljSW5mbycpKSB7XG4gICAgICAgICAgICB0YWJsZXNTZWVkZWQucHVzaCgnRG9jdG9yQmFzaWNJbmZvJyk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG5cbiAgICAgICAgLy8gU2VlZCBwcm9maWxlXG4gICAgICAgIGlmIChkb2N0b3IucHJvZmlsZSkge1xuICAgICAgICAgIGF3YWl0IHRoaXMuc2VlZERvY3RvclByb2ZpbGUoZG9jdG9yLnByb2ZpbGUpO1xuICAgICAgICAgIHJlY29yZHNDcmVhdGVkKys7XG4gICAgICAgICAgaWYgKCF0YWJsZXNTZWVkZWQuaW5jbHVkZXMoJ0RvY3RvclByb2ZpbGUnKSkge1xuICAgICAgICAgICAgdGFibGVzU2VlZGVkLnB1c2goJ0RvY3RvclByb2ZpbGUnKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cblxuICAgICAgICAvLyBTZWVkIHNlcnZpY2VzXG4gICAgICAgIGlmIChkb2N0b3Iuc2VydmljZXMpIHtcbiAgICAgICAgICBmb3IgKGNvbnN0IHNlcnZpY2Ugb2YgZG9jdG9yLnNlcnZpY2VzKSB7XG4gICAgICAgICAgICBhd2FpdCB0aGlzLnNlZWRDb25zdWx0YXRpb25TZXJ2aWNlKHNlcnZpY2UpO1xuICAgICAgICAgICAgcmVjb3Jkc0NyZWF0ZWQrKztcbiAgICAgICAgICB9XG4gICAgICAgICAgaWYgKCF0YWJsZXNTZWVkZWQuaW5jbHVkZXMoJ0NvbnN1bHRhdGlvblNlcnZpY2VzJykpIHtcbiAgICAgICAgICAgIHRhYmxlc1NlZWRlZC5wdXNoKCdDb25zdWx0YXRpb25TZXJ2aWNlcycpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFNlZWQgYXZhaWxhYmlsaXR5XG4gICAgICAgIGlmIChkb2N0b3IuYXZhaWxhYmlsaXR5KSB7XG4gICAgICAgICAgYXdhaXQgdGhpcy5zZWVkRG9jdG9yQXZhaWxhYmlsaXR5KGRvY3Rvci5hdmFpbGFiaWxpdHkpO1xuICAgICAgICAgIHJlY29yZHNDcmVhdGVkKys7XG4gICAgICAgICAgaWYgKCF0YWJsZXNTZWVkZWQuaW5jbHVkZXMoJ0RvY3RvckF2YWlsYWJpbGl0eScpKSB7XG4gICAgICAgICAgICB0YWJsZXNTZWVkZWQucHVzaCgnRG9jdG9yQXZhaWxhYmlsaXR5Jyk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIFNlZWQgcGF0aWVudCBkYXRhIGlmIHByb3ZpZGVkXG4gICAgICBpZiAoZGF0YVNldC5wYXRpZW50cykge1xuICAgICAgICBmb3IgKGNvbnN0IHBhdGllbnQgb2YgZGF0YVNldC5wYXRpZW50cykge1xuICAgICAgICAgIGF3YWl0IHRoaXMuc2VlZFBhdGllbnQocGF0aWVudCk7XG4gICAgICAgICAgcmVjb3Jkc0NyZWF0ZWQrKztcbiAgICAgICAgfVxuICAgICAgICBpZiAoIXRhYmxlc1NlZWRlZC5pbmNsdWRlcygnUGF0aWVudHMnKSkge1xuICAgICAgICAgIHRhYmxlc1NlZWRlZC5wdXNoKCdQYXRpZW50cycpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIFNlZWQgYXBwb2ludG1lbnQgZGF0YSBpZiBwcm92aWRlZFxuICAgICAgaWYgKGRhdGFTZXQuYXBwb2ludG1lbnRzKSB7XG4gICAgICAgIGZvciAoY29uc3QgYXBwb2ludG1lbnQgb2YgZGF0YVNldC5hcHBvaW50bWVudHMpIHtcbiAgICAgICAgICBhd2FpdCB0aGlzLnNlZWRBcHBvaW50bWVudChhcHBvaW50bWVudCk7XG4gICAgICAgICAgcmVjb3Jkc0NyZWF0ZWQrKztcbiAgICAgICAgfVxuICAgICAgICBpZiAoIXRhYmxlc1NlZWRlZC5pbmNsdWRlcygnQXBwb2ludG1lbnRzJykpIHtcbiAgICAgICAgICB0YWJsZXNTZWVkZWQucHVzaCgnQXBwb2ludG1lbnRzJyk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgcmVjb3Jkc0NyZWF0ZWQsXG4gICAgICAgIHRhYmxlc1NlZWRlZCxcbiAgICAgICAgZGF0YVNldFVzZWQ6IGRhdGFTZXQubmFtZVxuICAgICAgfTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKGBGYWlsZWQgdG8gc2VlZCB0ZXN0IGRhdGE6ICR7ZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiAnVW5rbm93biBlcnJvcid9YCk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIGFzeW5jIGNsZWFyQWxsRGF0YSgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCB0YWJsZXMgPSBbXG4gICAgICB0aGlzLnRhYmxlTmFtZXMuZG9jdG9yQmFzaWNJbmZvLFxuICAgICAgdGhpcy50YWJsZU5hbWVzLmRvY3RvclByb2ZpbGUsXG4gICAgICB0aGlzLnRhYmxlTmFtZXMuY29uc3VsdGF0aW9uU2VydmljZXMsXG4gICAgICB0aGlzLnRhYmxlTmFtZXMuZG9jdG9yQXZhaWxhYmlsaXR5LFxuICAgICAgdGhpcy50YWJsZU5hbWVzLnBhdGllbnRzLFxuICAgICAgdGhpcy50YWJsZU5hbWVzLmFwcG9pbnRtZW50c1xuICAgIF07XG5cbiAgICBmb3IgKGNvbnN0IHRhYmxlTmFtZSBvZiB0YWJsZXMpIHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGF3YWl0IHRoaXMuY2xlYXJUYWJsZSh0YWJsZU5hbWUpO1xuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgY29uc29sZS53YXJuKGBGYWlsZWQgdG8gY2xlYXIgdGFibGUgJHt0YWJsZU5hbWV9OmAsIGVycm9yKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwdWJsaWMgYXN5bmMgdmFsaWRhdGVEYXRhKCk6IFByb21pc2U8VmFsaWRhdGlvblJlc3VsdD4ge1xuICAgIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcbiAgICBjb25zdCB3YXJuaW5nczogc3RyaW5nW10gPSBbXTtcbiAgICBsZXQgdG90YWxSZWNvcmRzID0gMDtcbiAgICBsZXQgdmFsaWRSZWNvcmRzID0gMDtcbiAgICBjb25zdCB0YWJsZXNDaGVja2VkOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIFZhbGlkYXRlIGRvY3RvciBiYXNpYyBpbmZvXG4gICAgICBjb25zdCBiYXNpY0luZm9SZWNvcmRzID0gYXdhaXQgdGhpcy5zY2FuVGFibGUodGhpcy50YWJsZU5hbWVzLmRvY3RvckJhc2ljSW5mbyk7XG4gICAgICB0b3RhbFJlY29yZHMgKz0gYmFzaWNJbmZvUmVjb3Jkcy5sZW5ndGg7XG4gICAgICB0YWJsZXNDaGVja2VkLnB1c2goJ0RvY3RvckJhc2ljSW5mbycpO1xuXG4gICAgICBmb3IgKGNvbnN0IHJlY29yZCBvZiBiYXNpY0luZm9SZWNvcmRzKSB7XG4gICAgICAgIGNvbnN0IHZhbGlkYXRpb24gPSB0aGlzLnZhbGlkYXRlRG9jdG9yQmFzaWNJbmZvKHJlY29yZCk7XG4gICAgICAgIGlmICh2YWxpZGF0aW9uLnZhbGlkKSB7XG4gICAgICAgICAgdmFsaWRSZWNvcmRzKys7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goLi4udmFsaWRhdGlvbi5lcnJvcnMpO1xuICAgICAgICB9XG4gICAgICAgIHdhcm5pbmdzLnB1c2goLi4udmFsaWRhdGlvbi53YXJuaW5ncyk7XG4gICAgICB9XG5cbiAgICAgIC8vIFZhbGlkYXRlIGRvY3RvciBwcm9maWxlc1xuICAgICAgY29uc3QgcHJvZmlsZVJlY29yZHMgPSBhd2FpdCB0aGlzLnNjYW5UYWJsZSh0aGlzLnRhYmxlTmFtZXMuZG9jdG9yUHJvZmlsZSk7XG4gICAgICB0b3RhbFJlY29yZHMgKz0gcHJvZmlsZVJlY29yZHMubGVuZ3RoO1xuICAgICAgdGFibGVzQ2hlY2tlZC5wdXNoKCdEb2N0b3JQcm9maWxlJyk7XG5cbiAgICAgIGZvciAoY29uc3QgcmVjb3JkIG9mIHByb2ZpbGVSZWNvcmRzKSB7XG4gICAgICAgIGNvbnN0IHZhbGlkYXRpb24gPSB0aGlzLnZhbGlkYXRlRG9jdG9yUHJvZmlsZShyZWNvcmQpO1xuICAgICAgICBpZiAodmFsaWRhdGlvbi52YWxpZCkge1xuICAgICAgICAgIHZhbGlkUmVjb3JkcysrO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGVycm9ycy5wdXNoKC4uLnZhbGlkYXRpb24uZXJyb3JzKTtcbiAgICAgICAgfVxuICAgICAgICB3YXJuaW5ncy5wdXNoKC4uLnZhbGlkYXRpb24ud2FybmluZ3MpO1xuICAgICAgfVxuXG4gICAgICAvLyBWYWxpZGF0ZSByZWZlcmVudGlhbCBpbnRlZ3JpdHlcbiAgICAgIGNvbnN0IGludGVncml0eUVycm9ycyA9IGF3YWl0IHRoaXMudmFsaWRhdGVSZWZlcmVudGlhbEludGVncml0eSgpO1xuICAgICAgZXJyb3JzLnB1c2goLi4uaW50ZWdyaXR5RXJyb3JzKTtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgdmFsaWQ6IGVycm9ycy5sZW5ndGggPT09IDAsXG4gICAgICAgIGVycm9ycyxcbiAgICAgICAgd2FybmluZ3MsXG4gICAgICAgIHN1bW1hcnk6IHtcbiAgICAgICAgICB0b3RhbFJlY29yZHMsXG4gICAgICAgICAgdmFsaWRSZWNvcmRzLFxuICAgICAgICAgIGludmFsaWRSZWNvcmRzOiB0b3RhbFJlY29yZHMgLSB2YWxpZFJlY29yZHMsXG4gICAgICAgICAgdGFibGVzQ2hlY2tlZFxuICAgICAgICB9XG4gICAgICB9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICB2YWxpZDogZmFsc2UsXG4gICAgICAgIGVycm9yczogW2BWYWxpZGF0aW9uIGZhaWxlZDogJHtlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6ICdVbmtub3duIGVycm9yJ31gXSxcbiAgICAgICAgd2FybmluZ3MsXG4gICAgICAgIHN1bW1hcnk6IHtcbiAgICAgICAgICB0b3RhbFJlY29yZHMsXG4gICAgICAgICAgdmFsaWRSZWNvcmRzLFxuICAgICAgICAgIGludmFsaWRSZWNvcmRzOiB0b3RhbFJlY29yZHMgLSB2YWxpZFJlY29yZHMsXG4gICAgICAgICAgdGFibGVzQ2hlY2tlZFxuICAgICAgICB9XG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgZ2V0VGVzdERhdGFTZXQodHlwZTogc3RyaW5nKTogVGVzdERhdGFTZXQge1xuICAgIHN3aXRjaCAodHlwZSkge1xuICAgICAgY2FzZSAnYmFzaWMnOlxuICAgICAgICByZXR1cm4gdGhpcy5nZXRCYXNpY1Rlc3REYXRhU2V0KCk7XG4gICAgICBjYXNlICdjb21wcmVoZW5zaXZlJzpcbiAgICAgICAgcmV0dXJuIHRoaXMuZ2V0Q29tcHJlaGVuc2l2ZVRlc3REYXRhU2V0KCk7XG4gICAgICBjYXNlICdlZGdlLWNhc2VzJzpcbiAgICAgICAgcmV0dXJuIHRoaXMuZ2V0RWRnZUNhc2VzVGVzdERhdGFTZXQoKTtcbiAgICAgIGRlZmF1bHQ6XG4gICAgICAgIHJldHVybiB0aGlzLmdldEJhc2ljVGVzdERhdGFTZXQoKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGdldEJhc2ljVGVzdERhdGFTZXQoKTogVGVzdERhdGFTZXQge1xuICAgIHJldHVybiB7XG4gICAgICBuYW1lOiAnQmFzaWMgVGVzdCBEYXRhJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnQmFzaWMgc2V0IG9mIHRlc3QgZGF0YSBmb3IgZGV2ZWxvcG1lbnQnLFxuICAgICAgZG9jdG9yczogW1xuICAgICAgICB7XG4gICAgICAgICAgYmFzaWNJbmZvOiB7XG4gICAgICAgICAgICBkb2N0b3JJZDogJ2RvYy0wMDEnLFxuICAgICAgICAgICAgbmFtZTogJ0RyLiBTYXJhaCBKb2huc29uJyxcbiAgICAgICAgICAgIHRpdGxlOiAnQ2xpbmljYWwgUHN5Y2hvbG9naXN0JyxcbiAgICAgICAgICAgIGxvY2F0aW9uOiAnTmV3IFlvcmssIE5ZJyxcbiAgICAgICAgICAgIHJhdGluZzogNC44LFxuICAgICAgICAgICAgeWVhcnNFeHBlcmllbmNlOiAxMixcbiAgICAgICAgICAgIGltYWdlUGF0aDogJ3B1YmxpYy9pbWFnZXMvZG9jdG9yMS5wbmcnXG4gICAgICAgICAgfSxcbiAgICAgICAgICBwcm9maWxlOiB7XG4gICAgICAgICAgICBkb2N0b3JJZDogJ2RvYy0wMDEnLFxuICAgICAgICAgICAgZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uOiAnUGhEIENsaW5pY2FsIFBzeWNob2xvZ3ksIENvbHVtYmlhIFVuaXZlcnNpdHknLFxuICAgICAgICAgICAgc3BlY2lhbHRpZXM6IFsnYW54aWV0eScsICdkZXByZXNzaW9uJywgJ2NvZ25pdGl2ZSB0aGVyYXB5J10sXG4gICAgICAgICAgICBiaW86ICdEci4gSm9obnNvbiBpcyBhIGxpY2Vuc2VkIGNsaW5pY2FsIHBzeWNob2xvZ2lzdCB3aXRoIG92ZXIgMTIgeWVhcnMgb2YgZXhwZXJpZW5jZSBoZWxwaW5nIHBhdGllbnRzIG92ZXJjb21lIGFueGlldHkgYW5kIGRlcHJlc3Npb24uJyxcbiAgICAgICAgICAgIHByb2ZpbGVJbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL2RvY3RvcjFfcHJvZmlsZS5wbmcnLFxuICAgICAgICAgICAgcmV2aWV3czogW1xuICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgcmV2aWV3ZXJOYW1lOiAnSm9obiBTbWl0aCcsXG4gICAgICAgICAgICAgICAgcmF0aW5nOiA1LFxuICAgICAgICAgICAgICAgIGNvbW1lbnQ6ICdFeGNlbGxlbnQgdGhlcmFwaXN0LCB2ZXJ5IHVuZGVyc3RhbmRpbmcgYW5kIGhlbHBmdWwuJyxcbiAgICAgICAgICAgICAgICByZXZpZXdlckltYWdlUGF0aDogJ3B1YmxpYy9pbWFnZXMvcGF0aWVudDEucG5nJyxcbiAgICAgICAgICAgICAgICBkYXRlOiAnMjAyNC0wMS0xNSdcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXVxuICAgICAgICAgIH0sXG4gICAgICAgICAgc2VydmljZXM6IFtcbiAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgZG9jdG9ySWQ6ICdkb2MtMDAxJyxcbiAgICAgICAgICAgICAgdHlwZTogJ3ZpZGVvJyxcbiAgICAgICAgICAgICAgcHJpY2VQZXJIb3VyOiAxNTAwMCxcbiAgICAgICAgICAgICAgZGlzcGxheU5hbWU6ICdWaWRlbyBDb25zdWx0YXRpb24nLFxuICAgICAgICAgICAgICBkZXNjcmlwdGlvbjogJ0hpZ2gtcXVhbGl0eSB2aWRlbyBjb25zdWx0YXRpb24gd2l0aCBzY3JlZW4gc2hhcmluZycsXG4gICAgICAgICAgICAgIGR1cmF0aW9uOiA2MCxcbiAgICAgICAgICAgICAgaWNvblBhdGg6ICdwdWJsaWMvaW1hZ2VzL3ZpZGVvY2FtLnN2ZycsXG4gICAgICAgICAgICAgIGlzRW5hYmxlZDogdHJ1ZVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgZG9jdG9ySWQ6ICdkb2MtMDAxJyxcbiAgICAgICAgICAgICAgdHlwZTogJ2NoYXQnLFxuICAgICAgICAgICAgICBwcmljZVBlckhvdXI6IDEwMDAwLFxuICAgICAgICAgICAgICBkaXNwbGF5TmFtZTogJ0NoYXQgQ29uc3VsdGF0aW9uJyxcbiAgICAgICAgICAgICAgZGVzY3JpcHRpb246ICdUZXh0LWJhc2VkIGNvbnN1bHRhdGlvbiBmb3Igb25nb2luZyBzdXBwb3J0JyxcbiAgICAgICAgICAgICAgZHVyYXRpb246IDQ1LFxuICAgICAgICAgICAgICBpY29uUGF0aDogJ3B1YmxpYy9pbWFnZXMvY2hhdC5zdmcnLFxuICAgICAgICAgICAgICBpc0VuYWJsZWQ6IHRydWVcbiAgICAgICAgICAgIH1cbiAgICAgICAgICBdLFxuICAgICAgICAgIGF2YWlsYWJpbGl0eToge1xuICAgICAgICAgICAgZG9jdG9ySWQ6ICdkb2MtMDAxJyxcbiAgICAgICAgICAgIGF2YWlsYWJsZURheXM6IFsnTW9uZGF5JywgJ1R1ZXNkYXknLCAnV2VkbmVzZGF5JywgJ1RodXJzZGF5JywgJ0ZyaWRheSddLFxuICAgICAgICAgICAgd29ya1N0YXJ0VGltZTogJzA5OjAwIEFNJyxcbiAgICAgICAgICAgIHdvcmtFbmRUaW1lOiAnMDU6MDAgUE0nLFxuICAgICAgICAgICAgdGltZXpvbmU6ICdBbWVyaWNhL05ld19Zb3JrJyxcbiAgICAgICAgICAgIGlzUmVjdXJyaW5nOiB0cnVlLFxuICAgICAgICAgICAgdGltZVNsb3RzOiBbXVxuICAgICAgICAgIH1cbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIGJhc2ljSW5mbzoge1xuICAgICAgICAgICAgZG9jdG9ySWQ6ICdkb2MtMDAyJyxcbiAgICAgICAgICAgIG5hbWU6ICdEci4gTWljaGFlbCBDaGVuJyxcbiAgICAgICAgICAgIHRpdGxlOiAnUHN5Y2hpYXRyaXN0JyxcbiAgICAgICAgICAgIGxvY2F0aW9uOiAnU2FuIEZyYW5jaXNjbywgQ0EnLFxuICAgICAgICAgICAgcmF0aW5nOiA0LjYsXG4gICAgICAgICAgICB5ZWFyc0V4cGVyaWVuY2U6IDgsXG4gICAgICAgICAgICBpbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL2RvY3RvcjIucG5nJ1xuICAgICAgICAgIH0sXG4gICAgICAgICAgcHJvZmlsZToge1xuICAgICAgICAgICAgZG9jdG9ySWQ6ICdkb2MtMDAyJyxcbiAgICAgICAgICAgIGVkdWNhdGlvbmFsUXVhbGlmaWNhdGlvbjogJ01EIFBzeWNoaWF0cnksIFVDU0YnLFxuICAgICAgICAgICAgc3BlY2lhbHRpZXM6IFsnYmlwb2xhciBkaXNvcmRlcicsICdBREhEJywgJ21lZGljYXRpb24gbWFuYWdlbWVudCddLFxuICAgICAgICAgICAgYmlvOiAnRHIuIENoZW4gc3BlY2lhbGl6ZXMgaW4gcHN5Y2hpYXRyaWMgbWVkaWNhdGlvbiBtYW5hZ2VtZW50IGFuZCB0cmVhdG1lbnQgb2YgbW9vZCBkaXNvcmRlcnMuJyxcbiAgICAgICAgICAgIHByb2ZpbGVJbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL2RvY3RvcjJfcHJvZmlsZS5wbmcnLFxuICAgICAgICAgICAgcmV2aWV3czogW11cbiAgICAgICAgICB9LFxuICAgICAgICAgIHNlcnZpY2VzOiBbXG4gICAgICAgICAgICB7XG4gICAgICAgICAgICAgIGRvY3RvcklkOiAnZG9jLTAwMicsXG4gICAgICAgICAgICAgIHR5cGU6ICd2aWRlbycsXG4gICAgICAgICAgICAgIHByaWNlUGVySG91cjogMjAwMDAsXG4gICAgICAgICAgICAgIGRpc3BsYXlOYW1lOiAnUHN5Y2hpYXRyaWMgQ29uc3VsdGF0aW9uJyxcbiAgICAgICAgICAgICAgZGVzY3JpcHRpb246ICdDb21wcmVoZW5zaXZlIHBzeWNoaWF0cmljIGV2YWx1YXRpb24gYW5kIG1lZGljYXRpb24gbWFuYWdlbWVudCcsXG4gICAgICAgICAgICAgIGR1cmF0aW9uOiA2MCxcbiAgICAgICAgICAgICAgaWNvblBhdGg6ICdwdWJsaWMvaW1hZ2VzL3ZpZGVvY2FtLnN2ZycsXG4gICAgICAgICAgICAgIGlzRW5hYmxlZDogdHJ1ZVxuICAgICAgICAgICAgfVxuICAgICAgICAgIF0sXG4gICAgICAgICAgYXZhaWxhYmlsaXR5OiB7XG4gICAgICAgICAgICBkb2N0b3JJZDogJ2RvYy0wMDInLFxuICAgICAgICAgICAgYXZhaWxhYmxlRGF5czogWydNb25kYXknLCAnV2VkbmVzZGF5JywgJ0ZyaWRheSddLFxuICAgICAgICAgICAgd29ya1N0YXJ0VGltZTogJzEwOjAwIEFNJyxcbiAgICAgICAgICAgIHdvcmtFbmRUaW1lOiAnMDQ6MDAgUE0nLFxuICAgICAgICAgICAgdGltZXpvbmU6ICdBbWVyaWNhL0xvc19BbmdlbGVzJyxcbiAgICAgICAgICAgIGlzUmVjdXJyaW5nOiB0cnVlLFxuICAgICAgICAgICAgdGltZVNsb3RzOiBbXVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgXSxcbiAgICAgIHBhdGllbnRzOiBbXG4gICAgICAgIHtcbiAgICAgICAgICBwYXRpZW50SWQ6ICdwYXQtMDAxJyxcbiAgICAgICAgICBlbWFpbDogJ3Rlc3QtcGF0aWVudEBleGFtcGxlLmNvbScsXG4gICAgICAgICAgZmlyc3ROYW1lOiAnVGVzdCcsXG4gICAgICAgICAgbGFzdE5hbWU6ICdQYXRpZW50JyxcbiAgICAgICAgICBkYXRlT2ZCaXJ0aDogJzE5OTAtMDEtMDEnLFxuICAgICAgICAgIHBob25lOiAnKzEtNTU1LTAxMjMnXG4gICAgICAgIH1cbiAgICAgIF1cbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBnZXRDb21wcmVoZW5zaXZlVGVzdERhdGFTZXQoKTogVGVzdERhdGFTZXQge1xuICAgIGNvbnN0IGJhc2ljRGF0YSA9IHRoaXMuZ2V0QmFzaWNUZXN0RGF0YVNldCgpO1xuICAgIFxuICAgIC8vIEFkZCBtb3JlIGRvY3RvcnMgYW5kIGNvbXByZWhlbnNpdmUgZGF0YVxuICAgIGJhc2ljRGF0YS5kb2N0b3JzLnB1c2goXG4gICAgICB7XG4gICAgICAgIGJhc2ljSW5mbzoge1xuICAgICAgICAgIGRvY3RvcklkOiAnZG9jLTAwMycsXG4gICAgICAgICAgbmFtZTogJ0RyLiBFbWlseSBSb2RyaWd1ZXonLFxuICAgICAgICAgIHRpdGxlOiAnTWFycmlhZ2UgYW5kIEZhbWlseSBUaGVyYXBpc3QnLFxuICAgICAgICAgIGxvY2F0aW9uOiAnQXVzdGluLCBUWCcsXG4gICAgICAgICAgcmF0aW5nOiA0LjksXG4gICAgICAgICAgeWVhcnNFeHBlcmllbmNlOiAxNSxcbiAgICAgICAgICBpbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL2RvY3RvcjMucG5nJ1xuICAgICAgICB9LFxuICAgICAgICBwcm9maWxlOiB7XG4gICAgICAgICAgZG9jdG9ySWQ6ICdkb2MtMDAzJyxcbiAgICAgICAgICBlZHVjYXRpb25hbFF1YWxpZmljYXRpb246ICdNUyBNYXJyaWFnZSBhbmQgRmFtaWx5IFRoZXJhcHksIFVuaXZlcnNpdHkgb2YgVGV4YXMnLFxuICAgICAgICAgIHNwZWNpYWx0aWVzOiBbJ2NvdXBsZXMgdGhlcmFweScsICdmYW1pbHkgdGhlcmFweScsICdyZWxhdGlvbnNoaXAgY291bnNlbGluZyddLFxuICAgICAgICAgIGJpbzogJ0RyLiBSb2RyaWd1ZXogaGFzIGV4dGVuc2l2ZSBleHBlcmllbmNlIGluIGhlbHBpbmcgY291cGxlcyBhbmQgZmFtaWxpZXMgaW1wcm92ZSB0aGVpciByZWxhdGlvbnNoaXBzLicsXG4gICAgICAgICAgcHJvZmlsZUltYWdlUGF0aDogJ3B1YmxpYy9pbWFnZXMvZG9jdG9yM19wcm9maWxlLnBuZycsXG4gICAgICAgICAgcmV2aWV3czogW1xuICAgICAgICAgICAge1xuICAgICAgICAgICAgICByZXZpZXdlck5hbWU6ICdKYW5lIERvZScsXG4gICAgICAgICAgICAgIHJhdGluZzogNSxcbiAgICAgICAgICAgICAgY29tbWVudDogJ1NhdmVkIG91ciBtYXJyaWFnZSEgSGlnaGx5IHJlY29tbWVuZC4nLFxuICAgICAgICAgICAgICByZXZpZXdlckltYWdlUGF0aDogJ3B1YmxpYy9pbWFnZXMvcGF0aWVudDIucG5nJyxcbiAgICAgICAgICAgICAgZGF0ZTogJzIwMjQtMDItMDEnXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAge1xuICAgICAgICAgICAgICByZXZpZXdlck5hbWU6ICdCb2IgV2lsc29uJyxcbiAgICAgICAgICAgICAgcmF0aW5nOiA0LFxuICAgICAgICAgICAgICBjb21tZW50OiAnVmVyeSBwcm9mZXNzaW9uYWwgYW5kIGluc2lnaHRmdWwuJyxcbiAgICAgICAgICAgICAgcmV2aWV3ZXJJbWFnZVBhdGg6ICdwdWJsaWMvaW1hZ2VzL3BhdGllbnQzLnBuZycsXG4gICAgICAgICAgICAgIGRhdGU6ICcyMDI0LTAxLTIwJ1xuICAgICAgICAgICAgfVxuICAgICAgICAgIF1cbiAgICAgICAgfSxcbiAgICAgICAgc2VydmljZXM6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICBkb2N0b3JJZDogJ2RvYy0wMDMnLFxuICAgICAgICAgICAgdHlwZTogJ3ZpZGVvJyxcbiAgICAgICAgICAgIHByaWNlUGVySG91cjogMTgwMDAsXG4gICAgICAgICAgICBkaXNwbGF5TmFtZTogJ0NvdXBsZXMgVGhlcmFweScsXG4gICAgICAgICAgICBkZXNjcmlwdGlvbjogJ1ZpZGVvLWJhc2VkIGNvdXBsZXMgdGhlcmFweSBzZXNzaW9ucycsXG4gICAgICAgICAgICBkdXJhdGlvbjogOTAsXG4gICAgICAgICAgICBpY29uUGF0aDogJ3B1YmxpYy9pbWFnZXMvdmlkZW9jYW0uc3ZnJyxcbiAgICAgICAgICAgIGlzRW5hYmxlZDogdHJ1ZVxuICAgICAgICAgIH0sXG4gICAgICAgICAge1xuICAgICAgICAgICAgZG9jdG9ySWQ6ICdkb2MtMDAzJyxcbiAgICAgICAgICAgIHR5cGU6ICdpbi1wZXJzb24nLFxuICAgICAgICAgICAgcHJpY2VQZXJIb3VyOiAyMjAwMCxcbiAgICAgICAgICAgIGRpc3BsYXlOYW1lOiAnSW4tUGVyc29uIEZhbWlseSBUaGVyYXB5JyxcbiAgICAgICAgICAgIGRlc2NyaXB0aW9uOiAnSW4tcGVyc29uIGZhbWlseSB0aGVyYXB5IHNlc3Npb25zJyxcbiAgICAgICAgICAgIGR1cmF0aW9uOiA5MCxcbiAgICAgICAgICAgIGljb25QYXRoOiAncHVibGljL2ltYWdlcy9wZXJzb24uc3ZnJyxcbiAgICAgICAgICAgIGlzRW5hYmxlZDogdHJ1ZVxuICAgICAgICAgIH1cbiAgICAgICAgXSxcbiAgICAgICAgYXZhaWxhYmlsaXR5OiB7XG4gICAgICAgICAgZG9jdG9ySWQ6ICdkb2MtMDAzJyxcbiAgICAgICAgICBhdmFpbGFibGVEYXlzOiBbJ1R1ZXNkYXknLCAnVGh1cnNkYXknLCAnU2F0dXJkYXknXSxcbiAgICAgICAgICB3b3JrU3RhcnRUaW1lOiAnMTE6MDAgQU0nLFxuICAgICAgICAgIHdvcmtFbmRUaW1lOiAnMDc6MDAgUE0nLFxuICAgICAgICAgIHRpbWV6b25lOiAnQW1lcmljYS9DaGljYWdvJyxcbiAgICAgICAgICBpc1JlY3VycmluZzogdHJ1ZSxcbiAgICAgICAgICB0aW1lU2xvdHM6IFtdXG4gICAgICAgIH1cbiAgICAgIH1cbiAgICApO1xuXG4gICAgLy8gQWRkIG1vcmUgcGF0aWVudHNcbiAgICBiYXNpY0RhdGEucGF0aWVudHM/LnB1c2goXG4gICAgICB7XG4gICAgICAgIHBhdGllbnRJZDogJ3BhdC0wMDInLFxuICAgICAgICBlbWFpbDogJ3BhdGllbnQyQGV4YW1wbGUuY29tJyxcbiAgICAgICAgZmlyc3ROYW1lOiAnQWxpY2UnLFxuICAgICAgICBsYXN0TmFtZTogJ0pvaG5zb24nLFxuICAgICAgICBkYXRlT2ZCaXJ0aDogJzE5ODUtMDUtMTUnLFxuICAgICAgICBwaG9uZTogJysxLTU1NS0wMTI0J1xuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgcGF0aWVudElkOiAncGF0LTAwMycsXG4gICAgICAgIGVtYWlsOiAncGF0aWVudDNAZXhhbXBsZS5jb20nLFxuICAgICAgICBmaXJzdE5hbWU6ICdCb2InLFxuICAgICAgICBsYXN0TmFtZTogJ1NtaXRoJyxcbiAgICAgICAgZGF0ZU9mQmlydGg6ICcxOTkyLTA4LTIyJyxcbiAgICAgICAgcGhvbmU6ICcrMS01NTUtMDEyNSdcbiAgICAgIH1cbiAgICApO1xuXG4gICAgLy8gQWRkIGFwcG9pbnRtZW50c1xuICAgIGJhc2ljRGF0YS5hcHBvaW50bWVudHMgPSBbXG4gICAgICB7XG4gICAgICAgIGFwcG9pbnRtZW50SWQ6ICdhcHQtMDAxJyxcbiAgICAgICAgcGF0aWVudElkOiAncGF0LTAwMScsXG4gICAgICAgIGRvY3RvcklkOiAnZG9jLTAwMScsXG4gICAgICAgIGRhdGVUaW1lOiAnMjAyNC0wMy0xNVQxMDowMDowMFonLFxuICAgICAgICBzdGF0dXM6ICdzY2hlZHVsZWQnLFxuICAgICAgICBzZXJ2aWNlVHlwZTogJ3ZpZGVvJ1xuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgYXBwb2ludG1lbnRJZDogJ2FwdC0wMDInLFxuICAgICAgICBwYXRpZW50SWQ6ICdwYXQtMDAyJyxcbiAgICAgICAgZG9jdG9ySWQ6ICdkb2MtMDAzJyxcbiAgICAgICAgZGF0ZVRpbWU6ICcyMDI0LTAzLTE2VDE0OjAwOjAwWicsXG4gICAgICAgIHN0YXR1czogJ3NjaGVkdWxlZCcsXG4gICAgICAgIHNlcnZpY2VUeXBlOiAndmlkZW8nXG4gICAgICB9XG4gICAgXTtcblxuICAgIHJldHVybiB7XG4gICAgICAuLi5iYXNpY0RhdGEsXG4gICAgICBuYW1lOiAnQ29tcHJlaGVuc2l2ZSBUZXN0IERhdGEnLFxuICAgICAgZGVzY3JpcHRpb246ICdDb21wcmVoZW5zaXZlIHNldCBvZiB0ZXN0IGRhdGEgd2l0aCBtdWx0aXBsZSBkb2N0b3JzLCBwYXRpZW50cywgYW5kIGFwcG9pbnRtZW50cydcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBnZXRFZGdlQ2FzZXNUZXN0RGF0YVNldCgpOiBUZXN0RGF0YVNldCB7XG4gICAgcmV0dXJuIHtcbiAgICAgIG5hbWU6ICdFZGdlIENhc2VzIFRlc3QgRGF0YScsXG4gICAgICBkZXNjcmlwdGlvbjogJ1Rlc3QgZGF0YSB3aXRoIGVkZ2UgY2FzZXMgYW5kIGJvdW5kYXJ5IGNvbmRpdGlvbnMnLFxuICAgICAgZG9jdG9yczogW1xuICAgICAgICB7XG4gICAgICAgICAgYmFzaWNJbmZvOiB7XG4gICAgICAgICAgICBkb2N0b3JJZDogJ2RvYy1lZGdlLTAwMScsXG4gICAgICAgICAgICBuYW1lOiAnRHIuIFRlc3QgRWRnZS1DYXNlJyxcbiAgICAgICAgICAgIHRpdGxlOiAnU3BlY2lhbGlzdCB3aXRoIFZlcnkgTG9uZyBUaXRsZSBUaGF0IFRlc3RzIFVJIEJvdW5kYXJpZXMnLFxuICAgICAgICAgICAgbG9jYXRpb246ICdWZXJ5IExvbmcgTG9jYXRpb24gTmFtZSBUaGF0IFRlc3RzIERhdGFiYXNlIExpbWl0cywgU3RhdGUnLFxuICAgICAgICAgICAgcmF0aW5nOiA1LjAsXG4gICAgICAgICAgICB5ZWFyc0V4cGVyaWVuY2U6IDUwLFxuICAgICAgICAgICAgaW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy9kb2N0b3JfZWRnZS5wbmcnXG4gICAgICAgICAgfSxcbiAgICAgICAgICBwcm9maWxlOiB7XG4gICAgICAgICAgICBkb2N0b3JJZDogJ2RvYy1lZGdlLTAwMScsXG4gICAgICAgICAgICBlZHVjYXRpb25hbFF1YWxpZmljYXRpb246ICdNdWx0aXBsZSBkZWdyZWVzIHdpdGggdmVyeSBsb25nIHF1YWxpZmljYXRpb24gdGV4dCB0aGF0IHRlc3RzIGZpZWxkIGxpbWl0cycsXG4gICAgICAgICAgICBzcGVjaWFsdGllczogWydzcGVjaWFsdHkxJywgJ3NwZWNpYWx0eTInLCAnc3BlY2lhbHR5MycsICdzcGVjaWFsdHk0JywgJ3NwZWNpYWx0eTUnXSxcbiAgICAgICAgICAgIGJpbzogJ1RoaXMgaXMgYSB2ZXJ5IGxvbmcgYmlvZ3JhcGh5IHRoYXQgdGVzdHMgdGhlIGxpbWl0cyBvZiB0aGUgYmlvIGZpZWxkIGFuZCBlbnN1cmVzIHRoYXQgdGhlIHN5c3RlbSBjYW4gaGFuZGxlIGxhcmdlIGFtb3VudHMgb2YgdGV4dCB3aXRob3V0IGJyZWFraW5nLiAnLnJlcGVhdCgxMCksXG4gICAgICAgICAgICBwcm9maWxlSW1hZ2VQYXRoOiAncHVibGljL2ltYWdlcy9kb2N0b3JfZWRnZV9wcm9maWxlLnBuZycsXG4gICAgICAgICAgICByZXZpZXdzOiBbXVxuICAgICAgICAgIH0sXG4gICAgICAgICAgc2VydmljZXM6IFtdLFxuICAgICAgICAgIGF2YWlsYWJpbGl0eToge1xuICAgICAgICAgICAgZG9jdG9ySWQ6ICdkb2MtZWRnZS0wMDEnLFxuICAgICAgICAgICAgYXZhaWxhYmxlRGF5czogWydNb25kYXknLCAnVHVlc2RheScsICdXZWRuZXNkYXknLCAnVGh1cnNkYXknLCAnRnJpZGF5JywgJ1NhdHVyZGF5JywgJ1N1bmRheSddLFxuICAgICAgICAgICAgd29ya1N0YXJ0VGltZTogJzAwOjAwIEFNJyxcbiAgICAgICAgICAgIHdvcmtFbmRUaW1lOiAnMTE6NTkgUE0nLFxuICAgICAgICAgICAgdGltZXpvbmU6ICdVVEMnLFxuICAgICAgICAgICAgaXNSZWN1cnJpbmc6IHRydWUsXG4gICAgICAgICAgICB0aW1lU2xvdHM6IFtdXG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICBdXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgc2VlZERvY3RvckJhc2ljSW5mbyhkYXRhOiBhbnkpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBjb21tYW5kID0gbmV3IFB1dEl0ZW1Db21tYW5kKHtcbiAgICAgIFRhYmxlTmFtZTogdGhpcy50YWJsZU5hbWVzLmRvY3RvckJhc2ljSW5mbyxcbiAgICAgIEl0ZW06IG1hcnNoYWxsKGRhdGEpXG4gICAgfSk7XG4gICAgYXdhaXQgdGhpcy5keW5hbW9DbGllbnQuc2VuZChjb21tYW5kKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgc2VlZERvY3RvclByb2ZpbGUoZGF0YTogYW55KTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgY29tbWFuZCA9IG5ldyBQdXRJdGVtQ29tbWFuZCh7XG4gICAgICBUYWJsZU5hbWU6IHRoaXMudGFibGVOYW1lcy5kb2N0b3JQcm9maWxlLFxuICAgICAgSXRlbTogbWFyc2hhbGwoZGF0YSlcbiAgICB9KTtcbiAgICBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKGNvbW1hbmQpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBzZWVkQ29uc3VsdGF0aW9uU2VydmljZShkYXRhOiBhbnkpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBjb21tYW5kID0gbmV3IFB1dEl0ZW1Db21tYW5kKHtcbiAgICAgIFRhYmxlTmFtZTogdGhpcy50YWJsZU5hbWVzLmNvbnN1bHRhdGlvblNlcnZpY2VzLFxuICAgICAgSXRlbTogbWFyc2hhbGwoZGF0YSlcbiAgICB9KTtcbiAgICBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKGNvbW1hbmQpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBzZWVkRG9jdG9yQXZhaWxhYmlsaXR5KGRhdGE6IGFueSk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IGNvbW1hbmQgPSBuZXcgUHV0SXRlbUNvbW1hbmQoe1xuICAgICAgVGFibGVOYW1lOiB0aGlzLnRhYmxlTmFtZXMuZG9jdG9yQXZhaWxhYmlsaXR5LFxuICAgICAgSXRlbTogbWFyc2hhbGwoZGF0YSlcbiAgICB9KTtcbiAgICBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKGNvbW1hbmQpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBzZWVkUGF0aWVudChkYXRhOiBhbnkpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBjb21tYW5kID0gbmV3IFB1dEl0ZW1Db21tYW5kKHtcbiAgICAgIFRhYmxlTmFtZTogdGhpcy50YWJsZU5hbWVzLnBhdGllbnRzLFxuICAgICAgSXRlbTogbWFyc2hhbGwoZGF0YSlcbiAgICB9KTtcbiAgICBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKGNvbW1hbmQpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBzZWVkQXBwb2ludG1lbnQoZGF0YTogYW55KTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgY29tbWFuZCA9IG5ldyBQdXRJdGVtQ29tbWFuZCh7XG4gICAgICBUYWJsZU5hbWU6IHRoaXMudGFibGVOYW1lcy5hcHBvaW50bWVudHMsXG4gICAgICBJdGVtOiBtYXJzaGFsbChkYXRhKVxuICAgIH0pO1xuICAgIGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQoY29tbWFuZCk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGNsZWFyVGFibGUodGFibGVOYW1lOiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBzY2FuQ29tbWFuZCA9IG5ldyBTY2FuQ29tbWFuZCh7XG4gICAgICBUYWJsZU5hbWU6IHRhYmxlTmFtZSxcbiAgICAgIFByb2plY3Rpb25FeHByZXNzaW9uOiAnZG9jdG9ySWQsIHBhdGllbnRJZCwgYXBwb2ludG1lbnRJZCcgLy8gR2V0IHByaW1hcnkga2V5c1xuICAgIH0pO1xuXG4gICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgdGhpcy5keW5hbW9DbGllbnQuc2VuZChzY2FuQ29tbWFuZCk7XG4gICAgXG4gICAgaWYgKHJlc3VsdC5JdGVtcyAmJiByZXN1bHQuSXRlbXMubGVuZ3RoID4gMCkge1xuICAgICAgLy8gRGVsZXRlIGl0ZW1zIGluIGJhdGNoZXNcbiAgICAgIGNvbnN0IGJhdGNoU2l6ZSA9IDI1OyAvLyBEeW5hbW9EQiBiYXRjaCB3cml0ZSBsaW1pdFxuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCByZXN1bHQuSXRlbXMubGVuZ3RoOyBpICs9IGJhdGNoU2l6ZSkge1xuICAgICAgICBjb25zdCBiYXRjaCA9IHJlc3VsdC5JdGVtcy5zbGljZShpLCBpICsgYmF0Y2hTaXplKTtcbiAgICAgICAgY29uc3QgZGVsZXRlUmVxdWVzdHMgPSBiYXRjaC5tYXAoaXRlbSA9PiAoe1xuICAgICAgICAgIERlbGV0ZVJlcXVlc3Q6IHtcbiAgICAgICAgICAgIEtleTogdGhpcy5leHRyYWN0UHJpbWFyeUtleShpdGVtLCB0YWJsZU5hbWUpXG4gICAgICAgICAgfVxuICAgICAgICB9KSk7XG5cbiAgICAgICAgY29uc3QgYmF0Y2hDb21tYW5kID0gbmV3IEJhdGNoV3JpdGVJdGVtQ29tbWFuZCh7XG4gICAgICAgICAgUmVxdWVzdEl0ZW1zOiB7XG4gICAgICAgICAgICBbdGFibGVOYW1lXTogZGVsZXRlUmVxdWVzdHNcbiAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIGF3YWl0IHRoaXMuZHluYW1vQ2xpZW50LnNlbmQoYmF0Y2hDb21tYW5kKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGV4dHJhY3RQcmltYXJ5S2V5KGl0ZW06IGFueSwgdGFibGVOYW1lOiBzdHJpbmcpOiBhbnkge1xuICAgIC8vIEV4dHJhY3QgcHJpbWFyeSBrZXkgYmFzZWQgb24gdGFibGUgbmFtZVxuICAgIGlmICh0YWJsZU5hbWUuaW5jbHVkZXMoJ0RvY3RvckJhc2ljSW5mbycpIHx8IFxuICAgICAgICB0YWJsZU5hbWUuaW5jbHVkZXMoJ0RvY3RvclByb2ZpbGUnKSB8fCBcbiAgICAgICAgdGFibGVOYW1lLmluY2x1ZGVzKCdEb2N0b3JBdmFpbGFiaWxpdHknKSkge1xuICAgICAgcmV0dXJuIHsgZG9jdG9ySWQ6IGl0ZW0uZG9jdG9ySWQgfTtcbiAgICB9IGVsc2UgaWYgKHRhYmxlTmFtZS5pbmNsdWRlcygnQ29uc3VsdGF0aW9uU2VydmljZXMnKSkge1xuICAgICAgcmV0dXJuIHsgXG4gICAgICAgIGRvY3RvcklkOiBpdGVtLmRvY3RvcklkLFxuICAgICAgICB0eXBlOiBpdGVtLnR5cGUgXG4gICAgICB9O1xuICAgIH0gZWxzZSBpZiAodGFibGVOYW1lLmluY2x1ZGVzKCdQYXRpZW50cycpKSB7XG4gICAgICByZXR1cm4geyBwYXRpZW50SWQ6IGl0ZW0ucGF0aWVudElkIH07XG4gICAgfSBlbHNlIGlmICh0YWJsZU5hbWUuaW5jbHVkZXMoJ0FwcG9pbnRtZW50cycpKSB7XG4gICAgICByZXR1cm4geyBhcHBvaW50bWVudElkOiBpdGVtLmFwcG9pbnRtZW50SWQgfTtcbiAgICB9XG4gICAgXG4gICAgLy8gRGVmYXVsdDogcmV0dXJuIHRoZSBmaXJzdCBrZXlcbiAgICBjb25zdCBrZXlzID0gT2JqZWN0LmtleXMoaXRlbSk7XG4gICAgcmV0dXJuIHsgW2tleXNbMF1dOiBpdGVtW2tleXNbMF1dIH07XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHNjYW5UYWJsZSh0YWJsZU5hbWU6IHN0cmluZyk6IFByb21pc2U8YW55W10+IHtcbiAgICBjb25zdCBjb21tYW5kID0gbmV3IFNjYW5Db21tYW5kKHtcbiAgICAgIFRhYmxlTmFtZTogdGFibGVOYW1lXG4gICAgfSk7XG5cbiAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmR5bmFtb0NsaWVudC5zZW5kKGNvbW1hbmQpO1xuICAgIHJldHVybiByZXN1bHQuSXRlbXMgPyByZXN1bHQuSXRlbXMubWFwKGl0ZW0gPT4gdW5tYXJzaGFsbChpdGVtKSkgOiBbXTtcbiAgfVxuXG4gIHByaXZhdGUgdmFsaWRhdGVEb2N0b3JCYXNpY0luZm8ocmVjb3JkOiBhbnkpOiB7IHZhbGlkOiBib29sZWFuOyBlcnJvcnM6IHN0cmluZ1tdOyB3YXJuaW5nczogc3RyaW5nW10gfSB7XG4gICAgY29uc3QgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuICAgIGNvbnN0IHdhcm5pbmdzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgaWYgKCFyZWNvcmQuZG9jdG9ySWQpIGVycm9ycy5wdXNoKCdNaXNzaW5nIGRvY3RvcklkJyk7XG4gICAgaWYgKCFyZWNvcmQubmFtZSkgZXJyb3JzLnB1c2goJ01pc3NpbmcgbmFtZScpO1xuICAgIGlmICghcmVjb3JkLnRpdGxlKSBlcnJvcnMucHVzaCgnTWlzc2luZyB0aXRsZScpO1xuICAgIGlmICghcmVjb3JkLmxvY2F0aW9uKSBlcnJvcnMucHVzaCgnTWlzc2luZyBsb2NhdGlvbicpO1xuICAgIGlmICh0eXBlb2YgcmVjb3JkLnJhdGluZyAhPT0gJ251bWJlcicgfHwgcmVjb3JkLnJhdGluZyA8IDAgfHwgcmVjb3JkLnJhdGluZyA+IDUpIHtcbiAgICAgIGVycm9ycy5wdXNoKCdJbnZhbGlkIHJhdGluZyAobXVzdCBiZSAwLTUpJyk7XG4gICAgfVxuICAgIGlmICh0eXBlb2YgcmVjb3JkLnllYXJzRXhwZXJpZW5jZSAhPT0gJ251bWJlcicgfHwgcmVjb3JkLnllYXJzRXhwZXJpZW5jZSA8IDApIHtcbiAgICAgIGVycm9ycy5wdXNoKCdJbnZhbGlkIHllYXJzIG9mIGV4cGVyaWVuY2UnKTtcbiAgICB9XG5cbiAgICBpZiAocmVjb3JkLnJhdGluZyA8IDMpIHdhcm5pbmdzLnB1c2goJ0xvdyByYXRpbmcgZGV0ZWN0ZWQnKTtcbiAgICBpZiAocmVjb3JkLnllYXJzRXhwZXJpZW5jZSA+IDQwKSB3YXJuaW5ncy5wdXNoKCdWZXJ5IGhpZ2ggZXhwZXJpZW5jZSB5ZWFycycpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIHZhbGlkOiBlcnJvcnMubGVuZ3RoID09PSAwLFxuICAgICAgZXJyb3JzLFxuICAgICAgd2FybmluZ3NcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSB2YWxpZGF0ZURvY3RvclByb2ZpbGUocmVjb3JkOiBhbnkpOiB7IHZhbGlkOiBib29sZWFuOyBlcnJvcnM6IHN0cmluZ1tdOyB3YXJuaW5nczogc3RyaW5nW10gfSB7XG4gICAgY29uc3QgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuICAgIGNvbnN0IHdhcm5pbmdzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgaWYgKCFyZWNvcmQuZG9jdG9ySWQpIGVycm9ycy5wdXNoKCdNaXNzaW5nIGRvY3RvcklkJyk7XG4gICAgaWYgKCFyZWNvcmQuZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uKSBlcnJvcnMucHVzaCgnTWlzc2luZyBlZHVjYXRpb25hbCBxdWFsaWZpY2F0aW9uJyk7XG4gICAgaWYgKCFBcnJheS5pc0FycmF5KHJlY29yZC5zcGVjaWFsdGllcykgfHwgcmVjb3JkLnNwZWNpYWx0aWVzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ01pc3Npbmcgb3IgaW52YWxpZCBzcGVjaWFsdGllcycpO1xuICAgIH1cblxuICAgIGlmICghcmVjb3JkLmJpbyB8fCByZWNvcmQuYmlvLmxlbmd0aCA8IDUwKSB7XG4gICAgICB3YXJuaW5ncy5wdXNoKCdCaW8gaXMgdmVyeSBzaG9ydCcpO1xuICAgIH1cblxuICAgIHJldHVybiB7XG4gICAgICB2YWxpZDogZXJyb3JzLmxlbmd0aCA9PT0gMCxcbiAgICAgIGVycm9ycyxcbiAgICAgIHdhcm5pbmdzXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgdmFsaWRhdGVSZWZlcmVudGlhbEludGVncml0eSgpOiBQcm9taXNlPHN0cmluZ1tdPiB7XG4gICAgY29uc3QgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIEdldCBhbGwgZG9jdG9yIElEcyBmcm9tIGJhc2ljIGluZm9cbiAgICAgIGNvbnN0IGJhc2ljSW5mb1JlY29yZHMgPSBhd2FpdCB0aGlzLnNjYW5UYWJsZSh0aGlzLnRhYmxlTmFtZXMuZG9jdG9yQmFzaWNJbmZvKTtcbiAgICAgIGNvbnN0IGRvY3RvcklkcyA9IG5ldyBTZXQoYmFzaWNJbmZvUmVjb3Jkcy5tYXAociA9PiByLmRvY3RvcklkKSk7XG5cbiAgICAgIC8vIENoZWNrIGlmIGFsbCBwcm9maWxlcyByZWZlcmVuY2UgdmFsaWQgZG9jdG9yc1xuICAgICAgY29uc3QgcHJvZmlsZVJlY29yZHMgPSBhd2FpdCB0aGlzLnNjYW5UYWJsZSh0aGlzLnRhYmxlTmFtZXMuZG9jdG9yUHJvZmlsZSk7XG4gICAgICBmb3IgKGNvbnN0IHByb2ZpbGUgb2YgcHJvZmlsZVJlY29yZHMpIHtcbiAgICAgICAgaWYgKCFkb2N0b3JJZHMuaGFzKHByb2ZpbGUuZG9jdG9ySWQpKSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goYFByb2ZpbGUgcmVmZXJlbmNlcyBub24tZXhpc3RlbnQgZG9jdG9yOiAke3Byb2ZpbGUuZG9jdG9ySWR9YCk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gQ2hlY2sgaWYgYWxsIHNlcnZpY2VzIHJlZmVyZW5jZSB2YWxpZCBkb2N0b3JzXG4gICAgICBjb25zdCBzZXJ2aWNlUmVjb3JkcyA9IGF3YWl0IHRoaXMuc2NhblRhYmxlKHRoaXMudGFibGVOYW1lcy5jb25zdWx0YXRpb25TZXJ2aWNlcyk7XG4gICAgICBmb3IgKGNvbnN0IHNlcnZpY2Ugb2Ygc2VydmljZVJlY29yZHMpIHtcbiAgICAgICAgaWYgKCFkb2N0b3JJZHMuaGFzKHNlcnZpY2UuZG9jdG9ySWQpKSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goYFNlcnZpY2UgcmVmZXJlbmNlcyBub24tZXhpc3RlbnQgZG9jdG9yOiAke3NlcnZpY2UuZG9jdG9ySWR9YCk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gQ2hlY2sgaWYgYWxsIGF2YWlsYWJpbGl0eSByZWNvcmRzIHJlZmVyZW5jZSB2YWxpZCBkb2N0b3JzXG4gICAgICBjb25zdCBhdmFpbGFiaWxpdHlSZWNvcmRzID0gYXdhaXQgdGhpcy5zY2FuVGFibGUodGhpcy50YWJsZU5hbWVzLmRvY3RvckF2YWlsYWJpbGl0eSk7XG4gICAgICBmb3IgKGNvbnN0IGF2YWlsYWJpbGl0eSBvZiBhdmFpbGFiaWxpdHlSZWNvcmRzKSB7XG4gICAgICAgIGlmICghZG9jdG9ySWRzLmhhcyhhdmFpbGFiaWxpdHkuZG9jdG9ySWQpKSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goYEF2YWlsYWJpbGl0eSByZWZlcmVuY2VzIG5vbi1leGlzdGVudCBkb2N0b3I6ICR7YXZhaWxhYmlsaXR5LmRvY3RvcklkfWApO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGVycm9ycy5wdXNoKGBGYWlsZWQgdG8gdmFsaWRhdGUgcmVmZXJlbnRpYWwgaW50ZWdyaXR5OiAke2Vycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogJ1Vua25vd24gZXJyb3InfWApO1xuICAgIH1cblxuICAgIHJldHVybiBlcnJvcnM7XG4gIH1cbn0iXX0=