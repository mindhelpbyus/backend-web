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
var logger_1 = require("../shared/logger");
var logger = (0, logger_1.createLogger)('DataTransformationService');
/**
 * Transforms bedrockhealth Therapist data to API Doctor format
 * Maintains backward compatibility with existing API responses
 */
var DataTransformationService = /** @class */ (function () {
    function DataTransformationService() {
    }
    /**
     * Transform Therapist (User + TherapistProfile) to Doctor API format
     * Includes extended profile fields like licenses, specialties, NPI, credentials
     *
     * @param user - User record with role='therapist'
     * @param therapistProfile - TherapistProfile record
     * @returns Doctor format for API response
     */
    DataTransformationService.transformTherapistToDoctor = function (user, therapistProfile) {
        var _a, _b, _c, _d;
        try {
            var profile = therapistProfile || {};
            return {
                doctorId: user.id.toString(),
                name: "".concat(user.firstName, " ").concat(user.lastName).trim(),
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
                licenseExpiration: ((_a = profile.licenseExpiration) === null || _a === void 0 ? void 0 : _a.toISOString()) || null,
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
                acceptingNewClients: (_b = profile.acceptingNewClients) !== null && _b !== void 0 ? _b : true,
                timezone: profile.timezone || 'UTC',
                createdAt: ((_c = user.createdAt) === null || _c === void 0 ? void 0 : _c.toISOString()) || new Date().toISOString(),
                updatedAt: ((_d = user.updatedAt) === null || _d === void 0 ? void 0 : _d.toISOString()) || new Date().toISOString(),
            };
        }
        catch (error) {
            logger.error('Error transforming therapist to doctor', {
                userId: user === null || user === void 0 ? void 0 : user.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Transform Therapist to Doctor Basic Info format (minimal fields only)
     * Used for /therapists endpoints - returns only basic attributes
     *
     * @param user - User record with role='therapist'
     * @param therapistProfile - TherapistProfile record
     * @returns Doctor basic info format for API response
     */
    DataTransformationService.transformTherapistToDoctorBasic = function (user, therapistProfile) {
        try {
            var profile = therapistProfile || {};
            return {
                userId: user.id.toString(),
                name: "".concat(user.firstName, " ").concat(user.lastName).trim(),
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
                userId: user === null || user === void 0 ? void 0 : user.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Transform list of Therapists to Doctor Basic Info format
     *
     * @param therapists - Array of therapist records with profiles
     * @returns Array of Doctor basic info format records
     */
    DataTransformationService.transformTherapistsToDoctorBasic = function (therapists) {
        var _this = this;
        try {
            return therapists.map(function (therapist) {
                return _this.transformTherapistToDoctorBasic(therapist, therapist.therapistProfile);
            });
        }
        catch (error) {
            logger.error('Error transforming therapists to doctors basic', {
                count: therapists === null || therapists === void 0 ? void 0 : therapists.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Transform list of Therapists to Doctor API format
     *
     * @param therapists - Array of therapist records with profiles
     * @returns Array of Doctor format records
     */
    DataTransformationService.transformTherapistsToDoctor = function (therapists) {
        var _this = this;
        try {
            return therapists.map(function (therapist) {
                return _this.transformTherapistToDoctor(therapist, therapist.therapistProfile);
            });
        }
        catch (error) {
            logger.error('Error transforming therapists to doctors', {
                count: therapists === null || therapists === void 0 ? void 0 : therapists.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Transform Client (User + ClientProfile) to Patient API format
     * Maintains backward compatibility with existing API responses
     *
     * @param user - User record with role='client'
     * @param clientProfile - ClientProfile record
     * @returns Patient format for API response
     */
    DataTransformationService.transformClientToPatient = function (user, clientProfile) {
        var _a, _b, _c;
        try {
            var profile = clientProfile || {};
            return {
                patientId: user.id.toString(),
                name: "".concat(user.firstName, " ").concat(user.lastName).trim(),
                email: user.email,
                medicalHistory: profile.medicalHistory || {},
                treatmentPlan: profile.treatmentPlan || {},
                assignedTherapistId: ((_a = profile.assignedTherapistId) === null || _a === void 0 ? void 0 : _a.toString()) || null,
                safetyRiskLevel: profile.safetyRiskLevel || 'low',
                safetyRiskAssessment: profile.safetyRiskAssessment || {},
                emergencyContact: profile.emergencyContact || {},
                insuranceProvider: profile.insuranceProvider || '',
                insurancePolicyNumber: profile.insurancePolicyNumber || '',
                insuranceGroupNumber: profile.insuranceGroupNumber || '',
                preferredSessionLength: profile.preferredSessionLength || 60,
                preferredTherapyType: profile.preferredTherapyType || 'individual',
                isActive: user.isActive,
                createdAt: ((_b = user.createdAt) === null || _b === void 0 ? void 0 : _b.toISOString()) || new Date().toISOString(),
                updatedAt: ((_c = user.updatedAt) === null || _c === void 0 ? void 0 : _c.toISOString()) || new Date().toISOString(),
            };
        }
        catch (error) {
            logger.error('Error transforming client to patient', {
                userId: user === null || user === void 0 ? void 0 : user.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Transform list of Clients to Patient API format
     *
     * @param clients - Array of client records with profiles
     * @returns Array of Patient format records
     */
    DataTransformationService.transformClientsToPatient = function (clients) {
        var _this = this;
        try {
            return clients.map(function (client) {
                return _this.transformClientToPatient(client, client.clientProfile);
            });
        }
        catch (error) {
            logger.error('Error transforming clients to patients', {
                count: clients === null || clients === void 0 ? void 0 : clients.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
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
    DataTransformationService.transformAppointmentResponse = function (appointment) {
        var _a, _b, _c, _d, _e, _f;
        try {
            return {
                // Core fields (snake_case)
                appointment_id: appointment.id.toString(),
                therapist_id: appointment.therapistId.toString(),
                client_id: ((_a = appointment.clientId) === null || _a === void 0 ? void 0 : _a.toString()) || null,
                session_time: ((_b = appointment.startTime) === null || _b === void 0 ? void 0 : _b.toISOString()) || '',
                duration: this.calculateDuration(appointment.startTime, appointment.endTime),
                status: appointment.status || 'scheduled',
                session_topic: appointment.consultingReason || null,
                notes: appointment.notes || '',
                video_session_name: appointment.videoRoomId || '',
                created_at: ((_c = appointment.createdAt) === null || _c === void 0 ? void 0 : _c.toISOString()) || new Date().toISOString(),
                // Computed/aggregated fields at root level
                client_name: appointment.client ? this.getFullName(appointment.client) : null,
                client_image_path: ((_d = appointment.client) === null || _d === void 0 ? void 0 : _d.profilePhoto) || null,
                // Nested objects
                client: this.buildClientObject(appointment.client),
                therapist: this.buildTherapistObject(appointment.therapist),
                // Additional fields (snake_case)
                type: appointment.type || 'individual',
                session_fees: appointment.sessionFees || null,
                total_fees: appointment.totalFees || null,
                cancelled_at: ((_e = appointment.cancelledAt) === null || _e === void 0 ? void 0 : _e.toISOString()) || null,
                cancelled_by: ((_f = appointment.cancelledBy) === null || _f === void 0 ? void 0 : _f.toString()) || null,
                cancellation_reason: appointment.cancellationReason || ''
            };
        }
        catch (error) {
            logger.error('Error transforming appointment response', {
                appointmentId: appointment === null || appointment === void 0 ? void 0 : appointment.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Transform list of Appointments to API format
     *
     * @param appointments - Array of appointment records
     * @returns Array of appointments in API format
     */
    DataTransformationService.transformAppointmentsResponse = function (appointments) {
        var _this = this;
        try {
            return appointments.map(function (appointment) {
                return _this.transformAppointmentResponse(appointment);
            });
        }
        catch (error) {
            logger.error('Error transforming appointments response', {
                count: appointments === null || appointments === void 0 ? void 0 : appointments.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Transform ClinicalNote data to API format
     *
     * @param note - ClinicalNote record
     * @returns ClinicalNote in API format
     */
    DataTransformationService.transformClinicalNoteResponse = function (note) {
        var _a, _b, _c, _d, _e, _f;
        try {
            return {
                noteId: note.id.toString(),
                appointmentId: ((_a = note.appointmentId) === null || _a === void 0 ? void 0 : _a.toString()) || null,
                therapistId: note.therapistId.toString(),
                clientId: ((_b = note.clientId) === null || _b === void 0 ? void 0 : _b.toString()) || null,
                noteType: note.noteType || 'progress_note',
                subjective: note.subjective || '',
                objective: note.objective || '',
                assessment: note.assessment || '',
                plan: note.plan || '',
                diagnoses: Array.isArray(note.diagnoses) ? note.diagnoses : [],
                isSigned: note.isSigned || false,
                signedAt: ((_c = note.signedAt) === null || _c === void 0 ? void 0 : _c.toISOString()) || null,
                signedBy: ((_d = note.signedBy) === null || _d === void 0 ? void 0 : _d.toString()) || null,
                addendums: Array.isArray(note.addendums) ? note.addendums : [],
                createdAt: ((_e = note.createdAt) === null || _e === void 0 ? void 0 : _e.toISOString()) || new Date().toISOString(),
                updatedAt: ((_f = note.updatedAt) === null || _f === void 0 ? void 0 : _f.toISOString()) || new Date().toISOString(),
            };
        }
        catch (error) {
            logger.error('Error transforming clinical note response', {
                noteId: note === null || note === void 0 ? void 0 : note.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Transform list of ClinicalNotes to API format
     *
     * @param notes - Array of clinical note records
     * @returns Array of notes in API format
     */
    DataTransformationService.transformClinicalNotesResponse = function (notes) {
        var _this = this;
        try {
            return notes.map(function (note) { return _this.transformClinicalNoteResponse(note); });
        }
        catch (error) {
            logger.error('Error transforming clinical notes response', {
                count: notes === null || notes === void 0 ? void 0 : notes.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Transform paginated response with transformed items
     *
     * @param items - Array of items to transform
     * @param total - Total count
     * @param transformFn - Transformation function to apply
     * @returns Paginated response with transformed items
     */
    DataTransformationService.transformPaginatedResponse = function (items, total, transformFn) {
        try {
            return {
                items: items.map(transformFn),
                total: total,
            };
        }
        catch (error) {
            logger.error('Error transforming paginated response', {
                itemCount: items === null || items === void 0 ? void 0 : items.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Transform error response to maintain consistency
     *
     * @param error - Error object
     * @param statusCode - HTTP status code
     * @returns Formatted error response
     */
    DataTransformationService.transformErrorResponse = function (error, statusCode) {
        if (statusCode === void 0) { statusCode = 500; }
        var message = error instanceof Error ? error.message : String(error);
        logger.error('Error response transformation', {
            statusCode: statusCode,
            message: message,
        });
        return {
            error: {
                statusCode: statusCode,
                message: message,
                timestamp: new Date().toISOString(),
            },
        };
    };
    /**
     * Extract extended profile fields from therapist profile
     * Includes licenses, specialties, NPI, credentials
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Extended profile fields object
     */
    DataTransformationService.extractExtendedProfileFields = function (therapistProfile) {
        var _a, _b;
        try {
            return {
                licenseNumber: therapistProfile.licenseNumber || '',
                licenseState: therapistProfile.licenseState || '',
                licenseExpiration: ((_a = therapistProfile.licenseExpiration) === null || _a === void 0 ? void 0 : _a.toISOString()) || null,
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
                acceptingNewClients: (_b = therapistProfile.acceptingNewClients) !== null && _b !== void 0 ? _b : true,
                timezone: therapistProfile.timezone || 'UTC',
            };
        }
        catch (error) {
            logger.error('Error extracting extended profile fields', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Validate extended profile fields are present and valid
     *
     * @param extendedProfile - Extended profile object
     * @returns true if all required extended fields are valid
     */
    DataTransformationService.validateExtendedProfileFields = function (extendedProfile) {
        try {
            var requiredFields = [
                'licenseNumber',
                'licenseState',
                'npi',
                'clinicalSpecialties',
                'therapeuticModalities',
            ];
            var missingFields = requiredFields.filter(function (field) { return !(field in extendedProfile); });
            if (missingFields.length > 0) {
                logger.warn('Extended profile missing required fields', {
                    missingFields: missingFields,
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
    };
    /**
     * Map clinical specialties from doctor format to therapist format
     *
     * @param specialties - Array of specialty strings
     * @returns Mapped clinical specialties
     */
    DataTransformationService.mapClinicalSpecialties = function (specialties) {
        try {
            if (!Array.isArray(specialties)) {
                return [];
            }
            // Map common specialty names to standardized format
            var specialtyMap_1 = {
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
            return specialties.map(function (specialty) { return specialtyMap_1[specialty.toLowerCase()] || specialty; });
        }
        catch (error) {
            logger.error('Error mapping clinical specialties', {
                error: error instanceof Error ? error.message : String(error),
            });
            return specialties || [];
        }
    };
    /**
     * Map therapeutic modalities from doctor format to therapist format
     *
     * @param modalities - Array of modality strings
     * @returns Mapped therapeutic modalities
     */
    DataTransformationService.mapTherapeuticModalities = function (modalities) {
        try {
            if (!Array.isArray(modalities)) {
                return [];
            }
            // Map common modality names to standardized format
            var modalityMap_1 = {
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
            return modalities.map(function (modality) { return modalityMap_1[modality.toLowerCase()] || modality; });
        }
        catch (error) {
            logger.error('Error mapping therapeutic modalities', {
                error: error instanceof Error ? error.message : String(error),
            });
            return modalities || [];
        }
    };
    /**
     * Validate transformation output has required fields
     *
     * @param transformed - Transformed object
     * @param requiredFields - Array of required field names
     * @returns true if all required fields present
     */
    DataTransformationService.validateTransformation = function (transformed, requiredFields) {
        try {
            var missingFields = requiredFields.filter(function (field) { return !(field in transformed); });
            if (missingFields.length > 0) {
                logger.warn('Transformation missing required fields', {
                    missingFields: missingFields,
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
    };
    /**
     * Transform TherapistProfile service fields to API format
     * Maps session lengths and accepted insurances to consultation service format
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Service information in API format
     */
    DataTransformationService.transformTherapistServiceToApi = function (therapistProfile) {
        var _a;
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
                acceptingNewClients: (_a = therapistProfile.acceptingNewClients) !== null && _a !== void 0 ? _a : true,
                timezone: therapistProfile.timezone || 'UTC',
            };
        }
        catch (error) {
            logger.error('Error transforming therapist service', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Transform list of therapist services to API format
     *
     * @param therapistProfiles - Array of TherapistProfile records
     * @returns Array of service information in API format
     */
    DataTransformationService.transformTherapistServicesToApi = function (therapistProfiles) {
        var _this = this;
        try {
            return therapistProfiles.map(function (profile) {
                return _this.transformTherapistServiceToApi(profile);
            });
        }
        catch (error) {
            logger.error('Error transforming therapist services', {
                count: therapistProfiles === null || therapistProfiles === void 0 ? void 0 : therapistProfiles.length,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Map service types to therapeutic modalities
     * Converts consultation service types to therapy modalities
     *
     * @param serviceType - Service type (e.g., 'video', 'chat', 'phone')
     * @returns Mapped therapeutic modality
     */
    DataTransformationService.mapServiceTypeToModality = function (serviceType) {
        try {
            var serviceToModalityMap = {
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
                serviceType: serviceType,
                error: error instanceof Error ? error.message : String(error),
            });
            return serviceType;
        }
    };
    /**
     * Map service types to therapeutic modalities (batch)
     *
     * @param serviceTypes - Array of service types
     * @returns Array of mapped therapeutic modalities
     */
    DataTransformationService.mapServiceTypesToModalities = function (serviceTypes) {
        var _this = this;
        try {
            if (!Array.isArray(serviceTypes)) {
                return [];
            }
            return serviceTypes.map(function (type) { return _this.mapServiceTypeToModality(type); });
        }
        catch (error) {
            logger.error('Error mapping service types to modalities', {
                count: serviceTypes === null || serviceTypes === void 0 ? void 0 : serviceTypes.length,
                error: error instanceof Error ? error.message : String(error),
            });
            return serviceTypes || [];
        }
    };
    /**
     * Extract pricing information from therapist profile
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Pricing information object
     */
    DataTransformationService.extractPricingInfo = function (therapistProfile) {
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
    };
    /**
     * Extract availability information from therapist profile
     *
     * @param therapistProfile - TherapistProfile record
     * @returns Availability information object
     */
    DataTransformationService.extractAvailabilityInfo = function (therapistProfile) {
        var _a;
        try {
            return {
                weeklySchedule: therapistProfile.weeklySchedule || {},
                timezone: therapistProfile.timezone || 'UTC',
                acceptingNewClients: (_a = therapistProfile.acceptingNewClients) !== null && _a !== void 0 ? _a : true,
            };
        }
        catch (error) {
            logger.error('Error extracting availability info', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Validate service information is complete
     *
     * @param serviceInfo - Service information object
     * @returns true if service information is valid
     */
    DataTransformationService.validateServiceInfo = function (serviceInfo) {
        try {
            var requiredFields = [
                'sessionLengthsOffered',
                'acceptedInsurances',
            ];
            var missingFields = requiredFields.filter(function (field) { return !(field in serviceInfo); });
            if (missingFields.length > 0) {
                logger.warn('Service info missing required fields', {
                    missingFields: missingFields,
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
    };
    /**
     * Transform consultation service from DynamoDB format to Prisma format
     *
     * @param consultationService - DynamoDB consultation service record
     * @returns Transformed service for Prisma
     */
    DataTransformationService.transformConsultationServiceToPrisma = function (consultationService) {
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
    };
    /**
     * Transform Prisma therapist profile to consultation service format
     *
     * @param therapistId - Therapist user ID
     * @param therapistProfile - TherapistProfile record
     * @returns Consultation service in API format
     */
    DataTransformationService.transformPrismaToConsultationService = function (therapistId, therapistProfile) {
        var _a, _b, _c;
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
                acceptingNewClients: (_a = therapistProfile.acceptingNewClients) !== null && _a !== void 0 ? _a : true,
                timezone: therapistProfile.timezone || 'UTC',
                createdAt: ((_b = therapistProfile.createdAt) === null || _b === void 0 ? void 0 : _b.toISOString()) || new Date().toISOString(),
                updatedAt: ((_c = therapistProfile.updatedAt) === null || _c === void 0 ? void 0 : _c.toISOString()) || new Date().toISOString(),
            };
        }
        catch (error) {
            logger.error('Error transforming Prisma to consultation service', {
                therapistId: therapistId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Extract medical history from client profile
     * Transforms medical history data to API format
     *
     * @param clientProfile - ClientProfile record
     * @returns Medical history object
     */
    DataTransformationService.extractMedicalHistory = function (clientProfile) {
        try {
            var medicalHistory = clientProfile.medicalHistory || {};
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
    };
    /**
     * Extract treatment plan from client profile
     * Transforms treatment plan data to API format
     *
     * @param clientProfile - ClientProfile record
     * @returns Treatment plan object
     */
    DataTransformationService.extractTreatmentPlan = function (clientProfile) {
        var _a, _b;
        try {
            var treatmentPlan = clientProfile.treatmentPlan || {};
            return {
                goals: treatmentPlan.goals || [],
                interventions: treatmentPlan.interventions || [],
                frequency: treatmentPlan.frequency || 'weekly',
                duration: treatmentPlan.duration || '',
                targetOutcomes: treatmentPlan.targetOutcomes || [],
                notes: treatmentPlan.notes || '',
                startDate: ((_a = treatmentPlan.startDate) === null || _a === void 0 ? void 0 : _a.toISOString()) || null,
                reviewDate: ((_b = treatmentPlan.reviewDate) === null || _b === void 0 ? void 0 : _b.toISOString()) || null,
            };
        }
        catch (error) {
            logger.error('Error extracting treatment plan', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    };
    /**
     * Extract safety risk assessment from client profile
     * Transforms safety risk assessment data to API format
     *
     * @param clientProfile - ClientProfile record
     * @returns Safety risk assessment object
     */
    DataTransformationService.extractSafetyRiskAssessment = function (clientProfile) {
        var _a;
        try {
            var assessment = clientProfile.safetyRiskAssessment || {};
            return {
                riskLevel: clientProfile.safetyRiskLevel || 'low',
                suicideRisk: assessment.suicideRisk || 'none',
                homicideRisk: assessment.homicideRisk || 'none',
                selfHarmRisk: assessment.selfHarmRisk || 'none',
                substanceAbuseRisk: assessment.substanceAbuseRisk || 'none',
                riskFactors: assessment.riskFactors || [],
                protectiveFactors: assessment.protectiveFactors || [],
                safetyPlan: assessment.safetyPlan || {},
                lastAssessmentDate: ((_a = assessment.lastAssessmentDate) === null || _a === void 0 ? void 0 : _a.toISOString()) || null,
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
    };
    /**
     * Transform medical history to Prisma format
     * Converts API medical history to storage format
     *
     * @param medicalHistory - Medical history object from API
     * @returns Transformed medical history for Prisma
     */
    DataTransformationService.transformMedicalHistoryToPrisma = function (medicalHistory) {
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
    };
    /**
     * Transform treatment plan to Prisma format
     * Converts API treatment plan to storage format
     *
     * @param treatmentPlan - Treatment plan object from API
     * @returns Transformed treatment plan for Prisma
     */
    DataTransformationService.transformTreatmentPlanToPrisma = function (treatmentPlan) {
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
    };
    /**
     * Transform safety risk assessment to Prisma format
     * Converts API safety risk assessment to storage format
     *
     * @param assessment - Safety risk assessment object from API
     * @returns Transformed assessment for Prisma
     */
    DataTransformationService.transformSafetyRiskAssessmentToPrisma = function (assessment) {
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
    };
    /**
     * Validate medical history data
     * Ensures medical history has required structure
     *
     * @param medicalHistory - Medical history object
     * @returns true if medical history is valid
     */
    DataTransformationService.validateMedicalHistory = function (medicalHistory) {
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
    };
    /**
     * Validate treatment plan data
     * Ensures treatment plan has required structure
     *
     * @param treatmentPlan - Treatment plan object
     * @returns true if treatment plan is valid
     */
    DataTransformationService.validateTreatmentPlan = function (treatmentPlan) {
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
    };
    /**
     * Validate safety risk assessment data
     * Ensures safety risk assessment has required structure
     *
     * @param assessment - Safety risk assessment object
     * @returns true if assessment is valid
     */
    DataTransformationService.validateSafetyRiskAssessment = function (assessment) {
        try {
            if (!assessment) {
                return true; // Assessment is optional
            }
            // Validate risk level
            var validRiskLevels = ['low', 'moderate', 'high', 'critical'];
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
    };
    /**
     * Extract emergency contact from client profile
     *
     * @param clientProfile - ClientProfile record
     * @returns Emergency contact object
     */
    DataTransformationService.extractEmergencyContact = function (clientProfile) {
        try {
            var contact = clientProfile.emergencyContact || {};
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
    };
    /**
     * Extract insurance information from client profile
     *
     * @param clientProfile - ClientProfile record
     * @returns Insurance information object
     */
    DataTransformationService.extractInsuranceInfo = function (clientProfile) {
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
    };
    /**
     * Extract session preferences from client profile
     *
     * @param clientProfile - ClientProfile record
     * @returns Session preferences object
     */
    DataTransformationService.extractSessionPreferences = function (clientProfile) {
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
    };
    /**
     * Helper function to aggregate full name from user object
     * Concatenates firstName and lastName with space separator
     * Handles null/empty values gracefully
     *
     * @param user - User object with firstName and lastName
     * @returns Trimmed full name string
     */
    DataTransformationService.getFullName = function (user) {
        if (!user)
            return '';
        var firstName = user.firstName || '';
        var lastName = user.lastName || '';
        return "".concat(firstName, " ").concat(lastName).trim();
    };
    /**
     * Helper function to calculate duration in minutes
     * Calculates the difference between endTime and startTime
     * Returns 0 for null values or invalid ranges
     *
     * @param startTime - Start time as Date or null
     * @param endTime - End time as Date or null
     * @returns Duration in minutes as integer, or 0 if invalid
     */
    DataTransformationService.calculateDuration = function (startTime, endTime) {
        if (!startTime || !endTime)
            return 0;
        var startMs = new Date(startTime).getTime();
        var endMs = new Date(endTime).getTime();
        if (endMs < startMs)
            return 0;
        return Math.floor((endMs - startMs) / (1000 * 60));
    };
    /**
     * Helper function to build client object for API response
     * Constructs nested client object with complete profile information
     * Returns null if client is null
     *
     * @param client - Client user object with profile data
     * @returns Client object with id, name, gender, dateOfBirth, profilePhoto, or null
     */
    DataTransformationService.buildClientObject = function (client) {
        var _a;
        if (!client)
            return null;
        return {
            id: client.id.toString(),
            name: this.getFullName(client),
            gender: client.gender || null,
            dateOfBirth: ((_a = client.dateOfBirth) === null || _a === void 0 ? void 0 : _a.toISOString()) || null,
            profilePhoto: client.profilePhoto || null
        };
    };
    /**
     * Helper function to build therapist object for API response
     * Constructs nested therapist object with complete profile information
     * Returns null if therapist is null
     *
     * @param therapist - Therapist user object with profile data
     * @returns Therapist object with id, name, title, location, profilePhoto, or null
     */
    DataTransformationService.buildTherapistObject = function (therapist) {
        var _a, _b;
        if (!therapist)
            return null;
        return {
            id: therapist.id.toString(),
            name: this.getFullName(therapist),
            title: ((_a = therapist.therapistProfile) === null || _a === void 0 ? void 0 : _a.title) || null,
            location: ((_b = therapist.therapistProfile) === null || _b === void 0 ? void 0 : _b.location) || null,
            profilePhoto: therapist.profilePhoto || null
        };
    };
    return DataTransformationService;
}());
exports.DataTransformationService = DataTransformationService;
