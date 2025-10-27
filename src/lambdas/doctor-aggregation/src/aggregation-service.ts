import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import {
  CompleteDoctorProfile,
  DoctorBasicInfo,
  DoctorProfile,
  ConsultationService,
  DoctorAvailability,
  LegacyDoctor,
  AggregationOptions,
  AggregationResult
} from './types';
import { config } from './config';
import { cacheService, CacheService } from './cache-service';

export class DoctorAggregationService {
  private dynamoClient: DynamoDBDocumentClient;
  private cache: CacheService;

  constructor() {
    const clientConfig: any = {
      region: config.aws.region
    };

    // Only set endpoint for local development (when DYNAMODB_ENDPOINT is set)
    if (process.env.DYNAMODB_ENDPOINT) {
      clientConfig.endpoint = process.env.DYNAMODB_ENDPOINT;
      // Only set explicit credentials for local development
      clientConfig.credentials = {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'dummy',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'dummy'
      };
    }

    const client = new DynamoDBClient(clientConfig);
    this.dynamoClient = DynamoDBDocumentClient.from(client, {
      marshallOptions: {
        convertEmptyValues: false,
        removeUndefinedValues: true,
        convertClassInstanceToMap: false,
      },
      unmarshallOptions: {
        wrapNumbers: false,
      },
    });
    this.cache = cacheService;
  }

  /**
   * Get complete doctor profile by aggregating data from all four tables
   */
  async getCompleteDoctorProfile(
    doctorId: string,
    options: AggregationOptions = {}
  ): Promise<AggregationResult<CompleteDoctorProfile | null>> {
    const {
      includeInactiveServices = false,
      includeUnavailableSlots = false,
      useCache = true,
      cacheTtl = config.cache.defaultTtl
    } = options;

    // Check cache first
    const cacheKey = CacheService.generateDoctorProfileKey(doctorId, options);
    if (useCache) {
      const cachedData = this.cache.get<CompleteDoctorProfile>(cacheKey);
      if (cachedData) {
        return {
          data: cachedData,
          cached: true,
          timestamp: Date.now()
        };
      }
    }

    try {
      // Fetch data from all tables in parallel
      const [basicInfo, profile, services, availability] = await Promise.all([
        this.getDoctorBasicInfo(doctorId),
        this.getDoctorProfile(doctorId),
        this.getConsultationServices(doctorId, includeInactiveServices),
        this.getDoctorAvailability(doctorId)
      ]);

      // If basic info doesn't exist, doctor doesn't exist
      if (!basicInfo) {
        return {
          data: null,
          cached: false,
          timestamp: Date.now()
        };
      }

      // Build complete profile
      const completeProfile: CompleteDoctorProfile = {
        // Basic Information
        doctorId: basicInfo.doctorId,
        name: basicInfo.name,
        title: basicInfo.title,
        location: basicInfo.location,
        rating: basicInfo.rating,
        yearsExperience: basicInfo.yearsExperience,
        imagePath: basicInfo.imagePath,
        isActive: basicInfo.isActive,
        createdAt: basicInfo.createdAt,
        updatedAt: basicInfo.updatedAt,

        // Profile Information (with defaults if not found)
        educationalQualification: profile?.educationalQualification || '',
        specialties: profile?.specialties || [],
        bio: profile?.bio || '',
        profileImagePath: profile?.profileImagePath || basicInfo.imagePath,
        reviews: profile?.reviews || [],

        // Consultation Services
        consultationServices: services,

        // Availability (with default if not found)
        availability: availability || {
          availabilityId: `${doctorId}#default`,
          doctorId,
          availableDays: [],
          workStartTime: '09:00 AM',
          workEndTime: '05:00 PM',
          timeSlots: [],
          isRecurring: true,
          createdAt: new Date().toISOString()
        }
      };

      // Filter time slots if needed
      if (!includeUnavailableSlots && completeProfile.availability.timeSlots) {
        completeProfile.availability.timeSlots = completeProfile.availability.timeSlots.filter(
          slot => slot.isAvailable && !slot.isBooked
        );
      }

      // Cache the result
      if (useCache) {
        this.cache.set(cacheKey, completeProfile, cacheTtl);
      }

      return {
        data: completeProfile,
        cached: false,
        timestamp: Date.now()
      };

    } catch (error) {
      console.error(`Error aggregating doctor profile for ${doctorId}:`, error);
      throw new Error(`Failed to aggregate doctor profile: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get multiple complete doctor profiles
   */
  async getMultipleCompleteDoctorProfiles(
    doctorIds: string[],
    options: AggregationOptions = {}
  ): Promise<AggregationResult<CompleteDoctorProfile[]>> {
    try {
      const profiles = await Promise.all(
        doctorIds.map(async (doctorId) => {
          const result = await this.getCompleteDoctorProfile(doctorId, options);
          return result.data;
        })
      );

      // Filter out null results
      const validProfiles = profiles.filter((profile): profile is CompleteDoctorProfile => profile !== null);

      return {
        data: validProfiles,
        cached: false, // Mixed cache status, so we mark as not cached
        timestamp: Date.now()
      };

    } catch (error) {
      console.error('Error aggregating multiple doctor profiles:', error);
      throw new Error(`Failed to aggregate multiple doctor profiles: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Transform complete doctor profile to legacy format for backward compatibility
   */
  transformToLegacyFormat(completeProfile: CompleteDoctorProfile): LegacyDoctor {
    // Extract first and last name from full name
    const nameParts = completeProfile.name.split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    // Build availability object from time slots
    const availability: { [day: string]: { start: string; end: string } } = {};
    if (completeProfile.availability.availableDays) {
      completeProfile.availability.availableDays.forEach(day => {
        availability[day] = {
          start: completeProfile.availability.workStartTime,
          end: completeProfile.availability.workEndTime
        };
      });
    }

    return {
      doctorId: completeProfile.doctorId,
      email: `${completeProfile.doctorId}@example.com`, // Placeholder - would need actual email
      firstName,
      lastName,
      specialization: completeProfile.specialties[0] || completeProfile.title,
      licenseNumber: `LIC-${completeProfile.doctorId}`, // Placeholder - would need actual license
      phoneNumber: undefined, // Not available in new schema
      address: completeProfile.location,
      bio: completeProfile.bio,
      experience: completeProfile.yearsExperience,
      education: completeProfile.educationalQualification ? [completeProfile.educationalQualification] : [],
      certifications: [], // Not available in new schema
      availability,
      rating: completeProfile.rating,
      reviewCount: completeProfile.reviews.length,
      createdAt: completeProfile.createdAt,
      updatedAt: completeProfile.updatedAt,
      isActive: completeProfile.isActive
    };
  }

  /**
   * Get doctor basic info from DoctorBasicInfoTable
   */
  private async getDoctorBasicInfo(doctorId: string): Promise<DoctorBasicInfo | null> {
    try {
      const command = new GetCommand({
        TableName: config.tables.doctorBasicInfo,
        Key: { doctorId }
      });

      const result = await this.dynamoClient.send(command);
      return result.Item as DoctorBasicInfo || null;

    } catch (error) {
      console.error(`Error fetching basic info for doctor ${doctorId}:`, error);
      return null;
    }
  }

  /**
   * Get doctor profile from DoctorProfileTable
   */
  private async getDoctorProfile(doctorId: string): Promise<DoctorProfile | null> {
    try {
      const command = new GetCommand({
        TableName: config.tables.doctorProfile,
        Key: { doctorId }
      });

      const result = await this.dynamoClient.send(command);
      return result.Item as DoctorProfile || null;

    } catch (error) {
      console.error(`Error fetching profile for doctor ${doctorId}:`, error);
      return null;
    }
  }

  /**
   * Get consultation services from ConsultationServicesTable
   */
  private async getConsultationServices(
    doctorId: string,
    includeInactive: boolean = false
  ): Promise<ConsultationService[]> {
    try {
      const command = new QueryCommand({
        TableName: config.tables.consultationServices,
        IndexName: 'doctor-services-index',
        KeyConditionExpression: 'doctorId = :doctorId',
        ExpressionAttributeValues: {
          ':doctorId': doctorId
        }
      });

      const result = await this.dynamoClient.send(command);
      let services = (result.Items as ConsultationService[]) || [];

      // Filter out inactive services if requested
      if (!includeInactive) {
        services = services.filter(service => service.isEnabled);
      }

      return services;

    } catch (error) {
      console.error(`Error fetching consultation services for doctor ${doctorId}:`, error);
      return [];
    }
  }

  /**
   * Get doctor availability from DoctorAvailabilityTable
   */
  private async getDoctorAvailability(doctorId: string): Promise<DoctorAvailability | null> {
    try {
      // Query for recurring availability first
      const command = new QueryCommand({
        TableName: config.tables.doctorAvailability,
        IndexName: 'doctor-availability-index',
        KeyConditionExpression: 'doctorId = :doctorId',
        FilterExpression: 'isRecurring = :isRecurring',
        ExpressionAttributeValues: {
          ':doctorId': doctorId,
          ':isRecurring': true
        },
        Limit: 1
      });

      const result = await this.dynamoClient.send(command);
      
      if (result.Items && result.Items.length > 0) {
        return result.Items[0] as DoctorAvailability;
      }

      // If no recurring availability, try to get the most recent specific date availability
      const specificCommand = new QueryCommand({
        TableName: config.tables.doctorAvailability,
        IndexName: 'doctor-availability-index',
        KeyConditionExpression: 'doctorId = :doctorId',
        FilterExpression: 'isRecurring = :isRecurring',
        ExpressionAttributeValues: {
          ':doctorId': doctorId,
          ':isRecurring': false
        },
        ScanIndexForward: false, // Get most recent first
        Limit: 1
      });

      const specificResult = await this.dynamoClient.send(specificCommand);
      
      if (specificResult.Items && specificResult.Items.length > 0) {
        return specificResult.Items[0] as DoctorAvailability;
      }

      return null;

    } catch (error) {
      console.error(`Error fetching availability for doctor ${doctorId}:`, error);
      return null;
    }
  }

  /**
   * Invalidate cache for a specific doctor
   */
  invalidateCache(doctorId: string): void {
    // Remove all cache entries for this doctor
    const keysToDelete: string[] = [];
    
    // Since we can't iterate over Map keys with a pattern, we'll need to check all keys
    // In a production environment, consider using a more sophisticated cache with pattern matching
    for (const key of (this.cache as any).cache.keys()) {
      if (key.startsWith(`doctor:${doctorId}:`)) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach(key => this.cache.delete(key));
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return this.cache.getStats();
  }

  /**
   * Clean up expired cache entries
   */
  cleanupCache(): number {
    return this.cache.cleanup();
  }
}
