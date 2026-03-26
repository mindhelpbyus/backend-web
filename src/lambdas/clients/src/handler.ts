import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || event.requestContext?.http?.path || '/';
  const method = event.requestContext?.http?.method || 'GET';

  console.log('Clients Lambda - Path:', path, 'Method:', method);

  try {
    // GET /clients - List all clients (with optional pagination)
    if (path === '/clients' && method === 'GET') {
      const params = event.queryStringParameters || {};
      const page = parseInt(params.page || '1', 10);
      const limit = Math.min(parseInt(params.limit || '50', 10), 100);
      const skip = (page - 1) * limit;

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where: { role: 'client' },
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            cognitoId: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        prisma.user.count({ where: { role: 'client' } }),
      ]);

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: true,
          data: users,
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        }),
      };
    }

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
    // PUT /clients/{clientId} - Update client profile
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
          cognitoId: true,
          gender: true,
          dateOfBirth: true,
          profilePhoto: true,
          phone: true,
          createdAt: true,
          clientProfile: {
            select: {
              emergencyContactName: true,
              emergencyContactPhone: true,
              preferredSessionLength: true,
              preferredTherapyType: true,
              favoriteTherapistIds: true,
              location: true,
              preferredLanguages: true
            }
          }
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

      // Check if therapist has a confirmed/completed booking with this client
      const confirmedBooking = await prisma.appointment.findFirst({
        where: {
          clientId,
          status: { in: ['confirmed', 'completed'] }
        },
        select: { id: true }
      });

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          success: true,
          data: {
            ...user,
            hasConfirmedBooking: !!confirmedBooking
          }
        })
      };
    }

    if (clientMatch && method === 'PUT') {
      const clientId = parseInt(clientMatch[1], 10);
      const body = event.body ? JSON.parse(event.body) : {};

      console.log('Updating client profile:', clientId);

      // --- User table fields ---
      const userUpdate: Record<string, unknown> = {};
      if (body.firstName !== undefined) userUpdate.firstName = body.firstName;
      if (body.lastName !== undefined) userUpdate.lastName = body.lastName;
      if (body.email !== undefined) userUpdate.email = body.email;
      if (body.gender !== undefined) userUpdate.gender = body.gender;
      if (body.dateOfBirth !== undefined) userUpdate.dateOfBirth = body.dateOfBirth ? new Date(body.dateOfBirth) : null;
      if (body.profilePhoto !== undefined) userUpdate.profilePhoto = body.profilePhoto;
      if (body.phone !== undefined) userUpdate.phone = body.phone;

      await prisma.user.update({
        where: { id: clientId },
        data: userUpdate,
      });

      // --- ClientProfile fields ---
      const profileUpdate: Record<string, unknown> = {};
      if (body.emergencyContactName !== undefined) profileUpdate.emergencyContactName = body.emergencyContactName;
      if (body.emergencyContactPhone !== undefined) profileUpdate.emergencyContactPhone = body.emergencyContactPhone;
      if (body.preferredLanguages !== undefined) profileUpdate.preferredLanguages = body.preferredLanguages;
      if (body.preferredSessionLength !== undefined) profileUpdate.preferredSessionLength = body.preferredSessionLength;
      if (body.preferredTherapyType !== undefined) profileUpdate.preferredTherapyType = body.preferredTherapyType;
      if (body.location !== undefined) profileUpdate.location = body.location;

      // Only touch ClientProfile if there are fields to update
      if (Object.keys(profileUpdate).length > 0) {
        await prisma.clientProfile.upsert({
          where: { userId: clientId },
          update: profileUpdate,
          create: { userId: clientId, ...profileUpdate }
        });
      }

      // Re-fetch the full user with clientProfile so the response matches GET
      const updated = await prisma.user.findUnique({
        where: { id: clientId },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          cognitoId: true,
          gender: true,
          dateOfBirth: true,
          profilePhoto: true,
          phone: true,
          createdAt: true,
          clientProfile: {
            select: {
              emergencyContactName: true,
              emergencyContactPhone: true,
              preferredSessionLength: true,
              preferredTherapyType: true,
              favoriteTherapistIds: true,
              location: true,
              preferredLanguages: true
            }
          }
        }
      });

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          success: true,
          data: updated
        })
      };
    }

    // PUT /clients/{clientId}/favorite - Add to or clear favorite therapists list
    const favoriteMatch = path.match(/^\/clients\/(\d+)\/favorite$/);
    if (favoriteMatch && method === 'PUT') {
      const clientId = parseInt(favoriteMatch[1], 10);
      const body = event.body ? JSON.parse(event.body) : {};

      console.log('Setting favorite therapist for client:', clientId, 'therapistId:', body.therapistId);

      if (body.therapistId === null || body.therapistId === undefined) {
        // Clear all favourites
        await prisma.clientProfile.upsert({
          where: { userId: clientId },
          update: { favoriteTherapistIds: [] },
          create: { userId: clientId, favoriteTherapistIds: [] },
        });
        return {
          statusCode: 200,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({ success: true, data: { favoriteTherapistIds: [] } })
        };
      }

      const therapistId = parseInt(body.therapistId, 10);
      const existing = await prisma.clientProfile.findUnique({
        where: { userId: clientId },
        select: { favoriteTherapistIds: true },
      });
      const current = existing?.favoriteTherapistIds ?? [];
      const updated = current.includes(therapistId) ? current : [...current, therapistId];

      const profile = await prisma.clientProfile.upsert({
        where: { userId: clientId },
        update: { favoriteTherapistIds: updated },
        create: { userId: clientId, favoriteTherapistIds: [therapistId] },
      });

      return {
        statusCode: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ success: true, data: { favoriteTherapistIds: profile.favoriteTherapistIds } })
      };
    }

    // GET /clients/{clientId}/therapist - Get therapist(s) associated with a client
    const clientTherapistMatch = path.match(/^\/clients\/(\d+)\/therapist$/);
    if (clientTherapistMatch && method === 'GET') {
      const clientId = parseInt(clientTherapistMatch[1], 10);

      console.log('Fetching therapist(s) for client:', clientId);

      // 1. Get directly assigned therapist via ClientProfile
      const clientProfile = await prisma.clientProfile.findUnique({
        where: { userId: clientId },
        include: {
          assignedTherapist: {
            include: {
              user: {
                select: {
                  id: true,
                  email: true,
                  firstName: true,
                  lastName: true,
                  profilePhoto: true
                }
              }
            }
          }
        }
      });

      const assignedTherapist = clientProfile?.assignedTherapist?.user || null;

      // 2. Get distinct therapists from appointment history
      const appointments = await prisma.appointment.findMany({
        where: { clientId },
        select: {
          therapist: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              profilePhoto: true
            }
          }
        },
        distinct: ['therapistId']
      });

      // De-duplicate: exclude the assigned therapist from appointment list
      const assignedId = assignedTherapist?.id;
      const appointmentTherapists = appointments
        .map(a => a.therapist)
        .filter(t => t.id !== assignedId);

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          success: true,
          data: {
            assignedTherapist,
            appointmentTherapists
          }
        })
      };
    }

    // GET /therapist/{therapistId}/clients - Get client list for a therapist
    const therapistClientsMatch = path.match(/^\/therapist\/(\d+)\/clients$/);
    if (therapistClientsMatch && method === 'GET') {
      const therapistId = parseInt(therapistClientsMatch[1], 10);

      console.log('Fetching clients for therapist:', therapistId);

      // 1. Get clients directly assigned to this therapist
      const assignedProfiles = await prisma.clientProfile.findMany({
        where: { assignedTherapistId: therapistId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              profilePhoto: true
            }
          }
        }
      });

      const assignedClients = assignedProfiles.map(p => p.user);
      const assignedIds = new Set(assignedClients.map(c => c.id));

      // 2. Get distinct clients from appointment history
      const appointments = await prisma.appointment.findMany({
        where: {
          therapistId,
          clientId: { not: null }
        },
        select: {
          client: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              profilePhoto: true
            }
          }
        },
        distinct: ['clientId']
      });

      // De-duplicate: exclude already-assigned clients
      const appointmentClients = appointments
        .map(a => a.client!)
        .filter(c => c && !assignedIds.has(c.id));

      const totalCount = assignedClients.length + appointmentClients.length;

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          success: true,
          data: {
            assignedClients,
            appointmentClients
          },
          count: totalCount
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
        message: 'Supported routes: GET /clients, GET /clients/by-cognito-id/{cognitoId}, POST /clients, GET /clients/{clientId}, PUT /clients/{clientId}, PUT /clients/{clientId}/favorite, GET /clients/{clientId}/therapist, GET /therapist/{therapistId}/clients',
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

