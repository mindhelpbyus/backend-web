"use strict";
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
exports.metricsService = exports.CloudWatchMetricsService = void 0;
var client_cloudwatch_1 = require("@aws-sdk/client-cloudwatch");
/**
 * CloudWatch Metrics Service
 * Handles publishing custom metrics to CloudWatch for monitoring and alerting
 */
var CloudWatchMetricsService = /** @class */ (function () {
    function CloudWatchMetricsService(region) {
        if (region === void 0) { region = process.env.AWS_REGION || "us-east-1"; }
        this.namespace = "BedrockHealth";
        this.cloudwatch = new client_cloudwatch_1.CloudWatchClient({ region: region });
    }
    /**
     * Record database operation metrics
     */
    CloudWatchMetricsService.prototype.recordDatabaseOperation = function (operation, duration, success, recordCount) {
        return __awaiter(this, void 0, void 0, function () {
            var metricData;
            var _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        metricData = {
                            Namespace: "".concat(this.namespace, "/Database"),
                            MetricData: [
                                {
                                    MetricName: "OperationDuration",
                                    Value: duration,
                                    Unit: "Milliseconds",
                                    Timestamp: new Date(),
                                    Dimensions: [
                                        { Name: "Operation", Value: operation },
                                        { Name: "Status", Value: success ? "Success" : "Failure" }
                                    ]
                                },
                                {
                                    MetricName: "OperationCount",
                                    Value: 1,
                                    Unit: "Count",
                                    Timestamp: new Date(),
                                    Dimensions: [
                                        { Name: "Operation", Value: operation },
                                        { Name: "Status", Value: success ? "Success" : "Failure" }
                                    ]
                                }
                            ]
                        };
                        if (recordCount !== undefined) {
                            (_a = metricData.MetricData) === null || _a === void 0 ? void 0 : _a.push({
                                MetricName: "RecordsProcessed",
                                Value: recordCount,
                                Unit: "Count",
                                Timestamp: new Date(),
                                Dimensions: [{ Name: "Operation", Value: operation }]
                            });
                        }
                        return [4 /*yield*/, this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand(metricData))];
                    case 1:
                        _b.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Record data transformation metrics
     */
    CloudWatchMetricsService.prototype.recordTransformationOperation = function (transformationType_1, duration_1, recordCount_1) {
        return __awaiter(this, arguments, void 0, function (transformationType, duration, recordCount, success) {
            if (success === void 0) { success = true; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
                            Namespace: "".concat(this.namespace, "/Transformation"),
                            MetricData: [
                                {
                                    MetricName: "TransformationDuration",
                                    Value: duration,
                                    Unit: "Milliseconds",
                                    Timestamp: new Date(),
                                    Dimensions: [
                                        { Name: "Type", Value: transformationType },
                                        { Name: "Status", Value: success ? "Success" : "Failure" }
                                    ]
                                },
                                {
                                    MetricName: "RecordsTransformed",
                                    Value: recordCount,
                                    Unit: "Count",
                                    Timestamp: new Date(),
                                    Dimensions: [
                                        { Name: "Type", Value: transformationType },
                                        { Name: "Status", Value: success ? "Success" : "Failure" }
                                    ]
                                }
                            ]
                        }))];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Record API error metrics
     */
    CloudWatchMetricsService.prototype.recordApiError = function (endpoint, statusCode, errorType) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
                            Namespace: "".concat(this.namespace, "/API"),
                            MetricData: [
                                {
                                    MetricName: "ApiError",
                                    Value: 1,
                                    Unit: "Count",
                                    Timestamp: new Date(),
                                    Dimensions: [
                                        { Name: "Endpoint", Value: endpoint },
                                        { Name: "StatusCode", Value: statusCode.toString() },
                                        { Name: "ErrorType", Value: errorType }
                                    ]
                                }
                            ]
                        }))];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Record API request metrics
     */
    CloudWatchMetricsService.prototype.recordApiRequest = function (endpoint, method, statusCode, duration) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
                            Namespace: "".concat(this.namespace, "/API"),
                            MetricData: [
                                {
                                    MetricName: "RequestCount",
                                    Value: 1,
                                    Unit: "Count",
                                    Timestamp: new Date(),
                                    Dimensions: [
                                        { Name: "Endpoint", Value: endpoint },
                                        { Name: "Method", Value: method },
                                        { Name: "StatusCode", Value: statusCode.toString() }
                                    ]
                                },
                                {
                                    MetricName: "RequestDuration",
                                    Value: duration,
                                    Unit: "Milliseconds",
                                    Timestamp: new Date(),
                                    Dimensions: [
                                        { Name: "Endpoint", Value: endpoint },
                                        { Name: "Method", Value: method }
                                    ]
                                }
                            ]
                        }))];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Record connection pool metrics
     */
    CloudWatchMetricsService.prototype.recordConnectionPoolMetrics = function (activeConnections, idleConnections, maxConnections) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
                            Namespace: "".concat(this.namespace, "/ConnectionPool"),
                            MetricData: [
                                {
                                    MetricName: "ActiveConnections",
                                    Value: activeConnections,
                                    Unit: "Count",
                                    Timestamp: new Date()
                                },
                                {
                                    MetricName: "IdleConnections",
                                    Value: idleConnections,
                                    Unit: "Count",
                                    Timestamp: new Date()
                                },
                                {
                                    MetricName: "PoolUtilization",
                                    Value: (activeConnections / maxConnections) * 100,
                                    Unit: "Percent",
                                    Timestamp: new Date()
                                }
                            ]
                        }))];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Record query performance metrics
     */
    CloudWatchMetricsService.prototype.recordQueryPerformance = function (queryType_1, duration_1, rowsAffected_1) {
        return __awaiter(this, arguments, void 0, function (queryType, duration, rowsAffected, success) {
            if (success === void 0) { success = true; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
                            Namespace: "".concat(this.namespace, "/Query"),
                            MetricData: [
                                {
                                    MetricName: "QueryDuration",
                                    Value: duration,
                                    Unit: "Milliseconds",
                                    Timestamp: new Date(),
                                    Dimensions: [
                                        { Name: "QueryType", Value: queryType },
                                        { Name: "Status", Value: success ? "Success" : "Failure" }
                                    ]
                                },
                                {
                                    MetricName: "RowsAffected",
                                    Value: rowsAffected,
                                    Unit: "Count",
                                    Timestamp: new Date(),
                                    Dimensions: [{ Name: "QueryType", Value: queryType }]
                                }
                            ]
                        }))];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Record data validation metrics
     */
    CloudWatchMetricsService.prototype.recordDataValidation = function (validationType, recordsChecked, recordsValid, recordsInvalid) {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
                            Namespace: "".concat(this.namespace, "/DataValidation"),
                            MetricData: [
                                {
                                    MetricName: "RecordsChecked",
                                    Value: recordsChecked,
                                    Unit: "Count",
                                    Timestamp: new Date(),
                                    Dimensions: [{ Name: "ValidationType", Value: validationType }]
                                },
                                {
                                    MetricName: "RecordsValid",
                                    Value: recordsValid,
                                    Unit: "Count",
                                    Timestamp: new Date(),
                                    Dimensions: [{ Name: "ValidationType", Value: validationType }]
                                },
                                {
                                    MetricName: "RecordsInvalid",
                                    Value: recordsInvalid,
                                    Unit: "Count",
                                    Timestamp: new Date(),
                                    Dimensions: [{ Name: "ValidationType", Value: validationType }]
                                },
                                {
                                    MetricName: "ValidationSuccessRate",
                                    Value: (recordsValid / recordsChecked) * 100,
                                    Unit: "Percent",
                                    Timestamp: new Date(),
                                    Dimensions: [{ Name: "ValidationType", Value: validationType }]
                                }
                            ]
                        }))];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Record migration metrics
     */
    CloudWatchMetricsService.prototype.recordMigrationProgress = function (recordsProcessed_1, recordsTotal_1, duration_1) {
        return __awaiter(this, arguments, void 0, function (recordsProcessed, recordsTotal, duration, success) {
            if (success === void 0) { success = true; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
                            Namespace: "".concat(this.namespace, "/Migration"),
                            MetricData: [
                                {
                                    MetricName: "RecordsProcessed",
                                    Value: recordsProcessed,
                                    Unit: "Count",
                                    Timestamp: new Date()
                                },
                                {
                                    MetricName: "RecordsTotal",
                                    Value: recordsTotal,
                                    Unit: "Count",
                                    Timestamp: new Date()
                                },
                                {
                                    MetricName: "ProgressPercentage",
                                    Value: (recordsProcessed / recordsTotal) * 100,
                                    Unit: "Percent",
                                    Timestamp: new Date()
                                },
                                {
                                    MetricName: "MigrationDuration",
                                    Value: duration,
                                    Unit: "Seconds",
                                    Timestamp: new Date(),
                                    Dimensions: [
                                        { Name: "Status", Value: success ? "Success" : "Failure" }
                                    ]
                                }
                            ]
                        }))];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Record error metrics
     */
    CloudWatchMetricsService.prototype.recordError = function (errorType, errorMessage, context) {
        return __awaiter(this, void 0, void 0, function () {
            var dimensions;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        dimensions = [{ Name: "ErrorType", Value: errorType }];
                        if (context === null || context === void 0 ? void 0 : context.endpoint) {
                            dimensions.push({ Name: "Endpoint", Value: context.endpoint });
                        }
                        if (context === null || context === void 0 ? void 0 : context.operation) {
                            dimensions.push({ Name: "Operation", Value: context.operation });
                        }
                        return [4 /*yield*/, this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
                                Namespace: "".concat(this.namespace, "/Errors"),
                                MetricData: [
                                    {
                                        MetricName: "ErrorCount",
                                        Value: 1,
                                        Unit: "Count",
                                        Timestamp: new Date(),
                                        Dimensions: dimensions
                                    }
                                ]
                            }))];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    /**
     * Record custom metric
     */
    CloudWatchMetricsService.prototype.recordCustomMetric = function (metricName_1, value_1) {
        return __awaiter(this, arguments, void 0, function (metricName, value, unit, dimensions) {
            var metricDimensions;
            if (unit === void 0) { unit = "None"; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        metricDimensions = dimensions
                            ? Object.entries(dimensions).map(function (_a) {
                                var name = _a[0], value = _a[1];
                                return ({
                                    Name: name,
                                    Value: value
                                });
                            })
                            : undefined;
                        return [4 /*yield*/, this.cloudwatch.send(new client_cloudwatch_1.PutMetricDataCommand({
                                Namespace: this.namespace,
                                MetricData: [
                                    {
                                        MetricName: metricName,
                                        Value: value,
                                        Unit: unit,
                                        Timestamp: new Date(),
                                        Dimensions: metricDimensions
                                    }
                                ]
                            }))];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    return CloudWatchMetricsService;
}());
exports.CloudWatchMetricsService = CloudWatchMetricsService;
// Export singleton instance
exports.metricsService = new CloudWatchMetricsService();
