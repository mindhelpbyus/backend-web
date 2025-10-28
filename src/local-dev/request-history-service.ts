/**
 * Request History Service
 * Manages request/response history and replay functionality for API Explorer
 */

import { EventEmitter } from 'events';

export interface RequestHistoryEntry {
  id: string;
  timestamp: Date;
  method: string;
  url: string;
  endpoint: string;
  headers: Record<string, string>;
  body?: any;
  response?: {
    statusCode: number;
    headers: Record<string, string>;
    body: any;
    responseTime: number;
  };
  error?: {
    message: string;
    stack?: string;
  };
  environment: 'local' | 'aws';
  functionName?: string;
  tags: string[];
  notes?: string;
}

export interface RequestFilter {
  method?: string;
  endpoint?: string;
  statusCode?: number;
  environment?: 'local' | 'aws';
  functionName?: string;
  tag?: string;
  searchTerm?: string;
  startTime?: Date;
  endTime?: Date;
  hasError?: boolean;
}

export interface RequestCollection {
  id: string;
  name: string;
  description: string;
  requests: string[]; // Array of request IDs
  createdAt: Date;
  updatedAt: Date;
}

export class RequestHistoryService extends EventEmitter {
  private history: Map<string, RequestHistoryEntry> = new Map();
  private collections: Map<string, RequestCollection> = new Map();
  private maxHistorySize = 1000;
  private maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days

  constructor() {
    super();
    this.startCleanupInterval();
  }

  public addRequest(request: Omit<RequestHistoryEntry, 'id' | 'timestamp'>): string {
    const id = this.generateId();
    const entry: RequestHistoryEntry = {
      ...request,
      id,
      timestamp: new Date()
    };

    this.history.set(id, entry);
    this.trimHistory();
    this.emit('requestAdded', entry);

    return id;
  }

  public updateRequestResponse(
    id: string, 
    response: RequestHistoryEntry['response'], 
    error?: RequestHistoryEntry['error']
  ): void {
    const entry = this.history.get(id);
    if (entry) {
      entry.response = response;
      entry.error = error;
      this.history.set(id, entry);
      this.emit('requestUpdated', entry);
    }
  }

  public getRequest(id: string): RequestHistoryEntry | undefined {
    return this.history.get(id);
  }

  public getHistory(filter: RequestFilter = {}, limit: number = 100): RequestHistoryEntry[] {
    let entries = Array.from(this.history.values());

    // Apply filters
    if (filter.method) {
      entries = entries.filter(entry => entry.method.toLowerCase() === filter.method!.toLowerCase());
    }

    if (filter.endpoint) {
      entries = entries.filter(entry => entry.endpoint.includes(filter.endpoint!));
    }

    if (filter.statusCode) {
      entries = entries.filter(entry => entry.response?.statusCode === filter.statusCode);
    }

    if (filter.environment) {
      entries = entries.filter(entry => entry.environment === filter.environment);
    }

    if (filter.functionName) {
      entries = entries.filter(entry => entry.functionName === filter.functionName);
    }

    if (filter.tag) {
      entries = entries.filter(entry => entry.tags.includes(filter.tag!));
    }

    if (filter.searchTerm) {
      const searchTerm = filter.searchTerm.toLowerCase();
      entries = entries.filter(entry => 
        entry.endpoint.toLowerCase().includes(searchTerm) ||
        entry.method.toLowerCase().includes(searchTerm) ||
        (entry.functionName && entry.functionName.toLowerCase().includes(searchTerm)) ||
        (entry.notes && entry.notes.toLowerCase().includes(searchTerm))
      );
    }

    if (filter.startTime) {
      entries = entries.filter(entry => entry.timestamp >= filter.startTime!);
    }

    if (filter.endTime) {
      entries = entries.filter(entry => entry.timestamp <= filter.endTime!);
    }

    if (filter.hasError !== undefined) {
      entries = entries.filter(entry => !!entry.error === filter.hasError);
    }

    // Sort by timestamp (newest first) and limit
    return entries
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  public replayRequest(id: string): RequestHistoryEntry | null {
    const entry = this.history.get(id);
    if (!entry) {
      return null;
    }

    // Create a new request based on the historical one
    const replayId = this.addRequest({
      method: entry.method,
      url: entry.url,
      endpoint: entry.endpoint,
      headers: { ...entry.headers },
      body: entry.body ? JSON.parse(JSON.stringify(entry.body)) : undefined,
      environment: entry.environment,
      functionName: entry.functionName,
      tags: [...entry.tags, 'replay'],
      notes: `Replayed from request ${id}`
    });

    const replayEntry = this.history.get(replayId);
    this.emit('requestReplayed', { original: entry, replay: replayEntry });

    return replayEntry || null;
  }

  public duplicateRequest(id: string, modifications: Partial<RequestHistoryEntry> = {}): string | null {
    const entry = this.history.get(id);
    if (!entry) {
      return null;
    }

    const duplicateId = this.addRequest({
      method: modifications.method || entry.method,
      url: modifications.url || entry.url,
      endpoint: modifications.endpoint || entry.endpoint,
      headers: modifications.headers || { ...entry.headers },
      body: modifications.body !== undefined ? modifications.body : (entry.body ? JSON.parse(JSON.stringify(entry.body)) : undefined),
      environment: modifications.environment || entry.environment,
      functionName: modifications.functionName || entry.functionName,
      tags: modifications.tags || [...entry.tags, 'duplicate'],
      notes: modifications.notes || `Duplicated from request ${id}`
    });

    this.emit('requestDuplicated', { original: entry, duplicate: this.history.get(duplicateId) });

    return duplicateId;
  }

  public addTagToRequest(id: string, tag: string): boolean {
    const entry = this.history.get(id);
    if (entry && !entry.tags.includes(tag)) {
      entry.tags.push(tag);
      this.history.set(id, entry);
      this.emit('requestUpdated', entry);
      return true;
    }
    return false;
  }

  public removeTagFromRequest(id: string, tag: string): boolean {
    const entry = this.history.get(id);
    if (entry) {
      const index = entry.tags.indexOf(tag);
      if (index > -1) {
        entry.tags.splice(index, 1);
        this.history.set(id, entry);
        this.emit('requestUpdated', entry);
        return true;
      }
    }
    return false;
  }

  public updateRequestNotes(id: string, notes: string): boolean {
    const entry = this.history.get(id);
    if (entry) {
      entry.notes = notes;
      this.history.set(id, entry);
      this.emit('requestUpdated', entry);
      return true;
    }
    return false;
  }

  public deleteRequest(id: string): boolean {
    const deleted = this.history.delete(id);
    if (deleted) {
      this.emit('requestDeleted', id);
      
      // Remove from collections
      this.collections.forEach(collection => {
        const index = collection.requests.indexOf(id);
        if (index > -1) {
          collection.requests.splice(index, 1);
          collection.updatedAt = new Date();
        }
      });
    }
    return deleted;
  }

  public clearHistory(): void {
    this.history.clear();
    this.collections.clear();
    this.emit('historyCleared');
  }

  // Collections management
  public createCollection(name: string, description: string, requestIds: string[] = []): string {
    const id = this.generateId();
    const collection: RequestCollection = {
      id,
      name,
      description,
      requests: requestIds.filter(reqId => this.history.has(reqId)),
      createdAt: new Date(),
      updatedAt: new Date()
    };

    this.collections.set(id, collection);
    this.emit('collectionCreated', collection);

    return id;
  }

  public getCollection(id: string): RequestCollection | undefined {
    return this.collections.get(id);
  }

  public getCollections(): RequestCollection[] {
    return Array.from(this.collections.values())
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  public addRequestToCollection(collectionId: string, requestId: string): boolean {
    const collection = this.collections.get(collectionId);
    if (collection && this.history.has(requestId) && !collection.requests.includes(requestId)) {
      collection.requests.push(requestId);
      collection.updatedAt = new Date();
      this.collections.set(collectionId, collection);
      this.emit('collectionUpdated', collection);
      return true;
    }
    return false;
  }

  public removeRequestFromCollection(collectionId: string, requestId: string): boolean {
    const collection = this.collections.get(collectionId);
    if (collection) {
      const index = collection.requests.indexOf(requestId);
      if (index > -1) {
        collection.requests.splice(index, 1);
        collection.updatedAt = new Date();
        this.collections.set(collectionId, collection);
        this.emit('collectionUpdated', collection);
        return true;
      }
    }
    return false;
  }

  public deleteCollection(id: string): boolean {
    const deleted = this.collections.delete(id);
    if (deleted) {
      this.emit('collectionDeleted', id);
    }
    return deleted;
  }

  public getCollectionRequests(collectionId: string): RequestHistoryEntry[] {
    const collection = this.collections.get(collectionId);
    if (!collection) {
      return [];
    }

    return collection.requests
      .map(id => this.history.get(id))
      .filter((entry): entry is RequestHistoryEntry => entry !== undefined)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  // Statistics and analytics
  public getStatistics(): {
    totalRequests: number;
    requestsByMethod: Record<string, number>;
    requestsByStatus: Record<string, number>;
    requestsByEnvironment: Record<string, number>;
    averageResponseTime: number;
    errorRate: number;
    mostUsedEndpoints: Array<{ endpoint: string; count: number }>;
    recentActivity: Array<{ date: string; count: number }>;
  } {
    const entries = Array.from(this.history.values());
    const totalRequests = entries.length;

    // Count by method
    const requestsByMethod: Record<string, number> = {};
    entries.forEach(entry => {
      requestsByMethod[entry.method] = (requestsByMethod[entry.method] || 0) + 1;
    });

    // Count by status code
    const requestsByStatus: Record<string, number> = {};
    entries.forEach(entry => {
      if (entry.response) {
        const statusGroup = `${Math.floor(entry.response.statusCode / 100)}xx`;
        requestsByStatus[statusGroup] = (requestsByStatus[statusGroup] || 0) + 1;
      }
    });

    // Count by environment
    const requestsByEnvironment: Record<string, number> = {};
    entries.forEach(entry => {
      requestsByEnvironment[entry.environment] = (requestsByEnvironment[entry.environment] || 0) + 1;
    });

    // Calculate average response time
    const responseTimes = entries
      .filter(entry => entry.response?.responseTime)
      .map(entry => entry.response!.responseTime);
    const averageResponseTime = responseTimes.length > 0 
      ? responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length 
      : 0;

    // Calculate error rate
    const errorCount = entries.filter(entry => entry.error || (entry.response && entry.response.statusCode >= 400)).length;
    const errorRate = totalRequests > 0 ? (errorCount / totalRequests) * 100 : 0;

    // Most used endpoints
    const endpointCounts: Record<string, number> = {};
    entries.forEach(entry => {
      const key = `${entry.method} ${entry.endpoint}`;
      endpointCounts[key] = (endpointCounts[key] || 0) + 1;
    });

    const mostUsedEndpoints = Object.entries(endpointCounts)
      .map(([endpoint, count]) => ({ endpoint, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Recent activity (last 7 days)
    const recentActivity: Array<{ date: string; count: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      
      const count = entries.filter(entry => {
        const entryDate = entry.timestamp.toISOString().split('T')[0];
        return entryDate === dateStr;
      }).length;

      recentActivity.push({ date: dateStr, count });
    }

    return {
      totalRequests,
      requestsByMethod,
      requestsByStatus,
      requestsByEnvironment,
      averageResponseTime,
      errorRate,
      mostUsedEndpoints,
      recentActivity
    };
  }

  // Export/Import functionality
  public exportHistory(filter: RequestFilter = {}, format: 'json' | 'har' = 'json'): string {
    const entries = this.getHistory(filter, 10000); // Export up to 10k entries

    if (format === 'json') {
      return JSON.stringify({
        version: '1.0',
        exportedAt: new Date().toISOString(),
        entries,
        collections: Array.from(this.collections.values())
      }, null, 2);
    }

    // HAR (HTTP Archive) format
    const harEntries = entries.map(entry => ({
      startedDateTime: entry.timestamp.toISOString(),
      time: entry.response?.responseTime || 0,
      request: {
        method: entry.method,
        url: entry.url,
        httpVersion: 'HTTP/1.1',
        headers: Object.entries(entry.headers).map(([name, value]) => ({ name, value })),
        queryString: [],
        postData: entry.body ? {
          mimeType: 'application/json',
          text: JSON.stringify(entry.body)
        } : undefined,
        headersSize: -1,
        bodySize: entry.body ? JSON.stringify(entry.body).length : 0
      },
      response: entry.response ? {
        status: entry.response.statusCode,
        statusText: 'OK',
        httpVersion: 'HTTP/1.1',
        headers: Object.entries(entry.response.headers).map(([name, value]) => ({ name, value })),
        content: {
          size: JSON.stringify(entry.response.body).length,
          mimeType: 'application/json',
          text: JSON.stringify(entry.response.body)
        },
        redirectURL: '',
        headersSize: -1,
        bodySize: JSON.stringify(entry.response.body).length
      } : {
        status: 0,
        statusText: 'Error',
        httpVersion: 'HTTP/1.1',
        headers: [],
        content: { size: 0, mimeType: 'text/plain' },
        redirectURL: '',
        headersSize: -1,
        bodySize: 0
      },
      cache: {},
      timings: {
        send: 0,
        wait: entry.response?.responseTime || 0,
        receive: 0
      }
    }));

    return JSON.stringify({
      log: {
        version: '1.2',
        creator: {
          name: 'Healthcare API Explorer',
          version: '1.0'
        },
        entries: harEntries
      }
    }, null, 2);
  }

  public importHistory(data: string): { imported: number; errors: string[] } {
    const errors: string[] = [];
    let imported = 0;

    try {
      const parsed = JSON.parse(data);
      
      if (parsed.entries && Array.isArray(parsed.entries)) {
        for (const entry of parsed.entries) {
          try {
            // Validate required fields
            if (!entry.method || !entry.url || !entry.endpoint) {
              errors.push(`Invalid entry: missing required fields`);
              continue;
            }

            const id = this.addRequest({
              method: entry.method,
              url: entry.url,
              endpoint: entry.endpoint,
              headers: entry.headers || {},
              body: entry.body,
              response: entry.response,
              error: entry.error,
              environment: entry.environment || 'local',
              functionName: entry.functionName,
              tags: entry.tags || [],
              notes: entry.notes
            });

            if (id) {
              imported++;
            }
          } catch (error) {
            errors.push(`Failed to import entry: ${error instanceof Error ? error.message : 'Unknown error'}`);
          }
        }
      }

      // Import collections if present
      if (parsed.collections && Array.isArray(parsed.collections)) {
        for (const collection of parsed.collections) {
          try {
            this.createCollection(
              collection.name,
              collection.description,
              collection.requests
            );
          } catch (error) {
            errors.push(`Failed to import collection: ${error instanceof Error ? error.message : 'Unknown error'}`);
          }
        }
      }
    } catch (error) {
      errors.push(`Failed to parse import data: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

    return { imported, errors };
  }

  private generateId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private trimHistory(): void {
    if (this.history.size > this.maxHistorySize) {
      const entries = Array.from(this.history.entries())
        .sort(([, a], [, b]) => a.timestamp.getTime() - b.timestamp.getTime());
      
      const toRemove = entries.slice(0, this.history.size - this.maxHistorySize);
      toRemove.forEach(([id]) => {
        this.history.delete(id);
      });
    }
  }

  private startCleanupInterval(): void {
    setInterval(() => {
      this.cleanupOldEntries();
    }, 60 * 60 * 1000); // Run every hour
  }

  private cleanupOldEntries(): void {
    const cutoffTime = new Date(Date.now() - this.maxAge);
    const toRemove: string[] = [];

    this.history.forEach((entry, id) => {
      if (entry.timestamp < cutoffTime) {
        toRemove.push(id);
      }
    });

    toRemove.forEach(id => {
      this.history.delete(id);
      
      // Remove from collections
      this.collections.forEach(collection => {
        const index = collection.requests.indexOf(id);
        if (index > -1) {
          collection.requests.splice(index, 1);
          collection.updatedAt = new Date();
        }
      });
    });

    if (toRemove.length > 0) {
      console.log(`Cleaned up ${toRemove.length} old request history entries`);
      this.emit('historyCleanup', { removedCount: toRemove.length });
    }
  }
}