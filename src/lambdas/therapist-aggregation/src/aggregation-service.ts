import { GetCommand, QueryCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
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
import { cacheService, CacheService } from './cache-service';
// Use shared infrastructure components
import { createEnhancedLogger } from '../../../shared/logging';
// Use local DynamoDB client to avoid version conflicts
import { getDynamoDBClient } from './config';
import { getTableName } from './config';

export class DoctorAggregationService {
  private dynamoClient = getDynamoDBClient();
  private cache: CacheService;
  private logger = createEnhancedLogger('doctor-aggregation-service');

  constructor() {
    this.cache = cacheService;
    
    // Log service initialization
    this.logger.info('Doctor aggregation service initialized', {
      service: 'doctor-aggregation-service',
      operation: 'service_init',
    });
  }

  /**
   * Get complete therapist profile by aggregating data from Prisma
   */
  async getCompleteTherapistProfile(
    therapistId: string,
    options: AggregationOptions = {}
  ): Promise<AggregationResult<any | null>> {
    const {
      useCache = true,
      cacheTtl = 300000 // 5 minutes default
    } = options;

    // Check cache first
    const cacheKey = CacheService.generateDoctorProfileKey(`therapist:${therapistId}`, options);
    if (useCache) {
      const cachedData = this.cache.get<any>(cacheKey);
      if (cachedData) {
        return {
          data: cachedData,
          cached: true,
          timestamp: Date.now()
        };
      }
    }

    try {
      // Import Prisma service dynamically to avoid circular dependencies
      const { getPrisma } = await import('../../../lib/prisma-service');
      const { TherapistService } = await import('../../../lib/therapist-service');
      const { TherapistProfileService } = await import('../../../lib/therapist-profile-service');
      
      const prisma = getPrisma();
      const therapistService = new TherapistService(prisma);
      const profileService = new TherapistProfileService(prisma);

      // Fetch therapist and profile data in parallel
      const [therapist, profile] = await Promise.all([
        therapistService.getTherapist(parseInt(therapistId)),
        profileService.getProfileByUserId(parseInt(therapistId))
      ]);

      // If therapist doesn't exist, return null
      if (!therapist) {
        return {
          data: null,
          cached: false,
          timestamp: Date.now()
        };
      }

      // Build complete therapist profile
      const completeProfile = {
        // User Information
        userId: therapist.id,
        email: therapist.email,
        firstName: therapist.firstName,
        lastName: therapist.lastName,
        role: therapist.role,
        gender: therapist.gender,
        profilePhoto: therapist.profilePhoto,
        isActive: therapist.isActive,
        createdAt: therapist.createdAt,
        updatedAt: therapist.updatedAt,
        organizationId: therapist.organizationId,

        // Profile Information (with defaults if not found)
        licenseNumber: profile?.licenseNumber || '',
        licenseState: profile?.licenseState || '',
        licenseExpiration: profile?.licenseExpiration,
        npi: profile?.npi || '',
        clinicalSpecialties: profile?.clinicalSpecialties || [],
        therapeuticModalities: profile?.therapeuticModalities || [],
        languagesSpoken: profile?.languagesSpoken || [],
        sessionLengthsOffered: profile?.sessionLengthsOffered || [],
        acceptedInsurances: profile?.acceptedInsurances || [],
        bio: profile?.bio || '',
        yearsOfExperience: profile?.yearsOfExperience || 0,
        acceptingNewClients: profile?.acceptingNewClients ?? true,
        timezone: profile?.timezone || 'UTC',
        weeklySchedule: profile?.weeklySchedule || {},
        profileCreatedAt: profile?.createdAt,
        profileUpdatedAt: profile?.updatedAt
      };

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
      this.logger.error(`Error aggregating therapist profile for ${therapistId}:`, { therapistId }, error as Error);
      throw new Error(`Failed to aggregate therapist profile: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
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
      cacheTtl = 300000 // 5 minutes default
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
        gender: basicInfo.gender,
        language: basicInfo.language,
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
   * Search therapists based on various criteria
   */
  async searchTherapists(
    searchParams: {
      firstName?: string;
      lastName?: string;
      email?: string;
      specialty?: string;
      modality?: string;
      language?: string;
      location?: string;
      minYearsExperience?: number;
      maxYearsExperience?: number;
      acceptingNewClients?: boolean;
      timezone?: string;
      licenseState?: string;
      npi?: string;
      isActive?: boolean;
      limit?: number;
      offset?: number;
    },
    logContext: any
  ): Promise<any[]> {
    try {
      this.logger.info('Starting therapist search', { 
        ...logContext, 
        searchParams,
        operation: 'search_therapists_start'
      });

      // Import Prisma service dynamically to avoid circular dependencies
      const { getPrisma } = await import('../../../lib/prisma-service');
      const { TherapistService } = await import('../../../lib/therapist-service');
      const { TherapistProfileService } = await import('../../../lib/therapist-profile-service');
      
      const prisma = getPrisma();
      const therapistService = new TherapistService(prisma);
      const profileService = new TherapistProfileService(prisma);

      // Build Prisma query filters
      const userFilters: any = {};
      const profileFilters: any = {};

      // User-level filters
      if (searchParams.firstName) {
        userFilters.firstName = { contains: searchParams.firstName, mode: 'insensitive' };
      }
      if (searchParams.lastName) {
        userFilters.lastName = { contains: searchParams.lastName, mode: 'insensitive' };
      }
      if (searchParams.email) {
        userFilters.email = { contains: searchParams.email, mode: 'insensitive' };
      }
      if (searchParams.isActive !== undefined) {
        userFilters.isActive = searchParams.isActive;
      }
      userFilters.role = 'therapist';

      // Profile-level filters
      if (searchParams.specialty) {
        profileFilters.clinicalSpecialties = { hasSome: [searchParams.specialty] };
      }
      if (searchParams.modality) {
        profileFilters.therapeuticModalities = { hasSome: [searchParams.modality] };
      }
      if (searchParams.language) {
        profileFilters.languagesSpoken = { hasSome: [searchParams.language] };
      }
      if (searchParams.licenseState) {
        profileFilters.licenseState = { contains: searchParams.licenseState, mode: 'insensitive' };
      }
      if (searchParams.npi) {
        profileFilters.npi = { contains: searchParams.npi, mode: 'insensitive' };
      }
      if (searchParams.timezone) {
        profileFilters.timezone = searchParams.timezone;
      }
      if (searchParams.acceptingNewClients !== undefined) {
        profileFilters.acceptingNewClients = searchParams.acceptingNewClients;
      }
      if (searchParams.minYearsExperience !== undefined || searchParams.maxYearsExperience !== undefined) {
        profileFilters.yearsOfExperience = {};
        if (searchParams.minYearsExperience !== undefined) {
          profileFilters.yearsOfExperience.gte = searchParams.minYearsExperience;
        }
        if (searchParams.maxYearsExperience !== undefined) {
          profileFilters.yearsOfExperience.lte = searchParams.maxYearsExperience;
        }
      }

      const limit = Math.min(searchParams.limit || 20, 100);
      const offset = searchParams.offset || 0;

      // Query users with therapist role
      const dbStart = Date.now();
      const therapists = await prisma.user.findMany({
        where: userFilters,
        include: { therapistProfile: true },
        take: limit,
        skip: offset,
        orderBy: { createdAt: 'desc' }
      });
      const dbTime = Date.now() - dbStart;

      this.logger.logDatabaseQuery('findMany', 'User (therapists)', true, dbTime, {
        ...logContext,
        resultCount: therapists.length,
        filters: userFilters
      });

      // Apply profile-level filters
      let results = therapists;

      if (Object.keys(profileFilters).length > 0) {
        results = therapists.filter(therapist => {
          const profile = therapist.therapistProfile;
          if (!profile) return false;

          // Check specialty filter
          if (searchParams.specialty && !profile.clinicalSpecialties?.includes(searchParams.specialty)) {
            return false;
          }

          // Check modality filter
          if (searchParams.modality && !profile.therapeuticModalities?.includes(searchParams.modality)) {
            return false;
          }

          // Check language filter
          if (searchParams.language && !profile.languagesSpoken?.includes(searchParams.language)) {
            return false;
          }

          // Check license state filter
          if (searchParams.licenseState && profile.licenseState !== searchParams.licenseState) {
            return false;
          }

          // Check NPI filter
          if (searchParams.npi && !profile.npi?.includes(searchParams.npi)) {
            return false;
          }

          // Check timezone filter
          if (searchParams.timezone && profile.timezone !== searchParams.timezone) {
            return false;
          }

          // Check accepting new clients filter
          if (searchParams.acceptingNewClients !== undefined && profile.acceptingNewClients !== searchParams.acceptingNewClients) {
            return false;
          }

          // Check years of experience filters
          if (searchParams.minYearsExperience !== undefined && (profile.yearsOfExperience || 0) < searchParams.minYearsExperience) {
            return false;
          }
          if (searchParams.maxYearsExperience !== undefined && (profile.yearsOfExperience || 0) > searchParams.maxYearsExperience) {
            return false;
          }

          return true;
        });
      }

      // Transform results to complete profile format
      const completeProfiles = results.map(therapist => ({
        userId: therapist.id,
        email: therapist.email,
        firstName: therapist.firstName,
        lastName: therapist.lastName,
        role: therapist.role,
        isActive: therapist.isActive,
        createdAt: therapist.createdAt,
        updatedAt: therapist.updatedAt,
        organizationId: therapist.organizationId,
        licenseNumber: therapist.therapistProfile?.licenseNumber || '',
        licenseState: therapist.therapistProfile?.licenseState || '',
        licenseExpiration: therapist.therapistProfile?.licenseExpiration,
        npi: therapist.therapistProfile?.npi || '',
        clinicalSpecialties: therapist.therapistProfile?.clinicalSpecialties || [],
        therapeuticModalities: therapist.therapistProfile?.therapeuticModalities || [],
        languagesSpoken: therapist.therapistProfile?.languagesSpoken || [],
        sessionLengthsOffered: therapist.therapistProfile?.sessionLengthsOffered || [],
        acceptedInsurances: therapist.therapistProfile?.acceptedInsurances || [],
        bio: therapist.therapistProfile?.bio || '',
        profilePhoto: therapist.profilePhoto || '',
        yearsOfExperience: therapist.therapistProfile?.yearsOfExperience || 0,
        acceptingNewClients: therapist.therapistProfile?.acceptingNewClients ?? true,
        timezone: therapist.therapistProfile?.timezone || 'UTC',
        weeklySchedule: therapist.therapistProfile?.weeklySchedule || {},
        profileCreatedAt: therapist.therapistProfile?.createdAt,
        profileUpdatedAt: therapist.therapistProfile?.updatedAt
      }));

      this.logger.info('Therapist search completed', {
        ...logContext,
        resultCount: completeProfiles.length,
        operation: 'search_therapists_complete'
      });

      return completeProfiles;

    } catch (error: any) {
      this.logger.error('Error in searchTherapists', logContext, error);
      throw new Error(`Failed to search therapists: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Search doctors based on various criteria
   */
  async searchDoctors(
    searchParams: {
      specialty?: string;
      location?: string;
      minRating?: number;
      maxPrice?: number;
      serviceType?: string;
      availableDate?: string;
      gender?: string;
      language?: string;
      minYearsExperience?: number;
      limit?: number;
    },
    logContext: any
  ): Promise<CompleteDoctorProfile[]> {
    try {
      this.logger.info('Starting doctor search', { 
        ...logContext, 
        searchParams,
        operation: 'search_doctors_start'
      });

      // Start with basic doctor info scan
      const scanStart = Date.now();
      const basicInfoResult = await this.dynamoClient.send(new ScanCommand({
        TableName: getTableName('doctorBasicInfo'),
        FilterExpression: '#isActive = :isActive',
        ExpressionAttributeNames: {
          '#isActive': 'isActive'
        },
        ExpressionAttributeValues: {
          ':isActive': true
        }
      }));
      
      this.logger.logDatabaseQuery('scan', getTableName('doctorBasicInfo'), true, Date.now() - scanStart, {
        ...logContext,
        itemCount: basicInfoResult.Items?.length
      });

      let doctors = (basicInfoResult.Items || []) as DoctorBasicInfo[];

      // Apply basic filters that can be done on basic info
      if (searchParams.location) {
        doctors = doctors.filter(doctor => 
          doctor.location.toLowerCase().includes(searchParams.location!.toLowerCase())
        );
      }

      if (searchParams.minRating) {
        doctors = doctors.filter(doctor => doctor.rating >= searchParams.minRating!);
      }

      if (searchParams.minYearsExperience) {
        doctors = doctors.filter(doctor => 
          doctor.yearsExperience && doctor.yearsExperience >= searchParams.minYearsExperience!
        );
      }

      // For filters that require complete profile data (gender, language, specialty, services, availability),
      // we need to get complete profiles first
      const needsCompleteProfile = searchParams.gender || searchParams.language || 
                                   searchParams.specialty || searchParams.serviceType || 
                                   searchParams.maxPrice || searchParams.availableDate;

      let completeProfiles: CompleteDoctorProfile[];

      if (needsCompleteProfile) {
        // Get complete profiles for all filtered doctors
        const profilePromises = doctors.map(async (doctor) => {
          try {
            const profile = await this.getCompleteDoctorProfile(doctor.doctorId, { useCache: true });
            return profile.data;
          } catch (error) {
            this.logger.warn('Failed to get complete profile for doctor during search', {
              ...logContext,
              doctorId: doctor.doctorId,
              error: error instanceof Error ? error.message : 'Unknown error'
            });
            return null;
          }
        });

        const enrichedDoctors = await Promise.all(profilePromises);
        completeProfiles = enrichedDoctors.filter((doctor): doctor is CompleteDoctorProfile => doctor !== null);

        // Apply filters that require complete profile data
        if (searchParams.gender) {
          completeProfiles = completeProfiles.filter(doctor => 
            doctor.gender && doctor.gender.toLowerCase() === searchParams.gender!.toLowerCase()
          );
        }

        if (searchParams.language) {
          completeProfiles = completeProfiles.filter(doctor => 
            doctor.language && Array.isArray(doctor.language) && 
            doctor.language.some(lang => 
              lang.toLowerCase().includes(searchParams.language!.toLowerCase())
            )
          );
        }

        if (searchParams.specialty) {
          completeProfiles = completeProfiles.filter(doctor => 
            doctor.specialties && doctor.specialties.some(specialty => 
              specialty.toLowerCase().includes(searchParams.specialty!.toLowerCase())
            )
          );
        }

        if (searchParams.serviceType || searchParams.maxPrice) {
          completeProfiles = completeProfiles.filter(doctor => {
            if (!doctor.consultationServices || doctor.consultationServices.length === 0) {
              return false;
            }

            return doctor.consultationServices.some(service => {
              // Check if service is enabled
              if (!service.isEnabled) {
                return false;
              }
              
              // Check service type filter
              if (searchParams.serviceType && service.type !== searchParams.serviceType) {
                return false;
              }
              
              // Check price filter
              if (searchParams.maxPrice && service.pricePerHour > searchParams.maxPrice) {
                return false;
              }
              
              return true;
            });
          });
        }

        if (searchParams.availableDate) {
          completeProfiles = await this.filterByAvailability(completeProfiles, searchParams.availableDate, logContext);
        }

      } else {
        // No complete profile needed, just convert basic info to complete profiles
        const profilePromises = doctors.map(async (doctor) => {
          try {
            const profile = await this.getCompleteDoctorProfile(doctor.doctorId, { useCache: true });
            return profile.data;
          } catch (error) {
            this.logger.warn('Failed to get complete profile for doctor', {
              ...logContext,
              doctorId: doctor.doctorId,
              error: error instanceof Error ? error.message : 'Unknown error'
            });
            return null;
          }
        });

        const enrichedDoctors = await Promise.all(profilePromises);
        completeProfiles = enrichedDoctors.filter((doctor): doctor is CompleteDoctorProfile => doctor !== null);
      }
      
      this.logger.info('Doctor search completed', {
        ...logContext,
        resultCount: completeProfiles.length,
        operation: 'search_doctors_complete'
      });

      return this.applyLimitAndSort(completeProfiles, searchParams.limit);

    } catch (error: any) {
      this.logger.error('Error in searchDoctors', logContext, error);
      throw new Error(`Failed to search doctors: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Filter doctors by availability on a specific date
   */
  private async filterByAvailability(
    doctors: CompleteDoctorProfile[], 
    availableDate: string, 
    logContext: any
  ): Promise<CompleteDoctorProfile[]> {
    try {
      const targetDate = new Date(availableDate);
      const dayOfWeek = targetDate.toLocaleDateString('en-US', { weekday: 'long' });
      
      this.logger.info('Filtering by availability', {
        ...logContext,
        availableDate,
        dayOfWeek,
        doctorCount: doctors.length
      });

      const availableDoctors = doctors.filter(doctor => {
        if (!doctor.availability) {
          return false;
        }

        // Check if doctor is available on the requested day
        if (doctor.availability.isRecurring) {
          // For recurring availability, check if the day is in availableDays
          return doctor.availability.availableDays && 
                 doctor.availability.availableDays.some(day => 
                   day.toLowerCase() === dayOfWeek.toLowerCase()
                 );
        } else {
          // For specific date availability, check if the date matches
          if (doctor.availability.specificDate) {
            const availabilityDate = new Date(doctor.availability.specificDate);
            return availabilityDate.toDateString() === targetDate.toDateString();
          }
        }

        return false;
      });

      this.logger.info('Availability filtering completed', {
        ...logContext,
        originalCount: doctors.length,
        filteredCount: availableDoctors.length,
        dayOfWeek
      });

      return availableDoctors;

    } catch (error: any) {
      this.logger.error('Error filtering by availability', logContext, error);
      // Return original list if filtering fails
      return doctors;
    }
  }

  /**
   * Apply limit and sort results by rating
   */
  private applyLimitAndSort(doctors: CompleteDoctorProfile[], limit: number = 20): CompleteDoctorProfile[] {
    return doctors
      .sort((a, b) => b.rating - a.rating) // Sort by rating descending
      .slice(0, Math.min(limit, 50)); // Cap at 50 results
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
      const dbStart = Date.now();
      const command = new GetCommand({
        TableName: getTableName('doctorBasicInfo'),
        Key: { doctorId }
      });

      const result = await this.dynamoClient.send(command);
      const duration = Date.now() - dbStart;
      
      this.logger.logDatabaseQuery('get', getTableName('doctorBasicInfo'), true, duration, {
        doctorId,
        operation: 'get_doctor_basic_info',
        found: !!result.Item
      });
      
      return result.Item as DoctorBasicInfo || null;

    } catch (error: any) {
      this.logger.error(`Error fetching basic info for doctor ${doctorId}`, { doctorId }, error);
      return null;
    }
  }

  /**
   * Get doctor profile from DoctorProfileTable
   */
  private async getDoctorProfile(doctorId: string): Promise<DoctorProfile | null> {
    try {
      const dbStart = Date.now();
      const command = new GetCommand({
        TableName: getTableName('doctorProfile'),
        Key: { doctorId }
      });

      const result = await this.dynamoClient.send(command);
      const duration = Date.now() - dbStart;
      
      this.logger.logDatabaseQuery('get', getTableName('doctorProfile'), true, duration, {
        doctorId,
        operation: 'get_doctor_profile',
        found: !!result.Item
      });
      
      return result.Item as DoctorProfile || null;

    } catch (error: any) {
      this.logger.error(`Error fetching profile for doctor ${doctorId}`, { doctorId }, error);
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
      const dbStart = Date.now();
      // Use scan with filter instead of GSI to avoid index issues
      const command = new ScanCommand({
        TableName: getTableName('consultationServices'),
        FilterExpression: "doctorId = :doctorId",
        ExpressionAttributeValues: {
          ":doctorId": doctorId
        }
      });

      const result = await this.dynamoClient.send(command);
      const duration = Date.now() - dbStart;
      
      let services = (result.Items as ConsultationService[]) || [];

      // Filter out inactive services if requested
      if (!includeInactive) {
        services = services.filter(service => service.isEnabled);
      }

      this.logger.logDatabaseQuery('scan', getTableName('consultationServices'), true, duration, {
        doctorId,
        operation: 'get_consultation_services',
        serviceCount: services.length,
        includeInactive
      });

      return services;

    } catch (error: any) {
      this.logger.error(`Error fetching consultation services for doctor ${doctorId}`, { doctorId }, error);
      return [];
    }
  }

  /**
   * Get doctor availability from DoctorAvailabilityTable
   */
  private async getDoctorAvailability(doctorId: string): Promise<DoctorAvailability | null> {
    try {
      const dbStart = Date.now();
      // Use scan with filter to avoid index issues
      const command = new ScanCommand({
        TableName: getTableName('doctorAvailability'),
        FilterExpression: "doctorId = :doctorId AND isRecurring = :isRecurring",
        ExpressionAttributeValues: {
          ":doctorId": doctorId,
          ":isRecurring": true
        }
      });

      const result = await this.dynamoClient.send(command);
      const duration = Date.now() - dbStart;
      
      if (result.Items && result.Items.length > 0) {
        this.logger.logDatabaseQuery('scan', getTableName('doctorAvailability'), true, duration, {
          doctorId,
          operation: 'get_doctor_availability',
          found: true,
          type: 'recurring'
        });
        return result.Items[0] as DoctorAvailability;
      }

      // If no recurring availability, try to get the most recent specific date availability
      const specificCommand = new ScanCommand({
        TableName: getTableName('doctorAvailability'),
        FilterExpression: "doctorId = :doctorId AND isRecurring = :isRecurring",
        ExpressionAttributeValues: {
          ":doctorId": doctorId,
          ":isRecurring": false
        }
      });

      const specificResult = await this.dynamoClient.send(specificCommand);
      
      if (specificResult.Items && specificResult.Items.length > 0) {
        this.logger.logDatabaseQuery('scan', getTableName('doctorAvailability'), true, Date.now() - dbStart, {
          doctorId,
          operation: 'get_doctor_availability',
          found: true,
          type: 'specific'
        });
        return specificResult.Items[0] as DoctorAvailability;
      }

      this.logger.logDatabaseQuery('scan', getTableName('doctorAvailability'), true, duration, {
        doctorId,
        operation: 'get_doctor_availability',
        found: false
      });

      return null;

    } catch (error: any) {
      this.logger.error(`Error fetching availability for doctor ${doctorId}`, { doctorId }, error);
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
