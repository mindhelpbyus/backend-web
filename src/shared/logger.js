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
exports.withLogging = exports.PerformanceMonitor = exports.createLogger = exports.Logger = exports.LogLevel = void 0;
var LogLevel;
(function (LogLevel) {
    LogLevel[LogLevel["DEBUG"] = 0] = "DEBUG";
    LogLevel[LogLevel["INFO"] = 1] = "INFO";
    LogLevel[LogLevel["WARN"] = 2] = "WARN";
    LogLevel[LogLevel["ERROR"] = 3] = "ERROR";
})(LogLevel || (exports.LogLevel = LogLevel = {}));
var Logger = /** @class */ (function () {
    function Logger(service, environment) {
        if (environment === void 0) { environment = process.env.NODE_ENV || 'development'; }
        this.service = service;
        this.environment = environment;
        this.logLevel = this.getLogLevel();
    }
    Logger.prototype.getLogLevel = function () {
        var _a;
        var level = ((_a = process.env.LOG_LEVEL) === null || _a === void 0 ? void 0 : _a.toUpperCase()) || 'INFO';
        switch (level) {
            case 'DEBUG': return LogLevel.DEBUG;
            case 'INFO': return LogLevel.INFO;
            case 'WARN': return LogLevel.WARN;
            case 'ERROR': return LogLevel.ERROR;
            default: return LogLevel.INFO;
        }
    };
    Logger.prototype.shouldLog = function (level) {
        return level >= this.logLevel;
    };
    Logger.prototype.createLogEntry = function (level, message, context, error) {
        var entry = {
            timestamp: new Date().toISOString(),
            level: level,
            message: message,
            service: this.service,
            environment: this.environment
        };
        if (context) {
            entry.context = context;
        }
        if (error) {
            entry.error = {
                name: error.name,
                message: error.message,
                stack: error.stack
            };
        }
        return entry;
    };
    Logger.prototype.log = function (level, levelName, message, context, error) {
        if (!this.shouldLog(level))
            return;
        var entry = this.createLogEntry(levelName, message, context, error);
        // In production, use structured JSON logging
        if (this.environment === 'production') {
            console.log(JSON.stringify(entry));
        }
        else {
            // In development, use more readable format
            var contextStr = context ? " | Context: ".concat(JSON.stringify(context)) : '';
            var errorStr = error ? " | Error: ".concat(error.message) : '';
            console.log("[".concat(entry.timestamp, "] ").concat(levelName, ": ").concat(message).concat(contextStr).concat(errorStr));
        }
    };
    Logger.prototype.debug = function (message, context) {
        this.log(LogLevel.DEBUG, 'DEBUG', message, context);
    };
    Logger.prototype.info = function (message, context) {
        this.log(LogLevel.INFO, 'INFO', message, context);
    };
    Logger.prototype.warn = function (message, context, error) {
        this.log(LogLevel.WARN, 'WARN', message, context, error);
    };
    Logger.prototype.error = function (message, context, error) {
        this.log(LogLevel.ERROR, 'ERROR', message, context, error);
    };
    // Convenience methods for common operations
    Logger.prototype.logRequest = function (method, path, context) {
        this.info("Incoming ".concat(method, " request"), __assign(__assign({}, context), { method: method, path: path, operation: 'request_start' }));
    };
    Logger.prototype.logResponse = function (method, path, statusCode, duration, context) {
        var message = "".concat(method, " ").concat(path, " - ").concat(statusCode);
        var logContext = __assign(__assign({}, context), { method: method, path: path, statusCode: statusCode, duration: duration, operation: 'request_complete' });
        if (statusCode >= 400) {
            this.error(message, logContext);
        }
        else if (statusCode >= 300) {
            this.warn(message, logContext);
        }
        else {
            this.info(message, logContext);
        }
    };
    Logger.prototype.logDatabaseOperation = function (operation, table, success, duration, context) {
        var message = "Database ".concat(operation, " on ").concat(table, " - ").concat(success ? 'SUCCESS' : 'FAILED');
        var logContext = __assign(__assign({}, context), { operation: "db_".concat(operation), table: table, duration: duration, success: success });
        if (success) {
            this.info(message, logContext);
        }
        else {
            this.error(message, logContext);
        }
    };
    Logger.prototype.logAuthentication = function (success, userId, reason, context) {
        var message = success ? 'Authentication successful' : "Authentication failed: ".concat(reason);
        var logContext = __assign(__assign({}, context), { userId: userId, operation: 'authentication', success: success, reason: reason });
        if (success) {
            this.info(message, logContext);
        }
        else {
            this.warn(message, logContext);
        }
    };
    Logger.prototype.logValidationError = function (errors, context) {
        this.warn('Validation failed', __assign(__assign({}, context), { operation: 'validation', errors: errors }));
    };
    Logger.prototype.logBusinessLogic = function (operation, success, details, context) {
        var message = "Business operation: ".concat(operation, " - ").concat(success ? 'SUCCESS' : 'FAILED');
        var logContext = __assign(__assign({}, context), { operation: "business_".concat(operation), success: success, details: details });
        if (success) {
            this.info(message, logContext);
        }
        else {
            this.error(message, logContext);
        }
    };
    return Logger;
}());
exports.Logger = Logger;
// Create service-specific loggers
var createLogger = function (service) {
    return new Logger(service);
};
exports.createLogger = createLogger;
// Performance monitoring utility
var PerformanceMonitor = /** @class */ (function () {
    function PerformanceMonitor(logger, operation, context) {
        if (context === void 0) { context = {}; }
        this.logger = logger;
        this.operation = operation;
        this.context = context;
        this.startTime = Date.now();
        this.logger.debug("Starting operation: ".concat(operation), __assign(__assign({}, context), { operation: "".concat(operation, "_start") }));
    }
    PerformanceMonitor.prototype.end = function (success, additionalContext) {
        if (success === void 0) { success = true; }
        var duration = Date.now() - this.startTime;
        var message = "Operation ".concat(this.operation, " completed in ").concat(duration, "ms - ").concat(success ? 'SUCCESS' : 'FAILED');
        var logContext = __assign(__assign(__assign({}, this.context), additionalContext), { operation: "".concat(this.operation, "_complete"), duration: duration, success: success });
        if (success) {
            this.logger.info(message, logContext);
        }
        else {
            this.logger.error(message, logContext);
        }
        return duration;
    };
    PerformanceMonitor.prototype.endWithError = function (error, additionalContext) {
        var duration = Date.now() - this.startTime;
        this.logger.error("Operation ".concat(this.operation, " failed after ").concat(duration, "ms"), __assign(__assign(__assign({}, this.context), additionalContext), { operation: "".concat(this.operation, "_error"), duration: duration }), error);
        return duration;
    };
    return PerformanceMonitor;
}());
exports.PerformanceMonitor = PerformanceMonitor;
// Middleware for Lambda request/response logging
var withLogging = function (handler, logger) {
    return function (event, context) { return __awaiter(void 0, void 0, void 0, function () {
        var requestId, startTime, method, path, userAgent, ip, logContext, result, duration, error_1, duration;
        var _a, _b, _c, _d, _e, _f, _g;
        return __generator(this, function (_h) {
            switch (_h.label) {
                case 0:
                    requestId = context.awsRequestId;
                    startTime = Date.now();
                    method = ((_b = (_a = event.requestContext) === null || _a === void 0 ? void 0 : _a.http) === null || _b === void 0 ? void 0 : _b.method) || 'UNKNOWN';
                    path = event.rawPath || ((_d = (_c = event.requestContext) === null || _c === void 0 ? void 0 : _c.http) === null || _d === void 0 ? void 0 : _d.path) || 'UNKNOWN';
                    userAgent = ((_e = event.headers) === null || _e === void 0 ? void 0 : _e['user-agent']) || 'UNKNOWN';
                    ip = ((_g = (_f = event.requestContext) === null || _f === void 0 ? void 0 : _f.http) === null || _g === void 0 ? void 0 : _g.sourceIp) || 'UNKNOWN';
                    logContext = {
                        requestId: requestId,
                        method: method,
                        path: path,
                        userAgent: userAgent,
                        ip: ip
                    };
                    logger.logRequest(method, path, logContext);
                    _h.label = 1;
                case 1:
                    _h.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, handler(event, context)];
                case 2:
                    result = _h.sent();
                    duration = Date.now() - startTime;
                    logger.logResponse(method, path, result.statusCode || 200, duration, __assign(__assign({}, logContext), { responseSize: result.body ? result.body.length : 0 }));
                    return [2 /*return*/, result];
                case 3:
                    error_1 = _h.sent();
                    duration = Date.now() - startTime;
                    logger.error('Unhandled error in Lambda handler', __assign(__assign({}, logContext), { duration: duration }), error_1);
                    // Re-throw the error to maintain original behavior
                    throw error_1;
                case 4: return [2 /*return*/];
            }
        });
    }); };
};
exports.withLogging = withLogging;
