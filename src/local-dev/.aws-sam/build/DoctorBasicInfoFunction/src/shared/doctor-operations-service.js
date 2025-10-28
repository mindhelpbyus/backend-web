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
        const now = new Date().toISOString();
        return {
            doctorId: '', // Will be generated by transaction service
            name: request.basicInfo.name,
            title: request.basicInfo.title,
            location: request.basicInfo.location,
            rating: request.basicInfo.rating,
            yearsExperience: request.basicInfo.yearsExperience,
            imagePath: request.basicInfo.imagePath,
            educationalQualification: request.profile?.educationalQualification || '',
            specialties: request.profile?.specialties || [],
            bio: request.profile?.bio || '',
            profileImagePath: request.profile?.profileImagePath || request.basicInfo.imagePath,
            reviews: [],
            consultationServices: request.services?.map(service => ({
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
            })) || [],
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
//# sourceMappingURL=doctor-operations-service.js.map