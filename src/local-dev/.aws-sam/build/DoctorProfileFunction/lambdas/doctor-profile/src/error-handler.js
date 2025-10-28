"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ErrorHandler = void 0;
class ErrorHandler {
    static handleValidationError(errors, requestId) {
        return {
            error: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: { validationErrors: errors },
            timestamp: new Date().toISOString(),
            requestId
        };
    }
    static handleNotFoundError(resource, id, requestId) {
        return {
            error: 'NOT_FOUND',
            message: `${resource} with ID ${id} not found`,
            timestamp: new Date().toISOString(),
            requestId
        };
    }
    static handleDuplicateError(resource, field, requestId) {
        return {
            error: 'DUPLICATE_ERROR',
            message: `${resource} with this ${field} already exists`,
            timestamp: new Date().toISOString(),
            requestId
        };
    }
    static handleReferentialIntegrityError(doctorId, relatedTables, requestId) {
        return {
            error: 'REFERENTIAL_INTEGRITY_ERROR',
            message: `Cannot delete doctor ${doctorId} due to existing references in: ${relatedTables.join(', ')}`,
            timestamp: new Date().toISOString(),
            requestId
        };
    }
    static handleInternalError(error, requestId) {
        return {
            error: 'INTERNAL_ERROR',
            message: 'An internal server error occurred',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined,
            timestamp: new Date().toISOString(),
            requestId
        };
    }
    static handleReviewNotFoundError(reviewId, requestId) {
        return {
            error: 'REVIEW_NOT_FOUND',
            message: `Review with ID ${reviewId} not found`,
            timestamp: new Date().toISOString(),
            requestId
        };
    }
}
exports.ErrorHandler = ErrorHandler;
//# sourceMappingURL=error-handler.js.map