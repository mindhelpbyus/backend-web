import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { AvailabilityService, WeeklySchedule } from '../../../lib/availability-service';
import { LeaveService, TherapistNotFoundError, LeaveNotFoundError, LeaveValidationError } from '../../../lib/leave-service';

const availabilityService = new AvailabilityService();
const leaveService = new LeaveService();

// ─────────────────────────────────────────────────────────────────────────────
// Shared CORS / JSON helpers
// ─────────────────────────────────────────────────────────────────────────────

const CORS_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
};

function json(statusCode: number, body: object): APIGatewayProxyResultV2 {
  return { statusCode, headers: CORS_HEADERS, body: JSON.stringify(body) };
}

// ─────────────────────────────────────────────────────────────────────────────
// Handler
// ─────────────────────────────────────────────────────────────────────────────

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const path   = event.rawPath || event.requestContext?.http?.path || '/';
  const method = event.requestContext?.http?.method || 'GET';
  const qs     = event.queryStringParameters || {};

  console.log('therapist-availability handler —', method, path);

  try {
    // ── GET /therapists/availability/{therapistId}/slots ────────────────────
    //
    // Unified replacement for the old /slots (single date, booked filtered) and
    // /generate-slots (date range, raw). Params:
    //   date          YYYY-MM-DD   (required when endDate is absent)
    //   endDate       YYYY-MM-DD   (optional — enables range mode)
    //   slotDuration  number       (minutes, default 30)
    //   excludeBooked true|false   (default true)
    //
    const slotsMatch = path.match(/^\/therapists\/availability\/(\d+)\/slots$/);
    if (slotsMatch && method === 'GET') {
      const therapistId     = parseInt(slotsMatch[1], 10);
      const dateParam       = qs.date;
      const endDateParam    = qs.endDate;
      const slotDuration    = parseInt(qs.slotDuration ?? '30', 10);
      const excludeBooked   = (qs.excludeBooked ?? 'true') !== 'false';

      if (!dateParam) {
        return json(400, {
          success: false,
          error: 'Missing date parameter',
          message: 'date query parameter is required (YYYY-MM-DD)',
        });
      }

      const startDate = new Date(dateParam);
      if (isNaN(startDate.getTime())) {
        return json(400, {
          success: false,
          error: 'Invalid date format',
          message: 'date must be in YYYY-MM-DD format',
        });
      }

      // ── Single-date mode ────────────────────────────────────────────────
      if (!endDateParam) {
        // Check if therapist is on leave for this date
        const onLeave = await leaveService.isOnLeave(therapistId, startDate);
        if (onLeave) {
          return json(200, {
            success: true,
            data: {
              therapistId,
              date: dateParam,
              slotsCount: 0,
              onLeave: true,
              slots: [],
            },
          });
        }

        // Respect excludeBooked flag:
        // When true → use getAvailableSlots (filters booked appointments).
        // When false → use generateTimeSlots directly (raw template expansion).
        let slots: any[];
        if (excludeBooked) {
          slots = await availabilityService.getAvailableSlots(therapistId, startDate, slotDuration);
        } else {
          const profile = await (availabilityService as any).prisma.therapistProfile.findUnique({
            where: { userId: therapistId },
          });
          if (!profile) {
            return json(404, { success: false, error: 'Therapist not found' });
          }
          const dayName     = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][startDate.getDay()];
          const schedule    = ((profile.weeklySchedule as any) || {})[dayName];
          slots = schedule ? availabilityService.generateTimeSlots(startDate, schedule, slotDuration) : [];
        }

        return json(200, {
          success: true,
          data: {
            therapistId,
            date: dateParam,
            slotsCount: slots.length,
            excludeBooked,
            slotDurationMinutes: slotDuration,
            slots,
          },
        });
      }

      // ── Date-range mode ─────────────────────────────────────────────────
      const endDate = new Date(endDateParam);
      if (isNaN(endDate.getTime())) {
        return json(400, {
          success: false,
          error: 'Invalid endDate format',
          message: 'endDate must be in YYYY-MM-DD format',
        });
      }
      if (endDate < startDate) {
        return json(400, {
          success: false,
          error: 'endDate must be on or after date',
        });
      }

      // Fetch all leave periods overlapping this range in a single query.
      const leavePeriods = await leaveService.getLeavePeriodsForRange(therapistId, startDate, endDate);

      // getAvailabilityRange is always raw (no appt filtering for ranges).
      // Pass slotDuration so callers can control the granularity.
      const availability = await availabilityService.getAvailabilityRange(
        therapistId, startDate, endDate, slotDuration
      );

      // Suppress slots for any date that falls within a leave period.
      for (const entry of availability) {
        const dateObj = new Date(entry.date);
        if (leavePeriods.some(lp => lp.startDate <= dateObj && lp.endDate >= dateObj)) {
          entry.slots = [];
        }
      }

      return json(200, {
        success: true,
        data: {
          therapistId,
          startDate: dateParam,
          endDate: endDateParam,
          slotDurationMinutes: slotDuration,
          availability,
        },
      });
    }

    // ── GET /therapists/availability/{therapistId} ──────────────────────────
    const getMatch = path.match(/^\/therapists\/availability\/(\d+)$/);
    if (getMatch && method === 'GET') {
      const therapistId  = parseInt(getMatch[1], 10);
      const availability = await availabilityService.getTherapistAvailability(therapistId);

      if (!availability) {
        return json(404, {
          success: false,
          error: 'Therapist not found',
          message: `No profile for therapist ${therapistId}`,
        });
      }

      return json(200, { success: true, data: availability });
    }

    // ── PUT /therapists/availability/{therapistId} ──────────────────────────
    if (getMatch && method === 'PUT') {
      const therapistId = parseInt(getMatch[1], 10);
      const body        = event.body ? JSON.parse(event.body) : {};

      if (body.weeklySchedule) {
        const updated = await availabilityService.setWeeklySchedule(
          therapistId, body.weeklySchedule as WeeklySchedule
        );
        return json(200, {
          success: true,
          message: 'Weekly schedule updated successfully',
          data: updated,
        });
      }

      if (body.timezone) {
        const updated = await availabilityService.updateTimezone(therapistId, body.timezone);
        return json(200, {
          success: true,
          message: 'Timezone updated successfully',
          data: updated,
        });
      }

      return json(400, {
        success: false,
        error: 'No update fields provided',
        message: 'Request body must include weeklySchedule or timezone',
      });
    }

    // ── POST /therapists/availability ────────────────────────────────────────
    // Accepts two body shapes:
    //   A) { therapistId, day, startTime, endTime }  — single-day add (original)
    //   B) { doctorId, workSchedule, timezone }      — full week sync (Flutter app)
    if (path === '/therapists/availability' && method === 'POST') {
      const body = event.body ? JSON.parse(event.body) : {};

      // Shape B — Flutter bulk sync
      if (body.workSchedule && (body.doctorId || body.therapistId)) {
        const therapistId = parseInt(body.doctorId ?? body.therapistId, 10);

        // Merge top-level lunchStart/lunchEnd into each working day entry
        const rawSchedule = body.workSchedule as Record<string, any>;
        const mergedSchedule: WeeklySchedule = {};
        for (const [day, entry] of Object.entries(rawSchedule)) {
          const dayEntry = entry as any;
          mergedSchedule[day] = {
            startTime: dayEntry.startTime,
            endTime: dayEntry.endTime,
            isAvailable: dayEntry.isWorking ?? dayEntry.isAvailable ?? false,
            // Per-day lunch takes priority; fall back to top-level lunch fields
            lunchStart: dayEntry.lunchStart ?? (dayEntry.isWorking ? body.lunchStart : undefined),
            lunchEnd:   dayEntry.lunchEnd   ?? (dayEntry.isWorking ? body.lunchEnd   : undefined),
          };
        }

        const updated = await availabilityService.setWeeklySchedule(therapistId, mergedSchedule);
        if (body.timezone) {
          await availabilityService.updateTimezone(therapistId, body.timezone);
        }
        return json(200, {
          success: true,
          message: 'Work schedule synced successfully',
          data: updated,
        });
      }

      // Shape A — single day
      const { therapistId, day, startTime, endTime } = body;
      if (!therapistId || !day || !startTime || !endTime) {
        return json(400, {
          success: false,
          error: 'Missing required fields',
          message: 'Provide either {workSchedule, doctorId} for a full sync, or {therapistId, day, startTime, endTime} for a single day',
        });
      }

      const updated = await availabilityService.addDayAvailability(
        therapistId, day, startTime, endTime
      );
      if (!updated) {
        return json(404, { success: false, error: 'Therapist not found' });
      }

      return json(200, {
        success: true,
        message: 'Day availability added successfully',
        data: updated,
      });
    }

    // ── POST /therapists/availability/{therapistId}/leave ───────────────────
    const leaveBaseMatch = path.match(/^\/therapists\/availability\/(\d+)\/leave$/);
    if (leaveBaseMatch && method === 'POST') {
      const therapistId = parseInt(leaveBaseMatch[1], 10);
      let body: any;
      try {
        body = event.body ? JSON.parse(event.body) : {};
      } catch {
        return json(400, { success: false, error: 'Invalid JSON body' });
      }

      const { startDate: startDateStr, endDate: endDateStr, reason, leaveType } = body;

      if (!startDateStr || !endDateStr) {
        return json(400, { success: false, error: 'Missing required fields: startDate and endDate are required' });
      }

      const isValidDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s).getTime());

      if (!isValidDate(startDateStr) || !isValidDate(endDateStr)) {
        return json(400, { success: false, error: 'Invalid date format: dates must be YYYY-MM-DD' });
      }

      const startDate = new Date(startDateStr);
      const endDate   = new Date(endDateStr);

      if (endDate < startDate) {
        return json(400, { success: false, error: 'endDate must be on or after startDate' });
      }

      try {
        const leaveRecord = await leaveService.createLeave(therapistId, startDate, endDate, reason, leaveType);
        return json(201, { success: true, data: leaveRecord });
      } catch (error) {
        if (error instanceof TherapistNotFoundError) {
          return json(404, { success: false, error: 'Therapist not found' });
        }
        if (error instanceof LeaveValidationError) {
          return json(400, { success: false, error: (error as Error).message });
        }
        throw error;
      }
    }

    // ── GET /therapists/availability/{therapistId}/leave ────────────────────
    if (leaveBaseMatch && method === 'GET') {
      const therapistId = parseInt(leaveBaseMatch[1], 10);

      const isValidDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s).getTime());

      let fromDate: Date | undefined;
      let toDate: Date | undefined;

      if (qs.from) {
        if (!isValidDate(qs.from)) {
          return json(400, { success: false, error: 'Invalid date format: dates must be YYYY-MM-DD' });
        }
        fromDate = new Date(qs.from);
      }
      if (qs.to) {
        if (!isValidDate(qs.to)) {
          return json(400, { success: false, error: 'Invalid date format: dates must be YYYY-MM-DD' });
        }
        toDate = new Date(qs.to);
      }

      try {
        const records = await leaveService.listLeave(therapistId, fromDate, toDate);
        return json(200, { success: true, data: records });
      } catch (error) {
        if (error instanceof TherapistNotFoundError) {
          return json(404, { success: false, error: 'Therapist not found' });
        }
        throw error;
      }
    }

    // ── DELETE /therapists/availability/{therapistId}/leave/{leaveId} ───────
    const leaveDeleteMatch = path.match(/^\/therapists\/availability\/(\d+)\/leave\/(\d+)$/);
    if (leaveDeleteMatch && method === 'DELETE') {
      const therapistId = parseInt(leaveDeleteMatch[1], 10);
      const leaveId     = parseInt(leaveDeleteMatch[2], 10);

      try {
        await leaveService.deleteLeave(therapistId, leaveId);
        return json(200, { success: true, message: 'Leave period deleted successfully' });
      } catch (error) {
        if (error instanceof TherapistNotFoundError) {
          return json(404, { success: false, error: 'Therapist not found' });
        }
        if (error instanceof LeaveNotFoundError) {
          return json(404, { success: false, error: 'Leave period not found' });
        }
        throw error;
      }
    }

    // ── 404 ─────────────────────────────────────────────────────────────────
    return json(404, {
      success: false,
      error: 'Not found',
      message: `No handler for ${method} ${path}`,
    });

  } catch (error) {
    console.error('Unhandled error:', error);
    return json(500, {
      success: false,
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};
