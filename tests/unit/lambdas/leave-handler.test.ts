/**
 * Unit Tests for leave route blocks in therapist-availability handler
 * Tasks 6.1 – 6.6
 * Validates: Requirements 2.2, 2.3, 2.4, 2.5, 3.3, 4.2, 5.1, 5.3
 */

// Mock both services before importing the handler
jest.mock('../../../src/lib/leave-service');
jest.mock('../../../src/lib/availability-service');

import { handler } from '../../../src/lambdas/therapist-availability/src/handler';
import { LeaveService, TherapistNotFoundError, LeaveNotFoundError } from '../../../src/lib/leave-service';
import { AvailabilityService } from '../../../src/lib/availability-service';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeEvent(method: string, path: string, body?: object, qs?: Record<string, string>): any {
  return {
    rawPath: path,
    requestContext: { http: { method, path } },
    queryStringParameters: qs || {},
    body: body ? JSON.stringify(body) : undefined,
  };
}

function parseBody(result: any): any {
  return JSON.parse((result as any).body);
}

function getStatus(result: any): number {
  return (result as any).statusCode;
}

// ─── Mock instances ───────────────────────────────────────────────────────────
// The handler instantiates both services at module load time (top-level `new`).
// We capture the instances once after the module is imported, then reset only
// the mock function call history (not the instances array) before each test.

const MockLeaveService = LeaveService as jest.MockedClass<typeof LeaveService>;
const MockAvailabilityService = AvailabilityService as jest.MockedClass<typeof AvailabilityService>;

// Captured after module import — these are the singleton instances used by the handler
const leaveInstance = MockLeaveService.mock.instances[0] as jest.Mocked<LeaveService>;
const availabilityInstance = MockAvailabilityService.mock.instances[0] as jest.Mocked<AvailabilityService>;

beforeEach(() => {
  jest.clearAllMocks();
});

// ─── Task 6.1: POST /leave validation → 400 ──────────────────────────────────

describe('POST /therapists/availability/:id/leave — input validation (400)', () => {
  const leavePath = '/therapists/availability/1/leave';

  it('returns 400 when startDate is missing', async () => {
    const result = await handler(makeEvent('POST', leavePath, { endDate: '2025-08-10' }));
    expect(getStatus(result)).toBe(400);
    const body = parseBody(result);
    expect(body.success).toBe(false);
    expect(body.error).toBeTruthy();
  });

  it('returns 400 when endDate is missing', async () => {
    const result = await handler(makeEvent('POST', leavePath, { startDate: '2025-08-01' }));
    expect(getStatus(result)).toBe(400);
    const body = parseBody(result);
    expect(body.success).toBe(false);
    expect(body.error).toBeTruthy();
  });

  it('returns 400 when startDate has invalid format', async () => {
    const result = await handler(makeEvent('POST', leavePath, { startDate: 'not-a-date', endDate: '2025-08-10' }));
    expect(getStatus(result)).toBe(400);
    const body = parseBody(result);
    expect(body.success).toBe(false);
    expect(body.error).toBeTruthy();
  });

  it('returns 400 when endDate has invalid format', async () => {
    const result = await handler(makeEvent('POST', leavePath, { startDate: '2025-08-01', endDate: 'not-a-date' }));
    expect(getStatus(result)).toBe(400);
    const body = parseBody(result);
    expect(body.success).toBe(false);
    expect(body.error).toBeTruthy();
  });

  it('returns 400 when endDate is before startDate', async () => {
    const result = await handler(makeEvent('POST', leavePath, { startDate: '2025-08-10', endDate: '2025-08-01' }));
    expect(getStatus(result)).toBe(400);
    const body = parseBody(result);
    expect(body.success).toBe(false);
    expect(body.error).toMatch(/endDate must be on or after startDate/i);
  });
});

// ─── Task 6.2: POST /leave → 404 when therapist not found ────────────────────

describe('POST /therapists/availability/:id/leave — therapist not found (404)', () => {
  it('returns 404 when leaveService.createLeave throws TherapistNotFoundError', async () => {
    leaveInstance.createLeave.mockRejectedValue(new TherapistNotFoundError());

    const result = await handler(makeEvent('POST', '/therapists/availability/999/leave', {
      startDate: '2025-08-01',
      endDate: '2025-08-10',
    }));

    expect(getStatus(result)).toBe(404);
    const body = parseBody(result);
    expect(body.success).toBe(false);
    expect(body.error).toMatch(/therapist not found/i);
  });
});

// ─── Task 6.3: GET /leave → 200 with empty array ─────────────────────────────

describe('GET /therapists/availability/:id/leave — empty list (200)', () => {
  it('returns 200 with empty data array when no leave periods exist', async () => {
    leaveInstance.listLeave.mockResolvedValue([]);

    const result = await handler(makeEvent('GET', '/therapists/availability/1/leave'));

    expect(getStatus(result)).toBe(200);
    const body = parseBody(result);
    expect(body.success).toBe(true);
    expect(body.data).toEqual([]);
  });
});

// ─── Task 6.4: DELETE /leave/:id → 404 when leave not found ──────────────────

describe('DELETE /therapists/availability/:id/leave/:leaveId — leave not found (404)', () => {
  it('returns 404 when leaveService.deleteLeave throws LeaveNotFoundError', async () => {
    leaveInstance.deleteLeave.mockRejectedValue(new LeaveNotFoundError());

    const result = await handler(makeEvent('DELETE', '/therapists/availability/1/leave/999'));

    expect(getStatus(result)).toBe(404);
    const body = parseBody(result);
    expect(body.success).toBe(false);
    expect(body.error).toMatch(/leave period not found/i);
  });
});

// ─── Task 6.5: GET /slots single-date — on leave ─────────────────────────────

describe('GET /therapists/availability/:id/slots — single date on leave', () => {
  it('returns 200 with onLeave: true, slotsCount: 0, slots: [] when therapist is on leave', async () => {
    leaveInstance.isOnLeave.mockResolvedValue(true);

    const result = await handler(makeEvent(
      'GET',
      '/therapists/availability/42/slots',
      undefined,
      { date: '2025-08-05' }
    ));

    expect(getStatus(result)).toBe(200);
    const body = parseBody(result);
    expect(body.success).toBe(true);
    expect(body.data.onLeave).toBe(true);
    expect(body.data.slotsCount).toBe(0);
    expect(body.data.slots).toEqual([]);
  });
});

// ─── Task 6.6: GET /slots range mode — leave suppresses one date ──────────────

describe('GET /therapists/availability/:id/slots — range mode with leave period', () => {
  it('returns empty slots for leave date and normal slots for other dates', async () => {
    // Leave covers only 2025-08-02
    leaveInstance.getLeavePeriodsForRange.mockResolvedValue([
      {
        id: 1,
        therapistId: 42,
        startDate: new Date('2025-08-02T00:00:00.000Z'),
        endDate: new Date('2025-08-02T00:00:00.000Z'),
        reason: null,
        leaveType: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any,
    ]);

    // getAvailabilityRange returns two entries: one for each date in range
    availabilityInstance.getAvailabilityRange.mockResolvedValue([
      {
        date: '2025-08-01',
        slots: [{ startTime: '09:00', endTime: '09:30' }],
      },
      {
        date: '2025-08-02',
        slots: [{ startTime: '09:00', endTime: '09:30' }],
      },
    ] as any);

    const result = await handler(makeEvent(
      'GET',
      '/therapists/availability/42/slots',
      undefined,
      { date: '2025-08-01', endDate: '2025-08-02' }
    ));

    expect(getStatus(result)).toBe(200);
    const body = parseBody(result);
    expect(body.success).toBe(true);

    const availability: any[] = body.data.availability;

    // 2025-08-01 is NOT on leave — should keep its slots
    const aug1 = availability.find((e: any) => e.date === '2025-08-01');
    expect(aug1).toBeDefined();
    expect(aug1.slots.length).toBeGreaterThan(0);

    // 2025-08-02 IS on leave — slots should be suppressed to []
    const aug2 = availability.find((e: any) => e.date === '2025-08-02');
    expect(aug2).toBeDefined();
    expect(aug2.slots).toEqual([]);
  });
});
