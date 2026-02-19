"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DoctorToTherapistTransformer = void 0;
const logger_1 = require("./logger");
const logger = new logger_1.Logger('DoctorToTherapistTransformer');
/**
 * Transforms DynamoDB doctor structure to bedrockhealth TherapistProfile
 * Handles field mappings and data type conversions
 */
class DoctorToTherapistTransformer {
    /**
     * Transform doctor data to therapist user and profile format
     * Returns both User and TherapistProfile data
     */
    static transformDoctorToTherapist(doctorData) {
        try {
            // Extract name components
            const fullName = doctorData.name || '';
            const nameParts = fullName.split(' ');
            const firstName = nameParts[0] || '';
            const lastName = nameParts.slice(1).join(' ') || '';
            // Map clinical specialties from consultation services
            const clinicalSpecialties = this.mapConsultationServices(doctorData.consultationServices || []);
            // Map therapeutic modalities (if available in doctor data)
            const therapeuticModalities = this.mapTherapeuticModalities(doctorData.therapeuticModalities || []);
            // Map languages spoken
            const languagesSpoken = Array.isArray(doctorData.languages)
                ? doctorData.languages
                : doctorData.language
                    ? [doctorData.language]
                    : [];
            // Map session lengths from availability or default
            const sessionLengthsOffered = this.mapSessionLengths(doctorData.sessionLengths || doctorData.consultationServices || []);
            // Map accepted insurances
            const acceptedInsurances = Array.isArray(doctorData.acceptedInsurances)
                ? doctorData.acceptedInsurances
                : [];
            // Extract bio from description or bio field
            const bio = doctorData.bio || doctorData.description || '';
            // Extract profile photo
            const profilePhoto = doctorData.profileImagePath || doctorData.profileImage || '';
            // Extract years of experience
            const yearsOfExperience = doctorData.yearsOfExperience
                ? parseInt(String(doctorData.yearsOfExperience), 10)
                : undefined;
            // Check if accepting new clients
            const acceptingNewClients = doctorData.acceptingNewClients !== false &&
                doctorData.isActive !== false;
            // Extract timezone
            const timezone = doctorData.timezone || 'UTC';
            // Extract license information if available
            const licenseNumber = doctorData.licenseNumber || undefined;
            const licenseState = doctorData.licenseState || undefined;
            // Extract weekly schedule from availability data
            const weeklySchedule = this.mapWeeklySchedule(doctorData.availability || doctorData.weeklySchedule);
            logger.info('Doctor transformed to therapist format', {
                doctorId: doctorData.doctorId || doctorData.id,
                firstName,
                lastName,
                specialtiesCount: String(clinicalSpecialties.length),
                languagesCount: String(languagesSpoken.length),
            });
            return {
                user: {
                    email: doctorData.email || `doctor-${doctorData.doctorId || doctorData.id}@example.com`,
                    firstName,
                    lastName,
                    role: 'therapist',
                    isActive: doctorData.isActive !== false,
                    organizationId: doctorData.organizationId,
                },
                therapistProfile: {
                    licenseNumber,
                    licenseState,
                    clinicalSpecialties,
                    therapeuticModalities,
                    languagesSpoken,
                    sessionLengthsOffered,
                    acceptedInsurances,
                    bio,
                    profilePhoto,
                    yearsOfExperience,
                    acceptingNewClients,
                    weeklySchedule,
                    timezone,
                },
            };
        }
        catch (error) {
            logger.error('Error transforming doctor to therapist', {
                doctorId: doctorData.doctorId || doctorData.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Map consultation services to clinical specialties
     */
    static mapConsultationServices(consultationServices) {
        if (!Array.isArray(consultationServices)) {
            return [];
        }
        const specialtyMap = {
            'general-consultation': 'General Mental Health',
            'anxiety-disorder': 'Anxiety Disorders',
            'depression': 'Depression',
            'bipolar-disorder': 'Bipolar Disorder',
            'ptsd': 'PTSD',
            'ocd': 'OCD',
            'adhd': 'ADHD',
            'autism-spectrum': 'Autism Spectrum',
            'substance-abuse': 'Substance Abuse',
            'eating-disorder': 'Eating Disorders',
            'personality-disorder': 'Personality Disorders',
            'schizophrenia': 'Schizophrenia',
            'couples-therapy': 'Couples Therapy',
            'family-therapy': 'Family Therapy',
            'child-adolescent': 'Child & Adolescent',
            'geriatric': 'Geriatric Mental Health',
            'trauma': 'Trauma',
            'grief-loss': 'Grief & Loss',
            'life-coaching': 'Life Coaching',
            'career-counseling': 'Career Counseling',
        };
        return consultationServices
            .map((service) => {
            if (typeof service === 'string') {
                return specialtyMap[service] || service;
            }
            if (service.name) {
                return specialtyMap[service.name] || service.name;
            }
            return null;
        })
            .filter((s) => s !== null);
    }
    /**
     * Map therapeutic modalities
     */
    static mapTherapeuticModalities(modalities) {
        if (!Array.isArray(modalities)) {
            return [];
        }
        const modalityMap = {
            'cbt': 'Cognitive Behavioral Therapy',
            'dbt': 'Dialectical Behavior Therapy',
            'act': 'Acceptance and Commitment Therapy',
            'psychodynamic': 'Psychodynamic Therapy',
            'humanistic': 'Humanistic Therapy',
            'existential': 'Existential Therapy',
            'gestalt': 'Gestalt Therapy',
            'emdr': 'EMDR',
            'hypnotherapy': 'Hypnotherapy',
            'mindfulness': 'Mindfulness-Based Therapy',
            'solution-focused': 'Solution-Focused Therapy',
            'narrative': 'Narrative Therapy',
            'motivational-interviewing': 'Motivational Interviewing',
            'psychoeducation': 'Psychoeducation',
            'supportive': 'Supportive Therapy',
        };
        return modalities
            .map((modality) => {
            if (typeof modality === 'string') {
                return modalityMap[modality] || modality;
            }
            if (modality.name) {
                return modalityMap[modality.name] || modality.name;
            }
            return null;
        })
            .filter((m) => m !== null);
    }
    /**
     * Map session lengths from various formats
     */
    static mapSessionLengths(data) {
        if (!Array.isArray(data)) {
            return [30, 45, 60]; // Default session lengths
        }
        const lengths = new Set();
        for (const item of data) {
            if (typeof item === 'number') {
                lengths.add(item);
            }
            else if (item.duration) {
                lengths.add(parseInt(String(item.duration), 10));
            }
            else if (item.sessionLength) {
                lengths.add(parseInt(String(item.sessionLength), 10));
            }
        }
        return Array.from(lengths).sort((a, b) => a - b);
    }
    /**
     * Map weekly schedule from availability data
     */
    static mapWeeklySchedule(availabilityData) {
        if (!availabilityData) {
            return undefined;
        }
        // If it's already in the right format, return it
        if (availabilityData.monday ||
            availabilityData.tuesday ||
            availabilityData.wednesday ||
            availabilityData.thursday ||
            availabilityData.friday ||
            availabilityData.saturday ||
            availabilityData.sunday) {
            return availabilityData;
        }
        // If it's an array of slots, convert to weekly format
        if (Array.isArray(availabilityData)) {
            const schedule = {};
            const dayMap = {
                0: 'sunday',
                1: 'monday',
                2: 'tuesday',
                3: 'wednesday',
                4: 'thursday',
                5: 'friday',
                6: 'saturday',
            };
            for (const slot of availabilityData) {
                if (slot.dayOfWeek !== undefined) {
                    const dayName = dayMap[slot.dayOfWeek];
                    if (dayName) {
                        if (!schedule[dayName]) {
                            schedule[dayName] = [];
                        }
                        schedule[dayName].push({
                            startTime: slot.startTime,
                            endTime: slot.endTime,
                        });
                    }
                }
            }
            return Object.keys(schedule).length > 0 ? schedule : undefined;
        }
        return undefined;
    }
    /**
     * Transform therapist profile back to doctor format (for backward compatibility)
     */
    static transformTherapistToDoctor(user, therapistProfile) {
        try {
            return {
                doctorId: user.id,
                name: `${user.firstName} ${user.lastName}`.trim(),
                email: user.email,
                isActive: user.isActive,
                consultationServices: therapistProfile.clinicalSpecialties || [],
                languages: therapistProfile.languagesSpoken || [],
                sessionLengths: therapistProfile.sessionLengthsOffered || [],
                acceptedInsurances: therapistProfile.acceptedInsurances || [],
                bio: therapistProfile.bio,
                profileImagePath: therapistProfile.profilePhoto,
                yearsOfExperience: therapistProfile.yearsOfExperience,
                acceptingNewClients: therapistProfile.acceptingNewClients,
                timezone: therapistProfile.timezone,
                licenseNumber: therapistProfile.licenseNumber,
                licenseState: therapistProfile.licenseState,
                availability: therapistProfile.weeklySchedule,
            };
        }
        catch (error) {
            logger.error('Error transforming therapist to doctor', {
                userId: user.id,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
}
exports.DoctorToTherapistTransformer = DoctorToTherapistTransformer;
//# sourceMappingURL=therapist-transformer.js.map