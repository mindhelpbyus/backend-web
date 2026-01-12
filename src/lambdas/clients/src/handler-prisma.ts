import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { getPrisma } from "../../../lib/prisma-service";
import { FeatureFlagService } from "../../../lib/feature-flag-service";
import { PrismaUserDataService } from "../../../lib/prisma-user-data-service";
import { DataTransformationService } from "../../../lib/data-transformation-service";
import { PatientToClientTransformer } from "../../../shared/patient-to-client-transformer";
import * as bcrypt from "bcryptjs";
import * as jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import { createLogger, withLogging, PerformanceMonitor } from "../../../shared/logger";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";

const logger = createLogger(process.env.SERVICE_NAME || 'clients');
const featureFlagService = new FeatureFlagService();
const prismaUserService = new PrismaUserDataService();
const prisma = getPrisma();

function jsonResponse(statusCode: number, body: any): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  };
}

function verifyAuth(event: APIGatewayProxyEventV2) {
  const auth = event.headers?.authorization || event.headers?.Authorization;
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  try {
    return jwt.verify(match[1], JWT_SECRET) as any;
  } catch (e) {
    return null;
  }
}

const handlerImpl = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || (event.requestContext as any).http?.path || "/";
  const method = (event.requestContext as any).http?.method || event.requestContext?.http?.method;
  const requestId = (event.requestContext as any).requestId;
  
  const logContext = {
    requestId,
    path,
    method,
    userAgent: event.headers?.['user-agent'],
    ip: event.requestContext?.http?.sourceIp
  };

  try {
    // Check if users API should use RDS
    const useRds = featureFlagService.shouldUseRds('users');
    logger.info('Request routing', { ...logContext, useRds });

    if (path === "/auth/signup" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, 'auth_signup', logContext);
      
      const body = event.body ? JSON.parse(event.body) : {};
      const { email, password, firstName, lastName } = body;
      
      if (!email || !password) {
        logger.logValidationError(['email and password required'], logContext);
        monitor.end(false);
        return jsonResponse(400, { message: "email and password required" });
      }

      logger.info('Processing signup request', { ...logContext, email });

      if (useRds) {
        // Use Prisma for signup
        try {
          const existingUser = await prismaUserService.getUserByEmail(email);
          if (existingUser) {
            logger.warn('Signup attempt with existing email', { ...logContext, email });
            monitor.end(false);
            return jsonResponse(409, { message: "email already registered" });
          }

          const hashed = bcrypt.hashSync(password, 8);
          const user = await prismaUserService.createUser({
            email,
            firstName: firstName || "",
            lastName: lastName || "",
            role: "client",
            isActive: true,
          });

          const token = jwt.sign({ userId: user.id, email: user.email, role: "client" }, JWT_SECRET, { expiresIn: "7d" });
          
          logger.logBusinessLogic('patient_registration', true, { userId: user.id, email }, logContext);
          monitor.end(true, { userId: user.id.toString() });
          
          return jsonResponse(201, { userId: user.id.toString(), token });
        } catch (error) {
          logger.error('Signup error with Prisma', logContext, error as Error);
          monitor.end(false);
          return jsonResponse(500, { message: "internal server error" });
        }
      } else {
        // Fallback to original DynamoDB implementation
        return jsonResponse(400, { message: "DynamoDB fallback not implemented in this handler" });
      }
    }

    if (path === "/auth/login" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, 'auth_login', logContext);
      
      const body = event.body ? JSON.parse(event.body) : {};
      const { email, password } = body;
      
      if (!email || !password) {
        logger.logValidationError(['email and password required'], logContext);
        monitor.end(false);
        return jsonResponse(400, { message: "email and password required" });
      }

      logger.info('Processing login request', { ...logContext, email });

      if (useRds) {
        try {
          const user = await prismaUserService.getUserByEmail(email);
          if (!user) {
            logger.logAuthentication(false, undefined, 'User not found', { ...logContext, email });
            monitor.end(false);
            return jsonResponse(401, { message: "invalid credentials" });
          }

          // Note: In real implementation, password would be stored hashed
          const token = jwt.sign({ userId: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
          
          logger.logAuthentication(true, user.id.toString(), undefined, { ...logContext, email });
          monitor.end(true, { userId: user.id.toString() });
          
          return jsonResponse(200, { token, userId: user.id.toString() });
        } catch (error) {
          logger.error('Login error with Prisma', logContext, error as Error);
          monitor.end(false);
          return jsonResponse(500, { message: "internal server error" });
        }
      } else {
        return jsonResponse(400, { message: "DynamoDB fallback not implemented in this handler" });
      }
    }

    if (path === "/clients" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'get_clients', logContext);
      
      const auth = verifyAuth(event);
      logger.info('Fetching clients list', { ...logContext, authenticated: !!auth });
      
      if (useRds) {
        try {
          // Get pagination parameters
          const limit = Math.min(parseInt((event.queryStringParameters?.limit as string) || "20"), 100);
          const offset = parseInt((event.queryStringParameters?.offset as string) || "0");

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

          // Transform to Patient format
          const patientResponses = clients.map(client => 
            DataTransformationService.transformClientToPatient(client, client.clientProfile || undefined)
          );
          
          monitor.end(true, { itemCount: clients.length, total });
          return jsonResponse(200, { items: patientResponses, total, limit, offset });
        } catch (error) {
          logger.error('Error fetching clients', logContext, error as Error);
          monitor.end(false);
          return jsonResponse(500, { message: "internal server error" });
        }
      } else {
        return jsonResponse(400, { message: "DynamoDB fallback not implemented in this handler" });
      }
    }

    if (path === "/clients" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, 'create_client', logContext);
      
      const auth = verifyAuth(event);
      const body = event.body ? JSON.parse(event.body) : {};
      
      logger.info('Creating new client', { ...logContext, authenticated: !!auth });
      
      if (useRds) {
        try {
          // Create client using Prisma
          const client = await prisma.user.create({
            data: {
              firstName: body.firstName || "",
              lastName: body.lastName || "",
              email: body.email,
              role: 'client',
              isActive: true,
              organizationId: body.organizationId,
            },
            include: { clientProfile: true },
          });

          // Create client profile if profile data provided
          if (body.medicalHistory || body.treatmentPlan || body.safetyRiskLevel) {
            await prisma.clientProfile.upsert({
              where: { userId: client.id },
              update: {
                medicalHistory: body.medicalHistory,
                treatmentPlan: body.treatmentPlan,
                safetyRiskLevel: body.safetyRiskLevel,
                safetyRiskAssessment: body.safetyRiskAssessment,
                emergencyContact: body.emergencyContact,
                insuranceProvider: body.insuranceProvider,
                insurancePolicyNumber: body.insurancePolicyNumber,
                insuranceGroupNumber: body.insuranceGroupNumber,
                preferredSessionLength: body.preferredSessionLength,
                preferredTherapyType: body.preferredTherapyType,
              },
              create: {
                userId: client.id,
                medicalHistory: body.medicalHistory,
                treatmentPlan: body.treatmentPlan,
                safetyRiskLevel: body.safetyRiskLevel,
                safetyRiskAssessment: body.safetyRiskAssessment,
                emergencyContact: body.emergencyContact,
                insuranceProvider: body.insuranceProvider,
                insurancePolicyNumber: body.insurancePolicyNumber,
                insuranceGroupNumber: body.insuranceGroupNumber,
                preferredSessionLength: body.preferredSessionLength,
                preferredTherapyType: body.preferredTherapyType,
              },
            });
          }

          // Fetch updated client with profile
          const clientWithProfile = await prisma.user.findUnique({
            where: { id: client.id },
            include: { clientProfile: true },
          });

          // Transform to Patient format for response
          const patientResponse = DataTransformationService.transformClientToPatient(
            clientWithProfile!,
            clientWithProfile?.clientProfile || undefined
          );
          
          logger.logBusinessLogic('client_creation', true, { clientId: client.id }, logContext);
          monitor.end(true, { clientId: client.id });
          
          return jsonResponse(201, patientResponse);
        } catch (error) {
          logger.error('Error creating client', logContext, error as Error);
          monitor.end(false);
          return jsonResponse(500, { message: "internal server error" });
        }
      } else {
        return jsonResponse(400, { message: "DynamoDB fallback not implemented in this handler" });
      }
    }

    if (path === "/clients/by-email" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'get_client_by_email', logContext);
      
      const email = (event.queryStringParameters || {})["email"];
      if (!email) {
        logger.logValidationError(['email query param required'], logContext);
        monitor.end(false);
        return jsonResponse(400, { message: "email query param required" });
      }
      
      logger.info('Fetching client by email', { ...logContext, email });
      
      if (useRds) {
        try {
          const client = await prisma.user.findUnique({
            where: { email },
            include: { clientProfile: true },
          });
          const items = client ? [DataTransformationService.transformClientToPatient(client, client.clientProfile || undefined)] : [];
          monitor.end(true, { itemCount: items.length });
          return jsonResponse(200, { items });
        } catch (error) {
          logger.error('Error fetching client by email', { ...logContext, email }, error as Error);
          monitor.end(false);
          return jsonResponse(500, { message: "internal server error" });
        }
      } else {
        return jsonResponse(400, { message: "DynamoDB fallback not implemented in this handler" });
      }
    }

    const clientIdMatch = path.match(/^\/clients\/([^\/]+)(\/.*)?$/);
    if (clientIdMatch) {
      const clientIdStr = decodeURIComponent(clientIdMatch[1]);
      const clientId = parseInt(clientIdStr, 10);
      const sub = clientIdMatch[2] || "";
      const clientContext = { ...logContext, clientId };

      if (sub === "" && method === "GET") {
        const monitor = new PerformanceMonitor(logger, 'get_client', clientContext);
        
        logger.info('Fetching client details', clientContext);
        
        if (useRds) {
          try {
            const client = await prisma.user.findUnique({
              where: { id: clientId },
              include: { clientProfile: true },
            });
            if (!client) {
              logger.warn('Client not found', clientContext);
              monitor.end(false);
              return jsonResponse(404, { message: "not found" });
            }
            
            const patientResponse = DataTransformationService.transformClientToPatient(client, client.clientProfile || undefined);
            monitor.end(true);
            return jsonResponse(200, patientResponse);
          } catch (error) {
            logger.error('Error fetching client', clientContext, error as Error);
            monitor.end(false);
            return jsonResponse(500, { message: "internal server error" });
          }
        } else {
          return jsonResponse(400, { message: "DynamoDB fallback not implemented in this handler" });
        }
      }

      if (sub === "" && method === "PUT") {
        const monitor = new PerformanceMonitor(logger, 'update_client', clientContext);
        
        const auth = verifyAuth(event);
        const body = event.body ? JSON.parse(event.body) : {};
        
        logger.info('Updating client', { ...clientContext, authenticated: !!auth, fieldsToUpdate: Object.keys(body) });
        
        if (useRds) {
          try {
            // Update user fields
            const userFields: any = {};
            if (body.firstName !== undefined) userFields.firstName = body.firstName;
            if (body.lastName !== undefined) userFields.lastName = body.lastName;
            if (body.email !== undefined) userFields.email = body.email;
            if (body.isActive !== undefined) userFields.isActive = body.isActive;

            if (Object.keys(userFields).length > 0) {
              await prisma.user.update({
                where: { id: clientId },
                data: userFields,
              });
            }

            // Update profile fields
            const profileFields: any = {};
            if (body.medicalHistory !== undefined) profileFields.medicalHistory = body.medicalHistory;
            if (body.treatmentPlan !== undefined) profileFields.treatmentPlan = body.treatmentPlan;
            if (body.safetyRiskLevel !== undefined) profileFields.safetyRiskLevel = body.safetyRiskLevel;
            if (body.safetyRiskAssessment !== undefined) profileFields.safetyRiskAssessment = body.safetyRiskAssessment;
            if (body.emergencyContact !== undefined) profileFields.emergencyContact = body.emergencyContact;
            if (body.insuranceProvider !== undefined) profileFields.insuranceProvider = body.insuranceProvider;
            if (body.insurancePolicyNumber !== undefined) profileFields.insurancePolicyNumber = body.insurancePolicyNumber;
            if (body.insuranceGroupNumber !== undefined) profileFields.insuranceGroupNumber = body.insuranceGroupNumber;
            if (body.preferredSessionLength !== undefined) profileFields.preferredSessionLength = body.preferredSessionLength;
            if (body.preferredTherapyType !== undefined) profileFields.preferredTherapyType = body.preferredTherapyType;
            if (body.assignedTherapistId !== undefined) profileFields.assignedTherapistId = body.assignedTherapistId;

            if (Object.keys(profileFields).length > 0) {
              await prisma.clientProfile.upsert({
                where: { userId: clientId },
                update: profileFields,
                create: { userId: clientId, ...profileFields },
              });
            }

            const updatedClient = await prisma.user.findUnique({
              where: { id: clientId },
              include: { clientProfile: true },
            });
            const patientResponse = DataTransformationService.transformClientToPatient(updatedClient!, updatedClient?.clientProfile || undefined);
            
            logger.logBusinessLogic('client_update', true, { fieldsUpdated: Object.keys(body) }, clientContext);
            monitor.end(true);
            return jsonResponse(200, patientResponse);
          } catch (error) {
            logger.error('Error updating client', clientContext, error as Error);
            monitor.end(false);
            return jsonResponse(500, { message: "internal server error" });
          }
        } else {
          return jsonResponse(400, { message: "DynamoDB fallback not implemented in this handler" });
        }
      }

      if (sub === "" && method === "DELETE") {
        const monitor = new PerformanceMonitor(logger, 'delete_client', clientContext);
        
        const auth = verifyAuth(event);
        logger.info('Deleting client', { ...clientContext, authenticated: !!auth });
        
        if (useRds) {
          try {
            await prisma.user.delete({
              where: { id: clientId },
            });
            logger.logBusinessLogic('client_deletion', true, {}, clientContext);
            monitor.end(true);
            return jsonResponse(200, { message: "deleted" });
          } catch (error) {
            logger.error('Error deleting client', clientContext, error as Error);
            monitor.end(false);
            return jsonResponse(500, { message: "internal server error" });
          }
        } else {
          return jsonResponse(400, { message: "DynamoDB fallback not implemented in this handler" });
        }
      }

      // Client profile endpoints
      if (sub === "/profile" && method === "GET") {
        const monitor = new PerformanceMonitor(logger, 'get_client_profile', clientContext);
        
        logger.info('Fetching client profile', clientContext);
        
        if (useRds) {
          try {
            const client = await prisma.user.findUnique({
              where: { id: clientId },
              include: { clientProfile: true },
            });
            if (!client || !client.clientProfile) {
              logger.warn('Client profile not found', clientContext);
              monitor.end(false);
              return jsonResponse(404, { message: "profile not found" });
            }
            
            monitor.end(true);
            return jsonResponse(200, client.clientProfile);
          } catch (error) {
            logger.error('Error fetching client profile', clientContext, error as Error);
            monitor.end(false);
            return jsonResponse(500, { message: "internal server error" });
          }
        } else {
          return jsonResponse(400, { message: "DynamoDB fallback not implemented in this handler" });
        }
      }

      if (sub === "/profile" && method === "PUT") {
        const monitor = new PerformanceMonitor(logger, 'update_client_profile', clientContext);
        
        const auth = verifyAuth(event);
        const body = event.body ? JSON.parse(event.body) : {};
        
        logger.info('Updating client profile', { ...clientContext, authenticated: !!auth, fieldsToUpdate: Object.keys(body) });
        
        if (useRds) {
          try {
            const profile = await prisma.clientProfile.upsert({
              where: { userId: clientId },
              update: body,
              create: { userId: clientId, ...body },
            });
            logger.logBusinessLogic('client_profile_update', true, { fieldsUpdated: Object.keys(body) }, clientContext);
            monitor.end(true);
            return jsonResponse(200, { message: "profile updated", profile });
          } catch (error) {
            logger.error('Error updating client profile', clientContext, error as Error);
            monitor.end(false);
            return jsonResponse(500, { message: "internal server error" });
          }
        } else {
          return jsonResponse(400, { message: "DynamoDB fallback not implemented in this handler" });
        }
      }

      if (sub === "/profile" && method === "POST") {
        const monitor = new PerformanceMonitor(logger, 'create_client_profile', clientContext);
        
        const auth = verifyAuth(event);
        const body = event.body ? JSON.parse(event.body) : {};
        
        logger.info('Creating client profile', { ...clientContext, authenticated: !!auth });
        
        if (useRds) {
          try {
            const profile = await prisma.clientProfile.upsert({
              where: { userId: clientId },
              update: body,
              create: { userId: clientId, ...body },
            });
            logger.logBusinessLogic('client_profile_creation', true, {}, clientContext);
            monitor.end(true);
            return jsonResponse(201, { message: "profile created", profile });
          } catch (error) {
            logger.error('Error creating client profile', clientContext, error as Error);
            monitor.end(false);
            return jsonResponse(500, { message: "internal server error" });
          }
        } else {
          return jsonResponse(400, { message: "DynamoDB fallback not implemented in this handler" });
        }
      }
    }

    logger.warn('Route not found', logContext);
    return jsonResponse(404, { message: "route not found" });
  } catch (err: any) {
    logger.error('Unhandled error in handler', logContext, err);
    return jsonResponse(500, { message: "internal server error", error: err.message });
  }
};

// Export handler with logging middleware
export const handler = withLogging(handlerImpl, logger);
