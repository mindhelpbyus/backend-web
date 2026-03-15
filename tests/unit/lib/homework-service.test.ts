/**
 * Unit Tests for HomeworkService
 * Requirements: 1.2, 3.2, 5.2, 7.1
 */

import { HomeworkService, CreateHomeworkInput, UpdateHomeworkInput, ListHomeworkFilters } from '../../../src/lib/homework-service';

// Build a minimal Prisma mock
function makePrismaMock() {
  return {
    homework: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  } as any;
}

function makeHomeworkRecord(overrides: Partial<any> = {}) {
  return {
    id: 1,
    clientId: 2,
    therapistId: 3,
    appointmentId: null,
    title: 'Daily Journaling',
    instructions: null,
    category: null,
    status: 'assigned',
    assignedDate: new Date('2025-01-01T00:00:00Z'),
    dueDate: null,
    completedDate: null,
    clientResponse: null,
    therapistFeedback: null,
    templateId: null,
    createdAt: new Date('2025-01-01T00:00:00Z'),
    updatedAt: new Date('2025-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('HomeworkService', () => {
  let prisma: ReturnType<typeof makePrismaMock>;
  let service: HomeworkService;

  beforeEach(() => {
    prisma = makePrismaMock();
    service = new HomeworkService(prisma);
  });

  // ─── createHomework ───────────────────────────────────────────────────────

  describe('createHomework', () => {
    it('returns the created record with correct fields', async () => {
      const input: CreateHomeworkInput = {
        therapistId: 3,
        clientId: 2,
        title: 'Daily Journaling',
        instructions: 'Write 3 things',
        category: 'journaling',
      };
      const expected = makeHomeworkRecord({ title: 'Daily Journaling', instructions: 'Write 3 things', category: 'journaling' });
      prisma.homework.create.mockResolvedValue(expected);

      const result = await service.createHomework(input);

      expect(result).toEqual(expected);
      expect(prisma.homework.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            therapistId: 3,
            clientId: 2,
            title: 'Daily Journaling',
            status: 'assigned',
          }),
        })
      );
    });

    it('defaults status to "assigned" when not provided', async () => {
      const input: CreateHomeworkInput = { therapistId: 3, clientId: 2, title: 'Task' };
      prisma.homework.create.mockResolvedValue(makeHomeworkRecord());

      await service.createHomework(input);

      const callData = prisma.homework.create.mock.calls[0][0].data;
      expect(callData.status).toBe('assigned');
    });

    it('propagates Prisma P2003 error (missing clientId)', async () => {
      const p2003 = Object.assign(new Error('Foreign key constraint failed'), { code: 'P2003' });
      prisma.homework.create.mockRejectedValue(p2003);

      await expect(
        service.createHomework({ therapistId: 3, clientId: 9999, title: 'Task' })
      ).rejects.toMatchObject({ code: 'P2003' });
    });
  });

  // ─── listHomework ─────────────────────────────────────────────────────────

  describe('listHomework', () => {
    it('returns only records matching the status filter', async () => {
      const records = [
        makeHomeworkRecord({ id: 1, status: 'completed' }),
        makeHomeworkRecord({ id: 2, status: 'completed' }),
      ];
      prisma.homework.findMany.mockResolvedValue(records);

      const filters: ListHomeworkFilters = { clientId: 2, status: 'completed' };
      const result = await service.listHomework(filters);

      expect(prisma.homework.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ status: 'completed' }) })
      );
      expect(result.every(r => r.status === 'completed')).toBe(true);
    });

    it('orders results by assignedDate descending', async () => {
      prisma.homework.findMany.mockResolvedValue([]);
      await service.listHomework({ clientId: 2 });

      expect(prisma.homework.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { assignedDate: 'desc' } })
      );
    });

    it('applies overdue computation in-memory', async () => {
      const pastDate = new Date(Date.now() - 86400_000); // yesterday
      const record = makeHomeworkRecord({ dueDate: pastDate, status: 'assigned', completedDate: null });
      prisma.homework.findMany.mockResolvedValue([record]);

      const result = await service.listHomework({ clientId: 2 });

      expect(result[0].status).toBe('overdue');
    });

    it('does not mark overdue when completedDate is set', async () => {
      const pastDate = new Date(Date.now() - 86400_000);
      const record = makeHomeworkRecord({ dueDate: pastDate, status: 'assigned', completedDate: new Date() });
      prisma.homework.findMany.mockResolvedValue([record]);

      const result = await service.listHomework({ clientId: 2 });

      expect(result[0].status).toBe('assigned');
    });
  });

  // ─── getHomeworkById ──────────────────────────────────────────────────────

  describe('getHomeworkById', () => {
    it('returns null for a non-existent ID', async () => {
      prisma.homework.findUnique.mockResolvedValue(null);

      const result = await service.getHomeworkById(9999);

      expect(result).toBeNull();
    });

    it('returns the record with overdue computation applied', async () => {
      const pastDate = new Date(Date.now() - 86400_000);
      const record = makeHomeworkRecord({ dueDate: pastDate, status: 'assigned', completedDate: null });
      prisma.homework.findUnique.mockResolvedValue(record);

      const result = await service.getHomeworkById(1);

      expect(result?.status).toBe('overdue');
    });

    it('does not mutate the original DB record', async () => {
      const pastDate = new Date(Date.now() - 86400_000);
      const record = makeHomeworkRecord({ dueDate: pastDate, status: 'assigned', completedDate: null });
      prisma.homework.findUnique.mockResolvedValue(record);

      await service.getHomeworkById(1);

      // Original record status should be unchanged
      expect(record.status).toBe('assigned');
    });
  });

  // ─── updateHomework ───────────────────────────────────────────────────────

  describe('updateHomework', () => {
    it('sets completedDate when status is "completed" and completedDate is null', async () => {
      const existing = makeHomeworkRecord({ completedDate: null });
      prisma.homework.findUnique.mockResolvedValue(existing);
      const updated = makeHomeworkRecord({ status: 'completed', completedDate: new Date() });
      prisma.homework.update.mockResolvedValue(updated);

      const before = new Date();
      const result = await service.updateHomework(1, { status: 'completed' });
      const after = new Date();

      const updateCall = prisma.homework.update.mock.calls[0][0];
      expect(updateCall.data.completedDate).toBeInstanceOf(Date);
      expect(updateCall.data.completedDate.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(updateCall.data.completedDate.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    it('does not overwrite an existing completedDate', async () => {
      const existingDate = new Date('2025-01-01T00:00:00Z');
      const existing = makeHomeworkRecord({ completedDate: existingDate });
      prisma.homework.findUnique.mockResolvedValue(existing);
      prisma.homework.update.mockResolvedValue(existing);

      await service.updateHomework(1, { status: 'completed' });

      const updateCall = prisma.homework.update.mock.calls[0][0];
      // completedDate should NOT be set in the update data since it already exists
      expect(updateCall.data.completedDate).toBeUndefined();
    });

    it('persists clientResponse and therapistFeedback', async () => {
      prisma.homework.findUnique.mockResolvedValue(makeHomeworkRecord());
      prisma.homework.update.mockResolvedValue(makeHomeworkRecord());

      await service.updateHomework(1, {
        clientResponse: 'I did it!',
        therapistFeedback: 'Great work',
      });

      const updateCall = prisma.homework.update.mock.calls[0][0];
      expect(updateCall.data.clientResponse).toBe('I did it!');
      expect(updateCall.data.therapistFeedback).toBe('Great work');
    });
  });

  // ─── deleteHomework ───────────────────────────────────────────────────────

  describe('deleteHomework', () => {
    it('calls prisma.homework.delete with the correct id', async () => {
      prisma.homework.delete.mockResolvedValue(undefined);

      await service.deleteHomework(42);

      expect(prisma.homework.delete).toHaveBeenCalledWith({ where: { id: 42 } });
    });
  });

  // ─── getOverdueHomework ───────────────────────────────────────────────────

  describe('getOverdueHomework', () => {
    it('queries with dueDate < now, status = assigned, completedDate IS NULL', async () => {
      prisma.homework.findMany.mockResolvedValue([]);

      const before = new Date();
      await service.getOverdueHomework();
      const after = new Date();

      const whereArg = prisma.homework.findMany.mock.calls[0][0].where;
      expect(whereArg.status).toBe('assigned');
      expect(whereArg.completedDate).toBeNull();
      expect(whereArg.dueDate.lt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(whereArg.dueDate.lt.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });

  // ─── overdue computation edge cases ──────────────────────────────────────

  describe('overdue computation', () => {
    it('does not mark overdue when dueDate is in the future', async () => {
      const futureDate = new Date(Date.now() + 86400_000);
      const record = makeHomeworkRecord({ dueDate: futureDate, status: 'assigned', completedDate: null });
      prisma.homework.findUnique.mockResolvedValue(record);

      const result = await service.getHomeworkById(1);

      expect(result?.status).toBe('assigned');
    });

    it('does not mark overdue when status is not "assigned"', async () => {
      const pastDate = new Date(Date.now() - 86400_000);
      const record = makeHomeworkRecord({ dueDate: pastDate, status: 'in_progress', completedDate: null });
      prisma.homework.findUnique.mockResolvedValue(record);

      const result = await service.getHomeworkById(1);

      expect(result?.status).toBe('in_progress');
    });

    it('does not mark overdue when dueDate is null', async () => {
      const record = makeHomeworkRecord({ dueDate: null, status: 'assigned', completedDate: null });
      prisma.homework.findUnique.mockResolvedValue(record);

      const result = await service.getHomeworkById(1);

      expect(result?.status).toBe('assigned');
    });
  });
});
