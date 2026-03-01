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
    requests: string[];
    createdAt: Date;
    updatedAt: Date;
}
export declare class RequestHistoryService extends EventEmitter {
    private history;
    private collections;
    private maxHistorySize;
    private maxAge;
    constructor();
    addRequest(request: Omit<RequestHistoryEntry, 'id' | 'timestamp'>): string;
    updateRequestResponse(id: string, response: RequestHistoryEntry['response'], error?: RequestHistoryEntry['error']): void;
    getRequest(id: string): RequestHistoryEntry | undefined;
    getHistory(filter?: RequestFilter, limit?: number): RequestHistoryEntry[];
    replayRequest(id: string): RequestHistoryEntry | null;
    duplicateRequest(id: string, modifications?: Partial<RequestHistoryEntry>): string | null;
    addTagToRequest(id: string, tag: string): boolean;
    removeTagFromRequest(id: string, tag: string): boolean;
    updateRequestNotes(id: string, notes: string): boolean;
    deleteRequest(id: string): boolean;
    clearHistory(): void;
    createCollection(name: string, description: string, requestIds?: string[]): string;
    getCollection(id: string): RequestCollection | undefined;
    getCollections(): RequestCollection[];
    addRequestToCollection(collectionId: string, requestId: string): boolean;
    removeRequestFromCollection(collectionId: string, requestId: string): boolean;
    deleteCollection(id: string): boolean;
    getCollectionRequests(collectionId: string): RequestHistoryEntry[];
    getStatistics(): {
        totalRequests: number;
        requestsByMethod: Record<string, number>;
        requestsByStatus: Record<string, number>;
        requestsByEnvironment: Record<string, number>;
        averageResponseTime: number;
        errorRate: number;
        mostUsedEndpoints: Array<{
            endpoint: string;
            count: number;
        }>;
        recentActivity: Array<{
            date: string;
            count: number;
        }>;
    };
    exportHistory(filter?: RequestFilter, format?: 'json' | 'har'): string;
    importHistory(data: string): {
        imported: number;
        errors: string[];
    };
    private generateId;
    private trimHistory;
    private startCleanupInterval;
    private cleanupOldEntries;
}
