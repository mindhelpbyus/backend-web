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
//# sourceMappingURL=data-consistency-validator.js.map