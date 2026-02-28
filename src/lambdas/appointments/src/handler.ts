import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import {
  AppointmentCreateRequest,
  AppointmentUpdateRequest,
  AppointmentFilters,
  AppointmentStatus
} from "./types";
import { Appointment } from "../../../shared/types";

// Use shared infrastructure components for configuration, error handling, logging, and validation
import { createErrorHandler, withCorsHeaders, ErrorType } from "../../../shared/error-handling";
import { createLogger, withLogging, PerformanceMonitor } from "../../../shared/logger";

// Import Prisma services
import { AppointmentService } from "../../../lib/appointment-service";
import { AppointmentBusinessLogicService } from "../../../lib/appointment-business-logic-service";
import { getPrisma } from "../../../lib/prisma-service";

const SERVICE_NAME = 'appointments';

const logger = createLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);

// Helper function to convert camelCase keys to snake_case
function toSnakeCase(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (obj instanceof Date) {
    return obj.toISOString();
  }

  if (Array.isArray(obj)) {
    return obj.map(item => toSnakeCase(item));
  }

  if (typeof obj === 'object') {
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

// Helper function to transform appointment with enriched therapist data
function transformAppointmentResponse(appointment: any): any {
  const transformed = toSnakeCase(appointment);
  
  // Flatten therapist_profile data into therapist object
  if (transformed.therapist && transformed.therapist.therapist_profile) {
    const profile = transformed.therapist.therapist_profile;
    transformed.therapist = {
      ...transformed.therapist,
      rating: profile.rating,
      years_of_experience: profile.years_of_experience,
      location: profile.location,
      title: profile.title,
      bio: profile.bio,
      session_fees: profile.session_fees,
      accepting_new_clients: profile.accepting_new_clients,
    };
    // Remove the nested therapist_profile object
    delete transformed.therapist.therapist_profile;
  }
  
  return transformed;
}

// Initialize Prisma services
let appointmentService: AppointmentService | null = null;
let appointmentBusinessLogicService: AppointmentBusinessLogicService | null = null;

async function getAppointmentService(): Promise<AppointmentService> {
  if (!appointmentService) {
    const prisma = getPrisma();
    appointmentService = new AppointmentService(prisma);
  }
  return appointmentService;
}

async function getAppointmentBusinessLogicService(): Promise<AppointmentBusinessLogicService> {
  if (!appointmentBusinessLogicService) {
    const prisma = getPrisma();
    appointmentBusinessLogicService = new AppointmentBusinessLogicService(prisma);
  }
  return appointmentBusinessLogicService;
}

function jsonResponse(statusCode: number, body: string): APIGatewayProxyResultV2 {
  return withCorsHeaders({
    statusCode,
    body
  });
}

function validateAppointmentCreate(data: AppointmentCreateRequest): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  // Required field validations
  if (!data.clientId || typeof data.clientId !== 'string' || data.clientId.trim().length === 0) {
    errors.push("Client ID is required and must be a non-empty string");
  }

  if (!data.therapistId || typeof data.therapistId !== 'string' || data.therapistId.trim().length === 0) {
    errors.push("Therapist ID is required and must be a non-empty string");
  }

  if (!data.startTime || typeof data.startTime !== 'string') {
    errors.push("Start time is required and must be a valid ISO string");
  } else {
    const startTime = new Date(data.startTime);
    if (isNaN(startTime.getTime())) {
      errors.push("Invalid start time format - must be a valid ISO date string");
    } else if (startTime < new Date()) {
      errors.push("Start time cannot be in the past");
    }
  }

  if (!data.endTime || typeof data.endTime !== 'string') {
    errors.push("End time is required and must be a valid ISO string");
  } else {
    const endTime = new Date(data.endTime);
    if (isNaN(endTime.getTime())) {
      errors.push("Invalid end time format - must be a valid ISO date string");
    }
  }

  // Validate time range
  if (data.startTime && data.endTime) {
    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);
    if (startTime >= endTime) {
      errors.push("Start time must be before end time");
    }
  }

  // Optional field validations
  if (data.type !== undefined && typeof data.type !== 'string') {
    errors.push("Type must be a string");
  }

  if (data.notes !== undefined && typeof data.notes !== 'string') {
    errors.push("Notes must be a string");
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

function validateAppointmentUpdate(data: AppointmentUpdateRequest): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  // Validate appointment status if provided
  if (data.status !== undefined) {
    const validStatuses: AppointmentStatus[] = ['scheduled', 'confirmed', 'in-progress', 'completed', 'cancelled', 'no-show'];
    if (!validStatuses.includes(data.status)) {
      errors.push(`Appointment status must be one of: ${validStatuses.join(', ')}`);
    }
  }

  // Validate start time if provided
  if (data.startTime !== undefined) {
    if (typeof data.startTime !== 'string') {
      errors.push("Start time must be a valid ISO string");
    } else {
      const startTime = new Date(data.startTime);
      if (isNaN(startTime.getTime())) {
        errors.push("Invalid start time format - must be a valid ISO date string");
      }
    }
  }

  // Validate end time if provided
  if (data.endTime !== undefined) {
    if (typeof data.endTime !== 'string') {
      errors.push("End time must be a valid ISO string");
    } else {
      const endTime = new Date(data.endTime);
      if (isNaN(endTime.getTime())) {
        errors.push("Invalid end time format - must be a valid ISO date string");
      }
    }
  }

  // Validate time range if both provided
  if (data.startTime && data.endTime) {
    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);
    if (startTime >= endTime) {
      errors.push("Start time must be before end time");
    }
  }

  // Validate string fields if provided
  const stringFields = ['type', 'notes', 'videoRoomUrl', 'videoRoomId', 'cancellationReason'];
  stringFields.forEach(field => {
    if (data[field as keyof AppointmentUpdateRequest] !== undefined && typeof data[field as keyof AppointmentUpdateRequest] !== 'string') {
      errors.push(`${field} must be a string`);
    }
  });

  return {
    isValid: errors.length === 0,
    errors
  };
}

function parseFilters(queryParams: Record<string, string | undefined> | null): AppointmentFilters {
  const filters: AppointmentFilters = {};

  if (!queryParams) return filters;

  if (queryParams.status) {
    const statuses = queryParams.status.split(',') as AppointmentStatus[];
    filters.status = statuses.length === 1 ? statuses[0] : statuses;
  }

  if (queryParams.startTime) {
    filters.startTime = queryParams.startTime;
  }

  if (queryParams.endTime) {
    let endTime = queryParams.endTime;

    // Auto-adjust endTime to end-of-day if it's at midnight (00:00:00.000Z)
    // This makes date-only filters inclusive of the entire end date
    const endDate = new Date(endTime);
    if (endDate.getUTCHours() === 0 &&
      endDate.getUTCMinutes() === 0 &&
      endDate.getUTCSeconds() === 0 &&
      endDate.getUTCMilliseconds() === 0) {
      // Set to end of day: 23:59:59.999Z
      endDate.setUTCHours(23, 59, 59, 999);
      endTime = endDate.toISOString();
    }

    filters.endTime = endTime;
  }

  if (queryParams.clientId) {
    filters.clientId = queryParams.clientId;
  }

  if (queryParams.therapistId) {
    filters.therapistId = queryParams.therapistId;
  }

  return filters;
}

async function resolveUserId(idStr: string | number | undefined): Promise<number | undefined> {
  if (idStr === undefined || idStr === null || idStr === '') return undefined;

  // If it's already a number, return directly
  if (typeof idStr === 'number') return idStr;

  // Try parsing as integer first
  const parsedId = parseInt(idStr, 10);
  if (!isNaN(parsedId) && parsedId.toString() === idStr) {
    return parsedId;
  }

  // Not an integer — treat as Cognito UUID and look up by cognitoId
  try {
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({
      where: { cognitoId: idStr },
      select: { id: true }
    });
    return user ? user.id : undefined;
  } catch (e) {
    return undefined;
  }
}

const handlerImpl = async (event: any): Promise<APIGatewayProxyResultV2> => {
  // Handle both API Gateway v1 and v2 event formats
  const path = event.rawPath || event.path || (event.requestContext as any).http?.path || "/";
  const method = event.httpMethod || (event.requestContext as any).http?.method || event.requestContext?.http?.method;
  const requestId = (event.requestContext as any).requestId || event.requestContext?.requestId;

  const logContext = {
    requestId,
    path,
    method,
    userAgent: event.headers?.['user-agent'],
    ip: event.requestContext?.http?.sourceIp
  };

  try {
    // Handle CORS preflight requests
    if (method === "OPTIONS") {
      return jsonResponse(200, JSON.stringify({ message: "CORS preflight" }));
    }

    // Create a new Razorpay Order
    if (path === "/appointments/order" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, 'create_razorpay_order', logContext);
      try {
        const body = event.body ? JSON.parse(event.body) : {};
        if (!body.amount) {
          monitor.end(false);
          return jsonResponse(400, JSON.stringify({
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'amount is required' },
            requestId,
            timestamp: new Date().toISOString()
          }));
        }

        // Use require inside the handler to avoid top-level issues and types
        const Razorpay = require('razorpay');
        const keyId = process.env.RAZORPAY_KEY_ID || 'rzp_test_Rj2dYIRyp99oaS';
        const keySecret = process.env.RAZORPAY_KEY_SECRET || 'NNBbFElOijSCAsqlBySTkMUF';

        const instance = new Razorpay({
          key_id: keyId,
          key_secret: keySecret
        });

        const options = {
          amount: Math.round(body.amount * 100),  // amount in the smallest currency unit
          currency: body.currency || "INR",
          receipt: "rcpt_" + Date.now() + "_" + Math.floor(Math.random() * 1000)
        };

        let order;
        try {
          order = await instance.orders.create(options);
          logger.info('Razorpay order created successfully', { ...logContext, orderId: order.id });
        } catch (apiError: any) {
          logger.error('Razorpay API error', { ...logContext, error: apiError });
          monitor.end(false);
          return jsonResponse(500, JSON.stringify({
            success: false,
            error: { code: 'RAZORPAY_API_ERROR', message: 'Failed to create real Razorpay Order', details: apiError },
            requestId,
            timestamp: new Date().toISOString()
          }));
        }

        monitor.end(true);

        return jsonResponse(201, JSON.stringify({
          success: true,
          data: {
            orderId: order.id,
            amount: order.amount,
            currency: order.currency
          },
          requestId,
          timestamp: new Date().toISOString()
        }));
      } catch (error) {
        logger.error('Failed to create Razorpay order', {
          ...logContext,
          error: error instanceof Error ? error.message : String(error),
        });
        monitor.end(false);
        const errorResponse = errorHandler.handleInternalError(
          requestId,
          error instanceof Error ? error : new Error(String(error)),
          { operation: 'create_razorpay_order', ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Confirm payment and update appointment status to 'confirmed'
    if (path === "/appointments/payment/confirm" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, 'confirm_payment', logContext);
      try {
        const body = event.body ? JSON.parse(event.body) : {};
        const { appointmentId: aptId, paymentTransactionId } = body;

        // Validate required fields
        const validationErrors: string[] = [];
        if (!aptId) {
          validationErrors.push('appointmentId is required');
        }
        if (!paymentTransactionId || typeof paymentTransactionId !== 'string' || paymentTransactionId.trim().length === 0) {
          validationErrors.push('paymentTransactionId is required and must be a non-empty string');
        }

        if (validationErrors.length > 0) {
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(validationErrors, requestId, {
            operation: 'confirm_payment',
            ...logContext
          });
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        const appointmentService = await getAppointmentService();
        const parsedAptId = parseInt(String(aptId), 10);
        if (isNaN(parsedAptId)) {
          monitor.end(false);
          return jsonResponse(400, JSON.stringify({
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'appointmentId must be a valid number' },
            requestId,
            timestamp: new Date().toISOString()
          }));
        }

        // Verify appointment exists and is in 'initiated' status
        const existing = await appointmentService.getAppointmentById(parsedAptId);
        if (!existing) {
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError(
            'Appointment',
            parsedAptId.toString(),
            requestId,
            { operation: 'confirm_payment', ...logContext }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        if (existing.status !== 'initiated') {
          monitor.end(false);
          return jsonResponse(400, JSON.stringify({
            success: false,
            error: {
              code: 'INVALID_STATUS',
              message: `Cannot confirm payment for appointment in '${existing.status}' status. Appointment must be in 'initiated' status.`
            },
            requestId,
            timestamp: new Date().toISOString()
          }));
        }

        // Persist paymentTransactionId, fee details, and set status to 'confirmed'
        const feeDetails = {
          sessionFees: body.sessionFees !== undefined ? parseFloat(String(body.sessionFees)) : undefined,
          gst: body.gst !== undefined ? parseFloat(String(body.gst)) : undefined,
          serviceCharge: body.serviceCharge !== undefined ? parseFloat(String(body.serviceCharge)) : undefined,
          totalFees: body.totalFees !== undefined ? parseFloat(String(body.totalFees)) : undefined,
        };

        const updatedAppointment = await appointmentService.confirmPayment(
          parsedAptId, 
          paymentTransactionId.trim(),
          feeDetails
        );

        logger.logBusinessLogic('payment_confirmation', true, {
          appointmentId: parsedAptId.toString(),
          paymentTransactionId,
        }, logContext);

        monitor.end(true, { appointmentId: parsedAptId.toString() });

        const responseAppointment = toSnakeCase(updatedAppointment);
        const successResponse = errorHandler.createSuccessResponse(
          responseAppointment,
          requestId,
          "Payment confirmed and appointment status updated to confirmed"
        );

        return jsonResponse(200, JSON.stringify(successResponse));
      } catch (error) {
        logger.error('Failed to confirm payment', {
          ...logContext,
          error: error instanceof Error ? error.message : String(error),
        });
        monitor.end(false);
        const errorResponse = errorHandler.handleInternalError(
          requestId,
          error instanceof Error ? error : new Error(String(error)),
          { operation: 'confirm_payment', ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Create a new appointment
    if (path === "/appointments" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, 'create_appointment', logContext);

      const body = event.body ? JSON.parse(event.body) : {};
      const validationResult = validateAppointmentCreate(body);

      if (!validationResult.isValid) {
        logger.logValidationError(validationResult.errors, logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(validationResult.errors, requestId, {
          operation: 'create_appointment',
          ...logContext
        });
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      const appointmentContext = {
        ...logContext,
        clientId: body.clientId,
        therapistId: body.therapistId
      };

      logger.info('Processing appointment creation request', appointmentContext);

      try {
        const appointmentService = await getAppointmentService();

        const resolvedTherapistId = await resolveUserId(body.therapistId);
        const resolvedClientId = await resolveUserId(body.clientId);

        if (!resolvedTherapistId) {
          throw new Error('Invalid therapistId provided');
        }

        // Create appointment with validation
        const appointmentData = {
          therapistId: resolvedTherapistId,
          clientId: resolvedClientId,
          startTime: new Date(body.startTime),
          endTime: new Date(body.endTime),
          type: body.type || 'individual',
          status: body.status || 'scheduled',
          consultingReason: body.consultingReason,
          notes: body.notes,
        };

        const appointment = await appointmentService.createAppointmentWithValidation(appointmentData);

        logger.logBusinessLogic('appointment_creation', true, {
          appointmentId: appointment.id.toString(),
          therapistId: appointment.therapistId.toString(),
          clientId: appointment.clientId?.toString(),
          startTime: appointment.startTime
        }, appointmentContext);

        monitor.end(true, { appointmentId: appointment.id.toString() });

        // Convert to snake_case for API response
        const responseAppointment = toSnakeCase(appointment);
        const successResponse = errorHandler.createSuccessResponse(
          responseAppointment,
          requestId,
          "Appointment created successfully"
        );

        return jsonResponse(201, JSON.stringify(successResponse));
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);

        // Handle scheduling conflicts as 409 Conflict
        if (errorMessage.includes('Scheduling conflict')) {
          logger.warn('Appointment creation failed - scheduling conflict', {
            ...appointmentContext,
            error: errorMessage
          });

          return jsonResponse(409, JSON.stringify({
            success: false,
            error: {
              code: 'SCHEDULING_CONFLICT',
              message: errorMessage
            },
            requestId,
            timestamp: new Date().toISOString()
          }));
        }

        logger.error('Appointment creation failed', {
          ...appointmentContext,
          error: errorMessage,
        });

        const errorResponse = errorHandler.handleInternalError(
          requestId,
          error instanceof Error ? error : new Error(String(error)),
          {
            operation: 'create_appointment',
            ...appointmentContext
          }
        );

        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Get all appointments with filters
    if (path === "/appointments" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'get_appointments', logContext);

      const filters = parseFilters(event.queryStringParameters || null);
      logger.info('Fetching appointments with filters', { ...logContext, filters });

      try {
        const appointmentService = await getAppointmentService();

        const { appointments, total } = await appointmentService.getAppointments(
          20,
          0,
          {
            therapistId: filters.therapistId ? parseInt(filters.therapistId, 10) : undefined,
            clientId: filters.clientId ? parseInt(filters.clientId, 10) : undefined,
            status: Array.isArray(filters.status) ? filters.status[0] : filters.status,
            startDate: filters.startTime ? new Date(filters.startTime) : undefined,
            endDate: filters.endTime ? new Date(filters.endTime) : undefined,
          }
        );

        monitor.end(true, { itemCount: appointments.length });

        const transformedAppointments = appointments.map(apt => transformAppointmentResponse(apt));
        const successResponse = errorHandler.formatPaginatedResponse(
          transformedAppointments,
          total,
          requestId
        );

        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error('Failed to fetch appointments', {
          ...logContext,
          error: error instanceof Error ? error.message : String(error),
        });

        const errorResponse = errorHandler.handleInternalError(
          requestId,
          error instanceof Error ? error : new Error(String(error)),
          {
            operation: 'get_appointments',
            ...logContext
          }
        );

        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Get appointments for a specific therapist
    if (path === "/appointments/therapist" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'get_therapist_appointments', logContext);

      const therapistId = (event.queryStringParameters || {})["therapistId"];
      if (!therapistId) {
        logger.logValidationError(['therapistId query parameter required'], logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(
          ['therapistId query parameter is required'],
          requestId,
          {
            operation: 'get_therapist_appointments',
            ...logContext
          }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      const therapistContext = { ...logContext, therapistId };
      logger.info('Fetching appointments for therapist', therapistContext);

      try {
        const appointmentService = await getAppointmentService();

        // Parse filters from query parameters
        const filters = parseFilters(event.queryStringParameters || null);

        const appointments = await appointmentService.getTherapistAppointments(
          parseInt(therapistId, 10),
          undefined,
          {
            status: Array.isArray(filters.status) ? filters.status[0] : filters.status,
            startDate: filters.startTime ? new Date(filters.startTime) : undefined,
            endDate: filters.endTime ? new Date(filters.endTime) : undefined,
          }
        );

        monitor.end(true, { itemCount: appointments.length });

        const transformedAppointments = appointments.map(apt => transformAppointmentResponse(apt));
        const successResponse = errorHandler.formatPaginatedResponse(
          transformedAppointments,
          appointments.length,
          requestId
        );

        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error('Failed to fetch therapist appointments', {
          ...therapistContext,
          error: error instanceof Error ? error.message : String(error),
        });

        const errorResponse = errorHandler.handleInternalError(
          requestId,
          error instanceof Error ? error : new Error(String(error)),
          {
            operation: 'get_therapist_appointments',
            ...therapistContext
          }
        );

        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Get appointments for a specific client/patient
    if ((path === "/appointments/client" || path === "/appointments/patient") && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'get_client_appointments', logContext);

      const clientId = (event.queryStringParameters || {})["clientId"] || (event.queryStringParameters || {})["patientId"];
      if (!clientId) {
        logger.logValidationError(['clientId or patientId query parameter required'], logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(
          ['clientId or patientId query parameter is required'],
          requestId,
          {
            operation: 'get_client_appointments',
            ...logContext
          }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      const clientContext = { ...logContext, clientId };
      logger.info('Fetching appointments for client', clientContext);

      try {
        const appointmentService = await getAppointmentService();

        // Parse filters from query parameters
        const filters = parseFilters(event.queryStringParameters || null);

        const resolvedClientId = await resolveUserId(clientId);
        if (!resolvedClientId) {
          monitor.end(false);
          return jsonResponse(404, JSON.stringify({
            success: false,
            error: { code: 'NOT_FOUND', message: 'Client not found' },
            requestId,
            timestamp: new Date().toISOString()
          }));
        }

        const appointments = await appointmentService.getClientAppointments(
          resolvedClientId,
          undefined,
          {
            status: Array.isArray(filters.status) ? filters.status[0] : filters.status,
            startDate: filters.startTime ? new Date(filters.startTime) : undefined,
            endDate: filters.endTime ? new Date(filters.endTime) : undefined,
          }
        );

        monitor.end(true, { itemCount: appointments.length });

        const transformedAppointments = appointments.map(apt => transformAppointmentResponse(apt));
        const successResponse = errorHandler.formatPaginatedResponse(
          transformedAppointments,
          appointments.length,
          requestId
        );

        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error('Failed to fetch client appointments', {
          ...clientContext,
          error: error instanceof Error ? error.message : String(error),
        });

        const errorResponse = errorHandler.handleInternalError(
          requestId,
          error instanceof Error ? error : new Error(String(error)),
          {
            operation: 'get_client_appointments',
            ...clientContext
          }
        );

        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Handle appointment-specific routes (MUST come after specific routes like /appointments/client, /appointments/patient and /appointments/therapist)
    const appointmentIdMatch = path.match(/^\/appointments\/([^\/]+)(\/.*)?$/);
    if (appointmentIdMatch && !path.includes('/client') && !path.includes('/therapist') && !path.includes('/patient')) {
      const appointmentId = parseInt(decodeURIComponent(appointmentIdMatch[1]), 10);
      const subPath = appointmentIdMatch[2] || "";
      const appointmentContext = { ...logContext, appointmentId: appointmentId.toString() };

      // Get specific appointment details
      if (subPath === "" && method === "GET") {
        const monitor = new PerformanceMonitor(logger, 'get_appointment', appointmentContext);

        logger.info('Fetching appointment details', appointmentContext);

        try {
          const appointmentService = await getAppointmentService();
          const appointment = await appointmentService.getAppointmentById(appointmentId);

          if (!appointment) {
            logger.warn('Appointment not found', appointmentContext);
            monitor.end(false);
            const errorResponse = errorHandler.handleNotFoundError(
              'Appointment',
              appointmentId.toString(),
              requestId,
              {
                operation: 'get_appointment',
                ...appointmentContext
              }
            );
            return jsonResponse(errorResponse.statusCode, errorResponse.body);
          }

          monitor.end(true);
          const responseAppointment = toSnakeCase(appointment);
          const successResponse = errorHandler.formatSuccessResponse(
            responseAppointment,
            requestId
          );
          return jsonResponse(successResponse.statusCode, successResponse.body);
        } catch (error) {
          logger.error('Failed to fetch appointment', {
            ...appointmentContext,
            error: error instanceof Error ? error.message : String(error),
          });

          const errorResponse = errorHandler.handleInternalError(
            requestId,
            error instanceof Error ? error : new Error(String(error)),
            {
              operation: 'get_appointment',
              ...appointmentContext
            }
          );

          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }
      }

      // Update appointment
      if (subPath === "" && method === "PUT") {
        const monitor = new PerformanceMonitor(logger, 'update_appointment', appointmentContext);

        const body = event.body ? JSON.parse(event.body) : {};
        const updateData: AppointmentUpdateRequest = body;
        const validationResult = validateAppointmentUpdate(updateData);

        if (!validationResult.isValid) {
          logger.logValidationError(validationResult.errors, appointmentContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(
            validationResult.errors,
            requestId,
            {
              operation: 'update_appointment',
              ...appointmentContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        logger.info('Updating appointment', { ...appointmentContext, fieldsToUpdate: Object.keys(body) });

        try {
          const appointmentService = await getAppointmentService();
          const businessLogicService = await getAppointmentBusinessLogicService();

          // Get existing appointment
          const existing = await appointmentService.getAppointmentById(appointmentId);
          if (!existing) {
            logger.warn('Appointment not found for update', appointmentContext);
            monitor.end(false);
            const errorResponse = errorHandler.handleNotFoundError(
              'Appointment',
              appointmentId.toString(),
              requestId,
              {
                operation: 'update_appointment',
                ...appointmentContext
              }
            );
            return jsonResponse(errorResponse.statusCode, errorResponse.body);
          }

          // Validate status transition if status is being updated
          if (updateData.status) {
            const validation = businessLogicService.validateStatusTransition(
              existing.status,
              updateData.status
            );

            if (!validation.isValid) {
              logger.warn('Invalid status transition', {
                ...appointmentContext,
                currentStatus: existing.status,
                newStatus: updateData.status,
                error: validation.error,
              });
              monitor.end(false);
              const errorResponse = errorHandler.handleValidationError(
                [validation.error || 'Invalid status transition'],
                requestId,
                {
                  operation: 'update_appointment',
                  ...appointmentContext
                }
              );
              return jsonResponse(errorResponse.statusCode, errorResponse.body);
            }

            // If transitioning to in-progress, create video room if needed
            if (updateData.status === 'in-progress' && !existing.videoRoomUrl) {
              const updated = await businessLogicService.updateAppointmentWithVideoRoom(appointmentId);
              logger.logBusinessLogic('appointment_update', true, {
                fieldsUpdated: Object.keys(body),
                videoRoomCreated: true
              }, appointmentContext);
              monitor.end(true);

              const responseAppointment = toSnakeCase(updated);
              const successResponse = errorHandler.formatSuccessResponse(
                responseAppointment,
                requestId,
                "Appointment updated successfully with video room"
              );

              return jsonResponse(successResponse.statusCode, successResponse.body);
            }
          }

          // Build update data
          const updatePayload: any = {};
          if (updateData.status) updatePayload.status = updateData.status;
          if (updateData.startTime) updatePayload.startTime = new Date(updateData.startTime);
          if (updateData.endTime) updatePayload.endTime = new Date(updateData.endTime);
          if (updateData.type) updatePayload.type = updateData.type;
          if (updateData.notes) updatePayload.notes = updateData.notes;
          if (updateData.videoRoomUrl) updatePayload.videoRoomUrl = updateData.videoRoomUrl;
          if (updateData.videoRoomId) updatePayload.videoRoomId = updateData.videoRoomId;
          if (updateData.cancellationReason) updatePayload.cancellationReason = updateData.cancellationReason;

          const appointment = await appointmentService.updateAppointment(appointmentId, updatePayload);

          logger.logBusinessLogic('appointment_update', true, { fieldsUpdated: Object.keys(body) }, appointmentContext);
          monitor.end(true);

          const responseAppointment = toSnakeCase(appointment);
          const successResponse = errorHandler.formatSuccessResponse(
            responseAppointment,
            requestId,
            "Appointment updated successfully"
          );

          return jsonResponse(successResponse.statusCode, successResponse.body);
        } catch (error) {
          logger.error('Failed to update appointment', {
            ...appointmentContext,
            error: error instanceof Error ? error.message : String(error),
          });

          const errorResponse = errorHandler.handleInternalError(
            requestId,
            error instanceof Error ? error : new Error(String(error)),
            {
              operation: 'update_appointment',
              ...appointmentContext
            }
          );

          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }
      }

      // Cancel appointment
      if (subPath === "" && method === "DELETE") {
        const monitor = new PerformanceMonitor(logger, 'cancel_appointment', appointmentContext);

        const queryParams = event.queryStringParameters || {};
        const clientId = queryParams.clientId;
        const therapistId = queryParams.therapistId;

        if (!clientId && !therapistId) {
          logger.logValidationError(['clientId or therapistId query parameter required for cancellation'], appointmentContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(
            ['clientId or therapistId query parameter is required for cancellation'],
            requestId,
            {
              operation: 'cancel_appointment',
              ...appointmentContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        const fullContext = { ...appointmentContext, clientId, therapistId };
        logger.info('Processing appointment cancellation', fullContext);

        try {
          const appointmentService = await getAppointmentService();
          // const clientId_num = parseInt(clientId, 10); // Removed as we handle multiple IDs now

          // Get appointment to verify ownership
          const existing = await appointmentService.getAppointmentById(appointmentId);
          if (!existing) {
            logger.warn('Appointment not found for cancellation', fullContext);
            monitor.end(false);
            const errorResponse = errorHandler.handleNotFoundError(
              'Appointment',
              appointmentId.toString(),
              requestId,
              {
                operation: 'cancel_appointment',
                ...fullContext
              }
            );
            return jsonResponse(errorResponse.statusCode, errorResponse.body);
          }

          if (clientId) {
            if (existing.clientId !== parseInt(clientId, 10)) {
              logger.warn('Unauthorized cancellation attempt by client', { ...fullContext, actualClientId: existing.clientId });
              monitor.end(false);
              return jsonResponse(403, JSON.stringify({
                success: false,
                error: {
                  code: ErrorType.AUTHORIZATION_ERROR,
                  message: 'You can only cancel your own appointments'
                },
                requestId,
                timestamp: new Date().toISOString()
              }));
            }
          } else if (therapistId) {
            if (existing.therapistId !== parseInt(therapistId, 10)) {
              logger.warn('Unauthorized cancellation attempt by therapist', { ...fullContext, actualTherapistId: existing.therapistId });
              monitor.end(false);
              return jsonResponse(403, JSON.stringify({
                success: false,
                error: {
                  code: ErrorType.AUTHORIZATION_ERROR,
                  message: 'You can only cancel your own appointments'
                },
                requestId,
                timestamp: new Date().toISOString()
              }));
            }
          }

          const cancelledBy = clientId ? parseInt(clientId, 10) : parseInt(therapistId!, 10);

          if (existing.status === 'cancelled') {
            logger.warn('Attempt to cancel already cancelled appointment', fullContext);
            monitor.end(false);
            const errorResponse = errorHandler.handleValidationError(
              ['Appointment is already cancelled'],
              requestId,
              {
                operation: 'cancel_appointment',
                ...fullContext
              }
            );
            return jsonResponse(errorResponse.statusCode, errorResponse.body);
          }

          if (existing.status === 'completed') {
            logger.warn('Attempt to cancel completed appointment', fullContext);
            monitor.end(false);
            const errorResponse = errorHandler.handleValidationError(
              ['Cannot cancel a completed appointment'],
              requestId,
              {
                operation: 'cancel_appointment',
                ...fullContext
              }
            );
            return jsonResponse(errorResponse.statusCode, errorResponse.body);
          }

          // Parse body to get refundTransactionId if provided (or we'll generate it)
          const bodyData = event.body ? JSON.parse(event.body) : {};
          let refundTransactionId = queryParams.refundTransactionId || bodyData.refundTransactionId;

          // Process refund if appointment has payment and no refund ID provided
          if (existing.paymentTransactionId && !refundTransactionId) {
            logger.info('Processing refund for paid appointment', {
              ...fullContext,
              paymentTransactionId: existing.paymentTransactionId,
              totalFees: existing.totalFees
            });

            try {
              // Use require inside the handler to avoid top-level issues
              const Razorpay = require('razorpay');
              const keyId = process.env.RAZORPAY_KEY_ID || 'rzp_test_Rj2dYIRyp99oaS';
              const keySecret = process.env.RAZORPAY_KEY_SECRET || 'NNBbFElOijSCAsqlBySTkMUF';

              const instance = new Razorpay({
                key_id: keyId,
                key_secret: keySecret
              });

              // Calculate refund amount (full refund by default)
              const refundAmount = existing.totalFees ? Math.round(existing.totalFees * 100) : undefined;

              const refundOptions: any = {
                speed: 'normal',
                notes: {
                  reason: queryParams.cancellationReason || bodyData.cancellationReason || 'Appointment cancelled',
                  appointmentId: appointmentId.toString(),
                  cancelledBy: cancelledBy.toString()
                }
              };

              // Only include amount if we have it (omitting amount refunds the full payment)
              if (refundAmount) {
                refundOptions.amount = refundAmount;
              }

              logger.info('Initiating Razorpay refund', {
                ...fullContext,
                paymentId: existing.paymentTransactionId,
                refundAmount,
                refundOptions
              });

              const refund = await instance.payments.refund(existing.paymentTransactionId, refundOptions);

              refundTransactionId = refund.id;

              logger.info('Refund processed successfully', {
                ...fullContext,
                refundId: refund.id,
                refundAmount: refund.amount,
                refundStatus: refund.status
              });

            } catch (refundError: any) {
              logger.error('Refund processing failed', {
                ...fullContext,
                error: refundError instanceof Error ? refundError.message : String(refundError),
                errorDetails: refundError
              });

              // Log the refund failure but continue with cancellation
              // The appointment will be cancelled but without a refund ID
              // This allows manual refund processing later
              logger.warn('Proceeding with cancellation despite refund failure', fullContext);
            }
          } else if (existing.paymentTransactionId && refundTransactionId) {
            logger.info('Using provided refund transaction ID', {
              ...fullContext,
              refundTransactionId
            });
          } else {
            logger.info('No payment to refund for this appointment', fullContext);
          }

          const cancelled = await appointmentService.cancelAppointment(appointmentId, {
            cancelledBy,
            cancellationReason: queryParams.cancellationReason || bodyData.cancellationReason,
            refundTransactionId,
          });

          logger.logBusinessLogic('appointment_cancellation', true, { 
            cancelledBy,
            refundTransactionId,
            hadPayment: !!existing.paymentTransactionId
          }, fullContext);
          monitor.end(true);

          const responseAppointment = toSnakeCase(cancelled);
          const successResponse = errorHandler.formatSuccessResponse(
            responseAppointment,
            requestId,
            "Appointment cancelled successfully"
          );

          return jsonResponse(successResponse.statusCode, successResponse.body);
        } catch (error) {
          logger.error('Failed to cancel appointment', {
            ...fullContext,
            error: error instanceof Error ? error.message : String(error),
          });

          const errorResponse = errorHandler.handleInternalError(
            requestId,
            error instanceof Error ? error : new Error(String(error)),
            {
              operation: 'cancel_appointment',
              ...fullContext
            }
          );

          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }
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

    // Use shared error handler for consistent error responses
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

// Export handler with logging middleware
export const handler = withLogging(handlerImpl, logger);
