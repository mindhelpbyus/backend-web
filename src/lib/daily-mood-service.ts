/**
 * Daily Mood Service Layer
 * Handles all database operations for daily mood entries
 * Abstracts Prisma queries from Lambda handlers
 */

import { PrismaClient, DailyMood } from '@prisma/client';

/**
 * Input interface for creating a new mood entry
 */
export interface CreateMoodInput {
  userId: number;
  mood: string;
}

/**
 * Filter interface for querying mood entries
 */
export interface GetMoodsFilters {
  startDate?: Date;
  endDate?: Date;
  mood?: string;
}

/**
 * Daily Mood Service Class
 * Provides business logic for daily mood operations
 */
export class DailyMoodService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Create a new mood entry
   * @param data - Mood data including userId and mood
   * @returns Created mood entry
   * @throws Error if userId or mood is missing
   */
  async createMood(data: CreateMoodInput): Promise<DailyMood> {
    // Validate required fields
    if (!data.userId) {
      throw new Error('userId is required');
    }
    if (!data.mood) {
      throw new Error('mood is required');
    }

    return await this.prisma.dailyMood.create({
      data: {
        userId: data.userId,
        mood: data.mood,
      },
    });
  }

  /**
   * Get mood entries for a user with optional filters
   * @param userId - User ID to fetch moods for
   * @param filters - Optional filters (startDate, endDate, mood)
   * @returns Array of mood entries ordered by createdAt descending
   */
  async getMoods(userId: number, filters?: GetMoodsFilters): Promise<DailyMood[]> {
    const where: any = { userId };

    // Apply date range filters
    if (filters?.startDate || filters?.endDate) {
      where.createdAt = {};
      if (filters.startDate) {
        where.createdAt.gte = filters.startDate;
      }
      if (filters.endDate) {
        where.createdAt.lte = filters.endDate;
      }
    }

    // Apply mood filter
    if (filters?.mood) {
      where.mood = filters.mood;
    }

    return await this.prisma.dailyMood.findMany({
      where,
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /**
   * Update an existing mood entry
   * @param moodId - Mood ID to update
   * @param mood - New mood string
   * @returns Updated mood entry
   */
  async updateMood(moodId: number, mood: string): Promise<DailyMood> {
    return await this.prisma.dailyMood.update({
      where: { id: moodId },
      data: {
        mood: mood,
      },
    });
  }

  /**
   * Delete a mood entry
   * @param moodId - Mood ID to delete
   */
  async deleteMood(moodId: number): Promise<void> {
    await this.prisma.dailyMood.delete({
      where: { id: moodId },
    });
  }
}
