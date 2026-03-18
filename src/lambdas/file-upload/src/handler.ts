import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';
import { S3Client } from '@aws-sdk/client-s3';
import { FileUploadService } from '../../../lib/file-upload-service';

const prisma = new PrismaClient();
const s3 = new S3Client({ region: process.env.AWS_REGION });
const s3BucketName = process.env.S3_BUCKET_NAME || '';
const fileUploadService = new FileUploadService(prisma, s3, s3BucketName);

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

const handleServiceError = (error: any): APIGatewayProxyResultV2 => {
  const statusCode = error?.statusCode;

  if (statusCode === 403) {
    return response(403, { success: false, error: 'Forbidden', message: error.message || 'Access denied' });
  }
  if (statusCode === 404) {
    return response(404, { success: false, error: 'Not found', message: error.message || 'Record not found' });
  }

  // Prisma error codes
  if (error?.code === 'P2002') {
    return response(409, { success: false, error: 'Conflict', message: 'A file with this S3 key already exists' });
  }
  if (error?.code === 'P2003') {
    return response(400, { success: false, error: 'Validation error', message: 'Invalid reference: referenced record does not exist' });
  }
  if (error?.code === 'P2025') {
    return response(404, { success: false, error: 'Not found', message: 'Record not found' });
  }

  throw error;
};

/**
 * Extract the Cognito sub (cognitoId) from JWT claims in the event.
 * Returns null if the request is unauthenticated.
 */
const getCognitoSub = (event: APIGatewayProxyEventV2): string | null => {
  return (event.requestContext as any)?.authorizer?.jwt?.claims?.sub ?? null;
};

/**
 * Look up the numeric User.id by Cognito sub (cognitoId string).
 * Returns null if no user is found.
 */
const getUserIdByCognitoSub = async (cognitoSub: string): Promise<number | null> => {
  const user = await prisma.user.findFirst({ where: { cognitoId: cognitoSub } });
  return user?.id ?? null;
};

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || event.requestContext?.http?.path || '/';
  const method = event.requestContext?.http?.method || 'GET';

  console.log('FileUpload Lambda - Path:', path, 'Method:', method);

  try {
    // Authenticate: extract Cognito sub from JWT claims
    const cognitoSub = getCognitoSub(event);
    if (!cognitoSub) {
      return response(401, { success: false, error: 'Unauthorized', message: 'Authentication required' });
    }

    // Resolve numeric uploaderId from cognitoId
    const uploaderId = await getUserIdByCognitoSub(cognitoSub);
    if (uploaderId === null) {
      return response(401, { success: false, error: 'Unauthorized', message: 'User not found' });
    }

    // POST /files — Register a file record
    if (path === '/files' && method === 'POST') {
      let body: any;
      try {
        body = JSON.parse(event.body || '{}');
      } catch {
        return validationError('Invalid JSON in request body');
      }

      const { s3Key, url, thumbnailUrl, mimeType, sizeBytes, context, linkedEntityId, linkedEntityType } = body;

      // Validate required fields
      if (!s3Key) return validationError('Missing required field: s3Key');
      if (!mimeType) return validationError('Missing required field: mimeType');
      if (sizeBytes === undefined || sizeBytes === null) return validationError('Missing required field: sizeBytes');
      if (!context) return validationError('Missing required field: context');

      try {
        const fileRecord = await fileUploadService.registerFile({
          s3Key,
          url: url || '',
          thumbnailUrl,
          mimeType,
          sizeBytes: Number(sizeBytes),
          context,
          uploaderId,
          linkedEntityId,
          linkedEntityType,
        });

        return response(201, { success: true, data: fileRecord });
      } catch (error: any) {
        if (error?.message?.startsWith('Missing required field:')) {
          return validationError(error.message);
        }
        return handleServiceError(error);
      }
    }

    // GET /files — List documents for authenticated user
    if (path === '/files' && method === 'GET') {
      try {
        const records = await fileUploadService.listDocuments(uploaderId);
        return response(200, { success: true, data: records });
      } catch (error: any) {
        return handleServiceError(error);
      }
    }

    // GET /files/{id} — Get file record + fresh pre-signed URL
    if (path.startsWith('/files/') && method === 'GET') {
      const id = path.split('/').pop();

      if (!id) {
        return validationError('Invalid file id');
      }

      try {
        const fileRecord = await fileUploadService.getFileById(id, uploaderId);
        const presignedUrl = await fileUploadService.generatePresignedUrl(id, uploaderId);

        return response(200, { success: true, data: { ...fileRecord, presignedUrl } });
      } catch (error: any) {
        return handleServiceError(error);
      }
    }

    // DELETE /files/{id} — Delete file record + S3 object
    if (path.startsWith('/files/') && method === 'DELETE') {
      const id = path.split('/').pop();

      if (!id) {
        return validationError('Invalid file id');
      }

      try {
        await fileUploadService.deleteFile(id, uploaderId);
        return response(200, { success: true, message: 'File deleted successfully' });
      } catch (error: any) {
        return handleServiceError(error);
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
    console.error('Error in file-upload handler:', error);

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
