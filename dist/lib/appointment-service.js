"use strict";
/**
 * Appointment Service Layer
 * Handles all database operations for appointments
 * Abstracts Prisma queries from Lambda handlers
 */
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
exports.AppointmentService = void 0;
/**
 * Standard include configuration for appointment queries
 * Loads client and therapist relations with nested therapistProfile
 */
var APPOINTMENT_INCLUDE = {
    client: true, // Include full client user data
    therapist: {
        include: {
            therapistProfile: true // Include nested therapist profile data
        }
    }
};
var AppointmentService = /** @class */ (function () {
    function AppointmentService(prisma) {
        this.prisma = prisma;
    }
    /**
     * Create a new appointment
     */
    AppointmentService.prototype.createAppointment = function (data) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, this.prisma.appointment.create({
                        data: {
                            therapistId: data.therapistId,
                            clientId: data.clientId,
                            startTime: data.startTime,
                            endTime: data.endTime,
                            type: data.type,
                            organizationId: data.organizationId,
                            notes: data.notes,
                            videoRoomUrl: data.videoRoomUrl,
                            videoRoomId: data.videoRoomId,
                            status: 'scheduled',
                        },
                    })];
            });
        });
    };
    /**
     * Create a new appointment with validation
     * Checks for scheduling conflicts before creating
     */
    AppointmentService.prototype.createAppointmentWithValidation = function (data) {
        return __awaiter(this, void 0, void 0, function () {
            var hasConflict;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.hasSchedulingConflict(data.therapistId, data.startTime, data.endTime)];
                    case 1:
                        hasConflict = _a.sent();
                        if (hasConflict) {
                            throw new Error("Scheduling conflict detected for therapist ".concat(data.therapistId, " at ").concat(data.startTime.toISOString()));
                        }
                        // Create the appointment
                        return [2 /*return*/, this.createAppointment(data)];
                }
            });
        });
    };
    /**
     * Get all appointments with pagination
     */
    AppointmentService.prototype.getAppointments = function () {
        return __awaiter(this, arguments, void 0, function (limit, offset, filters) {
            var where, _a, appointments, total;
            if (limit === void 0) { limit = 20; }
            if (offset === void 0) { offset = 0; }
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        where = {};
                        if (filters === null || filters === void 0 ? void 0 : filters.therapistId) {
                            where.therapistId = filters.therapistId;
                        }
                        if (filters === null || filters === void 0 ? void 0 : filters.clientId) {
                            where.clientId = filters.clientId;
                        }
                        if (filters === null || filters === void 0 ? void 0 : filters.status) {
                            where.status = filters.status;
                        }
                        if ((filters === null || filters === void 0 ? void 0 : filters.startDate) || (filters === null || filters === void 0 ? void 0 : filters.endDate)) {
                            where.startTime = {};
                            if (filters.startDate) {
                                where.startTime.gte = filters.startDate;
                            }
                            if (filters.endDate) {
                                where.startTime.lte = filters.endDate;
                            }
                        }
                        return [4 /*yield*/, Promise.all([
                                this.prisma.appointment.findMany({
                                    where: where,
                                    include: APPOINTMENT_INCLUDE,
                                    take: Math.min(limit, 100),
                                    skip: offset,
                                    orderBy: { startTime: 'desc' },
                                }),
                                this.prisma.appointment.count({ where: where }),
                            ])];
                    case 1:
                        _a = _b.sent(), appointments = _a[0], total = _a[1];
                        return [2 /*return*/, { appointments: appointments, total: total }];
                }
            });
        });
    };
    /**
     * Get appointment by ID
     */
    AppointmentService.prototype.getAppointmentById = function (id) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, this.prisma.appointment.findUnique({
                        where: { id: id },
                        include: APPOINTMENT_INCLUDE,
                    })];
            });
        });
    };
    /**
     * Get appointments for a therapist
     */
    AppointmentService.prototype.getTherapistAppointments = function (therapistId_1) {
        return __awaiter(this, arguments, void 0, function (therapistId, limit, filters) {
            var where;
            if (limit === void 0) { limit = 20; }
            return __generator(this, function (_a) {
                where = { therapistId: therapistId };
                if (filters === null || filters === void 0 ? void 0 : filters.status) {
                    where.status = filters.status;
                }
                if ((filters === null || filters === void 0 ? void 0 : filters.startDate) || (filters === null || filters === void 0 ? void 0 : filters.endDate)) {
                    where.startTime = {};
                    if (filters.startDate) {
                        where.startTime.gte = filters.startDate;
                    }
                    if (filters.endDate) {
                        where.startTime.lte = filters.endDate;
                    }
                }
                return [2 /*return*/, this.prisma.appointment.findMany({
                        where: where,
                        include: APPOINTMENT_INCLUDE,
                        take: Math.min(limit, 100),
                        orderBy: { startTime: 'asc' },
                    })];
            });
        });
    };
    /**
     * Get appointments for a client
     */
    AppointmentService.prototype.getClientAppointments = function (clientId_1) {
        return __awaiter(this, arguments, void 0, function (clientId, limit, filters) {
            var where;
            if (limit === void 0) { limit = 20; }
            return __generator(this, function (_a) {
                where = { clientId: clientId };
                if (filters === null || filters === void 0 ? void 0 : filters.status) {
                    where.status = filters.status;
                }
                if ((filters === null || filters === void 0 ? void 0 : filters.startDate) || (filters === null || filters === void 0 ? void 0 : filters.endDate)) {
                    where.startTime = {};
                    if (filters.startDate) {
                        where.startTime.gte = filters.startDate;
                    }
                    if (filters.endDate) {
                        where.startTime.lte = filters.endDate;
                    }
                }
                return [2 /*return*/, this.prisma.appointment.findMany({
                        where: where,
                        include: APPOINTMENT_INCLUDE,
                        take: Math.min(limit, 100),
                        orderBy: { startTime: 'asc' },
                    })];
            });
        });
    };
    /**
     * Update appointment
     */
    AppointmentService.prototype.updateAppointment = function (id, data) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, this.prisma.appointment.update({
                        where: { id: id },
                        data: data,
                    })];
            });
        });
    };
    /**
     * Cancel appointment
     */
    AppointmentService.prototype.cancelAppointment = function (id, data) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, this.prisma.appointment.update({
                        where: { id: id },
                        data: {
                            status: 'cancelled',
                            cancelledAt: new Date(),
                            cancelledBy: data.cancelledBy,
                            cancellationReason: data.cancellationReason,
                        },
                    })];
            });
        });
    };
    /**
     * Delete appointment
     */
    AppointmentService.prototype.deleteAppointment = function (id) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, this.prisma.appointment.delete({
                        where: { id: id },
                    })];
            });
        });
    };
    /**
     * Check for scheduling conflicts
     * Returns true if there's a conflict, false otherwise
     */
    AppointmentService.prototype.hasSchedulingConflict = function (therapistId, startTime, endTime, excludeAppointmentId) {
        return __awaiter(this, void 0, void 0, function () {
            var where, conflict;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        where = {
                            therapistId: therapistId,
                            status: { not: 'cancelled' },
                            OR: [
                                {
                                    startTime: { lt: endTime },
                                    endTime: { gt: startTime },
                                },
                            ],
                        };
                        if (excludeAppointmentId) {
                            where.NOT = { id: excludeAppointmentId };
                        }
                        return [4 /*yield*/, this.prisma.appointment.findFirst({
                                where: where,
                                select: { id: true },
                            })];
                    case 1:
                        conflict = _a.sent();
                        return [2 /*return*/, !!conflict];
                }
            });
        });
    };
    /**
     * Get available time slots for a therapist
     */
    AppointmentService.prototype.getAvailableSlots = function (therapistId_1, date_1) {
        return __awaiter(this, arguments, void 0, function (therapistId, date, slotDurationMinutes) {
            var dayStart, dayEnd, appointments, slots, workStart, workEnd, currentSlotStart, _loop_1;
            if (slotDurationMinutes === void 0) { slotDurationMinutes = 60; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        dayStart = new Date(date);
                        dayStart.setHours(0, 0, 0, 0);
                        dayEnd = new Date(date);
                        dayEnd.setHours(23, 59, 59, 999);
                        return [4 /*yield*/, this.prisma.appointment.findMany({
                                where: {
                                    therapistId: therapistId,
                                    startTime: { gte: dayStart, lte: dayEnd },
                                    status: { not: 'cancelled' },
                                },
                                orderBy: { startTime: 'asc' },
                                select: { startTime: true, endTime: true },
                            })];
                    case 1:
                        appointments = _a.sent();
                        slots = [];
                        workStart = new Date(date);
                        workStart.setHours(9, 0, 0, 0);
                        workEnd = new Date(date);
                        workEnd.setHours(17, 0, 0, 0);
                        currentSlotStart = new Date(workStart);
                        _loop_1 = function () {
                            var currentSlotEnd = new Date(currentSlotStart.getTime() + slotDurationMinutes * 60 * 1000);
                            // Check if slot conflicts with any appointment
                            var hasConflict = appointments.some(function (apt) {
                                return currentSlotStart < apt.endTime && currentSlotEnd > apt.startTime;
                            });
                            if (!hasConflict) {
                                slots.push({
                                    startTime: new Date(currentSlotStart),
                                    endTime: new Date(currentSlotEnd),
                                });
                            }
                            currentSlotStart = new Date(currentSlotStart.getTime() + slotDurationMinutes * 60 * 1000);
                        };
                        while (currentSlotStart.getTime() + slotDurationMinutes * 60 * 1000 <= workEnd.getTime()) {
                            _loop_1();
                        }
                        return [2 /*return*/, slots];
                }
            });
        });
    };
    /**
     * Update appointment status
     */
    AppointmentService.prototype.updateAppointmentStatus = function (id, status) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, this.prisma.appointment.update({
                        where: { id: id },
                        data: { status: status },
                    })];
            });
        });
    };
    /**
     * Confirm appointment
     */
    AppointmentService.prototype.confirmAppointment = function (id) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, this.updateAppointmentStatus(id, 'confirmed')];
            });
        });
    };
    /**
     * Mark appointment as completed
     */
    AppointmentService.prototype.completeAppointment = function (id) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, this.updateAppointmentStatus(id, 'completed')];
            });
        });
    };
    /**
     * Mark appointment as no-show
     */
    AppointmentService.prototype.markNoShow = function (id) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, this.updateAppointmentStatus(id, 'no-show')];
            });
        });
    };
    /**
     * Check if appointment exists
     */
    AppointmentService.prototype.appointmentExists = function (id) {
        return __awaiter(this, void 0, void 0, function () {
            var appointment;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.prisma.appointment.findUnique({
                            where: { id: id },
                            select: { id: true },
                        })];
                    case 1:
                        appointment = _a.sent();
                        return [2 /*return*/, !!appointment];
                }
            });
        });
    };
    /**
     * Get appointment count
     */
    AppointmentService.prototype.getAppointmentCount = function () {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, this.prisma.appointment.count()];
            });
        });
    };
    /**
     * Get upcoming appointments for therapist
     */
    AppointmentService.prototype.getUpcomingAppointments = function (therapistId_1) {
        return __awaiter(this, arguments, void 0, function (therapistId, limit) {
            var now;
            if (limit === void 0) { limit = 20; }
            return __generator(this, function (_a) {
                now = new Date();
                return [2 /*return*/, this.prisma.appointment.findMany({
                        where: {
                            therapistId: therapistId,
                            startTime: { gte: now },
                            status: { in: ['scheduled', 'confirmed'] },
                        },
                        take: Math.min(limit, 100),
                        orderBy: { startTime: 'asc' },
                    })];
            });
        });
    };
    /**
     * Get past appointments for therapist
     */
    AppointmentService.prototype.getPastAppointments = function (therapistId_1) {
        return __awaiter(this, arguments, void 0, function (therapistId, limit) {
            var now;
            if (limit === void 0) { limit = 20; }
            return __generator(this, function (_a) {
                now = new Date();
                return [2 /*return*/, this.prisma.appointment.findMany({
                        where: {
                            therapistId: therapistId,
                            startTime: { lt: now },
                        },
                        take: Math.min(limit, 100),
                        orderBy: { startTime: 'desc' },
                    })];
            });
        });
    };
    return AppointmentService;
}());
exports.AppointmentService = AppointmentService;
