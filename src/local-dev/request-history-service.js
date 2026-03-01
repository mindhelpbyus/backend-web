"use strict";
/**
 * Request History Service
 * Manages request/response history and replay functionality for API Explorer
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.RequestHistoryService = void 0;
const events_1 = require("events");
class RequestHistoryService extends events_1.EventEmitter {
    constructor() {
        super();
        this.history = new Map();
        this.collections = new Map();
        this.maxHistorySize = 1000;
        this.maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days
        this.startCleanupInterval();
    }
    addRequest(request) {
        const id = this.generateId();
        const entry = {
            ...request,
            id,
            timestamp: new Date()
        };
        this.history.set(id, entry);
        this.trimHistory();
        this.emit('requestAdded', entry);
        return id;
    }
    updateRequestResponse(id, response, error) {
        const entry = this.history.get(id);
        if (entry) {
            entry.response = response;
            entry.error = error;
            this.history.set(id, entry);
            this.emit('requestUpdated', entry);
        }
    }
    getRequest(id) {
        return this.history.get(id);
    }
    getHistory(filter = {}, limit = 100) {
        let entries = Array.from(this.history.values());
        // Apply filters
        if (filter.method) {
            entries = entries.filter(entry => entry.method.toLowerCase() === filter.method.toLowerCase());
        }
        if (filter.endpoint) {
            entries = entries.filter(entry => entry.endpoint.includes(filter.endpoint));
        }
        if (filter.statusCode) {
            entries = entries.filter(entry => { var _a; return ((_a = entry.response) === null || _a === void 0 ? void 0 : _a.statusCode) === filter.statusCode; });
        }
        if (filter.environment) {
            entries = entries.filter(entry => entry.environment === filter.environment);
        }
        if (filter.functionName) {
            entries = entries.filter(entry => entry.functionName === filter.functionName);
        }
        if (filter.tag) {
            entries = entries.filter(entry => entry.tags.includes(filter.tag));
        }
        if (filter.searchTerm) {
            const searchTerm = filter.searchTerm.toLowerCase();
            entries = entries.filter(entry => entry.endpoint.toLowerCase().includes(searchTerm) ||
                entry.method.toLowerCase().includes(searchTerm) ||
                (entry.functionName && entry.functionName.toLowerCase().includes(searchTerm)) ||
                (entry.notes && entry.notes.toLowerCase().includes(searchTerm)));
        }
        if (filter.startTime) {
            entries = entries.filter(entry => entry.timestamp >= filter.startTime);
        }
        if (filter.endTime) {
            entries = entries.filter(entry => entry.timestamp <= filter.endTime);
        }
        if (filter.hasError !== undefined) {
            entries = entries.filter(entry => !!entry.error === filter.hasError);
        }
        // Sort by timestamp (newest first) and limit
        return entries
            .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
            .slice(0, limit);
    }
    replayRequest(id) {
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
    duplicateRequest(id, modifications = {}) {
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
    addTagToRequest(id, tag) {
        const entry = this.history.get(id);
        if (entry && !entry.tags.includes(tag)) {
            entry.tags.push(tag);
            this.history.set(id, entry);
            this.emit('requestUpdated', entry);
            return true;
        }
        return false;
    }
    removeTagFromRequest(id, tag) {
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
    updateRequestNotes(id, notes) {
        const entry = this.history.get(id);
        if (entry) {
            entry.notes = notes;
            this.history.set(id, entry);
            this.emit('requestUpdated', entry);
            return true;
        }
        return false;
    }
    deleteRequest(id) {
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
    clearHistory() {
        this.history.clear();
        this.collections.clear();
        this.emit('historyCleared');
    }
    // Collections management
    createCollection(name, description, requestIds = []) {
        const id = this.generateId();
        const collection = {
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
    getCollection(id) {
        return this.collections.get(id);
    }
    getCollections() {
        return Array.from(this.collections.values())
            .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    }
    addRequestToCollection(collectionId, requestId) {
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
    removeRequestFromCollection(collectionId, requestId) {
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
    deleteCollection(id) {
        const deleted = this.collections.delete(id);
        if (deleted) {
            this.emit('collectionDeleted', id);
        }
        return deleted;
    }
    getCollectionRequests(collectionId) {
        const collection = this.collections.get(collectionId);
        if (!collection) {
            return [];
        }
        return collection.requests
            .map(id => this.history.get(id))
            .filter((entry) => entry !== undefined)
            .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    }
    // Statistics and analytics
    getStatistics() {
        const entries = Array.from(this.history.values());
        const totalRequests = entries.length;
        // Count by method
        const requestsByMethod = {};
        entries.forEach(entry => {
            requestsByMethod[entry.method] = (requestsByMethod[entry.method] || 0) + 1;
        });
        // Count by status code
        const requestsByStatus = {};
        entries.forEach(entry => {
            if (entry.response) {
                const statusGroup = `${Math.floor(entry.response.statusCode / 100)}xx`;
                requestsByStatus[statusGroup] = (requestsByStatus[statusGroup] || 0) + 1;
            }
        });
        // Count by environment
        const requestsByEnvironment = {};
        entries.forEach(entry => {
            requestsByEnvironment[entry.environment] = (requestsByEnvironment[entry.environment] || 0) + 1;
        });
        // Calculate average response time
        const responseTimes = entries
            .filter(entry => { var _a; return (_a = entry.response) === null || _a === void 0 ? void 0 : _a.responseTime; })
            .map(entry => entry.response.responseTime);
        const averageResponseTime = responseTimes.length > 0
            ? responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length
            : 0;
        // Calculate error rate
        const errorCount = entries.filter(entry => entry.error || (entry.response && entry.response.statusCode >= 400)).length;
        const errorRate = totalRequests > 0 ? (errorCount / totalRequests) * 100 : 0;
        // Most used endpoints
        const endpointCounts = {};
        entries.forEach(entry => {
            const key = `${entry.method} ${entry.endpoint}`;
            endpointCounts[key] = (endpointCounts[key] || 0) + 1;
        });
        const mostUsedEndpoints = Object.entries(endpointCounts)
            .map(([endpoint, count]) => ({ endpoint, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 10);
        // Recent activity (last 7 days)
        const recentActivity = [];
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
    exportHistory(filter = {}, format = 'json') {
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
        const harEntries = entries.map(entry => {
            var _a, _b;
            return ({
                startedDateTime: entry.timestamp.toISOString(),
                time: ((_a = entry.response) === null || _a === void 0 ? void 0 : _a.responseTime) || 0,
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
                    wait: ((_b = entry.response) === null || _b === void 0 ? void 0 : _b.responseTime) || 0,
                    receive: 0
                }
            });
        });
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
    importHistory(data) {
        const errors = [];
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
                    }
                    catch (error) {
                        errors.push(`Failed to import entry: ${error instanceof Error ? error.message : 'Unknown error'}`);
                    }
                }
            }
            // Import collections if present
            if (parsed.collections && Array.isArray(parsed.collections)) {
                for (const collection of parsed.collections) {
                    try {
                        this.createCollection(collection.name, collection.description, collection.requests);
                    }
                    catch (error) {
                        errors.push(`Failed to import collection: ${error instanceof Error ? error.message : 'Unknown error'}`);
                    }
                }
            }
        }
        catch (error) {
            errors.push(`Failed to parse import data: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
        return { imported, errors };
    }
    generateId() {
        return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    trimHistory() {
        if (this.history.size > this.maxHistorySize) {
            const entries = Array.from(this.history.entries())
                .sort(([, a], [, b]) => a.timestamp.getTime() - b.timestamp.getTime());
            const toRemove = entries.slice(0, this.history.size - this.maxHistorySize);
            toRemove.forEach(([id]) => {
                this.history.delete(id);
            });
        }
    }
    startCleanupInterval() {
        setInterval(() => {
            this.cleanupOldEntries();
        }, 60 * 60 * 1000); // Run every hour
    }
    cleanupOldEntries() {
        const cutoffTime = new Date(Date.now() - this.maxAge);
        const toRemove = [];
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
exports.RequestHistoryService = RequestHistoryService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicmVxdWVzdC1oaXN0b3J5LXNlcnZpY2UuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJyZXF1ZXN0LWhpc3Rvcnktc2VydmljZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7OztHQUdHOzs7QUFFSCxtQ0FBc0M7QUFnRHRDLE1BQWEscUJBQXNCLFNBQVEscUJBQVk7SUFNckQ7UUFDRSxLQUFLLEVBQUUsQ0FBQztRQU5GLFlBQU8sR0FBcUMsSUFBSSxHQUFHLEVBQUUsQ0FBQztRQUN0RCxnQkFBVyxHQUFtQyxJQUFJLEdBQUcsRUFBRSxDQUFDO1FBQ3hELG1CQUFjLEdBQUcsSUFBSSxDQUFDO1FBQ3RCLFdBQU0sR0FBRyxDQUFDLEdBQUcsRUFBRSxHQUFHLEVBQUUsR0FBRyxFQUFFLEdBQUcsSUFBSSxDQUFDLENBQUMsU0FBUztRQUlqRCxJQUFJLENBQUMsb0JBQW9CLEVBQUUsQ0FBQztJQUM5QixDQUFDO0lBRU0sVUFBVSxDQUFDLE9BQXNEO1FBQ3RFLE1BQU0sRUFBRSxHQUFHLElBQUksQ0FBQyxVQUFVLEVBQUUsQ0FBQztRQUM3QixNQUFNLEtBQUssR0FBd0I7WUFDakMsR0FBRyxPQUFPO1lBQ1YsRUFBRTtZQUNGLFNBQVMsRUFBRSxJQUFJLElBQUksRUFBRTtTQUN0QixDQUFDO1FBRUYsSUFBSSxDQUFDLE9BQU8sQ0FBQyxHQUFHLENBQUMsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBQzVCLElBQUksQ0FBQyxXQUFXLEVBQUUsQ0FBQztRQUNuQixJQUFJLENBQUMsSUFBSSxDQUFDLGNBQWMsRUFBRSxLQUFLLENBQUMsQ0FBQztRQUVqQyxPQUFPLEVBQUUsQ0FBQztJQUNaLENBQUM7SUFFTSxxQkFBcUIsQ0FDMUIsRUFBVSxFQUNWLFFBQXlDLEVBQ3pDLEtBQW9DO1FBRXBDLE1BQU0sS0FBSyxHQUFHLElBQUksQ0FBQyxPQUFPLENBQUMsR0FBRyxDQUFDLEVBQUUsQ0FBQyxDQUFDO1FBQ25DLElBQUksS0FBSyxFQUFFLENBQUM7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QUMsT0FBTyxDQUFDLEVBQUUsQ0FBQyxFQUFFO1lBQ3BCLElBQUksQ0FBQyxPQUFPLENBQUMsTUFBTSxDQUFDLEVBQUUsQ0FBQyxDQUFDO1lBRXhCLDBCQUEwQjtZQUMxQixJQUFJLENBQUMsV0FBVyxDQUFDLE9BQU8sQ0FBQyxVQUFVLENBQUMsRUFBRTtnQkFDcEMsTUFBTSxLQUFLLEdBQUcsVUFBVSxDQUFDLFFBQVEsQ0FBQyxPQUFPLENBQUMsRUFBRSxDQUFDLENBQUM7Z0JBQzlDLElBQUksS0FBSyxHQUFHLENBQUMsQ0FBQyxFQUFFLENBQUM7b0JBQ2YsVUFBVSxDQUFDLFFBQVEsQ0FBQyxNQUFNLENBQUMsS0FBSyxFQUFFLENBQUMsQ0FBQyxDQUFDO29CQUNyQyxVQUFVLENBQUMsU0FBUyxHQUFHLElBQUksSUFBSSxFQUFFLENBQUM7Z0JBQ3BDLENBQUM7WUFDSCxDQUFDLENBQUMsQ0FBQztRQUNMLENBQUMsQ0FBQyxDQUFDO1FBRUgsSUFBSSxRQUFRLENBQUMsTUFBTSxHQUFHLENBQUMsRUFBRSxDQUFDO1lBQ3hCLE9BQU8sQ0FBQyxHQUFHLENBQUMsY0FBYyxRQUFRLENBQUMsTUFBTSw4QkFBOEIsQ0FBQyxDQUFDO1lBQ3pFLElBQUksQ0FBQyxJQUFJLENBQUMsZ0JBQWdCLEVBQUUsRUFBRSxZQUFZLEVBQUUsUUFBUSxDQUFDLE1BQU0sRUFBRSxDQUFDLENBQUM7UUFDakUsQ0FBQztJQUNILENBQUM7Q0FDRjtBQXZpQkQsc0RBdWlCQyIsInNvdXJjZXNDb250ZW50IjpbIi8qKlxuICogUmVxdWVzdCBIaXN0b3J5IFNlcnZpY2VcbiAqIE1hbmFnZXMgcmVxdWVzdC9yZXNwb25zZSBoaXN0b3J5IGFuZCByZXBsYXkgZnVuY3Rpb25hbGl0eSBmb3IgQVBJIEV4cGxvcmVyXG4gKi9cblxuaW1wb3J0IHsgRXZlbnRFbWl0dGVyIH0gZnJvbSAnZXZlbnRzJztcblxuZXhwb3J0IGludGVyZmFjZSBSZXF1ZXN0SGlzdG9yeUVudHJ5IHtcbiAgaWQ6IHN0cmluZztcbiAgdGltZXN0YW1wOiBEYXRlO1xuICBtZXRob2Q6IHN0cmluZztcbiAgdXJsOiBzdHJpbmc7XG4gIGVuZHBvaW50OiBzdHJpbmc7XG4gIGhlYWRlcnM6IFJlY29yZDxzdHJpbmcsIHN0cmluZz47XG4gIGJvZHk/OiBhbnk7XG4gIHJlc3BvbnNlPzoge1xuICAgIHN0YXR1c0NvZGU6IG51bWJlcjtcbiAgICBoZWFkZXJzOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+O1xuICAgIGJvZHk6IGFueTtcbiAgICByZXNwb25zZVRpbWU6IG51bWJlcjtcbiAgfTtcbiAgZXJyb3I/OiB7XG4gICAgbWVzc2FnZTogc3RyaW5nO1xuICAgIHN0YWNrPzogc3RyaW5nO1xuICB9O1xuICBlbnZpcm9ubWVudDogJ2xvY2FsJyB8ICdhd3MnO1xuICBmdW5jdGlvbk5hbWU/OiBzdHJpbmc7XG4gIHRhZ3M6IHN0cmluZ1tdO1xuICBub3Rlcz86IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBSZXF1ZXN0RmlsdGVyIHtcbiAgbWV0aG9kPzogc3RyaW5nO1xuICBlbmRwb2ludD86IHN0cmluZztcbiAgc3RhdHVzQ29kZT86IG51bWJlcjtcbiAgZW52aXJvbm1lbnQ/OiAnbG9jYWwnIHwgJ2F3cyc7XG4gIGZ1bmN0aW9uTmFtZT86IHN0cmluZztcbiAgdGFnPzogc3RyaW5nO1xuICBzZWFyY2hUZXJtPzogc3RyaW5nO1xuICBzdGFydFRpbWU/OiBEYXRlO1xuICBlbmRUaW1lPzogRGF0ZTtcbiAgaGFzRXJyb3I/OiBib29sZWFuO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFJlcXVlc3RDb2xsZWN0aW9uIHtcbiAgaWQ6IHN0cmluZztcbiAgbmFtZTogc3RyaW5nO1xuICBkZXNjcmlwdGlvbjogc3RyaW5nO1xuICByZXF1ZXN0czogc3RyaW5nW107IC8vIEFycmF5IG9mIHJlcXVlc3QgSURzXG4gIGNyZWF0ZWRBdDogRGF0ZTtcbiAgdXBkYXRlZEF0OiBEYXRlO1xufVxuXG5leHBvcnQgY2xhc3MgUmVxdWVzdEhpc3RvcnlTZXJ2aWNlIGV4dGVuZHMgRXZlbnRFbWl0dGVyIHtcbiAgcHJpdmF0ZSBoaXN0b3J5OiBNYXA8c3RyaW5nLCBSZXF1ZXN0SGlzdG9yeUVudHJ5PiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBjb2xsZWN0aW9uczogTWFwPHN0cmluZywgUmVxdWVzdENvbGxlY3Rpb24+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIG1heEhpc3RvcnlTaXplID0gMTAwMDtcbiAgcHJpdmF0ZSBtYXhBZ2UgPSA3ICogMjQgKiA2MCAqIDYwICogMTAwMDsgLy8gNyBkYXlzXG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgc3VwZXIoKTtcbiAgICB0aGlzLnN0YXJ0Q2xlYW51cEludGVydmFsKCk7XG4gIH1cblxuICBwdWJsaWMgYWRkUmVxdWVzdChyZXF1ZXN0OiBPbWl0PFJlcXVlc3RIaXN0b3J5RW50cnksICdpZCcgfCAndGltZXN0YW1wJz4pOiBzdHJpbmcge1xuICAgIGNvbnN0IGlkID0gdGhpcy5nZW5lcmF0ZUlkKCk7XG4gICAgY29uc3QgZW50cnk6IFJlcXVlc3RIaXN0b3J5RW50cnkgPSB7XG4gICAgICAuLi5yZXF1ZXN0LFxuICAgICAgaWQsXG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKClcbiAgICB9O1xuXG4gICAgdGhpcy5oaXN0b3J5LnNldChpZCwgZW50cnkpO1xuICAgIHRoaXMudHJpbUhpc3RvcnkoKTtcbiAgICB0aGlzLmVtaXQoJ3JlcXVlc3RBZGRlZCcsIGVudHJ5KTtcblxuICAgIHJldHVybiBpZDtcbiAgfVxuXG4gIHB1YmxpYyB1cGRhdGVSZXF1ZXN0UmVzcG9uc2UoXG4gICAgaWQ6IHN0cmluZywgXG4gICAgcmVzcG9uc2U6IFJlcXVlc3RIaXN0b3J5RW50cnlbJ3Jlc3BvbnNlJ10sIFxuICAgIGVycm9yPzogUmVxdWVzdEhpc3RvcnlFbnRyeVsnZXJyb3InXVxuICApOiB2b2lkIHtcbiAgICBjb25zdCBlbnRyeSA9IHRoaXMuaGlzdG9yeS5nZXQoaWQpO1xuICAgIGlmIChlbnRyeSkge1xuICAgICAgZW50cnkucmVzcG9uc2UgPSByZXNwb25zZTtcbiAgICAgIGVudHJ5LmVycm9yID0gZXJyb3I7XG4gICAgICB0aGlzLmhpc3Rvcnkuc2V0KGlkLCBlbnRyeSk7XG4gICAgICB0aGlzLmVtaXQoJ3JlcXVlc3RVcGRhdGVkJywgZW50cnkpO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBnZXRSZXF1ZXN0KGlkOiBzdHJpbmcpOiBSZXF1ZXN0SGlzdG9yeUVudHJ5IHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5oaXN0b3J5LmdldChpZCk7XG4gIH1cblxuICBwdWJsaWMgZ2V0SGlzdG9yeShmaWx0ZXI6IFJlcXVlc3RGaWx0ZXIgPSB7fSwgbGltaXQ6IG51bWJlciA9IDEwMCk6IFJlcXVlc3RIaXN0b3J5RW50cnlbXSB7XG4gICAgbGV0IGVudHJpZXMgPSBBcnJheS5mcm9tKHRoaXMuaGlzdG9yeS52YWx1ZXMoKSk7XG5cbiAgICAvLyBBcHBseSBmaWx0ZXJzXG4gICAgaWYgKGZpbHRlci5tZXRob2QpIHtcbiAgICAgIGVudHJpZXMgPSBlbnRyaWVzLmZpbHRlcihlbnRyeSA9PiBlbnRyeS5tZXRob2QudG9Mb3dlckNhc2UoKSA9PT0gZmlsdGVyLm1ldGhvZCEudG9Mb3dlckNhc2UoKSk7XG4gICAgfVxuXG4gICAgaWYgKGZpbHRlci5lbmRwb2ludCkge1xuICAgICAgZW50cmllcyA9IGVudHJpZXMuZmlsdGVyKGVudHJ5ID0+IGVudHJ5LmVuZHBvaW50LmluY2x1ZGVzKGZpbHRlci5lbmRwb2ludCEpKTtcbiAgICB9XG5cbiAgICBpZiAoZmlsdGVyLnN0YXR1c0NvZGUpIHtcbiAgICAgIGVudHJpZXMgPSBlbnRyaWVzLmZpbHRlcihlbnRyeSA9PiBlbnRyeS5yZXNwb25zZT8uc3RhdHVzQ29kZSA9PT0gZmlsdGVyLnN0YXR1c0NvZGUpO1xuICAgIH1cblxuICAgIGlmIChmaWx0ZXIuZW52aXJvbm1lbnQpIHtcbiAgICAgIGVudHJpZXMgPSBlbnRyaWVzLmZpbHRlcihlbnRyeSA9PiBlbnRyeS5lbnZpcm9ubWVudCA9PT0gZmlsdGVyLmVudmlyb25tZW50KTtcbiAgICB9XG5cbiAgICBpZiAoZmlsdGVyLmZ1bmN0aW9uTmFtZSkge1xuICAgICAgZW50cmllcyA9IGVudHJpZXMuZmlsdGVyKGVudHJ5ID0+IGVudHJ5LmZ1bmN0aW9uTmFtZSA9PT0gZmlsdGVyLmZ1bmN0aW9uTmFtZSk7XG4gICAgfVxuXG4gICAgaWYgKGZpbHRlci50YWcpIHtcbiAgICAgIGVudHJpZXMgPSBlbnRyaWVzLmZpbHRlcihlbnRyeSA9PiBlbnRyeS50YWdzLmluY2x1ZGVzKGZpbHRlci50YWchKSk7XG4gICAgfVxuXG4gICAgaWYgKGZpbHRlci5zZWFyY2hUZXJtKSB7XG4gICAgICBjb25zdCBzZWFyY2hUZXJtID0gZmlsdGVyLnNlYXJjaFRlcm0udG9Mb3dlckNhc2UoKTtcbiAgICAgIGVudHJpZXMgPSBlbnRyaWVzLmZpbHRlcihlbnRyeSA9PiBcbiAgICAgICAgZW50cnkuZW5kcG9pbnQudG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhzZWFyY2hUZXJtKSB8fFxuICAgICAgICBlbnRyeS5tZXRob2QudG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhzZWFyY2hUZXJtKSB8fFxuICAgICAgICAoZW50cnkuZnVuY3Rpb25OYW1lICYmIGVudHJ5LmZ1bmN0aW9uTmFtZS50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKHNlYXJjaFRlcm0pKSB8fFxuICAgICAgICAoZW50cnkubm90ZXMgJiYgZW50cnkubm90ZXMudG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhzZWFyY2hUZXJtKSlcbiAgICAgICk7XG4gICAgfVxuXG4gICAgaWYgKGZpbHRlci5zdGFydFRpbWUpIHtcbiAgICAgIGVudHJpZXMgPSBlbnRyaWVzLmZpbHRlcihlbnRyeSA9PiBlbnRyeS50aW1lc3RhbXAgPj0gZmlsdGVyLnN0YXJ0VGltZSEpO1xuICAgIH1cblxuICAgIGlmIChmaWx0ZXIuZW5kVGltZSkge1xuICAgICAgZW50cmllcyA9IGVudHJpZXMuZmlsdGVyKGVudHJ5ID0+IGVudHJ5LnRpbWVzdGFtcCA8PSBmaWx0ZXIuZW5kVGltZSEpO1xuICAgIH1cblxuICAgIGlmIChmaWx0ZXIuaGFzRXJyb3IgIT09IHVuZGVmaW5lZCkge1xuICAgICAgZW50cmllcyA9IGVudHJpZXMuZmlsdGVyKGVudHJ5ID0+ICEhZW50cnkuZXJyb3IgPT09IGZpbHRlci5oYXNFcnJvcik7XG4gICAgfVxuXG4gICAgLy8gU29ydCBieSB0aW1lc3RhbXAgKG5ld2VzdCBmaXJzdCkgYW5kIGxpbWl0XG4gICAgcmV0dXJuIGVudHJpZXNcbiAgICAgIC5zb3J0KChhLCBiKSA9PiBiLnRpbWVzdGFtcC5nZXRUaW1lKCkgLSBhLnRpbWVzdGFtcC5nZXRUaW1lKCkpXG4gICAgICAuc2xpY2UoMCwgbGltaXQpO1xuICB9XG5cbiAgcHVibGljIHJlcGxheVJlcXVlc3QoaWQ6IHN0cmluZyk6IFJlcXVlc3RIaXN0b3J5RW50cnkgfCBudWxsIHtcbiAgICBjb25zdCBlbnRyeSA9IHRoaXMuaGlzdG9yeS5nZXQoaWQpO1xuICAgIGlmICghZW50cnkpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cblxuICAgIC8vIENyZWF0ZSBhIG5ldyByZXF1ZXN0IGJhc2VkIG9uIHRoZSBoaXN0b3JpY2FsIG9uZVxuICAgIGNvbnN0IHJlcGxheUlkID0gdGhpcy5hZGRSZXF1ZXN0KHtcbiAgICAgIG1ldGhvZDogZW50cnkubWV0aG9kLFxuICAgICAgdXJsOiBlbnRyeS51cmwsXG4gICAgICBlbmRwb2ludDogZW50cnkuZW5kcG9pbnQsXG4gICAgICBoZWFkZXJzOiB7IC4uLmVudHJ5LmhlYWRlcnMgfSxcbiAgICAgIGJvZHk6IGVudHJ5LmJvZHkgPyBKU09OLnBhcnNlKEpTT04uc3RyaW5naWZ5KGVudHJ5LmJvZHkpKSA6IHVuZGVmaW5lZCxcbiAgICAgIGVudmlyb25tZW50OiBlbnRyeS5lbnZpcm9ubWVudCxcbiAgICAgIGZ1bmN0aW9uTmFtZTogZW50cnkuZnVuY3Rpb25OYW1lLFxuICAgICAgdGFnczogWy4uLmVudHJ5LnRhZ3MsICdyZXBsYXknXSxcbiAgICAgIG5vdGVzOiBgUmVwbGF5ZWQgZnJvbSByZXF1ZXN0ICR7aWR9YFxuICAgIH0pO1xuXG4gICAgY29uc3QgcmVwbGF5RW50cnkgPSB0aGlzLmhpc3RvcnkuZ2V0KHJlcGxheUlkKTtcbiAgICB0aGlzLmVtaXQoJ3JlcXVlc3RSZXBsYXllZCcsIHsgb3JpZ2luYWw6IGVudHJ5LCByZXBsYXk6IHJlcGxheUVudHJ5IH0pO1xuXG4gICAgcmV0dXJuIHJlcGxheUVudHJ5IHx8IG51bGw7XG4gIH1cblxuICBwdWJsaWMgZHVwbGljYXRlUmVxdWVzdChpZDogc3RyaW5nLCBtb2RpZmljYXRpb25zOiBQYXJ0aWFsPFJlcXVlc3RIaXN0b3J5RW50cnk+ID0ge30pOiBzdHJpbmcgfCBudWxsIHtcbiAgICBjb25zdCBlbnRyeSA9IHRoaXMuaGlzdG9yeS5nZXQoaWQpO1xuICAgIGlmICghZW50cnkpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cblxuICAgIGNvbnN0IGR1cGxpY2F0ZUlkID0gdGhpcy5hZGRSZXF1ZXN0KHtcbiAgICAgIG1ldGhvZDogbW9kaWZpY2F0aW9ucy5tZXRob2QgfHwgZW50cnkubWV0aG9kLFxuICAgICAgdXJsOiBtb2RpZmljYXRpb25zLnVybCB8fCBlbnRyeS51cmwsXG4gICAgICBlbmRwb2ludDogbW9kaWZpY2F0aW9ucy5lbmRwb2ludCB8fCBlbnRyeS5lbmRwb2ludCxcbiAgICAgIGhlYWRlcnM6IG1vZGlmaWNhdGlvbnMuaGVhZGVycyB8fCB7IC4uLmVudHJ5LmhlYWRlcnMgfSxcbiAgICAgIGJvZHk6IG1vZGlmaWNhdGlvbnMuYm9keSAhPT0gdW5kZWZpbmVkID8gbW9kaWZpY2F0aW9ucy5ib2R5IDogKGVudHJ5LmJvZHkgPyBKU09OLnBhcnNlKEpTT04uc3RyaW5naWZ5KGVudHJ5LmJvZHkpKSA6IHVuZGVmaW5lZCksXG4gICAgICBlbnZpcm9ubWVudDogbW9kaWZpY2F0aW9ucy5lbnZpcm9ubWVudCB8fCBlbnRyeS5lbnZpcm9ubWVudCxcbiAgICAgIGZ1bmN0aW9uTmFtZTogbW9kaWZpY2F0aW9ucy5mdW5jdGlvbk5hbWUgfHwgZW50cnkuZnVuY3Rpb25OYW1lLFxuICAgICAgdGFnczogbW9kaWZpY2F0aW9ucy50YWdzIHx8IFsuLi5lbnRyeS50YWdzLCAnZHVwbGljYXRlJ10sXG4gICAgICBub3RlczogbW9kaWZpY2F0aW9ucy5ub3RlcyB8fCBgRHVwbGljYXRlZCBmcm9tIHJlcXVlc3QgJHtpZH1gXG4gICAgfSk7XG5cbiAgICB0aGlzLmVtaXQoJ3JlcXVlc3REdXBsaWNhdGVkJywgeyBvcmlnaW5hbDogZW50cnksIGR1cGxpY2F0ZTogdGhpcy5oaXN0b3J5LmdldChkdXBsaWNhdGVJZCkgfSk7XG5cbiAgICByZXR1cm4gZHVwbGljYXRlSWQ7XG4gIH1cblxuICBwdWJsaWMgYWRkVGFnVG9SZXF1ZXN0KGlkOiBzdHJpbmcsIHRhZzogc3RyaW5nKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZW50cnkgPSB0aGlzLmhpc3RvcnkuZ2V0KGlkKTtcbiAgICBpZiAoZW50cnkgJiYgIWVudHJ5LnRhZ3MuaW5jbHVkZXModGFnKSkge1xuICAgICAgZW50cnkudGFncy5wdXNoKHRhZyk7XG4gICAgICB0aGlzLmhpc3Rvcnkuc2V0KGlkLCBlbnRyeSk7XG4gICAgICB0aGlzLmVtaXQoJ3JlcXVlc3RVcGRhdGVkJywgZW50cnkpO1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIHB1YmxpYyByZW1vdmVUYWdGcm9tUmVxdWVzdChpZDogc3RyaW5nLCB0YWc6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGVudHJ5ID0gdGhpcy5oaXN0b3J5LmdldChpZCk7XG4gICAgaWYgKGVudHJ5KSB7XG4gICAgICBjb25zdCBpbmRleCA9IGVudHJ5LnRhZ3MuaW5kZXhPZih0YWcpO1xuICAgICAgaWYgKGluZGV4ID4gLTEpIHtcbiAgICAgICAgZW50cnkudGFncy5zcGxpY2UoaW5kZXgsIDEpO1xuICAgICAgICB0aGlzLmhpc3Rvcnkuc2V0KGlkLCBlbnRyeSk7XG4gICAgICAgIHRoaXMuZW1pdCgncmVxdWVzdFVwZGF0ZWQnLCBlbnRyeSk7XG4gICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICBwdWJsaWMgdXBkYXRlUmVxdWVzdE5vdGVzKGlkOiBzdHJpbmcsIG5vdGVzOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgICBjb25zdCBlbnRyeSA9IHRoaXMuaGlzdG9yeS5nZXQoaWQpO1xuICAgIGlmIChlbnRyeSkge1xuICAgICAgZW50cnkubm90ZXMgPSBub3RlcztcbiAgICAgIHRoaXMuaGlzdG9yeS5zZXQoaWQsIGVudHJ5KTtcbiAgICAgIHRoaXMuZW1pdCgncmVxdWVzdFVwZGF0ZWQnLCBlbnRyeSk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgcHVibGljIGRlbGV0ZVJlcXVlc3QoaWQ6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGRlbGV0ZWQgPSB0aGlzLmhpc3RvcnkuZGVsZXRlKGlkKTtcbiAgICBpZiAoZGVsZXRlZCkge1xuICAgICAgdGhpcy5lbWl0KCdyZXF1ZXN0RGVsZXRlZCcsIGlkKTtcbiAgICAgIFxuICAgICAgLy8gUmVtb3ZlIGZyb20gY29sbGVjdGlvbnNcbiAgICAgIHRoaXMuY29sbGVjdGlvbnMuZm9yRWFjaChjb2xsZWN0aW9uID0+IHtcbiAgICAgICAgY29uc3QgaW5kZXggPSBjb2xsZWN0aW9uLnJlcXVlc3RzLmluZGV4T2YoaWQpO1xuICAgICAgICBpZiAoaW5kZXggPiAtMSkge1xuICAgICAgICAgIGNvbGxlY3Rpb24ucmVxdWVzdHMuc3BsaWNlKGluZGV4LCAxKTtcbiAgICAgICAgICBjb2xsZWN0aW9uLnVwZGF0ZWRBdCA9IG5ldyBEYXRlKCk7XG4gICAgICAgIH1cbiAgICAgIH0pO1xuICAgIH1cbiAgICByZXR1cm4gZGVsZXRlZDtcbiAgfVxuXG4gIHB1YmxpYyBjbGVhckhpc3RvcnkoKTogdm9pZCB7XG4gICAgdGhpcy5oaXN0b3J5LmNsZWFyKCk7XG4gICAgdGhpcy5jb2xsZWN0aW9ucy5jbGVhcigpO1xuICAgIHRoaXMuZW1pdCgnaGlzdG9yeUNsZWFyZWQnKTtcbiAgfVxuXG4gIC8vIENvbGxlY3Rpb25zIG1hbmFnZW1lbnRcbiAgcHVibGljIGNyZWF0ZUNvbGxlY3Rpb24obmFtZTogc3RyaW5nLCBkZXNjcmlwdGlvbjogc3RyaW5nLCByZXF1ZXN0SWRzOiBzdHJpbmdbXSA9IFtdKTogc3RyaW5nIHtcbiAgICBjb25zdCBpZCA9IHRoaXMuZ2VuZXJhdGVJZCgpO1xuICAgIGNvbnN0IGNvbGxlY3Rpb246IFJlcXVlc3RDb2xsZWN0aW9uID0ge1xuICAgICAgaWQsXG4gICAgICBuYW1lLFxuICAgICAgZGVzY3JpcHRpb24sXG4gICAgICByZXF1ZXN0czogcmVxdWVzdElkcy5maWx0ZXIocmVxSWQgPT4gdGhpcy5oaXN0b3J5LmhhcyhyZXFJZCkpLFxuICAgICAgY3JlYXRlZEF0OiBuZXcgRGF0ZSgpLFxuICAgICAgdXBkYXRlZEF0OiBuZXcgRGF0ZSgpXG4gICAgfTtcblxuICAgIHRoaXMuY29sbGVjdGlvbnMuc2V0KGlkLCBjb2xsZWN0aW9uKTtcbiAgICB0aGlzLmVtaXQoJ2NvbGxlY3Rpb25DcmVhdGVkJywgY29sbGVjdGlvbik7XG5cbiAgICByZXR1cm4gaWQ7XG4gIH1cblxuICBwdWJsaWMgZ2V0Q29sbGVjdGlvbihpZDogc3RyaW5nKTogUmVxdWVzdENvbGxlY3Rpb24gfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLmNvbGxlY3Rpb25zLmdldChpZCk7XG4gIH1cblxuICBwdWJsaWMgZ2V0Q29sbGVjdGlvbnMoKTogUmVxdWVzdENvbGxlY3Rpb25bXSB7XG4gICAgcmV0dXJuIEFycmF5LmZyb20odGhpcy5jb2xsZWN0aW9ucy52YWx1ZXMoKSlcbiAgICAgIC5zb3J0KChhLCBiKSA9PiBiLnVwZGF0ZWRBdC5nZXRUaW1lKCkgLSBhLnVwZGF0ZWRBdC5nZXRUaW1lKCkpO1xuICB9XG5cbiAgcHVibGljIGFkZFJlcXVlc3RUb0NvbGxlY3Rpb24oY29sbGVjdGlvbklkOiBzdHJpbmcsIHJlcXVlc3RJZDogc3RyaW5nKTogYm9vbGVhbiB7XG4gICAgY29uc3QgY29sbGVjdGlvbiA9IHRoaXMuY29sbGVjdGlvbnMuZ2V0KGNvbGxlY3Rpb25JZCk7XG4gICAgaWYgKGNvbGxlY3Rpb24gJiYgdGhpcy5oaXN0b3J5LmhhcyhyZXF1ZXN0SWQpICYmICFjb2xsZWN0aW9uLnJlcXVlc3RzLmluY2x1ZGVzKHJlcXVlc3RJZCkpIHtcbiAgICAgIGNvbGxlY3Rpb24ucmVxdWVzdHMucHVzaChyZXF1ZXN0SWQpO1xuICAgICAgY29sbGVjdGlvbi51cGRhdGVkQXQgPSBuZXcgRGF0ZSgpO1xuICAgICAgdGhpcy5jb2xsZWN0aW9ucy5zZXQoY29sbGVjdGlvbklkLCBjb2xsZWN0aW9uKTtcbiAgICAgIHRoaXMuZW1pdCgnY29sbGVjdGlvblVwZGF0ZWQnLCBjb2xsZWN0aW9uKTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICBwdWJsaWMgcmVtb3ZlUmVxdWVzdEZyb21Db2xsZWN0aW9uKGNvbGxlY3Rpb25JZDogc3RyaW5nLCByZXF1ZXN0SWQ6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGNvbGxlY3Rpb24gPSB0aGlzLmNvbGxlY3Rpb25zLmdldChjb2xsZWN0aW9uSWQpO1xuICAgIGlmIChjb2xsZWN0aW9uKSB7XG4gICAgICBjb25zdCBpbmRleCA9IGNvbGxlY3Rpb24ucmVxdWVzdHMuaW5kZXhPZihyZXF1ZXN0SWQpO1xuICAgICAgaWYgKGluZGV4ID4gLTEpIHtcbiAgICAgICAgY29sbGVjdGlvbi5yZXF1ZXN0cy5zcGxpY2UoaW5kZXgsIDEpO1xuICAgICAgICBjb2xsZWN0aW9uLnVwZGF0ZWRBdCA9IG5ldyBEYXRlKCk7XG4gICAgICAgIHRoaXMuY29sbGVjdGlvbnMuc2V0KGNvbGxlY3Rpb25JZCwgY29sbGVjdGlvbik7XG4gICAgICAgIHRoaXMuZW1pdCgnY29sbGVjdGlvblVwZGF0ZWQnLCBjb2xsZWN0aW9uKTtcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIHB1YmxpYyBkZWxldGVDb2xsZWN0aW9uKGlkOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgICBjb25zdCBkZWxldGVkID0gdGhpcy5jb2xsZWN0aW9ucy5kZWxldGUoaWQpO1xuICAgIGlmIChkZWxldGVkKSB7XG4gICAgICB0aGlzLmVtaXQoJ2NvbGxlY3Rpb25EZWxldGVkJywgaWQpO1xuICAgIH1cbiAgICByZXR1cm4gZGVsZXRlZDtcbiAgfVxuXG4gIHB1YmxpYyBnZXRDb2xsZWN0aW9uUmVxdWVzdHMoY29sbGVjdGlvbklkOiBzdHJpbmcpOiBSZXF1ZXN0SGlzdG9yeUVudHJ5W10ge1xuICAgIGNvbnN0IGNvbGxlY3Rpb24gPSB0aGlzLmNvbGxlY3Rpb25zLmdldChjb2xsZWN0aW9uSWQpO1xuICAgIGlmICghY29sbGVjdGlvbikge1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cblxuICAgIHJldHVybiBjb2xsZWN0aW9uLnJlcXVlc3RzXG4gICAgICAubWFwKGlkID0+IHRoaXMuaGlzdG9yeS5nZXQoaWQpKVxuICAgICAgLmZpbHRlcigoZW50cnkpOiBlbnRyeSBpcyBSZXF1ZXN0SGlzdG9yeUVudHJ5ID0+IGVudHJ5ICE9PSB1bmRlZmluZWQpXG4gICAgICAuc29ydCgoYSwgYikgPT4gYi50aW1lc3RhbXAuZ2V0VGltZSgpIC0gYS50aW1lc3RhbXAuZ2V0VGltZSgpKTtcbiAgfVxuXG4gIC8vIFN0YXRpc3RpY3MgYW5kIGFuYWx5dGljc1xuICBwdWJsaWMgZ2V0U3RhdGlzdGljcygpOiB7XG4gICAgdG90YWxSZXF1ZXN0czogbnVtYmVyO1xuICAgIHJlcXVlc3RzQnlNZXRob2Q6IFJlY29yZDxzdHJpbmcsIG51bWJlcj47XG4gICAgcmVxdWVzdHNCeVN0YXR1czogUmVjb3JkPHN0cmluZywgbnVtYmVyPjtcbiAgICByZXF1ZXN0c0J5RW52aXJvbm1lbnQ6IFJlY29yZDxzdHJpbmcsIG51bWJlcj47XG4gICAgYXZlcmFnZVJlc3BvbnNlVGltZTogbnVtYmVyO1xuICAgIGVycm9yUmF0ZTogbnVtYmVyO1xuICAgIG1vc3RVc2VkRW5kcG9pbnRzOiBBcnJheTx7IGVuZHBvaW50OiBzdHJpbmc7IGNvdW50OiBudW1iZXIgfT47XG4gICAgcmVjZW50QWN0aXZpdHk6IEFycmF5PHsgZGF0ZTogc3RyaW5nOyBjb3VudDogbnVtYmVyIH0+O1xuICB9IHtcbiAgICBjb25zdCBlbnRyaWVzID0gQXJyYXkuZnJvbSh0aGlzLmhpc3RvcnkudmFsdWVzKCkpO1xuICAgIGNvbnN0IHRvdGFsUmVxdWVzdHMgPSBlbnRyaWVzLmxlbmd0aDtcblxuICAgIC8vIENvdW50IGJ5IG1ldGhvZFxuICAgIGNvbnN0IHJlcXVlc3RzQnlNZXRob2Q6IFJlY29yZDxzdHJpbmcsIG51bWJlcj4gPSB7fTtcbiAgICBlbnRyaWVzLmZvckVhY2goZW50cnkgPT4ge1xuICAgICAgcmVxdWVzdHNCeU1ldGhvZFtlbnRyeS5tZXRob2RdID0gKHJlcXVlc3RzQnlNZXRob2RbZW50cnkubWV0aG9kXSB8fCAwKSArIDE7XG4gICAgfSk7XG5cbiAgICAvLyBDb3VudCBieSBzdGF0dXMgY29kZVxuICAgIGNvbnN0IHJlcXVlc3RzQnlTdGF0dXM6IFJlY29yZDxzdHJpbmcsIG51bWJlcj4gPSB7fTtcbiAgICBlbnRyaWVzLmZvckVhY2goZW50cnkgPT4ge1xuICAgICAgaWYgKGVudHJ5LnJlc3BvbnNlKSB7XG4gICAgICAgIGNvbnN0IHN0YXR1c0dyb3VwID0gYCR7TWF0aC5mbG9vcihlbnRyeS5yZXNwb25zZS5zdGF0dXNDb2RlIC8gMTAwKX14eGA7XG4gICAgICAgIHJlcXVlc3RzQnlTdGF0dXNbc3RhdHVzR3JvdXBdID0gKHJlcXVlc3RzQnlTdGF0dXNbc3RhdHVzR3JvdXBdIHx8IDApICsgMTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIC8vIENvdW50IGJ5IGVudmlyb25tZW50XG4gICAgY29uc3QgcmVxdWVzdHNCeUVudmlyb25tZW50OiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+ID0ge307XG4gICAgZW50cmllcy5mb3JFYWNoKGVudHJ5ID0+IHtcbiAgICAgIHJlcXVlc3RzQnlFbnZpcm9ubWVudFtlbnRyeS5lbnZpcm9ubWVudF0gPSAocmVxdWVzdHNCeUVudmlyb25tZW50W2VudHJ5LmVudmlyb25tZW50XSB8fCAwKSArIDE7XG4gICAgfSk7XG5cbiAgICAvLyBDYWxjdWxhdGUgYXZlcmFnZSByZXNwb25zZSB0aW1lXG4gICAgY29uc3QgcmVzcG9uc2VUaW1lcyA9IGVudHJpZXNcbiAgICAgIC5maWx0ZXIoZW50cnkgPT4gZW50cnkucmVzcG9uc2U/LnJlc3BvbnNlVGltZSlcbiAgICAgIC5tYXAoZW50cnkgPT4gZW50cnkucmVzcG9uc2UhLnJlc3BvbnNlVGltZSk7XG4gICAgY29uc3QgYXZlcmFnZVJlc3BvbnNlVGltZSA9IHJlc3BvbnNlVGltZXMubGVuZ3RoID4gMCBcbiAgICAgID8gcmVzcG9uc2VUaW1lcy5yZWR1Y2UoKHN1bSwgdGltZSkgPT4gc3VtICsgdGltZSwgMCkgLyByZXNwb25zZVRpbWVzLmxlbmd0aCBcbiAgICAgIDogMDtcblxuICAgIC8vIENhbGN1bGF0ZSBlcnJvciByYXRlXG4gICAgY29uc3QgZXJyb3JDb3VudCA9IGVudHJpZXMuZmlsdGVyKGVudHJ5ID0+IGVudHJ5LmVycm9yIHx8IChlbnRyeS5yZXNwb25zZSAmJiBlbnRyeS5yZXNwb25zZS5zdGF0dXNDb2RlID49IDQwMCkpLmxlbmd0aDtcbiAgICBjb25zdCBlcnJvclJhdGUgPSB0b3RhbFJlcXVlc3RzID4gMCA/IChlcnJvckNvdW50IC8gdG90YWxSZXF1ZXN0cykgKiAxMDAgOiAwO1xuXG4gICAgLy8gTW9zdCB1c2VkIGVuZHBvaW50c1xuICAgIGNvbnN0IGVuZHBvaW50Q291bnRzOiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+ID0ge307XG4gICAgZW50cmllcy5mb3JFYWNoKGVudHJ5ID0+IHtcbiAgICAgIGNvbnN0IGtleSA9IGAke2VudHJ5Lm1ldGhvZH0gJHtlbnRyeS5lbmRwb2ludH1gO1xuICAgICAgZW5kcG9pbnRDb3VudHNba2V5XSA9IChlbmRwb2ludENvdW50c1trZXldIHx8IDApICsgMTtcbiAgICB9KTtcblxuICAgIGNvbnN0IG1vc3RVc2VkRW5kcG9pbnRzID0gT2JqZWN0LmVudHJpZXMoZW5kcG9pbnRDb3VudHMpXG4gICAgICAubWFwKChbZW5kcG9pbnQsIGNvdW50XSkgPT4gKHsgZW5kcG9pbnQsIGNvdW50IH0pKVxuICAgICAgLnNvcnQoKGEsIGIpID0+IGIuY291bnQgLSBhLmNvdW50KVxuICAgICAgLnNsaWNlKDAsIDEwKTtcblxuICAgIC8vIFJlY2VudCBhY3Rpdml0eSAobGFzdCA3IGRheXMpXG4gICAgY29uc3QgcmVjZW50QWN0aXZpdHk6IEFycmF5PHsgZGF0ZTogc3RyaW5nOyBjb3VudDogbnVtYmVyIH0+ID0gW107XG4gICAgY29uc3Qgbm93ID0gbmV3IERhdGUoKTtcbiAgICBmb3IgKGxldCBpID0gNjsgaSA+PSAwOyBpLS0pIHtcbiAgICAgIGNvbnN0IGRhdGUgPSBuZXcgRGF0ZShub3cpO1xuICAgICAgZGF0ZS5zZXREYXRlKGRhdGUuZ2V0RGF0ZSgpIC0gaSk7XG4gICAgICBjb25zdCBkYXRlU3RyID0gZGF0ZS50b0lTT1N0cmluZygpLnNwbGl0KCdUJylbMF07XG4gICAgICBcbiAgICAgIGNvbnN0IGNvdW50ID0gZW50cmllcy5maWx0ZXIoZW50cnkgPT4ge1xuICAgICAgICBjb25zdCBlbnRyeURhdGUgPSBlbnRyeS50aW1lc3RhbXAudG9JU09TdHJpbmcoKS5zcGxpdCgnVCcpWzBdO1xuICAgICAgICByZXR1cm4gZW50cnlEYXRlID09PSBkYXRlU3RyO1xuICAgICAgfSkubGVuZ3RoO1xuXG4gICAgICByZWNlbnRBY3Rpdml0eS5wdXNoKHsgZGF0ZTogZGF0ZVN0ciwgY291bnQgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIHRvdGFsUmVxdWVzdHMsXG4gICAgICByZXF1ZXN0c0J5TWV0aG9kLFxuICAgICAgcmVxdWVzdHNCeVN0YXR1cyxcbiAgICAgIHJlcXVlc3RzQnlFbnZpcm9ubWVudCxcbiAgICAgIGF2ZXJhZ2VSZXNwb25zZVRpbWUsXG4gICAgICBlcnJvclJhdGUsXG4gICAgICBtb3N0VXNlZEVuZHBvaW50cyxcbiAgICAgIHJlY2VudEFjdGl2aXR5XG4gICAgfTtcbiAgfVxuXG4gIC8vIEV4cG9ydC9JbXBvcnQgZnVuY3Rpb25hbGl0eVxuICBwdWJsaWMgZXhwb3J0SGlzdG9yeShmaWx0ZXI6IFJlcXVlc3RGaWx0ZXIgPSB7fSwgZm9ybWF0OiAnanNvbicgfCAnaGFyJyA9ICdqc29uJyk6IHN0cmluZyB7XG4gICAgY29uc3QgZW50cmllcyA9IHRoaXMuZ2V0SGlzdG9yeShmaWx0ZXIsIDEwMDAwKTsgLy8gRXhwb3J0IHVwIHRvIDEwayBlbnRyaWVzXG5cbiAgICBpZiAoZm9ybWF0ID09PSAnanNvbicpIHtcbiAgICAgIHJldHVybiBKU09OLnN0cmluZ2lmeSh7XG4gICAgICAgIHZlcnNpb246ICcxLjAnLFxuICAgICAgICBleHBvcnRlZEF0OiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIGVudHJpZXMsXG4gICAgICAgIGNvbGxlY3Rpb25zOiBBcnJheS5mcm9tKHRoaXMuY29sbGVjdGlvbnMudmFsdWVzKCkpXG4gICAgICB9LCBudWxsLCAyKTtcbiAgICB9XG5cbiAgICAvLyBIQVIgKEhUVFAgQXJjaGl2ZSkgZm9ybWF0XG4gICAgY29uc3QgaGFyRW50cmllcyA9IGVudHJpZXMubWFwKGVudHJ5ID0+ICh7XG4gICAgICBzdGFydGVkRGF0ZVRpbWU6IGVudHJ5LnRpbWVzdGFtcC50b0lTT1N0cmluZygpLFxuICAgICAgdGltZTogZW50cnkucmVzcG9uc2U/LnJlc3BvbnNlVGltZSB8fCAwLFxuICAgICAgcmVxdWVzdDoge1xuICAgICAgICBtZXRob2Q6IGVudHJ5Lm1ldGhvZCxcbiAgICAgICAgdXJsOiBlbnRyeS51cmwsXG4gICAgICAgIGh0dHBWZXJzaW9uOiAnSFRUUC8xLjEnLFxuICAgICAgICBoZWFkZXJzOiBPYmplY3QuZW50cmllcyhlbnRyeS5oZWFkZXJzKS5tYXAoKFtuYW1lLCB2YWx1ZV0pID0+ICh7IG5hbWUsIHZhbHVlIH0pKSxcbiAgICAgICAgcXVlcnlTdHJpbmc6IFtdLFxuICAgICAgICBwb3N0RGF0YTogZW50cnkuYm9keSA/IHtcbiAgICAgICAgICBtaW1lVHlwZTogJ2FwcGxpY2F0aW9uL2pzb24nLFxuICAgICAgICAgIHRleHQ6IEpTT04uc3RyaW5naWZ5KGVudHJ5LmJvZHkpXG4gICAgICAgIH0gOiB1bmRlZmluZWQsXG4gICAgICAgIGhlYWRlcnNTaXplOiAtMSxcbiAgICAgICAgYm9keVNpemU6IGVudHJ5LmJvZHkgPyBKU09OLnN0cmluZ2lmeShlbnRyeS5ib2R5KS5sZW5ndGggOiAwXG4gICAgICB9LFxuICAgICAgcmVzcG9uc2U6IGVudHJ5LnJlc3BvbnNlID8ge1xuICAgICAgICBzdGF0dXM6IGVudHJ5LnJlc3BvbnNlLnN0YXR1c0NvZGUsXG4gICAgICAgIHN0YXR1c1RleHQ6ICdPSycsXG4gICAgICAgIGh0dHBWZXJzaW9uOiAnSFRUUC8xLjEnLFxuICAgICAgICBoZWFkZXJzOiBPYmplY3QuZW50cmllcyhlbnRyeS5yZXNwb25zZS5oZWFkZXJzKS5tYXAoKFtuYW1lLCB2YWx1ZV0pID0+ICh7IG5hbWUsIHZhbHVlIH0pKSxcbiAgICAgICAgY29udGVudDoge1xuICAgICAgICAgIHNpemU6IEpTT04uc3RyaW5naWZ5KGVudHJ5LnJlc3BvbnNlLmJvZHkpLmxlbmd0aCxcbiAgICAgICAgICBtaW1lVHlwZTogJ2FwcGxpY2F0aW9uL2pzb24nLFxuICAgICAgICAgIHRleHQ6IEpTT04uc3RyaW5naWZ5KGVudHJ5LnJlc3BvbnNlLmJvZHkpXG4gICAgICAgIH0sXG4gICAgICAgIHJlZGlyZWN0VVJMOiAnJyxcbiAgICAgICAgaGVhZGVyc1NpemU6IC0xLFxuICAgICAgICBib2R5U2l6ZTogSlNPTi5zdHJpbmdpZnkoZW50cnkucmVzcG9uc2UuYm9keSkubGVuZ3RoXG4gICAgICB9IDoge1xuICAgICAgICBzdGF0dXM6IDAsXG4gICAgICAgIHN0YXR1c1RleHQ6ICdFcnJvcicsXG4gICAgICAgIGh0dHBWZXJzaW9uOiAnSFRUUC8xLjEnLFxuICAgICAgICBoZWFkZXJzOiBbXSxcbiAgICAgICAgY29udGVudDogeyBzaXplOiAwLCBtaW1lVHlwZTogJ3RleHQvcGxhaW4nIH0sXG4gICAgICAgIHJlZGlyZWN0VVJMOiAnJyxcbiAgICAgICAgaGVhZGVyc1NpemU6IC0xLFxuICAgICAgICBib2R5U2l6ZTogMFxuICAgICAgfSxcbiAgICAgIGNhY2hlOiB7fSxcbiAgICAgIHRpbWluZ3M6IHtcbiAgICAgICAgc2VuZDogMCxcbiAgICAgICAgd2FpdDogZW50cnkucmVzcG9uc2U/LnJlc3BvbnNlVGltZSB8fCAwLFxuICAgICAgICByZWNlaXZlOiAwXG4gICAgICB9XG4gICAgfSkpO1xuXG4gICAgcmV0dXJuIEpTT04uc3RyaW5naWZ5KHtcbiAgICAgIGxvZzoge1xuICAgICAgICB2ZXJzaW9uOiAnMS4yJyxcbiAgICAgICAgY3JlYXRvcjoge1xuICAgICAgICAgIG5hbWU6ICdIZWFsdGhjYXJlIEFQSSBFeHBsb3JlcicsXG4gICAgICAgICAgdmVyc2lvbjogJzEuMCdcbiAgICAgICAgfSxcbiAgICAgICAgZW50cmllczogaGFyRW50cmllc1xuICAgICAgfVxuICAgIH0sIG51bGwsIDIpO1xuICB9XG5cbiAgcHVibGljIGltcG9ydEhpc3RvcnkoZGF0YTogc3RyaW5nKTogeyBpbXBvcnRlZDogbnVtYmVyOyBlcnJvcnM6IHN0cmluZ1tdIH0ge1xuICAgIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcbiAgICBsZXQgaW1wb3J0ZWQgPSAwO1xuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHBhcnNlZCA9IEpTT04ucGFyc2UoZGF0YSk7XG4gICAgICBcbiAgICAgIGlmIChwYXJzZWQuZW50cmllcyAmJiBBcnJheS5pc0FycmF5KHBhcnNlZC5lbnRyaWVzKSkge1xuICAgICAgICBmb3IgKGNvbnN0IGVudHJ5IG9mIHBhcnNlZC5lbnRyaWVzKSB7XG4gICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIC8vIFZhbGlkYXRlIHJlcXVpcmVkIGZpZWxkc1xuICAgICAgICAgICAgaWYgKCFlbnRyeS5tZXRob2QgfHwgIWVudHJ5LnVybCB8fCAhZW50cnkuZW5kcG9pbnQpIHtcbiAgICAgICAgICAgICAgZXJyb3JzLnB1c2goYEludmFsaWQgZW50cnk6IG1pc3NpbmcgcmVxdWlyZWQgZmllbGRzYCk7XG4gICAgICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICBjb25zdCBpZCA9IHRoaXMuYWRkUmVxdWVzdCh7XG4gICAgICAgICAgICAgIG1ldGhvZDogZW50cnkubWV0aG9kLFxuICAgICAgICAgICAgICB1cmw6IGVudHJ5LnVybCxcbiAgICAgICAgICAgICAgZW5kcG9pbnQ6IGVudHJ5LmVuZHBvaW50LFxuICAgICAgICAgICAgICBoZWFkZXJzOiBlbnRyeS5oZWFkZXJzIHx8IHt9LFxuICAgICAgICAgICAgICBib2R5OiBlbnRyeS5ib2R5LFxuICAgICAgICAgICAgICByZXNwb25zZTogZW50cnkucmVzcG9uc2UsXG4gICAgICAgICAgICAgIGVycm9yOiBlbnRyeS5lcnJvcixcbiAgICAgICAgICAgICAgZW52aXJvbm1lbnQ6IGVudHJ5LmVudmlyb25tZW50IHx8ICdsb2NhbCcsXG4gICAgICAgICAgICAgIGZ1bmN0aW9uTmFtZTogZW50cnkuZnVuY3Rpb25OYW1lLFxuICAgICAgICAgICAgICB0YWdzOiBlbnRyeS50YWdzIHx8IFtdLFxuICAgICAgICAgICAgICBub3RlczogZW50cnkubm90ZXNcbiAgICAgICAgICAgIH0pO1xuXG4gICAgICAgICAgICBpZiAoaWQpIHtcbiAgICAgICAgICAgICAgaW1wb3J0ZWQrKztcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgICAgZXJyb3JzLnB1c2goYEZhaWxlZCB0byBpbXBvcnQgZW50cnk6ICR7ZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiAnVW5rbm93biBlcnJvcid9YCk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIEltcG9ydCBjb2xsZWN0aW9ucyBpZiBwcmVzZW50XG4gICAgICBpZiAocGFyc2VkLmNvbGxlY3Rpb25zICYmIEFycmF5LmlzQXJyYXkocGFyc2VkLmNvbGxlY3Rpb25zKSkge1xuICAgICAgICBmb3IgKGNvbnN0IGNvbGxlY3Rpb24gb2YgcGFyc2VkLmNvbGxlY3Rpb25zKSB7XG4gICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIHRoaXMuY3JlYXRlQ29sbGVjdGlvbihcbiAgICAgICAgICAgICAgY29sbGVjdGlvbi5uYW1lLFxuICAgICAgICAgICAgICBjb2xsZWN0aW9uLmRlc2NyaXB0aW9uLFxuICAgICAgICAgICAgICBjb2xsZWN0aW9uLnJlcXVlc3RzXG4gICAgICAgICAgICApO1xuICAgICAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgICAgICBlcnJvcnMucHVzaChgRmFpbGVkIHRvIGltcG9ydCBjb2xsZWN0aW9uOiAke2Vycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogJ1Vua25vd24gZXJyb3InfWApO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBlcnJvcnMucHVzaChgRmFpbGVkIHRvIHBhcnNlIGltcG9ydCBkYXRhOiAke2Vycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogJ1Vua25vd24gZXJyb3InfWApO1xuICAgIH1cblxuICAgIHJldHVybiB7IGltcG9ydGVkLCBlcnJvcnMgfTtcbiAgfVxuXG4gIHByaXZhdGUgZ2VuZXJhdGVJZCgpOiBzdHJpbmcge1xuICAgIHJldHVybiBgcmVxXyR7RGF0ZS5ub3coKX1fJHtNYXRoLnJhbmRvbSgpLnRvU3RyaW5nKDM2KS5zdWJzdHIoMiwgOSl9YDtcbiAgfVxuXG4gIHByaXZhdGUgdHJpbUhpc3RvcnkoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuaGlzdG9yeS5zaXplID4gdGhpcy5tYXhIaXN0b3J5U2l6ZSkge1xuICAgICAgY29uc3QgZW50cmllcyA9IEFycmF5LmZyb20odGhpcy5oaXN0b3J5LmVudHJpZXMoKSlcbiAgICAgICAgLnNvcnQoKFssIGFdLCBbLCBiXSkgPT4gYS50aW1lc3RhbXAuZ2V0VGltZSgpIC0gYi50aW1lc3RhbXAuZ2V0VGltZSgpKTtcbiAgICAgIFxuICAgICAgY29uc3QgdG9SZW1vdmUgPSBlbnRyaWVzLnNsaWNlKDAsIHRoaXMuaGlzdG9yeS5zaXplIC0gdGhpcy5tYXhIaXN0b3J5U2l6ZSk7XG4gICAgICB0b1JlbW92ZS5mb3JFYWNoKChbaWRdKSA9PiB7XG4gICAgICAgIHRoaXMuaGlzdG9yeS5kZWxldGUoaWQpO1xuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzdGFydENsZWFudXBJbnRlcnZhbCgpOiB2b2lkIHtcbiAgICBzZXRJbnRlcnZhbCgoKSA9PiB7XG4gICAgICB0aGlzLmNsZWFudXBPbGRFbnRyaWVzKCk7XG4gICAgfSwgNjAgKiA2MCAqIDEwMDApOyAvLyBSdW4gZXZlcnkgaG91clxuICB9XG5cbiAgcHJpdmF0ZSBjbGVhbnVwT2xkRW50cmllcygpOiB2b2lkIHtcbiAgICBjb25zdCBjdXRvZmZUaW1lID0gbmV3IERhdGUoRGF0ZS5ub3coKSAtIHRoaXMubWF4QWdlKTtcbiAgICBjb25zdCB0b1JlbW92ZTogc3RyaW5nW10gPSBbXTtcblxuICAgIHRoaXMuaGlzdG9yeS5mb3JFYWNoKChlbnRyeSwgaWQpID0+IHtcbiAgICAgIGlmIChlbnRyeS50aW1lc3RhbXAgPCBjdXRvZmZUaW1lKSB7XG4gICAgICAgIHRvUmVtb3ZlLnB1c2goaWQpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdG9SZW1vdmUuZm9yRWFjaChpZCA9PiB7XG4gICAgICB0aGlzLmhpc3RvcnkuZGVsZXRlKGlkKTtcbiAgICAgIFxuICAgICAgLy8gUmVtb3ZlIGZyb20gY29sbGVjdGlvbnNcbiAgICAgIHRoaXMuY29sbGVjdGlvbnMuZm9yRWFjaChjb2xsZWN0aW9uID0+IHtcbiAgICAgICAgY29uc3QgaW5kZXggPSBjb2xsZWN0aW9uLnJlcXVlc3RzLmluZGV4T2YoaWQpO1xuICAgICAgICBpZiAoaW5kZXggPiAtMSkge1xuICAgICAgICAgIGNvbGxlY3Rpb24ucmVxdWVzdHMuc3BsaWNlKGluZGV4LCAxKTtcbiAgICAgICAgICBjb2xsZWN0aW9uLnVwZGF0ZWRBdCA9IG5ldyBEYXRlKCk7XG4gICAgICAgIH1cbiAgICAgIH0pO1xuICAgIH0pO1xuXG4gICAgaWYgKHRvUmVtb3ZlLmxlbmd0aCA+IDApIHtcbiAgICAgIGNvbnNvbGUubG9nKGBDbGVhbmVkIHVwICR7dG9SZW1vdmUubGVuZ3RofSBvbGQgcmVxdWVzdCBoaXN0b3J5IGVudHJpZXNgKTtcbiAgICAgIHRoaXMuZW1pdCgnaGlzdG9yeUNsZWFudXAnLCB7IHJlbW92ZWRDb3VudDogdG9SZW1vdmUubGVuZ3RoIH0pO1xuICAgIH1cbiAgfVxufSJdfQ==