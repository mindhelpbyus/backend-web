"use strict";
/**
 * Usage Examples for Referential Integrity and Transaction Management
 *
 * This file demonstrates how to use the new data integrity and transaction
 * services for managing doctor data across normalized tables.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.initializeServices = initializeServices;
exports.createCompleteDoctorExample = createCompleteDoctorExample;
exports.validateDeletionExample = validateDeletionExample;
exports.cascadeDeleteExample = cascadeDeleteExample;
exports.validateConsistencyExample = validateConsistencyExample;
exports.updateDoctorWithRollbackExample = updateDoctorWithRollbackExample;
exports.checkDuplicateExample = checkDuplicateExample;
exports.validateSingleDoctorExample = validateSingleDoctorExample;
const index_1 = require("../index");
// Example: Initialize services
function initializeServices(dynamoClient) {
    const integrityService = new index_1.DataIntegrityService(dynamoClient);
    const transactionService = new index_1.TransactionService(dynamoClient);
    const operationsService = new index_1.DoctorOperationsService(dynamoClient);
    const consistencyValidator = new index_1.DataConsistencyValidator(dynamoClient);
    return {
        integrityService,
        transactionService,
        operationsService,
        consistencyValidator
    };
}
// Example: Create a complete doctor atomically
async function createCompleteDoctorExample(operationsService) {
    const doctorRequest = {
        basicInfo: {
            name: "Dr. Sarah Johnson",
            title: "Cardiologist",
            location: "New York, NY",
            rating: 4.8,
            yearsExperience: 15,
            imagePath: "public/images/dr-sarah-johnson.jpg"
        },
        profile: {
            educationalQualification: "MD from Harvard Medical School, Cardiology Fellowship at Mayo Clinic",
            specialties: ["Cardiology", "Interventional Cardiology", "Heart Disease Prevention"],
            bio: "Dr. Sarah Johnson is a board-certified cardiologist with over 15 years of experience in treating cardiovascular diseases. She specializes in interventional cardiology and preventive care, helping patients maintain optimal heart health through comprehensive treatment plans."
        },
        services: [
            {
                type: "video",
                pricePerHour: 15000, // $150.00 in cents
                iconPath: "public/images/video-consultation.svg",
                displayName: "Video Consultation",
                description: "Comprehensive video consultation for cardiac health assessment",
                duration: 30
            },
            {
                type: "in-person",
                pricePerHour: 20000, // $200.00 in cents
                iconPath: "public/images/in-person.svg",
                displayName: "In-Person Consultation",
                description: "Complete cardiac examination and consultation",
                duration: 45
            }
        ],
        availability: {
            availableDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
            workStartTime: "09:00 AM",
            workEndTime: "05:00 PM",
            timezone: "America/New_York",
            isRecurring: true
        }
    };
    try {
        const result = await operationsService.createCompleteDoctor(doctorRequest);
        if (result.success) {
            console.log(`Doctor created successfully with ID: ${result.doctorId}`);
        }
        else {
            console.error("Failed to create doctor:", result.errors);
        }
    }
    catch (error) {
        console.error("Unexpected error:", error);
    }
}
// Example: Validate referential integrity before deletion
async function validateDeletionExample(integrityService, doctorId) {
    try {
        const validationResult = await integrityService.validateDoctorDeletion(doctorId);
        if (validationResult.canDelete) {
            console.log(`Doctor ${doctorId} can be safely deleted`);
        }
        else {
            console.log(`Doctor ${doctorId} has related data in tables:`, validationResult.relatedTables);
            console.log("Related records:", validationResult.relatedRecords);
        }
    }
    catch (error) {
        console.error("Error validating deletion:", error);
    }
}
// Example: Perform cascade delete with transaction support
async function cascadeDeleteExample(operationsService, doctorId) {
    try {
        const result = await operationsService.deleteDoctorWithCascade(doctorId);
        if (result.success) {
            console.log(`Doctor ${doctorId} and all related data deleted successfully`);
        }
        else {
            console.error("Failed to delete doctor:", result.errors);
            // If rollback data is available, we could attempt rollback
            if (result.rollbackData) {
                console.log("Rollback data available for recovery");
            }
        }
    }
    catch (error) {
        console.error("Unexpected error during deletion:", error);
    }
}
// Example: Validate data consistency across all tables
async function validateConsistencyExample(consistencyValidator) {
    try {
        const validationResult = await consistencyValidator.validateAllDoctorData();
        console.log("Consistency Validation Results:");
        console.log(`Total checks: ${validationResult.summary.totalChecks}`);
        console.log(`Passed: ${validationResult.summary.passedChecks}`);
        console.log(`Failed: ${validationResult.summary.failedChecks}`);
        console.log(`Warnings: ${validationResult.summary.warningCount}`);
        if (validationResult.violations.length > 0) {
            console.log("\nViolations found:");
            validationResult.violations.forEach(violation => {
                console.log(`- ${violation.severity}: ${violation.message} (${violation.tableName}:${violation.recordId})`);
            });
        }
        if (validationResult.warnings.length > 0) {
            console.log("\nWarnings:");
            validationResult.warnings.forEach(warning => {
                console.log(`- ${warning.message} (${warning.tableName}:${warning.recordId})`);
                if (warning.recommendation) {
                    console.log(`  Recommendation: ${warning.recommendation}`);
                }
            });
        }
    }
    catch (error) {
        console.error("Error validating consistency:", error);
    }
}
// Example: Update doctor with transaction support and rollback
async function updateDoctorWithRollbackExample(operationsService, doctorId) {
    try {
        const updateRequest = {
            basicInfo: {
                rating: 4.9,
                yearsExperience: 16
            },
            profile: {
                bio: "Updated biography with recent achievements and certifications..."
            }
        };
        const result = await operationsService.updateDoctorAtomic(doctorId, updateRequest);
        if (result.success) {
            console.log(`Doctor ${doctorId} updated successfully`);
        }
        else {
            console.error("Failed to update doctor:", result.errors);
            // If rollback data is available and we want to rollback
            if (result.rollbackData) {
                console.log("Attempting rollback...");
                const rollbackResult = await operationsService.executeRollback(result.rollbackData);
                if (rollbackResult.success) {
                    console.log("Rollback completed successfully");
                }
                else {
                    console.error("Rollback failed:", rollbackResult.errors);
                }
            }
        }
    }
    catch (error) {
        console.error("Unexpected error during update:", error);
    }
}
// Example: Check for duplicate doctors
async function checkDuplicateExample(integrityService) {
    try {
        const isDuplicate = await integrityService.checkDuplicateDoctor("Dr. John Smith", "Boston, MA");
        if (isDuplicate) {
            console.log("Duplicate doctor found - cannot create");
        }
        else {
            console.log("No duplicate found - safe to create");
        }
    }
    catch (error) {
        console.error("Error checking for duplicates:", error);
    }
}
// Example: Validate single doctor consistency
async function validateSingleDoctorExample(consistencyValidator, doctorId) {
    try {
        const result = await consistencyValidator.validateSingleDoctorConsistency(doctorId);
        console.log(`Doctor ${doctorId} Consistency Check:`);
        console.log(`- Basic Info Exists: ${result.basicInfoExists}`);
        console.log(`- Profile Exists: ${result.profileExists}`);
        console.log(`- Services Count: ${result.servicesCount}`);
        console.log(`- Availability Count: ${result.availabilityCount}`);
        if (result.violations.length > 0) {
            console.log("Violations:");
            result.violations.forEach(v => console.log(`  - ${v.message}`));
        }
        if (result.warnings.length > 0) {
            console.log("Warnings:");
            result.warnings.forEach(w => console.log(`  - ${w.message}`));
        }
    }
    catch (error) {
        console.error("Error validating single doctor:", error);
    }
}
//# sourceMappingURL=referential-integrity-usage.js.map