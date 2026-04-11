import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { createErrorHandler, withCorsHeaders } from "../../../shared/error-handling";
import { createLogger, withLogging, PerformanceMonitor } from "../../../shared/logger";
import { getPrisma } from "../../../lib/prisma-service";
import { TherapistService } from "../../../lib/therapist-service";
import { Therapist } from "../../../shared/types";

const SERVICE_NAME = 'therapist-search';

const logger = createLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);
const prisma = getPrisma();
const therapistService = new TherapistService(prisma);

// ─────────────────────────────────────────────────────────────────────────────
// Phase 3.4: In-memory search cache
// The therapist list (with profiles) changes infrequently but is fetched on
// every search request. Caching the DB result for 5 minutes cuts RDS queries
// by ~70% during warm Lambda periods without adding external dependencies.
//
// Cache key = canonical JSON of the WHERE clause parameters.
// TTL and size are tunable via env vars (set in api-stack.ts).
// ─────────────────────────────────────────────────────────────────────────────
const CACHE_TTL_MS   = parseInt(process.env.CACHE_TTL   || '300000', 10); // 5 min default
const CACHE_MAX_SIZE = parseInt(process.env.CACHE_MAX_ENTRIES || '200', 10);

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class SimpleCache<T> {
  private store = new Map<string, CacheEntry<T>>();

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T): void {
    // Evict oldest entry when at capacity
    if (this.store.size >= CACHE_MAX_SIZE) {
      const firstKey = this.store.keys().next().value;
      if (firstKey) this.store.delete(firstKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  }

  invalidate(): void { this.store.clear(); }
  get size(): number { return this.store.size; }
}

// Separate caches for the therapist rows and total count
const therapistListCache = new SimpleCache<any[]>();
const therapistCountCache = new SimpleCache<number>();



/**
 * Convert camelCase keys to snake_case for API responses
 */
function toSnakeCase(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => toSnakeCase(item));
  }

  if (typeof obj === 'object' && !(obj instanceof Date)) {
    const snakeCaseObj: any = {};
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
        snakeCaseObj[snakeKey] = toSnakeCase(obj[key]);
      }
    }
    return snakeCaseObj;
  }

  return obj;
}

function jsonResponse(statusCode: number, body: string): APIGatewayProxyResultV2 {
  return withCorsHeaders({
    statusCode,
    body
  });
}

const handlerImpl = async (event: any): Promise<APIGatewayProxyResultV2> => {
  // Parse event if it's a string
  let parsedEvent = event;
  if (typeof event === 'string') {
    try {
      parsedEvent = JSON.parse(event);
    } catch (e) {
      parsedEvent = event;
    }
  }

  // Handle both API Gateway v1 and v2 event formats
  const path = parsedEvent.rawPath || parsedEvent.path || (parsedEvent.requestContext as any)?.http?.path || "/";
  const method = parsedEvent.httpMethod || (parsedEvent.requestContext as any)?.http?.method || parsedEvent.requestContext?.http?.method;
  const requestId = (parsedEvent.requestContext as any)?.requestId || parsedEvent.requestContext?.requestId;

  const logContext = {
    requestId,
    path,
    method,
    userAgent: parsedEvent.headers?.['user-agent'],
    ip: parsedEvent.requestContext?.http?.sourceIp
  };

  logger.info('Handler received event', {
    ...logContext,
    eventKeys: Object.keys(parsedEvent)
  });

  try {
    // Handle CORS preflight requests
    if (method === "OPTIONS") {
      return jsonResponse(200, JSON.stringify({ message: "CORS preflight" }));
    }

    // Search therapists - returns only basic info
    if (path === "/therapists/search" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'search_therapists', logContext);

      const queryParams = parsedEvent.queryStringParameters || {};
      const name = queryParams.name || '';
      const specialty = queryParams.specialty || '';
      const location = queryParams.location || '';
      const minRating = queryParams.minRating ? parseFloat(queryParams.minRating) : undefined;
      const minYearsExperience = queryParams.minYearsExperience ? parseInt(queryParams.minYearsExperience) : undefined;
      const maxYearsExperience = queryParams.maxYearsExperience ? parseInt(queryParams.maxYearsExperience) : undefined;
      const acceptingNewClients = queryParams.acceptingNewClients ? queryParams.acceptingNewClients === 'true' : undefined;
      const timezone = queryParams.timezone || '';
      const licenseState = queryParams.licenseState || '';
      const npi = queryParams.npi || '';
      const gender = queryParams.gender || '';
      const languages = queryParams.languages ? queryParams.languages.split(',') : [];
      const modalities = queryParams.modalities ? queryParams.modalities.split(',') : [];
      const maxPrice = queryParams.maxPrice ? parseInt(queryParams.maxPrice) : undefined;
      const availableDays = queryParams.availableDays ? queryParams.availableDays.split(',') : [];
      const limit = Math.min(parseInt(queryParams.limit || "20"), 100);
      const offset = parseInt(queryParams.offset || "0");

      logger.info('Searching therapists', {
        ...logContext,
        name,
        specialty,
        location,
        minRating,
        minYearsExperience,
        maxYearsExperience,
        acceptingNewClients,
        timezone,
        licenseState,
        npi,
        gender,
        languages,
        maxPrice,
        availableDays,
        limit,
        offset
      });

      try {
        // Build where clause for name search
        const where: any = {
          role: 'therapist',
          isActive: true
        };

        if (name) {
          where.OR = [
            { firstName: { contains: name, mode: 'insensitive' } },
            { lastName: { contains: name, mode: 'insensitive' } }
          ];
        }

        // Cache key covers every filter dimension that affects the DB query.
        // In-memory filters (specialty, modalities, etc.) run on the cached list.
        const listCacheKey  = JSON.stringify({ where, limit, offset });
        const countCacheKey = JSON.stringify({ where });

        // ── Therapist list (with profiles) ───────────────────────────────────
        let therapists = therapistListCache.get(listCacheKey);
        if (therapists) {
          logger.info('Cache HIT: therapist list', { ...logContext, cacheSize: therapistListCache.size });
        } else {
          const dbStart = Date.now();
          therapists = await prisma.user.findMany({
            where,
            take: limit,
            skip: offset,
            include: {
              therapistProfile: {
                select: {
                  title: true,
                  clinicalSpecialties: true,
                  therapeuticModalities: true,
                  languagesSpoken: true,
                  sessionFees: true,
                  weeklySchedule: true,
                  location: true,
                  rating: true,
                  yearsOfExperience: true,
                  acceptingNewClients: true,
                  timezone: true,
                  licenseState: true,
                  npi: true
                }
              }
            },
            orderBy: { createdAt: 'desc' }
          });
          const dbTime = Date.now() - dbStart;
          logger.logDatabaseOperation('search', 'therapist', true, dbTime, {
            ...logContext,
            itemCount: therapists.length
          });
          therapistListCache.set(listCacheKey, therapists);
        }

        // Filter by all criteria in memory
        let filtered = therapists.filter(therapist => {
          const profile = therapist.therapistProfile;
          if (!profile) return false;

          if (specialty && !profile.clinicalSpecialties?.some((s: string) =>
            s.toLowerCase().includes(specialty.toLowerCase())
          )) {
            return false;
          }

          if (modalities.length > 0 && !modalities.some((m: string) =>
            (profile.therapeuticModalities as string[])?.some((tm: string) =>
              tm.toLowerCase() === m.toLowerCase()
            )
          )) {
            return false;
          }

          if (location && !profile.location?.toLowerCase().includes(location.toLowerCase())) {
            return false;
          }

          if (minRating !== undefined && (!profile.rating || profile.rating < minRating)) {
            return false;
          }

          if (minYearsExperience !== undefined && (!profile.yearsOfExperience || profile.yearsOfExperience < minYearsExperience)) {
            return false;
          }

          if (maxYearsExperience !== undefined && profile.yearsOfExperience && profile.yearsOfExperience > maxYearsExperience) {
            return false;
          }

          if (acceptingNewClients !== undefined && profile.acceptingNewClients !== acceptingNewClients) {
            return false;
          }

          if (timezone && !profile.timezone?.toLowerCase().includes(timezone.toLowerCase())) {
            return false;
          }

          if (licenseState && !profile.licenseState?.toLowerCase().includes(licenseState.toLowerCase())) {
            return false;
          }

          if (npi && profile.npi !== npi) {
            return false;
          }

          if (gender && therapist.gender?.toLowerCase() !== gender.toLowerCase()) {
            return false;
          }

          if (languages.length > 0) {
            const therapistLanguages = profile.languagesSpoken?.map((l: string) => l.toLowerCase()) || [];
            if (!languages.some((lang: string) => therapistLanguages.includes(lang.toLowerCase()))) {
              return false;
            }
          }

          if (maxPrice !== undefined && (!profile.sessionFees || profile.sessionFees > maxPrice)) {
            return false;
          }

          if (availableDays.length > 0) {
            const schedule: any = profile.weeklySchedule || {};
            const hasAvailableDay = availableDays.some((day: string) => {
              const daySchedule = schedule[day.toLowerCase()];
              return daySchedule && daySchedule.isAvailable;
            });
            if (!hasAvailableDay) {
              return false;
            }
          }

          return true;
        });

        // ── Total count for pagination ────────────────────────────────────
        let total = therapistCountCache.get(countCacheKey);
        if (total !== undefined) {
          logger.info('Cache HIT: therapist count', { ...logContext });
        } else {
          const countStart = Date.now();
          total = await prisma.user.count({
            where: {
              role: 'therapist',
              isActive: true,
              ...(name && {
                OR: [
                  { firstName: { contains: name, mode: 'insensitive' } },
                  { lastName: { contains: name, mode: 'insensitive' } }
                ]
              })
            }
          });
          const countTime = Date.now() - countStart;
          logger.logDatabaseOperation('count', 'therapist', true, countTime, logContext);
          therapistCountCache.set(countCacheKey, total);
        }

        // Return basic info including specialties and modalities for client-side filtering
        const basicInfoResults = filtered.map(t => ({
          id: t.id,
          email: t.email,
          firstName: t.firstName,
          lastName: t.lastName,
          gender: t.gender,
          profilePhoto: t.profilePhoto,
          role: t.role,
          isActive: t.isActive,
          // Therapist profile info
          title: t.therapistProfile?.title,
          location: t.therapistProfile?.location,
          rating: t.therapistProfile?.rating,
          yearsOfExperience: t.therapistProfile?.yearsOfExperience,
          sessionFees: t.therapistProfile?.sessionFees,
          clinicalSpecialties: t.therapistProfile?.clinicalSpecialties ?? [],
          therapeuticModalities: t.therapistProfile?.therapeuticModalities ?? [],
          weeklySchedule: t.therapistProfile?.weeklySchedule,
          languagesSpoken: t.therapistProfile?.languagesSpoken ?? [],
          createdAt: t.createdAt,
          updatedAt: t.updatedAt
        }));

        logger.info('Therapist search completed', {
          ...logContext,
          totalResults: total,
          filteredResults: filtered.length,
          returnedCount: basicInfoResults.length
        });

        monitor.end(true, { itemCount: basicInfoResults.length });

        // Convert to snake_case for API response
        const responseData = basicInfoResults.map(item => toSnakeCase(item));

        const paginatedResponse = errorHandler.formatPaginatedResponse(
          responseData,
          total,
          requestId,
          offset,
          offset + basicInfoResults.length < total ? (offset + basicInfoResults.length).toString() : undefined
        );

        return jsonResponse(paginatedResponse.statusCode, paginatedResponse.body);
      } catch (error: any) {
        logger.error('Error searching therapists', {
          ...logContext,
          error: error instanceof Error ? error.message : String(error)
        });
        monitor.end(false);
        const errorResponse = errorHandler.handleInternalError(
          requestId,
          error instanceof Error ? error : new Error(String(error)),
          {
            operation: 'search_therapists',
            ...logContext
          }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    logger.warn('Route not found', logContext);
    const errorResponse = errorHandler.handleNotFoundError(
      'Route',
      path,
      requestId,
      {
        operation: 'route_handler',
        ...logContext
      }
    );
    return jsonResponse(errorResponse.statusCode, errorResponse.body);

  } catch (err: any) {
    logger.error('Unhandled error in handler', logContext, err);

    const errorResponse = errorHandler.handleInternalError(
      requestId,
      err,
      {
        operation: 'handler_error',
        ...logContext
      }
    );

    return jsonResponse(errorResponse.statusCode, errorResponse.body);
  }
};

export const handler = withLogging(handlerImpl, logger);
