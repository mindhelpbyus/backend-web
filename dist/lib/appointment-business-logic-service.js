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
exports.AppointmentBusinessLogicService = void 0;
var logger_1 = require("../shared/logger");
var logger = new logger_1.Logger('AppointmentBusinessLogicService');
/**
 * Valid appointment status transitions
 */
var VALID_STATUS_TRANSITIONS = {
    scheduled: ['confirmed', 'cancelled', 'no-show'],
    confirmed: ['in-progress', 'cancelled', 'no-show'],
    'in-progress': ['completed', 'cancelled'],
    completed: [], // Terminal state
    cancelled: [], // Terminal state
    'no-show': [], // Terminal state
};
/**
 * Appointment business logic service
 * Handles scheduling conflict validation, status transitions, and video room management
 */
var AppointmentBusinessLogicService = /** @class */ (function () {
    function AppointmentBusinessLogicService(prisma) {
        this.prisma = prisma;
    }
    /**
     * Validate appointment status transition
     */
    AppointmentBusinessLogicService.prototype.validateStatusTransition = function (currentStatus, newStatus) {
        logger.info('Validating status transition', {
            currentStatus: currentStatus,
            newStatus: newStatus,
        });
        var validTransitions = VALID_STATUS_TRANSITIONS[currentStatus];
        if (!validTransitions) {
            var error = "Unknown current status: ".concat(currentStatus);
            logger.warn('Invalid status transition', { currentStatus: currentStatus, newStatus: newStatus, error: error });
            return { isValid: false, error: error };
        }
        if (!validTransitions.includes(newStatus)) {
            var error = "Cannot transition from ".concat(currentStatus, " to ").concat(newStatus, ". Valid transitions: ").concat(validTransitions.join(', '));
            logger.warn('Invalid status transition', { currentStatus: currentStatus, newStatus: newStatus, error: error });
            return { isValid: false, error: error };
        }
        logger.info('Status transition is valid', { currentStatus: currentStatus, newStatus: newStatus });
        return { isValid: true };
    };
    /**
     * Check for scheduling conflicts for a therapist
     * Returns detailed conflict information
     */
    AppointmentBusinessLogicService.prototype.checkSchedulingConflicts = function (therapistId, startTime, endTime, excludeAppointmentId) {
        return __awaiter(this, void 0, void 0, function () {
            var error, conflicts, hasConflicts, conflictDetails, error_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, , 3]);
                        logger.info('Checking scheduling conflicts', {
                            therapistId: therapistId,
                            startTime: startTime.toISOString(),
                            endTime: endTime.toISOString(),
                            excludeAppointmentId: excludeAppointmentId,
                        });
                        // Validate time range
                        if (startTime >= endTime) {
                            error = 'Start time must be before end time';
                            logger.warn('Invalid time range', {
                                startTime: startTime.toISOString(),
                                endTime: endTime.toISOString(),
                            });
                            return [2 /*return*/, {
                                    hasConflicts: true,
                                    conflicts: [],
                                    message: error,
                                }];
                        }
                        return [4 /*yield*/, this.prisma.appointment.findMany({
                                where: __assign({ therapistId: therapistId, startTime: {
                                        lt: endTime,
                                    }, endTime: {
                                        gt: startTime,
                                    }, status: {
                                        in: ['scheduled', 'confirmed', 'in-progress'],
                                    } }, (excludeAppointmentId && { id: { not: excludeAppointmentId } })),
                                include: {
                                    client: true,
                                },
                            })];
                    case 1:
                        conflicts = _a.sent();
                        hasConflicts = conflicts.length > 0;
                        if (hasConflicts) {
                            conflictDetails = conflicts
                                .map(function (c) {
                                return "".concat(c.startTime.toISOString(), " - ").concat(c.endTime.toISOString(), " (").concat(c.status, ")");
                            })
                                .join('; ');
                            logger.warn('Scheduling conflicts found', {
                                therapistId: therapistId,
                                conflictCount: conflicts.length,
                                conflictDetails: conflictDetails,
                            });
                        }
                        else {
                            logger.info('No scheduling conflicts found', { therapistId: therapistId });
                        }
                        return [2 /*return*/, {
                                hasConflicts: hasConflicts,
                                conflicts: conflicts,
                                message: hasConflicts
                                    ? "Found ".concat(conflicts.length, " conflicting appointment(s)")
                                    : undefined,
                            }];
                    case 2:
                        error_1 = _a.sent();
                        logger.error('Failed to check scheduling conflicts', {
                            therapistId: therapistId,
                            error: error_1 instanceof Error ? error_1.message : String(error_1),
                        });
                        throw error_1;
                    case 3: return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Validate appointment can be scheduled
     * Checks therapist availability, client availability, and conflicts
     */
    AppointmentBusinessLogicService.prototype.validateAppointmentScheduling = function (therapistId, clientId, startTime, endTime, excludeAppointmentId) {
        return __awaiter(this, void 0, void 0, function () {
            var errors, therapistConflicts, clientConflicts, isValid, error_2;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 4, , 5]);
                        logger.info('Validating appointment scheduling', {
                            therapistId: therapistId,
                            clientId: clientId,
                            startTime: startTime.toISOString(),
                            endTime: endTime.toISOString(),
                        });
                        errors = [];
                        // Validate time range
                        if (startTime >= endTime) {
                            errors.push('Start time must be before end time');
                        }
                        // Validate appointment is in the future
                        if (startTime < new Date()) {
                            errors.push('Appointment cannot be scheduled in the past');
                        }
                        return [4 /*yield*/, this.checkSchedulingConflicts(therapistId, startTime, endTime, excludeAppointmentId)];
                    case 1:
                        therapistConflicts = _a.sent();
                        if (therapistConflicts.hasConflicts) {
                            errors.push("Therapist has conflicting appointment(s): ".concat(therapistConflicts.message));
                        }
                        if (!clientId) return [3 /*break*/, 3];
                        return [4 /*yield*/, this.prisma.appointment.findMany({
                                where: __assign({ clientId: clientId, startTime: {
                                        lt: endTime,
                                    }, endTime: {
                                        gt: startTime,
                                    }, status: {
                                        in: ['scheduled', 'confirmed', 'in-progress'],
                                    } }, (excludeAppointmentId && { id: { not: excludeAppointmentId } })),
                            })];
                    case 2:
                        clientConflicts = _a.sent();
                        if (clientConflicts.length > 0) {
                            errors.push("Client has ".concat(clientConflicts.length, " conflicting appointment(s)"));
                        }
                        _a.label = 3;
                    case 3:
                        isValid = errors.length === 0;
                        logger.info('Appointment scheduling validation result', {
                            therapistId: therapistId,
                            clientId: clientId,
                            isValid: isValid,
                            errorCount: errors.length,
                        });
                        return [2 /*return*/, { isValid: isValid, errors: errors }];
                    case 4:
                        error_2 = _a.sent();
                        logger.error('Failed to validate appointment scheduling', {
                            therapistId: therapistId,
                            clientId: clientId,
                            error: error_2 instanceof Error ? error_2.message : String(error_2),
                        });
                        throw error_2;
                    case 5: return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Create video room for appointment
     * Generates video room URL and ID
     */
    AppointmentBusinessLogicService.prototype.createVideoRoom = function (appointmentId) {
        return __awaiter(this, void 0, void 0, function () {
            var videoRoomId, videoRoomUrl;
            return __generator(this, function (_a) {
                try {
                    logger.info('Creating video room for appointment', { appointmentId: appointmentId.toString() });
                    videoRoomId = "room-".concat(appointmentId, "-").concat(Date.now());
                    videoRoomUrl = "".concat(process.env.VIDEO_ROOM_BASE_URL || 'https://video.example.com', "/rooms/").concat(videoRoomId);
                    logger.info('Video room created', {
                        appointmentId: appointmentId.toString(),
                        videoRoomId: videoRoomId,
                        videoRoomUrl: videoRoomUrl,
                    });
                    return [2 /*return*/, { videoRoomUrl: videoRoomUrl, videoRoomId: videoRoomId }];
                }
                catch (error) {
                    logger.error('Failed to create video room', {
                        appointmentId: appointmentId.toString(),
                        error: error instanceof Error ? error.message : String(error),
                    });
                    throw error;
                }
                return [2 /*return*/];
            });
        });
    };
    /**
     * Update appointment with video room information
     */
    AppointmentBusinessLogicService.prototype.updateAppointmentWithVideoRoom = function (appointmentId) {
        return __awaiter(this, void 0, void 0, function () {
            var _a, videoRoomUrl, videoRoomId, updated, error_3;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        _b.trys.push([0, 3, , 4]);
                        logger.info('Updating appointment with video room', { appointmentId: appointmentId.toString() });
                        return [4 /*yield*/, this.createVideoRoom(appointmentId)];
                    case 1:
                        _a = _b.sent(), videoRoomUrl = _a.videoRoomUrl, videoRoomId = _a.videoRoomId;
                        return [4 /*yield*/, this.prisma.appointment.update({
                                where: { id: appointmentId },
                                data: {
                                    videoRoomUrl: videoRoomUrl,
                                    videoRoomId: videoRoomId,
                                },
                            })];
                    case 2:
                        updated = _b.sent();
                        logger.info('Appointment updated with video room', {
                            appointmentId: appointmentId.toString(),
                            videoRoomId: videoRoomId,
                        });
                        return [2 /*return*/, updated];
                    case 3:
                        error_3 = _b.sent();
                        logger.error('Failed to update appointment with video room', {
                            appointmentId: appointmentId.toString(),
                            error: error_3 instanceof Error ? error_3.message : String(error_3),
                        });
                        throw error_3;
                    case 4: return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Transition appointment status with validation
     */
    AppointmentBusinessLogicService.prototype.transitionAppointmentStatus = function (appointmentId, newStatus) {
        return __awaiter(this, void 0, void 0, function () {
            var appointment, error, validation, error, updated, error_4;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 5, , 6]);
                        logger.info('Transitioning appointment status', {
                            appointmentId: appointmentId.toString(),
                            newStatus: newStatus,
                        });
                        return [4 /*yield*/, this.prisma.appointment.findUnique({
                                where: { id: appointmentId },
                            })];
                    case 1:
                        appointment = _a.sent();
                        if (!appointment) {
                            error = new Error('Appointment not found');
                            logger.warn('Status transition failed - appointment not found', {
                                appointmentId: appointmentId.toString(),
                            });
                            throw error;
                        }
                        validation = this.validateStatusTransition(appointment.status, newStatus);
                        if (!validation.isValid) {
                            error = new Error(validation.error);
                            logger.warn('Status transition failed - invalid transition', {
                                appointmentId: appointmentId.toString(),
                                currentStatus: appointment.status,
                                newStatus: newStatus,
                                error: validation.error,
                            });
                            throw error;
                        }
                        if (!(newStatus === 'in-progress' && !appointment.videoRoomUrl)) return [3 /*break*/, 3];
                        logger.info('Creating video room for in-progress appointment', {
                            appointmentId: appointmentId.toString(),
                        });
                        return [4 /*yield*/, this.updateAppointmentWithVideoRoom(appointmentId)];
                    case 2: return [2 /*return*/, _a.sent()];
                    case 3: return [4 /*yield*/, this.prisma.appointment.update({
                            where: { id: appointmentId },
                            data: { status: newStatus },
                        })];
                    case 4:
                        updated = _a.sent();
                        logger.info('Appointment status transitioned successfully', {
                            appointmentId: appointmentId.toString(),
                            previousStatus: appointment.status,
                            newStatus: newStatus,
                        });
                        return [2 /*return*/, updated];
                    case 5:
                        error_4 = _a.sent();
                        logger.error('Failed to transition appointment status', {
                            appointmentId: appointmentId.toString(),
                            newStatus: newStatus,
                            error: error_4 instanceof Error ? error_4.message : String(error_4),
                        });
                        throw error_4;
                    case 6: return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Get appointment availability for a therapist on a specific date
     */
    AppointmentBusinessLogicService.prototype.getTherapistAvailability = function (therapistId, date) {
        return __awaiter(this, void 0, void 0, function () {
            var dayStart, dayEnd, appointments, workingHourStart, workingHourEnd, slotDuration, availableSlots, currentTime_1, dayEndTime, _loop_1, bookedSlots, error_5;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, , 3]);
                        logger.info('Getting therapist availability', {
                            therapistId: therapistId,
                            date: date.toISOString(),
                        });
                        dayStart = new Date(date);
                        dayStart.setHours(0, 0, 0, 0);
                        dayEnd = new Date(date);
                        dayEnd.setHours(23, 59, 59, 999);
                        return [4 /*yield*/, this.prisma.appointment.findMany({
                                where: {
                                    therapistId: therapistId,
                                    startTime: {
                                        gte: dayStart,
                                        lte: dayEnd,
                                    },
                                    status: {
                                        in: ['scheduled', 'confirmed', 'in-progress'],
                                    },
                                },
                                include: {
                                    client: true,
                                },
                                orderBy: { startTime: 'asc' },
                            })];
                    case 1:
                        appointments = _a.sent();
                        workingHourStart = 9;
                        workingHourEnd = 17;
                        slotDuration = 30;
                        availableSlots = [];
                        currentTime_1 = new Date(dayStart);
                        currentTime_1.setHours(workingHourStart, 0, 0, 0);
                        dayEndTime = new Date(dayStart);
                        dayEndTime.setHours(workingHourEnd, 0, 0, 0);
                        _loop_1 = function () {
                            var slotEnd = new Date(currentTime_1);
                            slotEnd.setMinutes(slotEnd.getMinutes() + slotDuration);
                            // Check if this slot conflicts with any appointment
                            var hasConflict = appointments.some(function (apt) { return apt.startTime < slotEnd && apt.endTime > currentTime_1; });
                            if (!hasConflict) {
                                availableSlots.push({
                                    startTime: new Date(currentTime_1),
                                    endTime: new Date(slotEnd),
                                    durationMinutes: slotDuration,
                                });
                            }
                            currentTime_1 = slotEnd;
                        };
                        while (currentTime_1 < dayEndTime) {
                            _loop_1();
                        }
                        bookedSlots = appointments.map(function (apt) { return ({
                            startTime: apt.startTime,
                            endTime: apt.endTime,
                            appointmentId: apt.id,
                            clientName: apt.client
                                ? "".concat(apt.client.firstName, " ").concat(apt.client.lastName)
                                : undefined,
                        }); });
                        logger.info('Therapist availability calculated', {
                            therapistId: therapistId,
                            date: date.toISOString(),
                            availableSlotsCount: availableSlots.length,
                            bookedSlotsCount: bookedSlots.length,
                        });
                        return [2 /*return*/, {
                                date: date.toISOString().split('T')[0],
                                availableSlots: availableSlots,
                                bookedSlots: bookedSlots,
                            }];
                    case 2:
                        error_5 = _a.sent();
                        logger.error('Failed to get therapist availability', {
                            therapistId: therapistId,
                            error: error_5 instanceof Error ? error_5.message : String(error_5),
                        });
                        throw error_5;
                    case 3: return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Get upcoming appointments for a therapist
     */
    AppointmentBusinessLogicService.prototype.getUpcomingAppointmentsForTherapist = function (therapistId_1) {
        return __awaiter(this, arguments, void 0, function (therapistId, limit) {
            var appointments, error_6;
            if (limit === void 0) { limit = 10; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, , 3]);
                        logger.info('Getting upcoming appointments for therapist', {
                            therapistId: therapistId,
                            limit: limit,
                        });
                        return [4 /*yield*/, this.prisma.appointment.findMany({
                                where: {
                                    therapistId: therapistId,
                                    startTime: {
                                        gte: new Date(),
                                    },
                                    status: {
                                        in: ['scheduled', 'confirmed'],
                                    },
                                },
                                include: {
                                    client: true,
                                },
                                orderBy: { startTime: 'asc' },
                                take: limit,
                            })];
                    case 1:
                        appointments = _a.sent();
                        logger.info('Retrieved upcoming appointments for therapist', {
                            therapistId: therapistId,
                            count: appointments.length,
                        });
                        return [2 /*return*/, appointments];
                    case 2:
                        error_6 = _a.sent();
                        logger.error('Failed to get upcoming appointments for therapist', {
                            therapistId: therapistId,
                            error: error_6 instanceof Error ? error_6.message : String(error_6),
                        });
                        throw error_6;
                    case 3: return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Get upcoming appointments for a client
     */
    AppointmentBusinessLogicService.prototype.getUpcomingAppointmentsForClient = function (clientId_1) {
        return __awaiter(this, arguments, void 0, function (clientId, limit) {
            var appointments, error_7;
            if (limit === void 0) { limit = 10; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, , 3]);
                        logger.info('Getting upcoming appointments for client', {
                            clientId: clientId,
                            limit: limit,
                        });
                        return [4 /*yield*/, this.prisma.appointment.findMany({
                                where: {
                                    clientId: clientId,
                                    startTime: {
                                        gte: new Date(),
                                    },
                                    status: {
                                        in: ['scheduled', 'confirmed'],
                                    },
                                },
                                include: {
                                    therapist: true,
                                },
                                orderBy: { startTime: 'asc' },
                                take: limit,
                            })];
                    case 1:
                        appointments = _a.sent();
                        logger.info('Retrieved upcoming appointments for client', {
                            clientId: clientId,
                            count: appointments.length,
                        });
                        return [2 /*return*/, appointments];
                    case 2:
                        error_7 = _a.sent();
                        logger.error('Failed to get upcoming appointments for client', {
                            clientId: clientId,
                            error: error_7 instanceof Error ? error_7.message : String(error_7),
                        });
                        throw error_7;
                    case 3: return [2 /*return*/];
                }
            });
        });
    };
    return AppointmentBusinessLogicService;
}());
exports.AppointmentBusinessLogicService = AppointmentBusinessLogicService;
