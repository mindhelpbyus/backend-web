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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicmVmZXJlbnRpYWwtaW50ZWdyaXR5LXVzYWdlLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsicmVmZXJlbnRpYWwtaW50ZWdyaXR5LXVzYWdlLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7QUFBQTs7Ozs7R0FLRzs7QUFZSCxnREFZQztBQUdELGtFQXVEQztBQUdELDBEQWdCQztBQUdELG9EQW9CQztBQUdELGdFQStCQztBQUdELDBFQXFDQztBQUdELHNEQWlCQztBQUdELGtFQXlCQztBQW5QRCxvQ0FNa0I7QUFFbEIsK0JBQStCO0FBQy9CLFNBQWdCLGtCQUFrQixDQUFDLFlBQW9DO0lBQ3JFLE1BQU0sZ0JBQWdCLEdBQUcsSUFBSSw0QkFBb0IsQ0FBQyxZQUFZLENBQUMsQ0FBQztJQUNoRSxNQUFNLGtCQUFrQixHQUFHLElBQUksMEJBQWtCLENBQUMsWUFBWSxDQUFDLENBQUM7SUFDaEUsTUFBTSxpQkFBaUIsR0FBRyxJQUFJLCtCQUF1QixDQUFDLFlBQVksQ0FBQyxDQUFDO0lBQ3BFLE1BQU0sb0JBQW9CLEdBQUcsSUFBSSxnQ0FBd0IsQ0FBQyxZQUFZLENBQUMsQ0FBQztJQUV4RSxPQUFPO1FBQ0wsZ0JBQWdCO1FBQ2hCLGtCQUFrQjtRQUNsQixpQkFBaUI7UUFDakIsb0JBQW9CO0tBQ3JCLENBQUM7QUFDSixDQUFDO0FBRUQsK0NBQStDO0FBQ3hDLEtBQUssVUFBVSwyQkFBMkIsQ0FDL0MsaUJBQTBDO0lBRTFDLE1BQU0sYUFBYSxHQUEwQjtRQUMzQyxTQUFTLEVBQUU7WUFDVCxJQUFJLEVBQUUsbUJBQW1CO1lBQ3pCLEtBQUssRUFBRSxjQUFjO1lBQ3JCLFFBQVEsRUFBRSxjQUFjO1lBQ3hCLE1BQU0sRUFBRSxHQUFHO1lBQ1gsZUFBZSxFQUFFLEVBQUU7WUFDbkIsU0FBUyxFQUFFLG9DQUFvQztTQUNoRDtRQUNELE9BQU8sRUFBRTtZQUNQLHdCQUF3QixFQUFFLHNFQUFzRTtZQUNoRyxXQUFXLEVBQUUsQ0FBQyxZQUFZLEVBQUUsMkJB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QyxDQUFDLEVBQUUsQ0FBQyxPQUFPLENBQUMsR0FBRyxDQUFDLE9BQU8sQ0FBQyxDQUFDLE9BQU8sRUFBRSxDQUFDLENBQUMsQ0FBQztRQUNoRSxDQUFDO0lBQ0gsQ0FBQztJQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7UUFDZixPQUFPLENBQUMsS0FBSyxDQUFDLGlDQUFpQyxFQUFFLEtBQUssQ0FBQyxDQUFDO0lBQzFELENBQUM7QUFDSCxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBVc2FnZSBFeGFtcGxlcyBmb3IgUmVmZXJlbnRpYWwgSW50ZWdyaXR5IGFuZCBUcmFuc2FjdGlvbiBNYW5hZ2VtZW50XG4gKiBcbiAqIFRoaXMgZmlsZSBkZW1vbnN0cmF0ZXMgaG93IHRvIHVzZSB0aGUgbmV3IGRhdGEgaW50ZWdyaXR5IGFuZCB0cmFuc2FjdGlvblxuICogc2VydmljZXMgZm9yIG1hbmFnaW5nIGRvY3RvciBkYXRhIGFjcm9zcyBub3JtYWxpemVkIHRhYmxlcy5cbiAqL1xuXG5pbXBvcnQgeyBEeW5hbW9EQkRvY3VtZW50Q2xpZW50IH0gZnJvbSBcIkBhd3Mtc2RrL2xpYi1keW5hbW9kYlwiO1xuaW1wb3J0IHsgXG4gIERhdGFJbnRlZ3JpdHlTZXJ2aWNlLFxuICBUcmFuc2FjdGlvblNlcnZpY2UsXG4gIERvY3Rvck9wZXJhdGlvbnNTZXJ2aWNlLFxuICBEYXRhQ29uc2lzdGVuY3lWYWxpZGF0b3IsXG4gIERvY3RvckNyZWF0aW9uUmVxdWVzdFxufSBmcm9tIFwiLi4vaW5kZXhcIjtcblxuLy8gRXhhbXBsZTogSW5pdGlhbGl6ZSBzZXJ2aWNlc1xuZXhwb3J0IGZ1bmN0aW9uIGluaXRpYWxpemVTZXJ2aWNlcyhkeW5hbW9DbGllbnQ6IER5bmFtb0RCRG9jdW1lbnRDbGllbnQpIHtcbiAgY29uc3QgaW50ZWdyaXR5U2VydmljZSA9IG5ldyBEYXRhSW50ZWdyaXR5U2VydmljZShkeW5hbW9DbGllbnQpO1xuICBjb25zdCB0cmFuc2FjdGlvblNlcnZpY2UgPSBuZXcgVHJhbnNhY3Rpb25TZXJ2aWNlKGR5bmFtb0NsaWVudCk7XG4gIGNvbnN0IG9wZXJhdGlvbnNTZXJ2aWNlID0gbmV3IERvY3Rvck9wZXJhdGlvbnNTZXJ2aWNlKGR5bmFtb0NsaWVudCk7XG4gIGNvbnN0IGNvbnNpc3RlbmN5VmFsaWRhdG9yID0gbmV3IERhdGFDb25zaXN0ZW5jeVZhbGlkYXRvcihkeW5hbW9DbGllbnQpO1xuXG4gIHJldHVybiB7XG4gICAgaW50ZWdyaXR5U2VydmljZSxcbiAgICB0cmFuc2FjdGlvblNlcnZpY2UsXG4gICAgb3BlcmF0aW9uc1NlcnZpY2UsXG4gICAgY29uc2lzdGVuY3lWYWxpZGF0b3JcbiAgfTtcbn1cblxuLy8gRXhhbXBsZTogQ3JlYXRlIGEgY29tcGxldGUgZG9jdG9yIGF0b21pY2FsbHlcbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBjcmVhdGVDb21wbGV0ZURvY3RvckV4YW1wbGUoXG4gIG9wZXJhdGlvbnNTZXJ2aWNlOiBEb2N0b3JPcGVyYXRpb25zU2VydmljZVxuKTogUHJvbWlzZTx2b2lkPiB7XG4gIGNvbnN0IGRvY3RvclJlcXVlc3Q6IERvY3RvckNyZWF0aW9uUmVxdWVzdCA9IHtcbiAgICBiYXNpY0luZm86IHtcbiAgICAgIG5hbWU6IFwiRHIuIFNhcmFoIEpvaG5zb25cIixcbiAgICAgIHRpdGxlOiBcIkNhcmRpb2xvZ2lzdFwiLFxuICAgICAgbG9jYXRpb246IFwiTmV3IFlvcmssIE5ZXCIsXG4gICAgICByYXRpbmc6IDQuOCxcbiAgICAgIHllYXJzRXhwZXJpZW5jZTogMTUsXG4gICAgICBpbWFnZVBhdGg6IFwicHVibGljL2ltYWdlcy9kci1zYXJhaC1qb2huc29uLmpwZ1wiXG4gICAgfSxcbiAgICBwcm9maWxlOiB7XG4gICAgICBlZHVjYXRpb25hbFF1YWxpZmljYXRpb246IFwiTUQgZnJvbSBIYXJ2YXJkIE1lZGljYWwgU2Nob29sLCBDYXJkaW9sb2d5IEZlbGxvd3NoaXAgYXQgTWF5byBDbGluaWNcIixcbiAgICAgIHNwZWNpYWx0aWVzOiBbXCJDYXJkaW9sb2d5XCIsIFwiSW50ZXJ2ZW50aW9uYWwgQ2FyZGlvbG9neVwiLCBcIkhlYXJ0IERpc2Vhc2UgUHJldmVudGlvblwiXSxcbiAgICAgIGJpbzogXCJEci4gU2FyYWggSm9obnNvbiBpcyBhIGJvYXJkLWNlcnRpZmllZCBjYXJkaW9sb2dpc3Qgd2l0aCBvdmVyIDE1IHllYXJzIG9mIGV4cGVyaWVuY2UgaW4gdHJlYXRpbmcgY2FyZGlvdmFzY3VsYXIgZGlzZWFzZXMuIFNoZSBzcGVjaWFsaXplcyBpbiBpbnRlcnZlbnRpb25hbCBjYXJkaW9sb2d5IGFuZCBwcmV2ZW50aXZlIGNhcmUsIGhlbHBpbmcgcGF0aWVudHMgbWFpbnRhaW4gb3B0aW1hbCBoZWFydCBoZWFsdGggdGhyb3VnaCBjb21wcmVoZW5zaXZlIHRyZWF0bWVudCBwbGFucy5cIlxuICAgIH0sXG4gICAgc2VydmljZXM6IFtcbiAgICAgIHtcbiAgICAgICAgdHlwZTogXCJ2aWRlb1wiLFxuICAgICAgICBwcmljZVBlckhvdXI6IDE1MDAwLCAvLyAkMTUwLjAwIGluIGNlbnRzXG4gICAgICAgIGljb25QYXRoOiBcInB1YmxpYy9pbWFnZXMvdmlkZW8tY29uc3VsdGF0aW9uLnN2Z1wiLFxuICAgICAgICBkaXNwbGF5TmFtZTogXCJWaWRlbyBDb25zdWx0YXRpb25cIixcbiAgICAgICAgZGVzY3JpcHRpb246IFwiQ29tcHJlaGVuc2l2ZSB2aWRlbyBjb25zdWx0YXRpb24gZm9yIGNhcmRpYWMgaGVhbHRoIGFzc2Vzc21lbnRcIixcbiAgICAgICAgZHVyYXRpb246IDMwXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICB0eXBlOiBcImluLXBlcnNvblwiLFxuICAgICAgICBwcmljZVBlckhvdXI6IDIwMDAwLCAvLyAkMjAwLjAwIGluIGNlbnRzXG4gICAgICAgIGljb25QYXRoOiBcInB1YmxpYy9pbWFnZXMvaW4tcGVyc29uLnN2Z1wiLFxuICAgICAgICBkaXNwbGF5TmFtZTogXCJJbi1QZXJzb24gQ29uc3VsdGF0aW9uXCIsXG4gICAgICAgIGRlc2NyaXB0aW9uOiBcIkNvbXBsZXRlIGNhcmRpYWMgZXhhbWluYXRpb24gYW5kIGNvbnN1bHRhdGlvblwiLFxuICAgICAgICBkdXJhdGlvbjogNDVcbiAgICAgIH1cbiAgICBdLFxuICAgIGF2YWlsYWJpbGl0eToge1xuICAgICAgYXZhaWxhYmxlRGF5czogW1wiTW9uZGF5XCIsIFwiVHVlc2RheVwiLCBcIldlZG5lc2RheVwiLCBcIlRodXJzZGF5XCIsIFwiRnJpZGF5XCJdLFxuICAgICAgd29ya1N0YXJ0VGltZTogXCIwOTowMCBBTVwiLFxuICAgICAgd29ya0VuZFRpbWU6IFwiMDU6MDAgUE1cIixcbiAgICAgIHRpbWV6b25lOiBcIkFtZXJpY2EvTmV3X1lvcmtcIixcbiAgICAgIGlzUmVjdXJyaW5nOiB0cnVlXG4gICAgfVxuICB9O1xuXG4gIHRyeSB7XG4gICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgb3BlcmF0aW9uc1NlcnZpY2UuY3JlYXRlQ29tcGxldGVEb2N0b3IoZG9jdG9yUmVxdWVzdCk7XG4gICAgXG4gICAgaWYgKHJlc3VsdC5zdWNjZXNzKSB7XG4gICAgICBjb25zb2xlLmxvZyhgRG9jdG9yIGNyZWF0ZWQgc3VjY2Vzc2Z1bGx5IHdpdGggSUQ6ICR7cmVzdWx0LmRvY3RvcklkfWApO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zb2xlLmVycm9yKFwiRmFpbGVkIHRvIGNyZWF0ZSBkb2N0b3I6XCIsIHJlc3VsdC5lcnJvcnMpO1xuICAgIH1cbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb25zb2xlLmVycm9yKFwiVW5leHBlY3RlZCBlcnJvcjpcIiwgZXJyb3IpO1xuICB9XG59XG5cbi8vIEV4YW1wbGU6IFZhbGlkYXRlIHJlZmVyZW50aWFsIGludGVncml0eSBiZWZvcmUgZGVsZXRpb25cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiB2YWxpZGF0ZURlbGV0aW9uRXhhbXBsZShcbiAgaW50ZWdyaXR5U2VydmljZTogRGF0YUludGVncml0eVNlcnZpY2UsXG4gIGRvY3RvcklkOiBzdHJpbmdcbik6IFByb21pc2U8dm9pZD4ge1xuICB0cnkge1xuICAgIGNvbnN0IHZhbGlkYXRpb25SZXN1bHQgPSBhd2FpdCBpbnRlZ3JpdHlTZXJ2aWNlLnZhbGlkYXRlRG9jdG9yRGVsZXRpb24oZG9jdG9ySWQpO1xuICAgIFxuICAgIGlmICh2YWxpZGF0aW9uUmVzdWx0LmNhbkRlbGV0ZSkge1xuICAgICAgY29uc29sZS5sb2coYERvY3RvciAke2RvY3RvcklkfSBjYW4gYmUgc2FmZWx5IGRlbGV0ZWRgKTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc29sZS5sb2coYERvY3RvciAke2RvY3RvcklkfSBoYXMgcmVsYXRlZCBkYXRhIGluIHRhYmxlczpgLCB2YWxpZGF0aW9uUmVzdWx0LnJlbGF0ZWRUYWJsZXMpO1xuICAgICAgY29uc29sZS5sb2coXCJSZWxhdGVkIHJlY29yZHM6XCIsIHZhbGlkYXRpb25SZXN1bHQucmVsYXRlZFJlY29yZHMpO1xuICAgIH1cbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb25zb2xlLmVycm9yKFwiRXJyb3IgdmFsaWRhdGluZyBkZWxldGlvbjpcIiwgZXJyb3IpO1xuICB9XG59XG5cbi8vIEV4YW1wbGU6IFBlcmZvcm0gY2FzY2FkZSBkZWxldGUgd2l0aCB0cmFuc2FjdGlvbiBzdXBwb3J0XG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gY2FzY2FkZURlbGV0ZUV4YW1wbGUoXG4gIG9wZXJhdGlvbnNTZXJ2aWNlOiBEb2N0b3JPcGVyYXRpb25zU2VydmljZSxcbiAgZG9jdG9ySWQ6IHN0cmluZ1xuKTogUHJvbWlzZTx2b2lkPiB7XG4gIHRyeSB7XG4gICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgb3BlcmF0aW9uc1NlcnZpY2UuZGVsZXRlRG9jdG9yV2l0aENhc2NhZGUoZG9jdG9ySWQpO1xuICAgIFxuICAgIGlmIChyZXN1bHQuc3VjY2Vzcykge1xuICAgICAgY29uc29sZS5sb2coYERvY3RvciAke2RvY3RvcklkfSBhbmQgYWxsIHJlbGF0ZWQgZGF0YSBkZWxldGVkIHN1Y2Nlc3NmdWxseWApO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zb2xlLmVycm9yKFwiRmFpbGVkIHRvIGRlbGV0ZSBkb2N0b3I6XCIsIHJlc3VsdC5lcnJvcnMpO1xuICAgICAgXG4gICAgICAvLyBJZiByb2xsYmFjayBkYXRhIGlzIGF2YWlsYWJsZSwgd2UgY291bGQgYXR0ZW1wdCByb2xsYmFja1xuICAgICAgaWYgKHJlc3VsdC5yb2xsYmFja0RhdGEpIHtcbiAgICAgICAgY29uc29sZS5sb2coXCJSb2xsYmFjayBkYXRhIGF2YWlsYWJsZSBmb3IgcmVjb3ZlcnlcIik7XG4gICAgICB9XG4gICAgfVxuICB9IGNhdGNoIChlcnJvcikge1xuICAgIGNvbnNvbGUuZXJyb3IoXCJVbmV4cGVjdGVkIGVycm9yIGR1cmluZyBkZWxldGlvbjpcIiwgZXJyb3IpO1xuICB9XG59XG5cbi8vIEV4YW1wbGU6IFZhbGlkYXRlIGRhdGEgY29uc2lzdGVuY3kgYWNyb3NzIGFsbCB0YWJsZXNcbmV4cG9ydCBhc3luYyBmdW5jdGlvbiB2YWxpZGF0ZUNvbnNpc3RlbmN5RXhhbXBsZShcbiAgY29uc2lzdGVuY3lWYWxpZGF0b3I6IERhdGFDb25zaXN0ZW5jeVZhbGlkYXRvclxuKTogUHJvbWlzZTx2b2lkPiB7XG4gIHRyeSB7XG4gICAgY29uc3QgdmFsaWRhdGlvblJlc3VsdCA9IGF3YWl0IGNvbnNpc3RlbmN5VmFsaWRhdG9yLnZhbGlkYXRlQWxsRG9jdG9yRGF0YSgpO1xuICAgIFxuICAgIGNvbnNvbGUubG9nKFwiQ29uc2lzdGVuY3kgVmFsaWRhdGlvbiBSZXN1bHRzOlwiKTtcbiAgICBjb25zb2xlLmxvZyhgVG90YWwgY2hlY2tzOiAke3ZhbGlkYXRpb25SZXN1bHQuc3VtbWFyeS50b3RhbENoZWNrc31gKTtcbiAgICBjb25zb2xlLmxvZyhgUGFzc2VkOiAke3ZhbGlkYXRpb25SZXN1bHQuc3VtbWFyeS5wYXNzZWRDaGVja3N9YCk7XG4gICAgY29uc29sZS5sb2coYEZhaWxlZDogJHt2YWxpZGF0aW9uUmVzdWx0LnN1bW1hcnkuZmFpbGVkQ2hlY2tzfWApO1xuICAgIGNvbnNvbGUubG9nKGBXYXJuaW5nczogJHt2YWxpZGF0aW9uUmVzdWx0LnN1bW1hcnkud2FybmluZ0NvdW50fWApO1xuICAgIFxuICAgIGlmICh2YWxpZGF0aW9uUmVzdWx0LnZpb2xhdGlvbnMubGVuZ3RoID4gMCkge1xuICAgICAgY29uc29sZS5sb2coXCJcXG5WaW9sYXRpb25zIGZvdW5kOlwiKTtcbiAgICAgIHZhbGlkYXRpb25SZXN1bHQudmlvbGF0aW9ucy5mb3JFYWNoKHZpb2xhdGlvbiA9PiB7XG4gICAgICAgIGNvbnNvbGUubG9nKGAtICR7dmlvbGF0aW9uLnNldmVyaXR5fTogJHt2aW9sYXRpb24ubWVzc2FnZX0gKCR7dmlvbGF0aW9uLnRhYmxlTmFtZX06JHt2aW9sYXRpb24ucmVjb3JkSWR9KWApO1xuICAgICAgfSk7XG4gICAgfVxuICAgIFxuICAgIGlmICh2YWxpZGF0aW9uUmVzdWx0Lndhcm5pbmdzLmxlbmd0aCA+IDApIHtcbiAgICAgIGNvbnNvbGUubG9nKFwiXFxuV2FybmluZ3M6XCIpO1xuICAgICAgdmFsaWRhdGlvblJlc3VsdC53YXJuaW5ncy5mb3JFYWNoKHdhcm5pbmcgPT4ge1xuICAgICAgICBjb25zb2xlLmxvZyhgLSAke3dhcm5pbmcubWVzc2FnZX0gKCR7d2FybmluZy50YWJsZU5hbWV9OiR7d2FybmluZy5yZWNvcmRJZH0pYCk7XG4gICAgICAgIGlmICh3YXJuaW5nLnJlY29tbWVuZGF0aW9uKSB7XG4gICAgICAgICAgY29uc29sZS5sb2coYCAgUmVjb21tZW5kYXRpb246ICR7d2FybmluZy5yZWNvbW1lbmRhdGlvbn1gKTtcbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgfVxuICB9IGNhdGNoIChlcnJvcikge1xuICAgIGNvbnNvbGUuZXJyb3IoXCJFcnJvciB2YWxpZGF0aW5nIGNvbnNpc3RlbmN5OlwiLCBlcnJvcik7XG4gIH1cbn1cblxuLy8gRXhhbXBsZTogVXBkYXRlIGRvY3RvciB3aXRoIHRyYW5zYWN0aW9uIHN1cHBvcnQgYW5kIHJvbGxiYWNrXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gdXBkYXRlRG9jdG9yV2l0aFJvbGxiYWNrRXhhbXBsZShcbiAgb3BlcmF0aW9uc1NlcnZpY2U6IERvY3Rvck9wZXJhdGlvbnNTZXJ2aWNlLFxuICBkb2N0b3JJZDogc3RyaW5nXG4pOiBQcm9taXNlPHZvaWQ+IHtcbiAgdHJ5IHtcbiAgICBjb25zdCB1cGRhdGVSZXF1ZXN0ID0ge1xuICAgICAgYmFzaWNJbmZvOiB7XG4gICAgICAgIHJhdGluZzogNC45LFxuICAgICAgICB5ZWFyc0V4cGVyaWVuY2U6IDE2XG4gICAgICB9LFxuICAgICAgcHJvZmlsZToge1xuICAgICAgICBiaW86IFwiVXBkYXRlZCBiaW9ncmFwaHkgd2l0aCByZWNlbnQgYWNoaWV2ZW1lbnRzIGFuZCBjZXJ0aWZpY2F0aW9ucy4uLlwiXG4gICAgICB9XG4gICAgfTtcblxuICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IG9wZXJhdGlvbnNTZXJ2aWNlLnVwZGF0ZURvY3RvckF0b21pYyhkb2N0b3JJZCwgdXBkYXRlUmVxdWVzdCk7XG4gICAgXG4gICAgaWYgKHJlc3VsdC5zdWNjZXNzKSB7XG4gICAgICBjb25zb2xlLmxvZyhgRG9jdG9yICR7ZG9jdG9ySWR9IHVwZGF0ZWQgc3VjY2Vzc2Z1bGx5YCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoXCJGYWlsZWQgdG8gdXBkYXRlIGRvY3RvcjpcIiwgcmVzdWx0LmVycm9ycyk7XG4gICAgICBcbiAgICAgIC8vIElmIHJvbGxiYWNrIGRhdGEgaXMgYXZhaWxhYmxlIGFuZCB3ZSB3YW50IHRvIHJvbGxiYWNrXG4gICAgICBpZiAocmVzdWx0LnJvbGxiYWNrRGF0YSkge1xuICAgICAgICBjb25zb2xlLmxvZyhcIkF0dGVtcHRpbmcgcm9sbGJhY2suLi5cIik7XG4gICAgICAgIGNvbnN0IHJvbGxiYWNrUmVzdWx0ID0gYXdhaXQgb3BlcmF0aW9uc1NlcnZpY2UuZXhlY3V0ZVJvbGxiYWNrKHJlc3VsdC5yb2xsYmFja0RhdGEpO1xuICAgICAgICBcbiAgICAgICAgaWYgKHJvbGxiYWNrUmVzdWx0LnN1Y2Nlc3MpIHtcbiAgICAgICAgICBjb25zb2xlLmxvZyhcIlJvbGxiYWNrIGNvbXBsZXRlZCBzdWNjZXNzZnVsbHlcIik7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgY29uc29sZS5lcnJvcihcIlJvbGxiYWNrIGZhaWxlZDpcIiwgcm9sbGJhY2tSZXN1bHQuZXJyb3JzKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb25zb2xlLmVycm9yKFwiVW5leHBlY3RlZCBlcnJvciBkdXJpbmcgdXBkYXRlOlwiLCBlcnJvcik7XG4gIH1cbn1cblxuLy8gRXhhbXBsZTogQ2hlY2sgZm9yIGR1cGxpY2F0ZSBkb2N0b3JzXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gY2hlY2tEdXBsaWNhdGVFeGFtcGxlKFxuICBpbnRlZ3JpdHlTZXJ2aWNlOiBEYXRhSW50ZWdyaXR5U2VydmljZVxuKTogUHJvbWlzZTx2b2lkPiB7XG4gIHRyeSB7XG4gICAgY29uc3QgaXNEdXBsaWNhdGUgPSBhd2FpdCBpbnRlZ3JpdHlTZXJ2aWNlLmNoZWNrRHVwbGljYXRlRG9jdG9yKFxuICAgICAgXCJEci4gSm9obiBTbWl0aFwiLFxuICAgICAgXCJCb3N0b24sIE1BXCJcbiAgICApO1xuICAgIFxuICAgIGlmIChpc0R1cGxpY2F0ZSkge1xuICAgICAgY29uc29sZS5sb2coXCJEdXBsaWNhdGUgZG9jdG9yIGZvdW5kIC0gY2Fubm90IGNyZWF0ZVwiKTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc29sZS5sb2coXCJObyBkdXBsaWNhdGUgZm91bmQgLSBzYWZlIHRvIGNyZWF0ZVwiKTtcbiAgICB9XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgY29uc29sZS5lcnJvcihcIkVycm9yIGNoZWNraW5nIGZvciBkdXBsaWNhdGVzOlwiLCBlcnJvcik7XG4gIH1cbn1cblxuLy8gRXhhbXBsZTogVmFsaWRhdGUgc2luZ2xlIGRvY3RvciBjb25zaXN0ZW5jeVxuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIHZhbGlkYXRlU2luZ2xlRG9jdG9yRXhhbXBsZShcbiAgY29uc2lzdGVuY3lWYWxpZGF0b3I6IERhdGFDb25zaXN0ZW5jeVZhbGlkYXRvcixcbiAgZG9jdG9ySWQ6IHN0cmluZ1xuKTogUHJvbWlzZTx2b2lkPiB7XG4gIHRyeSB7XG4gICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgY29uc2lzdGVuY3lWYWxpZGF0b3IudmFsaWRhdGVTaW5nbGVEb2N0b3JDb25zaXN0ZW5jeShkb2N0b3JJZCk7XG4gICAgXG4gICAgY29uc29sZS5sb2coYERvY3RvciAke2RvY3RvcklkfSBDb25zaXN0ZW5jeSBDaGVjazpgKTtcbiAgICBjb25zb2xlLmxvZyhgLSBCYXNpYyBJbmZvIEV4aXN0czogJHtyZXN1bHQuYmFzaWNJbmZvRXhpc3RzfWApO1xuICAgIGNvbnNvbGUubG9nKGAtIFByb2ZpbGUgRXhpc3RzOiAke3Jlc3VsdC5wcm9maWxlRXhpc3RzfWApO1xuICAgIGNvbnNvbGUubG9nKGAtIFNlcnZpY2VzIENvdW50OiAke3Jlc3VsdC5zZXJ2aWNlc0NvdW50fWApO1xuICAgIGNvbnNvbGUubG9nKGAtIEF2YWlsYWJpbGl0eSBDb3VudDogJHtyZXN1bHQuYXZhaWxhYmlsaXR5Q291bnR9YCk7XG4gICAgXG4gICAgaWYgKHJlc3VsdC52aW9sYXRpb25zLmxlbmd0aCA+IDApIHtcbiAgICAgIGNvbnNvbGUubG9nKFwiVmlvbGF0aW9uczpcIik7XG4gICAgICByZXN1bHQudmlvbGF0aW9ucy5mb3JFYWNoKHYgPT4gY29uc29sZS5sb2coYCAgLSAke3YubWVzc2FnZX1gKSk7XG4gICAgfVxuICAgIFxuICAgIGlmIChyZXN1bHQud2FybmluZ3MubGVuZ3RoID4gMCkge1xuICAgICAgY29uc29sZS5sb2coXCJXYXJuaW5nczpcIik7XG4gICAgICByZXN1bHQud2FybmluZ3MuZm9yRWFjaCh3ID0+IGNvbnNvbGUubG9nKGAgIC0gJHt3Lm1lc3NhZ2V9YCkpO1xuICAgIH1cbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb25zb2xlLmVycm9yKFwiRXJyb3IgdmFsaWRhdGluZyBzaW5nbGUgZG9jdG9yOlwiLCBlcnJvcik7XG4gIH1cbn0iXX0=