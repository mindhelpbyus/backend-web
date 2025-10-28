/**
 * Test Data Seeder
 * Manages test data for local development environment
 */

import { DynamoDBClient, PutItemCommand, ScanCommand, DeleteItemCommand, BatchWriteItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';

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

export class TestDataSeeder {
  private dynamoClient: DynamoDBClient;
  private tableNames: {
    doctorBasicInfo: string;
    doctorProfile: string;
    consultationServices: string;
    doctorAvailability: string;
    patients: string;
    appointments: string;
  };

  constructor(dynamoClient: DynamoDBClient, tableNames: any) {
    this.dynamoClient = dynamoClient;
    this.tableNames = tableNames;
  }

  public async seedData(type: string = 'basic'): Promise<SeedResult> {
    const dataSet = this.getTestDataSet(type);
    let recordsCreated = 0;
    const tablesSeeded: string[] = [];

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
    } catch (error) {
      throw new Error(`Failed to seed test data: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  public async clearAllData(): Promise<void> {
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
      } catch (error) {
        console.warn(`Failed to clear table ${tableName}:`, error);
      }
    }
  }

  public async validateData(): Promise<ValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];
    let totalRecords = 0;
    let validRecords = 0;
    const tablesChecked: string[] = [];

    try {
      // Validate doctor basic info
      const basicInfoRecords = await this.scanTable(this.tableNames.doctorBasicInfo);
      totalRecords += basicInfoRecords.length;
      tablesChecked.push('DoctorBasicInfo');

      for (const record of basicInfoRecords) {
        const validation = this.validateDoctorBasicInfo(record);
        if (validation.valid) {
          validRecords++;
        } else {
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
        } else {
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
    } catch (error) {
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

  private getTestDataSet(type: string): TestDataSet {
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

  private getBasicTestDataSet(): TestDataSet {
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

  private getComprehensiveTestDataSet(): TestDataSet {
    const basicData = this.getBasicTestDataSet();
    
    // Add more doctors and comprehensive data
    basicData.doctors.push(
      {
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
      }
    );

    // Add more patients
    basicData.patients?.push(
      {
        patientId: 'pat-002',
        email: 'patient2@example.com',
        firstName: 'Alice',
        lastName: 'Johnson',
        dateOfBirth: '1985-05-15',
        phone: '+1-555-0124'
      },
      {
        patientId: 'pat-003',
        email: 'patient3@example.com',
        firstName: 'Bob',
        lastName: 'Smith',
        dateOfBirth: '1992-08-22',
        phone: '+1-555-0125'
      }
    );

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

  private getEdgeCasesTestDataSet(): TestDataSet {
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

  private async seedDoctorBasicInfo(data: any): Promise<void> {
    const command = new PutItemCommand({
      TableName: this.tableNames.doctorBasicInfo,
      Item: marshall(data)
    });
    await this.dynamoClient.send(command);
  }

  private async seedDoctorProfile(data: any): Promise<void> {
    const command = new PutItemCommand({
      TableName: this.tableNames.doctorProfile,
      Item: marshall(data)
    });
    await this.dynamoClient.send(command);
  }

  private async seedConsultationService(data: any): Promise<void> {
    const command = new PutItemCommand({
      TableName: this.tableNames.consultationServices,
      Item: marshall(data)
    });
    await this.dynamoClient.send(command);
  }

  private async seedDoctorAvailability(data: any): Promise<void> {
    const command = new PutItemCommand({
      TableName: this.tableNames.doctorAvailability,
      Item: marshall(data)
    });
    await this.dynamoClient.send(command);
  }

  private async seedPatient(data: any): Promise<void> {
    const command = new PutItemCommand({
      TableName: this.tableNames.patients,
      Item: marshall(data)
    });
    await this.dynamoClient.send(command);
  }

  private async seedAppointment(data: any): Promise<void> {
    const command = new PutItemCommand({
      TableName: this.tableNames.appointments,
      Item: marshall(data)
    });
    await this.dynamoClient.send(command);
  }

  private async clearTable(tableName: string): Promise<void> {
    const scanCommand = new ScanCommand({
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

        const batchCommand = new BatchWriteItemCommand({
          RequestItems: {
            [tableName]: deleteRequests
          }
        });

        await this.dynamoClient.send(batchCommand);
      }
    }
  }

  private extractPrimaryKey(item: any, tableName: string): any {
    // Extract primary key based on table name
    if (tableName.includes('DoctorBasicInfo') || 
        tableName.includes('DoctorProfile') || 
        tableName.includes('DoctorAvailability')) {
      return { doctorId: item.doctorId };
    } else if (tableName.includes('ConsultationServices')) {
      return { 
        doctorId: item.doctorId,
        type: item.type 
      };
    } else if (tableName.includes('Patients')) {
      return { patientId: item.patientId };
    } else if (tableName.includes('Appointments')) {
      return { appointmentId: item.appointmentId };
    }
    
    // Default: return the first key
    const keys = Object.keys(item);
    return { [keys[0]]: item[keys[0]] };
  }

  private async scanTable(tableName: string): Promise<any[]> {
    const command = new ScanCommand({
      TableName: tableName
    });

    const result = await this.dynamoClient.send(command);
    return result.Items ? result.Items.map(item => unmarshall(item)) : [];
  }

  private validateDoctorBasicInfo(record: any): { valid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!record.doctorId) errors.push('Missing doctorId');
    if (!record.name) errors.push('Missing name');
    if (!record.title) errors.push('Missing title');
    if (!record.location) errors.push('Missing location');
    if (typeof record.rating !== 'number' || record.rating < 0 || record.rating > 5) {
      errors.push('Invalid rating (must be 0-5)');
    }
    if (typeof record.yearsExperience !== 'number' || record.yearsExperience < 0) {
      errors.push('Invalid years of experience');
    }

    if (record.rating < 3) warnings.push('Low rating detected');
    if (record.yearsExperience > 40) warnings.push('Very high experience years');

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  private validateDoctorProfile(record: any): { valid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!record.doctorId) errors.push('Missing doctorId');
    if (!record.educationalQualification) errors.push('Missing educational qualification');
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

  private async validateReferentialIntegrity(): Promise<string[]> {
    const errors: string[] = [];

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
    } catch (error) {
      errors.push(`Failed to validate referential integrity: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

    return errors;
  }
}