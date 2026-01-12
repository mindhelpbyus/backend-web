/**
 * Consultation Services Lambda Handler - Prisma Version
 * Handles therapist services API endpoints using Prisma ORM
 * Maps consultation services to TherapistProfile fields
 * 
 * Replaces DynamoDB-based handler with Prisma implementation
 */

import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import prisma from "@/lib/prisma";
import { TherapistServicesService } from "@/lib/therapist-services-service";
import { DataTransformationService } from "@/shared/data-transformation-service";
import { Logger } from "@/shared/logger";
import { 
  validateCreateRequest, 
  validateUpdateRequest, 
  validateDoctorId, 
  validateServiceType 
} from "./validation";

const SERVICE_NAME = 'therapist-services-prisma';
const logger = new Logger(SERVICE_NAME);

function createResponse(statusCode: number, body: any): APIGatewayProxyResultV2 {
  return {
    statusCode,
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    },
  };
}

const handlerImpl = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || "/";
  const method = event.requestContext.http.method;
  const requestId = event.requestContext.requestId;
  
  const logContext = {
    requestId,
    path,
    method,
    service: SERVICE_NAME,
  };

  try {
    // Initialize service
    const servicesService = new TherapistServicesService(prisma);

    // Handle CORS preflight
    if (method === "OPTIONS") {
      return createResponse(200, { message: "CORS preflight" });
    }

    // POST /doctors/services - Create consultation service
    if (path === "/doctors/services" && method === "POST") {
      const body = event.body ? JSON.parse(event.body) : {};
      const validationErrors = validateCreateRequest(body);
      
      if (validationErrors.length > 0) {
        logger.warn('Validation errors', { ...logContext, validationErrors });
        return createResponse(400, {
          error: 'Validation failed',
          details: validationErrors,
        });
      }

      try {
        const therapistId = parseInt(body.doctorId);
        
        // Create/update service
        const service = await servicesService.createOrUpdateTherapistService({
          therapistId,
          sessionLengthsOffered: body.sessionLengthsOffered,
          acceptedInsurances: body.acceptedInsurances,
          pricePerHour: body.pricePerHour,
          displayName: body.displayName,
          description: body.description,
          iconPath: body.iconPath,
          isEnabled: body.isEnabled,
        });

        logger.info('Consultation service created', { ...logContext, therapistId });
        return createResponse(201, service);
      } catch (error: any) {
        logger.error('Error creating service', { ...logContext, error: error.message });
        return createResponse(404, {
          error: error.message,
        });
      }
    }

    // GET /doctors/services/{doctorId} - Get services for doctor
    const servicesForDoctorMatch = path.match(/^\/doctors\/services\/([^\/]+)$/);
    if (servicesForDoctorMatch && method === "GET") {
      const doctorId = decodeURIComponent(servicesForDoctorMatch[1]);
      
      if (!validateDoctorId(doctorId)) {
        logger.warn('Invalid doctorId format', { ...logContext, doctorId });
        return createResponse(400, {
          error: 'Invalid doctorId format',
        });
      }

      try {
        const therapistId = parseInt(doctorId);
        const service = await servicesService.getTherapistService(therapistId);

        logger.info('Services retrieved', { ...logContext, therapistId });
        return createResponse(200, {
          doctorId,
          services: [service],
          count: 1,
        });
      } catch (error: any) {
        logger.error('Error retrieving services', { ...logContext, error: error.message });
        return createResponse(404, {
          error: error.message,
        });
      }
    }

    // GET /doctors/services/{doctorId}/{serviceType} - Get specific service
    const serviceByDoctorAndTypeMatch = path.match(/^\/doctors\/services\/([^\/]+)\/([^\/]+)$/);
    if (serviceByDoctorAndTypeMatch && method === "GET") {
      const doctorId = decodeURIComponent(serviceByDoctorAndTypeMatch[1]);
      const serviceType = decodeURIComponent(serviceByDoctorAndTypeMatch[2]);

      if (!validateDoctorId(doctorId) || !validateServiceType(serviceType)) {
        logger.warn('Invalid parameters', { ...logContext, doctorId, serviceType });
        return createResponse(400, {
          error: 'Invalid doctorId or serviceType format',
        });
      }

      try {
        const therapistId = parseInt(doctorId);
        const service = await servicesService.getTherapistService(therapistId);

        logger.info('Service retrieved', { ...logContext, therapistId, serviceType });
        return createResponse(200, service);
      } catch (error: any) {
        logger.error('Error retrieving service', { ...logContext, error: error.message });
        return createResponse(404, {
          error: error.message,
        });
      }
    }

    // PUT /doctors/services/{doctorId}/{serviceType} - Update service
    if (serviceByDoctorAndTypeMatch && method === "PUT") {
      const doctorId = decodeURIComponent(serviceByDoctorAndTypeMatch[1]);
      const serviceType = decodeURIComponent(serviceByDoctorAndTypeMatch[2]);

      if (!validateDoctorId(doctorId) || !validateServiceType(serviceType)) {
        logger.warn('Invalid parameters', { ...logContext, doctorId, serviceType });
        return createResponse(400, {
          error: 'Invalid doctorId or serviceType format',
        });
      }

      const body = event.body ? JSON.parse(event.body) : {};
      const validationErrors = validateUpdateRequest(body);

      if (validationErrors.length > 0) {
        logger.warn('Validation errors', { ...logContext, validationErrors });
        return createResponse(400, {
          error: 'Validation failed',
          details: validationErrors,
        });
      }

      try {
        const therapistId = parseInt(doctorId);
        const service = await servicesService.updateTherapistService(therapistId, {
          sessionLengthsOffered: body.sessionLengthsOffered,
          acceptedInsurances: body.acceptedInsurances,
          pricePerHour: body.pricePerHour,
          displayName: body.displayName,
          description: body.description,
          iconPath: body.iconPath,
          isEnabled: body.isEnabled,
        });

        logger.info('Service updated', { ...logContext, therapistId });
        return createResponse(200, service);
      } catch (error: any) {
        logger.error('Error updating service', { ...logContext, error: error.message });
        return createResponse(404, {
          error: error.message,
        });
      }
    }

    // DELETE /doctors/services/{doctorId}/{serviceType} - Delete service
    if (serviceByDoctorAndTypeMatch && method === "DELETE") {
      const doctorId = decodeURIComponent(serviceByDoctorAndTypeMatch[1]);
      const serviceType = decodeURIComponent(serviceByDoctorAndTypeMatch[2]);

      if (!validateDoctorId(doctorId) || !validateServiceType(serviceType)) {
        logger.warn('Invalid parameters', { ...logContext, doctorId, serviceType });
        return createResponse(400, {
          error: 'Invalid doctorId or serviceType format',
        });
      }

      try {
        const therapistId = parseInt(doctorId);
        await servicesService.deleteTherapistService(therapistId);

        logger.info('Service deleted', { ...logContext, therapistId });
        return createResponse(204, {});
      } catch (error: any) {
        logger.error('Error deleting service', { ...logContext, error: error.message });
        return createResponse(404, {
          error: error.message,
        });
      }
    }

    // GET /doctors/{doctorId}/services - Get services for doctor (alternative route)
    const doctorServicesMatch = path.match(/^\/doctors\/([^\/]+)\/services$/);
    if (doctorServicesMatch && method === "GET") {
      const doctorId = decodeURIComponent(doctorServicesMatch[1]);

      if (!validateDoctorId(doctorId)) {
        logger.warn('Invalid doctorId format', { ...logContext, doctorId });
        return createResponse(400, {
          error: 'Invalid doctorId format',
        });
      }

      try {
        const therapistId = parseInt(doctorId);
        const service = await servicesService.getTherapistService(therapistId);

        logger.info('Services retrieved', { ...logContext, therapistId });
        return createResponse(200, {
          doctorId,
          services: [service],
          count: 1,
        });
      } catch (error: any) {
        logger.error('Error retrieving services', { ...logContext, error: error.message });
        return createResponse(404, {
          error: error.message,
        });
      }
    }

    // POST /doctors/{doctorId}/services - Create service (alternative route)
    if (doctorServicesMatch && method === "POST") {
      const doctorId = decodeURIComponent(doctorServicesMatch[1]);
      const body = event.body ? JSON.parse(event.body) : {};
      
      const validationErrors = validateCreateRequest({ ...body, doctorId });

      if (validationErrors.length > 0) {
        logger.warn('Validation errors', { ...logContext, validationErrors });
        return createResponse(400, {
          error: 'Validation failed',
          details: validationErrors,
        });
      }

      try {
        const therapistId = parseInt(doctorId);
        const service = await servicesService.createOrUpdateTherapistService({
          therapistId,
          sessionLengthsOffered: body.sessionLengthsOffered,
          acceptedInsurances: body.acceptedInsurances,
          pricePerHour: body.pricePerHour,
          displayName: body.displayName,
          description: body.description,
          iconPath: body.iconPath,
          isEnabled: body.isEnabled,
        });

        logger.info('Service created', { ...logContext, therapistId });
        return createResponse(201, service);
      } catch (error: any) {
        logger.error('Error creating service', { ...logContext, error: error.message });
        return createResponse(404, {
          error: error.message,
        });
      }
    }

    // GET /doctors/{doctorId}/services/{serviceType} - Get specific service (alternative route)
    const specificServiceMatch = path.match(/^\/doctors\/([^\/]+)\/services\/([^\/]+)$/);
    if (specificServiceMatch && method === "GET") {
      const doctorId = decodeURIComponent(specificServiceMatch[1]);
      const serviceType = decodeURIComponent(specificServiceMatch[2]);

      if (!validateDoctorId(doctorId) || !validateServiceType(serviceType)) {
        logger.warn('Invalid parameters', { ...logContext, doctorId, serviceType });
        return createResponse(400, {
          error: 'Invalid doctorId or serviceType format',
        });
      }

      try {
        const therapistId = parseInt(doctorId);
        const service = await servicesService.getTherapistService(therapistId);

        logger.info('Service retrieved', { ...logContext, therapistId });
        return createResponse(200, service);
      } catch (error: any) {
        logger.error('Error retrieving service', { ...logContext, error: error.message });
        return createResponse(404, {
          error: error.message,
        });
      }
    }

    // PUT /doctors/{doctorId}/services/{serviceType} - Update service (alternative route)
    if (specificServiceMatch && method === "PUT") {
      const doctorId = decodeURIComponent(specificServiceMatch[1]);
      const serviceType = decodeURIComponent(specificServiceMatch[2]);

      if (!validateDoctorId(doctorId) || !validateServiceType(serviceType)) {
        logger.warn('Invalid parameters', { ...logContext, doctorId, serviceType });
        return createResponse(400, {
          error: 'Invalid doctorId or serviceType format',
        });
      }

      const body = event.body ? JSON.parse(event.body) : {};
      const validationErrors = validateUpdateRequest(body);

      if (validationErrors.length > 0) {
        logger.warn('Validation errors', { ...logContext, validationErrors });
        return createResponse(400, {
          error: 'Validation failed',
          details: validationErrors,
        });
      }

      try {
        const therapistId = parseInt(doctorId);
        const service = await servicesService.updateTherapistService(therapistId, {
          sessionLengthsOffered: body.sessionLengthsOffered,
          acceptedInsurances: body.acceptedInsurances,
          pricePerHour: body.pricePerHour,
          displayName: body.displayName,
          description: body.description,
          iconPath: body.iconPath,
          isEnabled: body.isEnabled,
        });

        logger.info('Service updated', { ...logContext, therapistId });
        return createResponse(200, service);
      } catch (error: any) {
        logger.error('Error updating service', { ...logContext, error: error.message });
        return createResponse(404, {
          error: error.message,
        });
      }
    }

    // DELETE /doctors/{doctorId}/services/{serviceType} - Delete service (alternative route)
    if (specificServiceMatch && method === "DELETE") {
      const doctorId = decodeURIComponent(specificServiceMatch[1]);
      const serviceType = decodeURIComponent(specificServiceMatch[2]);

      if (!validateDoctorId(doctorId) || !validateServiceType(serviceType)) {
        logger.warn('Invalid parameters', { ...logContext, doctorId, serviceType });
        return createResponse(400, {
          error: 'Invalid doctorId or serviceType format',
        });
      }

      try {
        const therapistId = parseInt(doctorId);
        await servicesService.deleteTherapistService(therapistId);

        logger.info('Service deleted', { ...logContext, therapistId });
        return createResponse(204, {});
      } catch (error: any) {
        logger.error('Error deleting service', { ...logContext, error: error.message });
        return createResponse(404, {
          error: error.message,
        });
      }
    }

    logger.warn('Route not found', logContext);
    return createResponse(404, {
      error: 'Not found',
      path,
      method,
    });
  } catch (error: any) {
    logger.error('Unhandled error', logContext, error);
    return createResponse(500, {
      error: 'Internal server error',
      requestId,
    });
  }
};

export const handler = async (
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> => {
  const startTime = Date.now();

  try {
    const result = await handlerImpl(event);
    const duration = Date.now() - startTime;

    logger.info('Request completed', {
      requestId: event.requestContext.requestId,
      method: event.requestContext.http.method,
      path: event.rawPath,
      statusCode: result.statusCode,
      duration,
    });

    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    logger.error('Lambda handler error', {
      requestId: event.requestContext.requestId,
      duration,
      error: error instanceof Error ? error.message : String(error),
    });

    return createResponse(500, {
      error: 'Internal server error',
      requestId: event.requestContext.requestId,
    });
  }
};
