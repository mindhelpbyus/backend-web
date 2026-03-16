import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';
import { IntakeFormService } from '../../../lib/intake-form-service';

const prisma = new PrismaClient();
const intakeFormService = new IntakeFormService(prisma);

const response = (statusCode: number, body: object): APIGatewayProxyResultV2 => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  },
  body: JSON.stringify(body),
});

const validationError = (message: string): APIGatewayProxyResultV2 =>
  response(400, { success: false, error: 'Validation error', message });

const notFoundError = (message: string): APIGatewayProxyResultV2 =>
  response(404, { success: false, error: 'Not found', message });

const handlePrismaError = (error: any): APIGatewayProxyResultV2 => {
  if (error?.code === 'P2003') {
    return response(400, {
      success: false,
      error: 'Validation error',
      message: 'Invalid reference: referenced record does not exist',
    });
  }
  if (error?.code === 'P2025') {
    return response(404, {
      success: false,
      error: 'Not found',
      message: 'Record not found',
    });
  }
  throw error;
};

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || event.requestContext?.http?.path || '/';
  const method = event.requestContext?.http?.method || 'GET';

  console.log('Intake Forms Lambda - Path:', path, 'Method:', method);

  try {
    // POST /intake-forms — Create intake form
    if (path === '/intake-forms' && method === 'POST') {
      let body: any;
      try {
        body = JSON.parse(event.body || '{}');
      } catch {
        return validationError('Invalid JSON in request body');
      }

      const { therapistId, clientId, appointmentId, presentingConcerns, treatmentGoals,
              emergencyContactName, emergencyContactPhone, referralSource,
              medications, medicalHistory, treatmentNotes } = body;

      if (!therapistId || !clientId) {
        return validationError('Missing required fields: therapistId and clientId are required');
      }

      try {
        const intakeForm = await intakeFormService.createIntakeForm({
          therapistId: Number(therapistId),
          clientId: Number(clientId),
          appointmentId: appointmentId ? Number(appointmentId) : undefined,
          presentingConcerns,
          treatmentGoals,
          emergencyContactName,
          emergencyContactPhone,
          referralSource,
          medications,
          medicalHistory,
          treatmentNotes,
        });

        return response(201, { success: true, data: intakeForm });
      } catch (error: any) {
        return handlePrismaError(error);
      }
    }

    // GET /intake-forms — Get intake form for client
    if (path === '/intake-forms' && method === 'GET') {
      const queryParams = event.queryStringParameters || {};
      const { clientId, therapistId } = queryParams;

      if (!clientId) {
        return validationError('clientId query parameter is required');
      }

      if (isNaN(Number(clientId))) {
        return validationError('clientId must be a valid number');
      }

      try {
        const intakeForm = await intakeFormService.getIntakeFormForClient({
          clientId: Number(clientId),
          therapistId: therapistId ? Number(therapistId) : undefined,
        });

        return response(200, { success: true, data: intakeForm });
      } catch (error: any) {
        return handlePrismaError(error);
      }
    }

    // GET /intake-forms/{id} — Get single intake form by ID
    if (path.startsWith('/intake-forms/') && method === 'GET') {
      const idStr = path.split('/').pop();

      if (!idStr || isNaN(Number(idStr))) {
        return validationError('Invalid id: must be a valid number');
      }

      try {
        const intakeForm = await intakeFormService.getIntakeFormById(Number(idStr));

        if (intakeForm === null) {
          return notFoundError('Intake form not found');
        }

        return response(200, { success: true, data: intakeForm });
      } catch (error: any) {
        return handlePrismaError(error);
      }
    }

    // PUT /intake-forms/{id} — Update intake form
    if (path.startsWith('/intake-forms/') && method === 'PUT') {
      const idStr = path.split('/').pop();

      if (!idStr || isNaN(Number(idStr))) {
        return validationError('Invalid id: must be a valid number');
      }

      let body: any;
      try {
        body = JSON.parse(event.body || '{}');
      } catch {
        return validationError('Invalid JSON in request body');
      }

      const { presentingConcerns, treatmentGoals, emergencyContactName, emergencyContactPhone,
              referralSource, medications, medicalHistory, treatmentNotes } = body;

      try {
        const updated = await intakeFormService.updateIntakeForm(Number(idStr), {
          presentingConcerns,
          treatmentGoals,
          emergencyContactName,
          emergencyContactPhone,
          referralSource,
          medications,
          medicalHistory,
          treatmentNotes,
        });

        return response(200, { success: true, data: updated });
      } catch (error: any) {
        return handlePrismaError(error);
      }
    }

    // DELETE /intake-forms/{id} — Delete intake form
    if (path.startsWith('/intake-forms/') && method === 'DELETE') {
      const idStr = path.split('/').pop();

      if (!idStr || isNaN(Number(idStr))) {
        return validationError('Invalid id: must be a valid number');
      }

      try {
        await intakeFormService.deleteIntakeForm(Number(idStr));

        return response(200, { success: true, message: 'Intake form deleted successfully' });
      } catch (error: any) {
        return handlePrismaError(error);
      }
    }

    // Route not found
    console.log('Route not found:', path, method);
    return response(404, {
      success: false,
      error: 'Route not found',
      message: `No route found for ${method} ${path}`,
    });

  } catch (error) {
    console.error('Error in intake-forms handler:', error);

    let errorMessage = 'An unexpected error occurred';
    if (error instanceof Error) {
      const isDevelopment = process.env.NODE_ENV !== 'production';
      errorMessage = isDevelopment ? error.message : 'An unexpected error occurred';
    }

    return response(500, {
      success: false,
      error: 'Internal server error',
      message: errorMessage,
    });
  }
};
