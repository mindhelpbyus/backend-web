"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = void 0;
// Use shared infrastructure components for configuration, error handling, logging, and validation
var error_handling_1 = require("../../../shared/error-handling");
var logger_1 = require("../../../shared/logger");
// Import Prisma services
var appointment_service_1 = require("../../../lib/appointment-service");
var appointment_business_logic_service_1 = require("../../../lib/appointment-business-logic-service");
var data_transformation_service_1 = require("../../../lib/data-transformation-service");
var prisma_service_1 = require("../../../lib/prisma-service");
var SERVICE_NAME = 'appointments';
var logger = (0, logger_1.createLogger)(SERVICE_NAME);
var errorHandler = (0, error_handling_1.createErrorHandler)(SERVICE_NAME);
// Initialize Prisma services
var appointmentService = null;
var appointmentBusinessLogicService = null;
function getAppointmentService() {
    return __awaiter(this, void 0, void 0, function () {
        var prisma;
        return __generator(this, function (_a) {
            if (!appointmentService) {
                prisma = (0, prisma_service_1.getPrisma)();
                appointmentService = new appointment_service_1.AppointmentService(prisma);
            }
            return [2 /*return*/, appointmentService];
        });
    });
}
function getAppointmentBusinessLogicService() {
    return __awaiter(this, void 0, void 0, function () {
        var prisma;
        return __generator(this, function (_a) {
            if (!appointmentBusinessLogicService) {
                prisma = (0, prisma_service_1.getPrisma)();
                appointmentBusinessLogicService = new appointment_business_logic_service_1.AppointmentBusinessLogicService(prisma);
            }
            return [2 /*return*/, appointmentBusinessLogicService];
        });
    });
}
function jsonResponse(statusCode, body) {
    return (0, error_handling_1.withCorsHeaders)({
        statusCode: statusCode,
        body: body
    });
}
function validateAppointmentCreate(data) {
    var errors = [];
    // Required field validations
    if (!data.clientId || typeof data.clientId !== 'string' || data.clientId.trim().length === 0) {
        errors.push("Client ID is required and must be a non-empty string");
    }
    if (!data.therapistId || typeof data.therapistId !== 'string' || data.therapistId.trim().length === 0) {
        errors.push("Therapist ID is required and must be a non-empty string");
    }
    if (!data.startTime || typeof data.startTime !== 'string') {
        errors.push("Start time is required and must be a valid ISO string");
    }
    else {
        var startTime = new Date(data.startTime);
        if (isNaN(startTime.getTime())) {
            errors.push("Invalid start time format - must be a valid ISO date string");
        }
        else if (startTime < new Date()) {
            errors.push("Start time cannot be in the past");
        }
    }
    if (!data.endTime || typeof data.endTime !== 'string') {
        errors.push("End time is required and must be a valid ISO string");
    }
    else {
        var endTime = new Date(data.endTime);
        if (isNaN(endTime.getTime())) {
            errors.push("Invalid end time format - must be a valid ISO date string");
        }
    }
    // Validate time range
    if (data.startTime && data.endTime) {
        var startTime = new Date(data.startTime);
        var endTime = new Date(data.endTime);
        if (startTime >= endTime) {
            errors.push("Start time must be before end time");
        }
    }
    // Optional field validations
    if (data.type !== undefined && typeof data.type !== 'string') {
        errors.push("Type must be a string");
    }
    if (data.notes !== undefined && typeof data.notes !== 'string') {
        errors.push("Notes must be a string");
    }
    return {
        isValid: errors.length === 0,
        errors: errors
    };
}
function validateAppointmentUpdate(data) {
    var errors = [];
    // Validate appointment status if provided
    if (data.status !== undefined) {
        var validStatuses = ['scheduled', 'confirmed', 'in-progress', 'completed', 'cancelled', 'no-show'];
        if (!validStatuses.includes(data.status)) {
            errors.push("Appointment status must be one of: ".concat(validStatuses.join(', ')));
        }
    }
    // Validate start time if provided
    if (data.startTime !== undefined) {
        if (typeof data.startTime !== 'string') {
            errors.push("Start time must be a valid ISO string");
        }
        else {
            var startTime = new Date(data.startTime);
            if (isNaN(startTime.getTime())) {
                errors.push("Invalid start time format - must be a valid ISO date string");
            }
        }
    }
    // Validate end time if provided
    if (data.endTime !== undefined) {
        if (typeof data.endTime !== 'string') {
            errors.push("End time must be a valid ISO string");
        }
        else {
            var endTime = new Date(data.endTime);
            if (isNaN(endTime.getTime())) {
                errors.push("Invalid end time format - must be a valid ISO date string");
            }
        }
    }
    // Validate time range if both provided
    if (data.startTime && data.endTime) {
        var startTime = new Date(data.startTime);
        var endTime = new Date(data.endTime);
        if (startTime >= endTime) {
            errors.push("Start time must be before end time");
        }
    }
    // Validate string fields if provided
    var stringFields = ['type', 'notes', 'videoRoomUrl', 'videoRoomId', 'cancellationReason'];
    stringFields.forEach(function (field) {
        if (data[field] !== undefined && typeof data[field] !== 'string') {
            errors.push("".concat(field, " must be a string"));
        }
    });
    return {
        isValid: errors.length === 0,
        errors: errors
    };
}
function parseFilters(queryParams) {
    var filters = {};
    if (!queryParams)
        return filters;
    if (queryParams.status) {
        var statuses = queryParams.status.split(',');
        filters.status = statuses.length === 1 ? statuses[0] : statuses;
    }
    if (queryParams.startTime) {
        filters.startTime = queryParams.startTime;
    }
    if (queryParams.endTime) {
        filters.endTime = queryParams.endTime;
    }
    if (queryParams.clientId) {
        filters.clientId = queryParams.clientId;
    }
    if (queryParams.therapistId) {
        filters.therapistId = queryParams.therapistId;
    }
    return filters;
}
var handlerImpl = function (event) { return __awaiter(void 0, void 0, void 0, function () {
    var path, method, requestId, logContext, monitor, body, validationResult, errorResponse_1, appointmentContext, appointmentService_1, appointmentData, appointment, responseAppointment, successResponse, error_1, errorMessage, errorResponse_2, monitor, filters, appointmentService_2, _a, appointments, total, transformedAppointments, successResponse, error_2, errorResponse_3, monitor, therapistId, errorResponse_4, therapistContext, appointmentService_3, appointments, transformedAppointments, successResponse, error_3, errorResponse_5, monitor, clientId, errorResponse_6, clientContext, appointmentService_4, appointments, transformedAppointments, successResponse, error_4, errorResponse_7, appointmentIdMatch, appointmentId, subPath, appointmentContext, monitor, appointmentService_5, appointment, errorResponse_8, responseAppointment, successResponse, error_5, errorResponse_9, monitor, body, updateData, validationResult, errorResponse_10, appointmentService_6, businessLogicService, existing, errorResponse_11, validation, errorResponse_12, updated, responseAppointment_1, successResponse_1, updatePayload, appointment, responseAppointment, successResponse, error_6, errorResponse_13, monitor, queryParams, clientId, therapistId, errorResponse_14, fullContext, appointmentService_7, existing, errorResponse_15, cancelledBy, errorResponse_16, errorResponse_17, cancelled, responseAppointment, successResponse, error_7, errorResponse_18, errorResponse, err_1, errorResponse;
    var _b, _c, _d, _e, _f, _g, _h, _j, _k;
    return __generator(this, function (_l) {
        switch (_l.label) {
            case 0:
                path = event.rawPath || event.path || ((_b = event.requestContext.http) === null || _b === void 0 ? void 0 : _b.path) || "/";
                method = event.httpMethod || ((_c = event.requestContext.http) === null || _c === void 0 ? void 0 : _c.method) || ((_e = (_d = event.requestContext) === null || _d === void 0 ? void 0 : _d.http) === null || _e === void 0 ? void 0 : _e.method);
                requestId = event.requestContext.requestId || ((_f = event.requestContext) === null || _f === void 0 ? void 0 : _f.requestId);
                logContext = {
                    requestId: requestId,
                    path: path,
                    method: method,
                    userAgent: (_g = event.headers) === null || _g === void 0 ? void 0 : _g['user-agent'],
                    ip: (_j = (_h = event.requestContext) === null || _h === void 0 ? void 0 : _h.http) === null || _j === void 0 ? void 0 : _j.sourceIp
                };
                _l.label = 1;
            case 1:
                _l.trys.push([1, 42, , 43]);
                // Handle CORS preflight requests
                if (method === "OPTIONS") {
                    return [2 /*return*/, jsonResponse(200, JSON.stringify({ message: "CORS preflight" }))];
                }
                if (!(path === "/appointments" && method === "POST")) return [3 /*break*/, 6];
                monitor = new logger_1.PerformanceMonitor(logger, 'create_appointment', logContext);
                body = event.body ? JSON.parse(event.body) : {};
                validationResult = validateAppointmentCreate(body);
                if (!validationResult.isValid) {
                    logger.logValidationError(validationResult.errors, logContext);
                    monitor.end(false);
                    errorResponse_1 = errorHandler.handleValidationError(validationResult.errors, requestId, __assign({ operation: 'create_appointment' }, logContext));
                    return [2 /*return*/, jsonResponse(errorResponse_1.statusCode, errorResponse_1.body)];
                }
                appointmentContext = __assign(__assign({}, logContext), { clientId: body.clientId, therapistId: body.therapistId });
                logger.info('Processing appointment creation request', appointmentContext);
                _l.label = 2;
            case 2:
                _l.trys.push([2, 5, , 6]);
                return [4 /*yield*/, getAppointmentService()];
            case 3:
                appointmentService_1 = _l.sent();
                appointmentData = {
                    therapistId: parseInt(body.therapistId, 10),
                    clientId: body.clientId ? parseInt(body.clientId, 10) : undefined,
                    startTime: new Date(body.startTime),
                    endTime: new Date(body.endTime),
                    type: body.type || 'individual',
                    notes: body.notes,
                };
                return [4 /*yield*/, appointmentService_1.createAppointmentWithValidation(appointmentData)];
            case 4:
                appointment = _l.sent();
                logger.logBusinessLogic('appointment_creation', true, {
                    appointmentId: appointment.id.toString(),
                    therapistId: appointment.therapistId.toString(),
                    clientId: (_k = appointment.clientId) === null || _k === void 0 ? void 0 : _k.toString(),
                    startTime: appointment.startTime
                }, appointmentContext);
                monitor.end(true, { appointmentId: appointment.id.toString() });
                responseAppointment = data_transformation_service_1.DataTransformationService.transformAppointmentResponse(appointment);
                successResponse = errorHandler.createSuccessResponse(responseAppointment, requestId, "Appointment created successfully");
                return [2 /*return*/, jsonResponse(201, JSON.stringify(successResponse))];
            case 5:
                error_1 = _l.sent();
                errorMessage = error_1 instanceof Error ? error_1.message : String(error_1);
                // Handle scheduling conflicts as 409 Conflict
                if (errorMessage.includes('Scheduling conflict')) {
                    logger.warn('Appointment creation failed - scheduling conflict', __assign(__assign({}, appointmentContext), { error: errorMessage }));
                    return [2 /*return*/, jsonResponse(409, JSON.stringify({
                            success: false,
                            error: {
                                code: 'SCHEDULING_CONFLICT',
                                message: errorMessage
                            },
                            requestId: requestId,
                            timestamp: new Date().toISOString()
                        }))];
                }
                logger.error('Appointment creation failed', __assign(__assign({}, appointmentContext), { error: errorMessage }));
                errorResponse_2 = errorHandler.handleInternalError(requestId, error_1 instanceof Error ? error_1 : new Error(String(error_1)), __assign({ operation: 'create_appointment' }, appointmentContext));
                return [2 /*return*/, jsonResponse(errorResponse_2.statusCode, errorResponse_2.body)];
            case 6:
                if (!(path === "/appointments" && method === "GET")) return [3 /*break*/, 11];
                monitor = new logger_1.PerformanceMonitor(logger, 'get_appointments', logContext);
                filters = parseFilters(event.queryStringParameters || null);
                logger.info('Fetching appointments with filters', __assign(__assign({}, logContext), { filters: filters }));
                _l.label = 7;
            case 7:
                _l.trys.push([7, 10, , 11]);
                return [4 /*yield*/, getAppointmentService()];
            case 8:
                appointmentService_2 = _l.sent();
                return [4 /*yield*/, appointmentService_2.getAppointments(20, 0, {
                        therapistId: filters.therapistId ? parseInt(filters.therapistId, 10) : undefined,
                        clientId: filters.clientId ? parseInt(filters.clientId, 10) : undefined,
                        status: Array.isArray(filters.status) ? filters.status[0] : filters.status,
                        startDate: filters.startTime ? new Date(filters.startTime) : undefined,
                        endDate: filters.endTime ? new Date(filters.endTime) : undefined,
                    })];
            case 9:
                _a = _l.sent(), appointments = _a.appointments, total = _a.total;
                monitor.end(true, { itemCount: appointments.length });
                transformedAppointments = data_transformation_service_1.DataTransformationService.transformAppointmentsResponse(appointments);
                successResponse = errorHandler.formatPaginatedResponse(transformedAppointments, total, requestId);
                return [2 /*return*/, jsonResponse(successResponse.statusCode, successResponse.body)];
            case 10:
                error_2 = _l.sent();
                logger.error('Failed to fetch appointments', __assign(__assign({}, logContext), { error: error_2 instanceof Error ? error_2.message : String(error_2) }));
                errorResponse_3 = errorHandler.handleInternalError(requestId, error_2 instanceof Error ? error_2 : new Error(String(error_2)), __assign({ operation: 'get_appointments' }, logContext));
                return [2 /*return*/, jsonResponse(errorResponse_3.statusCode, errorResponse_3.body)];
            case 11:
                if (!(path === "/appointments/therapist" && method === "GET")) return [3 /*break*/, 16];
                monitor = new logger_1.PerformanceMonitor(logger, 'get_therapist_appointments', logContext);
                therapistId = (event.queryStringParameters || {})["therapistId"];
                if (!therapistId) {
                    logger.logValidationError(['therapistId query parameter required'], logContext);
                    monitor.end(false);
                    errorResponse_4 = errorHandler.handleValidationError(['therapistId query parameter is required'], requestId, __assign({ operation: 'get_therapist_appointments' }, logContext));
                    return [2 /*return*/, jsonResponse(errorResponse_4.statusCode, errorResponse_4.body)];
                }
                therapistContext = __assign(__assign({}, logContext), { therapistId: therapistId });
                logger.info('Fetching appointments for therapist', therapistContext);
                _l.label = 12;
            case 12:
                _l.trys.push([12, 15, , 16]);
                return [4 /*yield*/, getAppointmentService()];
            case 13:
                appointmentService_3 = _l.sent();
                return [4 /*yield*/, appointmentService_3.getTherapistAppointments(parseInt(therapistId, 10), 20)];
            case 14:
                appointments = _l.sent();
                monitor.end(true, { itemCount: appointments.length });
                transformedAppointments = data_transformation_service_1.DataTransformationService.transformAppointmentsResponse(appointments);
                successResponse = errorHandler.formatPaginatedResponse(transformedAppointments, appointments.length, requestId);
                return [2 /*return*/, jsonResponse(successResponse.statusCode, successResponse.body)];
            case 15:
                error_3 = _l.sent();
                logger.error('Failed to fetch therapist appointments', __assign(__assign({}, therapistContext), { error: error_3 instanceof Error ? error_3.message : String(error_3) }));
                errorResponse_5 = errorHandler.handleInternalError(requestId, error_3 instanceof Error ? error_3 : new Error(String(error_3)), __assign({ operation: 'get_therapist_appointments' }, therapistContext));
                return [2 /*return*/, jsonResponse(errorResponse_5.statusCode, errorResponse_5.body)];
            case 16:
                if (!((path === "/appointments/client" || path === "/appointments/patient") && method === "GET")) return [3 /*break*/, 21];
                monitor = new logger_1.PerformanceMonitor(logger, 'get_client_appointments', logContext);
                clientId = (event.queryStringParameters || {})["clientId"] || (event.queryStringParameters || {})["patientId"];
                if (!clientId) {
                    logger.logValidationError(['clientId or patientId query parameter required'], logContext);
                    monitor.end(false);
                    errorResponse_6 = errorHandler.handleValidationError(['clientId or patientId query parameter is required'], requestId, __assign({ operation: 'get_client_appointments' }, logContext));
                    return [2 /*return*/, jsonResponse(errorResponse_6.statusCode, errorResponse_6.body)];
                }
                clientContext = __assign(__assign({}, logContext), { clientId: clientId });
                logger.info('Fetching appointments for client', clientContext);
                _l.label = 17;
            case 17:
                _l.trys.push([17, 20, , 21]);
                return [4 /*yield*/, getAppointmentService()];
            case 18:
                appointmentService_4 = _l.sent();
                return [4 /*yield*/, appointmentService_4.getClientAppointments(parseInt(clientId, 10), 20)];
            case 19:
                appointments = _l.sent();
                monitor.end(true, { itemCount: appointments.length });
                transformedAppointments = data_transformation_service_1.DataTransformationService.transformAppointmentsResponse(appointments);
                successResponse = errorHandler.formatPaginatedResponse(transformedAppointments, appointments.length, requestId);
                return [2 /*return*/, jsonResponse(successResponse.statusCode, successResponse.body)];
            case 20:
                error_4 = _l.sent();
                logger.error('Failed to fetch client appointments', __assign(__assign({}, clientContext), { error: error_4 instanceof Error ? error_4.message : String(error_4) }));
                errorResponse_7 = errorHandler.handleInternalError(requestId, error_4 instanceof Error ? error_4 : new Error(String(error_4)), __assign({ operation: 'get_client_appointments' }, clientContext));
                return [2 /*return*/, jsonResponse(errorResponse_7.statusCode, errorResponse_7.body)];
            case 21:
                appointmentIdMatch = path.match(/^\/appointments\/([^\/]+)(\/.*)?$/);
                if (!(appointmentIdMatch && !path.includes('/client') && !path.includes('/therapist') && !path.includes('/patient'))) return [3 /*break*/, 41];
                appointmentId = parseInt(decodeURIComponent(appointmentIdMatch[1]), 10);
                subPath = appointmentIdMatch[2] || "";
                appointmentContext = __assign(__assign({}, logContext), { appointmentId: appointmentId.toString() });
                if (!(subPath === "" && method === "GET")) return [3 /*break*/, 26];
                monitor = new logger_1.PerformanceMonitor(logger, 'get_appointment', appointmentContext);
                logger.info('Fetching appointment details', appointmentContext);
                _l.label = 22;
            case 22:
                _l.trys.push([22, 25, , 26]);
                return [4 /*yield*/, getAppointmentService()];
            case 23:
                appointmentService_5 = _l.sent();
                return [4 /*yield*/, appointmentService_5.getAppointmentById(appointmentId)];
            case 24:
                appointment = _l.sent();
                if (!appointment) {
                    logger.warn('Appointment not found', appointmentContext);
                    monitor.end(false);
                    errorResponse_8 = errorHandler.handleNotFoundError('Appointment', appointmentId.toString(), requestId, __assign({ operation: 'get_appointment' }, appointmentContext));
                    return [2 /*return*/, jsonResponse(errorResponse_8.statusCode, errorResponse_8.body)];
                }
                monitor.end(true);
                responseAppointment = data_transformation_service_1.DataTransformationService.transformAppointmentResponse(appointment);
                successResponse = errorHandler.formatSuccessResponse(responseAppointment, requestId);
                return [2 /*return*/, jsonResponse(successResponse.statusCode, successResponse.body)];
            case 25:
                error_5 = _l.sent();
                logger.error('Failed to fetch appointment', __assign(__assign({}, appointmentContext), { error: error_5 instanceof Error ? error_5.message : String(error_5) }));
                errorResponse_9 = errorHandler.handleInternalError(requestId, error_5 instanceof Error ? error_5 : new Error(String(error_5)), __assign({ operation: 'get_appointment' }, appointmentContext));
                return [2 /*return*/, jsonResponse(errorResponse_9.statusCode, errorResponse_9.body)];
            case 26:
                if (!(subPath === "" && method === "PUT")) return [3 /*break*/, 35];
                monitor = new logger_1.PerformanceMonitor(logger, 'update_appointment', appointmentContext);
                body = event.body ? JSON.parse(event.body) : {};
                updateData = body;
                validationResult = validateAppointmentUpdate(updateData);
                if (!validationResult.isValid) {
                    logger.logValidationError(validationResult.errors, appointmentContext);
                    monitor.end(false);
                    errorResponse_10 = errorHandler.handleValidationError(validationResult.errors, requestId, __assign({ operation: 'update_appointment' }, appointmentContext));
                    return [2 /*return*/, jsonResponse(errorResponse_10.statusCode, errorResponse_10.body)];
                }
                logger.info('Updating appointment', __assign(__assign({}, appointmentContext), { fieldsToUpdate: Object.keys(body) }));
                _l.label = 27;
            case 27:
                _l.trys.push([27, 34, , 35]);
                return [4 /*yield*/, getAppointmentService()];
            case 28:
                appointmentService_6 = _l.sent();
                return [4 /*yield*/, getAppointmentBusinessLogicService()];
            case 29:
                businessLogicService = _l.sent();
                return [4 /*yield*/, appointmentService_6.getAppointmentById(appointmentId)];
            case 30:
                existing = _l.sent();
                if (!existing) {
                    logger.warn('Appointment not found for update', appointmentContext);
                    monitor.end(false);
                    errorResponse_11 = errorHandler.handleNotFoundError('Appointment', appointmentId.toString(), requestId, __assign({ operation: 'update_appointment' }, appointmentContext));
                    return [2 /*return*/, jsonResponse(errorResponse_11.statusCode, errorResponse_11.body)];
                }
                if (!updateData.status) return [3 /*break*/, 32];
                validation = businessLogicService.validateStatusTransition(existing.status, updateData.status);
                if (!validation.isValid) {
                    logger.warn('Invalid status transition', __assign(__assign({}, appointmentContext), { currentStatus: existing.status, newStatus: updateData.status, error: validation.error }));
                    monitor.end(false);
                    errorResponse_12 = errorHandler.handleValidationError([validation.error || 'Invalid status transition'], requestId, __assign({ operation: 'update_appointment' }, appointmentContext));
                    return [2 /*return*/, jsonResponse(errorResponse_12.statusCode, errorResponse_12.body)];
                }
                if (!(updateData.status === 'in-progress' && !existing.videoRoomUrl)) return [3 /*break*/, 32];
                return [4 /*yield*/, businessLogicService.updateAppointmentWithVideoRoom(appointmentId)];
            case 31:
                updated = _l.sent();
                logger.logBusinessLogic('appointment_update', true, {
                    fieldsUpdated: Object.keys(body),
                    videoRoomCreated: true
                }, appointmentContext);
                monitor.end(true);
                responseAppointment_1 = data_transformation_service_1.DataTransformationService.transformAppointmentResponse(updated);
                successResponse_1 = errorHandler.formatSuccessResponse(responseAppointment_1, requestId, "Appointment updated successfully with video room");
                return [2 /*return*/, jsonResponse(successResponse_1.statusCode, successResponse_1.body)];
            case 32:
                updatePayload = {};
                if (updateData.status)
                    updatePayload.status = updateData.status;
                if (updateData.startTime)
                    updatePayload.startTime = new Date(updateData.startTime);
                if (updateData.endTime)
                    updatePayload.endTime = new Date(updateData.endTime);
                if (updateData.type)
                    updatePayload.type = updateData.type;
                if (updateData.notes)
                    updatePayload.notes = updateData.notes;
                if (updateData.videoRoomUrl)
                    updatePayload.videoRoomUrl = updateData.videoRoomUrl;
                if (updateData.videoRoomId)
                    updatePayload.videoRoomId = updateData.videoRoomId;
                if (updateData.cancellationReason)
                    updatePayload.cancellationReason = updateData.cancellationReason;
                return [4 /*yield*/, appointmentService_6.updateAppointment(appointmentId, updatePayload)];
            case 33:
                appointment = _l.sent();
                logger.logBusinessLogic('appointment_update', true, { fieldsUpdated: Object.keys(body) }, appointmentContext);
                monitor.end(true);
                responseAppointment = data_transformation_service_1.DataTransformationService.transformAppointmentResponse(appointment);
                successResponse = errorHandler.formatSuccessResponse(responseAppointment, requestId, "Appointment updated successfully");
                return [2 /*return*/, jsonResponse(successResponse.statusCode, successResponse.body)];
            case 34:
                error_6 = _l.sent();
                logger.error('Failed to update appointment', __assign(__assign({}, appointmentContext), { error: error_6 instanceof Error ? error_6.message : String(error_6) }));
                errorResponse_13 = errorHandler.handleInternalError(requestId, error_6 instanceof Error ? error_6 : new Error(String(error_6)), __assign({ operation: 'update_appointment' }, appointmentContext));
                return [2 /*return*/, jsonResponse(errorResponse_13.statusCode, errorResponse_13.body)];
            case 35:
                if (!(subPath === "" && method === "DELETE")) return [3 /*break*/, 41];
                monitor = new logger_1.PerformanceMonitor(logger, 'cancel_appointment', appointmentContext);
                queryParams = event.queryStringParameters || {};
                clientId = queryParams.clientId;
                therapistId = queryParams.therapistId;
                if (!clientId && !therapistId) {
                    logger.logValidationError(['clientId or therapistId query parameter required for cancellation'], appointmentContext);
                    monitor.end(false);
                    errorResponse_14 = errorHandler.handleValidationError(['clientId or therapistId query parameter is required for cancellation'], requestId, __assign({ operation: 'cancel_appointment' }, appointmentContext));
                    return [2 /*return*/, jsonResponse(errorResponse_14.statusCode, errorResponse_14.body)];
                }
                fullContext = __assign(__assign({}, appointmentContext), { clientId: clientId, therapistId: therapistId });
                logger.info('Processing appointment cancellation', fullContext);
                _l.label = 36;
            case 36:
                _l.trys.push([36, 40, , 41]);
                return [4 /*yield*/, getAppointmentService()];
            case 37:
                appointmentService_7 = _l.sent();
                return [4 /*yield*/, appointmentService_7.getAppointmentById(appointmentId)];
            case 38:
                existing = _l.sent();
                if (!existing) {
                    logger.warn('Appointment not found for cancellation', fullContext);
                    monitor.end(false);
                    errorResponse_15 = errorHandler.handleNotFoundError('Appointment', appointmentId.toString(), requestId, __assign({ operation: 'cancel_appointment' }, fullContext));
                    return [2 /*return*/, jsonResponse(errorResponse_15.statusCode, errorResponse_15.body)];
                }
                if (clientId) {
                    if (existing.clientId !== parseInt(clientId, 10)) {
                        logger.warn('Unauthorized cancellation attempt by client', __assign(__assign({}, fullContext), { actualClientId: existing.clientId }));
                        monitor.end(false);
                        return [2 /*return*/, jsonResponse(403, JSON.stringify({
                                success: false,
                                error: {
                                    code: error_handling_1.ErrorType.AUTHORIZATION_ERROR,
                                    message: 'You can only cancel your own appointments'
                                },
                                requestId: requestId,
                                timestamp: new Date().toISOString()
                            }))];
                    }
                }
                else if (therapistId) {
                    if (existing.therapistId !== parseInt(therapistId, 10)) {
                        logger.warn('Unauthorized cancellation attempt by therapist', __assign(__assign({}, fullContext), { actualTherapistId: existing.therapistId }));
                        monitor.end(false);
                        return [2 /*return*/, jsonResponse(403, JSON.stringify({
                                success: false,
                                error: {
                                    code: error_handling_1.ErrorType.AUTHORIZATION_ERROR,
                                    message: 'You can only cancel your own appointments'
                                },
                                requestId: requestId,
                                timestamp: new Date().toISOString()
                            }))];
                    }
                }
                cancelledBy = clientId ? parseInt(clientId, 10) : parseInt(therapistId, 10);
                if (existing.status === 'cancelled') {
                    logger.warn('Attempt to cancel already cancelled appointment', fullContext);
                    monitor.end(false);
                    errorResponse_16 = errorHandler.handleValidationError(['Appointment is already cancelled'], requestId, __assign({ operation: 'cancel_appointment' }, fullContext));
                    return [2 /*return*/, jsonResponse(errorResponse_16.statusCode, errorResponse_16.body)];
                }
                if (existing.status === 'completed') {
                    logger.warn('Attempt to cancel completed appointment', fullContext);
                    monitor.end(false);
                    errorResponse_17 = errorHandler.handleValidationError(['Cannot cancel a completed appointment'], requestId, __assign({ operation: 'cancel_appointment' }, fullContext));
                    return [2 /*return*/, jsonResponse(errorResponse_17.statusCode, errorResponse_17.body)];
                }
                return [4 /*yield*/, appointmentService_7.cancelAppointment(appointmentId, {
                        cancelledBy: cancelledBy,
                        cancellationReason: event.body ? JSON.parse(event.body).cancellationReason : undefined,
                    })];
            case 39:
                cancelled = _l.sent();
                logger.logBusinessLogic('appointment_cancellation', true, { cancelledBy: cancelledBy }, fullContext);
                monitor.end(true);
                responseAppointment = data_transformation_service_1.DataTransformationService.transformAppointmentResponse(cancelled);
                successResponse = errorHandler.formatSuccessResponse(responseAppointment, requestId, "Appointment cancelled successfully");
                return [2 /*return*/, jsonResponse(successResponse.statusCode, successResponse.body)];
            case 40:
                error_7 = _l.sent();
                logger.error('Failed to cancel appointment', __assign(__assign({}, fullContext), { error: error_7 instanceof Error ? error_7.message : String(error_7) }));
                errorResponse_18 = errorHandler.handleInternalError(requestId, error_7 instanceof Error ? error_7 : new Error(String(error_7)), __assign({ operation: 'cancel_appointment' }, fullContext));
                return [2 /*return*/, jsonResponse(errorResponse_18.statusCode, errorResponse_18.body)];
            case 41:
                logger.warn('Route not found', logContext);
                errorResponse = errorHandler.handleNotFoundError('Route', path, requestId, __assign({ operation: 'route_handler' }, logContext));
                return [2 /*return*/, jsonResponse(errorResponse.statusCode, errorResponse.body)];
            case 42:
                err_1 = _l.sent();
                logger.error('Unhandled error in handler', logContext, err_1);
                errorResponse = errorHandler.handleInternalError(requestId, err_1, __assign({ operation: 'handler_error' }, logContext));
                return [2 /*return*/, jsonResponse(errorResponse.statusCode, errorResponse.body)];
            case 43: return [2 /*return*/];
        }
    });
}); };
// Export handler with logging middleware
exports.handler = (0, logger_1.withLogging)(handlerImpl, logger);
