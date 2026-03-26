import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';
import { AvailabilityService, WeeklySchedule } from '../../../lib/availability-service';

const prisma = new PrismaClient();
const availabilityService = new AvailabilityService();

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path = event.rawPath || event.requestContext?.http?.path || '/';
  const method = event.requestContext?.http?.method || 'GET';

  console.log('Therapist Availability Lambda - Path:', path, 'Method:', method);

  try {
    // GET /therapists/availability/{therapistId}/slots - Get available 30-min interval slots
    const slotsMatch = path.match(/^\/therapists\/availability\/(\d+)\/slots$/);
    if (slotsMatch && method === 'GET') {
      const therapistId = parseInt(slotsMatch[1], 10);
      const queryParams = event.queryStringParameters || {};
      const dateParam = queryParams.date;

      if (!dateParam) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify({
            success: false,
            error: 'Missing date parameter',
            message: 'date query parameter is required (YYYY-MM-DD format)',
          }),
        };
      }

      try {
        const date = new Date(dateParam);
        if (isNaN(date.getTime())) {
          return {
            statusCode: 400,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*',
            },
            body: JSON.stringify({
              success: false,
              error: 'Invalid date format',
              message: 'date must be in YYYY-MM-DD format',
            }),
          };
        }

        console.log(`Fetching available slots for therapist ${therapistId} on ${dateParam}`);

        // Get available slots with 30-minute intervals
        const slots = await availabilityService.getAvailableSlots(therapistId, date, 30);

        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify({
            success: true,
            data: {
              therapistId,
              date: dateParam,
              slots,
              slotsCount: slots.length,
            },
          }),
        };
      } catch (error) {
        console.error('Error fetching slots:', error);
        return {
          statusCode: 500,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify({
            success: false,
            error: 'Failed to fetch available slots',
            message: error instanceof Error ? error.message : 'Unknown error',
          }),
        };
      }
    }

    // GET /therapists/availability/{therapistId} - Get therapist's current availability
    const getMatch = path.match(/^\/therapists\/availability\/(\d+)$/);
    if (getMatch && method === 'GET') {
      const therapistId = parseInt(getMatch[1], 10);

      console.log(`Fetching availability for therapist ${therapistId}`);

      const availability = await availabilityService.getTherapistAvailability(therapistId);

      if (!availability) {
        return {
          statusCode: 404,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify({
            success: false,
            error: 'Therapist not found',
            message: `Therapist with ID ${therapistId} does not exist`,
          }),
        };
      }

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: true,
          data: availability,
        }),
      };
    }

    // PUT /therapists/availability/{therapistId} - Update therapist's schedule
    if (getMatch && method === 'PUT') {
      const therapistId = parseInt(getMatch[1], 10);
      const body = event.body ? JSON.parse(event.body) : {};

      console.log(`Updating availability for therapist ${therapistId}:`, body);

      // Support both weeklySchedule and timezone updates
      if (body.weeklySchedule) {
        const weeklySchedule = body.weeklySchedule as WeeklySchedule;
        const updated = await availabilityService.setWeeklySchedule(therapistId, weeklySchedule);

        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify({
            success: true,
            message: 'Weekly schedule updated successfully',
            data: updated,
          }),
        };
      }

      if (body.timezone) {
        const updated = await availabilityService.updateTimezone(therapistId, body.timezone);

        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify({
            success: true,
            message: 'Timezone updated successfully',
            data: updated,
          }),
        };
      }

      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: false,
          error: 'No update fields provided',
          message: 'Request body must include either weeklySchedule or timezone',
        }),
      };
    }

    // POST /therapists/availability/{therapistId}/generate-slots - Generate slots for a date range
    const generateMatch = path.match(/^\/therapists\/availability\/(\d+)\/generate-slots$/);
    if (generateMatch && method === 'POST') {
      const therapistId = parseInt(generateMatch[1], 10);
      const body = event.body ? JSON.parse(event.body) : {};

      const { startDate, endDate } = body;

      if (!startDate || !endDate) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify({
            success: false,
            error: 'Missing required parameters',
            message: 'startDate and endDate are required',
          }),
        };
      }

      console.log(`Generating slots for therapist ${therapistId} from ${startDate} to ${endDate}`);

      const availability = await availabilityService.getAvailabilityRange(
        therapistId,
        new Date(startDate),
        new Date(endDate)
      );

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: true,
          data: {
            therapistId,
            startDate,
            endDate,
            availability,
          },
        }),
      };
    }

    // POST /therapists/availability - Add or update specific day availability
    if (path === '/therapists/availability' && method === 'POST') {
      const body = event.body ? JSON.parse(event.body) : {};

      const { therapistId, day, startTime, endTime } = body;

      if (!therapistId || !day || !startTime || !endTime) {
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify({
            success: false,
            error: 'Missing required fields',
            message: 'therapistId, day, startTime, and endTime are required',
          }),
        };
      }

      console.log(`Adding availability for therapist ${therapistId} on ${day}`);

      const updated = await availabilityService.addDayAvailability(
        therapistId,
        day,
        startTime,
        endTime
      );

      if (!updated) {
        return {
          statusCode: 404,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify({
            success: false,
            error: 'Therapist not found',
          }),
        };
      }

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          success: true,
          message: 'Availability added successfully',
          data: updated,
        }),
      };
    }

    // Route not found
    return {
      statusCode: 404,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        success: false,
        error: 'Not found',
        message: `No handler for ${method} ${path}`,
      }),
    };
  } catch (error) {
    console.error('Unhandled error:', error);

    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        success: false,
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      }),
    };
  }
};
