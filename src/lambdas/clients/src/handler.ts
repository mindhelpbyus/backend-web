import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { getPrisma } from "../../../lib/prisma-service";
import { createLogger, withLogging, PerformanceMonitor } from "../../../shared/logger";
import { Client, ClientCreateRequest, ClientUpdateRequest } from "../../../shared/types";

const logger = createLogger(process.env.SERVICE_NAME || 'clients');
const prisma = getPrisma();

/**
 * Convert camelCase object keys to snake_case for API responses
 */
function toSnakeCase(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => toSnakeCase(item));
  }

  if (obj instanceof Date) {
    return obj.toISOString();
  }

  if (typeof obj === 'object') {
    const result: any = {};
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
        result[snakeKey] = toSnakeCase(obj[key]);
      }
    }
    return result;
  }

  return obj;
}

function jsonResponse(statusCode: number, body: any): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS"
    },
    body: JSON.stringify(toSnakeCase(body))
  };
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

  try {
    // Handle CORS preflight requests
    if (method === "OPTIONS") {
      return jsonResponse(200, { message: "CORS preflight" });
    }

    // GET /clients - List all clients
    if (path === "/clients" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'get_clients', logContext);

      logger.info('Fetching clients list', logContext);

      try {
        // Get pagination parameters
        const limit = Math.min(parseInt((parsedEvent.queryStringParameters?.limit as string) || "20"), 100);
        const offset = parseInt((parsedEvent.queryStringParameters?.offset as string) || "0");

        // Get clients from Prisma
        const [clients, total] = await Promise.all([
          prisma.user.findMany({
            where: { role: 'client', isActive: true },
            include: { clientProfile: true },
            take: limit,
            skip: offset,
          }),
          prisma.user.count({ where: { role: 'client', isActive: true } }),
        ]);

        monitor.end(true, { itemCount: clients.length, total });
        return jsonResponse(200, { clients, total, limit, offset });
      } catch (error) {
        logger.error('Error fetching clients', logContext, error as Error);
        monitor.end(false);
        return jsonResponse(500, { error: "internal server error" });
      }
    }

    // POST /clients - Create new client
    if (path === "/clients" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, 'create_client', logContext);

      const body: ClientCreateRequest = parsedEvent.body ? JSON.parse(parsedEvent.body) : {};

      logger.info('Creating new client', { ...logContext, email: body.email });

      // Validate required fields
      if (!body.email || !body.firstName || !body.lastName) {
        logger.logValidationError(['email, firstName, and lastName are required'], logContext);
        monitor.end(false);
        return jsonResponse(400, { error: "email, firstName, and lastName are required" });
      }

      try {
        // Check if email already exists
        const existingClient = await prisma.user.findUnique({
          where: { email: body.email }
        });

        if (existingClient) {
          // Update cognitoId if not set yet (backfill for existing users)
          if (body.cognitoId && !existingClient.cognitoId) {
            await prisma.user.update({
              where: { id: existingClient.id },
              data: { cognitoId: body.cognitoId }
            });
          }
          logger.warn('Client already exists, returning existing client', { ...logContext, email: body.email, clientId: existingClient.id });
          monitor.end(true);
          return jsonResponse(200, { client: existingClient, existing: true });
        }

        // Create client with optional profile
        const client = await prisma.user.create({
          data: {
            cognitoId: body.cognitoId,
            email: body.email,
            firstName: body.firstName,
            lastName: body.lastName,
            role: 'client',
            gender: body.gender,
            dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : undefined,
            profilePhoto: body.profilePhoto,
            isActive: true,
            organizationId: body.organizationId,
            clientProfile: body.clientProfile ? {
              create: {
                assignedTherapistId: body.clientProfile.assignedTherapistId,
                medicalHistory: body.clientProfile.medicalHistory,
                treatmentPlan: body.clientProfile.treatmentPlan,
                safetyRiskLevel: body.clientProfile.safetyRiskLevel,
                safetyRiskAssessment: body.clientProfile.safetyRiskAssessment,
                emergencyContact: body.clientProfile.emergencyContact,
                insuranceProvider: body.clientProfile.insuranceProvider,
                insurancePolicyNumber: body.clientProfile.insurancePolicyNumber,
                insuranceGroupNumber: body.clientProfile.insuranceGroupNumber,
                preferredSessionLength: body.clientProfile.preferredSessionLength,
                preferredTherapyType: body.clientProfile.preferredTherapyType,
              }
            } : undefined
          },
          include: { clientProfile: true }
        });

        logger.logBusinessLogic('client_creation', true, { clientId: client.id }, logContext);
        monitor.end(true, { clientId: client.id });

        return jsonResponse(201, { client });
      } catch (error) {
        logger.error('Error creating client', logContext, error as Error);
        monitor.end(false);
        return jsonResponse(500, { error: "internal server error" });
      }
    }

    // Handle /clients/{clientId} routes
    const clientIdMatch = path.match(/^\/clients\/([^\/]+)$/);
    if (clientIdMatch) {
      const clientIdStr = decodeURIComponent(clientIdMatch[1]);
      const clientId = parseInt(clientIdStr, 10);

      if (isNaN(clientId)) {
        return jsonResponse(400, { error: "invalid client ID" });
      }

      const clientContext = { ...logContext, clientId };

      // GET /clients/{clientId} - Get client by ID
      if (method === "GET") {
        const monitor = new PerformanceMonitor(logger, 'get_client', clientContext);

        logger.info('Fetching client details', clientContext);

        try {
          const client = await prisma.user.findUnique({
            where: { id: clientId, role: 'client' },
            include: { clientProfile: true }
          });

          if (!client) {
            logger.warn('Client not found', clientContext);
            monitor.end(false);
            return jsonResponse(404, { error: "Client not found" });
          }

          monitor.end(true);
          return jsonResponse(200, { client });
        } catch (error) {
          logger.error('Error fetching client', clientContext, error as Error);
          monitor.end(false);
          return jsonResponse(500, { error: "internal server error" });
        }
      }

      // PUT /clients/{clientId} - Update client
      if (method === "PUT") {
        const monitor = new PerformanceMonitor(logger, 'update_client', clientContext);

        const body: ClientUpdateRequest = parsedEvent.body ? JSON.parse(parsedEvent.body) : {};

        logger.info('Updating client', { ...clientContext, fieldsToUpdate: Object.keys(body) });

        if (Object.keys(body).length === 0) {
          logger.logValidationError(['no fields to update'], clientContext);
          monitor.end(false);
          return jsonResponse(400, { error: "no fields to update" });
        }

        try {
          // Check if client exists
          const existingClient = await prisma.user.findUnique({
            where: { id: clientId, role: 'client' }
          });

          if (!existingClient) {
            logger.warn('Client not found for update', clientContext);
            monitor.end(false);
            return jsonResponse(404, { error: "Client not found" });
          }

          // Separate user fields from profile fields
          const userFields: any = {};
          if (body.firstName !== undefined) userFields.firstName = body.firstName;
          if (body.lastName !== undefined) userFields.lastName = body.lastName;
          if (body.gender !== undefined) userFields.gender = body.gender;
          if (body.dateOfBirth !== undefined) userFields.dateOfBirth = new Date(body.dateOfBirth);
          if (body.profilePhoto !== undefined) userFields.profilePhoto = body.profilePhoto;
          if (body.organizationId !== undefined) userFields.organizationId = body.organizationId;

          // Update user fields if any
          if (Object.keys(userFields).length > 0) {
            await prisma.user.update({
              where: { id: clientId },
              data: userFields
            });
          }

          // Update profile fields if provided
          if (body.clientProfile) {
            await prisma.clientProfile.upsert({
              where: { userId: clientId },
              update: body.clientProfile,
              create: {
                userId: clientId,
                ...body.clientProfile
              }
            });
          }

          // Fetch updated client
          const updatedClient = await prisma.user.findUnique({
            where: { id: clientId },
            include: { clientProfile: true }
          });

          logger.logBusinessLogic('client_update', true, { fieldsUpdated: Object.keys(body) }, clientContext);
          monitor.end(true);

          return jsonResponse(200, { client: updatedClient });
        } catch (error) {
          logger.error('Error updating client', clientContext, error as Error);
          monitor.end(false);
          return jsonResponse(500, { error: "internal server error" });
        }
      }

      // DELETE /clients/{clientId} - Soft delete client
      if (method === "DELETE") {
        const monitor = new PerformanceMonitor(logger, 'delete_client', clientContext);

        logger.info('Soft deleting client', clientContext);

        try {
          // Check if client exists
          const existingClient = await prisma.user.findUnique({
            where: { id: clientId, role: 'client' }
          });

          if (!existingClient) {
            logger.warn('Client not found for deletion', clientContext);
            monitor.end(false);
            return jsonResponse(404, { error: "Client not found" });
          }

          // Soft delete by setting isActive to false
          await prisma.user.update({
            where: { id: clientId },
            data: { isActive: false }
          });

          logger.logBusinessLogic('client_deletion', true, {}, clientContext);
          monitor.end(true);

          return jsonResponse(204, {});
        } catch (error) {
          logger.error('Error deleting client', clientContext, error as Error);
          monitor.end(false);
          return jsonResponse(500, { error: "internal server error" });
        }
      }
    }

    logger.warn('Route not found', logContext);
    return jsonResponse(404, { error: "route not found" });
  } catch (err: any) {
    logger.error('Unhandled error in handler', logContext, err);
    return jsonResponse(500, { error: "internal server error" });
  }
};

// Export handler with logging middleware
export const handler = withLogging(handlerImpl, logger);
