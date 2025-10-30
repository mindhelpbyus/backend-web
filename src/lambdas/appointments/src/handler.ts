import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import {
  PutCommand,
  GetCommand,
  ScanCommand,
  QueryCommand,
  UpdateCommand,
  DeleteCommand
} from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";
import { 
  Appointment, 
  AppointmentCreateRequest, 
  AppointmentUpdateRequest, 
  AppointmentFilters,
  AppointmentStatus 
} from "./types";

// Use shared infrastructure components for configuration, error handling, logging, and validation
import { getTableName } from "../../../shared/config";
import { createErrorHandler, withCorsHeaders, ErrorType } from "../../../shared/error-handling";
import { createLogger, withLogging, PerformanceMonitor } from "../../../shared/logger";
import { validateDoctorExists } from "../../../shared/referential-integrity";

// Use local DynamoDB client to avoid version conflicts
import { getDynamoDBClient } from "./config";

const SERVICE_NAME = 'appointments';

const doc = getDynamoDBClient();
const logger = createLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);

// Ensure DynamoDB is using local endpoint in test environment
if (process.env.DYNAMODB_ENDPOINT) {
  logger.info("Using local DynamoDB endpoint", { endpoint: process.env.DYNAMODB_ENDPOINT });
}

function jsonResponse(statusCode: number, body: string): APIGatewayProxyResultV2 {
  return withCorsHeaders({
    statusCode,
    body
  });
}

// Authentication will be handled by API Gateway or separate auth service
// For now, we'll focus on the core appointment functionality

function validateAppointmentCreate(data: AppointmentCreateRequest): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  // Required field validations
  if (!data.patientId || typeof data.patientId !== 'string' || data.patientId.trim().length === 0) {
    errors.push("Patient ID is required and must be a non-empty string");
  }
  
  if (!data.doctorId || typeof data.doctorId !== 'string' || data.doctorId.trim().length === 0) {
    errors.push("Doctor ID is required and must be a non-empty string");
  }
  
  if (!data.scheduleDate || typeof data.scheduleDate !== 'string') {
    errors.push("Schedule date is required and must be a valid ISO string");
  } else {
    const scheduleDate = new Date(data.scheduleDate);
    if (isNaN(scheduleDate.getTime())) {
      errors.push("Invalid schedule date format - must be a valid ISO date string");
    } else if (scheduleDate < new Date()) {
      errors.push("Schedule date cannot be in the past");
    }
  }
  
  // Optional field validations
  if (data.duration !== undefined) {
    if (typeof data.duration !== 'number' || data.duration < 15 || data.duration > 180) {
      errors.push("Duration must be a number between 15 and 180 minutes");
    }
  }
  
  if (data.paymentAmount !== undefined) {
    if (typeof data.paymentAmount !== 'number' || data.paymentAmount < 0) {
      errors.push("Payment amount must be a non-negative number");
    }
  }
  
  if (data.paymentStatus !== undefined) {
    const validStatuses = ['pending', 'paid', 'failed', 'refunded'];
    if (!validStatuses.includes(data.paymentStatus)) {
      errors.push(`Payment status must be one of: ${validStatuses.join(', ')}`);
    }
  }
  
  if (data.symptoms !== undefined) {
    if (!Array.isArray(data.symptoms)) {
      errors.push("Symptoms must be an array of strings");
    } else if (data.symptoms.some(symptom => typeof symptom !== 'string')) {
      errors.push("All symptoms must be strings");
    }
  }
  
  if (data.notes !== undefined && typeof data.notes !== 'string') {
    errors.push("Notes must be a string");
  }
  
  if (data.videoLink !== undefined && typeof data.videoLink !== 'string') {
    errors.push("Video link must be a string");
  }
  
  return {
    isValid: errors.length === 0,
    errors
  };
}

function validateAppointmentUpdate(data: AppointmentUpdateRequest): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  // Validate appointment status if provided
  if (data.appointmentStatus !== undefined) {
    const validStatuses: AppointmentStatus[] = ['scheduled', 'confirmed', 'in-progress', 'completed', 'cancelled', 'no-show'];
    if (!validStatuses.includes(data.appointmentStatus)) {
      errors.push(`Appointment status must be one of: ${validStatuses.join(', ')}`);
    }
  }
  
  // Validate schedule date if provided
  if (data.scheduleDate !== undefined) {
    if (typeof data.scheduleDate !== 'string') {
      errors.push("Schedule date must be a valid ISO string");
    } else {
      const scheduleDate = new Date(data.scheduleDate);
      if (isNaN(scheduleDate.getTime())) {
        errors.push("Invalid schedule date format - must be a valid ISO date string");
      }
    }
  }
  
  // Validate duration if provided
  if (data.duration !== undefined) {
    if (typeof data.duration !== 'number' || data.duration < 15 || data.duration > 180) {
      errors.push("Duration must be a number between 15 and 180 minutes");
    }
  }
  
  // Validate payment fields if provided
  if (data.paymentAmount !== undefined) {
    if (typeof data.paymentAmount !== 'number' || data.paymentAmount < 0) {
      errors.push("Payment amount must be a non-negative number");
    }
  }
  
  if (data.paymentStatus !== undefined) {
    const validStatuses = ['pending', 'paid', 'failed', 'refunded'];
    if (!validStatuses.includes(data.paymentStatus)) {
      errors.push(`Payment status must be one of: ${validStatuses.join(', ')}`);
    }
  }
  
  // Validate rating if provided
  if (data.rating !== undefined) {
    if (typeof data.rating !== 'number' || data.rating < 1 || data.rating > 5) {
      errors.push("Rating must be a number between 1 and 5");
    }
  }
  
  // Validate boolean fields if provided
  if (data.followUpRequired !== undefined && typeof data.followUpRequired !== 'boolean') {
    errors.push("Follow up required must be a boolean");
  }
  
  // Validate string fields if provided
  const stringFields = ['videoLink', 'paymentId', 'reviewText', 'notes', 'diagnosis', 'prescription', 'cancellationReason'];
  stringFields.forEach(field => {
    if (data[field as keyof AppointmentUpdateRequest] !== undefined && typeof data[field as keyof AppointmentUpdateRequest] !== 'string') {
      errors.push(`${field} must be a string`);
    }
  });
  
  // Validate symptoms array if provided
  if (data.symptoms !== undefined) {
    if (!Array.isArray(data.symptoms)) {
      errors.push("Symptoms must be an array of strings");
    } else if (data.symptoms.some(symptom => typeof symptom !== 'string')) {
      errors.push("All symptoms must be strings");
    }
  }
  
  // Validate follow up date if provided
  if (data.followUpDate !== undefined) {
    if (typeof data.followUpDate !== 'string') {
      errors.push("Follow up date must be a valid ISO string");
    } else {
      const followUpDate = new Date(data.followUpDate);
      if (isNaN(followUpDate.getTime())) {
        errors.push("Invalid follow up date format - must be a valid ISO date string");
      }
    }
  }
  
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
  
  if (queryParams.fromDate) {
    filters.fromDate = queryParams.fromDate;
  }
  
  if (queryParams.toDate) {
    filters.toDate = queryParams.toDate;
  }
  
  if (queryParams.patientId) {
    filters.patientId = queryParams.patientId;
  }
  
  if (queryParams.doctorId) {
    filters.doctorId = queryParams.doctorId;
  }
  
  return filters;
}

async function getFilteredAppointments(filters: AppointmentFilters): Promise<Appointment[]> {
  let appointments: Appointment[] = [];
  const tableName = getTableName('appointments');
  
  if (filters.patientId) {
    // Query by patient index
    const result = await doc.send(new QueryCommand({
      TableName: tableName,
      IndexName: "patient-index",
      KeyConditionExpression: "patientId = :patientId",
      ExpressionAttributeValues: { ":patientId": filters.patientId }
    }));
    appointments = result.Items as Appointment[] || [];
  } else if (filters.doctorId) {
    // Query by doctor index
    const result = await doc.send(new QueryCommand({
      TableName: tableName,
      IndexName: "doctor-index",
      KeyConditionExpression: "doctorId = :doctorId",
      ExpressionAttributeValues: { ":doctorId": filters.doctorId }
    }));
    appointments = result.Items as Appointment[] || [];
  } else {
    // Scan all appointments
    const result = await doc.send(new ScanCommand({ TableName: tableName }));
    appointments = result.Items as Appointment[] || [];
  }
  
  // Apply additional filters
  return appointments.filter(appointment => {
    // Status filter
    if (filters.status) {
      const statusArray = Array.isArray(filters.status) ? filters.status : [filters.status];
      if (!statusArray.includes(appointment.appointmentStatus)) {
        return false;
      }
    }
    
    // Date range filter
    if (filters.fromDate && appointment.scheduleDate < filters.fromDate) {
      return false;
    }
    
    if (filters.toDate && appointment.scheduleDate > filters.toDate) {
      return false;
    }
    
    return true;
  });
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
      
      const appointmentId = uuidv4();
      const now = new Date().toISOString();
      const appointmentContext = { ...logContext, appointmentId, patientId: body.patientId, doctorId: body.doctorId };
      
      logger.info('Processing appointment creation request', appointmentContext);
      
      // Validate doctor exists before creating appointment
      const doctorValidation = await validateDoctorExists(body.doctorId, appointmentContext);
      if (!doctorValidation.isValid) {
        logger.warn('Appointment creation failed - doctor not found', appointmentContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleNotFoundError(
          'Doctor', 
          body.doctorId, 
          requestId,
          {
            operation: 'create_appointment',
            ...appointmentContext
          }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
      
      const appointment: Appointment = {
        appointmentId,
        patientId: body.patientId,
        doctorId: body.doctorId,
        appointmentStatus: 'scheduled',
        scheduleDate: body.scheduleDate,
        duration: body.duration || 30,
        videoLink: body.videoLink,
        paymentId: body.paymentId,
        paymentStatus: body.paymentStatus || 'pending',
        paymentAmount: body.paymentAmount,
        notes: body.notes,
        symptoms: body.symptoms || [],
        createdAt: now
      };
      
      const dbStart = Date.now();
      await doc.send(new PutCommand({ 
        TableName: getTableName('appointments'), 
        Item: appointment 
      }));
      logger.logDatabaseOperation('put', getTableName('appointments'), true, Date.now() - dbStart, appointmentContext);
      
      logger.logBusinessLogic('appointment_creation', true, { 
        appointmentId, 
        patientId: body.patientId, 
        doctorId: body.doctorId, 
        scheduleDate: body.scheduleDate 
      }, appointmentContext);
      monitor.end(true, { appointmentId });
      
      const successResponse = errorHandler.createSuccessResponse(
        appointment,
        requestId,
        "Appointment created successfully"
      );
      
      return jsonResponse(201, JSON.stringify(successResponse));
    }

    // Get all appointments with filters
    if (path === "/appointments" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'get_appointments', logContext);
      
      const filters = parseFilters(event.queryStringParameters || null);
      logger.info('Fetching appointments with filters', { ...logContext, filters });
      
      const appointments = await getFilteredAppointments(filters);
      
      monitor.end(true, { itemCount: appointments.length });
      
      const successResponse = errorHandler.formatPaginatedResponse(
        appointments,
        appointments.length,
        requestId
      );
      
      return jsonResponse(successResponse.statusCode, successResponse.body);
    }

    // Get appointments for a specific patient
    if (path === "/appointments/patient" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'get_patient_appointments', logContext);
      
      const patientId = (event.queryStringParameters || {})["patientId"];
      if (!patientId) {
        logger.logValidationError(['patientId query parameter required'], logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(
          ['patientId query parameter is required'], 
          requestId,
          {
            operation: 'get_patient_appointments',
            ...logContext
          }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
      
      const patientContext = { ...logContext, patientId };
      logger.info('Fetching appointments for patient', patientContext);
      
      const filters = parseFilters(event.queryStringParameters || null);
      filters.patientId = patientId;
      const appointments = await getFilteredAppointments(filters);
      
      monitor.end(true, { itemCount: appointments.length });
      
      const successResponse = errorHandler.formatPaginatedResponse(
        appointments,
        appointments.length,
        requestId
      );
      
      return jsonResponse(successResponse.statusCode, successResponse.body);
    }

    // Get appointments for a specific doctor
    if (path === "/appointments/doctor" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, 'get_doctor_appointments', logContext);
      
      const doctorId = (event.queryStringParameters || {})["doctorId"];
      if (!doctorId) {
        logger.logValidationError(['doctorId query parameter required'], logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(
          ['doctorId query parameter is required'], 
          requestId,
          {
            operation: 'get_doctor_appointments',
            ...logContext
          }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
      
      const doctorContext = { ...logContext, doctorId };
      logger.info('Fetching appointments for doctor', doctorContext);
      
      // Validate doctor exists
      const doctorValidation = await validateDoctorExists(doctorId, doctorContext);
      if (!doctorValidation.isValid) {
        logger.warn('Doctor appointments request failed - doctor not found', doctorContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleNotFoundError(
          'Doctor', 
          doctorId, 
          requestId,
          {
            operation: 'get_doctor_appointments',
            ...doctorContext
          }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
      
      const filters = parseFilters(event.queryStringParameters || null);
      filters.doctorId = doctorId;
      const appointments = await getFilteredAppointments(filters);
      
      monitor.end(true, { itemCount: appointments.length });
      
      const successResponse = errorHandler.formatPaginatedResponse(
        appointments,
        appointments.length,
        requestId
      );
      
      return jsonResponse(successResponse.statusCode, successResponse.body);
    }

    // Handle appointment-specific routes
    const appointmentIdMatch = path.match(/^\/appointments\/([^\/]+)(\/.*)?$/);
    if (appointmentIdMatch) {
      const appointmentId = decodeURIComponent(appointmentIdMatch[1]);
      const subPath = appointmentIdMatch[2] || "";
      const appointmentContext = { ...logContext, appointmentId };

      // Get specific appointment details
      if (subPath === "" && method === "GET") {
        const monitor = new PerformanceMonitor(logger, 'get_appointment', appointmentContext);
        
        logger.info('Fetching appointment details', appointmentContext);
        
        const dbStart = Date.now();
        const result = await doc.send(new GetCommand({ 
          TableName: getTableName('appointments'), 
          Key: { appointmentId } 
        }));
        logger.logDatabaseOperation('get', getTableName('appointments'), true, Date.now() - dbStart, appointmentContext);
        
        if (!result.Item) {
          logger.warn('Appointment not found', appointmentContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError(
            'Appointment', 
            appointmentId, 
            requestId,
            {
              operation: 'get_appointment',
              ...appointmentContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        const appointment = result.Item as Appointment;
        const fullContext = { ...appointmentContext, patientId: appointment.patientId, doctorId: appointment.doctorId };
        
        monitor.end(true);
        const successResponse = errorHandler.formatSuccessResponse(
          result.Item,
          requestId
        );
        return jsonResponse(successResponse.statusCode, successResponse.body);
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
        
        // Check if appointment exists first
        const existingResult = await doc.send(new GetCommand({ 
          TableName: getTableName('appointments'), 
          Key: { appointmentId } 
        }));
        
        if (!existingResult.Item) {
          logger.warn('Attempted to update non-existent appointment', appointmentContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError(
            'Appointment', 
            appointmentId, 
            requestId,
            {
              operation: 'update_appointment',
              ...appointmentContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        // Build update expression
        const expressions = [];
        const attrVals: any = {};
        const attrNames: any = {};
        let i = 0;
        
        for (const [key, value] of Object.entries(updateData)) {
          if (value !== undefined) {
            i++;
            const nameKey = `#n${i}`;
            const valKey = `:v${i}`;
            expressions.push(`${nameKey} = ${valKey}`);
            attrNames[nameKey] = key;
            attrVals[valKey] = value;
          }
        }
        
        if (expressions.length === 0) {
          logger.logValidationError(['no fields to update'], appointmentContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(
            ['No fields to update'], 
            requestId,
            {
              operation: 'update_appointment',
              ...appointmentContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        // Add updatedAt timestamp
        i++;
        expressions.push(`#n${i} = :v${i}`);
        attrNames[`#n${i}`] = "updatedAt";
        attrVals[`:v${i}`] = new Date().toISOString();
        
        // If cancelling, add cancellation timestamp
        if (updateData.appointmentStatus === 'cancelled') {
          i++;
          expressions.push(`#n${i} = :v${i}`);
          attrNames[`#n${i}`] = "cancelledAt";
          attrVals[`:v${i}`] = new Date().toISOString();
        }
        
        const updateExpr = "SET " + expressions.join(", ");
        
        const dbStart = Date.now();
        const updateResult = await doc.send(new UpdateCommand({
          TableName: getTableName('appointments'),
          Key: { appointmentId },
          UpdateExpression: updateExpr,
          ExpressionAttributeNames: attrNames,
          ExpressionAttributeValues: attrVals,
          ReturnValues: "ALL_NEW"
        }));
        logger.logDatabaseOperation('update', getTableName('appointments'), true, Date.now() - dbStart, appointmentContext);
        
        logger.logBusinessLogic('appointment_update', true, { fieldsUpdated: Object.keys(body) }, appointmentContext);
        monitor.end(true);
        
        const successResponse = errorHandler.formatSuccessResponse(
          updateResult.Attributes,
          requestId,
          "Appointment updated successfully"
        );
        
        return jsonResponse(successResponse.statusCode, successResponse.body);
      }

      // Delete appointment (cancel)
      if (subPath === "" && method === "DELETE") {
        const monitor = new PerformanceMonitor(logger, 'cancel_appointment', appointmentContext);
        
        const queryParams = event.queryStringParameters || {};
        const patientId = queryParams.patientId;
        
        if (!patientId) {
          logger.logValidationError(['patientId query parameter required for cancellation'], appointmentContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(
            ['patientId query parameter is required for cancellation'], 
            requestId,
            {
              operation: 'cancel_appointment',
              ...appointmentContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        const fullContext = { ...appointmentContext, patientId };
        logger.info('Processing appointment cancellation', fullContext);
        
        // First get the appointment to verify it exists and belongs to the patient
        const dbStart = Date.now();
        const result = await doc.send(new GetCommand({ 
          TableName: getTableName('appointments'), 
          Key: { appointmentId } 
        }));
        logger.logDatabaseOperation('get', getTableName('appointments'), true, Date.now() - dbStart, appointmentContext);
        
        if (!result.Item) {
          logger.warn('Appointment not found for cancellation', fullContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError(
            'Appointment', 
            appointmentId, 
            requestId,
            {
              operation: 'cancel_appointment',
              ...fullContext
            }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }
        
        const appointment = result.Item as Appointment;
        if (appointment.patientId !== patientId) {
          logger.warn('Unauthorized cancellation attempt', { ...fullContext, actualPatientId: appointment.patientId });
          monitor.end(false);
          const errorResponse = errorHandler.handleInternalError(
            requestId,
            new Error("You can only cancel your own appointments"),
            {
              operation: 'cancel_appointment',
              errorType: ErrorType.AUTHORIZATION_ERROR,
              ...fullContext
            }
          );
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
        
        if (appointment.appointmentStatus === 'cancelled') {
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
        
        if (appointment.appointmentStatus === 'completed') {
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
        
        // Update appointment status to cancelled instead of deleting
        const now = new Date().toISOString();
        const updateStart = Date.now();
        const updateResult = await doc.send(new UpdateCommand({
          TableName: getTableName('appointments'),
          Key: { appointmentId },
          UpdateExpression: "SET appointmentStatus = :status, cancelledAt = :cancelledAt, cancelledBy = :cancelledBy, updatedAt = :updatedAt",
          ExpressionAttributeValues: {
            ":status": "cancelled",
            ":cancelledAt": now,
            ":cancelledBy": patientId,
            ":updatedAt": now
          },
          ReturnValues: "ALL_NEW"
        }));
        logger.logDatabaseOperation('update', getTableName('appointments'), true, Date.now() - updateStart, fullContext);
        
        logger.logBusinessLogic('appointment_cancellation', true, { cancelledBy: patientId }, fullContext);
        monitor.end(true);
        
        const successResponse = errorHandler.formatSuccessResponse(
          updateResult.Attributes,
          requestId,
          "Appointment cancelled successfully"
        );
        
        return jsonResponse(successResponse.statusCode, successResponse.body);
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
