"use strict";
/**
 * Data Transformation Service
 * Transforms bedrockhealth Prisma schema data to API response formats
 * Maintains backward compatibility with existing API contracts
 *
 * Handles transformations:
 * - Therapist (User + TherapistProfile) → Doctor format
 * - Client (User + ClientProfile) → Patient format
 * - Appointment data with ID mapping
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataTransformationService = void 0;
const logger_1 = require("../shared/logger");
const logger = (0, logger_1.createLogger)('DataTransformationService');
/**
 * Transforms bedrockhealth Therapist data to API Doctor format
 * Maintains backward compatibility with existing API responses
 */
class DataTransformationService {
    /**
     * Transform Therapist (User + TherapistProfile) to Doctor API format
     * Includes extended profile fields like licenses, specialties, NPI, credentials
     *
     * @param user - User record with role='therapist'
     * @param therapistProfile - TherapistProfile record
     * @returns Doctor format for API response
     */
    static transformTherapistToDoctor(user, therapistProfile) {
        try {
            const profile = therapistProfile || {};
            return {
                doctorId: user.id.toString(),
                name: `${user.firstName} ${user.lastName}`.trim(),
                email: user.email,
                title: profile.bio || 'Mental Health Professional',
                gender: profile.gender || 'Not specified',
                language: Array.isArray(profile.languagesSpoken)
                    ? profile.languagesSpoken
                    : [],
                rating: profile.rating || 0,
                yearsExperience: profile.yearsOfExperience || 0,
                imagePath: profile.profilePhoto || '',
                location: profile.location || '',
                isActive: user.isActive,
                // Extended profile fields
                licenseNumber: profile.licenseNumber || '',
                licenseState: profile.licenseState || '',
                licenseExpiration: profile.licenseExpiration?.toISOString() || null,
                npi: profile.npi || '',
                clinicalSpecialties: Array.isArray(profile.clinicalSpecialties)
                    ? profile.clinicalSpecialties
                    : [],
                therapeuticModalities: Array.isArray(profile.therapeuticModalities)
                    ? profile.therapeuticModalities
                    : [],
                sessionLengthsOffered: Array.isArray(profile.sessionLengthsOffered)
                    ? profile.sessionLengthsOffered
                    : [],
                acceptedInsurances: Array.isArray(profile.acceptedInsurances)
                    ? profile.acceptedInsurances
                    : [],
                acceptingNewClients: profile.acceptingNewClients ?? true,
                timezone: profile.timezone || 'UTC',
                createdAt: user.createdAt?.toISOString() || new Date().toISOString(),
                updatedAt: user.updatedAt?.toISOString() || new Date().toISOString(),
            };
        }
        catch (error) {
            logger.error('Error transforming therapist to doctor', {
                userId: user?.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform Therapist to Doctor Basic Info format (minimal fields only)
     * Used for /therapists endpoints - returns only basic attributes
     *
     * @param user - User record with role='therapist'
     * @param therapistProfile - TherapistProfile record
     * @returns Doctor basic info format for API response
     */
    static transformTherapistToDoctorBasic(user, therapistProfile) {
        try {
            const profile = therapistProfile || {};
            return {
                userId: user.id.toString(),
                name: `${user.firstName} ${user.lastName}`.trim(),
                email: user.email,
                title: profile.bio || user.firstName || 'Mental Health Professional',
                gender: profile.gender || 'Not specified',
                language: Array.isArray(profile.languagesSpoken)
                    ? profile.languagesSpoken
                    : [],
                rating: profile.rating || 0,
                yearsExperience: profile.yearsOfExperience || 0,
                imagePath: profile.profilePhoto || '',
                location: profile.location || '',
            };
        }
        catch (error) {
            logger.error('Error transforming therapist to doctor basic', {
                userId: user?.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform list of Therapists to Doctor Basic Info format
     *
     * @param therapists - Array of therapist records with profiles
     * @returns Array of Doctor basic info format records
     */
    static transformTherapistsToDoctorBasic(therapists) {
        try {
            return therapists.map((therapist) => this.transformTherapistToDoctorBasic(therapist, therapist.therapistProfile));
        }
        catch (error) {
            logger.error('Error transforming therapists to doctors basic', {
                count: therapists?.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform list of Therapists to Doctor API format
     *
     * @param therapists - Array of therapist records with profiles
     * @returns Array of Doctor format records
     */
    static transformTherapistsToDoctor(therapists) {
        try {
            return therapists.map((therapist) => this.transformTherapistToDoctor(therapist, therapist.therapistProfile));
        }
        catch (error) {
            logger.error('Error transforming therapists to doctors', {
                count: therapists?.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform Client (User + ClientProfile) to Patient API format
     * Maintains backward compatibility with existing API responses
     *
     * @param user - User record with role='client'
     * @param clientProfile - ClientProfile record
     * @returns Patient format for API response
     */
    static transformClientToPatient(user, clientProfile) {
        try {
            const profile = clientProfile || {};
            return {
                patientId: user.id.toString(),
                name: `${user.firstName} ${user.lastName}`.trim(),
                email: user.email,
                medicalHistory: profile.medicalHistory || {},
                treatmentPlan: profile.treatmentPlan || {},
                assignedTherapistId: profile.assignedTherapistId?.toString() || null,
                safetyRiskLevel: profile.safetyRiskLevel || 'low',
                safetyRiskAssessment: profile.safetyRiskAssessment || {},
                emergencyContact: profile.emergencyContact || {},
                insuranceProvider: profile.insuranceProvider || '',
                insurancePolicyNumber: profile.insurancePolicyNumber || '',
                insuranceGroupNumber: profile.insuranceGroupNumber || '',
                preferredSessionLength: profile.preferredSessionLength || 60,
                preferredTherapyType: profile.preferredTherapyType || 'individual',
                isActive: user.isActive,
                createdAt: user.createdAt?.toISOString() || new Date().toISOString(),
                updatedAt: user.updatedAt?.toISOString() || new Date().toISOString(),
            };
        }
        catch (error) {
            logger.error('Error transforming client to patient', {
                userId: user?.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform list of Clients to Patient API format
     *
     * @param clients - Array of client records with profiles
     * @returns Array of Patient format records
     */
    static transformClientsToPatient(clients) {
        try {
            return clients.map((client) => this.transformClientToPatient(client, client.clientProfile));
        }
        catch (error) {
            logger.error('Error transforming clients to patients', {
                count: clients?.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform Appointment data to API format
     * Uses therapistId and clientId naming convention
     *
     * @param appointment - Appointment record
     * @returns Appointment in API format
     */
    /**
       * Transform Appointment data to API format
       * Uses snake_case naming convention and enriched data
       *
       * @param appointment - Appointment record with client and therapist relations
       * @returns Appointment in enriched API format
       */
    static transformAppointmentResponse(appointment) {
        try {
            return {
                // Core fields (snake_case)
                appointment_id: appointment.id.toString(),
                therapist_id: appointment.therapistId.toString(),
                client_id: appointment.clientId?.toString() || null,
                session_time: appointment.startTime?.toISOString() || '',
                duration: this.calculateDuration(appointment.startTime, appointment.endTime),
                status: appointment.status || 'scheduled',
                session_topic: appointment.consultingReason || null,
                notes: appointment.notes || '',
                video_session_name: appointment.videoRoomId || '',
                created_at: appointment.createdAt?.toISOString() || new Date().toISOString(),
                // Computed/aggregated fields at root level
                client_name: appointment.client ? this.getFullName(appointment.client) : null,
                client_image_path: appointment.client?.profilePhoto || null,
                // Nested objects
                client: this.buildClientObject(appointment.client),
                therapist: this.buildTherapistObject(appointment.therapist),
                // Additional fields (snake_case)
                type: appointment.type || 'individual',
                session_fees: appointment.sessionFees || null,
                total_fees: appointment.totalFees || null,
                cancelled_at: appointment.cancelledAt?.toISOString() || null,
                cancelled_by: appointment.cancelledBy?.toString() || null,
                cancellation_reason: appointment.cancellationReason || ''
            };
        }
        catch (error) {
            logger.error('Error transforming appointment response', {
                appointmentId: appointment?.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform list of Appointments to API format
     *
     * @param appointments - Array of appointment records
     * @returns Array of appointments in API format
     */
    static transformAppointmentsResponse(appointments) {
        try {
            return appointments.map((appointment) => this.transformAppointmentResponse(appointment));
        }
        catch (error) {
            logger.error('Error transforming appointments response', {
                count: appointments?.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform ClinicalNote data to API format
     *
     * @param note - ClinicalNote record
     * @returns ClinicalNote in API format
     */
    static transformClinicalNoteResponse(note) {
        try {
            return {
                noteId: note.id.toString(),
                appointmentId: note.appointmentId?.toString() || null,
                therapistId: note.therapistId.toString(),
                clientId: note.clientId?.toString() || null,
                noteType: note.noteType || 'progress_note',
                subjective: note.subjective || '',
                objective: note.objective || '',
                assessment: note.assessment || '',
                plan: note.plan || '',
                diagnoses: Array.isArray(note.diagnoses) ? note.diagnoses : [],
                isSigned: note.isSigned || false,
                signedAt: note.signedAt?.toISOString() || null,
                signedBy: note.signedBy?.toString() || null,
                addendums: Array.isArray(note.addendums) ? note.addendums : [],
                createdAt: note.createdAt?.toISOString() || new Date().toISOString(),
                updatedAt: note.updatedAt?.toISOString() || new Date().toISOString(),
            };
        }
        catch (error) {
            logger.error('Error transforming clinical note response', {
                noteId: note?.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform list of ClinicalNotes to API format
     *
     * @param notes - Array of clinical note records
     * @returns Array of notes in API format
     */
    static transformClinicalNotesResponse(notes) {
        try {
            return notes.map((note) => this.transformClinicalNoteResponse(note));
        }
        catch (error) {
            logger.error('Error transforming clinical notes response', {
                count: notes?.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform paginated response with transformed items
     *
     * @param items - Array of items to transform
     * @param total - Total count
     * @param transformFn - Transformation function to apply
     * @returns Paginated response with transformed items
     */
    static transformPaginatedResponse(items, total, transformFn) {
        try {
            return {
                items: items.map(transformFn),
                total,
            };
        }
        catch (error) {
            logger.error('Error transforming paginated response', {
                itemCount: items?.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform error response to maintain consistency
     *
     * @param error - Error object
     * @param statusCode - HTTP status code
     * @returns Formatted error response
     */
    static transformErrorResponse(error, statusCode = 500) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error('Error response transformation', {
            statusCode,
            message,
        });
        return {
            error: {
                statusCode,
                message,
                timestamp: new Date().toISOString(),
            },
        };
    }
    /**
     * Extract extended profile fields from therapist profile
     * Includes licenses, specialties, NPI, credentials
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Extended profile fields object
     */
    static extractExtendedProfileFields(therapistProfile) {
        try {
            return {
                licenseNumber: therapistProfile.licenseNumber || '',
                licenseState: therapistProfile.licenseState || '',
                licenseExpiration: therapistProfile.licenseExpiration?.toISOString() || null,
                npi: therapistProfile.npi || '',
                clinicalSpecialties: Array.isArray(therapistProfile.clinicalSpecialties)
                    ? therapistProfile.clinicalSpecialties
                    : [],
                therapeuticModalities: Array.isArray(therapistProfile.therapeuticModalities)
                    ? therapistProfile.therapeuticModalities
                    : [],
                sessionLengthsOffered: Array.isArray(therapistProfile.sessionLengthsOffered)
                    ? therapistProfile.sessionLengthsOffered
                    : [],
                acceptedInsurances: Array.isArray(therapistProfile.acceptedInsurances)
                    ? therapistProfile.acceptedInsurances
                    : [],
                yearsOfExperience: therapistProfile.yearsOfExperience || 0,
                acceptingNewClients: therapistProfile.acceptingNewClients ?? true,
                timezone: therapistProfile.timezone || 'UTC',
            };
        }
        catch (error) {
            logger.error('Error extracting extended profile fields', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Validate extended profile fields are present and valid
     *
     * @param extendedProfile - Extended profile object
     * @returns true if all required extended fields are valid
     */
    static validateExtendedProfileFields(extendedProfile) {
        try {
            const requiredFields = [
                'licenseNumber',
                'licenseState',
                'npi',
                'clinicalSpecialties',
                'therapeuticModalities',
            ];
            const missingFields = requiredFields.filter((field) => !(field in extendedProfile));
            if (missingFields.length > 0) {
                logger.warn('Extended profile missing required fields', {
                    missingFields,
                });
                return false;
            }
            // Validate array fields
            if (!Array.isArray(extendedProfile.clinicalSpecialties)) {
                logger.warn('clinicalSpecialties is not an array');
                return false;
            }
            if (!Array.isArray(extendedProfile.therapeuticModalities)) {
                logger.warn('therapeuticModalities is not an array');
                return false;
            }
            return true;
        }
        catch (error) {
            logger.error('Error validating extended profile fields', {
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }
    /**
     * Map clinical specialties from doctor format to therapist format
     *
     * @param specialties - Array of specialty strings
     * @returns Mapped clinical specialties
     */
    static mapClinicalSpecialties(specialties) {
        try {
            if (!Array.isArray(specialties)) {
                return [];
            }
            // Map common specialty names to standardized format
            const specialtyMap = {
                'depression': 'depression',
                'anxiety': 'anxiety',
                'trauma': 'trauma',
                'ptsd': 'PTSD',
                'ocd': 'OCD',
                'bipolar': 'bipolar disorder',
                'schizophrenia': 'schizophrenia',
                'eating disorder': 'eating disorder',
                'substance abuse': 'substance abuse',
                'addiction': 'addiction',
                'couples therapy': 'couples therapy',
                'family therapy': 'family therapy',
                'child therapy': 'child therapy',
                'adolescent therapy': 'adolescent therapy',
            };
            return specialties.map((specialty) => specialtyMap[specialty.toLowerCase()] || specialty);
        }
        catch (error) {
            logger.error('Error mapping clinical specialties', {
                error: error instanceof Error ? error.message : String(error),
            });
            return specialties || [];
        }
    }
    /**
     * Map therapeutic modalities from doctor format to therapist format
     *
     * @param modalities - Array of modality strings
     * @returns Mapped therapeutic modalities
     */
    static mapTherapeuticModalities(modalities) {
        try {
            if (!Array.isArray(modalities)) {
                return [];
            }
            // Map common modality names to standardized format
            const modalityMap = {
                'cbt': 'Cognitive Behavioral Therapy',
                'dbt': 'Dialectical Behavior Therapy',
                'act': 'Acceptance and Commitment Therapy',
                'psychodynamic': 'Psychodynamic Therapy',
                'humanistic': 'Humanistic Therapy',
                'existential': 'Existential Therapy',
                'gestalt': 'Gestalt Therapy',
                'emdr': 'Eye Movement Desensitization and Reprocessing',
                'somatic': 'Somatic Therapy',
                'mindfulness': 'Mindfulness-Based Therapy',
            };
            return modalities.map((modality) => modalityMap[modality.toLowerCase()] || modality);
        }
        catch (error) {
            logger.error('Error mapping therapeutic modalities', {
                error: error instanceof Error ? error.message : String(error),
            });
            return modalities || [];
        }
    }
    /**
     * Validate transformation output has required fields
     *
     * @param transformed - Transformed object
     * @param requiredFields - Array of required field names
     * @returns true if all required fields present
     */
    static validateTransformation(transformed, requiredFields) {
        try {
            const missingFields = requiredFields.filter((field) => !(field in transformed));
            if (missingFields.length > 0) {
                logger.warn('Transformation missing required fields', {
                    missingFields,
                });
                return false;
            }
            return true;
        }
        catch (error) {
            logger.error('Error validating transformation', {
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }
    /**
     * Transform TherapistProfile service fields to API format
     * Maps session lengths and accepted insurances to consultation service format
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Service information in API format
     */
    static transformTherapistServiceToApi(therapistProfile) {
        try {
            return {
                sessionLengthsOffered: Array.isArray(therapistProfile.sessionLengthsOffered)
                    ? therapistProfile.sessionLengthsOffered
                    : [],
                acceptedInsurances: Array.isArray(therapistProfile.acceptedInsurances)
                    ? therapistProfile.acceptedInsurances
                    : [],
                therapeuticModalities: Array.isArray(therapistProfile.therapeuticModalities)
                    ? therapistProfile.therapeuticModalities
                    : [],
                clinicalSpecialties: Array.isArray(therapistProfile.clinicalSpecialties)
                    ? therapistProfile.clinicalSpecialties
                    : [],
                yearsOfExperience: therapistProfile.yearsOfExperience || 0,
                acceptingNewClients: therapistProfile.acceptingNewClients ?? true,
                timezone: therapistProfile.timezone || 'UTC',
            };
        }
        catch (error) {
            logger.error('Error transforming therapist service', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform list of therapist services to API format
     *
     * @param therapistProfiles - Array of TherapistProfile records
     * @returns Array of service information in API format
     */
    static transformTherapistServicesToApi(therapistProfiles) {
        try {
            return therapistProfiles.map((profile) => this.transformTherapistServiceToApi(profile));
        }
        catch (error) {
            logger.error('Error transforming therapist services', {
                count: therapistProfiles?.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Map service types to therapeutic modalities
     * Converts consultation service types to therapy modalities
     *
     * @param serviceType - Service type (e.g., 'video', 'chat', 'phone')
     * @returns Mapped therapeutic modality
     */
    static mapServiceTypeToModality(serviceType) {
        try {
            const serviceToModalityMap = {
                'video': 'Video Therapy',
                'chat': 'Chat Therapy',
                'phone': 'Phone Therapy',
                'in-person': 'In-Person Therapy',
                'group': 'Group Therapy',
                'couples': 'Couples Therapy',
                'family': 'Family Therapy',
                'individual': 'Individual Therapy',
            };
            return serviceToModalityMap[serviceType.toLowerCase()] || serviceType;
        }
        catch (error) {
            logger.error('Error mapping service type to modality', {
                serviceType,
                error: error instanceof Error ? error.message : String(error),
            });
            return serviceType;
        }
    }
    /**
     * Map service types to therapeutic modalities (batch)
     *
     * @param serviceTypes - Array of service types
     * @returns Array of mapped therapeutic modalities
     */
    static mapServiceTypesToModalities(serviceTypes) {
        try {
            if (!Array.isArray(serviceTypes)) {
                return [];
            }
            return serviceTypes.map((type) => this.mapServiceTypeToModality(type));
        }
        catch (error) {
            logger.error('Error mapping service types to modalities', {
                count: serviceTypes?.length,
                error: error instanceof Error ? error.message : String(error),
            });
            return serviceTypes || [];
        }
    }
    /**
     * Extract pricing information from therapist profile
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Pricing information object
     */
    static extractPricingInfo(therapistProfile) {
        try {
            return {
                pricePerHour: therapistProfile.pricePerHour || 0,
                sessionLengthsOffered: Array.isArray(therapistProfile.sessionLengthsOffered)
                    ? therapistProfile.sessionLengthsOffered
                    : [],
                acceptedInsurances: Array.isArray(therapistProfile.acceptedInsurances)
                    ? therapistProfile.acceptedInsurances
                    : [],
            };
        }
        catch (error) {
            logger.error('Error extracting pricing info', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Extract availability information from therapist profile
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Availability information object
     */
    static extractAvailabilityInfo(therapistProfile) {
        try {
            return {
                weeklySchedule: therapistProfile.weeklySchedule || {},
                timezone: therapistProfile.timezone || 'UTC',
                acceptingNewClients: therapistProfile.acceptingNewClients ?? true,
            };
        }
        catch (error) {
            logger.error('Error extracting availability info', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Validate service information is complete
     *
     * @param serviceInfo - Service information object
     * @returns true if service information is valid
     */
    static validateServiceInfo(serviceInfo) {
        try {
            const requiredFields = [
                'sessionLengthsOffered',
                'acceptedInsurances',
            ];
            const missingFields = requiredFields.filter((field) => !(field in serviceInfo));
            if (missingFields.length > 0) {
                logger.warn('Service info missing required fields', {
                    missingFields,
                });
                return false;
            }
            // Validate array fields
            if (!Array.isArray(serviceInfo.sessionLengthsOffered)) {
                logger.warn('sessionLengthsOffered is not an array');
                return false;
            }
            if (!Array.isArray(serviceInfo.acceptedInsurances)) {
                logger.warn('acceptedInsurances is not an array');
                return false;
            }
            return true;
        }
        catch (error) {
            logger.error('Error validating service info', {
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }
    /**
     * Transform consultation service from DynamoDB format to Prisma format
     *
     * @param consultationService - DynamoDB consultation service record
     * @returns Transformed service for Prisma
     */
    static transformConsultationServiceToPrisma(consultationService) {
        try {
            return {
                sessionLengthsOffered: consultationService.sessionLengthsOffered || [],
                acceptedInsurances: consultationService.acceptedInsurances || [],
                pricePerHour: consultationService.pricePerHour,
                displayName: consultationService.displayName,
                description: consultationService.description,
                iconPath: consultationService.iconPath,
                isEnabled: consultationService.isEnabled !== false,
            };
        }
        catch (error) {
            logger.error('Error transforming consultation service to Prisma', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform Prisma therapist profile to consultation service format
     *
     * @param therapistId - Therapist user ID
     * @param therapistProfile - TherapistProfile record
     * @returns Consultation service in API format
     */
    static transformPrismaToConsultationService(therapistId, therapistProfile) {
        try {
            return {
                therapistId: therapistId.toString(),
                sessionLengthsOffered: Array.isArray(therapistProfile.sessionLengthsOffered)
                    ? therapistProfile.sessionLengthsOffered
                    : [],
                acceptedInsurances: Array.isArray(therapistProfile.acceptedInsurances)
                    ? therapistProfile.acceptedInsurances
                    : [],
                therapeuticModalities: Array.isArray(therapistProfile.therapeuticModalities)
                    ? therapistProfile.therapeuticModalities
                    : [],
                clinicalSpecialties: Array.isArray(therapistProfile.clinicalSpecialties)
                    ? therapistProfile.clinicalSpecialties
                    : [],
                yearsOfExperience: therapistProfile.yearsOfExperience || 0,
                acceptingNewClients: therapistProfile.acceptingNewClients ?? true,
                timezone: therapistProfile.timezone || 'UTC',
                createdAt: therapistProfile.createdAt?.toISOString() || new Date().toISOString(),
                updatedAt: therapistProfile.updatedAt?.toISOString() || new Date().toISOString(),
            };
        }
        catch (error) {
            logger.error('Error transforming Prisma to consultation service', {
                therapistId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Extract medical history from client profile
     * Transforms medical history data to API format
     *
     * @param clientProfile - ClientProfile record
     * @returns Medical history object
     */
    static extractMedicalHistory(clientProfile) {
        try {
            const medicalHistory = clientProfile.medicalHistory || {};
            return {
                conditions: medicalHistory.conditions || [],
                medications: medicalHistory.medications || [],
                allergies: medicalHistory.allergies || [],
                surgeries: medicalHistory.surgeries || [],
                familyHistory: medicalHistory.familyHistory || {},
                notes: medicalHistory.notes || '',
            };
        }
        catch (error) {
            logger.error('Error extracting medical history', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Extract treatment plan from client profile
     * Transforms treatment plan data to API format
     *
     * @param clientProfile - ClientProfile record
     * @returns Treatment plan object
     */
    static extractTreatmentPlan(clientProfile) {
        try {
            const treatmentPlan = clientProfile.treatmentPlan || {};
            return {
                goals: treatmentPlan.goals || [],
                interventions: treatmentPlan.interventions || [],
                frequency: treatmentPlan.frequency || 'weekly',
                duration: treatmentPlan.duration || '',
                targetOutcomes: treatmentPlan.targetOutcomes || [],
                notes: treatmentPlan.notes || '',
                startDate: treatmentPlan.startDate?.toISOString() || null,
                reviewDate: treatmentPlan.reviewDate?.toISOString() || null,
            };
        }
        catch (error) {
            logger.error('Error extracting treatment plan', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Extract safety risk assessment from client profile
     * Transforms safety risk assessment data to API format
     *
     * @param clientProfile - ClientProfile record
     * @returns Safety risk assessment object
     */
    static extractSafetyRiskAssessment(clientProfile) {
        try {
            const assessment = clientProfile.safetyRiskAssessment || {};
            return {
                riskLevel: clientProfile.safetyRiskLevel || 'low',
                suicideRisk: assessment.suicideRisk || 'none',
                homicideRisk: assessment.homicideRisk || 'none',
                selfHarmRisk: assessment.selfHarmRisk || 'none',
                substanceAbuseRisk: assessment.substanceAbuseRisk || 'none',
                riskFactors: assessment.riskFactors || [],
                protectiveFactors: assessment.protectiveFactors || [],
                safetyPlan: assessment.safetyPlan || {},
                lastAssessmentDate: assessment.lastAssessmentDate?.toISOString() || null,
                assessedBy: assessment.assessedBy || '',
                notes: assessment.notes || '',
            };
        }
        catch (error) {
            logger.error('Error extracting safety risk assessment', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform medical history to Prisma format
     * Converts API medical history to storage format
     *
     * @param medicalHistory - Medical history object from API
     * @returns Transformed medical history for Prisma
     */
    static transformMedicalHistoryToPrisma(medicalHistory) {
        try {
            return {
                conditions: Array.isArray(medicalHistory.conditions) ? medicalHistory.conditions : [],
                medications: Array.isArray(medicalHistory.medications) ? medicalHistory.medications : [],
                allergies: Array.isArray(medicalHistory.allergies) ? medicalHistory.allergies : [],
                surgeries: Array.isArray(medicalHistory.surgeries) ? medicalHistory.surgeries : [],
                familyHistory: medicalHistory.familyHistory || {},
                notes: medicalHistory.notes || '',
            };
        }
        catch (error) {
            logger.error('Error transforming medical history to Prisma', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform treatment plan to Prisma format
     * Converts API treatment plan to storage format
     *
     * @param treatmentPlan - Treatment plan object from API
     * @returns Transformed treatment plan for Prisma
     */
    static transformTreatmentPlanToPrisma(treatmentPlan) {
        try {
            return {
                goals: Array.isArray(treatmentPlan.goals) ? treatmentPlan.goals : [],
                interventions: Array.isArray(treatmentPlan.interventions) ? treatmentPlan.interventions : [],
                frequency: treatmentPlan.frequency || 'weekly',
                duration: treatmentPlan.duration || '',
                targetOutcomes: Array.isArray(treatmentPlan.targetOutcomes) ? treatmentPlan.targetOutcomes : [],
                notes: treatmentPlan.notes || '',
                startDate: treatmentPlan.startDate ? new Date(treatmentPlan.startDate) : null,
                reviewDate: treatmentPlan.reviewDate ? new Date(treatmentPlan.reviewDate) : null,
            };
        }
        catch (error) {
            logger.error('Error transforming treatment plan to Prisma', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Transform safety risk assessment to Prisma format
     * Converts API safety risk assessment to storage format
     *
     * @param assessment - Safety risk assessment object from API
     * @returns Transformed assessment for Prisma
     */
    static transformSafetyRiskAssessmentToPrisma(assessment) {
        try {
            return {
                riskLevel: assessment.riskLevel || 'low',
                assessment: {
                    suicideRisk: assessment.suicideRisk || 'none',
                    homicideRisk: assessment.homicideRisk || 'none',
                    selfHarmRisk: assessment.selfHarmRisk || 'none',
                    substanceAbuseRisk: assessment.substanceAbuseRisk || 'none',
                    riskFactors: Array.isArray(assessment.riskFactors) ? assessment.riskFactors : [],
                    protectiveFactors: Array.isArray(assessment.protectiveFactors) ? assessment.protectiveFactors : [],
                    safetyPlan: assessment.safetyPlan || {},
                    lastAssessmentDate: assessment.lastAssessmentDate ? new Date(assessment.lastAssessmentDate) : null,
                    assessedBy: assessment.assessedBy || '',
                    notes: assessment.notes || '',
                },
            };
        }
        catch (error) {
            logger.error('Error transforming safety risk assessment to Prisma', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Validate medical history data
     * Ensures medical history has required structure
     *
     * @param medicalHistory - Medical history object
     * @returns true if medical history is valid
     */
    static validateMedicalHistory(medicalHistory) {
        try {
            if (!medicalHistory) {
                return true; // Medical history is optional
            }
            // Validate array fields
            if (medicalHistory.conditions && !Array.isArray(medicalHistory.conditions)) {
                logger.warn('Medical history conditions is not an array');
                return false;
            }
            if (medicalHistory.medications && !Array.isArray(medicalHistory.medications)) {
                logger.warn('Medical history medications is not an array');
                return false;
            }
            if (medicalHistory.allergies && !Array.isArray(medicalHistory.allergies)) {
                logger.warn('Medical history allergies is not an array');
                return false;
            }
            if (medicalHistory.surgeries && !Array.isArray(medicalHistory.surgeries)) {
                logger.warn('Medical history surgeries is not an array');
                return false;
            }
            return true;
        }
        catch (error) {
            logger.error('Error validating medical history', {
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }
    /**
     * Validate treatment plan data
     * Ensures treatment plan has required structure
     *
     * @param treatmentPlan - Treatment plan object
     * @returns true if treatment plan is valid
     */
    static validateTreatmentPlan(treatmentPlan) {
        try {
            if (!treatmentPlan) {
                return true; // Treatment plan is optional
            }
            // Validate array fields
            if (treatmentPlan.goals && !Array.isArray(treatmentPlan.goals)) {
                logger.warn('Treatment plan goals is not an array');
                return false;
            }
            if (treatmentPlan.interventions && !Array.isArray(treatmentPlan.interventions)) {
                logger.warn('Treatment plan interventions is not an array');
                return false;
            }
            if (treatmentPlan.targetOutcomes && !Array.isArray(treatmentPlan.targetOutcomes)) {
                logger.warn('Treatment plan targetOutcomes is not an array');
                return false;
            }
            return true;
        }
        catch (error) {
            logger.error('Error validating treatment plan', {
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }
    /**
     * Validate safety risk assessment data
     * Ensures safety risk assessment has required structure
     *
     * @param assessment - Safety risk assessment object
     * @returns true if assessment is valid
     */
    static validateSafetyRiskAssessment(assessment) {
        try {
            if (!assessment) {
                return true; // Assessment is optional
            }
            // Validate risk level
            const validRiskLevels = ['low', 'moderate', 'high', 'critical'];
            if (assessment.riskLevel && !validRiskLevels.includes(assessment.riskLevel)) {
                logger.warn('Invalid risk level', { riskLevel: assessment.riskLevel });
                return false;
            }
            // Validate array fields
            if (assessment.riskFactors && !Array.isArray(assessment.riskFactors)) {
                logger.warn('Assessment riskFactors is not an array');
                return false;
            }
            if (assessment.protectiveFactors && !Array.isArray(assessment.protectiveFactors)) {
                logger.warn('Assessment protectiveFactors is not an array');
                return false;
            }
            return true;
        }
        catch (error) {
            logger.error('Error validating safety risk assessment', {
                error: error instanceof Error ? error.message : String(error),
            });
            return false;
        }
    }
    /**
     * Extract emergency contact from client profile
     *
     * @param clientProfile - ClientProfile record
     * @returns Emergency contact object
     */
    static extractEmergencyContact(clientProfile) {
        try {
            const contact = clientProfile.emergencyContact || {};
            return {
                name: contact.name || '',
                relationship: contact.relationship || '',
                phone: contact.phone || '',
                email: contact.email || '',
                address: contact.address || '',
            };
        }
        catch (error) {
            logger.error('Error extracting emergency contact', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Extract insurance information from client profile
     *
     * @param clientProfile - ClientProfile record
     * @returns Insurance information object
     */
    static extractInsuranceInfo(clientProfile) {
        try {
            return {
                provider: clientProfile.insuranceProvider || '',
                policyNumber: clientProfile.insurancePolicyNumber || '',
                groupNumber: clientProfile.insuranceGroupNumber || '',
            };
        }
        catch (error) {
            logger.error('Error extracting insurance info', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Extract session preferences from client profile
     *
     * @param clientProfile - ClientProfile record
     * @returns Session preferences object
     */
    static extractSessionPreferences(clientProfile) {
        try {
            return {
                preferredSessionLength: clientProfile.preferredSessionLength || 60,
                preferredTherapyType: clientProfile.preferredTherapyType || 'individual',
            };
        }
        catch (error) {
            logger.error('Error extracting session preferences', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Helper function to aggregate full name from user object
     * Concatenates firstName and lastName with space separator
     * Handles null/empty values gracefully
     *
     * @param user - User object with firstName and lastName
     * @returns Trimmed full name string
     */
    static getFullName(user) {
        if (!user)
            return '';
        const firstName = user.firstName || '';
        const lastName = user.lastName || '';
        return `${firstName} ${lastName}`.trim();
    }
    /**
     * Helper function to calculate duration in minutes
     * Calculates the difference between endTime and startTime
     * Returns 0 for null values or invalid ranges
     *
     * @param startTime - Start time as Date or null
     * @param endTime - End time as Date or null
     * @returns Duration in minutes as integer, or 0 if invalid
     */
    static calculateDuration(startTime, endTime) {
        if (!startTime || !endTime)
            return 0;
        const startMs = new Date(startTime).getTime();
        const endMs = new Date(endTime).getTime();
        if (endMs < startMs)
            return 0;
        return Math.floor((endMs - startMs) / (1000 * 60));
    }
    /**
     * Helper function to build client object for API response
     * Constructs nested client object with complete profile information
     * Returns null if client is null
     *
     * @param client - Client user object with profile data
     * @returns Client object with id, name, gender, dateOfBirth, profilePhoto, or null
     */
    static buildClientObject(client) {
        if (!client)
            return null;
        return {
            id: client.id.toString(),
            name: this.getFullName(client),
            gender: client.gender || null,
            dateOfBirth: client.dateOfBirth?.toISOString() || null,
            profilePhoto: client.profilePhoto || null
        };
    }
    /**
     * Helper function to build therapist object for API response
     * Constructs nested therapist object with complete profile information
     * Returns null if therapist is null
     *
     * @param therapist - Therapist user object with profile data
     * @returns Therapist object with id, name, title, location, profilePhoto, or null
     */
    static buildTherapistObject(therapist) {
        if (!therapist)
            return null;
        return {
            id: therapist.id.toString(),
            name: this.getFullName(therapist),
            title: therapist.therapistProfile?.title || null,
            location: therapist.therapistProfile?.location || null,
            profilePhoto: therapist.profilePhoto || null
        };
    }
}
exports.DataTransformationService = DataTransformationService;
//# sourceMappingURL=data-transformation-service.js.map