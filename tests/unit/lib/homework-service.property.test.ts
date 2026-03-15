/**
 * Property-Based Tests for HomeworkService
 *
 * Property 7: Overdue Status Computation — Validates: Requirements 7.1, 7.2
 * Property 8: Completed Status Sets completedDate — Validates: Requirements 5.2
 */

import * as fc from 'fast-check';
import { HomeworkService } from '../../../src/lib/homework-service';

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
    title: 'Test Homework',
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

describe('HomeworkService — Property 7: Overdue Status Computation', () => {
  /**
   * **Validates: Requirements 7.1, 7.2**
   *
   * For any number of days overdue (1–365), a record with dueDate in the past,
   * status='assigned', and completedDate=null should be returned with status='overdue'
   * by listHomework and getHomeworkById.
   */
  it('listHomework returns status=overdue for any record with past dueDate, assigned status, and no completedDate', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 365 }),
        async (daysOverdue) => {
          const prisma = makePrismaMock();
          const service = new HomeworkService(prisma);

          const pastDate = new Date(Date.now() - daysOverdue * 86400_000);
          const record = makeHomeworkRecord({
            dueDate: pastDate,
            status: 'assigned',
            completedDate: null,
          });
          prisma.homework.findMany.mockResolvedValue([record]);

          const results = await service.listHomework({ clientId: 2 });

          return results.length === 1 && results[0].status === 'overdue';
        }
      ),
      { numRuns: 100 }
    );
  });

  it('getHomeworkById returns status=overdue for any record with past dueDate, assigned status, and no completedDate', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 365 }),
        async (daysOverdue) => {
          const prisma = makePrismaMock();
          const service = new HomeworkService(prisma);

          const pastDate = new Date(Date.now() - daysOverdue * 86400_000);
          const record = makeHomeworkRecord({
            dueDate: pastDate,
            status: 'assigned',
            completedDate: null,
          });
          prisma.homework.findUnique.mockResolvedValue(record);

          const result = await service.getHomeworkById(1);

          return result !== null && result.status === 'overdue';
        }
      ),
      { numRuns: 100 }
    );
  });

  it('does not mark overdue when any of the three conditions is not met', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          daysOverdue: fc.integer({ min: 1, max: 365 }),
          // At least one condition is violated: future date, non-assigned status, or completedDate set
          violateCondition: fc.integer({ min: 0, max: 2 }),
        }),
        async ({ daysOverdue, violateCondition }) => {
          const prisma = makePrismaMock();
          const service = new HomeworkService(prisma);

          const pastDate = new Date(Date.now() - daysOverdue * 86400_000);
          const futureDate = new Date(Date.now() + daysOverdue * 86400_000);

          let record: any;
          if (violateCondition === 0) {
            // dueDate is in the future
            record = makeHomeworkRecord({ dueDate: futureDate, status: 'assigned', completedDate: null });
          } else if (violateCondition === 1) {
            // status is not 'assigned'
            record = makeHomeworkRecord({ dueDate: pastDate, status: 'completed', completedDate: null });
          } else {
            // completedDate is set
            record = makeHomeworkRecord({ dueDate: pastDate, status: 'assigned', completedDate: new Date() });
          }

          prisma.homework.findUnique.mockResolvedValue(record);
          const result = await service.getHomeworkById(1);

          return result !== null && result.status !== 'overdue';
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe('HomeworkService — Property 8: Completed Status Sets completedDate', () => {
  /**
   * **Validates: Requirements 5.2**
   *
   * For any updateHomework call with status='completed' on a record that has no
   * completedDate, the update data passed to Prisma should include a completedDate
   * within a few seconds of the call.
   */
  it('updateHomework with status=completed sets completedDate within a few seconds of the call', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 10000 }),
        async (id) => {
          const prisma = makePrismaMock();
          const service = new HomeworkService(prisma);

          const existing = makeHomeworkRecord({ id, completedDate: null });
          prisma.homework.findUnique.mockResolvedValue(existing);
          prisma.homework.update.mockResolvedValue({ ...existing, status: 'completed', completedDate: new Date() });

          const before = new Date();
          await service.updateHomework(id, { status: 'completed' });
          const after = new Date();

          const updateCall = prisma.homework.update.mock.calls[0][0];
          const completedDate: Date = updateCall.data.completedDate;

          if (!(completedDate instanceof Date)) return false;
          return (
            completedDate.getTime() >= before.getTime() &&
            completedDate.getTime() <= after.getTime()
          );
        }
      ),
      { numRuns: 100 }
    );
  });

  it('updateHomework with status=completed does not overwrite an existing completedDate', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 10000 }),
        async (id) => {
          const prisma = makePrismaMock();
          const service = new HomeworkService(prisma);

          const existingDate = new Date('2024-01-01T00:00:00Z');
          const existing = makeHomeworkRecord({ id, completedDate: existingDate });
          prisma.homework.findUnique.mockResolvedValue(existing);
          prisma.homework.update.mockResolvedValue(existing);

          await service.updateHomework(id, { status: 'completed' });

          const updateCall = prisma.homework.update.mock.calls[0][0];
          // completedDate should NOT be set in the update data
          return updateCall.data.completedDate === undefined;
        }
      ),
      { numRuns: 100 }
    );
  });
});
