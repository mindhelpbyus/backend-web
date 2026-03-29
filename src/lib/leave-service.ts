import { PrismaClient, TherapistLeave } from '@prisma/client';
import { getPrisma } from './prisma-service';

// Task 2.1: Typed error classes
export class TherapistNotFoundError extends Error {
  constructor(message = 'Therapist not found') {
    super(message);
    this.name = 'TherapistNotFoundError';
  }
}

export class LeaveNotFoundError extends Error {
  constructor(message = 'Leave period not found') {
    super(message);
    this.name = 'LeaveNotFoundError';
  }
}

export class LeaveValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LeaveValidationError';
  }
}

export class LeaveService {
  private prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? getPrisma();
  }

  // Task 2.2: Create a leave period
  async createLeave(
    therapistId: number,
    startDate: Date,
    endDate: Date,
    reason?: string,
    leaveType?: string
  ): Promise<TherapistLeave> {
    const therapist = await this.prisma.user.findUnique({
      where: { id: therapistId },
    });

    if (!therapist) {
      throw new TherapistNotFoundError();
    }

    return this.prisma.therapistLeave.create({
      data: {
        therapistId,
        startDate,
        endDate,
        reason,
        leaveType,
      },
    });
  }

  // Task 2.3: List leave periods with optional overlap filter
  async listLeave(
    therapistId: number,
    from?: Date,
    to?: Date
  ): Promise<TherapistLeave[]> {
    const where: Record<string, any> = {
      therapistId,
    };

    if (from !== undefined && to !== undefined) {
      where.startDate = { lte: to };
      where.endDate = { gte: from };
    } else if (from !== undefined) {
      where.endDate = { gte: from };
    } else if (to !== undefined) {
      where.startDate = { lte: to };
    }

    return this.prisma.therapistLeave.findMany({
      where,
      orderBy: { startDate: 'asc' },
    });
  }

  // Task 2.4: Delete a leave period
  async deleteLeave(therapistId: number, leaveId: number): Promise<void> {
    const record = await this.prisma.therapistLeave.findFirst({
      where: { id: leaveId, therapistId },
    });

    if (!record) {
      throw new LeaveNotFoundError();
    }

    await this.prisma.therapistLeave.delete({ where: { id: leaveId } });
  }

  // Task 2.5: Check if therapist is on leave for a given date
  async isOnLeave(therapistId: number, date: Date): Promise<boolean> {
    const record = await this.prisma.therapistLeave.findFirst({
      where: {
        therapistId,
        startDate: { lte: date },
        endDate: { gte: date },
      },
    });

    return record !== null;
  }

  // Task 2.6: Get all leave periods overlapping a date range
  async getLeavePeriodsForRange(
    therapistId: number,
    startDate: Date,
    endDate: Date
  ): Promise<TherapistLeave[]> {
    return this.prisma.therapistLeave.findMany({
      where: {
        therapistId,
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
    });
  }
}
