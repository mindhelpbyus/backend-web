import { v4 as uuidv4 } from 'uuid';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, DeleteCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { createLogger } from '../shared/logger';
import { configManager } from './config-manager';

const logger = createLogger('test-data-scenarios');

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

export class TestDataSeeder {
  private dynamoClient: DynamoDBDocumentClient;
  private config: any;
  private createdDoctorIds: string[] = [];

  constructor(dynamoClient?: DynamoDBDocumentClient) {
    if (dynamoClient) {
      this.dynamoClient = dynamoClient;
    } else {
      const client = new DynamoDBClient({
        endpoint: configManager.get('database.endpoint'),
        region: configManager.get('database.region'),
        credentials: {
          accessKeyId: configManager.get('database.accessKeyId'),
          secretAccessKey: configManager.get('database.secretAccessKey')
        }
      });
      this.dynamoClient = DynamoDBDocumentClient.from(client);
    }
    this.config = configManager.loadConfig();
  }

  /**
   * Seed data for a specific test data set
   */
  async seedData(dataSet: TestDataSet): Promise<void> {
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

    } catch (error) {
      logger.error('Data seeding failed', { dataSetName: dataSet.name }, error);
      throw error;
    }
  }

  /**
   * Seed a single doctor with all related data
   */
  private async seedDoctor(doctorData: DoctorTestData): Promise<void> {
    const now = new Date().toISOString();

    // 1. Create basic info
    const basicInfo = {
      doctorId: doctorData.doctorId,
      ...doctorData.basicInfo,
      createdAt: now,
      isActive: true
    };

    await this.dynamoClient.send(new PutCommand({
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

      await this.dynamoClient.send(new PutCommand({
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

        await this.dynamoClient.send(new PutCommand({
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

        await this.dynamoClient.send(new PutCommand({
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
  async clearAllData(): Promise<void> {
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
  private async clearTable(tableName: string): Promise<void> {
    try {
      const scanResult = await this.dynamoClient.send(new ScanCommand({
        TableName: tableName,
        ProjectionExpression: Object.keys(this.getTableKeySchema(tableName)).join(', ')
      }));

      if (scanResult.Items && scanResult.Items.length > 0) {
        for (const item of scanResult.Items) {
          const key = this.extractKey(item, tableName);
          await this.dynamoClient.send(new DeleteCommand({
            TableName: tableName,
            Key: key
          }));
        }
        logger.debug('Cleared table', { tableName, itemsDeleted: scanResult.Items.length });
      }
    } catch (error) {
      logger.warn('Failed to clear table', { tableName }, error);
    }
  }

  /**
   * Get table key schema
   */
  private getTableKeySchema(tableName: string): Record<string, string> {
    const tableSchemas: Record<string, Record<string, string>> = {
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
  private extractKey(item: any, tableName: string): Record<string, any> {
    const keySchema = this.getTableKeySchema(tableName);
    const key: Record<string, any> = {};

    for (const keyName of Object.keys(keySchema)) {
      key[keyName] = item[keyName];
    }

    return key;
  }

  /**
   * Reset to default test data
   */
  async resetToDefaults(): Promise<void> {
    const defaultDataSet = this.getBasicTestDataSet();
    await this.seedData(defaultDataSet);
  }

  /**
   * Create custom test scenario
   */
  async createCustomScenario(scenario: TestScenario): Promise<void> {
    logger.info('Creating custom test scenario', { scenarioName: scenario.name });

    try {
      await scenario.setup();
      logger.info('Custom scenario setup completed', { scenarioName: scenario.name });
    } catch (error) {
      logger.error('Custom scenario setup failed', { scenarioName: scenario.name }, error);
      throw error;
    }
  }

  /**
   * Get basic test data set
   */
  getBasicTestDataSet(): TestDataSet {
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
  getComprehensiveTestDataSet(): TestDataSet {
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
  getEdgeCasesTestDataSet(): TestDataSet {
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
            reviews: Array(50).fill(0).map((_, i) => ({ // Many reviews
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
  getCreatedDoctorIds(): string[] {
    return [...this.createdDoctorIds];
  }

  /**
   * Validate data integrity
   */
  async validateDataIntegrity(): Promise<{
    isValid: boolean;
    errors: string[];
    warnings: string[];
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];

    logger.info('Validating data integrity');

    try {
      // Check referential integrity
      const basicInfoResult = await this.dynamoClient.send(new ScanCommand({
        TableName: this.config.tables.doctorBasicInfo
      }));

      const doctorIds = new Set(basicInfoResult.Items?.map(item => item.doctorId) || []);

      // Check profiles reference valid doctors
      const profileResult = await this.dynamoClient.send(new ScanCommand({
        TableName: this.config.tables.doctorProfile
      }));

      for (const profile of profileResult.Items || []) {
        if (!doctorIds.has(profile.doctorId)) {
          errors.push(`Profile references non-existent doctor: ${profile.doctorId}`);
        }
      }

      // Check services reference valid doctors
      const servicesResult = await this.dynamoClient.send(new ScanCommand({
        TableName: this.config.tables.consultationServices
      }));

      for (const service of servicesResult.Items || []) {
        if (!doctorIds.has(service.doctorId)) {
          errors.push(`Service references non-existent doctor: ${service.doctorId}`);
        }
      }

      // Check availability references valid doctors
      const availabilityResult = await this.dynamoClient.send(new ScanCommand({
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

    } catch (error) {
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