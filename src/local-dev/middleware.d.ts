import { Request, Response, NextFunction } from 'express';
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
export declare const authMiddleware: (req: Request, res: Response, next: NextFunction) => void | Response<any, Record<string, any>>;
/**
 * Request validation middleware
 */
export declare const validationMiddleware: (req: Request, res: Response, next: NextFunction) => Response<any, Record<string, any>> | undefined;
/**
 * Request timeout middleware
 */
export declare const timeoutMiddleware: (timeout?: number) => (req: Request, res: Response, next: NextFunction) => void;
/**
 * Response formatting middleware
 */
export declare const responseFormattingMiddleware: (req: Request, res: Response, next: NextFunction) => void;
/**
 * CORS middleware with comprehensive configuration
 */
export declare const corsMiddleware: (req: Request, res: Response, next: NextFunction) => Response<any, Record<string, any>> | undefined;
/**
 * Error handling middleware
 */
export declare const errorHandlingMiddleware: (err: any, req: Request, res: Response, next: NextFunction) => Response<any, Record<string, any>> | undefined;
/**
 * Request logging middleware
 */
export declare const requestLoggingMiddleware: (req: Request, res: Response, next: NextFunction) => void;
/**
 * Rate limiting middleware (simple implementation for local development)
 */
export declare const rateLimitMiddleware: (maxRequests?: number, windowMs?: number) => (req: Request, res: Response, next: NextFunction) => Response<any, Record<string, any>> | undefined;
/**
 * Security headers middleware
 */
export declare const securityHeadersMiddleware: (req: Request, res: Response, next: NextFunction) => void;
