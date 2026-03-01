/**
 * Log Streaming Service
 * Provides real-time log streaming and aggregation capabilities
 */
import { EventEmitter } from 'events';
import { WebSocket } from 'ws';
interface LogStreamConfig {
    port: number;
    maxConnections: number;
    bufferSize: number;
    logSources: LogSource[];
    filters: LogFilter[];
}
interface LogSource {
    name: string;
    type: 'file' | 'command' | 'docker';
    source: string;
    parser?: 'json' | 'text' | 'docker-compose';
    enabled: boolean;
}
interface LogFilter {
    name: string;
    pattern: RegExp;
    level?: 'debug' | 'info' | 'warn' | 'error';
    service?: string;
    enabled: boolean;
}
interface LogMessage {
    timestamp: Date;
    source: string;
    level: 'debug' | 'info' | 'warn' | 'error';
    service: string;
    message: string;
    metadata?: any;
    raw?: string;
}
interface StreamClient {
    id: string;
    ws: WebSocket;
    filters: string[];
    services: string[];
    levels: string[];
    connected: Date;
}
export declare class LogStreamingService extends EventEmitter {
    private config;
    private wsServer?;
    private clients;
    private logBuffer;
    private watchers;
    private isRunning;
    constructor(config?: Partial<LogStreamConfig>);
    /**
     * Start the log streaming service
     */
    start(): Promise<void>;
    /**
     * Stop the log streaming service
     */
    stop(): Promise<void>;
    /**
     * Setup WebSocket server
     */
    private setupWebSocketServer;
    /**
     * Handle client messages
     */
    private handleClientMessage;
    /**
     * Start all log sources
     */
    private startLogSources;
    /**
     * Start individual log source
     */
    private startLogSource;
    /**
     * Start file watcher
     */
    private startFileWatcher;
    /**
     * Start command watcher
     */
    private startCommandWatcher;
    /**
     * Start Docker watcher
     */
    private startDockerWatcher;
    /**
     * Read file changes
     */
    private readFileChanges;
    /**
     * Parse log line based on source parser
     */
    private parseLogLine;
    /**
     * Parse text log line
     */
    private parseTextLine;
    /**
     * Parse Docker Compose log line
     */
    private parseDockerComposeLine;
    /**
     * Add log message to buffer and broadcast
     */
    private addLogMessage;
    /**
     * Check if log message passes filters
     */
    private passesFilters;
    /**
     * Broadcast log message to all clients
     */
    private broadcastLogMessage;
    /**
     * Send log message to specific client
     */
    private sendLogToClient;
    /**
     * Send message to client
     */
    private sendToClient;
    /**
     * Generate unique client ID
     */
    private generateClientId;
    /**
     * Get service statistics
     */
    getStats(): any;
    /**
     * Add log source dynamically
     */
    addLogSource(source: LogSource): void;
    /**
     * Remove log source
     */
    removeLogSource(sourceName: string): void;
}
export { LogStreamingService, LogStreamConfig, LogSource, LogFilter, LogMessage, StreamClient };
