"use strict";
/**
 * Doctor Operations Service
 *
 * This service provides high-level operations for complete doctor management,
 * integrating data integrity validation and transaction management.
 * It serves as the main interface for atomic doctor operations.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DoctorOperationsService = void 0;
const data_integrity_service_1 = require("./data-integrity-service");
const transaction_service_1 = require("./transaction-service");
const logger_1 = require("./logger");
const logger = (0, logger_1.createLogger)('doctor-operations-service');
class DoctorOperationsService {
    constructor(dynamoClient) {
        this.doc = dynamoClient;
        this.integrityService = new data_integrity_service_1.DataIntegrityService(dynamoClient);
        this.transactionService = new transaction_service_1.TransactionService(dynamoClient);
    }
    // ============================================================================
    // COMPLETE DOCTOR OPERATIONS
    // ============================================================================
    /**
     * Creates a complete doctor profile with full validation and transaction support
     */
    async createCompleteDoctor(request) {
        const operationId = `create_doctor_${Date.now()}`;
        try {
            logger.info('Starting complete doctor creation', {
                operationId,
                doctorName: request.basicInfo.name,
                location: request.basicInfo.location
            });
            // Step 1: Pre-validation
            const preValidationResult = await this.preValidateCreation(request);
            if (!preValidationResult.isValid) {
                logger.warn('Pre-validation failed for doctor creation', {
                    operationId,
                    errors: preValidationResult.errors
                });
                return {
                    success: false,
                    operationId,
                    errors: preValidationResult.errors
                };
            }
            // Step 2: Check for duplicates
            const duplicateCheck = await this.integrityService.checkDuplicateDoctor(request.basicInfo.name, request.basicInfo.location);
            if (duplicateCheck) {
                logger.warn('Duplicate doctor creation attempt', {
                    operationId,
                    name: request.basicInfo.name,
                    location: request.basicInfo.location
                });
                return {
                    success: false,
                    operationId,
                    errors: [`Doctor "${request.basicInfo.name}" already exists in "${request.basicInfo.location}"`]
                };
            }
            // Step 3: Transform request to complete doctor profile
            const completeDoctorProfile = this.transformRequestToProfile(request);
            // Step 4: Create rollback data (empty for creation)
            const rollbackData = await this.transactionService.createRollbackData(completeDoctorProfile.doctorId, 'CREATE');
            // Step 5: Execute atomic creation
            const creationResult = await this.transactionService.createCompleteDoctor(completeDoctorProfile);
            if (!creationResult.success) {
                logger.error('Failed to create complete doctor', {
                    operationId,
                    errors: creationResult.errors
                });
                return {
                    success: false,
                    operationId,
                    errors: creationResult.errors,
                    rollbackData
                };
            }
            // Step 6: Post-creation validation
            const postValidationResult = await this.integrityService.validateDataConsistency(creationResult.doctorId);
            if (!postValidationResult.isValid) {
                logger.warn('Post-creation validation failed', {
                    operationId,
                    doctorId: creationResult.doctorId,
                    warnings: postValidationResult.errors
                });
                return {
                    success: true,
                    doctorId: creationResult.doctorId,
                    operationId,
                    warnings: postValidationResult.errors
                };
            }
            logger.info('Complete doctor creation successful', {
                operationId,
                doctorId: creationResult.doctorId
            });
            return {
                success: true,
                doctorId: creationResult.doctorId,
                operationId
            };
        }
        catch (error) {
            logger.error('Unexpected error during doctor creation', {
                operationId,
                error: error.message
            });
            return {
                success: false,
                operationId,
                errors: [`Unexpected error: ${error.message}`]
            };
        }
    }
    /**
     * Updates a doctor atomically across multiple tables with rollback support
     */
    async updateDoctorAtomic(doctorId, updates) {
        const operationId = `update_doctor_${Date.now()}`;
        try {
            logger.info('Starting atomic doctor update', {
                operationId,
                doctorId,
                updateTables: Object.keys(updates)
            });
            // Step 1: Validate doctor exists
            const doctorExists = await this.integrityService.validateDoctorExists(doctorId);
            if (!doctorExists) {
                return {
                    success: false,
                    operationId,
                    errors: [`Doctor with ID ${doctorId} does not exist`]
                };
            }
            // Step 2: Create rollback data before update
            const rollbackData = await this.transactionService.createRollbackData(doctorId, 'UPDATE');
            // Step 3: Validate foreign keys for updates
            const foreignKeyValidation = await this.validateUpdateForeignKeys(doctorId, updates);
            if (!foreignKeyValidation.isValid) {
                return {
                    success: false,
                    operationId,
                    errors: foreignKeyValidation.errors,
                    rollbackData
                };
            }
            // Step 4: Execute atomic update
            const updateResult = await this.transactionService.updateDoctorAtomic(doctorId, updates);
            if (!updateResult.success) {
                logger.error('Failed to update doctor atomically', {
                    operationId,
                    doctorId,
                    errors: updateResult.errors
                });
                return {
                    success: false,
                    operationId,
                    errors: updateResult.errors,
                    rollbackData
                };
            }
            // Step 5: Post-update validation
            const postValidationResult = await this.integrityService.validateDataConsistency(doctorId);
            if (!postValidationResult.isValid) {
                logger.warn('Post-update validation failed', {
                    operationId,
                    doctorId,
                    warnings: postValidationResult.errors
                });
                // Attempt rollback
                const rollbackResult = await this.transactionService.executeRollback(rollbackData);
                if (!rollbackResult.success) {
                    logger.error('Rollback failed after validation failure', {
                        operationId,
                        doctorId,
                        rollbackErrors: rollbackResult.errors
                    });
                }
                return {
                    success: false,
                    operationId,
                    errors: ['Data consistency validation failed after update', ...postValidationResult.errors],
                    rollbackData
                };
            }
            logger.info('Atomic doctor update successful', {
                operationId,
                doctorId,
                affectedTables: updateResult.affectedTables
            });
            return {
                success: true,
                doctorId,
                operationId
            };
        }
        catch (error) {
            logger.error('Unexpected error during doctor update', {
                operationId,
                doctorId,
                error: error.message
            });
            return {
                success: false,
                operationId,
                errors: [`Unexpected error: ${error.message}`]
            };
        }
    }
    /**
     * Deletes a doctor with cascade operations and full validation
     */
    async deleteDoctorWithCascade(doctorId) {
        const operationId = `delete_doctor_${Date.now()}`;
        try {
            logger.info('Starting cascade doctor deletion', {
                operationId,
                doctorId
            });
            // Step 1: Validate doctor exists
            const doctorExists = await this.integrityService.validateDoctorExists(doctorId);
            if (!doctorExists) {
                return {
                    success: false,
                    operationId,
                    errors: [`Doctor with ID ${doctorId} does not exist`]
                };
            }
            // Step 2: Create rollback data before deletion
            const rollbackData = await this.transactionService.createRollbackData(doctorId, 'DELETE');
            // Step 3: Validate referential integrity
            const integrityCheck = await this.integrityService.validateDoctorDeletion(doctorId);
            logger.info('Referential integrity check completed', {
                operationId,
                doctorId,
                canDelete: integrityCheck.canDelete,
                relatedTables: integrityCheck.relatedTables,
                relatedRecordCount: integrityCheck.relatedRecords.length
            });
            // Step 4: Execute cascade delete
            const deleteResult = await this.integrityService.cascadeDeleteDoctor(doctorId);
            if (!deleteResult.success) {
                logger.error('Failed to cascade delete doctor', {
                    operationId,
                    doctorId,
                    errors: deleteResult.errors
                });
                return {
                    success: false,
                    operationId,
                    errors: deleteResult.errors,
                    rollbackData
                };
            }
            logger.info('Cascade doctor deletion successful', {
                operationId,
                doctorId,
                deletedRecords: deleteResult.deletedRecords
            });
            return {
                success: true,
                doctorId,
                operationId
            };
        }
        catch (error) {
            logger.error('Unexpected error during doctor deletion', {
                operationId,
                doctorId,
                error: error.message
            });
            return {
                success: false,
                operationId,
                errors: [`Unexpected error: ${error.message}`]
            };
        }
    }
    // ============================================================================
    // ROLLBACK OPERATIONS
    // ============================================================================
    /**
     * Executes rollback for a failed operation
     */
    async executeRollback(rollbackData) {
        const operationId = `rollback_${Date.now()}`;
        try {
            logger.info('Starting rollback operation', {
                operationId,
                originalOperationId: rollbackData.operationId,
                operationsCount: rollbackData.operations.length
            });
            const rollbackResult = await this.transactionService.executeRollback(rollbackData);
            if (!rollbackResult.success) {
                logger.error('Rollback operation failed', {
                    operationId,
                    originalOperationId: rollbackData.operationId,
                    errors: rollbackResult.errors
                });
                return {
                    success: false,
                    operationId,
                    errors: rollbackResult.errors
                };
            }
            logger.info('Rollback operation successful', {
                operationId,
                originalOperationId: rollbackData.operationId,
                affectedTables: rollbackResult.affectedTables
            });
            return {
                success: true,
                operationId
            };
        }
        catch (error) {
            logger.error('Unexpected error during rollback', {
                operationId,
                error: error.message
            });
            return {
                success: false,
                operationId,
                errors: [`Unexpected error during rollback: ${error.message}`]
            };
        }
    }
    // ============================================================================
    // VALIDATION UTILITIES
    // ============================================================================
    /**
     * Pre-validates doctor creation request
     */
    async preValidateCreation(request) {
        const errors = [];
        // Validate basic info
        if (!request.basicInfo.name || request.basicInfo.name.trim().length === 0) {
            errors.push('Doctor name is required');
        }
        if (!request.basicInfo.title || request.basicInfo.title.trim().length === 0) {
            errors.push('Doctor title is required');
        }
        if (!request.basicInfo.location || request.basicInfo.location.trim().length === 0) {
            errors.push('Doctor location is required');
        }
        if (request.basicInfo.rating < 0 || request.basicInfo.rating > 5) {
            errors.push('Doctor rating must be between 0 and 5');
        }
        if (request.basicInfo.yearsExperience < 0) {
            errors.push('Years of experience cannot be negative');
        }
        // Validate profile if provided
        if (request.profile) {
            if (!request.profile.educationalQualification || request.profile.educationalQualification.trim().length === 0) {
                errors.push('Educational qualification is required when profile is provided');
            }
            if (!request.profile.specialties || request.profile.specialties.length === 0) {
                errors.push('At least one specialty is required when profile is provided');
            }
            if (!request.profile.bio || request.profile.bio.trim().length === 0) {
                errors.push('Bio is required when profile is provided');
            }
        }
        // Validate services if provided
        if (request.services) {
            for (const service of request.services) {
                if (!['video', 'chat', 'phone', 'in-person'].includes(service.type)) {
                    errors.push(`Invalid service type: ${service.type}`);
                }
                if (service.pricePerHour < 0) {
                    errors.push(`Price per hour cannot be negative for service: ${service.type}`);
                }
            }
        }
        // Validate availability if provided
        if (request.availability) {
            if (!request.availability.availableDays || request.availability.availableDays.length === 0) {
                errors.push('Available days are required when availability is provided');
            }
            if (!request.availability.workStartTime || !request.availability.workEndTime) {
                errors.push('Work start and end times are required when availability is provided');
            }
        }
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    /**
     * Validates foreign keys for update operations
     */
    async validateUpdateForeignKeys(doctorId, updates) {
        const errors = [];
        // All updates should reference an existing doctor
        const doctorExists = await this.integrityService.validateDoctorExists(doctorId);
        if (!doctorExists) {
            errors.push(`Doctor with ID ${doctorId} does not exist`);
        }
        return {
            isValid: errors.length === 0,
            errors
        };
    }
    /**
     * Transforms creation request to complete doctor profile
     */
    transformRequestToProfile(request) {
        var _a, _b, _c, _d, _e;
        const now = new Date().toISOString();
        return {
            doctorId: '', // Will be generated by transaction service
            name: request.basicInfo.name,
            title: request.basicInfo.title,
            location: request.basicInfo.location,
            rating: request.basicInfo.rating,
            yearsExperience: request.basicInfo.yearsExperience,
            imagePath: request.basicInfo.imagePath,
            educationalQualification: ((_a = request.profile) === null || _a === void 0 ? void 0 : _a.educationalQualification) || '',
            specialties: ((_b = request.profile) === null || _b === void 0 ? void 0 : _b.specialties) || [],
            bio: ((_c = request.profile) === null || _c === void 0 ? void 0 : _c.bio) || '',
            profileImagePath: ((_d = request.profile) === null || _d === void 0 ? void 0 : _d.profileImagePath) || request.basicInfo.imagePath,
            reviews: [],
            consultationServices: ((_e = request.services) === null || _e === void 0 ? void 0 : _e.map(service => ({
                serviceId: '', // Will be generated
                doctorId: '', // Will be set
                type: service.type,
                pricePerHour: service.pricePerHour,
                isEnabled: true,
                iconPath: service.iconPath,
                displayName: service.displayName,
                description: service.description,
                duration: service.duration,
                createdAt: now
            }))) || [],
            availability: request.availability ? {
                availabilityId: '', // Will be generated
                doctorId: '', // Will be set
                availableDays: request.availability.availableDays,
                workStartTime: request.availability.workStartTime,
                workEndTime: request.availability.workEndTime,
                timeSlots: [],
                timezone: request.availability.timezone,
                isRecurring: request.availability.isRecurring,
                specificDate: request.availability.specificDate,
                createdAt: now
            } : {},
            createdAt: now,
            isActive: true
        };
    }
}
exports.DoctorOperationsService = DoctorOperationsService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZG9jdG9yLW9wZXJhdGlvbnMtc2VydmljZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImRvY3Rvci1vcGVyYXRpb25zLXNlcnZpY2UudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQUFBOzs7Ozs7R0FNRzs7O0FBR0gscUVBQXVHO0FBQ3ZHLCtEQUFtSDtBQVFuSCxxQ0FBd0M7QUFFeEMsTUFBTSxNQUFNLEdBQUcsSUFBQSxxQkFBWSxFQUFDLDJCQUEyQixDQUFDLENBQUM7QUFtRHpELE1BQWEsdUJBQXVCO0lBS2xDLFlBQVksWUFBcUM7UUFDL0MsSUFBSSxDQUFDLEdBQUcsR0FBRyxZQUFhLENBQUM7UUFDekIsSUFBSSxDQUFDLGdCQUFnQixHQUFHLElBQUksNkNBQW9CLENBQUMsWUFBWSxDQUFDLENBQUM7UUFDL0QsSUFBSSxDQUFDLGtCQUFrQixHQUFHLElBQUksd0NBQWtCLENBQUMsWUFBWSxDQUFDLENBQUM7SUFDakUsQ0FBQztJQUVELCtFQUErRTtJQUMvRSw2QkFBNkI7SUFDN0IsK0VBQStFO0lBRS9FOztPQUVHO0lBQ0gsS0FBSyxDQUFDLG9CQUFvQixDQUFDLE9BQThCO1FBQ3ZELE1BQU0sV0FBVyxHQUFHLGlCQUFpQixJQUFJLENBQUMsR0FBRyxFQUFFLEVBQUUsQ0FBQztRQUVsRCxJQUFJLENBQUM7WUFDSCxNQUFNLENBQUMsSUFBSSxDQUFDLG1DQUFtQyxFQUFFO2dCQUMvQyxXQUFXO2dCQUNYLFVBQVUsRUFBRSxPQUFPLENBQUMsU0FBUyxDQUFDLElBQUk7Z0JBQ2xDLFFBQVEsRUFBRSxPQUFPLENBQUMsU0FBUyxDQUFDLFFBQVE7YUFDckMsQ0FBQyxDQUFDO1lBRUgseUJBQXlCO1lBQ3pCLE1BQU0sbUJBQW1CLEdBQUcsTUFBTSxJQUFJLENBQUMsbUJBQW1CLENBQUMsT0FBTyxDQUFDLENBQUM7WUFDcEUsSUFBSSxDQUFDLG1CQUFtQixDQUFDLE9BQU8sRUFBRSxDQUFDO2dCQUNqQyxNQUFNLENBQUMsSUFBSSxDQUFDLDJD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O2dCQUNqRCxhQUFhLEVBQUUsT0FBTyxDQUFDLFlBQVksQ0FBQyxhQUFhO2dCQUNqRCxXQUFXLEVBQUUsT0FBTyxDQUFDLFlBQVksQ0FBQyxXQUFXO2dCQUM3QyxTQUFTLEVBQUUsRUFBRTtnQkFDYixRQUFRLEVBQUUsT0FBTyxDQUFDLFlBQVksQ0FBQyxRQUFRO2dCQUN2QyxXQUFXLEVBQUUsT0FBTyxDQUFDLFlBQVksQ0FBQyxXQUFXO2dCQUM3QyxZQUFZLEVBQUUsT0FBTyxDQUFDLFlBQVksQ0FBQyxZQUFZO2dCQUMvQyxTQUFTLEVBQUUsR0FBRzthQUNmLENBQUMsQ0FBQyxDQUFDLEVBQXdCO1lBQzVCLFNBQVMsRUFBRSxHQUFHO1lBQ2QsUUFBUSxFQUFFLElBQUk7U0FDZixDQUFDO0lBQ0osQ0FBQztDQUNGO0FBNWdCRCwwREE0Z0JDIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBEb2N0b3IgT3BlcmF0aW9ucyBTZXJ2aWNlXG4gKiBcbiAqIFRoaXMgc2VydmljZSBwcm92aWRlcyBoaWdoLWxldmVsIG9wZXJhdGlvbnMgZm9yIGNvbXBsZXRlIGRvY3RvciBtYW5hZ2VtZW50LFxuICogaW50ZWdyYXRpbmcgZGF0YSBpbnRlZ3JpdHkgdmFsaWRhdGlvbiBhbmQgdHJhbnNhY3Rpb24gbWFuYWdlbWVudC5cbiAqIEl0IHNlcnZlcyBhcyB0aGUgbWFpbiBpbnRlcmZhY2UgZm9yIGF0b21pYyBkb2N0b3Igb3BlcmF0aW9ucy5cbiAqL1xuXG5pbXBvcnQgeyBEeW5hbW9EQkRvY3VtZW50Q2xpZW50IH0gZnJvbSBcIkBhd3Mtc2RrL2xpYi1keW5hbW9kYlwiO1xuaW1wb3J0IHsgRGF0YUludGVncml0eVNlcnZpY2UsIFZhbGlkYXRpb25SZXN1bHQsIENhc2NhZGVEZWxldGVSZXN1bHQgfSBmcm9tIFwiLi9kYXRhLWludGVncml0eS1zZXJ2aWNlXCI7XG5pbXBvcnQgeyBUcmFuc2FjdGlvblNlcnZpY2UsIFRyYW5zYWN0aW9uUmVzdWx0LCBBdG9taWNPcGVyYXRpb25SZXN1bHQsIFJvbGxiYWNrRGF0YSB9IGZyb20gXCIuL3RyYW5zYWN0aW9uLXNlcnZpY2VcIjtcbmltcG9ydCB7IFxuICBDb21wbGV0ZURvY3RvclByb2ZpbGUsXG4gIERvY3RvckJhc2ljSW5mbyxcbiAgRG9jdG9yUHJvZmlsZSxcbiAgQ29uc3VsdGF0aW9uU2VydmljZSxcbiAgRG9jdG9yQXZhaWxhYmlsaXR5XG59IGZyb20gXCIuL2RvY3Rvci1zY2hlbWFzXCI7XG5pbXBvcnQgeyBjcmVhdGVMb2dnZXIgfSBmcm9tIFwiLi9sb2dnZXJcIjtcblxuY29uc3QgbG9nZ2VyID0gY3JlYXRlTG9nZ2VyKCdkb2N0b3Itb3BlcmF0aW9ucy1zZXJ2aWNlJyk7XG5cbmV4cG9ydCBpbnRlcmZhY2UgRG9jdG9yT3BlcmF0aW9uUmVzdWx0IHtcbiAgc3VjY2VzczogYm9vbGVhbjtcbiAgZG9jdG9ySWQ/OiBzdHJpbmc7XG4gIG9wZXJhdGlvbklkPzogc3RyaW5nO1xuICBlcnJvcnM/OiBzdHJpbmdbXTtcbiAgd2FybmluZ3M/OiBzdHJpbmdbXTtcbiAgcm9sbGJhY2tEYXRhPzogUm9sbGJhY2tEYXRhO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIERvY3RvckNyZWF0aW9uUmVxdWVzdCB7XG4gIGJhc2ljSW5mbzoge1xuICAgIG5hbWU6IHN0cmluZztcbiAgICB0aXRsZTogc3RyaW5nO1xuICAgIGxvY2F0aW9uOiBzdHJpbmc7XG4gICAgcmF0aW5nOiBudW1iZXI7XG4gICAgeWVhcnNFeHBlcmllbmNlOiBudW1iZXI7XG4gICAgaW1hZ2VQYXRoOiBzdHJpbmc7XG4gIH07XG4gIHByb2ZpbGU/OiB7XG4gICAgZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uOiBzdHJpbmc7XG4gICAgc3BlY2lhbHRpZXM6IHN0cmluZ1tdO1xuICAgIGJpbzogc3RyaW5nO1xuICAgIHByb2ZpbGVJbWFnZVBhdGg/OiBzdHJpbmc7XG4gIH07XG4gIHNlcnZpY2VzPzoge1xuICAgIHR5cGU6ICd2aWRlbycgfCAnY2hhdCcgfCAncGhvbmUnIHwgJ2luLXBlcnNvbic7XG4gICAgcHJpY2VQZXJIb3VyOiBudW1iZXI7XG4gICAgaWNvblBhdGg6IHN0cmluZztcbiAgICBkaXNwbGF5TmFtZTogc3RyaW5nO1xuICAgIGRlc2NyaXB0aW9uPzogc3RyaW5nO1xuICAgIGR1cmF0aW9uPzogbnVtYmVyO1xuICB9W107XG4gIGF2YWlsYWJpbGl0eT86IHtcbiAgICBhdmFpbGFibGVEYXlzOiBzdHJpbmdbXTtcbiAgICB3b3JrU3RhcnRUaW1lOiBzdHJpbmc7XG4gICAgd29ya0VuZFRpbWU6IHN0cmluZztcbiAgICB0aW1lem9uZT86IHN0cmluZztcbiAgICBpc1JlY3VycmluZzogYm9vbGVhbjtcbiAgICBzcGVjaWZpY0RhdGU/OiBzdHJpbmc7XG4gIH07XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgRG9jdG9yVXBkYXRlUmVxdWVzdCB7XG4gIGJhc2ljSW5mbz86IFBhcnRpYWw8RG9jdG9yQmFzaWNJbmZvPjtcbiAgcHJvZmlsZT86IFBhcnRpYWw8RG9jdG9yUHJvZmlsZT47XG4gIHNlcnZpY2VzPzogQ29uc3VsdGF0aW9uU2VydmljZVtdO1xuICBhdmFpbGFiaWxpdHk/OiBEb2N0b3JBdmFpbGFiaWxpdHk7XG59XG5cbmV4cG9ydCBjbGFzcyBEb2N0b3JPcGVyYXRpb25zU2VydmljZSB7XG4gIHByaXZhdGUgaW50ZWdyaXR5U2VydmljZTogRGF0YUludGVncml0eVNlcnZpY2U7XG4gIHByaXZhdGUgdHJhbnNhY3Rpb25TZXJ2aWNlOiBUcmFuc2FjdGlvblNlcnZpY2U7XG4gIHByaXZhdGUgZG9jOiBEeW5hbW9EQkRvY3VtZW50Q2xpZW50O1xuXG4gIGNvbnN0cnVjdG9yKGR5bmFtb0NsaWVudD86IER5bmFtb0RCRG9jdW1lbnRDbGllbnQpIHtcbiAgICB0aGlzLmRvYyA9IGR5bmFtb0NsaWVudCE7XG4gICAgdGhpcy5pbnRlZ3JpdHlTZXJ2aWNlID0gbmV3IERhdGFJbnRlZ3JpdHlTZXJ2aWNlKGR5bmFtb0NsaWVudCk7XG4gICAgdGhpcy50cmFuc2FjdGlvblNlcnZpY2UgPSBuZXcgVHJhbnNhY3Rpb25TZXJ2aWNlKGR5bmFtb0NsaWVudCk7XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gIC8vIENPTVBMRVRFIERPQ1RPUiBPUEVSQVRJT05TXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGNvbXBsZXRlIGRvY3RvciBwcm9maWxlIHdpdGggZnVsbCB2YWxpZGF0aW9uIGFuZCB0cmFuc2FjdGlvbiBzdXBwb3J0XG4gICAqL1xuICBhc3luYyBjcmVhdGVDb21wbGV0ZURvY3RvcihyZXF1ZXN0OiBEb2N0b3JDcmVhdGlvblJlcXVlc3QpOiBQcm9taXNlPERvY3Rvck9wZXJhdGlvblJlc3VsdD4ge1xuICAgIGNvbnN0IG9wZXJhdGlvbklkID0gYGNyZWF0ZV9kb2N0b3JfJHtEYXRlLm5vdygpfWA7XG4gICAgXG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBjb21wbGV0ZSBkb2N0b3IgY3JlYXRpb24nLCB7IFxuICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgZG9jdG9yTmFtZTogcmVxdWVzdC5iYXNpY0luZm8ubmFtZSxcbiAgICAgICAgbG9jYXRpb246IHJlcXVlc3QuYmFzaWNJbmZvLmxvY2F0aW9uXG4gICAgICB9KTtcblxuICAgICAgLy8gU3RlcCAxOiBQcmUtdmFsaWRhdGlvblxuICAgICAgY29uc3QgcHJlVmFsaWRhdGlvblJlc3VsdCA9IGF3YWl0IHRoaXMucHJlVmFsaWRhdGVDcmVhdGlvbihyZXF1ZXN0KTtcbiAgICAgIGlmICghcHJlVmFsaWRhdGlvblJlc3VsdC5pc1ZhbGlkKSB7XG4gICAgICAgIGxvZ2dlci53YXJuKCdQcmUtdmFsaWRhdGlvbiBmYWlsZWQgZm9yIGRvY3RvciBjcmVhdGlvbicsIHtcbiAgICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgICBlcnJvcnM6IHByZVZhbGlkYXRpb25SZXN1bHQuZXJyb3JzXG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgICBlcnJvcnM6IHByZVZhbGlkYXRpb25SZXN1bHQuZXJyb3JzXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIC8vIFN0ZXAgMjogQ2hlY2sgZm9yIGR1cGxpY2F0ZXNcbiAgICAgIGNvbnN0IGR1cGxpY2F0ZUNoZWNrID0gYXdhaXQgdGhpcy5pbnRlZ3JpdHlTZXJ2aWNlLmNoZWNrRHVwbGljYXRlRG9jdG9yKFxuICAgICAgICByZXF1ZXN0LmJhc2ljSW5mby5uYW1lLFxuICAgICAgICByZXF1ZXN0LmJhc2ljSW5mby5sb2NhdGlvblxuICAgICAgKTtcblxuICAgICAgaWYgKGR1cGxpY2F0ZUNoZWNrKSB7XG4gICAgICAgIGxvZ2dlci53YXJuKCdEdXBsaWNhdGUgZG9jdG9yIGNyZWF0aW9uIGF0dGVtcHQnLCB7XG4gICAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgICAgbmFtZTogcmVxdWVzdC5iYXNpY0luZm8ubmFtZSxcbiAgICAgICAgICBsb2NhdGlvbjogcmVxdWVzdC5iYXNpY0luZm8ubG9jYXRpb25cbiAgICAgICAgfSk7XG5cbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgICBlcnJvcnM6IFtgRG9jdG9yIFwiJHtyZXF1ZXN0LmJhc2ljSW5mby5uYW1lfVwiIGFscmVhZHkgZXhpc3RzIGluIFwiJHtyZXF1ZXN0LmJhc2ljSW5mby5sb2NhdGlvbn1cImBdXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIC8vIFN0ZXAgMzogVHJhbnNmb3JtIHJlcXVlc3QgdG8gY29tcGxldGUgZG9jdG9yIHByb2ZpbGVcbiAgICAgIGNvbnN0IGNvbXBsZXRlRG9jdG9yUHJvZmlsZSA9IHRoaXMudHJhbnNmb3JtUmVxdWVzdFRvUHJvZmlsZShyZXF1ZXN0KTtcblxuICAgICAgLy8gU3RlcCA0OiBDcmVhdGUgcm9sbGJhY2sgZGF0YSAoZW1wdHkgZm9yIGNyZWF0aW9uKVxuICAgICAgY29uc3Qgcm9sbGJhY2tEYXRhID0gYXdhaXQgdGhpcy50cmFuc2FjdGlvblNlcnZpY2UuY3JlYXRlUm9sbGJhY2tEYXRhKFxuICAgICAgICBjb21wbGV0ZURvY3RvclByb2ZpbGUuZG9jdG9ySWQsXG4gICAgICAgICdDUkVBVEUnXG4gICAgICApO1xuXG4gICAgICAvLyBTdGVwIDU6IEV4ZWN1dGUgYXRvbWljIGNyZWF0aW9uXG4gICAgICBjb25zdCBjcmVhdGlvblJlc3VsdCA9IGF3YWl0IHRoaXMudHJhbnNhY3Rpb25TZXJ2aWNlLmNyZWF0ZUNvbXBsZXRlRG9jdG9yKGNvbXBsZXRlRG9jdG9yUHJvZmlsZSk7XG5cbiAgICAgIGlmICghY3JlYXRpb25SZXN1bHQuc3VjY2Vzcykge1xuICAgICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBjcmVhdGUgY29tcGxldGUgZG9jdG9yJywge1xuICAgICAgICAgIG9wZXJhdGlvbklkLFxuICAgICAgICAgIGVycm9yczogY3JlYXRpb25SZXN1bHQuZXJyb3JzXG4gICAgICAgIH0pO1xuXG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgICAgZXJyb3JzOiBjcmVhdGlvblJlc3VsdC5lcnJvcnMsXG4gICAgICAgICAgcm9sbGJhY2tEYXRhXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIC8vIFN0ZXAgNjogUG9zdC1jcmVhdGlvbiB2YWxpZGF0aW9uXG4gICAgICBjb25zdCBwb3N0VmFsaWRhdGlvblJlc3VsdCA9IGF3YWl0IHRoaXMuaW50ZWdyaXR5U2VydmljZS52YWxpZGF0ZURhdGFDb25zaXN0ZW5jeShcbiAgICAgICAgY3JlYXRpb25SZXN1bHQuZG9jdG9ySWQhXG4gICAgICApO1xuXG4gICAgICBpZiAoIXBvc3RWYWxpZGF0aW9uUmVzdWx0LmlzVmFsaWQpIHtcbiAgICAgICAgbG9nZ2VyLndhcm4oJ1Bvc3QtY3JlYXRpb24gdmFsaWRhdGlvbiBmYWlsZWQnLCB7XG4gICAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgICAgZG9jdG9ySWQ6IGNyZWF0aW9uUmVzdWx0LmRvY3RvcklkLFxuICAgICAgICAgIHdhcm5pbmdzOiBwb3N0VmFsaWRhdGlvblJlc3VsdC5lcnJvcnNcbiAgICAgICAgfSk7XG5cbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICBzdWNjZXNzOiB0cnVlLFxuICAgICAgICAgIGRvY3RvcklkOiBjcmVhdGlvblJlc3VsdC5kb2N0b3JJZCxcbiAgICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgICB3YXJuaW5nczogcG9zdFZhbGlkYXRpb25SZXN1bHQuZXJyb3JzXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdDb21wbGV0ZSBkb2N0b3IgY3JlYXRpb24gc3VjY2Vzc2Z1bCcsIHtcbiAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgIGRvY3RvcklkOiBjcmVhdGlvblJlc3VsdC5kb2N0b3JJZFxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIGRvY3RvcklkOiBjcmVhdGlvblJlc3VsdC5kb2N0b3JJZCxcbiAgICAgICAgb3BlcmF0aW9uSWRcbiAgICAgIH07XG5cbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ1VuZXhwZWN0ZWQgZXJyb3IgZHVyaW5nIGRvY3RvciBjcmVhdGlvbicsIHtcbiAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgIG9wZXJhdGlvbklkLFxuICAgICAgICBlcnJvcnM6IFtgVW5leHBlY3RlZCBlcnJvcjogJHtlcnJvci5tZXNzYWdlfWBdXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIGEgZG9jdG9yIGF0b21pY2FsbHkgYWNyb3NzIG11bHRpcGxlIHRhYmxlcyB3aXRoIHJvbGxiYWNrIHN1cHBvcnRcbiAgICovXG4gIGFzeW5jIHVwZGF0ZURvY3RvckF0b21pYyhkb2N0b3JJZDogc3RyaW5nLCB1cGRhdGVzOiBEb2N0b3JVcGRhdGVSZXF1ZXN0KTogUHJvbWlzZTxEb2N0b3JPcGVyYXRpb25SZXN1bHQ+IHtcbiAgICBjb25zdCBvcGVyYXRpb25JZCA9IGB1cGRhdGVfZG9jdG9yXyR7RGF0ZS5ub3coKX1gO1xuXG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBhdG9taWMgZG9jdG9yIHVwZGF0ZScsIHtcbiAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgIGRvY3RvcklkLFxuICAgICAgICB1cGRhdGVUYWJsZXM6IE9iamVjdC5rZXlzKHVwZGF0ZXMpXG4gICAgICB9KTtcblxuICAgICAgLy8gU3RlcCAxOiBWYWxpZGF0ZSBkb2N0b3IgZXhpc3RzXG4gICAgICBjb25zdCBkb2N0b3JFeGlzdHMgPSBhd2FpdCB0aGlzLmludGVncml0eVNlcnZpY2UudmFsaWRhdGVEb2N0b3JFeGlzdHMoZG9jdG9ySWQpO1xuICAgICAgaWYgKCFkb2N0b3JFeGlzdHMpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgICBlcnJvcnM6IFtgRG9jdG9yIHdpdGggSUQgJHtkb2N0b3JJZH0gZG9lcyBub3QgZXhpc3RgXVxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICAvLyBTdGVwIDI6IENyZWF0ZSByb2xsYmFjayBkYXRhIGJlZm9yZSB1cGRhdGVcbiAgICAgIGNvbnN0IHJvbGxiYWNrRGF0YSA9IGF3YWl0IHRoaXMudHJhbnNhY3Rpb25TZXJ2aWNlLmNyZWF0ZVJvbGxiYWNrRGF0YShkb2N0b3JJZCwgJ1VQREFURScpO1xuXG4gICAgICAvLyBTdGVwIDM6IFZhbGlkYXRlIGZvcmVpZ24ga2V5cyBmb3IgdXBkYXRlc1xuICAgICAgY29uc3QgZm9yZWlnbktleVZhbGlkYXRpb24gPSBhd2FpdCB0aGlzLnZhbGlkYXRlVXBkYXRlRm9yZWlnbktleXMoZG9jdG9ySWQsIHVwZGF0ZXMpO1xuICAgICAgaWYgKCFmb3JlaWduS2V5VmFsaWRhdGlvbi5pc1ZhbGlkKSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgICAgZXJyb3JzOiBmb3JlaWduS2V5VmFsaWRhdGlvbi5lcnJvcnMsXG4gICAgICAgICAgcm9sbGJhY2tEYXRhXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIC8vIFN0ZXAgNDogRXhlY3V0ZSBhdG9taWMgdXBkYXRlXG4gICAgICBjb25zdCB1cGRhdGVSZXN1bHQgPSBhd2FpdCB0aGlzLnRyYW5zYWN0aW9uU2VydmljZS51cGRhdGVEb2N0b3JBdG9taWMoZG9jdG9ySWQsIHVwZGF0ZXMpO1xuXG4gICAgICBpZiAoIXVwZGF0ZVJlc3VsdC5zdWNjZXNzKSB7XG4gICAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIHVwZGF0ZSBkb2N0b3IgYXRvbWljYWxseScsIHtcbiAgICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgICBlcnJvcnM6IHVwZGF0ZVJlc3VsdC5lcnJvcnNcbiAgICAgICAgfSk7XG5cbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgICBlcnJvcnM6IHVwZGF0ZVJlc3VsdC5lcnJvcnMsXG4gICAgICAgICAgcm9sbGJhY2tEYXRhXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIC8vIFN0ZXAgNTogUG9zdC11cGRhdGUgdmFsaWRhdGlvblxuICAgICAgY29uc3QgcG9zdFZhbGlkYXRpb25SZXN1bHQgPSBhd2FpdCB0aGlzLmludGVncml0eVNlcnZpY2UudmFsaWRhdGVEYXRhQ29uc2lzdGVuY3koZG9jdG9ySWQpO1xuXG4gICAgICBpZiAoIXBvc3RWYWxpZGF0aW9uUmVzdWx0LmlzVmFsaWQpIHtcbiAgICAgICAgbG9nZ2VyLndhcm4oJ1Bvc3QtdXBkYXRlIHZhbGlkYXRpb24gZmFpbGVkJywge1xuICAgICAgICAgIG9wZXJhdGlvbklkLFxuICAgICAgICAgIGRvY3RvcklkLFxuICAgICAgICAgIHdhcm5pbmdzOiBwb3N0VmFsaWRhdGlvblJlc3VsdC5lcnJvcnNcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gQXR0ZW1wdCByb2xsYmFja1xuICAgICAgICBjb25zdCByb2xsYmFja1Jlc3VsdCA9IGF3YWl0IHRoaXMudHJhbnNhY3Rpb25TZXJ2aWNlLmV4ZWN1dGVSb2xsYmFjayhyb2xsYmFja0RhdGEpO1xuICAgICAgICBpZiAoIXJvbGxiYWNrUmVzdWx0LnN1Y2Nlc3MpIHtcbiAgICAgICAgICBsb2dnZXIuZXJyb3IoJ1JvbGxiYWNrIGZhaWxlZCBhZnRlciB2YWxpZGF0aW9uIGZhaWx1cmUnLCB7XG4gICAgICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgICAgIGRvY3RvcklkLFxuICAgICAgICAgICAgcm9sbGJhY2tFcnJvcnM6IHJvbGxiYWNrUmVzdWx0LmVycm9yc1xuICAgICAgICAgIH0pO1xuICAgICAgICB9XG5cbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgICBlcnJvcnM6IFsnRGF0YSBjb25zaXN0ZW5jeSB2YWxpZGF0aW9uIGZhaWxlZCBhZnRlciB1cGRhdGUnLCAuLi5wb3N0VmFsaWRhdGlvblJlc3VsdC5lcnJvcnNdLFxuICAgICAgICAgIHJvbGxiYWNrRGF0YVxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICBsb2dnZXIuaW5mbygnQXRvbWljIGRvY3RvciB1cGRhdGUgc3VjY2Vzc2Z1bCcsIHtcbiAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgIGRvY3RvcklkLFxuICAgICAgICBhZmZlY3RlZFRhYmxlczogdXBkYXRlUmVzdWx0LmFmZmVjdGVkVGFibGVzXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgIG9wZXJhdGlvbklkXG4gICAgICB9O1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgbG9nZ2VyLmVycm9yKCdVbmV4cGVjdGVkIGVycm9yIGR1cmluZyBkb2N0b3IgdXBkYXRlJywge1xuICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgIG9wZXJhdGlvbklkLFxuICAgICAgICBlcnJvcnM6IFtgVW5leHBlY3RlZCBlcnJvcjogJHtlcnJvci5tZXNzYWdlfWBdXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGVzIGEgZG9jdG9yIHdpdGggY2FzY2FkZSBvcGVyYXRpb25zIGFuZCBmdWxsIHZhbGlkYXRpb25cbiAgICovXG4gIGFzeW5jIGRlbGV0ZURvY3RvcldpdGhDYXNjYWRlKGRvY3RvcklkOiBzdHJpbmcpOiBQcm9taXNlPERvY3Rvck9wZXJhdGlvblJlc3VsdD4ge1xuICAgIGNvbnN0IG9wZXJhdGlvbklkID0gYGRlbGV0ZV9kb2N0b3JfJHtEYXRlLm5vdygpfWA7XG5cbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIGNhc2NhZGUgZG9jdG9yIGRlbGV0aW9uJywge1xuICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgZG9jdG9ySWRcbiAgICAgIH0pO1xuXG4gICAgICAvLyBTdGVwIDE6IFZhbGlkYXRlIGRvY3RvciBleGlzdHNcbiAgICAgIGNvbnN0IGRvY3RvckV4aXN0cyA9IGF3YWl0IHRoaXMuaW50ZWdyaXR5U2VydmljZS52YWxpZGF0ZURvY3RvckV4aXN0cyhkb2N0b3JJZCk7XG4gICAgICBpZiAoIWRvY3RvckV4aXN0cykge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgIG9wZXJhdGlvbklkLFxuICAgICAgICAgIGVycm9yczogW2BEb2N0b3Igd2l0aCBJRCAke2RvY3RvcklkfSBkb2VzIG5vdCBleGlzdGBdXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIC8vIFN0ZXAgMjogQ3JlYXRlIHJvbGxiYWNrIGRhdGEgYmVmb3JlIGRlbGV0aW9uXG4gICAgICBjb25zdCByb2xsYmFja0RhdGEgPSBhd2FpdCB0aGlzLnRyYW5zYWN0aW9uU2VydmljZS5jcmVhdGVSb2xsYmFja0RhdGEoZG9jdG9ySWQsICdERUxFVEUnKTtcblxuICAgICAgLy8gU3RlcCAzOiBWYWxpZGF0ZSByZWZlcmVudGlhbCBpbnRlZ3JpdHlcbiAgICAgIGNvbnN0IGludGVncml0eUNoZWNrID0gYXdhaXQgdGhpcy5pbnRlZ3JpdHlTZXJ2aWNlLnZhbGlkYXRlRG9jdG9yRGVsZXRpb24oZG9jdG9ySWQpO1xuXG4gICAgICBsb2dnZXIuaW5mbygnUmVmZXJlbnRpYWwgaW50ZWdyaXR5IGNoZWNrIGNvbXBsZXRlZCcsIHtcbiAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgIGRvY3RvcklkLFxuICAgICAgICBjYW5EZWxldGU6IGludGVncml0eUNoZWNrLmNhbkRlbGV0ZSxcbiAgICAgICAgcmVsYXRlZFRhYmxlczogaW50ZWdyaXR5Q2hlY2sucmVsYXRlZFRhYmxlcyxcbiAgICAgICAgcmVsYXRlZFJlY29yZENvdW50OiBpbnRlZ3JpdHlDaGVjay5yZWxhdGVkUmVjb3Jkcy5sZW5ndGhcbiAgICAgIH0pO1xuXG4gICAgICAvLyBTdGVwIDQ6IEV4ZWN1dGUgY2FzY2FkZSBkZWxldGVcbiAgICAgIGNvbnN0IGRlbGV0ZVJlc3VsdCA9IGF3YWl0IHRoaXMuaW50ZWdyaXR5U2VydmljZS5jYXNjYWRlRGVsZXRlRG9jdG9yKGRvY3RvcklkKTtcblxuICAgICAgaWYgKCFkZWxldGVSZXN1bHQuc3VjY2Vzcykge1xuICAgICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBjYXNjYWRlIGRlbGV0ZSBkb2N0b3InLCB7XG4gICAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgICAgZXJyb3JzOiBkZWxldGVSZXN1bHQuZXJyb3JzXG4gICAgICAgIH0pO1xuXG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgICAgZXJyb3JzOiBkZWxldGVSZXN1bHQuZXJyb3JzLFxuICAgICAgICAgIHJvbGxiYWNrRGF0YVxuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgICBsb2dnZXIuaW5mbygnQ2FzY2FkZSBkb2N0b3IgZGVsZXRpb24gc3VjY2Vzc2Z1bCcsIHtcbiAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgIGRvY3RvcklkLFxuICAgICAgICBkZWxldGVkUmVjb3JkczogZGVsZXRlUmVzdWx0LmRlbGV0ZWRSZWNvcmRzXG4gICAgICB9KTtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgZG9jdG9ySWQsXG4gICAgICAgIG9wZXJhdGlvbklkXG4gICAgICB9O1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgbG9nZ2VyLmVycm9yKCdVbmV4cGVjdGVkIGVycm9yIGR1cmluZyBkb2N0b3IgZGVsZXRpb24nLCB7XG4gICAgICAgIG9wZXJhdGlvbklkLFxuICAgICAgICBkb2N0b3JJZCxcbiAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2VcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgIGVycm9yczogW2BVbmV4cGVjdGVkIGVycm9yOiAke2Vycm9yLm1lc3NhZ2V9YF1cbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAvLyBST0xMQkFDSyBPUEVSQVRJT05TXG4gIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cblxuICAvKipcbiAgICogRXhlY3V0ZXMgcm9sbGJhY2sgZm9yIGEgZmFpbGVkIG9wZXJhdGlvblxuICAgKi9cbiAgYXN5bmMgZXhlY3V0ZVJvbGxiYWNrKHJvbGxiYWNrRGF0YTogUm9sbGJhY2tEYXRhKTogUHJvbWlzZTxEb2N0b3JPcGVyYXRpb25SZXN1bHQ+IHtcbiAgICBjb25zdCBvcGVyYXRpb25JZCA9IGByb2xsYmFja18ke0RhdGUubm93KCl9YDtcblxuICAgIHRyeSB7XG4gICAgICBsb2dnZXIuaW5mbygnU3RhcnRpbmcgcm9sbGJhY2sgb3BlcmF0aW9uJywge1xuICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgb3JpZ2luYWxPcGVyYXRpb25JZDogcm9sbGJhY2tEYXRhLm9wZXJhdGlvbklkLFxuICAgICAgICBvcGVyYXRpb25zQ291bnQ6IHJvbGxiYWNrRGF0YS5vcGVyYXRpb25zLmxlbmd0aFxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHJvbGxiYWNrUmVzdWx0ID0gYXdhaXQgdGhpcy50cmFuc2FjdGlvblNlcnZpY2UuZXhlY3V0ZVJvbGxiYWNrKHJvbGxiYWNrRGF0YSk7XG5cbiAgICAgIGlmICghcm9sbGJhY2tSZXN1bHQuc3VjY2Vzcykge1xuICAgICAgICBsb2dnZXIuZXJyb3IoJ1JvbGxiYWNrIG9wZXJhdGlvbiBmYWlsZWQnLCB7XG4gICAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgICAgb3JpZ2luYWxPcGVyYXRpb25JZDogcm9sbGJhY2tEYXRhLm9wZXJhdGlvbklkLFxuICAgICAgICAgIGVycm9yczogcm9sbGJhY2tSZXN1bHQuZXJyb3JzXG4gICAgICAgIH0pO1xuXG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgb3BlcmF0aW9uSWQsXG4gICAgICAgICAgZXJyb3JzOiByb2xsYmFja1Jlc3VsdC5lcnJvcnNcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgbG9nZ2VyLmluZm8oJ1JvbGxiYWNrIG9wZXJhdGlvbiBzdWNjZXNzZnVsJywge1xuICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgb3JpZ2luYWxPcGVyYXRpb25JZDogcm9sbGJhY2tEYXRhLm9wZXJhdGlvbklkLFxuICAgICAgICBhZmZlY3RlZFRhYmxlczogcm9sbGJhY2tSZXN1bHQuYWZmZWN0ZWRUYWJsZXNcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiB0cnVlLFxuICAgICAgICBvcGVyYXRpb25JZFxuICAgICAgfTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignVW5leHBlY3RlZCBlcnJvciBkdXJpbmcgcm9sbGJhY2snLCB7XG4gICAgICAgIG9wZXJhdGlvbklkLFxuICAgICAgICBlcnJvcjogZXJyb3IubWVzc2FnZVxuICAgICAgfSk7XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICBvcGVyYXRpb25JZCxcbiAgICAgICAgZXJyb3JzOiBbYFVuZXhwZWN0ZWQgZXJyb3IgZHVyaW5nIHJvbGxiYWNrOiAke2Vycm9yLm1lc3NhZ2V9YF1cbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAvLyBWQUxJREFUSU9OIFVUSUxJVElFU1xuICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG5cbiAgLyoqXG4gICAqIFByZS12YWxpZGF0ZXMgZG9jdG9yIGNyZWF0aW9uIHJlcXVlc3RcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgcHJlVmFsaWRhdGVDcmVhdGlvbihyZXF1ZXN0OiBEb2N0b3JDcmVhdGlvblJlcXVlc3QpOiBQcm9taXNlPFZhbGlkYXRpb25SZXN1bHQ+IHtcbiAgICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgICAvLyBWYWxpZGF0ZSBiYXNpYyBpbmZvXG4gICAgaWYgKCFyZXF1ZXN0LmJhc2ljSW5mby5uYW1lIHx8IHJlcXVlc3QuYmFzaWNJbmZvLm5hbWUudHJpbSgpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ0RvY3RvciBuYW1lIGlzIHJlcXVpcmVkJyk7XG4gICAgfVxuXG4gICAgaWYgKCFyZXF1ZXN0LmJhc2ljSW5mby50aXRsZSB8fCByZXF1ZXN0LmJhc2ljSW5mby50aXRsZS50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnRG9jdG9yIHRpdGxlIGlzIHJlcXVpcmVkJyk7XG4gICAgfVxuXG4gICAgaWYgKCFyZXF1ZXN0LmJhc2ljSW5mby5sb2NhdGlvbiB8fCByZXF1ZXN0LmJhc2ljSW5mby5sb2NhdGlvbi50cmltKCkubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnRG9jdG9yIGxvY2F0aW9uIGlzIHJlcXVpcmVkJyk7XG4gICAgfVxuXG4gICAgaWYgKHJlcXVlc3QuYmFzaWNJbmZvLnJhdGluZyA8IDAgfHwgcmVxdWVzdC5iYXNpY0luZm8ucmF0aW5nID4gNSkge1xuICAgICAgZXJyb3JzLnB1c2goJ0RvY3RvciByYXRpbmcgbXVzdCBiZSBiZXR3ZWVuIDAgYW5kIDUnKTtcbiAgICB9XG5cbiAgICBpZiAocmVxdWVzdC5iYXNpY0luZm8ueWVhcnNFeHBlcmllbmNlIDwgMCkge1xuICAgICAgZXJyb3JzLnB1c2goJ1llYXJzIG9mIGV4cGVyaWVuY2UgY2Fubm90IGJlIG5lZ2F0aXZlJyk7XG4gICAgfVxuXG4gICAgLy8gVmFsaWRhdGUgcHJvZmlsZSBpZiBwcm92aWRlZFxuICAgIGlmIChyZXF1ZXN0LnByb2ZpbGUpIHtcbiAgICAgIGlmICghcmVxdWVzdC5wcm9maWxlLmVkdWNhdGlvbmFsUXVhbGlmaWNhdGlvbiB8fCByZXF1ZXN0LnByb2ZpbGUuZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICAgICAgZXJyb3JzLnB1c2goJ0VkdWNhdGlvbmFsIHF1YWxpZmljYXRpb24gaXMgcmVxdWlyZWQgd2hlbiBwcm9maWxlIGlzIHByb3ZpZGVkJyk7XG4gICAgICB9XG5cbiAgICAgIGlmICghcmVxdWVzdC5wcm9maWxlLnNwZWNpYWx0aWVzIHx8IHJlcXVlc3QucHJvZmlsZS5zcGVjaWFsdGllcy5sZW5ndGggPT09IDApIHtcbiAgICAgICAgZXJyb3JzLnB1c2goJ0F0IGxlYXN0IG9uZSBzcGVjaWFsdHkgaXMgcmVxdWlyZWQgd2hlbiBwcm9maWxlIGlzIHByb3ZpZGVkJyk7XG4gICAgICB9XG5cbiAgICAgIGlmICghcmVxdWVzdC5wcm9maWxlLmJpbyB8fCByZXF1ZXN0LnByb2ZpbGUuYmlvLnRyaW0oKS5sZW5ndGggPT09IDApIHtcbiAgICAgICAgZXJyb3JzLnB1c2goJ0JpbyBpcyByZXF1aXJlZCB3aGVuIHByb2ZpbGUgaXMgcHJvdmlkZWQnKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBzZXJ2aWNlcyBpZiBwcm92aWRlZFxuICAgIGlmIChyZXF1ZXN0LnNlcnZpY2VzKSB7XG4gICAgICBmb3IgKGNvbnN0IHNlcnZpY2Ugb2YgcmVxdWVzdC5zZXJ2aWNlcykge1xuICAgICAgICBpZiAoIVsndmlkZW8nLCAnY2hhdCcsICdwaG9uZScsICdpbi1wZXJzb24nXS5pbmNsdWRlcyhzZXJ2aWNlLnR5cGUpKSB7XG4gICAgICAgICAgZXJyb3JzLnB1c2goYEludmFsaWQgc2VydmljZSB0eXBlOiAke3NlcnZpY2UudHlwZX1gKTtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmIChzZXJ2aWNlLnByaWNlUGVySG91ciA8IDApIHtcbiAgICAgICAgICBlcnJvcnMucHVzaChgUHJpY2UgcGVyIGhvdXIgY2Fubm90IGJlIG5lZ2F0aXZlIGZvciBzZXJ2aWNlOiAke3NlcnZpY2UudHlwZX1gKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFZhbGlkYXRlIGF2YWlsYWJpbGl0eSBpZiBwcm92aWRlZFxuICAgIGlmIChyZXF1ZXN0LmF2YWlsYWJpbGl0eSkge1xuICAgICAgaWYgKCFyZXF1ZXN0LmF2YWlsYWJpbGl0eS5hdmFpbGFibGVEYXlzIHx8IHJlcXVlc3QuYXZhaWxhYmlsaXR5LmF2YWlsYWJsZURheXMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgIGVycm9ycy5wdXNoKCdBdmFpbGFibGUgZGF5cyBhcmUgcmVxdWlyZWQgd2hlbiBhdmFpbGFiaWxpdHkgaXMgcHJvdmlkZWQnKTtcbiAgICAgIH1cblxuICAgICAgaWYgKCFyZXF1ZXN0LmF2YWlsYWJpbGl0eS53b3JrU3RhcnRUaW1lIHx8ICFyZXF1ZXN0LmF2YWlsYWJpbGl0eS53b3JrRW5kVGltZSkge1xuICAgICAgICBlcnJvcnMucHVzaCgnV29yayBzdGFydCBhbmQgZW5kIHRpbWVzIGFyZSByZXF1aXJlZCB3aGVuIGF2YWlsYWJpbGl0eSBpcyBwcm92aWRlZCcpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB7XG4gICAgICBpc1ZhbGlkOiBlcnJvcnMubGVuZ3RoID09PSAwLFxuICAgICAgZXJyb3JzXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZXMgZm9yZWlnbiBrZXlzIGZvciB1cGRhdGUgb3BlcmF0aW9uc1xuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyB2YWxpZGF0ZVVwZGF0ZUZvcmVpZ25LZXlzKGRvY3RvcklkOiBzdHJpbmcsIHVwZGF0ZXM6IERvY3RvclVwZGF0ZVJlcXVlc3QpOiBQcm9taXNlPFZhbGlkYXRpb25SZXN1bHQ+IHtcbiAgICBjb25zdCBlcnJvcnM6IHN0cmluZ1tdID0gW107XG5cbiAgICAvLyBBbGwgdXBkYXRlcyBzaG91bGQgcmVmZXJlbmNlIGFuIGV4aXN0aW5nIGRvY3RvclxuICAgIGNvbnN0IGRvY3RvckV4aXN0cyA9IGF3YWl0IHRoaXMuaW50ZWdyaXR5U2VydmljZS52YWxpZGF0ZURvY3RvckV4aXN0cyhkb2N0b3JJZCk7XG4gICAgaWYgKCFkb2N0b3JFeGlzdHMpIHtcbiAgICAgIGVycm9ycy5wdXNoKGBEb2N0b3Igd2l0aCBJRCAke2RvY3RvcklkfSBkb2VzIG5vdCBleGlzdGApO1xuICAgIH1cblxuICAgIHJldHVybiB7XG4gICAgICBpc1ZhbGlkOiBlcnJvcnMubGVuZ3RoID09PSAwLFxuICAgICAgZXJyb3JzXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBUcmFuc2Zvcm1zIGNyZWF0aW9uIHJlcXVlc3QgdG8gY29tcGxldGUgZG9jdG9yIHByb2ZpbGVcbiAgICovXG4gIHByaXZhdGUgdHJhbnNmb3JtUmVxdWVzdFRvUHJvZmlsZShyZXF1ZXN0OiBEb2N0b3JDcmVhdGlvblJlcXVlc3QpOiBDb21wbGV0ZURvY3RvclByb2ZpbGUge1xuICAgIGNvbnN0IG5vdyA9IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKTtcblxuICAgIHJldHVybiB7XG4gICAgICBkb2N0b3JJZDogJycsIC8vIFdpbGwgYmUgZ2VuZXJhdGVkIGJ5IHRyYW5zYWN0aW9uIHNlcnZpY2VcbiAgICAgIG5hbWU6IHJlcXVlc3QuYmFzaWNJbmZvLm5hbWUsXG4gICAgICB0aXRsZTogcmVxdWVzdC5iYXNpY0luZm8udGl0bGUsXG4gICAgICBsb2NhdGlvbjogcmVxdWVzdC5iYXNpY0luZm8ubG9jYXRpb24sXG4gICAgICByYXRpbmc6IHJlcXVlc3QuYmFzaWNJbmZvLnJhdGluZyxcbiAgICAgIHllYXJzRXhwZXJpZW5jZTogcmVxdWVzdC5iYXNpY0luZm8ueWVhcnNFeHBlcmllbmNlLFxuICAgICAgaW1hZ2VQYXRoOiByZXF1ZXN0LmJhc2ljSW5mby5pbWFnZVBhdGgsXG4gICAgICBlZHVjYXRpb25hbFF1YWxpZmljYXRpb246IHJlcXVlc3QucHJvZmlsZT8uZWR1Y2F0aW9uYWxRdWFsaWZpY2F0aW9uIHx8ICcnLFxuICAgICAgc3BlY2lhbHRpZXM6IHJlcXVlc3QucHJvZmlsZT8uc3BlY2lhbHRpZXMgfHwgW10sXG4gICAgICBiaW86IHJlcXVlc3QucHJvZmlsZT8uYmlvIHx8ICcnLFxuICAgICAgcHJvZmlsZUltYWdlUGF0aDogcmVxdWVzdC5wcm9maWxlPy5wcm9maWxlSW1hZ2VQYXRoIHx8IHJlcXVlc3QuYmFzaWNJbmZvLmltYWdlUGF0aCxcbiAgICAgIHJldmlld3M6IFtdLFxuICAgICAgY29uc3VsdGF0aW9uU2VydmljZXM6IHJlcXVlc3Quc2VydmljZXM/Lm1hcChzZXJ2aWNlID0+ICh7XG4gICAgICAgIHNlcnZpY2VJZDogJycsIC8vIFdpbGwgYmUgZ2VuZXJhdGVkXG4gICAgICAgIGRvY3RvcklkOiAnJywgLy8gV2lsbCBiZSBzZXRcbiAgICAgICAgdHlwZTogc2VydmljZS50eXBlLFxuICAgICAgICBwcmljZVBlckhvdXI6IHNlcnZpY2UucHJpY2VQZXJIb3VyLFxuICAgICAgICBpc0VuYWJsZWQ6IHRydWUsXG4gICAgICAgIGljb25QYXRoOiBzZXJ2aWNlLmljb25QYXRoLFxuICAgICAgICBkaXNwbGF5TmFtZTogc2VydmljZS5kaXNwbGF5TmFtZSxcbiAgICAgICAgZGVzY3JpcHRpb246IHNlcnZpY2UuZGVzY3JpcHRpb24sXG4gICAgICAgIGR1cmF0aW9uOiBzZXJ2aWNlLmR1cmF0aW9uLFxuICAgICAgICBjcmVhdGVkQXQ6IG5vd1xuICAgICAgfSkpIHx8IFtdLFxuICAgICAgYXZhaWxhYmlsaXR5OiByZXF1ZXN0LmF2YWlsYWJpbGl0eSA/IHtcbiAgICAgICAgYXZhaWxhYmlsaXR5SWQ6ICcnLCAvLyBXaWxsIGJlIGdlbmVyYXRlZFxuICAgICAgICBkb2N0b3JJZDogJycsIC8vIFdpbGwgYmUgc2V0XG4gICAgICAgIGF2YWlsYWJsZURheXM6IHJlcXVlc3QuYXZhaWxhYmlsaXR5LmF2YWlsYWJsZURheXMsXG4gICAgICAgIHdvcmtTdGFydFRpbWU6IHJlcXVlc3QuYXZhaWxhYmlsaXR5LndvcmtTdGFydFRpbWUsXG4gICAgICAgIHdvcmtFbmRUaW1lOiByZXF1ZXN0LmF2YWlsYWJpbGl0eS53b3JrRW5kVGltZSxcbiAgICAgICAgdGltZVNsb3RzOiBbXSxcbiAgICAgICAgdGltZXpvbmU6IHJlcXVlc3QuYXZhaWxhYmlsaXR5LnRpbWV6b25lLFxuICAgICAgICBpc1JlY3VycmluZzogcmVxdWVzdC5hdmFpbGFiaWxpdHkuaXNSZWN1cnJpbmcsXG4gICAgICAgIHNwZWNpZmljRGF0ZTogcmVxdWVzdC5hdmFpbGFiaWxpdHkuc3BlY2lmaWNEYXRlLFxuICAgICAgICBjcmVhdGVkQXQ6IG5vd1xuICAgICAgfSA6IHt9IGFzIERvY3RvckF2YWlsYWJpbGl0eSxcbiAgICAgIGNyZWF0ZWRBdDogbm93LFxuICAgICAgaXNBY3RpdmU6IHRydWVcbiAgICB9O1xuICB9XG59Il19