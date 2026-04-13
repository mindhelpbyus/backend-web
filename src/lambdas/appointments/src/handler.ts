import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';
import Razorpay from 'razorpay';
import { NotificationService, EmailChannel, WhatsAppChannel } from '../../../shared/notifications';

const prisma = new PrismaClient();

import { getSecretsManagerService } from '../../../lib/secrets-manager-service';

// Initialize Razorpay instance
let razorpayInstance: Razorpay | null = null;

async function getRazorpayInstance(): Promise<Razorpay> {
  if (!razorpayInstance) {
    let keyId = process.env.RAZORPAY_KEY_ID;
    let keySecret = process.env.RAZORPAY_KEY_SECRET;

    // Check if keys are empty or CloudFormation template literals
    const isMissingOrTemplate = (val?: string) => !val || val === '' || val.includes('{{resolve:');
    
    if (isMissingOrTemplate(keyId) || isMissingOrTemplate(keySecret)) {
      const secretName = process.env.THIRD_PARTY_SECRET_NAME;
      if (secretName) {
        try {
          const secretsManager = getSecretsManagerService();
          const secretStr = await secretsManager.getSecret(secretName);
          const secretObj = JSON.parse(secretStr);
          keyId = secretObj.razorpayKeyId;
          keySecret = secretObj.razorpayKeySecret;
          // Store in environment to make it available for crypto validation
          if (keyId) process.env.RAZORPAY_KEY_ID = keyId;
          if (keySecret) process.env.RAZORPAY_KEY_SECRET = keySecret;
        } catch (error) {
          console.warn('Failed to dynamically load secrets from Secrets Manager:', error);
        }
      }
    }

    if (!keyId || !keySecret || keyId === '' || keySecret === '') {
      throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET environment variables are required');
    }

    razorpayInstance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
  }
  return razorpayInstance;
}

interface AppointmentQueryParams {
  status?: string;
  startDate?: string;
  endDate?: string;
}

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || event.requestContext?.http?.path || '/';
  const method = event.requestContext?.http?.method || 'GET';

  console.log('Appointments Lambda - Path:', path, 'Method:', method);

  try {
    // GET /appointments/therapist/{therapistId} or GET /appointments/therapist?therapistId=X
    const therapistMatch = path.match(/^\/appointments\/therapist\/(\d+)$/);
    const isTherapistQuery = path === '/appointments/therapist' && method === 'GET';

    if ((therapistMatch || isTherapistQuery) && method === 'GET') {
      const queryParams = event.queryStringParameters || {};
      const therapistId = therapistMatch
        ? parseInt(therapistMatch[1], 10)
        : parseInt(queryParams.therapistId || '0', 10);

      if (!therapistId) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Missing therapistId',
            message: 'therapistId is required as path parameter or query parameter'
          })
        };
      }

      console.log('Fetching appointments for therapist:', therapistId, 'with params:', queryParams);

      const whereClause: any = {
        therapistId: therapistId
      };

      // Add status filter if provided
      if (queryParams.status) {
        whereClause.status = queryParams.status;
      }

      // Add date range filters if provided
      if (queryParams.startDate) {
        whereClause.startTime = {
          ...whereClause.startTime,
          gte: new Date(queryParams.startDate)
        };
      }

      if (queryParams.endDate) {
        whereClause.endTime = {
          ...whereClause.endTime,
          lte: new Date(queryParams.endDate)
        };
      }

      const appointments = await prisma.appointment.findMany({
        where: whereClause,
        orderBy: {
          startTime: 'asc'
        },
        include: {
          client: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
            }
          },
          therapist: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
            }
          }
        }
      });

      console.log(`Found ${appointments.length} appointments for therapist ${therapistId}`);

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          success: true,
          data: {
            items: appointments
          },
          count: appointments.length
        })
      };
    }

    // GET /appointments/client/{clientId} or GET /appointments/client?clientId=X
    const clientMatch = path.match(/^\/appointments\/client\/(\d+)$/);
    const isClientQuery = path === '/appointments/client' && method === 'GET';

    if ((clientMatch || isClientQuery) && method === 'GET') {
      const queryParams = event.queryStringParameters || {};
      const clientId = clientMatch
        ? parseInt(clientMatch[1], 10)
        : parseInt(queryParams.clientId || '0', 10);

      if (!clientId) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Missing clientId',
            message: 'clientId is required as path parameter or query parameter'
          })
        };
      }

      console.log('Fetching appointments for client:', clientId, 'with params:', queryParams);

      const whereClause: any = {
        clientId: clientId
      };

      if (queryParams.status) {
        whereClause.status = queryParams.status;
      }

      if (queryParams.startDate) {
        whereClause.startTime = {
          ...whereClause.startTime,
          gte: new Date(queryParams.startDate)
        };
      }

      if (queryParams.endDate) {
        whereClause.endTime = {
          ...whereClause.endTime,
          lte: new Date(queryParams.endDate)
        };
      }

      const appointments = await prisma.appointment.findMany({
        where: whereClause,
        orderBy: {
          startTime: 'asc'
        },
        include: {
          client: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
            }
          },
          therapist: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
            }
          }
        }
      });

      console.log(`Found ${appointments.length} appointments for client ${clientId}`);

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          success: true,
          data: {
            items: appointments
          },
          count: appointments.length
        })
      };
    }

    // POST /appointments - Create new appointment
    if (path === '/appointments' && method === 'POST') {
      const body = event.body ? JSON.parse(event.body) : {};

      console.log('Creating appointment with data:', body);

      // Validate required fields
      if (!body.therapistId || !body.clientId || !body.startTime || !body.endTime) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Missing required fields',
            message: 'therapistId, clientId, startTime, and endTime are required'
          })
        };
      }

      let therapistInternalId = parseInt(body.therapistId, 10);
      let clientInternalId = parseInt(body.clientId, 10);

      // Resolve cognitoId UUID strings to Postgres integer IDs if necessary
      if (typeof body.clientId === 'string' && String(clientInternalId) !== body.clientId) {
        const clientUser = await prisma.user.findUnique({ where: { cognitoId: body.clientId } });
        if (!clientUser) {
          return {
            statusCode: 404,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({ success: false, error: 'Client not found by cognitoId' })
          };
        }
        clientInternalId = clientUser.id;
      }

      if (typeof body.therapistId === 'string' && String(therapistInternalId) !== body.therapistId) {
        const therapistUser = await prisma.user.findUnique({ where: { cognitoId: body.therapistId } });
        if (!therapistUser) {
          return {
            statusCode: 404,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({ success: false, error: 'Therapist not found by cognitoId' })
          };
        }
        therapistInternalId = therapistUser.id;
      }

      const checkStart = new Date(body.startTime);
      checkStart.setMinutes(checkStart.getMinutes() - 30);

      const checkEnd = new Date(body.endTime);
      checkEnd.setMinutes(checkEnd.getMinutes() + 60);

      // Check for overlapping appointments (prevent double-booking and respect buffers)
      // Any existing appointment must not overlap with the requested slot's buffer window
      const conflict = await prisma.appointment.findFirst({
        where: {
          therapistId: therapistInternalId,
          status: { in: ['scheduled', 'confirmed'] },
          startTime: { lt: checkEnd },
          endTime: { gt: checkStart },
        }
      });
      if (conflict) {
        return {
          statusCode: 409,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({
            success: false,
            error: 'Time slot conflict',
            message: 'This time slot overlaps with an existing appointment'
          })
        };
      }

      // Create the appointment
      const appointment = await prisma.appointment.create({
        data: {
          therapistId: therapistInternalId,
          clientId: clientInternalId,
          startTime: new Date(body.startTime),
          endTime: new Date(body.endTime),
          type: body.type || 'video',
          status: body.status || 'initiated',
          consultingReason: body.consultingReason || null,
          notes: body.notes || null,
          sessionCategory: body.sessionCategory || 'regular',
          aiConsentGiven: body.aiConsentGiven === true,
        },
        include: {
          client: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
            }
          },
          therapist: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
            }
          }
        }
      });

      console.log('Created appointment:', appointment.id);

      return {
        statusCode: 201,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          success: true,
          data: appointment
        })
      };
    }

    // POST /appointments/order - Create Razorpay order
    if (path === '/appointments/order' && method === 'POST') {
      const body = event.body ? JSON.parse(event.body) : {};

      console.log('Creating Razorpay order with data:', body);

      try {
        const razorpay = await getRazorpayInstance();

        // Create order with Razorpay
        const options = {
          amount: Math.round(body.amount * 100), // Convert to paise (smallest currency unit)
          currency: body.currency || 'INR',
          receipt: `receipt_${Date.now()}`,
          notes: {
            appointmentType: body.appointmentType || 'video',
            createdAt: new Date().toISOString()
          }
        };

        console.log('Razorpay order options:', options);

        const order = await razorpay.orders.create(options);

        console.log('Razorpay order created:', order.id);

        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: true,
            data: {
              orderId: order.id,
              id: order.id,
              entity: order.entity,
              amount: order.amount,
              amount_paid: order.amount_paid,
              amount_due: order.amount_due,
              currency: order.currency,
              receipt: order.receipt,
              status: order.status,
              attempts: order.attempts,
              created_at: order.created_at
            }
          })
        };
      } catch (error: any) {
        console.error('Razorpay order creation failed:', error);
        
        let errorMessage = error instanceof Error ? error.message : String(error);
        
        // Handle known axios/Razorpay SDK internal bug where it accesses undefined error.response
        if (errorMessage.includes("undefined (reading 'status')") || errorMessage.includes("Cannot read property 'status'")) {
          errorMessage = "Failed to communicate with Razorpay API. Please check internet connectivity (NAT) or credentials.";
        } else if (error?.error?.description) {
          errorMessage = error.error.description;
        } else if (error?.statusCode) {
          errorMessage = `Razorpay API Error (${error.statusCode}): ${JSON.stringify(error.error)}`;
        }

        return {
          statusCode: 500,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Failed to create Razorpay order',
            message: errorMessage
          })
        };
      }
    }

    // POST /appointments/payment/confirm - Confirm payment
    if (path === '/appointments/payment/confirm' && method === 'POST') {
      const body = event.body ? JSON.parse(event.body) : {};

      console.log('Confirming payment with data:', body);

      try {
        const razorpay = await getRazorpayInstance();

        // Verify payment signature if provided
        if (body.razorpay_order_id && body.razorpay_payment_id && body.razorpay_signature) {
          const crypto = require('crypto');
          const keySecret = process.env.RAZORPAY_KEY_SECRET;
          if (!keySecret) {
            throw new Error('RAZORPAY_KEY_SECRET environment variable is required for signature verification');
          }

          const generatedSignature = crypto
            .createHmac('sha256', keySecret)
            .update(`${body.razorpay_order_id}|${body.razorpay_payment_id}`)
            .digest('hex');

          if (generatedSignature !== body.razorpay_signature) {
            return {
              statusCode: 400,
              headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
              },
              body: JSON.stringify({
                success: false,
                error: 'Invalid payment signature'
              })
            };
          }
        }

        // Fetch payment details from Razorpay
        let paymentDetails = null;
        if (body.razorpay_payment_id || body.paymentId || body.paymentTransactionId) {
          const paymentId = body.razorpay_payment_id || body.paymentId || body.paymentTransactionId;
          try {
            paymentDetails = await razorpay.payments.fetch(paymentId);
          } catch (error) {
            console.warn('Could not fetch payment details:', error);
          }
        }

        // Declare confirmedAppt outside the if block so it's accessible in the return statement
        let confirmedAppt: any = null;

        // Update appointment status to confirmed if appointmentId is provided
        if (body.appointmentId) {
          try {
            const updateData: any = {
              status: 'confirmed',
              paymentTransactionId: body.razorpay_payment_id || body.paymentId || body.paymentTransactionId,
            };

            // Add fee details if provided
            if (body.sessionFees !== undefined) updateData.sessionFees = body.sessionFees;
            if (body.gst !== undefined) updateData.gst = body.gst;
            if (body.serviceCharge !== undefined) updateData.serviceCharge = body.serviceCharge;
            if (body.totalFees !== undefined) updateData.totalFees = body.totalFees;

            // If payment details were fetched, use the amount from Razorpay
            if (paymentDetails?.amount) {
              updateData.totalFees = Number(paymentDetails.amount) / 100;
            }

            confirmedAppt = await prisma.appointment.update({
              where: { id: parseInt(body.appointmentId, 10) },
              data: updateData,
              include: { client: true, therapist: true }
            });
            console.log('Appointment status updated to confirmed:', body.appointmentId);
            console.log('📧 [Payment Confirmation] Appointment data:', JSON.stringify({
              id: confirmedAppt.id,
              clientId: confirmedAppt.clientId,
              therapistId: confirmedAppt.therapistId,
              hasClient: !!confirmedAppt.client,
              hasTherapist: !!confirmedAppt.therapist,
              clientEmail: confirmedAppt.client?.email,
              clientFirstName: confirmedAppt.client?.firstName
            }));

            // Trigger Notifications (Fire-and-forget so we do not block response)
            try {
              console.log('📧 [Payment Confirmation] Starting email notification process...');
              console.log('📧 [Payment Confirmation] Client object:', JSON.stringify(confirmedAppt.client));
              console.log('📧 [Payment Confirmation] Client email:', confirmedAppt.client?.email);
              
              console.log('📧 [Payment Confirmation] Notification modules loaded');
              
              const notifSvc = new NotificationService(prisma);
              console.log('📧 [Payment Confirmation] NotificationService initialized');
              
              const sesRegion = process.env.SES_REGION ?? 'ap-south-1';
              const sesFromEmail = process.env.SES_FROM_EMAIL ?? 'noreply@bedrockhealthsolutions.com';
              console.log('📧 [Payment Confirmation] SES Config - Region:', sesRegion, 'From Email:', sesFromEmail);
              
              notifSvc.registerChannel(new EmailChannel({
                region: sesRegion,
                fromEmail: sesFromEmail,
                fromName: 'MindHelp'
              }));
              console.log('📧 [Payment Confirmation] EmailChannel registered');

              if (process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN) {
                notifSvc.registerChannel(new WhatsAppChannel({
                  phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
                  accessToken: process.env.WHATSAPP_ACCESS_TOKEN
                }));
                console.log('📧 [Payment Confirmation] WhatsAppChannel registered');
              }

              if (confirmedAppt.client?.email) {
                const formattedDateLong = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(confirmedAppt.startTime);
                const sessionDateOnly = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'Asia/Kolkata' }).format(confirmedAppt.startTime);
                const sessionTimeOnly = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(confirmedAppt.startTime);
                const durationMins = Math.round((confirmedAppt.endTime.getTime() - confirmedAppt.startTime.getTime()) / 60000);
                const therapistFullName = `${confirmedAppt.therapist.firstName} ${confirmedAppt.therapist.lastName || ''}`.trim();
                const clientFirstName = confirmedAppt.client.firstName || 'User';

                console.log("📧 [Payment Confirmation] SENDING EMAILS NOW to", confirmedAppt.client.email);

                // Send payment confirmation
                console.log('📧 [Payment Confirmation] Sending payment-confirmation email...');
                const paymentResult = await notifSvc.sendMultiChannel({
                  channels: ['email'],
                  recipient: confirmedAppt.client.email,
                  templateId: 'payment-confirmation',
                  userId: confirmedAppt.client.id,
                  data: {
                    firstName: clientFirstName,
                    amount: updateData.totalFees || 0,
                    currency: 'INR',
                    transactionId: updateData.paymentTransactionId,
                    appointmentDate: formattedDateLong,
                    therapistName: therapistFullName,
                    sessionFees: updateData.sessionFees || 0,
                    gst: updateData.gst || 0,
                    serviceCharge: updateData.serviceCharge || 0
                  }
                });
                console.log('📧 [Payment Confirmation] Payment confirmation result:', JSON.stringify(paymentResult));

                // Send session booking confirmation
                console.log('📧 [Payment Confirmation] Sending session-booking-confirmation email...');
                const bookingResult = await notifSvc.sendMultiChannel({
                  channels: ['email'],
                  recipient: confirmedAppt.client.email,
                  templateId: 'session-booking-confirmation',
                  userId: confirmedAppt.client.id,
                  data: {
                    firstName: clientFirstName,
                    therapistName: therapistFullName,
                    sessionDate: sessionDateOnly,
                    sessionTime: sessionTimeOnly,
                    sessionType: confirmedAppt.type,
                    duration: durationMins,
                    meetingLink: confirmedAppt.videoRoomUrl || 'Will be shared prior to session'
                  }
                });
                console.log('📧 [Payment Confirmation] Session booking result:', JSON.stringify(bookingResult));
              } else {
                console.log('⚠️ [Payment Confirmation] No client email found, skipping email notifications');
              }
            } catch (notifErr) {
              console.error('❌ [Payment Confirmation] Failed to initialize or send notifications:', notifErr);
              console.error('❌ [Payment Confirmation] Error stack:', notifErr instanceof Error ? notifErr.stack : 'No stack trace');
            }
          } catch (error) {
            console.error('Failed to update appointment status:', error);
          }
        }

        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: true,
            data: {
              // Return the confirmed appointment if it was updated
              ...(body.appointmentId && confirmedAppt ? {
                id: confirmedAppt.id,
                clientId: confirmedAppt.clientId,
                therapistId: confirmedAppt.therapistId,
                startTime: confirmedAppt.startTime,
                endTime: confirmedAppt.endTime,
                type: confirmedAppt.type,
                status: confirmedAppt.status,
                paymentTransactionId: confirmedAppt.paymentTransactionId,
                sessionFees: confirmedAppt.sessionFees,
                gst: confirmedAppt.gst,
                serviceCharge: confirmedAppt.serviceCharge,
                totalFees: confirmedAppt.totalFees,
                client: confirmedAppt.client,
                therapist: confirmedAppt.therapist,
                clientIntId: confirmedAppt.clientId,
                therapistIntId: confirmedAppt.therapistId
              } : {}),
              // Also include payment details
              orderId: body.razorpay_order_id || body.orderId,
              paymentId: body.razorpay_payment_id || body.paymentId,
              signature: body.razorpay_signature,
              status: paymentDetails?.status || 'confirmed',
              amount: paymentDetails?.amount,
              currency: paymentDetails?.currency,
              method: paymentDetails?.method,
              confirmedAt: new Date().toISOString()
            }
          })
        };
      } catch (error) {
        console.error('Payment confirmation failed:', error);
        return {
          statusCode: 500,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Payment confirmation failed',
            message: error instanceof Error ? error.message : String(error)
          })
        };
      }
    }

    // GET /appointments - List all appointments
    if (path === '/appointments' && method === 'GET') {
      const queryParams = event.queryStringParameters || {};

      const whereClause: any = {};

      if (queryParams.status) {
        whereClause.status = queryParams.status;
      }

      if (queryParams.startDate) {
        whereClause.startTime = {
          ...whereClause.startTime,
          gte: new Date(queryParams.startDate)
        };
      }

      if (queryParams.endDate) {
        whereClause.endTime = {
          ...whereClause.endTime,
          lte: new Date(queryParams.endDate)
        };
      }

      const appointments = await prisma.appointment.findMany({
        where: whereClause,
        orderBy: {
          startTime: 'asc'
        },
        include: {
          client: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
            }
          },
          therapist: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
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
          data: appointments,
          count: appointments.length
        })
      };
    }

    // GET /appointments/{appointmentId}
    const appointmentMatch = path.match(/^\/appointments\/(\d+)$/);
    if (appointmentMatch && method === 'GET') {
      const appointmentId = parseInt(appointmentMatch[1], 10);

      const appointment = await prisma.appointment.findUnique({
        where: { id: appointmentId },
        include: {
          client: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
            }
          },
          therapist: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
            }
          }
        }
      });

      if (!appointment) {
        return {
          statusCode: 404,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Appointment not found'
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
          data: appointment
        })
      };
    }

    // PUT /appointments/{appointmentId} - Update appointment
    if (appointmentMatch && method === 'PUT') {
      const appointmentId = parseInt(appointmentMatch[1], 10);
      const body = event.body ? JSON.parse(event.body) : {};

      const updateData: any = {};

      if (body.status) updateData.status = body.status;
      if (body.startTime) updateData.startTime = new Date(body.startTime);
      if (body.endTime) updateData.endTime = new Date(body.endTime);
      if (body.type) updateData.type = body.type;
      if (body.consultingReason !== undefined) updateData.consultingReason = body.consultingReason;
      if (body.notes !== undefined) updateData.notes = body.notes;
      if (body.actualDuration !== undefined) updateData.actualDuration = parseInt(body.actualDuration, 10);
      if (body.sessionCategory !== undefined) updateData.sessionCategory = body.sessionCategory;
      if (body.aiConsentGiven !== undefined) updateData.aiConsentGiven = body.aiConsentGiven === true;

      const appointment = await prisma.appointment.update({
        where: { id: appointmentId },
        data: updateData,
        include: {
          client: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
            }
          },
          therapist: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true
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
          data: appointment
        })
      };
    }

    // DELETE /appointments/{appointmentId} - Cancel appointment
    if (appointmentMatch && method === 'DELETE') {
      const appointmentId = parseInt(appointmentMatch[1], 10);

      try {
        // Fetch appointment to check payment details
        const appointment = await prisma.appointment.findUnique({
          where: { id: appointmentId }
        });

        if (!appointment) {
          return {
            statusCode: 404,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
              success: false,
              error: 'Appointment not found'
            })
          };
        }

        let refundDetails = null;

        // Process refund if payment was made
        if (appointment.paymentTransactionId) {
          try {
            const razorpay = getRazorpayInstance();

            console.log('Processing refund for payment:', appointment.paymentTransactionId);

            // Create refund
            const refundConfig: any = {
              notes: {
                appointmentId: appointmentId.toString(),
                reason: 'Appointment cancelled',
                cancelledAt: new Date().toISOString()
              }
            };

            // Only add amount if we have it, otherwise Razorpay does a full refund automatically
            if (appointment.totalFees) {
              refundConfig.amount = Math.round(appointment.totalFees * 100);
            }

            const refund = await razorpay.payments.refund(appointment.paymentTransactionId, refundConfig);

            console.log('Refund created:', refund.id);

            refundDetails = {
              refundId: refund.id,
              amount: refund.amount ? refund.amount / 100 : 0, // Convert from paise to rupees
              status: refund.status,
              createdAt: refund.created_at
            };

            // Update appointment with refund transaction ID
            await prisma.appointment.update({
              where: { id: appointmentId },
              data: {
                refundTransactionId: refund.id,
                status: 'cancelled',
                cancelledAt: new Date()
              }
            });

          } catch (refundError) {
            console.error('Refund failed:', refundError);
            // Continue with cancellation even if refund fails
            // Store the error for manual processing
            await prisma.appointment.update({
              where: { id: appointmentId },
              data: {
                status: 'cancelled',
                cancelledAt: new Date(),
                notes: `${appointment.notes || ''}\nRefund failed: ${refundError instanceof Error ? refundError.message : String(refundError)}`
              }
            });
          }
        } else {
          // No payment made, just cancel
          await prisma.appointment.update({
            where: { id: appointmentId },
            data: {
              status: 'cancelled',
              cancelledAt: new Date()
            }
          });
        }

        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: true,
            message: 'Appointment cancelled successfully',
            refund: refundDetails
          })
        };
      } catch (error) {
        console.error('Error cancelling appointment:', error);
        return {
          statusCode: 500,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({
            success: false,
            error: 'Failed to cancel appointment',
            message: error instanceof Error ? error.message : String(error)
          })
        };
      }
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
        message: 'Supported routes: GET /appointments/therapist/{therapistId}, GET /appointments/client/{clientId}',
        path: path,
        method: method
      })
    };

  } catch (error) {
    console.error('Error in appointments handler:', error);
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
