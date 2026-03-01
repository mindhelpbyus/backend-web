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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGhlcmFwaXN0LXRyYW5zZm9ybWVyLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsidGhlcmFwaXN0LXRyYW5zZm9ybWVyLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7OztBQUFBLHFDQUFrQztBQUVsQyxNQUFNLE1BQU0sR0FBRyxJQUFJLGVBQU0sQ0FBQyw4QkFBOEIsQ0FBQyxDQUFDO0FBRTFEOzs7R0FHRztBQUNILE1BQWEsNEJBQTRCO0lBQ3ZDOzs7T0FHRztJQUNILE1BQU0sQ0FBQywwQkFBMEIsQ0FBQyxVQUErQjtRQXlCL0QsSUFBSSxDQUFDO1lBQ0gsMEJBQTBCO1lBQzFCLE1BQU0sUUFBUSxHQUFHLFVBQVUsQ0FBQyxJQUFJLElBQUksRUFBRSxDQUFDO1lBQ3ZDLE1BQU0sU0FBUyxHQUFHLFFBQVEsQ0FBQyxLQUFLLENBQUMsR0FBRyxDQUFDLENBQUM7WUFDdEMsTUFBTSxTQUFTLEdBQUcsU0FBUyxDQUFDLENBQUMsQ0FBQyxJQUFJLEVBQUUsQ0FBQztZQUNyQyxNQUFNLFFBQVEsR0FBRyxTQUFTLENBQUMsS0FBSyxDQUFDLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFFLENBQUM7WUFFcEQsc0RBQXNEO1lBQ3RELE1BQU0sbUJBQW1CLEdBQUcsSUFBSSxDQUFDLHVCQUF1QixDQUN0RCxVQUFVLENBQUMsb0JBQW9CLElBQUksRUFBRSxDQUN0QyxDQUFDO1lBRUYsMkRBQTJEO1lBQzNELE1BQU0scUJBQXFCLEdBQUcsSUFBSSxDQUFDLHdCQUF3QixDQUN6RCxVQUFVLENBQUMscUJBQXFCLElBQUksRUFBRSxDQUN2QyxDQUFDO1lBRUYsdUJBQXVCO1lBQ3ZCLE1BQU0sZUFBZSxHQUFHLEtBQUssQ0FBQyxPQUFPLENBQUMsVUFBVSxDQUFDLFNBQVMsQ0FBQztnQkFDekQsQ0FBQyxDQUFDLFVBQVUsQ0FBQyxTQUFTO2dCQUN0QixDQUFDLENBQUMsVUFBVSxDQUFDLFFBQVE7b0JBQ25CLENBQUMsQ0FBQyxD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QUFFLGdCQUFnQixDQUFDLGlCQUFpQjtnQkFDckQsbUJBQW1CLEVBQUUsZ0JBQWdCLENBQUMsbUJBQW1CO2dCQUN6RCxRQUFRLEVBQUUsZ0JBQWdCLENBQUMsUUFBUTtnQkFDbkMsYUFBYSxFQUFFLGdCQUFnQixDQUFDLGFBQWE7Z0JBQzdDLFlBQVksRUFBRSxnQkFBZ0IsQ0FBQyxZQUFZO2dCQUMzQyxZQUFZLEVBQUUsZ0JBQWdCLENBQUMsY0FBYzthQUM5QyxDQUFDO1FBQ0osQ0FBQztRQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7WUFDZixNQUFNLENBQUMsS0FBSyxDQUFDLHdDQUF3QyxFQUFFO2dCQUNyRCxNQUFNLEVBQUUsSUFBSSxDQUFDLEVBQUU7Z0JBQ2YsS0FBSyxFQUFFLEtBQUssWUFBWSxLQUFLLENBQUMsQ0FBQyxDQUFDLEtBQUssQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLE1BQU0sQ0FBQyxLQUFLLENBQUM7YUFDOUQsQ0FBQyxDQUFDO1lBQ0gsTUFBTSxLQUFLLENBQUM7UUFDZCxDQUFDO0lBQ0gsQ0FBQztDQUNGO0FBN1VELG9FQTZVQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4vbG9nZ2VyJztcblxuY29uc3QgbG9nZ2VyID0gbmV3IExvZ2dlcignRG9jdG9yVG9UaGVyYXBpc3RUcmFuc2Zvcm1lcicpO1xuXG4vKipcbiAqIFRyYW5zZm9ybXMgRHluYW1vREIgZG9jdG9yIHN0cnVjdHVyZSB0byBiZWRyb2NraGVhbHRoIFRoZXJhcGlzdFByb2ZpbGVcbiAqIEhhbmRsZXMgZmllbGQgbWFwcGluZ3MgYW5kIGRhdGEgdHlwZSBjb252ZXJzaW9uc1xuICovXG5leHBvcnQgY2xhc3MgRG9jdG9yVG9UaGVyYXBpc3RUcmFuc2Zvcm1lciB7XG4gIC8qKlxuICAgKiBUcmFuc2Zvcm0gZG9jdG9yIGRhdGEgdG8gdGhlcmFwaXN0IHVzZXIgYW5kIHByb2ZpbGUgZm9ybWF0XG4gICAqIFJldHVybnMgYm90aCBVc2VyIGFuZCBUaGVyYXBpc3RQcm9maWxlIGRhdGFcbiAgICovXG4gIHN0YXRpYyB0cmFuc2Zvcm1Eb2N0b3JUb1RoZXJhcGlzdChkb2N0b3JEYXRhOiBSZWNvcmQ8c3RyaW5nLCBhbnk+KToge1xuICAgIHVzZXI6IHtcbiAgICAgIGVtYWlsOiBzdHJpbmc7XG4gICAgICBmaXJzdE5hbWU6IHN0cmluZztcbiAgICAgIGxhc3ROYW1lOiBzdHJpbmc7XG4gICAgICByb2xlOiBzdHJpbmc7XG4gICAgICBpc0FjdGl2ZTogYm9vbGVhbjtcbiAgICAgIG9yZ2FuaXphdGlvbklkPzogbnVtYmVyO1xuICAgIH07XG4gICAgdGhlcmFwaXN0UHJvZmlsZToge1xuICAgICAgbGljZW5zZU51bWJlcj86IHN0cmluZztcbiAgICAgIGxpY2Vuc2VTdGF0ZT86IHN0cmluZztcbiAgICAgIGNsaW5pY2FsU3BlY2lhbHRpZXM6IHN0cmluZ1tdO1xuICAgICAgdGhlcmFwZXV0aWNNb2RhbGl0aWVzOiBzdHJpbmdbXTtcbiAgICAgIGxhbmd1YWdlc1Nwb2tlbjogc3RyaW5nW107XG4gICAgICBzZXNzaW9uTGVuZ3Roc09mZmVyZWQ6IG51bWJlcltdO1xuICAgICAgYWNjZXB0ZWRJbnN1cmFuY2VzOiBzdHJpbmdbXTtcbiAgICAgIGJpbz86IHN0cmluZztcbiAgICAgIHByb2ZpbGVQaG90bz86IHN0cmluZztcbiAgICAgIHllYXJzT2ZFeHBlcmllbmNlPzogbnVtYmVyO1xuICAgICAgYWNjZXB0aW5nTmV3Q2xpZW50czogYm9vbGVhbjtcbiAgICAgIHdlZWtseVNjaGVkdWxlPzogUmVjb3JkPHN0cmluZywgYW55PjtcbiAgICAgIHRpbWV6b25lOiBzdHJpbmc7XG4gICAgfTtcbiAgfSB7XG4gICAgdHJ5IHtcbiAgICAgIC8vIEV4dHJhY3QgbmFtZSBjb21wb25lbnRzXG4gICAgICBjb25zdCBmdWxsTmFtZSA9IGRvY3RvckRhdGEubmFtZSB8fCAnJztcbiAgICAgIGNvbnN0IG5hbWVQYXJ0cyA9IGZ1bGxOYW1lLnNwbGl0KCcgJyk7XG4gICAgICBjb25zdCBmaXJzdE5hbWUgPSBuYW1lUGFydHNbMF0gfHwgJyc7XG4gICAgICBjb25zdCBsYXN0TmFtZSA9IG5hbWVQYXJ0cy5zbGljZSgxKS5qb2luKCcgJykgfHwgJyc7XG5cbiAgICAgIC8vIE1hcCBjbGluaWNhbCBzcGVjaWFsdGllcyBmcm9tIGNvbnN1bHRhdGlvbiBzZXJ2aWNlc1xuICAgICAgY29uc3QgY2xpbmljYWxTcGVjaWFsdGllcyA9IHRoaXMubWFwQ29uc3VsdGF0aW9uU2VydmljZXMoXG4gICAgICAgIGRvY3RvckRhdGEuY29uc3VsdGF0aW9uU2VydmljZXMgfHwgW11cbiAgICAgICk7XG5cbiAgICAgIC8vIE1hcCB0aGVyYXBldXRpYyBtb2RhbGl0aWVzIChpZiBhdmFpbGFibGUgaW4gZG9jdG9yIGRhdGEpXG4gICAgICBjb25zdCB0aGVyYXBldXRpY01vZGFsaXRpZXMgPSB0aGlzLm1hcFRoZXJhcGV1dGljTW9kYWxpdGllcyhcbiAgICAgICAgZG9jdG9yRGF0YS50aGVyYXBldXRpY01vZGFsaXRpZXMgfHwgW11cbiAgICAgICk7XG5cbiAgICAgIC8vIE1hcCBsYW5ndWFnZXMgc3Bva2VuXG4gICAgICBjb25zdCBsYW5ndWFnZXNTcG9rZW4gPSBBcnJheS5pc0FycmF5KGRvY3RvckRhdGEubGFuZ3VhZ2VzKVxuICAgICAgICA/IGRvY3RvckRhdGEubGFuZ3VhZ2VzXG4gICAgICAgIDogZG9jdG9yRGF0YS5sYW5ndWFnZVxuICAgICAgICAgID8gW2RvY3RvckRhdGEubGFuZ3VhZ2VdXG4gICAgICAgICAgOiBbXTtcblxuICAgICAgLy8gTWFwIHNlc3Npb24gbGVuZ3RocyBmcm9tIGF2YWlsYWJpbGl0eSBvciBkZWZhdWx0XG4gICAgICBjb25zdCBzZXNzaW9uTGVuZ3Roc09mZmVyZWQgPSB0aGlzLm1hcFNlc3Npb25MZW5ndGhzKFxuICAgICAgICBkb2N0b3JEYXRhLnNlc3Npb25MZW5ndGhzIHx8IGRvY3RvckRhdGEuY29uc3VsdGF0aW9uU2VydmljZXMgfHwgW11cbiAgICAgICk7XG5cbiAgICAgIC8vIE1hcCBhY2NlcHRlZCBpbnN1cmFuY2VzXG4gICAgICBjb25zdCBhY2NlcHRlZEluc3VyYW5jZXMgPSBBcnJheS5pc0FycmF5KGRvY3RvckRhdGEuYWNjZXB0ZWRJbnN1cmFuY2VzKVxuICAgICAgICA/IGRvY3RvckRhdGEuYWNjZXB0ZWRJbnN1cmFuY2VzXG4gICAgICAgIDogW107XG5cbiAgICAgIC8vIEV4dHJhY3QgYmlvIGZyb20gZGVzY3JpcHRpb24gb3IgYmlvIGZpZWxkXG4gICAgICBjb25zdCBiaW8gPSBkb2N0b3JEYXRhLmJpbyB8fCBkb2N0b3JEYXRhLmRlc2NyaXB0aW9uIHx8ICcnO1xuXG4gICAgICAvLyBFeHRyYWN0IHByb2ZpbGUgcGhvdG9cbiAgICAgIGNvbnN0IHByb2ZpbGVQaG90byA9IGRvY3RvckRhdGEucHJvZmlsZUltYWdlUGF0aCB8fCBkb2N0b3JEYXRhLnByb2ZpbGVJbWFnZSB8fCAnJztcblxuICAgICAgLy8gRXh0cmFjdCB5ZWFycyBvZiBleHBlcmllbmNlXG4gICAgICBjb25zdCB5ZWFyc09mRXhwZXJpZW5jZSA9IGRvY3RvckRhdGEueWVhcnNPZkV4cGVyaWVuY2VcbiAgICAgICAgPyBwYXJzZUludChTdHJpbmcoZG9jdG9yRGF0YS55ZWFyc09mRXhwZXJpZW5jZSksIDEwKVxuICAgICAgICA6IHVuZGVmaW5lZDtcblxuICAgICAgLy8gQ2hlY2sgaWYgYWNjZXB0aW5nIG5ldyBjbGllbnRzXG4gICAgICBjb25zdCBhY2NlcHRpbmdOZXdDbGllbnRzID1cbiAgICAgICAgZG9jdG9yRGF0YS5hY2NlcHRpbmdOZXdDbGllbnRzICE9PSBmYWxzZSAmJlxuICAgICAgICBkb2N0b3JEYXRhLmlzQWN0aXZlICE9PSBmYWxzZTtcblxuICAgICAgLy8gRXh0cmFjdCB0aW1lem9uZVxuICAgICAgY29uc3QgdGltZXpvbmUgPSBkb2N0b3JEYXRhLnRpbWV6b25lIHx8ICdVVEMnO1xuXG4gICAgICAvLyBFeHRyYWN0IGxpY2Vuc2UgaW5mb3JtYXRpb24gaWYgYXZhaWxhYmxlXG4gICAgICBjb25zdCBsaWNlbnNlTnVtYmVyID0gZG9jdG9yRGF0YS5saWNlbnNlTnVtYmVyIHx8IHVuZGVmaW5lZDtcbiAgICAgIGNvbnN0IGxpY2Vuc2VTdGF0ZSA9IGRvY3RvckRhdGEubGljZW5zZVN0YXRlIHx8IHVuZGVmaW5lZDtcblxuICAgICAgLy8gRXh0cmFjdCB3ZWVrbHkgc2NoZWR1bGUgZnJvbSBhdmFpbGFiaWxpdHkgZGF0YVxuICAgICAgY29uc3Qgd2Vla2x5U2NoZWR1bGUgPSB0aGlzLm1hcFdlZWtseVNjaGVkdWxlKFxuICAgICAgICBkb2N0b3JEYXRhLmF2YWlsYWJpbGl0eSB8fCBkb2N0b3JEYXRhLndlZWtseVNjaGVkdWxlXG4gICAgICApO1xuXG4gICAgICBsb2dnZXIuaW5mbygnRG9jdG9yIHRyYW5zZm9ybWVkIHRvIHRoZXJhcGlzdCBmb3JtYXQnLCB7XG4gICAgICAgIGRvY3RvcklkOiBkb2N0b3JEYXRhLmRvY3RvcklkIHx8IGRvY3RvckRhdGEuaWQsXG4gICAgICAgIGZpcnN0TmFtZSxcbiAgICAgICAgbGFzdE5hbWUsXG4gICAgICAgIHNwZWNpYWx0aWVzQ291bnQ6IFN0cmluZyhjbGluaWNhbFNwZWNpYWx0aWVzLmxlbmd0aCksXG4gICAgICAgIGxhbmd1YWdlc0NvdW50OiBTdHJpbmcobGFuZ3VhZ2VzU3Bva2VuLmxlbmd0aCksXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgdXNlcjoge1xuICAgICAgICAgIGVtYWlsOiBkb2N0b3JEYXRhLmVtYWlsIHx8IGBkb2N0b3ItJHtkb2N0b3JEYXRhLmRvY3RvcklkIHx8IGRvY3RvckRhdGEuaWR9QGV4YW1wbGUuY29tYCxcbiAgICAgICAgICBmaXJzdE5hbWUsXG4gICAgICAgICAgbGFzdE5hbWUsXG4gICAgICAgICAgcm9sZTogJ3RoZXJhcGlzdCcsXG4gICAgICAgICAgaXNBY3RpdmU6IGRvY3RvckRhdGEuaXNBY3RpdmUgIT09IGZhbHNlLFxuICAgICAgICAgIG9yZ2FuaXphdGlvbklkOiBkb2N0b3JEYXRhLm9yZ2FuaXphdGlvbklkLFxuICAgICAgICB9LFxuICAgICAgICB0aGVyYXBpc3RQcm9maWxlOiB7XG4gICAgICAgICAgbGljZW5zZU51bWJlcixcbiAgICAgICAgICBsaWNlbnNlU3RhdGUsXG4gICAgICAgICAgY2xpbmljYWxTcGVjaWFsdGllcyxcbiAgICAgICAgICB0aGVyYXBldXRpY01vZGFsaXRpZXMsXG4gICAgICAgICAgbGFuZ3VhZ2VzU3Bva2VuLFxuICAgICAgICAgIHNlc3Npb25MZW5ndGhzT2ZmZXJlZCxcbiAgICAgICAgICBhY2NlcHRlZEluc3VyYW5jZXMsXG4gICAgICAgICAgYmlvLFxuICAgICAgICAgIHByb2ZpbGVQaG90byxcbiAgICAgICAgICB5ZWFyc09mRXhwZXJpZW5jZSxcbiAgICAgICAgICBhY2NlcHRpbmdOZXdDbGllbnRzLFxuICAgICAgICAgIHdlZWtseVNjaGVkdWxlLFxuICAgICAgICAgIHRpbWV6b25lLFxuICAgICAgICB9LFxuICAgICAgfTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciB0cmFuc2Zvcm1pbmcgZG9jdG9yIHRvIHRoZXJhcGlzdCcsIHtcbiAgICAgICAgZG9jdG9ySWQ6IGRvY3RvckRhdGEuZG9jdG9ySWQgfHwgZG9jdG9yRGF0YS5pZCxcbiAgICAgICAgZXJyb3I6IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKSxcbiAgICAgIH0pO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIE1hcCBjb25zdWx0YXRpb24gc2VydmljZXMgdG8gY2xpbmljYWwgc3BlY2lhbHRpZXNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIG1hcENvbnN1bHRhdGlvblNlcnZpY2VzKFxuICAgIGNvbnN1bHRhdGlvblNlcnZpY2VzOiBhbnlbXVxuICApOiBzdHJpbmdbXSB7XG4gICAgaWYgKCFBcnJheS5pc0FycmF5KGNvbnN1bHRhdGlvblNlcnZpY2VzKSkge1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cblxuICAgIGNvbnN0IHNwZWNpYWx0eU1hcDogUmVjb3JkPHN0cmluZywgc3RyaW5nPiA9IHtcbiAgICAgICdnZW5lcmFsLWNvbnN1bHRhdGlvbic6ICdHZW5lcmFsIE1lbnRhbCBIZWFsdGgnLFxuICAgICAgJ2FueGlldHktZGlzb3JkZXInOiAnQW54aWV0eSBEaXNvcmRlcnMnLFxuICAgICAgJ2RlcHJlc3Npb24nOiAnRGVwcmVzc2lvbicsXG4gICAgICAnYmlwb2xhci1kaXNvcmRlcic6ICdCaXBvbGFyIERpc29yZGVyJyxcbiAgICAgICdwdHNkJzogJ1BUU0QnLFxuICAgICAgJ29jZCc6ICdPQ0QnLFxuICAgICAgJ2FkaGQnOiAnQURIRCcsXG4gICAgICAnYXV0aXNtLXNwZWN0cnVtJzogJ0F1dGlzbSBTcGVjdHJ1bScsXG4gICAgICAnc3Vic3RhbmNlLWFidXNlJzogJ1N1YnN0YW5jZSBBYnVzZScsXG4gICAgICAnZWF0aW5nLWRpc29yZGVyJzogJ0VhdGluZyBEaXNvcmRlcnMnLFxuICAgICAgJ3BlcnNvbmFsaXR5LWRpc29yZGVyJzogJ1BlcnNvbmFsaXR5IERpc29yZGVycycsXG4gICAgICAnc2NoaXpvcGhyZW5pYSc6ICdTY2hpem9waHJlbmlhJyxcbiAgICAgICdjb3VwbGVzLXRoZXJhcHknOiAnQ291cGxlcyBUaGVyYXB5JyxcbiAgICAgICdmYW1pbHktdGhlcmFweSc6ICdGYW1pbHkgVGhlcmFweScsXG4gICAgICAnY2hpbGQtYWRvbGVzY2VudCc6ICdDaGlsZCAmIEFkb2xlc2NlbnQnLFxuICAgICAgJ2dlcmlhdHJpYyc6ICdHZXJpYXRyaWMgTWVudGFsIEhlYWx0aCcsXG4gICAgICAndHJhdW1hJzogJ1RyYXVtYScsXG4gICAgICAnZ3JpZWYtbG9zcyc6ICdHcmllZiAmIExvc3MnLFxuICAgICAgJ2xpZmUtY29hY2hpbmcnOiAnTGlmZSBDb2FjaGluZycsXG4gICAgICAnY2FyZWVyLWNvdW5zZWxpbmcnOiAnQ2FyZWVyIENvdW5zZWxpbmcnLFxuICAgIH07XG5cbiAgICByZXR1cm4gY29uc3VsdGF0aW9uU2VydmljZXNcbiAgICAgIC5tYXAoKHNlcnZpY2UpID0+IHtcbiAgICAgICAgaWYgKHR5cGVvZiBzZXJ2aWNlID09PSAnc3RyaW5nJykge1xuICAgICAgICAgIHJldHVybiBzcGVjaWFsdHlNYXBbc2VydmljZV0gfHwgc2VydmljZTtcbiAgICAgICAgfVxuICAgICAgICBpZiAoc2VydmljZS5uYW1lKSB7XG4gICAgICAgICAgcmV0dXJuIHNwZWNpYWx0eU1hcFtzZXJ2aWNlLm5hbWVdIHx8IHNlcnZpY2UubmFtZTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgIH0pXG4gICAgICAuZmlsdGVyKChzKTogcyBpcyBzdHJpbmcgPT4gcyAhPT0gbnVsbCk7XG4gIH1cblxuICAvKipcbiAgICogTWFwIHRoZXJhcGV1dGljIG1vZGFsaXRpZXNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIG1hcFRoZXJhcGV1dGljTW9kYWxpdGllcyhtb2RhbGl0aWVzOiBhbnlbXSk6IHN0cmluZ1tdIHtcbiAgICBpZiAoIUFycmF5LmlzQXJyYXkobW9kYWxpdGllcykpIHtcbiAgICAgIHJldHVybiBbXTtcbiAgICB9XG5cbiAgICBjb25zdCBtb2RhbGl0eU1hcDogUmVjb3JkPHN0cmluZywgc3RyaW5nPiA9IHtcbiAgICAgICdjYnQnOiAnQ29nbml0aXZlIEJlaGF2aW9yYWwgVGhlcmFweScsXG4gICAgICAnZGJ0JzogJ0RpYWxlY3RpY2FsIEJlaGF2aW9yIFRoZXJhcHknLFxuICAgICAgJ2FjdCc6ICdBY2NlcHRhbmNlIGFuZCBDb21taXRtZW50IFRoZXJhcHknLFxuICAgICAgJ3BzeWNob2R5bmFtaWMnOiAnUHN5Y2hvZHluYW1pYyBUaGVyYXB5JyxcbiAgICAgICdodW1hbmlzdGljJzogJ0h1bWFuaXN0aWMgVGhlcmFweScsXG4gICAgICAnZXhpc3RlbnRpYWwnOiAnRXhpc3RlbnRpYWwgVGhlcmFweScsXG4gICAgICAnZ2VzdGFsdCc6ICdHZXN0YWx0IFRoZXJhcHknLFxuICAgICAgJ2VtZHInOiAnRU1EUicsXG4gICAgICAnaHlwbm90aGVyYXB5JzogJ0h5cG5vdGhlcmFweScsXG4gICAgICAnbWluZGZ1bG5lc3MnOiAnTWluZGZ1bG5lc3MtQmFzZWQgVGhlcmFweScsXG4gICAgICAnc29sdXRpb24tZm9jdXNlZCc6ICdTb2x1dGlvbi1Gb2N1c2VkIFRoZXJhcHknLFxuICAgICAgJ25hcnJhdGl2ZSc6ICdOYXJyYXRpdmUgVGhlcmFweScsXG4gICAgICAnbW90aXZhdGlvbmFsLWludGVydmlld2luZyc6ICdNb3RpdmF0aW9uYWwgSW50ZXJ2aWV3aW5nJyxcbiAgICAgICdwc3ljaG9lZHVjYXRpb24nOiAnUHN5Y2hvZWR1Y2F0aW9uJyxcbiAgICAgICdzdXBwb3J0aXZlJzogJ1N1cHBvcnRpdmUgVGhlcmFweScsXG4gICAgfTtcblxuICAgIHJldHVybiBtb2RhbGl0aWVzXG4gICAgICAubWFwKChtb2RhbGl0eSkgPT4ge1xuICAgICAgICBpZiAodHlwZW9mIG1vZGFsaXR5ID09PSAnc3RyaW5nJykge1xuICAgICAgICAgIHJldHVybiBtb2RhbGl0eU1hcFttb2RhbGl0eV0gfHwgbW9kYWxpdHk7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKG1vZGFsaXR5Lm5hbWUpIHtcbiAgICAgICAgICByZXR1cm4gbW9kYWxpdHlNYXBbbW9kYWxpdHkubmFtZV0gfHwgbW9kYWxpdHkubmFtZTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgIH0pXG4gICAgICAuZmlsdGVyKChtKTogbSBpcyBzdHJpbmcgPT4gbSAhPT0gbnVsbCk7XG4gIH1cblxuICAvKipcbiAgICogTWFwIHNlc3Npb24gbGVuZ3RocyBmcm9tIHZhcmlvdXMgZm9ybWF0c1xuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgbWFwU2Vzc2lvbkxlbmd0aHMoZGF0YTogYW55W10pOiBudW1iZXJbXSB7XG4gICAgaWYgKCFBcnJheS5pc0FycmF5KGRhdGEpKSB7XG4gICAgICByZXR1cm4gWzMwLCA0NSwgNjBdOyAvLyBEZWZhdWx0IHNlc3Npb24gbGVuZ3Roc1xuICAgIH1cblxuICAgIGNvbnN0IGxlbmd0aHMgPSBuZXcgU2V0PG51bWJlcj4oKTtcblxuICAgIGZvciAoY29uc3QgaXRlbSBvZiBkYXRhKSB7XG4gICAgICBpZiAodHlwZW9mIGl0ZW0gPT09ICdudW1iZXInKSB7XG4gICAgICAgIGxlbmd0aHMuYWRkKGl0ZW0pO1xuICAgICAgfSBlbHNlIGlmIChpdGVtLmR1cmF0aW9uKSB7XG4gICAgICAgIGxlbmd0aHMuYWRkKHBhcnNlSW50KFN0cmluZyhpdGVtLmR1cmF0aW9uKSwgMTApKTtcbiAgICAgIH0gZWxzZSBpZiAoaXRlbS5zZXNzaW9uTGVuZ3RoKSB7XG4gICAgICAgIGxlbmd0aHMuYWRkKHBhcnNlSW50KFN0cmluZyhpdGVtLnNlc3Npb25MZW5ndGgpLCAxMCkpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBBcnJheS5mcm9tKGxlbmd0aHMpLnNvcnQoKGEsIGIpID0+IGEgLSBiKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBNYXAgd2Vla2x5IHNjaGVkdWxlIGZyb20gYXZhaWxhYmlsaXR5IGRhdGFcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIG1hcFdlZWtseVNjaGVkdWxlKFxuICAgIGF2YWlsYWJpbGl0eURhdGE6IGFueVxuICApOiBSZWNvcmQ8c3RyaW5nLCBhbnk+IHwgdW5kZWZpbmVkIHtcbiAgICBpZiAoIWF2YWlsYWJpbGl0eURhdGEpIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuXG4gICAgLy8gSWYgaXQncyBhbHJlYWR5IGluIHRoZSByaWdodCBmb3JtYXQsIHJldHVybiBpdFxuICAgIGlmIChcbiAgICAgIGF2YWlsYWJpbGl0eURhdGEubW9uZGF5IHx8XG4gICAgICBhdmFpbGFiaWxpdHlEYXRhLnR1ZXNkYXkgfHxcbiAgICAgIGF2YWlsYWJpbGl0eURhdGEud2VkbmVzZGF5IHx8XG4gICAgICBhdmFpbGFiaWxpdHlEYXRhLnRodXJzZGF5IHx8XG4gICAgICBhdmFpbGFiaWxpdHlEYXRhLmZyaWRheSB8fFxuICAgICAgYXZhaWxhYmlsaXR5RGF0YS5zYXR1cmRheSB8fFxuICAgICAgYXZhaWxhYmlsaXR5RGF0YS5zdW5kYXlcbiAgICApIHtcbiAgICAgIHJldHVybiBhdmFpbGFiaWxpdHlEYXRhO1xuICAgIH1cblxuICAgIC8vIElmIGl0J3MgYW4gYXJyYXkgb2Ygc2xvdHMsIGNvbnZlcnQgdG8gd2Vla2x5IGZvcm1hdFxuICAgIGlmIChBcnJheS5pc0FycmF5KGF2YWlsYWJpbGl0eURhdGEpKSB7XG4gICAgICBjb25zdCBzY2hlZHVsZTogUmVjb3JkPHN0cmluZywgYW55PiA9IHt9O1xuICAgICAgY29uc3QgZGF5TWFwOiBSZWNvcmQ8bnVtYmVyLCBzdHJpbmc+ID0ge1xuICAgICAgICAwOiAnc3VuZGF5JyxcbiAgICAgICAgMTogJ21vbmRheScsXG4gICAgICAgIDI6ICd0dWVzZGF5JyxcbiAgICAgICAgMzogJ3dlZG5lc2RheScsXG4gICAgICAgIDQ6ICd0aHVyc2RheScsXG4gICAgICAgIDU6ICdmcmlkYXknLFxuICAgICAgICA2OiAnc2F0dXJkYXknLFxuICAgICAgfTtcblxuICAgICAgZm9yIChjb25zdCBzbG90IG9mIGF2YWlsYWJpbGl0eURhdGEpIHtcbiAgICAgICAgaWYgKHNsb3QuZGF5T2ZXZWVrICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICBjb25zdCBkYXlOYW1lID0gZGF5TWFwW3Nsb3QuZGF5T2ZXZWVrXTtcbiAgICAgICAgICBpZiAoZGF5TmFtZSkge1xuICAgICAgICAgICAgaWYgKCFzY2hlZHVsZVtkYXlOYW1lXSkge1xuICAgICAgICAgICAgICBzY2hlZHVsZVtkYXlOYW1lXSA9IFtdO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgc2NoZWR1bGVbZGF5TmFtZV0ucHVzaCh7XG4gICAgICAgICAgICAgIHN0YXJ0VGltZTogc2xvdC5zdGFydFRpbWUsXG4gICAgICAgICAgICAgIGVuZFRpbWU6IHNsb3QuZW5kVGltZSxcbiAgICAgICAgICAgIH0pO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICByZXR1cm4gT2JqZWN0LmtleXMoc2NoZWR1bGUpLmxlbmd0aCA+IDAgPyBzY2hlZHVsZSA6IHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIFRyYW5zZm9ybSB0aGVyYXBpc3QgcHJvZmlsZSBiYWNrIHRvIGRvY3RvciBmb3JtYXQgKGZvciBiYWNrd2FyZCBjb21wYXRpYmlsaXR5KVxuICAgKi9cbiAgc3RhdGljIHRyYW5zZm9ybVRoZXJhcGlzdFRvRG9jdG9yKFxuICAgIHVzZXI6IFJlY29yZDxzdHJpbmcsIGFueT4sXG4gICAgdGhlcmFwaXN0UHJvZmlsZTogUmVjb3JkPHN0cmluZywgYW55PlxuICApOiBSZWNvcmQ8c3RyaW5nLCBhbnk+IHtcbiAgICB0cnkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgZG9jdG9ySWQ6IHVzZXIuaWQsXG4gICAgICAgIG5hbWU6IGAke3VzZXIuZmlyc3ROYW1lfSAke3VzZXIubGFzdE5hbWV9YC50cmltKCksXG4gICAgICAgIGVtYWlsOiB1c2VyLmVtYWlsLFxuICAgICAgICBpc0FjdGl2ZTogdXNlci5pc0FjdGl2ZSxcbiAgICAgICAgY29uc3VsdGF0aW9uU2VydmljZXM6IHRoZXJhcGlzdFByb2ZpbGUuY2xpbmljYWxTcGVjaWFsdGllcyB8fCBbXSxcbiAgICAgICAgbGFuZ3VhZ2VzOiB0aGVyYXBpc3RQcm9maWxlLmxhbmd1YWdlc1Nwb2tlbiB8fCBbXSxcbiAgICAgICAgc2Vzc2lvbkxlbmd0aHM6IHRoZXJhcGlzdFByb2ZpbGUuc2Vzc2lvbkxlbmd0aHNPZmZlcmVkIHx8IFtdLFxuICAgICAgICBhY2NlcHRlZEluc3VyYW5jZXM6IHRoZXJhcGlzdFByb2ZpbGUuYWNjZXB0ZWRJbnN1cmFuY2VzIHx8IFtdLFxuICAgICAgICBiaW86IHRoZXJhcGlzdFByb2ZpbGUuYmlvLFxuICAgICAgICBwcm9maWxlSW1hZ2VQYXRoOiB0aGVyYXBpc3RQcm9maWxlLnByb2ZpbGVQaG90byxcbiAgICAgICAgeWVhcnNPZkV4cGVyaWVuY2U6IHRoZXJhcGlzdFByb2ZpbGUueWVhcnNPZkV4cGVyaWVuY2UsXG4gICAgICAgIGFjY2VwdGluZ05ld0NsaWVudHM6IHRoZXJhcGlzdFByb2ZpbGUuYWNjZXB0aW5nTmV3Q2xpZW50cyxcbiAgICAgICAgdGltZXpvbmU6IHRoZXJhcGlzdFByb2ZpbGUudGltZXpvbmUsXG4gICAgICAgIGxpY2Vuc2VOdW1iZXI6IHRoZXJhcGlzdFByb2ZpbGUubGljZW5zZU51bWJlcixcbiAgICAgICAgbGljZW5zZVN0YXRlOiB0aGVyYXBpc3RQcm9maWxlLmxpY2Vuc2VTdGF0ZSxcbiAgICAgICAgYXZhaWxhYmlsaXR5OiB0aGVyYXBpc3RQcm9maWxlLndlZWtseVNjaGVkdWxlLFxuICAgICAgfTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciB0cmFuc2Zvcm1pbmcgdGhlcmFwaXN0IHRvIGRvY3RvcicsIHtcbiAgICAgICAgdXNlcklkOiB1c2VyLmlkLFxuICAgICAgICBlcnJvcjogZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBTdHJpbmcoZXJyb3IpLFxuICAgICAgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cbn1cbiJdfQ==