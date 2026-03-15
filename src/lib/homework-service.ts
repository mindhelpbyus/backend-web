/**
 * Homework Service Layer
 * Handles all database operations for homework assignments
 * Abstracts Prisma queries from Lambda handlers
 */

import { PrismaClient, Homework } from '@prisma/client';

/**
 * Input interface for creating a new homework assignment
 */
export interface CreateHomeworkInput {
  therapistId: number;
  clientId: number;
  title: string;
  instructions?: string;
  category?: string;
  status?: string;
  assignedDate?: Date;
  dueDate?: Date;
  appointmentId?: number;
  templateId?: number;
}

/**
 * Input interface for updating an existing homework assignment
 */
export interface UpdateHomeworkInput {
  status?: string;
  clientResponse?: string;
  therapistFeedback?: string;
  completedDate?: Date;
}

/**
 * Filter interface for querying homework assignments
 */
export interface ListHomeworkFilters {
  clientId: number;
  therapistId?: number;
  status?: string;
}

/**
 * Applies in-memory overdue computation to a homework record.
 * If dueDate < now AND status === 'assigned' AND completedDate === null,
 * returns a new object with status set to 'overdue'.
 * Does NOT mutate the database.
 */
function computeOverdue(record: Homework): Homework {
  const now = new Date();
  if (
    record.dueDate !== null &&
    record.dueDate < now &&
    record.status === 'assigned' &&
    record.completedDate === null
  ) {
    return { ...record, status: 'overdue' };
  }
  return record;
}

/**
 * Homework Service Class
 * Provides business logic for homework assignment operations
 */
export class HomeworkService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Create a new homework assignment
   * @param data - Homework data including therapistId, clientId, title, and optional fields
   * @returns Created homework record
   */
  async createHomework(data: CreateHomeworkInput): Promise<Homework> {
    return await this.prisma.homework.create({
      data: {
        therapistId: data.therapistId,
        clientId: data.clientId,
        title: data.title,
        instructions: data.instructions,
        category: data.category,
        status: data.status ?? 'assigned',
        assignedDate: data.assignedDate ?? new Date(),
        dueDate: data.dueDate,
        appointmentId: data.appointmentId,
        templateId: data.templateId,
      },
    });
  }

  /**
   * List homework assignments with optional filters
   * @param filters - Required clientId, optional therapistId and status filters
   * @returns Array of homework records ordered by assignedDate descending, with overdue computation applied
   */
  async listHomework(filters: ListHomeworkFilters): Promise<Homework[]> {
    const where: any = { clientId: filters.clientId };

    if (filters.therapistId !== undefined) {
      where.therapistId = filters.therapistId;
    }

    if (filters.status !== undefined) {
      where.status = filters.status;
    }

    const records = await this.prisma.homework.findMany({
      where,
      orderBy: {
        assignedDate: 'desc',
      },
    });

    return records.map(computeOverdue);
  }

  /**
   * Get a single homework assignment by ID
   * @param id - Homework ID to fetch
   * @returns Homework record with overdue computation applied, or null if not found
   */
  async getHomeworkById(id: number): Promise<Homework | null> {
    const record = await this.prisma.homework.findUnique({
      where: { id },
    });

    if (record === null) {
      return null;
    }

    return computeOverdue(record);
  }

  /**
   * Update an existing homework assignment
   * @param id - Homework ID to update
   * @param data - Partial update data
   * @returns Updated homework record
   */
  async updateHomework(id: number, data: UpdateHomeworkInput): Promise<Homework> {
    const updateData: any = {};

    if (data.status !== undefined) {
      updateData.status = data.status;
    }

    if (data.clientResponse !== undefined) {
      updateData.clientResponse = data.clientResponse;
    }

    if (data.therapistFeedback !== undefined) {
      updateData.therapistFeedback = data.therapistFeedback;
    }

    if (data.completedDate !== undefined) {
      updateData.completedDate = data.completedDate;
    }

    // Auto-set completedDate when status is set to 'completed' and completedDate is not already set
    if (data.status === 'completed' && data.completedDate === undefined) {
      // Fetch current record to check if completedDate is already set
      const existing = await this.prisma.homework.findUnique({ where: { id } });
      if (existing && existing.completedDate === null) {
        updateData.completedDate = new Date();
      }
    }

    return await this.prisma.homework.update({
      where: { id },
      data: updateData,
    });
  }

  /**
   * Delete a homework assignment
   * @param id - Homework ID to delete
   */
  async deleteHomework(id: number): Promise<void> {
    await this.prisma.homework.delete({
      where: { id },
    });
  }

  /**
   * Get all overdue homework assignments
   * Queries records where dueDate < now, status = 'assigned', completedDate IS NULL
   * @returns Array of overdue homework records
   */
  async getOverdueHomework(): Promise<Homework[]> {
    const now = new Date();
    return await this.prisma.homework.findMany({
      where: {
        dueDate: { lt: now },
        status: 'assigned',
        completedDate: null,
      },
    });
  }
}
