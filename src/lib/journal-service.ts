/**
 * Journal Service Layer
 * Handles all database operations for journal entries
 * Abstracts Prisma queries from Lambda handlers
 */

import { PrismaClient, JournalEntry } from '@prisma/client';

/**
 * Input interface for creating a new journal entry
 */
export interface CreateEntryInput {
  userId: number;
  content: string;
  mood?: string;
  tags?: string[];
}

/**
 * Input interface for updating an existing journal entry
 */
export interface UpdateEntryInput {
  content?: string;
  mood?: string;
  tags?: string[];
}

/**
 * Filter interface for querying journal entries
 */
export interface GetEntriesFilters {
  startDate?: Date;
  endDate?: Date;
  mood?: string;
  tags?: string[];
}

/**
 * Journal Service Class
 * Provides business logic for journal entry operations
 */
export class JournalService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Create a new journal entry
   * @param data - Entry data including userId, content, mood, and tags
   * @returns Created journal entry
   */
  async createEntry(data: CreateEntryInput): Promise<JournalEntry> {
    return await this.prisma.journalEntry.create({
      data: {
        userId: data.userId,
        content: data.content,
        mood: data.mood,
        tags: data.tags || [],
      },
    });
  }

  /**
   * Get journal entries for a user with optional filters
   * @param userId - User ID to fetch entries for
   * @param filters - Optional filters (startDate, endDate, mood, tags)
   * @returns Array of journal entries ordered by createdAt descending
   */
  async getEntries(userId: number, filters?: GetEntriesFilters): Promise<JournalEntry[]> {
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

    // Apply tags filter (entries that have ANY of the specified tags)
    if (filters?.tags && filters.tags.length > 0) {
      where.tags = {
        hasSome: filters.tags,
      };
    }

    return await this.prisma.journalEntry.findMany({
      where,
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /**
   * Get a single journal entry by ID
   * @param entryId - Entry ID to fetch
   * @returns Journal entry or null if not found
   */
  async getEntryById(entryId: number): Promise<JournalEntry | null> {
    return await this.prisma.journalEntry.findUnique({
      where: { id: entryId },
    });
  }

  /**
   * Update an existing journal entry
   * @param entryId - Entry ID to update
   * @param data - Partial update data (content, mood, tags)
   * @returns Updated journal entry
   */
  async updateEntry(entryId: number, data: UpdateEntryInput): Promise<JournalEntry> {
    return await this.prisma.journalEntry.update({
      where: { id: entryId },
      data: {
        content: data.content,
        mood: data.mood,
        tags: data.tags, // Replaces entire tags array if provided
      },
    });
  }

  /**
   * Delete a journal entry
   * @param entryId - Entry ID to delete
   */
  async deleteEntry(entryId: number): Promise<void> {
    await this.prisma.journalEntry.delete({
      where: { id: entryId },
    });
  }

  /**
   * Get unique tags from all user's journal entries
   * @param userId - User ID to fetch tags for
   * @returns Sorted array of unique tag strings
   */
  async getUserTags(userId: number): Promise<string[]> {
    const entries = await this.prisma.journalEntry.findMany({
      where: { userId },
      select: { tags: true },
    });

    // Extract all tags from all entries and flatten
    const allTags = entries.flatMap(entry => entry.tags);

    // Get unique tags and sort alphabetically
    const uniqueTags = Array.from(new Set(allTags)).sort();

    return uniqueTags;
  }
}
