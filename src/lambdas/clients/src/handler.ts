import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || event.requestContext?.http?.path || '/';
  const method = event.requestContext?.http?.method || 'GET';

  console.log('Clients Lambda - Path:', path, 'Method:', method);

  try {
    // GET /clients/by-cognito-id/{cognitoId} - Get backend client ID by Cognito ID
    const cognitoIdMatch = path.match(/^\/clients\/by-cognito-id\/(.+)$/);
    if (cognitoIdMatch && method === 'GET') {
      const cognitoId = decodeURIComponent(cognitoIdMatch[1]);

      console.log('Fetching client by cognitoId:', cognitoId);

      const user = await prisma.user.findUnique({
        where: { cognitoId },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          cognitoId: true
        }
      });

      if (!user) {
        return {
          statusCode: 404,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Client not found',
            message: `No user found with cognitoId: ${cognitoId}`
          })
        };
      }

      console.log(`Found client with ID: ${user.id} for cognitoId: ${cognitoId}`);

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          success: true,
          data: {
            clientId: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
            cognitoId: user.cognitoId
          }
        })
      };
    }

    // POST /clients - Create new client
    if (path === '/clients' && method === 'POST') {
      const body = event.body ? JSON.parse(event.body) : {};

      console.log('Creating client with data:', body);

      // Validate required fields
      if (!body.cognitoId || !body.email) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Missing required fields',
            message: 'cognitoId and email are required'
          })
        };
      }

      // Check if user already exists
      const existingUser = await prisma.user.findUnique({
        where: { cognitoId: body.cognitoId }
      });

      if (existingUser) {
        console.log('Client already exists with ID:', existingUser.id);
        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: true,
            data: {
              client: {
                id: existingUser.id,
                email: existingUser.email,
                firstName: existingUser.firstName,
                lastName: existingUser.lastName,
                role: existingUser.role,
                cognitoId: existingUser.cognitoId
              }
            },
            message: 'Client already exists'
          })
        };
      }

      // Create new user
      const user = await prisma.user.create({
        data: {
          cognitoId: body.cognitoId,
          email: body.email,
          firstName: body.firstName || 'Unknown',
          lastName: body.lastName || 'User',
          role: body.role || 'client',
          isActive: true
        }
      });

      console.log('Created client with ID:', user.id);

      return {
        statusCode: 201,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          success: true,
          data: {
            client: {
              id: user.id,
              email: user.email,
              firstName: user.firstName,
              lastName: user.lastName,
              role: user.role,
              cognitoId: user.cognitoId
            }
          }
        })
      };
    }

    // GET /clients/{clientId} - Get client by ID
    const clientMatch = path.match(/^\/clients\/(\d+)$/);
    if (clientMatch && method === 'GET') {
      const clientId = parseInt(clientMatch[1], 10);

      const user = await prisma.user.findUnique({
        where: { id: clientId },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          cognitoId: true
        }
      });

      if (!user) {
        return {
          statusCode: 404,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Client not found'
          })
        };
      }

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          success: true,
          data: user
        })
      };
    }

    // Route not found
    console.log('Route not found:', path, method);
    return {
      statusCode: 404,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: JSON.stringify({
        success: false,
        error: 'Route not found',
        message: 'Supported routes: GET /clients/by-cognito-id/{cognitoId}, POST /clients, GET /clients/{clientId}',
        path: path,
        method: method
      })
    };

  } catch (error) {
    console.error('Error in clients handler:', error);
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: JSON.stringify({
        success: false,
        error: 'Internal server error',
        message: error instanceof Error ? error.message : String(error)
      })
    };
  } finally {
    await prisma.$disconnect();
  }
};
