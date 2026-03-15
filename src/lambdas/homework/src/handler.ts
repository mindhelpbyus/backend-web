import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';
import { HomeworkService } from '../../../lib/homework-service';

const prisma = new PrismaClient();
const homeworkService = new HomeworkService(prisma);

const VALID_STATUSES = ['assigned', 'in_progress', 'completed', 'missed', 'overdue'];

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

  console.log('Homework Lambda - Path:', path, 'Method:', method);

  try {
    // POST /homework — Create homework
    if (path === '/homework' && method === 'POST') {
      let body: any;
      try {
        body = JSON.parse(event.body || '{}');
      } catch {
        return validationError('Invalid JSON in request body');
      }

      const { therapistId, clientId, title, instructions, category, status, assignedDate, dueDate, appointmentId, templateId } = body;

      if (!therapistId || !clientId || !title) {
        return validationError('Missing required fields: therapistId, clientId, and title are required');
      }

      try {
        const homework = await homeworkService.createHomework({
          therapistId: Number(therapistId),
          clientId: Number(clientId),
          title,
          instructions,
          category,
          status,
          assignedDate: assignedDate ? new Date(assignedDate) : undefined,
          dueDate: dueDate ? new Date(dueDate) : undefined,
          appointmentId: appointmentId ? Number(appointmentId) : undefined,
          templateId: templateId ? Number(templateId) : undefined,
        });

        return response(201, { success: true, data: homework });
      } catch (error: any) {
        return handlePrismaError(error);
      }
    }

    // GET /homework — List homework
    if (path === '/homework' && method === 'GET') {
      const queryParams = event.queryStringParameters || {};
      const { clientId, status, therapistId } = queryParams;

      if (!clientId) {
        return validationError('clientId query parameter is required');
      }

      if (isNaN(Number(clientId))) {
        return validationError('clientId must be a valid number');
      }

      try {
        const records = await homeworkService.listHomework({
          clientId: Number(clientId),
          status: status || undefined,
          therapistId: therapistId ? Number(therapistId) : undefined,
        });

        return response(200, { success: true, data: records });
      } catch (error: any) {
        return handlePrismaError(error);
      }
    }

    // GET /homework/{id} — Get single homework
    if (path.startsWith('/homework/') && method === 'GET') {
      const idStr = path.split('/').pop();

      if (!idStr || isNaN(Number(idStr))) {
        return validationError('Invalid id: must be a valid number');
      }

      try {
        const homework = await homeworkService.getHomeworkById(Number(idStr));

        if (homework === null) {
          return notFoundError('Homework not found');
        }

        return response(200, { success: true, data: homework });
      } catch (error: any) {
        return handlePrismaError(error);
      }
    }

    // PATCH /homework/{id} — Update homework
    if (path.startsWith('/homework/') && method === 'PATCH') {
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

      const { status, clientResponse, therapistFeedback } = body;

      if (status !== undefined && !VALID_STATUSES.includes(status)) {
        return validationError(
          `Invalid status value. Valid values are: ${VALID_STATUSES.join(', ')}`
        );
      }

      try {
        const updated = await homeworkService.updateHomework(Number(idStr), {
          status,
          clientResponse,
          therapistFeedback,
        });

        return response(200, { success: true, data: updated });
      } catch (error: any) {
        return handlePrismaError(error);
      }
    }

    // DELETE /homework/{id} — Delete homework
    if (path.startsWith('/homework/') && method === 'DELETE') {
      const idStr = path.split('/').pop();

      if (!idStr || isNaN(Number(idStr))) {
        return validationError('Invalid id: must be a valid number');
      }

      try {
        await homeworkService.deleteHomework(Number(idStr));

        return response(200, { success: true, message: 'Homework deleted successfully' });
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
    console.error('Error in homework handler:', error);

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
// Force redeploy
console.log("Restored!");
// forces rebuild again
console.log("Trigger Redploy 2");
