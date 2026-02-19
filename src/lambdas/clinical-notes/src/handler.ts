import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { v4 as uuidv4 } from "uuid";
import {
  ClinicalNoteCreateRequest,
  ClinicalNoteUpdateRequest,
  ClinicalNoteSignRequest,
  AddendumRequest,
  ClinicalNoteFilters,
} from "./types";
import { VALID_NOTE_TYPES, VALID_DIAGNOSIS_CODES_PATTERN } from "./config";
import { createLogger, PerformanceMonitor } from "../../../shared/logger";
import { createErrorHandler } from "../../../shared/error-handling";
import { ClinicalNoteService } from "../../../lib/clinical-note-service";
import { ClinicalNoteBusinessLogicService } from "../../../lib/clinical-note-business-logic-service";
import { getPrisma } from "../../../lib/prisma-service";

const SERVICE_NAME = "clinical-notes";
const logger = createLogger(SERVICE_NAME);
const errorHandler = createErrorHandler(SERVICE_NAME);

let clinicalNoteService: ClinicalNoteService | null = null;
let businessLogicService: ClinicalNoteBusinessLogicService | null = null;

async function getClinicalNoteService(): Promise<ClinicalNoteService> {
  if (!clinicalNoteService) {
    const prisma = getPrisma();
    clinicalNoteService = new ClinicalNoteService(prisma);
  }
  return clinicalNoteService;
}

async function getBusinessLogicService(): Promise<ClinicalNoteBusinessLogicService> {
  if (!businessLogicService) {
    const prisma = getPrisma();
    businessLogicService = new ClinicalNoteBusinessLogicService(prisma);
  }
  return businessLogicService;
}

/**
 * Convert camelCase object keys to snake_case for API responses
 * This ensures API responses follow the snake_case naming convention
 */
function toSnakeCase(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => toSnakeCase(item));
  }
  
  if (typeof obj !== 'object' || obj instanceof Date) {
    return obj;
  }
  
  const snakeCaseObj: any = {};
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      // Convert camelCase to snake_case
      const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
      snakeCaseObj[snakeKey] = toSnakeCase(obj[key]);
    }
  }
  
  return snakeCaseObj;
}

function jsonResponse(statusCode: number, body: string): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
    },
    body,
  };
}

function validateNoteType(noteType: string): boolean {
  return VALID_NOTE_TYPES.includes(noteType);
}

function validateDiagnosisCodes(codes: string[]): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];
  codes.forEach((code) => {
    if (!VALID_DIAGNOSIS_CODES_PATTERN.test(code)) {
      errors.push(`Invalid diagnosis code format: ${code}. Expected ICD-10 format (e.g., F32.9)`);
    }
  });
  return { isValid: errors.length === 0, errors };
}

function validateCreateRequest(data: ClinicalNoteCreateRequest): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!data.therapistId || typeof data.therapistId !== "number") {
    errors.push("Therapist ID is required and must be a number");
  }

  if (!data.noteType || !validateNoteType(data.noteType)) {
    errors.push(`Note type is required and must be one of: ${VALID_NOTE_TYPES.join(", ")}`);
  }

  if (data.diagnoses && Array.isArray(data.diagnoses)) {
    const diagnosisValidation = validateDiagnosisCodes(data.diagnoses);
    if (!diagnosisValidation.isValid) {
      errors.push(...diagnosisValidation.errors);
    }
  }

  if (data.subjective && typeof data.subjective !== "string") {
    errors.push("Subjective must be a string");
  }

  if (data.objective && typeof data.objective !== "string") {
    errors.push("Objective must be a string");
  }

  if (data.assessment && typeof data.assessment !== "string") {
    errors.push("Assessment must be a string");
  }

  if (data.plan && typeof data.plan !== "string") {
    errors.push("Plan must be a string");
  }

  return { isValid: errors.length === 0, errors };
}

function validateUpdateRequest(data: ClinicalNoteUpdateRequest): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (data.diagnoses && Array.isArray(data.diagnoses)) {
    const diagnosisValidation = validateDiagnosisCodes(data.diagnoses);
    if (!diagnosisValidation.isValid) {
      errors.push(...diagnosisValidation.errors);
    }
  }

  if (data.subjective && typeof data.subjective !== "string") {
    errors.push("Subjective must be a string");
  }

  if (data.objective && typeof data.objective !== "string") {
    errors.push("Objective must be a string");
  }

  if (data.assessment && typeof data.assessment !== "string") {
    errors.push("Assessment must be a string");
  }

  if (data.plan && typeof data.plan !== "string") {
    errors.push("Plan must be a string");
  }

  return { isValid: errors.length === 0, errors };
}

function validateSignRequest(data: ClinicalNoteSignRequest): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!data.therapistId || typeof data.therapistId !== "number") {
    errors.push("Therapist ID is required and must be a number");
  }

  return { isValid: errors.length === 0, errors };
}

function validateAddendumRequest(data: AddendumRequest): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!data.content || typeof data.content !== "string" || data.content.trim().length === 0) {
    errors.push("Content is required and must be a non-empty string");
  }

  if (!data.addedBy || typeof data.addedBy !== "number") {
    errors.push("Added by (therapist ID) is required and must be a number");
  }

  return { isValid: errors.length === 0, errors };
}

export const handler = async (event: any): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || event.path || (event.requestContext as any).http?.path || "/";
  const method = event.httpMethod || (event.requestContext as any).http?.method;
  const requestId = (event.requestContext as any).requestId || uuidv4();

  const logContext = {
    requestId,
    path,
    method,
    userAgent: event.headers?.["user-agent"],
    ip: event.requestContext?.http?.sourceIp,
  };

  try {
    // Handle CORS preflight
    if (method === "OPTIONS") {
      return jsonResponse(200, JSON.stringify({ message: "CORS preflight" }));
    }

    // Create clinical note
    if (path === "/clinical-notes" && method === "POST") {
      const monitor = new PerformanceMonitor(logger, "create_clinical_note", logContext);

      const body = event.body ? JSON.parse(event.body) : {};
      const validationResult = validateCreateRequest(body);

      if (!validationResult.isValid) {
        logger.logValidationError(validationResult.errors, logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(validationResult.errors, requestId, {
          operation: "create_clinical_note",
          ...logContext,
        });
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      try {
        const service = await getClinicalNoteService();
        const note = await service.createClinicalNote(body);

        logger.info("Clinical note created via Prisma", {
          noteId: String(note.id),
          noteType: body.noteType,
          therapistId: String(body.therapistId),
        });

        monitor.end(true, { noteId: note.id });

        // Convert to snake_case for API response
        const responseNote = toSnakeCase(note);
        const successResponse = errorHandler.createSuccessResponse(responseNote, requestId, "Clinical note created successfully");
        return jsonResponse(201, JSON.stringify(successResponse));
      } catch (error) {
        logger.error("Clinical note creation failed", {
          ...logContext,
          error: error instanceof Error ? error.message : String(error),
        });
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to create clinical note",
          requestId,
          { operation: "create_clinical_note", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Get clinical note by ID
    const noteIdMatch = path.match(/^\/clinical-notes\/(\d+)(\/.*)?$/);
    if (noteIdMatch && method === "GET") {
      const monitor = new PerformanceMonitor(logger, "get_clinical_note", logContext);
      const noteId = parseInt(noteIdMatch[1], 10);
      const noteContext = { ...logContext, noteId: String(noteId) };

      try {
        const service = await getClinicalNoteService();
        const note = await service.getClinicalNoteById(noteId);

        if (!note) {
          logger.warn("Clinical note not found", noteContext);
          monitor.end(false);
          const errorResponse = errorHandler.handleNotFoundError("Clinical note", String(noteId), requestId, {
            operation: "get_clinical_note",
            ...noteContext,
          });
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        monitor.end(true);
        // Convert to snake_case for API response
        const responseNote = toSnakeCase(note);
        const successResponse = errorHandler.formatSuccessResponse(responseNote, requestId);
        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error("Error retrieving clinical note", noteContext, error as Error);
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to retrieve clinical note",
          requestId,
          { operation: "get_clinical_note", ...noteContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Update clinical note
    if (noteIdMatch && method === "PUT" && !noteIdMatch[2]) {
      const monitor = new PerformanceMonitor(logger, "update_clinical_note", logContext);
      const noteId = parseInt(noteIdMatch[1], 10);
      const noteContext = { ...logContext, noteId: String(noteId) };

      const body = event.body ? JSON.parse(event.body) : {};
      const validationResult = validateUpdateRequest(body);

      if (!validationResult.isValid) {
        logger.logValidationError(validationResult.errors, noteContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(validationResult.errors, requestId, {
          operation: "update_clinical_note",
          ...noteContext,
        });
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      try {
        const service = await getClinicalNoteService();
        const businessLogic = await getBusinessLogicService();

        // Validate note can be updated (must not be signed)
        const canUpdateValidation = await businessLogic.validateNoteCanBeUpdated(noteId);
        if (!canUpdateValidation.isValid) {
          logger.warn("Cannot update clinical note", {
            ...noteContext,
            reason: canUpdateValidation.error,
          });
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(
            [canUpdateValidation.error || "Cannot update this note"],
            requestId,
            { operation: "update_clinical_note", ...noteContext }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        const note = await service.updateClinicalNote(noteId, body);

        logger.info("Clinical note updated", noteContext);
        monitor.end(true);

        // Convert to snake_case for API response
        const responseNote = toSnakeCase(note);
        const successResponse = errorHandler.formatSuccessResponse(responseNote, requestId);
        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error("Error updating clinical note", noteContext, error as Error);
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to update clinical note",
          requestId,
          { operation: "update_clinical_note", ...noteContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Sign clinical note
    if (noteIdMatch && method === "POST" && noteIdMatch[2] === "/sign") {
      const monitor = new PerformanceMonitor(logger, "sign_clinical_note", logContext);
      const noteId = parseInt(noteIdMatch[1], 10);
      const noteContext = { ...logContext, noteId: String(noteId) };

      const body = event.body ? JSON.parse(event.body) : {};
      const validationResult = validateSignRequest(body);

      if (!validationResult.isValid) {
        logger.logValidationError(validationResult.errors, noteContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(validationResult.errors, requestId, {
          operation: "sign_clinical_note",
          ...noteContext,
        });
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      try {
        const service = await getClinicalNoteService();
        const businessLogic = await getBusinessLogicService();

        // Validate note can be signed
        const canSignValidation = await businessLogic.validateNoteCanBeSigned(noteId);
        if (!canSignValidation.isValid) {
          logger.warn("Cannot sign clinical note", { ...noteContext, reason: canSignValidation.error });
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(
            [canSignValidation.error || "Cannot sign this note"],
            requestId,
            { operation: "sign_clinical_note", ...noteContext }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        // Validate therapist has permission to sign
        const therapistValidation = await businessLogic.validateTherapistCanSign(noteId, body.therapistId);
        if (!therapistValidation.isValid) {
          logger.warn("Therapist cannot sign note", {
            ...noteContext,
            therapistId: String(body.therapistId),
            reason: therapistValidation.error,
          });
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(
            [therapistValidation.error || "Therapist cannot sign this note"],
            requestId,
            { operation: "sign_clinical_note", ...noteContext }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        const note = await service.signClinicalNote(noteId, body.therapistId);

        logger.info("Clinical note signed", { ...noteContext, signedBy: String(body.therapistId) });
        monitor.end(true);

        // Convert to snake_case for API response
        const responseNote = toSnakeCase(note);
        const successResponse = errorHandler.formatSuccessResponse(responseNote, requestId);
        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error("Error signing clinical note", noteContext, error as Error);
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to sign clinical note",
          requestId,
          { operation: "sign_clinical_note", ...noteContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Add addendum to clinical note
    if (noteIdMatch && method === "POST" && noteIdMatch[2] === "/addendum") {
      const monitor = new PerformanceMonitor(logger, "add_addendum", logContext);
      const noteId = parseInt(noteIdMatch[1], 10);
      const noteContext = { ...logContext, noteId: String(noteId) };

      const body = event.body ? JSON.parse(event.body) : {};
      const validationResult = validateAddendumRequest(body);

      if (!validationResult.isValid) {
        logger.logValidationError(validationResult.errors, noteContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(validationResult.errors, requestId, {
          operation: "add_addendum",
          ...noteContext,
        });
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      try {
        const service = await getClinicalNoteService();
        const businessLogic = await getBusinessLogicService();

        // Validate addendum can be added (note must be signed)
        const canAddAddendumValidation = await businessLogic.validateAddendumCanBeAdded(noteId);
        if (!canAddAddendumValidation.isValid) {
          logger.warn("Cannot add addendum to clinical note", {
            ...noteContext,
            reason: canAddAddendumValidation.error,
          });
          monitor.end(false);
          const errorResponse = errorHandler.handleValidationError(
            [canAddAddendumValidation.error || "Cannot add addendum to this note"],
            requestId,
            { operation: "add_addendum", ...noteContext }
          );
          return jsonResponse(errorResponse.statusCode, errorResponse.body);
        }

        const addendumData = {
          content: body.content,
          addedBy: body.addedBy,
          timestamp: new Date(),
        };
        const note = await service.addAddendum(noteId, addendumData);

        logger.info("Addendum added to clinical note", { ...noteContext, addendumCount: note.addendums.length });
        monitor.end(true);

        // Convert to snake_case for API response
        const responseNote = toSnakeCase(note);
        const successResponse = errorHandler.formatSuccessResponse(responseNote, requestId);
        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error("Error adding addendum", noteContext, error as Error);
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to add addendum",
          requestId,
          { operation: "add_addendum", ...noteContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Find notes by therapist
    if (path === "/clinical-notes/therapist" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, "find_notes_by_therapist", logContext);
      const therapistId = (event.queryStringParameters || {})["therapistId"];

      if (!therapistId) {
        logger.logValidationError(["therapistId query parameter required"], logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(
          ["therapistId query parameter is required"],
          requestId,
          { operation: "find_notes_by_therapist", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      try {
        const service = await getClinicalNoteService();
        const notes = await service.findByTherapist(parseInt(therapistId, 10));

        logger.info("Found clinical notes for therapist", { therapistId, count: notes.length });
        monitor.end(true, { itemCount: notes.length });

        // Convert to snake_case for API response
        const responseNotes = notes.map(note => toSnakeCase(note));
        const successResponse = errorHandler.formatPaginatedResponse(responseNotes, responseNotes.length, requestId);
        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error("Error finding notes by therapist", { therapistId }, error as Error);
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to find clinical notes",
          requestId,
          { operation: "find_notes_by_therapist", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Find notes by client
    if (path === "/clinical-notes/client" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, "find_notes_by_client", logContext);
      const clientId = (event.queryStringParameters || {})["clientId"];

      if (!clientId) {
        logger.logValidationError(["clientId query parameter required"], logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(
          ["clientId query parameter is required"],
          requestId,
          { operation: "find_notes_by_client", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      try {
        const service = await getClinicalNoteService();
        const notes = await service.findByClient(parseInt(clientId, 10));

        logger.info("Found clinical notes for client", { clientId, count: notes.length });
        monitor.end(true, { itemCount: notes.length });

        // Convert to snake_case for API response
        const responseNotes = notes.map(note => toSnakeCase(note));
        const successResponse = errorHandler.formatPaginatedResponse(responseNotes, responseNotes.length, requestId);
        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error("Error finding notes by client", { clientId }, error as Error);
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to find clinical notes",
          requestId,
          { operation: "find_notes_by_client", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Find notes by appointment
    if (path === "/clinical-notes/appointment" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, "find_notes_by_appointment", logContext);
      const appointmentId = (event.queryStringParameters || {})["appointmentId"];

      if (!appointmentId) {
        logger.logValidationError(["appointmentId query parameter required"], logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(
          ["appointmentId query parameter is required"],
          requestId,
          { operation: "find_notes_by_appointment", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      try {
        const service = await getClinicalNoteService();
        const notes = await service.findByAppointment(parseInt(appointmentId, 10));

        logger.info("Found clinical notes for appointment", { appointmentId, count: notes.length });
        monitor.end(true, { itemCount: notes.length });

        // Convert to snake_case for API response
        const responseNotes = notes.map(note => toSnakeCase(note));
        const successResponse = errorHandler.formatPaginatedResponse(responseNotes, responseNotes.length, requestId);
        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error("Error finding notes by appointment", { appointmentId }, error as Error);
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to find clinical notes",
          requestId,
          { operation: "find_notes_by_appointment", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Find signed notes
    if (path === "/clinical-notes/signed" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, "find_signed_notes", logContext);

      try {
        const service = await getClinicalNoteService();
        const notes = await service.findSignedNotes();

        logger.info("Found signed clinical notes", { count: notes.length });
        monitor.end(true, { itemCount: notes.length });

        // Convert to snake_case for API response
        const responseNotes = notes.map(note => toSnakeCase(note));
        const successResponse = errorHandler.formatPaginatedResponse(responseNotes, responseNotes.length, requestId);
        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error("Error finding signed notes", {}, error as Error);
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to find signed clinical notes",
          requestId,
          { operation: "find_signed_notes", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Find notes by type
    if (path === "/clinical-notes/type" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, "find_notes_by_type", logContext);
      const noteType = (event.queryStringParameters || {})["noteType"];

      if (!noteType || !validateNoteType(noteType)) {
        logger.logValidationError([`Invalid note type: ${noteType}`], logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(
          [`Note type must be one of: ${VALID_NOTE_TYPES.join(", ")}`],
          requestId,
          { operation: "find_notes_by_type", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      try {
        const service = await getClinicalNoteService();
        const notes = await service.findByNoteType(noteType);

        logger.info("Found clinical notes by type", { noteType, count: notes.length });
        monitor.end(true, { itemCount: notes.length });

        // Convert to snake_case for API response
        const responseNotes = notes.map(note => toSnakeCase(note));
        const successResponse = errorHandler.formatPaginatedResponse(responseNotes, responseNotes.length, requestId);
        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error("Error finding notes by type", { noteType }, error as Error);
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to find clinical notes",
          requestId,
          { operation: "find_notes_by_type", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Find notes by diagnosis
    if (path === "/clinical-notes/diagnosis" && method === "GET") {
      const monitor = new PerformanceMonitor(logger, "find_notes_by_diagnosis", logContext);
      const diagnosisCode = (event.queryStringParameters || {})["code"];

      if (!diagnosisCode) {
        logger.logValidationError(["diagnosis code query parameter required"], logContext);
        monitor.end(false);
        const errorResponse = errorHandler.handleValidationError(
          ["Diagnosis code query parameter is required"],
          requestId,
          { operation: "find_notes_by_diagnosis", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }

      try {
        const service = await getClinicalNoteService();
        const notes = await service.findByDiagnosis(diagnosisCode);

        logger.info("Found clinical notes by diagnosis", { diagnosisCode, count: notes.length });
        monitor.end(true, { itemCount: notes.length });

        // Convert to snake_case for API response
        const responseNotes = notes.map(note => toSnakeCase(note));
        const successResponse = errorHandler.formatPaginatedResponse(responseNotes, responseNotes.length, requestId);
        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error("Error finding notes by diagnosis", { diagnosisCode }, error as Error);
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to find clinical notes",
          requestId,
          { operation: "find_notes_by_diagnosis", ...logContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // Delete clinical note
    if (noteIdMatch && method === "DELETE" && !noteIdMatch[2]) {
      const monitor = new PerformanceMonitor(logger, "delete_clinical_note", logContext);
      const noteId = parseInt(noteIdMatch[1], 10);
      const noteContext = { ...logContext, noteId: String(noteId) };

      try {
        const service = await getClinicalNoteService();
        const note = await service.deleteClinicalNote(noteId);

        logger.info("Clinical note deleted", noteContext);
        monitor.end(true);

        // Convert to snake_case for API response
        const responseNote = toSnakeCase(note);
        const successResponse = errorHandler.formatSuccessResponse(responseNote, requestId);
        return jsonResponse(successResponse.statusCode, successResponse.body);
      } catch (error) {
        logger.error("Error deleting clinical note", noteContext, error as Error);
        monitor.end(false);
        const errorResponse = errorHandler.handleServerError(
          error instanceof Error ? error.message : "Failed to delete clinical note",
          requestId,
          { operation: "delete_clinical_note", ...noteContext }
        );
        return jsonResponse(errorResponse.statusCode, errorResponse.body);
      }
    }

    // 404 - Route not found
    logger.warn("Route not found", logContext);
    const errorResponse = errorHandler.handleNotFoundError("Route", path, requestId, {
      operation: "unknown",
      ...logContext,
    });
    return jsonResponse(errorResponse.statusCode, errorResponse.body);
  } catch (error) {
    logger.error("Unhandled error in clinical notes handler", logContext, error as Error);
    const errorResponse = errorHandler.handleServerError(
      error instanceof Error ? error.message : "Internal server error",
      requestId,
      { operation: "unknown", ...logContext }
    );
    return jsonResponse(errorResponse.statusCode, errorResponse.body);
  }
};
