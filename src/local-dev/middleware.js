"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.securityHeadersMiddleware = exports.rateLimitMiddleware = exports.requestLoggingMiddleware = exports.errorHandlingMiddleware = exports.corsMiddleware = exports.responseFormattingMiddleware = exports.timeoutMiddleware = exports.validationMiddleware = exports.authMiddleware = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const config_manager_1 = require("./config-manager");
const logger_1 = require("../../shared/logger");
const logger = (0, logger_1.createLogger)('middleware');
const config = config_manager_1.configManager.loadConfig();
/**
 * Authentication middleware for local development
 * In local mode, this provides mock authentication
 */
const authMiddleware = (req, res, next) => {
    const requestId = req.headers['x-request-id'];
    // Skip authentication for health checks and OPTIONS requests
    if (req.path === '/health' || req.method === 'OPTIONS') {
        return next();
    }
    const authHeader = req.headers.authorization;
    if (config.name === 'local') {
        // In local development, provide mock authentication
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            logger.debug('No auth header in local mode, providing mock user', { requestId });
            // Provide a mock user for local development
            req.user = {
                id: 'local-user-123',
                email: 'developer@local.dev',
                role: 'developer',
                permissions: ['read', 'write', 'admin']
            };
            return next();
        }
        // Try to decode the token if provided
        try {
            const token = authHeader.substring(7);
            const decoded = jsonwebtoken_1.default.decode(token);
            if (decoded && typeof decoded === 'object') {
                req.user = decoded;
                logger.debug('Decoded JWT token in local mode', { requestId, userId: decoded.sub });
            }
            else {
                // Fallback to mock user
                req.user = {
                    id: 'local-user-123',
                    email: 'developer@local.dev',
                    role: 'developer',
                    permissions: ['read', 'write', 'admin']
                };
            }
            return next();
        }
        catch (error) {
            logger.warn('Invalid JWT token in local mode, using mock user', { requestId }, error);
            req.user = {
                id: 'local-user-123',
                email: 'developer@local.dev',
                role: 'developer',
                permissions: ['read', 'write', 'admin']
            };
            return next();
        }
    }
    else {
        // In non-local environments, require proper authentication
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            logger.warn('Missing or invalid authorization header', { requestId });
            return res.status(401).json({
                error: 'UNAUTHORIZED',
                message: 'Missing or invalid authorization header',
                requestId,
                timestamp: new Date().toISOString()
            });
        }
        try {
            const token = authHeader.substring(7);
            const secret = process.env.JWT_SECRET || 'local-development-secret';
            const decoded = jsonwebtoken_1.default.verify(token, secret);
            req.user = decoded;
            logger.debug('JWT token verified successfully', { requestId });
            return next();
        }
        catch (error) {
            logger.warn('JWT token verification failed', { requestId }, error);
            return res.status(401).json({
                error: 'UNAUTHORIZED',
                message: 'Invalid or expired token',
                requestId,
                timestamp: new Date().toISOString()
            });
        }
    }
};
exports.authMiddleware = authMiddleware;
/**
 * Request validation middleware
 */
const validationMiddleware = (req, res, next) => {
    var _a;
    const requestId = req.headers['x-request-id'];
    // Validate request size
    const contentLength = parseInt(req.headers['content-length'] || '0');
    const maxSize = parseInt(((_a = process.env.MAX_REQUEST_SIZE) === null || _a === void 0 ? void 0 : _a.replace(/\D/g, '')) || '1048576'); // 1MB default
    if (contentLength > maxSize) {
        logger.warn('Request too large', { requestId, contentLength, maxSize });
        return res.status(413).json({
            error: 'PAYLOAD_TOO_LARGE',
            message: 'Request payload too large',
            maxSize: `${maxSize} bytes`,
            requestId,
            timestamp: new Date().toISOString()
        });
    }
    // Validate Content-Type for POST/PUT requests
    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
        const contentType = req.headers['content-type'];
        if (contentType && !contentType.includes('application/json') && !contentType.includes('application/x-www-form-urlencoded')) {
            logger.warn('Unsupported content type', { requestId, contentType });
            return res.status(415).json({
                error: 'UNSUPPORTED_MEDIA_TYPE',
                message: 'Unsupported content type',
                supportedTypes: ['application/json', 'application/x-www-form-urlencoded'],
                requestId,
                timestamp: new Date().toISOString()
            });
        }
    }
    // Validate required headers
    const requiredHeaders = ['user-agent'];
    for (const header of requiredHeaders) {
        if (!req.headers[header]) {
            logger.warn('Missing required header', { requestId, header });
            return res.status(400).json({
                error: 'BAD_REQUEST',
                message: `Missing required header: ${header}`,
                requestId,
                timestamp: new Date().toISOString()
            });
        }
    }
    logger.debug('Request validation passed', { requestId });
    next();
};
exports.validationMiddleware = validationMiddleware;
/**
 * Request timeout middleware
 */
const timeoutMiddleware = (timeout = 30000) => {
    return (req, res, next) => {
        const requestId = req.headers['x-request-id'];
        // Set timeout
        const timer = setTimeout(() => {
            if (!res.headersSent) {
                logger.warn('Request timeout', { requestId, timeout });
                res.status(408).json({
                    error: 'REQUEST_TIMEOUT',
                    message: 'Request timeout',
                    timeout: `${timeout}ms`,
                    requestId,
                    timestamp: new Date().toISOString()
                });
            }
        }, timeout);
        // Clear timeout when response is sent
        res.on('finish', () => {
            clearTimeout(timer);
        });
        next();
    };
};
exports.timeoutMiddleware = timeoutMiddleware;
/**
 * Response formatting middleware
 */
const responseFormattingMiddleware = (req, res, next) => {
    const requestId = req.headers['x-request-id'];
    // Override res.json to add standard fields
    const originalJson = res.json;
    res.json = function (body) {
        // Add standard response fields
        if (body && typeof body === 'object' && !Array.isArray(body)) {
            body.requestId = body.requestId || requestId;
            body.timestamp = body.timestamp || new Date().toISOString();
            // Add environment info in local mode
            if (config.name === 'local') {
                body.environment = 'local';
            }
        }
        return originalJson.call(this, body);
    };
    next();
};
exports.responseFormattingMiddleware = responseFormattingMiddleware;
/**
 * CORS middleware with comprehensive configuration
 */
const corsMiddleware = (req, res, next) => {
    var _a;
    const origin = req.headers.origin;
    const allowedOrigins = ((_a = process.env.CORS_ORIGINS) === null || _a === void 0 ? void 0 : _a.split(',')) || ['*'];
    // Set CORS headers
    if (allowedOrigins.includes('*') || (origin && allowedOrigins.includes(origin))) {
        res.header('Access-Control-Allow-Origin', origin || '*');
    }
    res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS,PATCH');
    res.header('Access-Control-Allow-Headers', [
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'X-Api-Key',
        'X-Amz-Date',
        'X-Amz-Security-Token',
        'X-Request-ID'
    ].join(','));
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Max-Age', '86400'); // 24 hours
    // Handle preflight requests
    if (req.method === 'OPTIONS') {
        logger.debug('CORS preflight request', {
            requestId: req.headers['x-request-id'],
            origin,
            method: req.headers['access-control-request-method']
        });
        return res.status(200).json({
            message: 'CORS preflight successful',
            allowedMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
            allowedHeaders: [
                'Content-Type',
                'Authorization',
                'X-Requested-With',
                'X-Api-Key',
                'X-Amz-Date',
                'X-Amz-Security-Token',
                'X-Request-ID'
            ]
        });
    }
    next();
};
exports.corsMiddleware = corsMiddleware;
/**
 * Error handling middleware
 */
const errorHandlingMiddleware = (err, req, res, next) => {
    const requestId = req.headers['x-request-id'];
    logger.error('Unhandled middleware error', { requestId }, err);
    // Handle specific error types
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({
            error: 'BAD_REQUEST',
            message: 'Invalid JSON in request body',
            requestId,
            timestamp: new Date().toISOString()
        });
    }
    if (err.type === 'entity.too.large') {
        return res.status(413).json({
            error: 'PAYLOAD_TOO_LARGE',
            message: 'Request payload too large',
            requestId,
            timestamp: new Date().toISOString()
        });
    }
    if (err.code === 'ECONNREFUSED') {
        return res.status(503).json({
            error: 'SERVICE_UNAVAILABLE',
            message: 'Backend service unavailable',
            requestId,
            timestamp: new Date().toISOString()
        });
    }
    // Generic error response
    const statusCode = err.statusCode || err.status || 500;
    const message = config.name === 'local' ? err.message : 'Internal server error';
    res.status(statusCode).json({
        error: 'INTERNAL_SERVER_ERROR',
        message,
        requestId,
        timestamp: new Date().toISOString(),
        ...(config.name === 'local' && { stack: err.stack })
    });
};
exports.errorHandlingMiddleware = errorHandlingMiddleware;
/**
 * Request logging middleware
 */
const requestLoggingMiddleware = (req, res, next) => {
    const startTime = Date.now();
    const requestId = req.headers['x-request-id'];
    req.startTime = startTime;
    logger.info('Request started', {
        requestId,
        method: req.method,
        path: req.path,
        query: req.query,
        userAgent: req.get('User-Agent'),
        ip: req.ip,
        contentLength: req.get('Content-Length')
    });
    // Log response when finished
    res.on('finish', () => {
        const duration = Date.now() - startTime;
        logger.info('Request completed', {
            requestId,
            method: req.method,
            path: req.path,
            statusCode: res.statusCode,
            duration: `${duration}ms`,
            contentLength: res.get('Content-Length')
        });
    });
    next();
};
exports.requestLoggingMiddleware = requestLoggingMiddleware;
/**
 * Rate limiting middleware (simple implementation for local development)
 */
const rateLimitMiddleware = (maxRequests = 100, windowMs = 60000) => {
    const requests = new Map();
    return (req, res, next) => {
        const requestId = req.headers['x-request-id'];
        const clientId = req.ip || 'unknown';
        const now = Date.now();
        // Clean up expired entries
        for (const [key, value] of requests.entries()) {
            if (now > value.resetTime) {
                requests.delete(key);
            }
        }
        // Get or create client entry
        let clientData = requests.get(clientId);
        if (!clientData || now > clientData.resetTime) {
            clientData = { count: 0, resetTime: now + windowMs };
            requests.set(clientId, clientData);
        }
        // Check rate limit
        if (clientData.count >= maxRequests) {
            logger.warn('Rate limit exceeded', { requestId, clientId, count: clientData.count });
            return res.status(429).json({
                error: 'TOO_MANY_REQUESTS',
                message: 'Rate limit exceeded',
                limit: maxRequests,
                windowMs,
                retryAfter: Math.ceil((clientData.resetTime - now) / 1000),
                requestId,
                timestamp: new Date().toISOString()
            });
        }
        // Increment counter
        clientData.count++;
        // Add rate limit headers
        res.set({
            'X-RateLimit-Limit': maxRequests.toString(),
            'X-RateLimit-Remaining': (maxRequests - clientData.count).toString(),
            'X-RateLimit-Reset': new Date(clientData.resetTime).toISOString()
        });
        next();
    };
};
exports.rateLimitMiddleware = rateLimitMiddleware;
/**
 * Security headers middleware
 */
const securityHeadersMiddleware = (req, res, next) => {
    // Set security headers
    res.set({
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'X-XSS-Protection': '1; mode=block',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Content-Security-Policy': "default-src 'self'",
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
    });
    next();
};
exports.securityHeadersMiddleware = securityHeadersMiddleware;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibWlkZGxld2FyZS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIm1pZGRsZXdhcmUudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7O0FBQ0EsZ0VBQStCO0FBQy9CLHFEQUFpRDtBQUNqRCxnREFBbUQ7QUFFbkQsTUFBTSxNQUFNLEdBQUcsSUFBQSxxQkFBWSxFQUFDLFlBQVksQ0FBQyxDQUFDO0FBQzFDLE1BQU0sTUFBTSxHQUFHLDhCQUFhLENBQUMsVUFBVSxFQUFFLENBQUM7QUFhMUM7OztHQUdHO0FBQ0ksTUFBTSxjQUFjLEdBQUcsQ0FBQyxHQUFZLEVBQUUsR0FBYSxFQUFFLElBQWtCLEVBQUUsRUFBRTtJQUNoRixNQUFNLFNBQVMsR0FBRyxHQUFHLENBQUMsT0FBTyxDQUFDLGNBQWMsQ0FBVyxDQUFDO0lBRXhELDZEQUE2RDtJQUM3RCxJQUFJLEdBQUcsQ0FBQyxJQUFJLEtBQUssU0FBUyxJQUFJLEdBQUcsQ0FBQyxNQUFNLEtBQUssU0FBUyxFQUFFLENBQUM7UUFDdkQsT0FBTyxJQUFJLEVBQUUsQ0FBQztJQUNoQixDQUFDO0lBRUQsTUFBTSxVQUFVLEdBQUcsR0FBRyxDQUFDLE9BQU8sQ0FBQyxhQUFhLENBQUM7SUFFN0MsSUFBSSxNQUFNLENBQUMsSUFBSSxLQUFLLE9BQU8sRUFBRSxDQUFDO1FBQzVCLG9EQUFvRDtRQUNwRCxJQUFJLENBQUMsVUFBVSxJQUFJLENBQUMsVUFBVSxDQUFDLFVBQVUsQ0FBQyxTQUFTLENBQUMsRUFBRSxDQUFDO1lBQ3JELE1BQU0sQ0FBQyxLQUFLLENBQUMsbURBQW1ELEVBQUUsRUFBRSxTQUFTLEVBQUUsQ0FBQyxDQUFDO1lBRWpGLDRDQUE0QztZQUM1QyxHQUFHLENBQUMsSUFBSSxHQUFHO2dCQUNULEVBQUUsRUFBRSxnQkFBZ0I7Z0JBQ3BCLEtBQUssRUFBRSxxQkFBcUI7Z0JBQzVCLElBQUksRUFBRSxXQUFXO2dCQUNqQixXQUFXLEVBQUUsQ0FBQyxNQUFNLEVBQUUsT0FBTyxFQUFFLE9BQU8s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b250ZW50IjpbImltcG9ydCB7IFJlcXVlc3QsIFJlc3BvbnNlLCBOZXh0RnVuY3Rpb24gfSBmcm9tICdleHByZXNzJztcbmltcG9ydCBqd3QgZnJvbSAnanNvbndlYnRva2VuJztcbmltcG9ydCB7IGNvbmZpZ01hbmFnZXIgfSBmcm9tICcuL2NvbmZpZy1tYW5hZ2VyJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uLy4uL3NoYXJlZC9sb2dnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ21pZGRsZXdhcmUnKTtcbmNvbnN0IGNvbmZpZyA9IGNvbmZpZ01hbmFnZXIubG9hZENvbmZpZygpO1xuXG4vLyBFeHRlbmQgUmVxdWVzdCBpbnRlcmZhY2UgdG8gaW5jbHVkZSBjdXN0b20gcHJvcGVydGllc1xuZGVjbGFyZSBnbG9iYWwge1xuICBuYW1lc3BhY2UgRXhwcmVzcyB7XG4gICAgaW50ZXJmYWNlIFJlcXVlc3Qge1xuICAgICAgcmVxdWVzdElkPzogc3RyaW5nO1xuICAgICAgdXNlcj86IGFueTtcbiAgICAgIHN0YXJ0VGltZT86IG51bWJlcjtcbiAgICB9XG4gIH1cbn1cblxuLyoqXG4gKiBBdXRoZW50aWNhdGlvbiBtaWRkbGV3YXJlIGZvciBsb2NhbCBkZXZlbG9wbWVudFxuICogSW4gbG9jYWwgbW9kZSwgdGhpcyBwcm92aWRlcyBtb2NrIGF1dGhlbnRpY2F0aW9uXG4gKi9cbmV4cG9ydCBjb25zdCBhdXRoTWlkZGxld2FyZSA9IChyZXE6IFJlcXVlc3QsIHJlczogUmVzcG9uc2UsIG5leHQ6IE5leHRGdW5jdGlvbikgPT4ge1xuICBjb25zdCByZXF1ZXN0SWQgPSByZXEuaGVhZGVyc1sneC1yZXF1ZXN0LWlkJ10gYXMgc3RyaW5nO1xuICBcbiAgLy8gU2tpcCBhdXRoZW50aWNhdGlvbiBmb3IgaGVhbHRoIGNoZWNrcyBhbmQgT1BUSU9OUyByZXF1ZXN0c1xuICBpZiAocmVxLnBhdGggPT09ICcvaGVhbHRoJyB8fCByZXEubWV0aG9kID09PSAnT1BUSU9OUycpIHtcbiAgICByZXR1cm4gbmV4dCgpO1xuICB9XG5cbiAgY29uc3QgYXV0aEhlYWRlciA9IHJlcS5oZWFkZXJzLmF1dGhvcml6YXRpb247XG4gIFxuICBpZiAoY29uZmlnLm5hbWUgPT09ICdsb2NhbCcpIHtcbiAgICAvLyBJbiBsb2NhbCBkZXZlbG9wbWVudCwgcHJvdmlkZSBtb2NrIGF1dGhlbnRpY2F0aW9uXG4gICAgaWYgKCFhdXRoSGVhZGVyIHx8ICFhdXRoSGVhZGVyLnN0YXJ0c1dpdGgoJ0JlYXJlciAnKSkge1xuICAgICAgbG9nZ2VyLmRlYnVnKCdObyBhdXRoIGhlYWRlciBpbiBsb2NhbCBtb2RlLCBwcm92aWRpbmcgbW9jayB1c2VyJywgeyByZXF1ZXN0SWQgfSk7XG4gICAgICBcbiAgICAgIC8vIFByb3ZpZGUgYSBtb2NrIHVzZXIgZm9yIGxvY2FsIGRldmVsb3BtZW50XG4gICAgICByZXEudXNlciA9IHtcbiAgICAgICAgaWQ6ICdsb2NhbC11c2VyLTEyMycsXG4gICAgICAgIGVtYWlsOiAnZGV2ZWxvcGVyQGxvY2FsLmRldicsXG4gICAgICAgIHJvbGU6ICdkZXZlbG9wZXInLFxuICAgICAgICBwZXJtaXNzaW9uczogWydyZWFkJywgJ3dyaXRlJywgJ2FkbWluJ11cbiAgICAgIH07XG4gICAgICBcbiAgICAgIHJldHVybiBuZXh0KCk7XG4gICAgfVxuICAgIFxuICAgIC8vIFRyeSB0byBkZWNvZGUgdGhlIHRva2VuIGlmIHByb3ZpZGVkXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHRva2VuID0gYXV0aEhlYWRlci5zdWJzdHJpbmcoNyk7XG4gICAgICBjb25zdCBkZWNvZGVkID0gand0LmRlY29kZSh0b2tlbik7XG4gICAgICBcbiAgICAgIGlmIChkZWNvZGVkICYmIHR5cGVvZiBkZWNvZGVkID09PSAnb2JqZWN0Jykge1xuICAgICAgICByZXEudXNlciA9IGRlY29kZWQ7XG4gICAgICAgIGxvZ2dlci5kZWJ1ZygnRGVjb2RlZCBKV1QgdG9rZW4gaW4gbG9jYWwgbW9kZScsIHsgcmVxdWVzdElkLCB1c2VySWQ6IGRlY29kZWQuc3ViIH0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgLy8gRmFsbGJhY2sgdG8gbW9jayB1c2VyXG4gICAgICAgIHJlcS51c2VyID0ge1xuICAgICAgICAgIGlkOiAnbG9jYWwtdXNlci0xMjMnLFxuICAgICAgICAgIGVtYWlsOiAnZGV2ZWxvcGVyQGxvY2FsLmRldicsXG4gICAgICAgICAgcm9sZTogJ2RldmVsb3BlcicsXG4gICAgICAgICAgcGVybWlzc2lvbnM6IFsncmVhZCcsICd3cml0ZScsICdhZG1pbiddXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgICBcbiAgICAgIHJldHVybiBuZXh0KCk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci53YXJuKCdJbnZhbGlkIEpXVCB0b2tlbiBpbiBsb2NhbCBtb2RlLCB1c2luZyBtb2NrIHVzZXInLCB7IHJlcXVlc3RJZCB9LCBlcnJvcik7XG4gICAgICBcbiAgICAgIHJlcS51c2VyID0ge1xuICAgICAgICBpZDogJ2xvY2FsLXVzZXItMTIzJyxcbiAgICAgICAgZW1haWw6ICdkZXZlbG9wZXJAbG9jYWwuZGV2JyxcbiAgICAgICAgcm9sZTogJ2RldmVsb3BlcicsXG4gICAgICAgIHBlcm1pc3Npb25zOiBbJ3JlYWQnLCAnd3JpdGUnLCAnYWRtaW4nXVxuICAgICAgfTtcbiAgICAgIFxuICAgICAgcmV0dXJuIG5leHQoKTtcbiAgICB9XG4gIH0gZWxzZSB7XG4gICAgLy8gSW4gbm9uLWxvY2FsIGVudmlyb25tZW50cywgcmVxdWlyZSBwcm9wZXIgYXV0aGVudGljYXRpb25cbiAgICBpZiAoIWF1dGhIZWFkZXIgfHwgIWF1dGhIZWFkZXIuc3RhcnRzV2l0aCgnQmVhcmVyICcpKSB7XG4gICAgICBsb2dnZXIud2FybignTWlzc2luZyBvciBpbnZhbGlkIGF1dGhvcml6YXRpb24gaGVhZGVyJywgeyByZXF1ZXN0SWQgfSk7XG4gICAgICByZXR1cm4gcmVzLnN0YXR1cyg0MDEpLmpzb24oe1xuICAgICAgICBlcnJvcjogJ1VOQVVUSE9SSVpFRCcsXG4gICAgICAgIG1lc3NhZ2U6ICdNaXNzaW5nIG9yIGludmFsaWQgYXV0aG9yaXphdGlvbiBoZWFkZXInLFxuICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgICB9KTtcbiAgICB9XG4gICAgXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHRva2VuID0gYXV0aEhlYWRlci5zdWJzdHJpbmcoNyk7XG4gICAgICBjb25zdCBzZWNyZXQgPSBwcm9jZXNzLmVudi5KV1RfU0VDUkVUIHx8ICdsb2NhbC1kZXZlbG9wbWVudC1zZWNyZXQnO1xuICAgICAgY29uc3QgZGVjb2RlZCA9IGp3dC52ZXJpZnkodG9rZW4sIHNlY3JldCk7XG4gICAgICBcbiAgICAgIHJlcS51c2VyID0gZGVjb2RlZDtcbiAgICAgIGxvZ2dlci5kZWJ1ZygnSldUIHRva2VuIHZlcmlmaWVkIHN1Y2Nlc3NmdWxseScsIHsgcmVxdWVzdElkIH0pO1xuICAgICAgXG4gICAgICByZXR1cm4gbmV4dCgpO1xuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGxvZ2dlci53YXJuKCdKV1QgdG9rZW4gdmVyaWZpY2F0aW9uIGZhaWxlZCcsIHsgcmVxdWVzdElkIH0sIGVycm9yKTtcbiAgICAgIFxuICAgICAgcmV0dXJuIHJlcy5zdGF0dXMoNDAxKS5qc29uKHtcbiAgICAgICAgZXJyb3I6ICdVTkFVVEhPUklaRUQnLFxuICAgICAgICBtZXNzYWdlOiAnSW52YWxpZCBvciBleHBpcmVkIHRva2VuJyxcbiAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKVxuICAgICAgfSk7XG4gICAgfVxuICB9XG59O1xuXG4vKipcbiAqIFJlcXVlc3QgdmFsaWRhdGlvbiBtaWRkbGV3YXJlXG4gKi9cbmV4cG9ydCBjb25zdCB2YWxpZGF0aW9uTWlkZGxld2FyZSA9IChyZXE6IFJlcXVlc3QsIHJlczogUmVzcG9uc2UsIG5leHQ6IE5leHRGdW5jdGlvbikgPT4ge1xuICBjb25zdCByZXF1ZXN0SWQgPSByZXEuaGVhZGVyc1sneC1yZXF1ZXN0LWlkJ10gYXMgc3RyaW5nO1xuICBcbiAgLy8gVmFsaWRhdGUgcmVxdWVzdCBzaXplXG4gIGNvbnN0IGNvbnRlbnRMZW5ndGggPSBwYXJzZUludChyZXEuaGVhZGVyc1snY29udGVudC1sZW5ndGgnXSB8fCAnMCcpO1xuICBjb25zdCBtYXhTaXplID0gcGFyc2VJbnQocHJvY2Vzcy5lbnYuTUFYX1JFUVVFU1RfU0laRT8ucmVwbGFjZSgvXFxEL2csICcnKSB8fCAnMTA0ODU3NicpOyAvLyAxTUIgZGVmYXVsdFxuICBcbiAgaWYgKGNvbnRlbnRMZW5ndGggPiBtYXhTaXplKSB7XG4gICAgbG9nZ2VyLndhcm4oJ1JlcXVlc3QgdG9vIGxhcmdlJywgeyByZXF1ZXN0SWQsIGNvbnRlbnRMZW5ndGgsIG1heFNpemUgfSk7XG4gICAgcmV0dXJuIHJlcy5zdGF0dXMoNDEzKS5qc29uKHtcbiAgICAgIGVycm9yOiAnUEFZTE9BRF9UT09fTEFSR0UnLFxuICAgICAgbWVzc2FnZTogJ1JlcXVlc3QgcGF5bG9hZCB0b28gbGFyZ2UnLFxuICAgICAgbWF4U2l6ZTogYCR7bWF4U2l6ZX0gYnl0ZXNgLFxuICAgICAgcmVxdWVzdElkLFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgICB9KTtcbiAgfVxuICBcbiAgLy8gVmFsaWRhdGUgQ29udGVudC1UeXBlIGZvciBQT1NUL1BVVCByZXF1ZXN0c1xuICBpZiAoWydQT1NUJywgJ1BVVCcsICdQQVRDSCddLmluY2x1ZGVzKHJlcS5tZXRob2QpKSB7XG4gICAgY29uc3QgY29udGVudFR5cGUgPSByZXEuaGVhZGVyc1snY29udGVudC10eXBlJ107XG4gICAgXG4gICAgaWYgKGNvbnRlbnRUeXBlICYmICFjb250ZW50VHlwZS5pbmNsdWRlcygnYXBwbGljYXRpb24vanNvbicpICYmICFjb250ZW50VHlwZS5pbmNsdWRlcygnYXBwbGljYXRpb24veC13d3ctZm9ybS11cmxlbmNvZGVkJykpIHtcbiAgICAgIGxvZ2dlci53YXJuKCdVbnN1cHBvcnRlZCBjb250ZW50IHR5cGUnLCB7IHJlcXVlc3RJZCwgY29udGVudFR5cGUgfSk7XG4gICAgICByZXR1cm4gcmVzLnN0YXR1cyg0MTUpLmpzb24oe1xuICAgICAgICBlcnJvcjogJ1VOU1VQUE9SVEVEX01FRElBX1RZUEUnLFxuICAgICAgICBtZXNzYWdlOiAnVW5zdXBwb3J0ZWQgY29udGVudCB0eXBlJyxcbiAgICAgICAgc3VwcG9ydGVkVHlwZXM6IFsnYXBwbGljYXRpb24vanNvbicsICdhcHBsaWNhdGlvbi94LXd3dy1mb3JtLXVybGVuY29kZWQnXSxcbiAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKVxuICAgICAgfSk7XG4gICAgfVxuICB9XG4gIFxuICAvLyBWYWxpZGF0ZSByZXF1aXJlZCBoZWFkZXJzXG4gIGNvbnN0IHJlcXVpcmVkSGVhZGVycyA9IFsndXNlci1hZ2VudCddO1xuICBmb3IgKGNvbnN0IGhlYWRlciBvZiByZXF1aXJlZEhlYWRlcnMpIHtcbiAgICBpZiAoIXJlcS5oZWFkZXJzW2hlYWRlcl0pIHtcbiAgICAgIGxvZ2dlci53YXJuKCdNaXNzaW5nIHJlcXVpcmVkIGhlYWRlcicsIHsgcmVxdWVzdElkLCBoZWFkZXIgfSk7XG4gICAgICByZXR1cm4gcmVzLnN0YXR1cyg0MDApLmpzb24oe1xuICAgICAgICBlcnJvcjogJ0JBRF9SRVFVRVNUJyxcbiAgICAgICAgbWVzc2FnZTogYE1pc3NpbmcgcmVxdWlyZWQgaGVhZGVyOiAke2hlYWRlcn1gLFxuICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgICB9KTtcbiAgICB9XG4gIH1cbiAgXG4gIGxvZ2dlci5kZWJ1ZygnUmVxdWVzdCB2YWxpZGF0aW9uIHBhc3NlZCcsIHsgcmVxdWVzdElkIH0pO1xuICBuZXh0KCk7XG59O1xuXG4vKipcbiAqIFJlcXVlc3QgdGltZW91dCBtaWRkbGV3YXJlXG4gKi9cbmV4cG9ydCBjb25zdCB0aW1lb3V0TWlkZGxld2FyZSA9ICh0aW1lb3V0OiBudW1iZXIgPSAzMDAwMCkgPT4ge1xuICByZXR1cm4gKHJlcTogUmVxdWVzdCwgcmVzOiBSZXNwb25zZSwgbmV4dDogTmV4dEZ1bmN0aW9uKSA9PiB7XG4gICAgY29uc3QgcmVxdWVzdElkID0gcmVxLmhlYWRlcnNbJ3gtcmVxdWVzdC1pZCddIGFzIHN0cmluZztcbiAgICBcbiAgICAvLyBTZXQgdGltZW91dFxuICAgIGNvbnN0IHRpbWVyID0gc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICBpZiAoIXJlcy5oZWFkZXJzU2VudCkge1xuICAgICAgICBsb2dnZXIud2FybignUmVxdWVzdCB0aW1lb3V0JywgeyByZXF1ZXN0SWQsIHRpbWVvdXQgfSk7XG4gICAgICAgIHJlcy5zdGF0dXMoNDA4KS5qc29uKHtcbiAgICAgICAgICBlcnJvcjogJ1JFUVVFU1RfVElNRU9VVCcsXG4gICAgICAgICAgbWVzc2FnZTogJ1JlcXVlc3QgdGltZW91dCcsXG4gICAgICAgICAgdGltZW91dDogYCR7dGltZW91dH1tc2AsXG4gICAgICAgICAgcmVxdWVzdElkLFxuICAgICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH0sIHRpbWVvdXQpO1xuICAgIFxuICAgIC8vIENsZWFyIHRpbWVvdXQgd2hlbiByZXNwb25zZSBpcyBzZW50XG4gICAgcmVzLm9uKCdmaW5pc2gnLCAoKSA9PiB7XG4gICAgICBjbGVhclRpbWVvdXQodGltZXIpO1xuICAgIH0pO1xuICAgIFxuICAgIG5leHQoKTtcbiAgfTtcbn07XG5cbi8qKlxuICogUmVzcG9uc2UgZm9ybWF0dGluZyBtaWRkbGV3YXJlXG4gKi9cbmV4cG9ydCBjb25zdCByZXNwb25zZUZvcm1hdHRpbmdNaWRkbGV3YXJlID0gKHJlcTogUmVxdWVzdCwgcmVzOiBSZXNwb25zZSwgbmV4dDogTmV4dEZ1bmN0aW9uKSA9PiB7XG4gIGNvbnN0IHJlcXVlc3RJZCA9IHJlcS5oZWFkZXJzWyd4LXJlcXVlc3QtaWQnXSBhcyBzdHJpbmc7XG4gIFxuICAvLyBPdmVycmlkZSByZXMuanNvbiB0byBhZGQgc3RhbmRhcmQgZmllbGRzXG4gIGNvbnN0IG9yaWdpbmFsSnNvbiA9IHJlcy5qc29uO1xuICByZXMuanNvbiA9IGZ1bmN0aW9uKGJvZHk6IGFueSkge1xuICAgIC8vIEFkZCBzdGFuZGFyZCByZXNwb25zZSBmaWVsZHNcbiAgICBpZiAoYm9keSAmJiB0eXBlb2YgYm9keSA9PT0gJ29iamVjdCcgJiYgIUFycmF5LmlzQXJyYXkoYm9keSkpIHtcbiAgICAgIGJvZHkucmVxdWVzdElkID0gYm9keS5yZXF1ZXN0SWQgfHwgcmVxdWVzdElkO1xuICAgICAgYm9keS50aW1lc3RhbXAgPSBib2R5LnRpbWVzdGFtcCB8fCBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCk7XG4gICAgICBcbiAgICAgIC8vIEFkZCBlbnZpcm9ubWVudCBpbmZvIGluIGxvY2FsIG1vZGVcbiAgICAgIGlmIChjb25maWcubmFtZSA9PT0gJ2xvY2FsJykge1xuICAgICAgICBib2R5LmVudmlyb25tZW50ID0gJ2xvY2FsJztcbiAgICAgIH1cbiAgICB9XG4gICAgXG4gICAgcmV0dXJuIG9yaWdpbmFsSnNvbi5jYWxsKHRoaXMsIGJvZHkpO1xuICB9O1xuICBcbiAgbmV4dCgpO1xufTtcblxuLyoqXG4gKiBDT1JTIG1pZGRsZXdhcmUgd2l0aCBjb21wcmVoZW5zaXZlIGNvbmZpZ3VyYXRpb25cbiAqL1xuZXhwb3J0IGNvbnN0IGNvcnNNaWRkbGV3YXJlID0gKHJlcTogUmVxdWVzdCwgcmVzOiBSZXNwb25zZSwgbmV4dDogTmV4dEZ1bmN0aW9uKSA9PiB7XG4gIGNvbnN0IG9yaWdpbiA9IHJlcS5oZWFkZXJzLm9yaWdpbjtcbiAgY29uc3QgYWxsb3dlZE9yaWdpbnMgPSBwcm9jZXNzLmVudi5DT1JTX09SSUdJTlM/LnNwbGl0KCcsJykgfHwgWycqJ107XG4gIFxuICAvLyBTZXQgQ09SUyBoZWFkZXJzXG4gIGlmIChhbGxvd2VkT3JpZ2lucy5pbmNsdWRlcygnKicpIHx8IChvcmlnaW4gJiYgYWxsb3dlZE9yaWdpbnMuaW5jbHVkZXMob3JpZ2luKSkpIHtcbiAgICByZXMuaGVhZGVyKCdBY2Nlc3MtQ29udHJvbC1BbGxvdy1PcmlnaW4nLCBvcmlnaW4gfHwgJyonKTtcbiAgfVxuICBcbiAgcmVzLmhlYWRlcignQWNjZXNzLUNvbnRyb2wtQWxsb3ctTWV0aG9kcycsICdHRVQsUE9TVCxQVVQsREVMRVRFLE9QVElPTlMsUEFUQ0gnKTtcbiAgcmVzLmhlYWRlcignQWNjZXNzLUNvbnRyb2wtQWxsb3ctSGVhZGVycycsIFtcbiAgICAnQ29udGVudC1UeXBlJyxcbiAgICAnQXV0aG9yaXphdGlvbicsXG4gICAgJ1gtUmVxdWVzdGVkLVdpdGgnLFxuICAgICdYLUFwaS1LZXknLFxuICAgICdYLUFtei1EYXRlJyxcbiAgICAnWC1BbXotU2VjdXJpdHktVG9rZW4nLFxuICAgICdYLVJlcXVlc3QtSUQnXG4gIF0uam9pbignLCcpKTtcbiAgcmVzLmhlYWRlcignQWNjZXNzLUNvbnRyb2wtQWxsb3ctQ3JlZGVudGlhbHMnLCAndHJ1ZScpO1xuICByZXMuaGVhZGVyKCdBY2Nlc3MtQ29udHJvbC1NYXgtQWdlJywgJzg2NDAwJyk7IC8vIDI0IGhvdXJzXG4gIFxuICAvLyBIYW5kbGUgcHJlZmxpZ2h0IHJlcXVlc3RzXG4gIGlmIChyZXEubWV0aG9kID09PSAnT1BUSU9OUycpIHtcbiAgICBsb2dnZXIuZGVidWcoJ0NPUlMgcHJlZmxpZ2h0IHJlcXVlc3QnLCB7XG4gICAgICByZXF1ZXN0SWQ6IHJlcS5oZWFkZXJzWyd4LXJlcXVlc3QtaWQnXSxcbiAgICAgIG9yaWdpbixcbiAgICAgIG1ldGhvZDogcmVxLmhlYWRlcnNbJ2FjY2Vzcy1jb250cm9sLXJlcXVlc3QtbWV0aG9kJ11cbiAgICB9KTtcbiAgICBcbiAgICByZXR1cm4gcmVzLnN0YXR1cygyMDApLmpzb24oe1xuICAgICAgbWVzc2FnZTogJ0NPUlMgcHJlZmxpZ2h0IHN1Y2Nlc3NmdWwnLFxuICAgICAgYWxsb3dlZE1ldGhvZHM6IFsnR0VUJywgJ1BPU1QnLCAnUFVUJywgJ0RFTEVURScsICdPUFRJT05TJywgJ1BBVENIJ10sXG4gICAgICBhbGxvd2VkSGVhZGVyczogW1xuICAgICAgICAnQ29udGVudC1UeXBlJyxcbiAgICAgICAgJ0F1dGhvcml6YXRpb24nLFxuICAgICAgICAnWC1SZXF1ZXN0ZWQtV2l0aCcsXG4gICAgICAgICdYLUFwaS1LZXknLFxuICAgICAgICAnWC1BbXotRGF0ZScsXG4gICAgICAgICdYLUFtei1TZWN1cml0eS1Ub2tlbicsXG4gICAgICAgICdYLVJlcXVlc3QtSUQnXG4gICAgICBdXG4gICAgfSk7XG4gIH1cbiAgXG4gIG5leHQoKTtcbn07XG5cbi8qKlxuICogRXJyb3IgaGFuZGxpbmcgbWlkZGxld2FyZVxuICovXG5leHBvcnQgY29uc3QgZXJyb3JIYW5kbGluZ01pZGRsZXdhcmUgPSAoZXJyOiBhbnksIHJlcTogUmVxdWVzdCwgcmVzOiBSZXNwb25zZSwgbmV4dDogTmV4dEZ1bmN0aW9uKSA9PiB7XG4gIGNvbnN0IHJlcXVlc3RJZCA9IHJlcS5oZWFkZXJzWyd4LXJlcXVlc3QtaWQnXSBhcyBzdHJpbmc7XG4gIFxuICBsb2dnZXIuZXJyb3IoJ1VuaGFuZGxlZCBtaWRkbGV3YXJlIGVycm9yJywgeyByZXF1ZXN0SWQgfSwgZXJyKTtcbiAgXG4gIC8vIEhhbmRsZSBzcGVjaWZpYyBlcnJvciB0eXBlc1xuICBpZiAoZXJyLnR5cGUgPT09ICdlbnRpdHkucGFyc2UuZmFpbGVkJykge1xuICAgIHJldHVybiByZXMuc3RhdHVzKDQwMCkuanNvbih7XG4gICAgICBlcnJvcjogJ0JBRF9SRVFVRVNUJyxcbiAgICAgIG1lc3NhZ2U6ICdJbnZhbGlkIEpTT04gaW4gcmVxdWVzdCBib2R5JyxcbiAgICAgIHJlcXVlc3RJZCxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgfSk7XG4gIH1cbiAgXG4gIGlmIChlcnIudHlwZSA9PT0gJ2VudGl0eS50b28ubGFyZ2UnKSB7XG4gICAgcmV0dXJuIHJlcy5zdGF0dXMoNDEzKS5qc29uKHtcbiAgICAgIGVycm9yOiAnUEFZTE9BRF9UT09fTEFSR0UnLFxuICAgICAgbWVzc2FnZTogJ1JlcXVlc3QgcGF5bG9hZCB0b28gbGFyZ2UnLFxuICAgICAgcmVxdWVzdElkLFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgICB9KTtcbiAgfVxuICBcbiAgaWYgKGVyci5jb2RlID09PSAnRUNPTk5SRUZVU0VEJykge1xuICAgIHJldHVybiByZXMuc3RhdHVzKDUwMykuanNvbih7XG4gICAgICBlcnJvcjogJ1NFUlZJQ0VfVU5BVkFJTEFCTEUnLFxuICAgICAgbWVzc2FnZTogJ0JhY2tlbmQgc2VydmljZSB1bmF2YWlsYWJsZScsXG4gICAgICByZXF1ZXN0SWQsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKVxuICAgIH0pO1xuICB9XG4gIFxuICAvLyBHZW5lcmljIGVycm9yIHJlc3BvbnNlXG4gIGNvbnN0IHN0YXR1c0NvZGUgPSBlcnIuc3RhdHVzQ29kZSB8fCBlcnIuc3RhdHVzIHx8IDUwMDtcbiAgY29uc3QgbWVzc2FnZSA9IGNvbmZpZy5uYW1lID09PSAnbG9jYWwnID8gZXJyLm1lc3NhZ2UgOiAnSW50ZXJuYWwgc2VydmVyIGVycm9yJztcbiAgXG4gIHJlcy5zdGF0dXMoc3RhdHVzQ29kZSkuanNvbih7XG4gICAgZXJyb3I6ICdJTlRFUk5BTF9TRVJWRVJfRVJST1InLFxuICAgIG1lc3NhZ2UsXG4gICAgcmVxdWVzdElkLFxuICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgIC4uLihjb25maWcubmFtZSA9PT0gJ2xvY2FsJyAmJiB7IHN0YWNrOiBlcnIuc3RhY2sgfSlcbiAgfSk7XG59O1xuXG4vKipcbiAqIFJlcXVlc3QgbG9nZ2luZyBtaWRkbGV3YXJlXG4gKi9cbmV4cG9ydCBjb25zdCByZXF1ZXN0TG9nZ2luZ01pZGRsZXdhcmUgPSAocmVxOiBSZXF1ZXN0LCByZXM6IFJlc3BvbnNlLCBuZXh0OiBOZXh0RnVuY3Rpb24pID0+IHtcbiAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgY29uc3QgcmVxdWVzdElkID0gcmVxLmhlYWRlcnNbJ3gtcmVxdWVzdC1pZCddIGFzIHN0cmluZztcbiAgXG4gIHJlcS5zdGFydFRpbWUgPSBzdGFydFRpbWU7XG4gIFxuICBsb2dnZXIuaW5mbygnUmVxdWVzdCBzdGFydGVkJywge1xuICAgIHJlcXVlc3RJZCxcbiAgICBtZXRob2Q6IHJlcS5tZXRob2QsXG4gICAgcGF0aDogcmVxLnBhdGgsXG4gICAgcXVlcnk6IHJlcS5xdWVyeSxcbiAgICB1c2VyQWdlbnQ6IHJlcS5nZXQoJ1VzZXItQWdlbnQnKSxcbiAgICBpcDogcmVxLmlwLFxuICAgIGNvbnRlbnRMZW5ndGg6IHJlcS5nZXQoJ0NvbnRlbnQtTGVuZ3RoJylcbiAgfSk7XG4gIFxuICAvLyBMb2cgcmVzcG9uc2Ugd2hlbiBmaW5pc2hlZFxuICByZXMub24oJ2ZpbmlzaCcsICgpID0+IHtcbiAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgXG4gICAgbG9nZ2VyLmluZm8oJ1JlcXVlc3QgY29tcGxldGVkJywge1xuICAgICAgcmVxdWVzdElkLFxuICAgICAgbWV0aG9kOiByZXEubWV0aG9kLFxuICAgICAgcGF0aDogcmVxLnBhdGgsXG4gICAgICBzdGF0dXNDb2RlOiByZXMuc3RhdHVzQ29kZSxcbiAgICAgIGR1cmF0aW9uOiBgJHtkdXJhdGlvbn1tc2AsXG4gICAgICBjb250ZW50TGVuZ3RoOiByZXMuZ2V0KCdDb250ZW50LUxlbmd0aCcpXG4gICAgfSk7XG4gIH0pO1xuICBcbiAgbmV4dCgpO1xufTtcblxuLyoqXG4gKiBSYXRlIGxpbWl0aW5nIG1pZGRsZXdhcmUgKHNpbXBsZSBpbXBsZW1lbnRhdGlvbiBmb3IgbG9jYWwgZGV2ZWxvcG1lbnQpXG4gKi9cbmV4cG9ydCBjb25zdCByYXRlTGltaXRNaWRkbGV3YXJlID0gKG1heFJlcXVlc3RzOiBudW1iZXIgPSAxMDAsIHdpbmRvd01zOiBudW1iZXIgPSA2MDAwMCkgPT4ge1xuICBjb25zdCByZXF1ZXN0cyA9IG5ldyBNYXA8c3RyaW5nLCB7IGNvdW50OiBudW1iZXI7IHJlc2V0VGltZTogbnVtYmVyIH0+KCk7XG4gIFxuICByZXR1cm4gKHJlcTogUmVxdWVzdCwgcmVzOiBSZXNwb25zZSwgbmV4dDogTmV4dEZ1bmN0aW9uKSA9PiB7XG4gICAgY29uc3QgcmVxdWVzdElkID0gcmVxLmhlYWRlcnNbJ3gtcmVxdWVzdC1pZCddIGFzIHN0cmluZztcbiAgICBjb25zdCBjbGllbnRJZCA9IHJlcS5pcCB8fCAndW5rbm93bic7XG4gICAgY29uc3Qgbm93ID0gRGF0ZS5ub3coKTtcbiAgICBcbiAgICAvLyBDbGVhbiB1cCBleHBpcmVkIGVudHJpZXNcbiAgICBmb3IgKGNvbnN0IFtrZXksIHZhbHVlXSBvZiByZXF1ZXN0cy5lbnRyaWVzKCkpIHtcbiAgICAgIGlmIChub3cgPiB2YWx1ZS5yZXNldFRpbWUpIHtcbiAgICAgICAgcmVxdWVzdHMuZGVsZXRlKGtleSk7XG4gICAgICB9XG4gICAgfVxuICAgIFxuICAgIC8vIEdldCBvciBjcmVhdGUgY2xpZW50IGVudHJ5XG4gICAgbGV0IGNsaWVudERhdGEgPSByZXF1ZXN0cy5nZXQoY2xpZW50SWQpO1xuICAgIGlmICghY2xpZW50RGF0YSB8fCBub3cgPiBjbGllbnREYXRhLnJlc2V0VGltZSkge1xuICAgICAgY2xpZW50RGF0YSA9IHsgY291bnQ6IDAsIHJlc2V0VGltZTogbm93ICsgd2luZG93TXMgfTtcbiAgICAgIHJlcXVlc3RzLnNldChjbGllbnRJZCwgY2xpZW50RGF0YSk7XG4gICAgfVxuICAgIFxuICAgIC8vIENoZWNrIHJhdGUgbGltaXRcbiAgICBpZiAoY2xpZW50RGF0YS5jb3VudCA+PSBtYXhSZXF1ZXN0cykge1xuICAgICAgbG9nZ2VyLndhcm4oJ1JhdGUgbGltaXQgZXhjZWVkZWQnLCB7IHJlcXVlc3RJZCwgY2xpZW50SWQsIGNvdW50OiBjbGllbnREYXRhLmNvdW50IH0pO1xuICAgICAgXG4gICAgICByZXR1cm4gcmVzLnN0YXR1cyg0MjkpLmpzb24oe1xuICAgICAgICBlcnJvcjogJ1RPT19NQU5ZX1JFUVVFU1RTJyxcbiAgICAgICAgbWVzc2FnZTogJ1JhdGUgbGltaXQgZXhjZWVkZWQnLFxuICAgICAgICBsaW1pdDogbWF4UmVxdWVzdHMsXG4gICAgICAgIHdpbmRvd01zLFxuICAgICAgICByZXRyeUFmdGVyOiBNYXRoLmNlaWwoKGNsaWVudERhdGEucmVzZXRUaW1lIC0gbm93KSAvIDEwMDApLFxuICAgICAgICByZXF1ZXN0SWQsXG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgICB9KTtcbiAgICB9XG4gICAgXG4gICAgLy8gSW5jcmVtZW50IGNvdW50ZXJcbiAgICBjbGllbnREYXRhLmNvdW50Kys7XG4gICAgXG4gICAgLy8gQWRkIHJhdGUgbGltaXQgaGVhZGVyc1xuICAgIHJlcy5zZXQoe1xuICAgICAgJ1gtUmF0ZUxpbWl0LUxpbWl0JzogbWF4UmVxdWVzdHMudG9TdHJpbmcoKSxcbiAgICAgICdYLVJhdGVMaW1pdC1SZW1haW5pbmcnOiAobWF4UmVxdWVzdHMgLSBjbGllbnREYXRhLmNvdW50KS50b1N0cmluZygpLFxuICAgICAgJ1gtUmF0ZUxpbWl0LVJlc2V0JzogbmV3IERhdGUoY2xpZW50RGF0YS5yZXNldFRpbWUpLnRvSVNPU3RyaW5nKClcbiAgICB9KTtcbiAgICBcbiAgICBuZXh0KCk7XG4gIH07XG59O1xuXG4vKipcbiAqIFNlY3VyaXR5IGhlYWRlcnMgbWlkZGxld2FyZVxuICovXG5leHBvcnQgY29uc3Qgc2VjdXJpdHlIZWFkZXJzTWlkZGxld2FyZSA9IChyZXE6IFJlcXVlc3QsIHJlczogUmVzcG9uc2UsIG5leHQ6IE5leHRGdW5jdGlvbikgPT4ge1xuICAvLyBTZXQgc2VjdXJpdHkgaGVhZGVyc1xuICByZXMuc2V0KHtcbiAgICAnWC1Db250ZW50LVR5cGUtT3B0aW9ucyc6ICdub3NuaWZmJyxcbiAgICAnWC1GcmFtZS1PcHRpb25zJzogJ0RFTlknLFxuICAgICdYLVhTUy1Qcm90ZWN0aW9uJzogJzE7IG1vZGU9YmxvY2snLFxuICAgICdSZWZlcnJlci1Qb2xpY3knOiAnc3RyaWN0LW9yaWdpbi13aGVuLWNyb3NzLW9yaWdpbicsXG4gICAgJ0NvbnRlbnQtU2VjdXJpdHktUG9saWN5JzogXCJkZWZhdWx0LXNyYyAnc2VsZidcIixcbiAgICAnU3RyaWN0LVRyYW5zcG9ydC1TZWN1cml0eSc6ICdtYXgtYWdlPTMxNTM2MDAwOyBpbmNsdWRlU3ViRG9tYWlucydcbiAgfSk7XG4gIFxuICBuZXh0KCk7XG59OyJdfQ==