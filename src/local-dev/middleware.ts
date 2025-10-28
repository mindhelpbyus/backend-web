import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { configManager } from './config-manager';
import { createLogger } from '../../shared/logger';

const logger = createLogger('middleware');
const config = configManager.loadConfig();

// Extend Request interface to include custom properties
declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      user?: any;
      startTime?: number;
    }
  }
}

/**
 * Authentication middleware for local development
 * In local mode, this provides mock authentication
 */
export const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const requestId = req.headers['x-request-id'] as string;
  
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
      const decoded = jwt.decode(token);
      
      if (decoded && typeof decoded === 'object') {
        req.user = decoded;
        logger.debug('Decoded JWT token in local mode', { requestId, userId: decoded.sub });
      } else {
        // Fallback to mock user
        req.user = {
          id: 'local-user-123',
          email: 'developer@local.dev',
          role: 'developer',
          permissions: ['read', 'write', 'admin']
        };
      }
      
      return next();
    } catch (error) {
      logger.warn('Invalid JWT token in local mode, using mock user', { requestId }, error);
      
      req.user = {
        id: 'local-user-123',
        email: 'developer@local.dev',
        role: 'developer',
        permissions: ['read', 'write', 'admin']
      };
      
      return next();
    }
  } else {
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
      const decoded = jwt.verify(token, secret);
      
      req.user = decoded;
      logger.debug('JWT token verified successfully', { requestId });
      
      return next();
    } catch (error: any) {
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

/**
 * Request validation middleware
 */
export const validationMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const requestId = req.headers['x-request-id'] as string;
  
  // Validate request size
  const contentLength = parseInt(req.headers['content-length'] || '0');
  const maxSize = parseInt(process.env.MAX_REQUEST_SIZE?.replace(/\D/g, '') || '1048576'); // 1MB default
  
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

/**
 * Request timeout middleware
 */
export const timeoutMiddleware = (timeout: number = 30000) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const requestId = req.headers['x-request-id'] as string;
    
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

/**
 * Response formatting middleware
 */
export const responseFormattingMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const requestId = req.headers['x-request-id'] as string;
  
  // Override res.json to add standard fields
  const originalJson = res.json;
  res.json = function(body: any) {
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

/**
 * CORS middleware with comprehensive configuration
 */
export const corsMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  const allowedOrigins = process.env.CORS_ORIGINS?.split(',') || ['*'];
  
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

/**
 * Error handling middleware
 */
export const errorHandlingMiddleware = (err: any, req: Request, res: Response, next: NextFunction) => {
  const requestId = req.headers['x-request-id'] as string;
  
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

/**
 * Request logging middleware
 */
export const requestLoggingMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const startTime = Date.now();
  const requestId = req.headers['x-request-id'] as string;
  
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

/**
 * Rate limiting middleware (simple implementation for local development)
 */
export const rateLimitMiddleware = (maxRequests: number = 100, windowMs: number = 60000) => {
  const requests = new Map<string, { count: number; resetTime: number }>();
  
  return (req: Request, res: Response, next: NextFunction) => {
    const requestId = req.headers['x-request-id'] as string;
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

/**
 * Security headers middleware
 */
export const securityHeadersMiddleware = (req: Request, res: Response, next: NextFunction) => {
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