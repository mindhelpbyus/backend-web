/**
 * Unit Tests for LeaveService
 * Requirements: 2.1, 2.5, 3.1, 3.3, 4.1, 4.2, 4.3
 */

import {
  LeaveService,
  TherapistNotFoundError,
  LeaveNotFoundError,
} from '../../../src/lib/leave-service';

// Build a minimal Prisma mock
function makePrismaMock() {
  return {
    user: {
      findUnique: jest.fn(),
    },
    therapistLeave: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      delete: jest.fn(),
    },
  } as any;
}

function makeLeaveRecord(overrides: Partial<any> = {}) {
  return {
    id: 1,
    therapistId: 10,
    startDate: new Date('2025-08-01T00:00:00.000Z'),
    endDate: new Date('2025-08-10T00:00:00.000Z'),
    reason: 'Annual leave',
    leaveType: 'vacation',
    createdAt: new Date('2025-01-01T00:00:00Z'),
    updatedAt: new Date('2025-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('LeaveService', () => {
  let prisma: ReturnType<typeof makePrismaMock>;
  let service: LeaveService;

  beforeEach(() => {
    prisma = makePrismaMock();
    service = new LeaveService(prisma);
  });

  // ─── createLeave ──────────────────────────────────────────────────────────

  describe('createLeave', () => {
    it('returns the created record on happy path', async () => {
      const therapistId = 10;
      const startDate = new Date('2025-08-01T00:00:00.000Z');
      const endDate = new Date('2025-08-10T00:00:00.000Z');
      const expected = makeLeaveRecord();

      prisma.user.findUnique.mockResolvedValue({ id: therapistId });
      prisma.therapistLeave.create.mockResolvedValue(expected);

      const result = await service.createLeave(therapistId, startDate, endDate, 'Annual leave', 'vacation');

      expect(result).toEqual(expected);
      expect(prisma.therapistLeave.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            therapistId,
            startDate,
            endDate,
            reason: 'Annual leave',
            leaveType: 'vacation',
          }),
        })
      );
    });

    it('throws TherapistNotFoundError when user.findUnique returns null', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.createLeave(999, new Date('2025-08-01'), new Date('2025-08-10'))
      ).rejects.toThrow(TherapistNotFoundError);

      expect(prisma.therapistLeave.create).not.toHaveBeenCalled();
    });
  });

  // ─── listLeave ────────────────────────────────────────────────────────────

  describe('listLeave', () => {
    it('returns empty array when no records exist', async () => {
      prisma.therapistLeave.findMany.mockResolvedValue([]);

      const result = await service.listLeave(10);

      expect(result).toEqual([]);
    });

    it('returns records ordered by startDate asc', async () => {
      const records = [
        makeLeaveRecord({ id: 1, startDate: new Date('2025-08-01') }),
        makeLeaveRecord({ id: 2, startDate: new Date('2025-09-01') }),
      ];
      prisma.therapistLeave.findMany.mockResolvedValue(records);

      await service.listLeave(10);

      expect(prisma.therapistLeave.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { startDate: 'asc' } })
      );
    });

    it('applies from/to overlap filter: startDate lte to, endDate gte from', async () => {
      const from = new Date('2025-08-01T00:00:00.000Z');
      const to = new Date('2025-08-31T00:00:00.000Z');
      prisma.therapistLeave.findMany.mockResolvedValue([]);

      await service.listLeave(10, from, to);

      const whereArg = prisma.therapistLeave.findMany.mock.calls[0][0].where;
      expect(whereArg.startDate).toEqual({ lte: to });
      expect(whereArg.endDate).toEqual({ gte: from });
    });
  });

  // ─── deleteLeave ──────────────────────────────────────────────────────────

  describe('deleteLeave', () => {
    it('calls delete when record exists and belongs to therapist', async () => {
      const record = makeLeaveRecord({ id: 5, therapistId: 10 });
      prisma.therapistLeave.findFirst.mockResolvedValue(record);
      prisma.therapistLeave.delete.mockResolvedValue(undefined);

      await service.deleteLeave(10, 5);

      expect(prisma.therapistLeave.delete).toHaveBeenCalledWith({ where: { id: 5 } });
    });

    it('throws LeaveNotFoundError when findFirst returns null (record does not exist)', async () => {
      prisma.therapistLeave.findFirst.mockResolvedValue(null);

      await expect(service.deleteLeave(10, 999)).rejects.toThrow(LeaveNotFoundError);

      expect(prisma.therapistLeave.delete).not.toHaveBeenCalled();
    });

    it('throws LeaveNotFoundError when leaveId belongs to a different therapist', async () => {
      // findFirst uses both id AND therapistId, so a cross-therapist record returns null
      prisma.therapistLeave.findFirst.mockResolvedValue(null);

      await expect(service.deleteLeave(99, 5)).rejects.toThrow(LeaveNotFoundError);

      expect(prisma.therapistLeave.delete).not.toHaveBeenCalled();
    });
  });

  // ─── isOnLeave ────────────────────────────────────────────────────────────

  describe('isOnLeave', () => {
    it('returns true when findFirst returns a record (date inside period)', async () => {
      prisma.therapistLeave.findFirst.mockResolvedValue(makeLeaveRecord());

      const result = await service.isOnLeave(10, new Date('2025-08-05T00:00:00.000Z'));

      expect(result).toBe(true);
    });

    it('returns false when findFirst returns null (date outside period)', async () => {
      prisma.therapistLeave.findFirst.mockResolvedValue(null);

      const result = await service.isOnLeave(10, new Date('2025-09-01T00:00:00.000Z'));

      expect(result).toBe(false);
    });

    it('uses lte/gte for inclusive boundary check (startDate boundary)', async () => {
      const boundaryDate = new Date('2025-08-01T00:00:00.000Z');
      prisma.therapistLeave.findFirst.mockResolvedValue(makeLeaveRecord());

      await service.isOnLeave(10, boundaryDate);

      const whereArg = prisma.therapistLeave.findFirst.mock.calls[0][0].where;
      expect(whereArg.startDate).toEqual({ lte: boundaryDate });
      expect(whereArg.endDate).toEqual({ gte: boundaryDate });
    });

    it('uses lte/gte for inclusive boundary check (endDate boundary)', async () => {
      const boundaryDate = new Date('2025-08-10T00:00:00.000Z');
      prisma.therapistLeave.findFirst.mockResolvedValue(makeLeaveRecord());

      await service.isOnLeave(10, boundaryDate);

      const whereArg = prisma.therapistLeave.findFirst.mock.calls[0][0].where;
      expect(whereArg.startDate).toEqual({ lte: boundaryDate });
      expect(whereArg.endDate).toEqual({ gte: boundaryDate });
    });
  });

  // ─── getLeavePeriodsForRange ──────────────────────────────────────────────

  describe('getLeavePeriodsForRange', () => {
    it('returns overlapping records when findMany returns results', async () => {
      const records = [makeLeaveRecord()];
      prisma.therapistLeave.findMany.mockResolvedValue(records);

      const result = await service.getLeavePeriodsForRange(
        10,
        new Date('2025-08-05T00:00:00.000Z'),
        new Date('2025-08-15T00:00:00.000Z')
      );

      expect(result).toEqual(records);
    });

    it('returns empty array when findMany returns no results', async () => {
      prisma.therapistLeave.findMany.mockResolvedValue([]);

      const result = await service.getLeavePeriodsForRange(
        10,
        new Date('2025-10-01T00:00:00.000Z'),
        new Date('2025-10-31T00:00:00.000Z')
      );

      expect(result).toEqual([]);
    });

    it('uses correct overlap predicate: startDate lte endDate, endDate gte startDate', async () => {
      const rangeStart = new Date('2025-08-05T00:00:00.000Z');
      const rangeEnd = new Date('2025-08-15T00:00:00.000Z');
      prisma.therapistLeave.findMany.mockResolvedValue([]);

      await service.getLeavePeriodsForRange(10, rangeStart, rangeEnd);

      const whereArg = prisma.therapistLeave.findMany.mock.calls[0][0].where;
      expect(whereArg.startDate).toEqual({ lte: rangeEnd });
      expect(whereArg.endDate).toEqual({ gte: rangeStart });
    });
  });
});
