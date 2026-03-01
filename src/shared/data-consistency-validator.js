"use strict";
/**
 * Data Consistency Validation Utilities
 *
 * This module provides comprehensive data consistency validation utilities
 * for the normalized doctor schema. It ensures data integrity across
 * all related tables and validates business rules.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataConsistencyValidator = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
// Table name constants
const DOCTOR_BASIC_INFO_TABLE = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
const DOCTOR_PROFILE_TABLE = process.env.DOCTOR_PROFILE_TABLE || "DoctorProfileTable";
const CONSULTATION_SERVICES_TABLE = process.env.CONSULTATION_SERVICES_TABLE || "ConsultationServicesTable";
const DOCTOR_AVAILABILITY_TABLE = process.env.DOCTOR_AVAILABILITY_TABLE || "DoctorAvailabilityTable";
class DataConsistencyValidator {
    constructor(dynamoClient) {
        this.doc = dynamoClient;
    }
    // ============================================================================
    // COMPREHENSIVE CONSISTENCY VALIDATION
    // ============================================================================
    /**
     * Performs comprehensive data consistency validation across all doctor tables
     */
    async validateAllDoctorData() {
        const violations = [];
        const warnings = [];
        let totalChecks = 0;
        let passedChecks = 0;
        try {
            // Get all doctors from basic info table
            const doctorsResult = await this.doc.send(new lib_dynamodb_1.ScanCommand({
                TableName: DOCTOR_BASIC_INFO_TABLE
            }));
            const doctors = (doctorsResult.Items || []);
            for (const doctor of doctors) {
                const doctorValidation = await this.validateSingleDoctorConsistency(doctor.doctorId);
                violations.push(...doctorValidation.violations);
                warnings.push(...doctorValidation.warnings);
                totalChecks += 10; // Approximate number of checks per doctor
                passedChecks += (10 - doctorValidation.violations.length);
            }
            // Additional system-wide validations
            const systemValidation = await this.validateSystemWideConsistency();
            violations.push(...systemValidation.violations);
            warnings.push(...systemValidation.warnings);
            totalChecks += systemValidation.violations.length + systemValidation.warnings.length;
        }
        catch (error) {
            violations.push({
                type: 'DATA_INTEGRITY',
                severity: 'CRITICAL',
                tableName: 'SYSTEM',
                recordId: 'VALIDATION_ERROR',
                message: `Failed to perform consistency validation: ${error}`
            });
        }
        return {
            isConsistent: violations.filter(v => v.severity === 'CRITICAL' || v.severity === 'HIGH').length === 0,
            violations,
            warnings,
            summary: {
                totalChecks,
                passedChecks,
                failedChecks: totalChecks - passedChecks,
                warningCount: warnings.length
            }
        };
    }
    /**
     * Validates consistency for a single doctor across all tables
     */
    async validateSingleDoctorConsistency(doctorId) {
        const violations = [];
        const warnings = [];
        try {
            // Get data from all tables
            const [basicInfo, profile, services, availability] = await Promise.all([
                this.getDoctorBasicInfo(doctorId),
                this.getDoctorProfile(doctorId),
                this.getDoctorServices(doctorId),
                this.getDoctorAvailability(doctorId)
            ]);
            // Validate basic info exists
            if (!basicInfo) {
                violations.push({
                    type: 'REFERENTIAL_INTEGRITY',
                    severity: 'CRITICAL',
                    tableName: DOCTOR_BASIC_INFO_TABLE,
                    recordId: doctorId,
                    message: 'Doctor basic info not found'
                });
                return {
                    doctorId,
                    basicInfoExists: false,
                    profileExists: false,
                    servicesCount: 0,
                    availabilityCount: 0,
                    violations,
                    warnings
                };
            }
            // Validate foreign key relationships
            if (profile && profile.doctorId !== doctorId) {
                violations.push({
                    type: 'FOREIGN_KEY',
                    severity: 'CRITICAL',
                    tableName: DOCTOR_PROFILE_TABLE,
                    recordId: doctorId,
                    field: 'doctorId',
                    message: 'Profile doctorId does not match basic info doctorId',
                    expectedValue: doctorId,
                    actualValue: profile.doctorId
                });
            }
            // Validate services foreign keys
            for (const service of services) {
                if (service.doctorId !== doctorId) {
                    violations.push({
                        type: 'FOREIGN_KEY',
                        severity: 'CRITICAL',
                        tableName: CONSULTATION_SERVICES_TABLE,
                        recordId: service.serviceId,
                        field: 'doctorId',
                        message: 'Service doctorId does not match basic info doctorId',
                        expectedValue: doctorId,
                        actualValue: service.doctorId
                    });
                }
                // Validate service ID format
                const expectedServiceId = `${doctorId}#${service.type}`;
                if (service.serviceId !== expectedServiceId) {
                    violations.push({
                        type: 'DATA_INTEGRITY',
                        severity: 'HIGH',
                        tableName: CONSULTATION_SERVICES_TABLE,
                        recordId: service.serviceId,
                        field: 'serviceId',
                        message: 'Service ID format is incorrect',
                        expectedValue: expectedServiceId,
                        actualValue: service.serviceId
                    });
                }
            }
            // Validate availability foreign keys
            for (const avail of availability) {
                if (avail.doctorId !== doctorId) {
                    violations.push({
                        type: 'FOREIGN_KEY',
                        severity: 'CRITICAL',
                        tableName: DOCTOR_AVAILABILITY_TABLE,
                        recordId: avail.availabilityId,
                        field: 'doctorId',
                        message: 'Availability doctorId does not match basic info doctorId',
                        expectedValue: doctorId,
                        actualValue: avail.doctorId
                    });
                }
            }
            // Business rule validations
            await this.validateBusinessRules(basicInfo, profile, services, availability, violations, warnings);
            // Data quality validations
            await this.validateDataQuality(basicInfo, profile, services, availability, warnings);
            return {
                doctorId,
                basicInfoExists: !!basicInfo,
                profileExists: !!profile,
                servicesCount: services.length,
                availabilityCount: availability.length,
                violations,
                warnings
            };
        }
        catch (error) {
            violations.push({
                type: 'DATA_INTEGRITY',
                severity: 'CRITICAL',
                tableName: 'SYSTEM',
                recordId: doctorId,
                message: `Failed to validate doctor consistency: ${error}`
            });
            return {
                doctorId,
                basicInfoExists: false,
                profileExists: false,
                servicesCount: 0,
                availabilityCount: 0,
                violations,
                warnings
            };
        }
    }
    // ============================================================================
    // BUSINESS RULE VALIDATIONS
    // ============================================================================
    /**
     * Validates business rules across doctor data
     */
    async validateBusinessRules(basicInfo, profile, services, availability, violations, warnings) {
        // Rule: Rating should be consistent with reviews
        if (profile && profile.reviews.length > 0) {
            const avgReviewRating = profile.reviews.reduce((sum, review) => sum + review.rating, 0) / profile.reviews.length;
            const ratingDifference = Math.abs(basicInfo.rating - avgReviewRating);
            if (ratingDifference > 0.5) {
                warnings.push({
                    type: 'DATA_QUALITY',
                    tableName: DOCTOR_BASIC_INFO_TABLE,
                    recordId: basicInfo.doctorId,
                    field: 'rating',
                    message: `Doctor rating (${basicInfo.rating}) differs significantly from average review rating (${avgReviewRating.toFixed(2)})`,
                    recommendation: 'Consider updating doctor rating to match review average'
                });
            }
        }
        // Rule: Active doctors should have at least one service
        if (basicInfo.isActive && services.length === 0) {
            warnings.push({
                type: 'BEST_PRACTICE',
                tableName: CONSULTATION_SERVICES_TABLE,
                recordId: basicInfo.doctorId,
                message: 'Active doctor has no consultation services defined',
                recommendation: 'Add at least one consultation service for active doctors'
            });
        }
        // Rule: Doctors with services should have availability
        if (services.some(s => s.isEnabled) && availability.length === 0) {
            warnings.push({
                type: 'BEST_PRACTICE',
                tableName: DOCTOR_AVAILABILITY_TABLE,
                recordId: basicInfo.doctorId,
                message: 'Doctor has enabled services but no availability defined',
                recommendation: 'Define availability schedule for doctors with enabled services'
            });
        }
        // Rule: Service prices should be reasonable
        for (const service of services) {
            if (service.pricePerHour > 100000) { // $1000 per hour
                warnings.push({
                    type: 'DATA_QUALITY',
                    tableName: CONSULTATION_SERVICES_TABLE,
                    recordId: service.serviceId,
                    field: 'pricePerHour',
                    message: `Service price seems unusually high: $${(service.pricePerHour / 100).toFixed(2)} per hour`,
                    recommendation: 'Verify service pricing is correct'
                });
            }
            if (service.pricePerHour === 0 && service.isEnabled) {
                warnings.push({
                    type: 'BEST_PRACTICE',
                    tableName: CONSULTATION_SERVICES_TABLE,
                    recordId: service.serviceId,
                    field: 'pricePerHour',
                    message: 'Enabled service has zero price',
                    recommendation: 'Set appropriate pricing for enabled services'
                });
            }
        }
        // Rule: Years of experience should be reasonable
        if (basicInfo.yearsExperience > 60) {
            warnings.push({
                type: 'DATA_QUALITY',
                tableName: DOCTOR_BASIC_INFO_TABLE,
                recordId: basicInfo.doctorId,
                field: 'yearsExperience',
                message: `Years of experience seems unusually high: ${basicInfo.yearsExperience}`,
                recommendation: 'Verify years of experience is correct'
            });
        }
    }
    // ============================================================================
    // DATA QUALITY VALIDATIONS
    // ============================================================================
    /**
     * Validates data quality across doctor data
     */
    async validateDataQuality(basicInfo, profile, services, availability, warnings) {
        // Check for missing profile data
        if (!profile && basicInfo.isActive) {
            warnings.push({
                type: 'DATA_QUALITY',
                tableName: DOCTOR_PROFILE_TABLE,
                recordId: basicInfo.doctorId,
                message: 'Active doctor missing detailed profile information',
                recommendation: 'Add profile information for better user experience'
            });
        }
        // Check profile completeness
        if (profile) {
            if (!profile.bio || profile.bio.length < 50) {
                warnings.push({
                    type: 'DATA_QUALITY',
                    tableName: DOCTOR_PROFILE_TABLE,
                    recordId: profile.doctorId,
                    field: 'bio',
                    message: 'Doctor bio is too short or missing',
                    recommendation: 'Add comprehensive bio (at least 50 characters)'
                });
            }
            if (profile.specialties.length === 0) {
                warnings.push({
                    type: 'DATA_QUALITY',
                    tableName: DOCTOR_PROFILE_TABLE,
                    recordId: profile.doctorId,
                    field: 'specialties',
                    message: 'Doctor has no specialties defined',
                    recommendation: 'Add at least one specialty'
                });
            }
            // Check for duplicate reviews
            const reviewerNames = profile.reviews.map(r => r.reviewerName.toLowerCase());
            const duplicateReviewers = reviewerNames.filter((name, index) => reviewerNames.indexOf(name) !== index);
            if (duplicateReviewers.length > 0) {
                warnings.push({
                    type: 'DATA_QUALITY',
                    tableName: DOCTOR_PROFILE_TABLE,
                    recordId: profile.doctorId,
                    field: 'reviews',
                    message: `Duplicate reviewers found: ${duplicateReviewers.join(', ')}`,
                    recommendation: 'Remove or consolidate duplicate reviews'
                });
            }
        }
        // Check for image path consistency
        if (profile && profile.profileImagePath !== basicInfo.imagePath) {
            warnings.push({
                type: 'DATA_QUALITY',
                tableName: DOCTOR_PROFILE_TABLE,
                recordId: profile.doctorId,
                field: 'profileImagePath',
                message: 'Profile image path differs from basic info image path',
                recommendation: 'Ensure image paths are consistent or intentionally different'
            });
        }
    }
    // ============================================================================
    // SYSTEM-WIDE VALIDATIONS
    // ============================================================================
    /**
     * Validates system-wide consistency issues
     */
    async validateSystemWideConsistency() {
        const violations = [];
        const warnings = [];
        try {
            // Check for orphaned profiles
            const orphanedProfiles = await this.findOrphanedProfiles();
            for (const profile of orphanedProfiles) {
                violations.push({
                    type: 'REFERENTIAL_INTEGRITY',
                    severity: 'HIGH',
                    tableName: DOCTOR_PROFILE_TABLE,
                    recordId: profile.doctorId,
                    message: 'Profile exists without corresponding basic info record'
                });
            }
            // Check for orphaned services
            const orphanedServices = await this.findOrphanedServices();
            for (const service of orphanedServices) {
                violations.push({
                    type: 'REFERENTIAL_INTEGRITY',
                    severity: 'HIGH',
                    tableName: CONSULTATION_SERVICES_TABLE,
                    recordId: service.serviceId,
                    message: 'Service exists without corresponding basic info record'
                });
            }
            // Check for orphaned availability
            const orphanedAvailability = await this.findOrphanedAvailability();
            for (const availability of orphanedAvailability) {
                violations.push({
                    type: 'REFERENTIAL_INTEGRITY',
                    severity: 'HIGH',
                    tableName: DOCTOR_AVAILABILITY_TABLE,
                    recordId: availability.availabilityId,
                    message: 'Availability exists without corresponding basic info record'
                });
            }
        }
        catch (error) {
            violations.push({
                type: 'DATA_INTEGRITY',
                severity: 'CRITICAL',
                tableName: 'SYSTEM',
                recordId: 'SYSTEM_VALIDATION',
                message: `Failed to perform system-wide validation: ${error}`
            });
        }
        return { violations, warnings };
    }
    // ============================================================================
    // UTILITY METHODS
    // ============================================================================
    async getDoctorBasicInfo(doctorId) {
        try {
            const result = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_BASIC_INFO_TABLE,
                Key: { doctorId }
            }));
            return result.Item || null;
        }
        catch (error) {
            return null;
        }
    }
    async getDoctorProfile(doctorId) {
        try {
            const result = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_PROFILE_TABLE,
                Key: { doctorId }
            }));
            return result.Item || null;
        }
        catch (error) {
            return null;
        }
    }
    async getDoctorServices(doctorId) {
        try {
            const result = await this.doc.send(new lib_dynamodb_1.QueryCommand({
                TableName: CONSULTATION_SERVICES_TABLE,
                IndexName: "doctor-services-index",
                KeyConditionExpression: "doctorId = :doctorId",
                ExpressionAttributeValues: { ":doctorId": doctorId }
            }));
            return (result.Items || []);
        }
        catch (error) {
            return [];
        }
    }
    async getDoctorAvailability(doctorId) {
        try {
            const result = await this.doc.send(new lib_dynamodb_1.QueryCommand({
                TableName: DOCTOR_AVAILABILITY_TABLE,
                IndexName: "doctor-availability-index",
                KeyConditionExpression: "doctorId = :doctorId",
                ExpressionAttributeValues: { ":doctorId": doctorId }
            }));
            return (result.Items || []);
        }
        catch (error) {
            return [];
        }
    }
    async findOrphanedProfiles() {
        try {
            const profilesResult = await this.doc.send(new lib_dynamodb_1.ScanCommand({
                TableName: DOCTOR_PROFILE_TABLE
            }));
            const profiles = (profilesResult.Items || []);
            const orphaned = [];
            for (const profile of profiles) {
                const basicInfo = await this.getDoctorBasicInfo(profile.doctorId);
                if (!basicInfo) {
                    orphaned.push(profile);
                }
            }
            return orphaned;
        }
        catch (error) {
            return [];
        }
    }
    async findOrphanedServices() {
        try {
            const servicesResult = await this.doc.send(new lib_dynamodb_1.ScanCommand({
                TableName: CONSULTATION_SERVICES_TABLE
            }));
            const services = (servicesResult.Items || []);
            const orphaned = [];
            for (const service of services) {
                const basicInfo = await this.getDoctorBasicInfo(service.doctorId);
                if (!basicInfo) {
                    orphaned.push(service);
                }
            }
            return orphaned;
        }
        catch (error) {
            return [];
        }
    }
    async findOrphanedAvailability() {
        try {
            const availabilityResult = await this.doc.send(new lib_dynamodb_1.ScanCommand({
                TableName: DOCTOR_AVAILABILITY_TABLE
            }));
            const availability = (availabilityResult.Items || []);
            const orphaned = [];
            for (const avail of availability) {
                const basicInfo = await this.getDoctorBasicInfo(avail.doctorId);
                if (!basicInfo) {
                    orphaned.push(avail);
                }
            }
            return orphaned;
        }
        catch (error) {
            return [];
        }
    }
}
exports.DataConsistencyValidator = DataConsistencyValidator;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGF0YS1jb25zaXN0ZW5jeS12YWxpZGF0b3IuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJkYXRhLWNvbnNpc3RlbmN5LXZhbGlkYXRvci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7Ozs7OztHQU1HOzs7QUFFSCx3REFJK0I7QUFVL0IsdUJBQXVCO0FBQ3ZCLE1BQU0sdUJBQXVCLEdBQUcsT0FBTyxDQUFDLEdBQUcsQ0FBQyx1QkFBdUIsSUFBSSxzQkFBc0IsQ0FBQztBQUM5RixNQUFNLG9CQUFvQixHQUFHLE9BQU8sQ0FBQyxHQUFHLENBQUMsb0JBQW9CLElBQUksb0JBQW9CLENBQUM7QUFDdEYsTUFBTSwyQkFBMkIsR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLDJCQUEyQixJQUFJLDJCQUEyQixDQUFDO0FBQzNHLE1BQU0seUJBQXlCLEdBQUcsT0FBTyxDQUFDLEdBQUcsQ0FBQyx5QkFBeUIsSUFBSSx5QkFBeUIsQ0FBQztBQTRDckcsTUFBYSx3QkFBd0I7SUFHbkMsWUFBWSxZQUFvQztRQUM5QyxJQUFJLENBQUMsR0FBRyxHQUFHLFlBQVksQ0FBQztJQUMxQixDQUFDO0lBRUQsK0VBQStFO0lBQy9FLHVDQUF1QztJQUN2QywrRUFBK0U7SUFFL0U7O09BRUc7SUFDSCxLQUFLLENBQUMscUJBQXFCO1FBQ3pCLE1BQU0sVUFBVSxHQUEyQixFQUFFLENBQUM7UUFDOUMsTUFBTSxRQUFRLEdBQXlCLEVBQUUsQ0FBQztRQUMxQyxJQUFJLFdBQVcsR0FBRyxDQUFDLENBQUM7UUFDcEIsSUFBSSxZQUFZLEdBQUcsQ0FBQyxDQUFDO1FBRXJCLElBQUksQ0FBQztZQUNILHdDQUF3QztZQUN4QyxNQUFNLGFBQWEsR0FBRyxNQUFNLElBQUksQ0FBQyxHQUFHLENBQUMsSUFBSSxDQUFDLElBQUksMEJBQVcsQ0FBQztnQkFDeEQsU0FBUyxFQUFFLHVCQUF1QjthQUNuQyxDQUFDLENBQUMsQ0FBQztZQUVKLE1BQU0sT0FBTyxHQUFHLENBQUMsYUFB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c1xuICogXG4gKiBUaGlzIG1vZHVsZSBwcm92aWRlcyBjb21wcmVoZW5zaXZlIGRhdGEgY29uc2lzdGVuY3kgdmFsaWRhdGlvbiB1dGlsaXRpZXNcbiAqIGZvciB0aGUgbm9ybWFsaXplZCBkb2N0b3Igc2NoZW1hLiBJdCBlbnN1cmVzIGRhdGEgaW50ZWdyaXR5IGFjcm9zc1xuICogYWxsIHJlbGF0ZWQgdGFibGVzIGFuZCB2YWxpZGF0ZXMgYnVzaW5lc3MgcnVsZXMuXG4gKi9cblxuaW1wb3J0IHsgXG4gIEdldENvbW1hbmQsIFxuICBRdWVyeUNvbW1hbmQsIFxuICBTY2FuQ29tbWFuZCBcbn0gZnJvbSBcIkBhd3Mtc2RrL2xpYi1keW5hbW9kYlwiO1xuaW1wb3J0IHsgRHluYW1vREJEb2N1bWVudENsaWVudCB9IGZyb20gXCJAYXdzLXNkay9saWItZHluYW1vZGJcIjtcbmltcG9ydCB7IFxuICBEb2N0b3JCYXNpY0luZm8sXG4gIERvY3RvclByb2ZpbGUsXG4gIENvbnN1bHRhdGlvblNlcnZpY2UsXG4gIERvY3RvckF2YWlsYWJpbGl0eSxcbiAgUmV2aWV3XG59IGZyb20gXCIuL2RvY3Rvci1zY2hlbWFzXCI7XG5cbi8vIFRhYmxlIG5hbWUgY29uc3RhbnRzXG5jb25zdCBET0NUT1JfQkFTSUNfSU5GT19UQUJMRSA9IHByb2Nlc3MuZW52LkRPQ1RPUl9CQVNJQ19JTkZPX1RBQkxFIHx8IFwiRG9jdG9yQmFzaWNJbmZvVGFibGVcIjtcbmNvbnN0IERPQ1RPUl9QUk9GSUxFX1RBQkxFID0gcHJvY2Vzcy5lbnYuRE9DVE9SX1BST0ZJTEVfVEFCTEUgfHwgXCJEb2N0b3JQcm9maWxlVGFibGVcIjtcbmNvbnN0IENPTlNVTFRBVElPTl9TRVJWSUNFU19UQUJMRSA9IHByb2Nlc3MuZW52LkNPTlNVTFRBVElPTl9TRVJWSUNFU19UQUJMRSB8fCBcIkNvbnN1bHRhdGlvblNlcnZpY2VzVGFibGVcIjtcbmNvbnN0IERPQ1RPUl9BVkFJTEFCSUxJVFlfVEFCTEUgPSBwcm9jZXNzLmVudi5ET0NUT1JfQVZBSUxBQklMSVRZX1RBQkxFIHx8IFwiRG9jdG9yQXZhaWxhYmlsaXR5VGFibGVcIjtcblxuZXhwb3J0IGludGVyZmFjZSBDb25zaXN0ZW5jeVZhbGlkYXRpb25SZXN1bHQge1xuICBpc0NvbnNpc3RlbnQ6IGJvb2xlYW47XG4gIHZpb2xhdGlvbnM6IENvbnNpc3RlbmN5VmlvbGF0aW9uW107XG4gIHdhcm5pbmdzOiBDb25zaXN0ZW5jeVdhcm5pbmdbXTtcbiAgc3VtbWFyeToge1xuICAgIHRvdGFsQ2hlY2tzOiBudW1iZXI7XG4gICAgcGFzc2VkQ2hlY2tzOiBudW1iZXI7XG4gICAgZmFpbGVkQ2hlY2tzOiBudW1iZXI7XG4gICAgd2FybmluZ0NvdW50OiBudW1iZXI7XG4gIH07XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgQ29uc2lzdGVuY3lWaW9sYXRpb24ge1xuICB0eXBlOiAnRk9SRUlHTl9LRVknIHwgJ0RBVEFfSU5URUdSSVRZJyB8ICdCVVNJTkVTU19SVUxFJyB8ICdSRUZFUkVOVElBTF9JTlRFR1JJVFknO1xuICBzZXZlcml0eTogJ0NSSVRJQ0FMJyB8ICdISUdIJyB8ICdNRURJVU0nIHwgJ0xPVyc7XG4gIHRhYmxlTmFtZTogc3RyaW5nO1xuICByZWNvcmRJZDogc3RyaW5nO1xuICBmaWVsZD86IHN0cmluZztcbiAgbWVzc2FnZTogc3RyaW5nO1xuICBleHBlY3RlZFZhbHVlPzogYW55O1xuICBhY3R1YWxWYWx1ZT86IGFueTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBDb25zaXN0ZW5jeVdhcm5pbmcge1xuICB0eXBlOiAnREFUQV9RVUFMSVRZJyB8ICdQRVJGT1JNQU5DRScgfCAnQkVTVF9QUkFDVElDRSc7XG4gIHRhYmxlTmFtZTogc3RyaW5nO1xuICByZWNvcmRJZDogc3RyaW5nO1xuICBmaWVsZD86IHN0cmluZztcbiAgbWVzc2FnZTogc3RyaW5nO1xuICByZWNvbW1lbmRhdGlvbj86IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBDcm9zc1RhYmxlVmFsaWRhdGlvblJlc3VsdCB7XG4gIGRvY3RvcklkOiBzdHJpbmc7XG4gIGJhc2ljSW5mb0V4aXN0czogYm9vbGVhbjtcbiAgcHJvZmlsZUV4aXN0czogYm9vbGVhbjtcbiAgc2VydmljZXNDb3VudDogbnVtYmVyO1xuICBhdmFpbGFiaWxpdHlDb3VudDogbnVtYmVyO1xuICB2aW9sYXRpb25zOiBDb25zaXN0ZW5jeVZpb2xhdGlvbltdO1xuICB3YXJuaW5nczogQ29uc2lzdGVuY3lXYXJuaW5nW107XG59XG5cbmV4cG9ydCBjbGFzcyBEYXRhQ29uc2lzdGVuY3lWYWxpZGF0b3Ige1xuICBwcml2YXRlIGRvYzogRHluYW1vREJEb2N1bWVudENsaWVudDtcblxuICBjb25zdHJ1Y3RvcihkeW5hbW9DbGllbnQ6IER5bmFtb0RCRG9jdW1lbnRDbGllbnQpIHtcbiAgICB0aGlzLmRvYyA9IGR5bmFtb0NsaWVudDtcbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgLy8gQ09NUFJFSEVOU0lWRSBDT05TSVNURU5DWSBWQUxJREFUSU9OXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuICAvKipcbiAgICogUGVyZm9ybXMgY29tcHJlaGVuc2l2ZSBkYXRhIGNvbnNpc3RlbmN5IHZhbGlkYXRpb24gYWNyb3NzIGFsbCBkb2N0b3IgdGFibGVzXG4gICAqL1xuICBhc3luYyB2YWxpZGF0ZUFsbERvY3RvckRhdGEoKTogUHJvbWlzZTxDb25zaXN0ZW5jeVZhbGlkYXRpb25SZXN1bHQ+IHtcbiAgICBjb25zdCB2aW9sYXRpb25zOiBDb25zaXN0ZW5jeVZpb2xhdGlvbltdID0gW107XG4gICAgY29uc3Qgd2FybmluZ3M6IENvbnNpc3RlbmN5V2FybmluZ1tdID0gW107XG4gICAgbGV0IHRvdGFsQ2hlY2tzID0gMDtcbiAgICBsZXQgcGFzc2VkQ2hlY2tzID0gMDtcblxuICAgIHRyeSB7XG4gICAgICAvLyBHZXQgYWxsIGRvY3RvcnMgZnJvbSBiYXNpYyBpbmZvIHRhYmxlXG4gICAgICBjb25zdCBkb2N0b3JzUmVzdWx0ID0gYXdhaXQgdGhpcy5kb2Muc2VuZChuZXcgU2NhbkNvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IERPQ1RPUl9CQVNJQ19JTkZPX1RBQkxFXG4gICAgICB9KSk7XG5cbiAgICAgIGNvbnN0IGRvY3RvcnMgPSAoZG9jdG9yc1Jlc3VsdC5JdGVtcyB8fCBbXSkgYXMgRG9jdG9yQmFzaWNJbmZvW107XG5cbiAgICAgIGZvciAoY29uc3QgZG9jdG9yIG9mIGRvY3RvcnMpIHtcbiAgICAgICAgY29uc3QgZG9jdG9yVmFsaWRhdGlvbiA9IGF3YWl0IHRoaXMudmFsaWRhdGVTaW5nbGVEb2N0b3JDb25zaXN0ZW5jeShkb2N0b3IuZG9jdG9ySWQpO1xuICAgICAgICB2aW9sYXRpb25zLnB1c2goLi4uZG9jdG9yVmFsaWRhdGlvbi52aW9sYXRpb25zKTtcbiAgICAgICAgd2FybmluZ3MucHVzaCguLi5kb2N0b3JWYWxpZGF0aW9uLndhcm5pbmdzKTtcbiAgICAgICAgXG4gICAgICAgIHRvdGFsQ2hlY2tzICs9IDEwOyAvLyBBcHByb3hpbWF0ZSBudW1iZXIgb2YgY2hlY2tzIHBlciBkb2N0b3JcbiAgICAgICAgcGFzc2VkQ2hlY2tzICs9ICgxMCAtIGRvY3RvclZhbGlkYXRpb24udmlvbGF0aW9ucy5sZW5ndGgpO1xuICAgICAgfVxuXG4gICAgICAvLyBBZGRpdGlvbmFsIHN5c3RlbS13aWRlIHZhbGlkYXRpb25zXG4gICAgICBjb25zdCBzeXN0ZW1WYWxpZGF0aW9uID0gYXdhaXQgdGhpcy52YWxpZGF0ZVN5c3RlbVdpZGVDb25zaXN0ZW5jeSgpO1xuICAgICAgdmlvbGF0aW9ucy5wdXNoKC4uLnN5c3RlbVZhbGlkYXRpb24udmlvbGF0aW9ucyk7XG4gICAgICB3YXJuaW5ncy5wdXNoKC4uLnN5c3RlbVZhbGlkYXRpb24ud2FybmluZ3MpO1xuICAgICAgdG90YWxDaGVja3MgKz0gc3lzdGVtVmFsaWRhdGlvbi52aW9sYXRpb25zLmxlbmd0aCArIHN5c3RlbVZhbGlkYXRpb24ud2FybmluZ3MubGVuZ3RoO1xuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIHZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgIHR5cGU6ICdEQVRBX0lOVEVHUklUWScsXG4gICAgICAgIHNldmVyaXR5OiAnQ1JJVElDQUwnLFxuICAgICAgICB0YWJsZU5hbWU6ICdTWVNURU0nLFxuICAgICAgICByZWNvcmRJZDogJ1ZBTElEQVRJT05fRVJST1InLFxuICAgICAgICBtZXNzYWdlOiBgRmFpbGVkIHRvIHBlcmZvcm0gY29uc2lzdGVuY3kgdmFsaWRhdGlvbjogJHtlcnJvcn1gXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgaXNDb25zaXN0ZW50OiB2aW9sYXRpb25zLmZpbHRlcih2ID0+IHYuc2V2ZXJpdHkgPT09ICdDUklUSUNBTCcgfHwgdi5zZXZlcml0eSA9PT0gJ0hJR0gnKS5sZW5ndGggPT09IDAsXG4gICAgICB2aW9sYXRpb25zLFxuICAgICAgd2FybmluZ3MsXG4gICAgICBzdW1tYXJ5OiB7XG4gICAgICAgIHRvdGFsQ2hlY2tzLFxuICAgICAgICBwYXNzZWRDaGVja3MsXG4gICAgICAgIGZhaWxlZENoZWNrczogdG90YWxDaGVja3MgLSBwYXNzZWRDaGVja3MsXG4gICAgICAgIHdhcm5pbmdDb3VudDogd2FybmluZ3MubGVuZ3RoXG4gICAgICB9XG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZXMgY29uc2lzdGVuY3kgZm9yIGEgc2luZ2xlIGRvY3RvciBhY3Jvc3MgYWxsIHRhYmxlc1xuICAgKi9cbiAgYXN5bmMgdmFsaWRhdGVTaW5nbGVEb2N0b3JDb25zaXN0ZW5jeShkb2N0b3JJZDogc3RyaW5nKTogUHJvbWlzZTxDcm9zc1RhYmxlVmFsaWRhdGlvblJlc3VsdD4ge1xuICAgIGNvbnN0IHZpb2xhdGlvbnM6IENvbnNpc3RlbmN5VmlvbGF0aW9uW10gPSBbXTtcbiAgICBjb25zdCB3YXJuaW5nczogQ29uc2lzdGVuY3lXYXJuaW5nW10gPSBbXTtcblxuICAgIHRyeSB7XG4gICAgICAvLyBHZXQgZGF0YSBmcm9tIGFsbCB0YWJsZXNcbiAgICAgIGNvbnN0IFtiYXNpY0luZm8sIHByb2ZpbGUsIHNlcnZpY2VzLCBhdmFpbGFiaWxpdHldID0gYXdhaXQgUHJvbWlzZS5hbGwoW1xuICAgICAgICB0aGlzLmdldERvY3RvckJhc2ljSW5mbyhkb2N0b3JJZCksXG4gICAgICAgIHRoaXMuZ2V0RG9jdG9yUHJvZmlsZShkb2N0b3JJZCksXG4gICAgICAgIHRoaXMuZ2V0RG9jdG9yU2VydmljZXMoZG9jdG9ySWQpLFxuICAgICAgICB0aGlzLmdldERvY3RvckF2YWlsYWJpbGl0eShkb2N0b3JJZClcbiAgICAgIF0pO1xuXG4gICAgICAvLyBWYWxpZGF0ZSBiYXNpYyBpbmZvIGV4aXN0c1xuICAgICAgaWYgKCFiYXNpY0luZm8pIHtcbiAgICAgICAgdmlvbGF0aW9ucy5wdXNoKHtcbiAgICAgICAgICB0eXBlOiAnUkVGRVJFTlRJQUxfSU5URUdSSVRZJyxcbiAgICAgICAgICBzZXZlcml0eTogJ0NSSVRJQ0FMJyxcbiAgICAgICAgICB0YWJsZU5hbWU6IERPQ1RPUl9CQVNJQ19JTkZPX1RBQkxFLFxuICAgICAgICAgIHJlY29yZElkOiBkb2N0b3JJZCxcbiAgICAgICAgICBtZXNzYWdlOiAnRG9jdG9yIGJhc2ljIGluZm8gbm90IGZvdW5kJ1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgICAgYmFzaWNJbmZvRXhpc3RzOiBmYWxzZSxcbiAgICAgICAgICBwcm9maWxlRXhpc3RzOiBmYWxzZSxcbiAgICAgICAgICBzZXJ2aWNlc0NvdW50OiAwLFxuICAgICAgICAgIGF2YWlsYWJpbGl0eUNvdW50OiAwLFxuICAgICAgICAgIHZpb2xhdGlvbnMsXG4gICAgICAgICAgd2FybmluZ3NcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgLy8gVmFsaWRhdGUgZm9yZWlnbiBrZXkgcmVsYXRpb25zaGlwc1xuICAgICAgaWYgKHByb2ZpbGUgJiYgcHJvZmlsZS5kb2N0b3JJZCAhPT0gZG9jdG9ySWQpIHtcbiAgICAgICAgdmlvbGF0aW9ucy5wdXNoKHtcbiAgICAgICAgICB0eXBlOiAnRk9SRUlHTl9LRVknLFxuICAgICAgICAgIHNldmVyaXR5OiAnQ1JJVElDQUwnLFxuICAgICAgICAgIHRhYmxlTmFtZTogRE9DVE9SX1BST0ZJTEVfVEFCTEUsXG4gICAgICAgICAgcmVjb3JkSWQ6IGRvY3RvcklkLFxuICAgICAgICAgIGZpZWxkOiAnZG9jdG9ySWQnLFxuICAgICAgICAgIG1lc3NhZ2U6ICdQcm9maWxlIGRvY3RvcklkIGRvZXMgbm90IG1hdGNoIGJhc2ljIGluZm8gZG9jdG9ySWQnLFxuICAgICAgICAgIGV4cGVjdGVkVmFsdWU6IGRvY3RvcklkLFxuICAgICAgICAgIGFjdHVhbFZhbHVlOiBwcm9maWxlLmRvY3RvcklkXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICAvLyBWYWxpZGF0ZSBzZXJ2aWNlcyBmb3JlaWduIGtleXNcbiAgICAgIGZvciAoY29uc3Qgc2VydmljZSBvZiBzZXJ2aWNlcykge1xuICAgICAgICBpZiAoc2VydmljZS5kb2N0b3JJZCAhPT0gZG9jdG9ySWQpIHtcbiAgICAgICAgICB2aW9sYXRpb25zLnB1c2goe1xuICAgICAgICAgICAgdHlwZTogJ0ZPUkVJR05fS0VZJyxcbiAgICAgICAgICAgIHNldmVyaXR5OiAnQ1JJVElDQUwnLFxuICAgICAgICAgICAgdGFibGVOYW1lOiBDT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUsXG4gICAgICAgICAgICByZWNvcmRJZDogc2VydmljZS5zZXJ2aWNlSWQsXG4gICAgICAgICAgICBmaWVsZDogJ2RvY3RvcklkJyxcbiAgICAgICAgICAgIG1lc3NhZ2U6ICdTZXJ2aWNlIGRvY3RvcklkIGRvZXMgbm90IG1hdGNoIGJhc2ljIGluZm8gZG9jdG9ySWQnLFxuICAgICAgICAgICAgZXhwZWN0ZWRWYWx1ZTogZG9jdG9ySWQsXG4gICAgICAgICAgICBhY3R1YWxWYWx1ZTogc2VydmljZS5kb2N0b3JJZFxuICAgICAgICAgIH0pO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gVmFsaWRhdGUgc2VydmljZSBJRCBmb3JtYXRcbiAgICAgICAgY29uc3QgZXhwZWN0ZWRTZXJ2aWNlSWQgPSBgJHtkb2N0b3JJZH0jJHtzZXJ2aWNlLnR5cGV9YDtcbiAgICAgICAgaWYgKHNlcnZpY2Uuc2VydmljZUlkICE9PSBleHBlY3RlZFNlcnZpY2VJZCkge1xuICAgICAgICAgIHZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgICAgICB0eXBlOiAnREFUQV9JTlRFR1JJVFknLFxuICAgICAgICAgICAgc2V2ZXJpdHk6ICdISUdIJyxcbiAgICAgICAgICAgIHRhYmxlTmFtZTogQ09OU1VMVEFUSU9OX1NFUlZJQ0VTX1RBQkxFLFxuICAgICAgICAgICAgcmVjb3JkSWQ6IHNlcnZpY2Uuc2VydmljZUlkLFxuICAgICAgICAgICAgZmllbGQ6ICdzZXJ2aWNlSWQnLFxuICAgICAgICAgICAgbWVzc2FnZTogJ1NlcnZpY2UgSUQgZm9ybWF0IGlzIGluY29ycmVjdCcsXG4gICAgICAgICAgICBleHBlY3RlZFZhbHVlOiBleHBlY3RlZFNlcnZpY2VJZCxcbiAgICAgICAgICAgIGFjdHVhbFZhbHVlOiBzZXJ2aWNlLnNlcnZpY2VJZFxuICAgICAgICAgIH0pO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIFZhbGlkYXRlIGF2YWlsYWJpbGl0eSBmb3JlaWduIGtleXNcbiAgICAgIGZvciAoY29uc3QgYXZhaWwgb2YgYXZhaWxhYmlsaXR5KSB7XG4gICAgICAgIGlmIChhdmFpbC5kb2N0b3JJZCAhPT0gZG9jdG9ySWQpIHtcbiAgICAgICAgICB2aW9sYXRpb25zLnB1c2goe1xuICAgICAgICAgICAgdHlwZTogJ0ZPUkVJR05fS0VZJyxcbiAgICAgICAgICAgIHNldmVyaXR5OiAnQ1JJVElDQUwnLFxuICAgICAgICAgICAgdGFibGVOYW1lOiBET0NUT1JfQVZBSUxBQklMSVRZX1RBQkxFLFxuICAgICAgICAgICAgcmVjb3JkSWQ6IGF2YWlsLmF2YWlsYWJpbGl0eUlkLFxuICAgICAgICAgICAgZmllbGQ6ICdkb2N0b3JJZCcsXG4gICAgICAgICAgICBtZXNzYWdlOiAnQXZhaWxhYmlsaXR5IGRvY3RvcklkIGRvZXMgbm90IG1hdGNoIGJhc2ljIGluZm8gZG9jdG9ySWQnLFxuICAgICAgICAgICAgZXhwZWN0ZWRWYWx1ZTogZG9jdG9ySWQsXG4gICAgICAgICAgICBhY3R1YWxWYWx1ZTogYXZhaWwuZG9jdG9ySWRcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBCdXNpbmVzcyBydWxlIHZhbGlkYXRpb25zXG4gICAgICBhd2FpdCB0aGlzLnZhbGlkYXRlQnVzaW5lc3NSdWxlcyhiYXNpY0luZm8sIHByb2ZpbGUsIHNlcnZpY2VzLCBhdmFpbGFiaWxpdHksIHZpb2xhdGlvbnMsIHdhcm5pbmdzKTtcblxuICAgICAgLy8gRGF0YSBxdWFsaXR5IHZhbGlkYXRpb25zXG4gICAgICBhd2FpdCB0aGlzLnZhbGlkYXRlRGF0YVF1YWxpdHkoYmFzaWNJbmZvLCBwcm9maWxlLCBzZXJ2aWNlcywgYXZhaWxhYmlsaXR5LCB3YXJuaW5ncyk7XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIGRvY3RvcklkLFxuICAgICAgICBiYXNpY0luZm9FeGlzdHM6ICEhYmFzaWNJbmZvLFxuICAgICAgICBwcm9maWxlRXhpc3RzOiAhIXByb2ZpbGUsXG4gICAgICAgIHNlcnZpY2VzQ291bnQ6IHNlcnZpY2VzLmxlbmd0aCxcbiAgICAgICAgYXZhaWxhYmlsaXR5Q291bnQ6IGF2YWlsYWJpbGl0eS5sZW5ndGgsXG4gICAgICAgIHZpb2xhdGlvbnMsXG4gICAgICAgIHdhcm5pbmdzXG4gICAgICB9O1xuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIHZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgIHR5cGU6ICdEQVRBX0lOVEVHUklUWScsXG4gICAgICAgIHNldmVyaXR5OiAnQ1JJVElDQUwnLFxuICAgICAgICB0YWJsZU5hbWU6ICdTWVNURU0nLFxuICAgICAgICByZWNvcmRJZDogZG9jdG9ySWQsXG4gICAgICAgIG1lc3NhZ2U6IGBGYWlsZWQgdG8gdmFsaWRhdGUgZG9jdG9yIGNvbnNpc3RlbmN5OiAke2Vycm9yfWBcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgYmFzaWNJbmZvRXhpc3RzOiBmYWxzZSxcbiAgICAgICAgcHJvZmlsZUV4aXN0czogZmFsc2UsXG4gICAgICAgIHNlcnZpY2VzQ291bnQ6IDAsXG4gICAgICAgIGF2YWlsYWJpbGl0eUNvdW50OiAwLFxuICAgICAgICB2aW9sYXRpb25zLFxuICAgICAgICB3YXJuaW5nc1xuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gIC8vIEJVU0lORVNTIFJVTEUgVkFMSURBVElPTlNcbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZXMgYnVzaW5lc3MgcnVsZXMgYWNyb3NzIGRvY3RvciBkYXRhXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIHZhbGlkYXRlQnVzaW5lc3NSdWxlcyhcbiAgICBiYXNpY0luZm86IERvY3RvckJhc2ljSW5mbyxcbiAgICBwcm9maWxlOiBEb2N0b3JQcm9maWxlIHwgbnVsbCxcbiAgICBzZXJ2aWNlczogQ29uc3VsdGF0aW9uU2VydmljZVtdLFxuICAgIGF2YWlsYWJpbGl0eTogRG9jdG9yQXZhaWxhYmlsaXR5W10sXG4gICAgdmlvbGF0aW9uczogQ29uc2lzdGVuY3lWaW9sYXRpb25bXSxcbiAgICB3YXJuaW5nczogQ29uc2lzdGVuY3lXYXJuaW5nW11cbiAgKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgXG4gICAgLy8gUnVsZTogUmF0aW5nIHNob3VsZCBiZSBjb25zaXN0ZW50IHdpdGggcmV2aWV3c1xuICAgIGlmIChwcm9maWxlICYmIHByb2ZpbGUucmV2aWV3cy5sZW5ndGggPiAwKSB7XG4gICAgICBjb25zdCBhdmdSZXZpZXdSYXRpbmcgPSBwcm9maWxlLnJldmlld3MucmVkdWNlKChzdW0sIHJldmlldykgPT4gc3VtICsgcmV2aWV3LnJhdGluZywgMCkgLyBwcm9maWxlLnJldmlld3MubGVuZ3RoO1xuICAgICAgY29uc3QgcmF0aW5nRGlmZmVyZW5jZSA9IE1hdGguYWJzKGJhc2ljSW5mby5yYXRpbmcgLSBhdmdSZXZpZXdSYXRpbmcpO1xuICAgICAgXG4gICAgICBpZiAocmF0aW5nRGlmZmVyZW5jZSA+IDAuNSkge1xuICAgICAgICB3YXJuaW5ncy5wdXNoKHtcbiAgICAgICAgICB0eXBlOiAnREFUQV9RVUFMSVRZJyxcbiAgICAgICAgICB0YWJsZU5hbWU6IERPQ1RPUl9CQVNJQ19JTkZPX1RBQkxFLFxuICAgICAgICAgIHJlY29yZElkOiBiYXNpY0luZm8uZG9jdG9ySWQsXG4gICAgICAgICAgZmllbGQ6ICdyYXRpbmcnLFxuICAgICAgICAgIG1lc3NhZ2U6IGBEb2N0b3IgcmF0aW5nICgke2Jhc2ljSW5mby5yYXRpbmd9KSBkaWZmZXJzIHNpZ25pZmljYW50bHkgZnJvbSBhdmVyYWdlIHJldmlldyByYXRpbmcgKCR7YXZnUmV2aWV3UmF0aW5nLnRvRml4ZWQoMil9KWAsXG4gICAgICAgICAgcmVjb21tZW5kYXRpb246ICdDb25zaWRlciB1cGRhdGluZyBkb2N0b3IgcmF0aW5nIHRvIG1hdGNoIHJldmlldyBhdmVyYWdlJ1xuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBSdWxlOiBBY3RpdmUgZG9jdG9ycyBzaG91bGQgaGF2ZSBhdCBsZWFzdCBvbmUgc2VydmljZVxuICAgIGlmIChiYXNpY0luZm8uaXNBY3RpdmUgJiYgc2VydmljZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICB3YXJuaW5ncy5wdXNoKHtcbiAgICAgICAgdHlwZTogJ0JFU1RfUFJBQ1RJQ0UnLFxuICAgICAgICB0YWJsZU5hbWU6IENPTlNVTFRBVElPTl9TRVJWSUNFU19UQUJMRSxcbiAgICAgICAgcmVjb3JkSWQ6IGJhc2ljSW5mby5kb2N0b3JJZCxcbiAgICAgICAgbWVzc2FnZTogJ0FjdGl2ZSBkb2N0b3IgaGFzIG5vIGNvbnN1bHRhdGlvbiBzZXJ2aWNlcyBkZWZpbmVkJyxcbiAgICAgICAgcmVjb21tZW5kYXRpb246ICdBZGQgYXQgbGVhc3Qgb25lIGNvbnN1bHRhdGlvbiBzZXJ2aWNlIGZvciBhY3RpdmUgZG9jdG9ycydcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIC8vIFJ1bGU6IERvY3RvcnMgd2l0aCBzZXJ2aWNlcyBzaG91bGQgaGF2ZSBhdmFpbGFiaWxpdHlcbiAgICBpZiAoc2VydmljZXMuc29tZShzID0+IHMuaXNFbmFibGVkKSAmJiBhdmFpbGFiaWxpdHkubGVuZ3RoID09PSAwKSB7XG4gICAgICB3YXJuaW5ncy5wdXNoKHtcbiAgICAgICAgdHlwZTogJ0JFU1RfUFJBQ1RJQ0UnLFxuICAgICAgICB0YWJsZU5hbWU6IERPQ1RPUl9BVkFJTEFCSUxJVFlfVEFCTEUsXG4gICAgICAgIHJlY29yZElkOiBiYXNpY0luZm8uZG9jdG9ySWQsXG4gICAgICAgIG1lc3NhZ2U6ICdEb2N0b3IgaGFzIGVuYWJsZWQgc2VydmljZXMgYnV0IG5vIGF2YWlsYWJpbGl0eSBkZWZpbmVkJyxcbiAgICAgICAgcmVjb21tZW5kYXRpb246ICdEZWZpbmUgYXZhaWxhYmlsaXR5IHNjaGVkdWxlIGZvciBkb2N0b3JzIHdpdGggZW5hYmxlZCBzZXJ2aWNlcydcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIC8vIFJ1bGU6IFNlcnZpY2UgcHJpY2VzIHNob3VsZCBiZSByZWFzb25hYmxlXG4gICAgZm9yIChjb25zdCBzZXJ2aWNlIG9mIHNlcnZpY2VzKSB7XG4gICAgICBpZiAoc2VydmljZS5wcmljZVBlckhvdXIgPiAxMDAwMDApIHsgLy8gJDEwMDAgcGVyIGhvdXJcbiAgICAgICAgd2FybmluZ3MucHVzaCh7XG4gICAgICAgICAgdHlwZTogJ0RBVEFfUVVBTElUWScsXG4gICAgICAgICAgdGFibGVOYW1lOiBDT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUsXG4gICAgICAgICAgcmVjb3JkSWQ6IHNlcnZpY2Uuc2VydmljZUlkLFxuICAgICAgICAgIGZpZWxkOiAncHJpY2VQZXJIb3VyJyxcbiAgICAgICAgICBtZXNzYWdlOiBgU2VydmljZSBwcmljZSBzZWVtcyB1bnVzdWFsbHkgaGlnaDogJCR7KHNlcnZpY2UucHJpY2VQZXJIb3VyIC8gMTAwKS50b0ZpeGVkKDIpfSBwZXIgaG91cmAsXG4gICAgICAgICAgcmVjb21tZW5kYXRpb246ICdWZXJpZnkgc2VydmljZSBwcmljaW5nIGlzIGNvcnJlY3QnXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICBpZiAoc2VydmljZS5wcmljZVBlckhvdXIgPT09IDAgJiYgc2VydmljZS5pc0VuYWJsZWQpIHtcbiAgICAgICAgd2FybmluZ3MucHVzaCh7XG4gICAgICAgICAgdHlwZTogJ0JFU1RfUFJBQ1RJQ0UnLFxuICAgICAgICAgIHRhYmxlTmFtZTogQ09OU1VMVEFUSU9OX1NFUlZJQ0VTX1RBQkxFLFxuICAgICAgICAgIHJlY29yZElkOiBzZXJ2aWNlLnNlcnZpY2VJZCxcbiAgICAgICAgICBmaWVsZDogJ3ByaWNlUGVySG91cicsXG4gICAgICAgICAgbWVzc2FnZTogJ0VuYWJsZWQgc2VydmljZSBoYXMgemVybyBwcmljZScsXG4gICAgICAgICAgcmVjb21tZW5kYXRpb246ICdTZXQgYXBwcm9wcmlhdGUgcHJpY2luZyBmb3IgZW5hYmxlZCBzZXJ2aWNlcydcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gUnVsZTogWWVhcnMgb2YgZXhwZXJpZW5jZSBzaG91bGQgYmUgcmVhc29uYWJsZVxuICAgIGlmIChiYXNpY0luZm8ueWVhcnNFeHBlcmllbmNlID4gNjApIHtcbiAgICAgIHdhcm5pbmdzLnB1c2goe1xuICAgICAgICB0eXBlOiAnREFUQV9RVUFMSVRZJyxcbiAgICAgICAgdGFibGVOYW1lOiBET0NUT1JfQkFTSUNfSU5GT19UQUJMRSxcbiAgICAgICAgcmVjb3JkSWQ6IGJhc2ljSW5mby5kb2N0b3JJZCxcbiAgICAgICAgZmllbGQ6ICd5ZWFyc0V4cGVyaWVuY2UnLFxuICAgICAgICBtZXNzYWdlOiBgWWVhcnMgb2YgZXhwZXJpZW5jZSBzZWVtcyB1bnVzdWFsbHkgaGlnaDogJHtiYXNpY0luZm8ueWVhcnNFeHBlcmllbmNlfWAsXG4gICAgICAgIHJlY29tbWVuZGF0aW9uOiAnVmVyaWZ5IHllYXJzIG9mIGV4cGVyaWVuY2UgaXMgY29ycmVjdCdcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgLy8gREFUQSBRVUFMSVRZIFZBTElEQVRJT05TXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuICAvKipcbiAgICogVmFsaWRhdGVzIGRhdGEgcXVhbGl0eSBhY3Jvc3MgZG9jdG9yIGRhdGFcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgdmFsaWRhdGVEYXRhUXVhbGl0eShcbiAgICBiYXNpY0luZm86IERvY3RvckJhc2ljSW5mbyxcbiAgICBwcm9maWxlOiBEb2N0b3JQcm9maWxlIHwgbnVsbCxcbiAgICBzZXJ2aWNlczogQ29uc3VsdGF0aW9uU2VydmljZVtdLFxuICAgIGF2YWlsYWJpbGl0eTogRG9jdG9yQXZhaWxhYmlsaXR5W10sXG4gICAgd2FybmluZ3M6IENvbnNpc3RlbmN5V2FybmluZ1tdXG4gICk6IFByb21pc2U8dm9pZD4ge1xuICAgIFxuICAgIC8vIENoZWNrIGZvciBtaXNzaW5nIHByb2ZpbGUgZGF0YVxuICAgIGlmICghcHJvZmlsZSAmJiBiYXNpY0luZm8uaXNBY3RpdmUpIHtcbiAgICAgIHdhcm5pbmdzLnB1c2goe1xuICAgICAgICB0eXBlOiAnREFUQV9RVUFMSVRZJyxcbiAgICAgICAgdGFibGVOYW1lOiBET0NUT1JfUFJPRklMRV9UQUJMRSxcbiAgICAgICAgcmVjb3JkSWQ6IGJhc2ljSW5mby5kb2N0b3JJZCxcbiAgICAgICAgbWVzc2FnZTogJ0FjdGl2ZSBkb2N0b3IgbWlzc2luZyBkZXRhaWxlZCBwcm9maWxlIGluZm9ybWF0aW9uJyxcbiAgICAgICAgcmVjb21tZW5kYXRpb246ICdBZGQgcHJvZmlsZSBpbmZvcm1hdGlvbiBmb3IgYmV0dGVyIHVzZXIgZXhwZXJpZW5jZSdcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIC8vIENoZWNrIHByb2ZpbGUgY29tcGxldGVuZXNzXG4gICAgaWYgKHByb2ZpbGUpIHtcbiAgICAgIGlmICghcHJvZmlsZS5iaW8gfHwgcHJvZmlsZS5iaW8ubGVuZ3RoIDwgNTApIHtcbiAgICAgICAgd2FybmluZ3MucHVzaCh7XG4gICAgICAgICAgdHlwZTogJ0RBVEFfUVVBTElUWScsXG4gICAgICAgICAgdGFibGVOYW1lOiBET0NUT1JfUFJPRklMRV9UQUJMRSxcbiAgICAgICAgICByZWNvcmRJZDogcHJvZmlsZS5kb2N0b3JJZCxcbiAgICAgICAgICBmaWVsZDogJ2JpbycsXG4gICAgICAgICAgbWVzc2FnZTogJ0RvY3RvciBiaW8gaXMgdG9vIHNob3J0IG9yIG1pc3NpbmcnLFxuICAgICAgICAgIHJlY29tbWVuZGF0aW9uOiAnQWRkIGNvbXByZWhlbnNpdmUgYmlvIChhdCBsZWFzdCA1MCBjaGFyYWN0ZXJzKSdcbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIGlmIChwcm9maWxlLnNwZWNpYWx0aWVzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICB3YXJuaW5ncy5wdXNoKHtcbiAgICAgICAgICB0eXBlOiAnREFUQV9RVUFMSVRZJyxcbiAgICAgICAgICB0YWJsZU5hbWU6IERPQ1RPUl9QUk9GSUxFX1RBQkxFLFxuICAgICAgICAgIHJlY29yZElkOiBwcm9maWxlLmRvY3RvcklkLFxuICAgICAgICAgIGZpZWxkOiAnc3BlY2lhbHRpZXMnLFxuICAgICAgICAgIG1lc3NhZ2U6ICdEb2N0b3IgaGFzIG5vIHNwZWNpYWx0aWVzIGRlZmluZWQnLFxuICAgICAgICAgIHJlY29tbWVuZGF0aW9uOiAnQWRkIGF0IGxlYXN0IG9uZSBzcGVjaWFsdHknXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBmb3IgZHVwbGljYXRlIHJldmlld3NcbiAgICAgIGNvbnN0IHJldmlld2VyTmFtZXMgPSBwcm9maWxlLnJldmlld3MubWFwKHIgPT4gci5yZXZpZXdlck5hbWUudG9Mb3dlckNhc2UoKSk7XG4gICAgICBjb25zdCBkdXBsaWNhdGVSZXZpZXdlcnMgPSByZXZpZXdlck5hbWVzLmZpbHRlcigobmFtZSwgaW5kZXgpID0+IHJldmlld2VyTmFtZXMuaW5kZXhPZihuYW1lKSAhPT0gaW5kZXgpO1xuICAgICAgXG4gICAgICBpZiAoZHVwbGljYXRlUmV2aWV3ZXJzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgd2FybmluZ3MucHVzaCh7XG4gICAgICAgICAgdHlwZTogJ0RBVEFfUVVBTElUWScsXG4gICAgICAgICAgdGFibGVOYW1lOiBET0NUT1JfUFJPRklMRV9UQUJMRSxcbiAgICAgICAgICByZWNvcmRJZDogcHJvZmlsZS5kb2N0b3JJZCxcbiAgICAgICAgICBmaWVsZDogJ3Jldmlld3MnLFxuICAgICAgICAgIG1lc3NhZ2U6IGBEdXBsaWNhdGUgcmV2aWV3ZXJzIGZvdW5kOiAke2R1cGxpY2F0ZVJldmlld2Vycy5qb2luKCcsICcpfWAsXG4gICAgICAgICAgcmVjb21tZW5kYXRpb246ICdSZW1vdmUgb3IgY29uc29saWRhdGUgZHVwbGljYXRlIHJldmlld3MnXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIENoZWNrIGZvciBpbWFnZSBwYXRoIGNvbnNpc3RlbmN5XG4gICAgaWYgKHByb2ZpbGUgJiYgcHJvZmlsZS5wcm9maWxlSW1hZ2VQYXRoICE9PSBiYXNpY0luZm8uaW1hZ2VQYXRoKSB7XG4gICAgICB3YXJuaW5ncy5wdXNoKHtcbiAgICAgICAgdHlwZTogJ0RBVEFfUVVBTElUWScsXG4gICAgICAgIHRhYmxlTmFtZTogRE9DVE9SX1BST0ZJTEVfVEFCTEUsXG4gICAgICAgIHJlY29yZElkOiBwcm9maWxlLmRvY3RvcklkLFxuICAgICAgICBmaWVsZDogJ3Byb2ZpbGVJbWFnZVBhdGgnLFxuICAgICAgICBtZXNzYWdlOiAnUHJvZmlsZSBpbWFnZSBwYXRoIGRpZmZlcnMgZnJvbSBiYXNpYyBpbmZvIGltYWdlIHBhdGgnLFxuICAgICAgICByZWNvbW1lbmRhdGlvbjogJ0Vuc3VyZSBpbWFnZSBwYXRocyBhcmUgY29uc2lzdGVudCBvciBpbnRlbnRpb25hbGx5IGRpZmZlcmVudCdcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgLy8gU1lTVEVNLVdJREUgVkFMSURBVElPTlNcbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZXMgc3lzdGVtLXdpZGUgY29uc2lzdGVuY3kgaXNzdWVzXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIHZhbGlkYXRlU3lzdGVtV2lkZUNvbnNpc3RlbmN5KCk6IFByb21pc2U8e1xuICAgIHZpb2xhdGlvbnM6IENvbnNpc3RlbmN5VmlvbGF0aW9uW107XG4gICAgd2FybmluZ3M6IENvbnNpc3RlbmN5V2FybmluZ1tdO1xuICB9PiB7XG4gICAgY29uc3QgdmlvbGF0aW9uczogQ29uc2lzdGVuY3lWaW9sYXRpb25bXSA9IFtdO1xuICAgIGNvbnN0IHdhcm5pbmdzOiBDb25zaXN0ZW5jeVdhcm5pbmdbXSA9IFtdO1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIENoZWNrIGZvciBvcnBoYW5lZCBwcm9maWxlc1xuICAgICAgY29uc3Qgb3JwaGFuZWRQcm9maWxlcyA9IGF3YWl0IHRoaXMuZmluZE9ycGhhbmVkUHJvZmlsZXMoKTtcbiAgICAgIGZvciAoY29uc3QgcHJvZmlsZSBvZiBvcnBoYW5lZFByb2ZpbGVzKSB7XG4gICAgICAgIHZpb2xhdGlvbnMucHVzaCh7XG4gICAgICAgICAgdHlwZTogJ1JFRkVSRU5USUFMX0lOVEVHUklUWScsXG4gICAgICAgICAgc2V2ZXJpdHk6ICdISUdIJyxcbiAgICAgICAgICB0YWJsZU5hbWU6IERPQ1RPUl9QUk9GSUxFX1RBQkxFLFxuICAgICAgICAgIHJlY29yZElkOiBwcm9maWxlLmRvY3RvcklkLFxuICAgICAgICAgIG1lc3NhZ2U6ICdQcm9maWxlIGV4aXN0cyB3aXRob3V0IGNvcnJlc3BvbmRpbmcgYmFzaWMgaW5mbyByZWNvcmQnXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBmb3Igb3JwaGFuZWQgc2VydmljZXNcbiAgICAgIGNvbnN0IG9ycGhhbmVkU2VydmljZXMgPSBhd2FpdCB0aGlzLmZpbmRPcnBoYW5lZFNlcnZpY2VzKCk7XG4gICAgICBmb3IgKGNvbnN0IHNlcnZpY2Ugb2Ygb3JwaGFuZWRTZXJ2aWNlcykge1xuICAgICAgICB2aW9sYXRpb25zLnB1c2goe1xuICAgICAgICAgIHR5cGU6ICdSRUZFUkVOVElBTF9JTlRFR1JJVFknLFxuICAgICAgICAgIHNldmVyaXR5OiAnSElHSCcsXG4gICAgICAgICAgdGFibGVOYW1lOiBDT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUsXG4gICAgICAgICAgcmVjb3JkSWQ6IHNlcnZpY2Uuc2VydmljZUlkLFxuICAgICAgICAgIG1lc3NhZ2U6ICdTZXJ2aWNlIGV4aXN0cyB3aXRob3V0IGNvcnJlc3BvbmRpbmcgYmFzaWMgaW5mbyByZWNvcmQnXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBmb3Igb3JwaGFuZWQgYXZhaWxhYmlsaXR5XG4gICAgICBjb25zdCBvcnBoYW5lZEF2YWlsYWJpbGl0eSA9IGF3YWl0IHRoaXMuZmluZE9ycGhhbmVkQXZhaWxhYmlsaXR5KCk7XG4gICAgICBmb3IgKGNvbnN0IGF2YWlsYWJpbGl0eSBvZiBvcnBoYW5lZEF2YWlsYWJpbGl0eSkge1xuICAgICAgICB2aW9sYXRpb25zLnB1c2goe1xuICAgICAgICAgIHR5cGU6ICdSRUZFUkVOVElBTF9JTlRFR1JJVFknLFxuICAgICAgICAgIHNldmVyaXR5OiAnSElHSCcsXG4gICAgICAgICAgdGFibGVOYW1lOiBET0NUT1JfQVZBSUxBQklMSVRZX1RBQkxFLFxuICAgICAgICAgIHJlY29yZElkOiBhdmFpbGFiaWxpdHkuYXZhaWxhYmlsaXR5SWQsXG4gICAgICAgICAgbWVzc2FnZTogJ0F2YWlsYWJpbGl0eSBleGlzdHMgd2l0aG91dCBjb3JyZXNwb25kaW5nIGJhc2ljIGluZm8gcmVjb3JkJ1xuICAgICAgICB9KTtcbiAgICAgIH1cblxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICB2aW9sYXRpb25zLnB1c2goe1xuICAgICAgICB0eXBlOiAnREFUQV9JTlRFR1JJVFknLFxuICAgICAgICBzZXZlcml0eTogJ0NSSVRJQ0FMJyxcbiAgICAgICAgdGFibGVOYW1lOiAnU1lTVEVNJyxcbiAgICAgICAgcmVjb3JkSWQ6ICdTWVNURU1fVkFMSURBVElPTicsXG4gICAgICAgIG1lc3NhZ2U6IGBGYWlsZWQgdG8gcGVyZm9ybSBzeXN0ZW0td2lkZSB2YWxpZGF0aW9uOiAke2Vycm9yfWBcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIHJldHVybiB7IHZpb2xhdGlvbnMsIHdhcm5pbmdzIH07XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gIC8vIFVUSUxJVFkgTUVUSE9EU1xuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG5cbiAgcHJpdmF0ZSBhc3luYyBnZXREb2N0b3JCYXNpY0luZm8oZG9jdG9ySWQ6IHN0cmluZyk6IFByb21pc2U8RG9jdG9yQmFzaWNJbmZvIHwgbnVsbD4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmRvYy5zZW5kKG5ldyBHZXRDb21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiBET0NUT1JfQkFTSUNfSU5GT19UQUJMRSxcbiAgICAgICAgS2V5OiB7IGRvY3RvcklkIH1cbiAgICAgIH0pKTtcbiAgICAgIHJldHVybiByZXN1bHQuSXRlbSBhcyBEb2N0b3JCYXNpY0luZm8gfHwgbnVsbDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBnZXREb2N0b3JQcm9maWxlKGRvY3RvcklkOiBzdHJpbmcpOiBQcm9taXNlPERvY3RvclByb2ZpbGUgfCBudWxsPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZG9jLnNlbmQobmV3IEdldENvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IERPQ1RPUl9QUk9GSUxFX1RBQkxFLFxuICAgICAgICBLZXk6IHsgZG9jdG9ySWQgfVxuICAgICAgfSkpO1xuICAgICAgcmV0dXJuIHJlc3VsdC5JdGVtIGFzIERvY3RvclByb2ZpbGUgfHwgbnVsbDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBnZXREb2N0b3JTZXJ2aWNlcyhkb2N0b3JJZDogc3RyaW5nKTogUHJvbWlzZTxDb25zdWx0YXRpb25TZXJ2aWNlW10+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgdGhpcy5kb2Muc2VuZChuZXcgUXVlcnlDb21tYW5kKHtcbiAgICAgICAgVGFibGVOYW1lOiBDT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUsXG4gICAgICAgIEluZGV4TmFtZTogXCJkb2N0b3Itc2VydmljZXMtaW5kZXhcIixcbiAgICAgICAgS2V5Q29uZGl0aW9uRXhwcmVzc2lvbjogXCJkb2N0b3JJZCA9IDpkb2N0b3JJZFwiLFxuICAgICAgICBFeHByZXNzaW9uQXR0cmlidXRlVmFsdWVzOiB7IFwiOmRvY3RvcklkXCI6IGRvY3RvcklkIH1cbiAgICAgIH0pKTtcbiAgICAgIHJldHVybiAocmVzdWx0Lkl0ZW1zIHx8IFtdKSBhcyBDb25zdWx0YXRpb25TZXJ2aWNlW107XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIHJldHVybiBbXTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGdldERvY3RvckF2YWlsYWJpbGl0eShkb2N0b3JJZDogc3RyaW5nKTogUHJvbWlzZTxEb2N0b3JBdmFpbGFiaWxpdHlbXT4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmRvYy5zZW5kKG5ldyBRdWVyeUNvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IERPQ1RPUl9BVkFJTEFCSUxJVFlfVEFCTEUsXG4gICAgICAgIEluZGV4TmFtZTogXCJkb2N0b3ItYXZhaWxhYmlsaXR5LWluZGV4XCIsXG4gICAgICAgIEtleUNvbmRpdGlvbkV4cHJlc3Npb246IFwiZG9jdG9ySWQgPSA6ZG9jdG9ySWRcIixcbiAgICAgICAgRXhwcmVzc2lvbkF0dHJpYnV0ZVZhbHVlczogeyBcIjpkb2N0b3JJZFwiOiBkb2N0b3JJZCB9XG4gICAgICB9KSk7XG4gICAgICByZXR1cm4gKHJlc3VsdC5JdGVtcyB8fCBbXSkgYXMgRG9jdG9yQXZhaWxhYmlsaXR5W107XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIHJldHVybiBbXTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGZpbmRPcnBoYW5lZFByb2ZpbGVzKCk6IFByb21pc2U8RG9jdG9yUHJvZmlsZVtdPiB7XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHByb2ZpbGVzUmVzdWx0ID0gYXdhaXQgdGhpcy5kb2Muc2VuZChuZXcgU2NhbkNvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IERPQ1RPUl9QUk9GSUxFX1RBQkxFXG4gICAgICB9KSk7XG4gICAgICBcbiAgICAgIGNvbnN0IHByb2ZpbGVzID0gKHByb2ZpbGVzUmVzdWx0Lkl0ZW1zIHx8IFtdKSBhcyBEb2N0b3JQcm9maWxlW107XG4gICAgICBjb25zdCBvcnBoYW5lZDogRG9jdG9yUHJvZmlsZVtdID0gW107XG5cbiAgICAgIGZvciAoY29uc3QgcHJvZmlsZSBvZiBwcm9maWxlcykge1xuICAgICAgICBjb25zdCBiYXNpY0luZm8gPSBhd2FpdCB0aGlzLmdldERvY3RvckJhc2ljSW5mbyhwcm9maWxlLmRvY3RvcklkKTtcbiAgICAgICAgaWYgKCFiYXNpY0luZm8pIHtcbiAgICAgICAgICBvcnBoYW5lZC5wdXNoKHByb2ZpbGUpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIHJldHVybiBvcnBoYW5lZDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZmluZE9ycGhhbmVkU2VydmljZXMoKTogUHJvbWlzZTxDb25zdWx0YXRpb25TZXJ2aWNlW10+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3Qgc2VydmljZXNSZXN1bHQgPSBhd2FpdCB0aGlzLmRvYy5zZW5kKG5ldyBTY2FuQ29tbWFuZCh7XG4gICAgICAgIFRhYmxlTmFtZTogQ09OU1VMVEFUSU9OX1NFUlZJQ0VTX1RBQkxFXG4gICAgICB9KSk7XG4gICAgICBcbiAgICAgIGNvbnN0IHNlcnZpY2VzID0gKHNlcnZpY2VzUmVzdWx0Lkl0ZW1zIHx8IFtdKSBhcyBDb25zdWx0YXRpb25TZXJ2aWNlW107XG4gICAgICBjb25zdCBvcnBoYW5lZDogQ29uc3VsdGF0aW9uU2VydmljZVtdID0gW107XG5cbiAgICAgIGZvciAoY29uc3Qgc2VydmljZSBvZiBzZXJ2aWNlcykge1xuICAgICAgICBjb25zdCBiYXNpY0luZm8gPSBhd2FpdCB0aGlzLmdldERvY3RvckJhc2ljSW5mbyhzZXJ2aWNlLmRvY3RvcklkKTtcbiAgICAgICAgaWYgKCFiYXNpY0luZm8pIHtcbiAgICAgICAgICBvcnBoYW5lZC5wdXNoKHNlcnZpY2UpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIHJldHVybiBvcnBoYW5lZDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZmluZE9ycGhhbmVkQXZhaWxhYmlsaXR5KCk6IFByb21pc2U8RG9jdG9yQXZhaWxhYmlsaXR5W10+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5UmVzdWx0ID0gYXdhaXQgdGhpcy5kb2Muc2VuZChuZXcgU2NhbkNvbW1hbmQoe1xuICAgICAgICBUYWJsZU5hbWU6IERPQ1RPUl9BVkFJTEFCSUxJVFlfVEFCTEVcbiAgICAgIH0pKTtcbiAgICAgIFxuICAgICAgY29uc3QgYXZhaWxhYmlsaXR5ID0gKGF2YWlsYWJpbGl0eVJlc3VsdC5JdGVtcyB8fCBbXSkgYXMgRG9jdG9yQXZhaWxhYmlsaXR5W107XG4gICAgICBjb25zdCBvcnBoYW5lZDogRG9jdG9yQXZhaWxhYmlsaXR5W10gPSBbXTtcblxuICAgICAgZm9yIChjb25zdCBhdmFpbCBvZiBhdmFpbGFiaWxpdHkpIHtcbiAgICAgICAgY29uc3QgYmFzaWNJbmZvID0gYXdhaXQgdGhpcy5nZXREb2N0b3JCYXNpY0luZm8oYXZhaWwuZG9jdG9ySWQpO1xuICAgICAgICBpZiAoIWJhc2ljSW5mbykge1xuICAgICAgICAgIG9ycGhhbmVkLnB1c2goYXZhaWwpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIHJldHVybiBvcnBoYW5lZDtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cbiAgfVxufSJdfQ==