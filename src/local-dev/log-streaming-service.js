"use strict";
/**
 * Log Streaming Service
 * Provides real-time log streaming and aggregation capabilities
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.LogStreamingService = void 0;
const events_1 = require("events");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const child_process_1 = require("child_process");
const ws_1 = require("ws");
const logger_1 = require("../../shared/logger");
const logger = (0, logger_1.createLogger)('log-streaming-service');
class LogStreamingService extends events_1.EventEmitter {
    constructor(config) {
        super();
        this.clients = new Map();
        this.logBuffer = [];
        this.watchers = new Map();
        this.isRunning = false;
        this.config = {
            port: 8082,
            maxConnections: 50,
            bufferSize: 1000,
            logSources: [
                {
                    name: 'application-logs',
                    type: 'file',
                    source: path.join(__dirname, '../../logs/*.log'),
                    parser: 'text',
                    enabled: true
                },
                {
                    name: 'docker-compose',
                    type: 'command',
                    source: 'docker-compose -f docker-compose.local.yml logs -f --no-color',
                    parser: 'docker-compose',
                    enabled: true
                },
                {
                    name: 'sam-local',
                    type: 'command',
                    source: 'sam local start-api --log-file /tmp/sam-local.log',
                    parser: 'text',
                    enabled: false // Only enable when SAM is running
                }
            ],
            filters: [
                {
                    name: 'error-filter',
                    pattern: /error|exception|fail/i,
                    level: 'error',
                    enabled: true
                },
                {
                    name: 'warning-filter',
                    pattern: /warn|warning/i,
                    level: 'warn',
                    enabled: true
                }
            ],
            ...config
        };
    }
    /**
     * Start the log streaming service
     */
    async start() {
        if (this.isRunning) {
            logger.warn('Log streaming service is already running');
            return;
        }
        logger.info('Starting log streaming service', {
            port: this.config.port,
            sources: this.config.logSources.length
        });
        // Start WebSocket server
        this.wsServer = new ws_1.WebSocketServer({
            port: this.config.port,
            maxPayload: 1024 * 1024 // 1MB max message size
        });
        this.setupWebSocketServer();
        // Start log sources
        await this.startLogSources();
        this.isRunning = true;
        console.log(`📡 Log streaming service started on port ${this.config.port}`);
        console.log(`   WebSocket URL: ws://localhost:${this.config.port}`);
        console.log(`   Active sources: ${this.config.logSources.filter(s => s.enabled).length}`);
        this.emit('started');
    }
    /**
     * Stop the log streaming service
     */
    async stop() {
        if (!this.isRunning) {
            return;
        }
        logger.info('Stopping log streaming service');
        this.isRunning = false;
        // Close WebSocket server
        if (this.wsServer) {
            this.wsServer.close();
            this.wsServer = undefined;
        }
        // Stop all watchers
        for (const [name, watcher] of this.watchers) {
            try {
                if ('kill' in watcher) {
                    watcher.kill('SIGTERM');
                }
                else {
                    watcher.close();
                }
            }
            catch (error) {
                logger.warn(`Failed to stop watcher: ${name}`, {}, error);
            }
        }
        this.watchers.clear();
        this.clients.clear();
        console.log('📡 Log streaming service stopped');
        this.emit('stopped');
    }
    /**
     * Setup WebSocket server
     */
    setupWebSocketServer() {
        if (!this.wsServer)
            return;
        this.wsServer.on('connection', (ws, request) => {
            const clientId = this.generateClientId();
            const client = {
                id: clientId,
                ws,
                filters: [],
                services: [],
                levels: [],
                connected: new Date()
            };
            this.clients.set(clientId, client);
            logger.info('Client connected', {
                clientId,
                clientCount: this.clients.size,
                remoteAddress: request.socket.remoteAddress
            });
            // Send welcome message
            this.sendToClient(client, {
                type: 'welcome',
                clientId,
                timestamp: new Date(),
                message: 'Connected to log streaming service',
                sources: this.config.logSources.filter(s => s.enabled).map(s => s.name),
                bufferSize: this.logBuffer.length
            });
            // Send recent logs from buffer
            this.logBuffer.slice(-100).forEach(logMessage => {
                this.sendLogToClient(client, logMessage);
            });
            // Handle client messages
            ws.on('message', (data) => {
                try {
                    const message = JSON.parse(data.toString());
                    this.handleClientMessage(client, message);
                }
                catch (error) {
                    logger.warn('Invalid message from client', { clientId }, error);
                }
            });
            // Handle client disconnect
            ws.on('close', () => {
                this.clients.delete(clientId);
                logger.info('Client disconnected', {
                    clientId,
                    clientCount: this.clients.size
                });
            });
            ws.on('error', (error) => {
                logger.error('WebSocket error', { clientId }, error);
                this.clients.delete(clientId);
            });
        });
        this.wsServer.on('error', (error) => {
            logger.error('WebSocket server error', {}, error);
        });
    }
    /**
     * Handle client messages
     */
    handleClientMessage(client, message) {
        switch (message.type) {
            case 'subscribe':
                if (message.filters)
                    client.filters = message.filters;
                if (message.services)
                    client.services = message.services;
                if (message.levels)
                    client.levels = message.levels;
                this.sendToClient(client, {
                    type: 'subscribed',
                    filters: client.filters,
                    services: client.services,
                    levels: client.levels
                });
                break;
            case 'unsubscribe':
                client.filters = [];
                client.services = [];
                client.levels = [];
                this.sendToClient(client, {
                    type: 'unsubscribed'
                });
                break;
            case 'ping':
                this.sendToClient(client, {
                    type: 'pong',
                    timestamp: new Date()
                });
                break;
            case 'get-sources':
                this.sendToClient(client, {
                    type: 'sources',
                    sources: this.config.logSources.map(s => ({
                        name: s.name,
                        type: s.type,
                        enabled: s.enabled
                    }))
                });
                break;
            default:
                logger.warn('Unknown message type from client', {
                    clientId: client.id,
                    messageType: message.type
                });
        }
    }
    /**
     * Start all log sources
     */
    async startLogSources() {
        for (const source of this.config.logSources) {
            if (!source.enabled) {
                continue;
            }
            try {
                await this.startLogSource(source);
                logger.info(`Started log source: ${source.name}`, {
                    type: source.type,
                    source: source.source
                });
            }
            catch (error) {
                logger.error(`Failed to start log source: ${source.name}`, {}, error);
            }
        }
    }
    /**
     * Start individual log source
     */
    async startLogSource(source) {
        switch (source.type) {
            case 'file':
                await this.startFileWatcher(source);
                break;
            case 'command':
                await this.startCommandWatcher(source);
                break;
            case 'docker':
                await this.startDockerWatcher(source);
                break;
            default:
                throw new Error(`Unknown log source type: ${source.type}`);
        }
    }
    /**
     * Start file watcher
     */
    async startFileWatcher(source) {
        const logDir = path.dirname(source.source);
        const pattern = path.basename(source.source);
        if (!fs.existsSync(logDir)) {
            fs.mkdirSync(logDir, { recursive: true });
        }
        const watcher = fs.watch(logDir, (eventType, filename) => {
            if (filename && filename.match(pattern.replace('*', '.*'))) {
                const filePath = path.join(logDir, filename);
                if (eventType === 'change' && fs.existsSync(filePath)) {
                    this.readFileChanges(filePath, source);
                }
            }
        });
        // Read existing files
        const files = fs.readdirSync(logDir).filter(file => file.match(pattern.replace('*', '.*')));
        for (const file of files) {
            const filePath = path.join(logDir, file);
            this.readFileChanges(filePath, source);
        }
        this.watchers.set(source.name, watcher);
    }
    /**
     * Start command watcher
     */
    async startCommandWatcher(source) {
        var _a, _b;
        const [command, ...args] = source.source.split(' ');
        const process = (0, child_process_1.spawn)(command, args, {
            stdio: ['pipe', 'pipe', 'pipe']
        });
        (_a = process.stdout) === null || _a === void 0 ? void 0 : _a.on('data', (data) => {
            const lines = data.toString().split('\n').filter(line => line.trim());
            for (const line of lines) {
                const logMessage = this.parseLogLine(line, source);
                if (logMessage) {
                    this.addLogMessage(logMessage);
                }
            }
        });
        (_b = process.stderr) === null || _b === void 0 ? void 0 : _b.on('data', (data) => {
            const lines = data.toString().split('\n').filter(line => line.trim());
            for (const line of lines) {
                const logMessage = this.parseLogLine(line, source, 'error');
                if (logMessage) {
                    this.addLogMessage(logMessage);
                }
            }
        });
        process.on('error', (error) => {
            logger.error(`Command watcher error: ${source.name}`, {}, error);
        });
        process.on('exit', (code, signal) => {
            logger.warn(`Command watcher exited: ${source.name}`, { code, signal });
            // Restart after delay if service is still running
            if (this.isRunning) {
                setTimeout(() => {
                    this.startCommandWatcher(source).catch(error => {
                        logger.error(`Failed to restart command watcher: ${source.name}`, {}, error);
                    });
                }, 5000);
            }
        });
        this.watchers.set(source.name, process);
    }
    /**
     * Start Docker watcher
     */
    async startDockerWatcher(source) {
        // Docker logs are handled by command watcher for now
        // This could be extended to use Docker API directly
        await this.startCommandWatcher({
            ...source,
            type: 'command',
            source: `docker logs -f ${source.source}`
        });
    }
    /**
     * Read file changes
     */
    readFileChanges(filePath, source) {
        try {
            const content = fs.readFileSync(filePath, 'utf8');
            const lines = content.split('\n').filter(line => line.trim());
            // Only process new lines (this is simplified - in production you'd track file position)
            const recentLines = lines.slice(-10);
            for (const line of recentLines) {
                const logMessage = this.parseLogLine(line, source);
                if (logMessage) {
                    this.addLogMessage(logMessage);
                }
            }
        }
        catch (error) {
            logger.error(`Failed to read file changes: ${filePath}`, {}, error);
        }
    }
    /**
     * Parse log line based on source parser
     */
    parseLogLine(line, source, defaultLevel = 'info') {
        if (!line.trim()) {
            return null;
        }
        let logMessage;
        switch (source.parser) {
            case 'json':
                try {
                    const parsed = JSON.parse(line);
                    logMessage = {
                        timestamp: new Date(parsed.timestamp || Date.now()),
                        source: source.name,
                        level: parsed.level || defaultLevel,
                        service: parsed.service || source.name,
                        message: parsed.message || line,
                        metadata: parsed.metadata,
                        raw: line
                    };
                }
                catch (error) {
                    // Fallback to text parsing
                    logMessage = this.parseTextLine(line, source, defaultLevel);
                }
                break;
            case 'docker-compose':
                logMessage = this.parseDockerComposeLine(line, source);
                break;
            case 'text':
            default:
                logMessage = this.parseTextLine(line, source, defaultLevel);
                break;
        }
        return logMessage;
    }
    /**
     * Parse text log line
     */
    parseTextLine(line, source, defaultLevel) {
        // Try to extract timestamp, level, and message
        const timestampMatch = line.match(/^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})?)/);
        const levelMatch = line.match(/\[(DEBUG|INFO|WARN|ERROR)\]/i);
        const timestamp = timestampMatch ? new Date(timestampMatch[1]) : new Date();
        const level = levelMatch ? levelMatch[1].toLowerCase() : defaultLevel;
        // Extract service name from log line or use source name
        const serviceMatch = line.match(/\[([^\]]+)\]/);
        const service = serviceMatch ? serviceMatch[1] : source.name;
        return {
            timestamp,
            source: source.name,
            level: level,
            service,
            message: line,
            raw: line
        };
    }
    /**
     * Parse Docker Compose log line
     */
    parseDockerComposeLine(line, source) {
        // Docker Compose format: service_name | log message
        const match = line.match(/^([^|]+)\s*\|\s*(.+)$/);
        if (match) {
            const serviceName = match[1].trim();
            const message = match[2].trim();
            // Try to extract level from message
            const levelMatch = message.match(/\b(DEBUG|INFO|WARN|ERROR)\b/i);
            const level = levelMatch ? levelMatch[1].toLowerCase() : 'info';
            return {
                timestamp: new Date(),
                source: source.name,
                level: level,
                service: serviceName,
                message,
                raw: line
            };
        }
        return {
            timestamp: new Date(),
            source: source.name,
            level: 'info',
            service: source.name,
            message: line,
            raw: line
        };
    }
    /**
     * Add log message to buffer and broadcast
     */
    addLogMessage(logMessage) {
        // Add to buffer
        this.logBuffer.push(logMessage);
        // Keep buffer size manageable
        if (this.logBuffer.length > this.config.bufferSize) {
            this.logBuffer.splice(0, this.logBuffer.length - this.config.bufferSize);
        }
        // Apply filters
        if (!this.passesFilters(logMessage)) {
            return;
        }
        // Broadcast to clients
        this.broadcastLogMessage(logMessage);
        this.emit('log', logMessage);
    }
    /**
     * Check if log message passes filters
     */
    passesFilters(logMessage) {
        for (const filter of this.config.filters) {
            if (!filter.enabled) {
                continue;
            }
            if (filter.level && logMessage.level !== filter.level) {
                continue;
            }
            if (filter.service && logMessage.service !== filter.service) {
                continue;
            }
            if (!filter.pattern.test(logMessage.message)) {
                continue;
            }
            return true;
        }
        return this.config.filters.length === 0; // Pass if no filters
    }
    /**
     * Broadcast log message to all clients
     */
    broadcastLogMessage(logMessage) {
        for (const client of this.clients.values()) {
            this.sendLogToClient(client, logMessage);
        }
    }
    /**
     * Send log message to specific client
     */
    sendLogToClient(client, logMessage) {
        // Check client filters
        if (client.services.length > 0 && !client.services.includes(logMessage.service)) {
            return;
        }
        if (client.levels.length > 0 && !client.levels.includes(logMessage.level)) {
            return;
        }
        if (client.filters.length > 0) {
            const passesClientFilters = client.filters.some(filterName => {
                const filter = this.config.filters.find(f => f.name === filterName);
                return filter && filter.pattern.test(logMessage.message);
            });
            if (!passesClientFilters) {
                return;
            }
        }
        this.sendToClient(client, {
            type: 'log',
            ...logMessage
        });
    }
    /**
     * Send message to client
     */
    sendToClient(client, message) {
        if (client.ws.readyState === ws_1.WebSocket.OPEN) {
            try {
                client.ws.send(JSON.stringify(message));
            }
            catch (error) {
                logger.error('Failed to send message to client', { clientId: client.id }, error);
            }
        }
    }
    /**
     * Generate unique client ID
     */
    generateClientId() {
        return `client-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }
    /**
     * Get service statistics
     */
    getStats() {
        return {
            isRunning: this.isRunning,
            port: this.config.port,
            clientCount: this.clients.size,
            logBufferSize: this.logBuffer.length,
            activeWatchers: this.watchers.size,
            logSources: this.config.logSources.map(s => ({
                name: s.name,
                type: s.type,
                enabled: s.enabled
            }))
        };
    }
    /**
     * Add log source dynamically
     */
    addLogSource(source) {
        this.config.logSources.push(source);
        if (source.enabled && this.isRunning) {
            this.startLogSource(source).catch(error => {
                logger.error(`Failed to start new log source: ${source.name}`, {}, error);
            });
        }
    }
    /**
     * Remove log source
     */
    removeLogSource(sourceName) {
        const index = this.config.logSources.findIndex(s => s.name === sourceName);
        if (index >= 0) {
            this.config.logSources.splice(index, 1);
            const watcher = this.watchers.get(sourceName);
            if (watcher) {
                try {
                    if ('kill' in watcher) {
                        watcher.kill('SIGTERM');
                    }
                    else {
                        watcher.close();
                    }
                }
                catch (error) {
                    logger.warn(`Failed to stop watcher: ${sourceName}`, {}, error);
                }
                this.watchers.delete(sourceName);
            }
        }
    }
}
exports.LogStreamingService = LogStreamingService;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibG9nLXN0cmVhbWluZy1zZXJ2aWNlLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsibG9nLXN0cmVhbWluZy1zZXJ2aWNlLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7QUFBQTs7O0dBR0c7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUVILG1DQUFzQztBQUN0Qyx1Q0FBeUI7QUFDekIsMkNBQTZCO0FBQzdCLGlEQUFvRDtBQUNwRCwyQkFBZ0Q7QUFDaEQsZ0RBQW1EO0FBRW5ELE1BQU0sTUFBTSxHQUFHLElBQUEscUJBQVksRUFBQyx1QkFBdUIsQ0FBQyxDQUFDO0FBNkNyRCxNQUFhLG1CQUFvQixTQUFRLHFCQUFZO0lBUW5ELFlBQVksTUFBaUM7UUFDM0MsS0FBSyxFQUFFLENBQUM7UUFORixZQUFPLEdBQThCLElBQUksR0FBRyxFQUFFLENBQUM7UUFDL0MsY0FBUyxHQUFpQixFQUFFLENBQUM7UUFDN0IsYUFBUSxHQUE2QyxJQUFJLEdBQUcsRUFBRSxDQUFDO1FBQy9ELGNBQVMsR0FBRyxLQUFLLENBQUM7UUFLeEIsSUFBSSxDQUFDLE1BQU0sR0FBRztZQUNaLElBQUksRUFBRSxJQUFJO1lBQ1YsY0FBYyxFQUFFLEVBQUU7WUFDbEIsVUFBVSxFQUFFLElBQUk7WUFDaEIsVUFBVSxFQUFFO2dCQUNWO29CQUNFLElBQUksRUFBRSxrQkFBa0I7b0JBQ3hCLElBQUksRUFBRSxNQUFNO29CQUNaLE1BQU0sRUFBRSxJQUFJLENBQUMsSUFBSSxDQUFDLFNBQVMsRUFBRSxrQkFBa0IsQ0FBQztvQkFDaEQsTUFBTSxFQUFFLE1BQU07b0JBQ2QsT0FBTyxFQUFFLElBQUk7aUJBQ2Q7Z0JBQ0Q7b0JBQ0UsSUFBSSxFQUFFLGdCQUFnQjtvQkFDdEIsSUFBSSxFQUFFLFNBQVM7b0JBQ2YsTUFBTSxFQUFFLCtEQUErRDtvQkFDdkUsTUFBTSxFQUFFLGdCQUFnQjtvQkFDeEIsT0FBTyxFQUFFLElBQUk7aUJBQ2Q7Z0JBQ0Q7b0JBQ0UsSUFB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QUksQ0FBQyxNQUFNLENBQUMsVUFBVSxDQUFDLE1BQU0sQ0FBQyxLQUFLLEVBQUUsQ0FBQyxDQUFDLENBQUM7WUFFeEMsTUFBTSxPQUFPLEdBQUcsSUFBSSxDQUFDLFFBQVEsQ0FBQyxHQUFHLENBQUMsVUFBVSxDQUFDLENBQUM7WUFDOUMsSUFBSSxPQUFPLEVBQUUsQ0FBQztnQkFDWixJQUFJLENBQUM7b0JBQ0gsSUFBSSxNQUFNLElBQUksT0FBTyxFQUFFLENBQUM7d0JBQ3RCLE9BQU8sQ0FBQyxJQUFJLENBQUMsU0FBUyxDQUFDLENBQUM7b0JBQzFCLENBQUM7eUJBQU0sQ0FBQzt3QkFDTixPQUFPLENBQUMsS0FBSyxFQUFFLENBQUM7b0JBQ2xCLENBQUM7Z0JBQ0gsQ0FBQztnQkFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO29CQUNmLE1BQU0sQ0FBQyxJQUFJLENBQUMsMkJBQTJCLFVBQVUsRUFBRSxFQUFFLEVBQUUsRUFBRSxLQUFjLENBQUMsQ0FBQztnQkFDM0UsQ0FBQztnQkFFRCxJQUFJLENBQUMsUUFBUSxDQUFDLE1BQU0sQ0FBQyxVQUFVLENBQUMsQ0FBQztZQUNuQyxDQUFDO1FBQ0gsQ0FBQztJQUNILENBQUM7Q0FDRjtBQXZxQkQsa0RBdXFCQyIsInNvdXJjZXNDb250ZW50IjpbIi8qKlxuICogTG9nIFN0cmVhbWluZyBTZXJ2aWNlXG4gKiBQcm92aWRlcyByZWFsLXRpbWUgbG9nIHN0cmVhbWluZyBhbmQgYWdncmVnYXRpb24gY2FwYWJpbGl0aWVzXG4gKi9cblxuaW1wb3J0IHsgRXZlbnRFbWl0dGVyIH0gZnJvbSAnZXZlbnRzJztcbmltcG9ydCAqIGFzIGZzIGZyb20gJ2ZzJztcbmltcG9ydCAqIGFzIHBhdGggZnJvbSAncGF0aCc7XG5pbXBvcnQgeyBzcGF3biwgQ2hpbGRQcm9jZXNzIH0gZnJvbSAnY2hpbGRfcHJvY2Vzcyc7XG5pbXBvcnQgeyBXZWJTb2NrZXRTZXJ2ZXIsIFdlYlNvY2tldCB9IGZyb20gJ3dzJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uLy4uL3NoYXJlZC9sb2dnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ2xvZy1zdHJlYW1pbmctc2VydmljZScpO1xuXG5pbnRlcmZhY2UgTG9nU3RyZWFtQ29uZmlnIHtcbiAgcG9ydDogbnVtYmVyO1xuICBtYXhDb25uZWN0aW9uczogbnVtYmVyO1xuICBidWZmZXJTaXplOiBudW1iZXI7XG4gIGxvZ1NvdXJjZXM6IExvZ1NvdXJjZVtdO1xuICBmaWx0ZXJzOiBMb2dGaWx0ZXJbXTtcbn1cblxuaW50ZXJmYWNlIExvZ1NvdXJjZSB7XG4gIG5hbWU6IHN0cmluZztcbiAgdHlwZTogJ2ZpbGUnIHwgJ2NvbW1hbmQnIHwgJ2RvY2tlcic7XG4gIHNvdXJjZTogc3RyaW5nO1xuICBwYXJzZXI/OiAnanNvbicgfCAndGV4dCcgfCAnZG9ja2VyLWNvbXBvc2UnO1xuICBlbmFibGVkOiBib29sZWFuO1xufVxuXG5pbnRlcmZhY2UgTG9nRmlsdGVyIHtcbiAgbmFtZTogc3RyaW5nO1xuICBwYXR0ZXJuOiBSZWdFeHA7XG4gIGxldmVsPzogJ2RlYnVnJyB8ICdpbmZvJyB8ICd3YXJuJyB8ICdlcnJvcic7XG4gIHNlcnZpY2U/OiBzdHJpbmc7XG4gIGVuYWJsZWQ6IGJvb2xlYW47XG59XG5cbmludGVyZmFjZSBMb2dNZXNzYWdlIHtcbiAgdGltZXN0YW1wOiBEYXRlO1xuICBzb3VyY2U6IHN0cmluZztcbiAgbGV2ZWw6ICdkZWJ1ZycgfCAnaW5mbycgfCAnd2FybicgfCAnZXJyb3InO1xuICBzZXJ2aWNlOiBzdHJpbmc7XG4gIG1lc3NhZ2U6IHN0cmluZztcbiAgbWV0YWRhdGE/OiBhbnk7XG4gIHJhdz86IHN0cmluZztcbn1cblxuaW50ZXJmYWNlIFN0cmVhbUNsaWVudCB7XG4gIGlkOiBzdHJpbmc7XG4gIHdzOiBXZWJTb2NrZXQ7XG4gIGZpbHRlcnM6IHN0cmluZ1tdO1xuICBzZXJ2aWNlczogc3RyaW5nW107XG4gIGxldmVsczogc3RyaW5nW107XG4gIGNvbm5lY3RlZDogRGF0ZTtcbn1cblxuZXhwb3J0IGNsYXNzIExvZ1N0cmVhbWluZ1NlcnZpY2UgZXh0ZW5kcyBFdmVudEVtaXR0ZXIge1xuICBwcml2YXRlIGNvbmZpZzogTG9nU3RyZWFtQ29uZmlnO1xuICBwcml2YXRlIHdzU2VydmVyPzogV2ViU29ja2V0U2VydmVyO1xuICBwcml2YXRlIGNsaWVudHM6IE1hcDxzdHJpbmcsIFN0cmVhbUNsaWVudD4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgbG9nQnVmZmVyOiBMb2dNZXNzYWdlW10gPSBbXTtcbiAgcHJpdmF0ZSB3YXRjaGVyczogTWFwPHN0cmluZywgQ2hpbGRQcm9jZXNzIHwgZnMuRlNXYXRjaGVyPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBpc1J1bm5pbmcgPSBmYWxzZTtcblxuICBjb25zdHJ1Y3Rvcihjb25maWc/OiBQYXJ0aWFsPExvZ1N0cmVhbUNvbmZpZz4pIHtcbiAgICBzdXBlcigpO1xuXG4gICAgdGhpcy5jb25maWcgPSB7XG4gICAgICBwb3J0OiA4MDgyLFxuICAgICAgbWF4Q29ubmVjdGlvbnM6IDUwLFxuICAgICAgYnVmZmVyU2l6ZTogMTAwMCxcbiAgICAgIGxvZ1NvdXJjZXM6IFtcbiAgICAgICAge1xuICAgICAgICAgIG5hbWU6ICdhcHBsaWNhdGlvbi1sb2dzJyxcbiAgICAgICAgICB0eXBlOiAnZmlsZScsXG4gICAgICAgICAgc291cmNlOiBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4vbG9ncy8qLmxvZycpLFxuICAgICAgICAgIHBhcnNlcjogJ3RleHQnLFxuICAgICAgICAgIGVuYWJsZWQ6IHRydWVcbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIG5hbWU6ICdkb2NrZXItY29tcG9zZScsXG4gICAgICAgICAgdHlwZTogJ2NvbW1hbmQnLFxuICAgICAgICAgIHNvdXJjZTogJ2RvY2tlci1jb21wb3NlIC1mIGRvY2tlci1jb21wb3NlLmxvY2FsLnltbCBsb2dzIC1mIC0tbm8tY29sb3InLFxuICAgICAgICAgIHBhcnNlcjogJ2RvY2tlci1jb21wb3NlJyxcbiAgICAgICAgICBlbmFibGVkOiB0cnVlXG4gICAgICAgIH0sXG4gICAgICAgIHtcbiAgICAgICAgICBuYW1lOiAnc2FtLWxvY2FsJyxcbiAgICAgICAgICB0eXBlOiAnY29tbWFuZCcsXG4gICAgICAgICAgc291cmNlOiAnc2FtIGxvY2FsIHN0YXJ0LWFwaSAtLWxvZy1maWxlIC90bXAvc2FtLWxvY2FsLmxvZycsXG4gICAgICAgICAgcGFyc2VyOiAndGV4dCcsXG4gICAgICAgICAgZW5hYmxlZDogZmFsc2UgLy8gT25seSBlbmFibGUgd2hlbiBTQU0gaXMgcnVubmluZ1xuICAgICAgICB9XG4gICAgICBdLFxuICAgICAgZmlsdGVyczogW1xuICAgICAgICB7XG4gICAgICAgICAgbmFtZTogJ2Vycm9yLWZpbHRlcicsXG4gICAgICAgICAgcGF0dGVybjogL2Vycm9yfGV4Y2VwdGlvbnxmYWlsL2ksXG4gICAgICAgICAgbGV2ZWw6ICdlcnJvcicsXG4gICAgICAgICAgZW5hYmxlZDogdHJ1ZVxuICAgICAgICB9LFxuICAgICAgICB7XG4gICAgICAgICAgbmFtZTogJ3dhcm5pbmctZmlsdGVyJyxcbiAgICAgICAgICBwYXR0ZXJuOiAvd2Fybnx3YXJuaW5nL2ksXG4gICAgICAgICAgbGV2ZWw6ICd3YXJuJyxcbiAgICAgICAgICBlbmFibGVkOiB0cnVlXG4gICAgICAgIH1cbiAgICAgIF0sXG4gICAgICAuLi5jb25maWdcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0IHRoZSBsb2cgc3RyZWFtaW5nIHNlcnZpY2VcbiAgICovXG4gIGFzeW5jIHN0YXJ0KCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGlmICh0aGlzLmlzUnVubmluZykge1xuICAgICAgbG9nZ2VyLndhcm4oJ0xvZyBzdHJlYW1pbmcgc2VydmljZSBpcyBhbHJlYWR5IHJ1bm5pbmcnKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsb2dnZXIuaW5mbygnU3RhcnRpbmcgbG9nIHN0cmVhbWluZyBzZXJ2aWNlJywge1xuICAgICAgcG9ydDogdGhpcy5jb25maWcucG9ydCxcbiAgICAgIHNvdXJjZXM6IHRoaXMuY29uZmlnLmxvZ1NvdXJjZXMubGVuZ3RoXG4gICAgfSk7XG5cbiAgICAvLyBTdGFydCBXZWJTb2NrZXQgc2VydmVyXG4gICAgdGhpcy53c1NlcnZlciA9IG5ldyBXZWJTb2NrZXRTZXJ2ZXIoe1xuICAgICAgcG9ydDogdGhpcy5jb25maWcucG9ydCxcbiAgICAgIG1heFBheWxvYWQ6IDEwMjQgKiAxMDI0IC8vIDFNQiBtYXggbWVzc2FnZSBzaXplXG4gICAgfSk7XG5cbiAgICB0aGlzLnNldHVwV2ViU29ja2V0U2VydmVyKCk7XG5cbiAgICAvLyBTdGFydCBsb2cgc291cmNlc1xuICAgIGF3YWl0IHRoaXMuc3RhcnRMb2dTb3VyY2VzKCk7XG5cbiAgICB0aGlzLmlzUnVubmluZyA9IHRydWU7XG5cbiAgICBjb25zb2xlLmxvZyhg8J+ToSBMb2cgc3RyZWFtaW5nIHNlcnZpY2Ugc3RhcnRlZCBvbiBwb3J0ICR7dGhpcy5jb25maWcucG9ydH1gKTtcbiAgICBjb25zb2xlLmxvZyhgICAgV2ViU29ja2V0IFVSTDogd3M6Ly9sb2NhbGhvc3Q6JHt0aGlzLmNvbmZpZy5wb3J0fWApO1xuICAgIGNvbnNvbGUubG9nKGAgICBBY3RpdmUgc291cmNlczogJHt0aGlzLmNvbmZpZy5sb2dTb3VyY2VzLmZpbHRlcihzID0+IHMuZW5hYmxlZCkubGVuZ3RofWApO1xuXG4gICAgdGhpcy5lbWl0KCdzdGFydGVkJyk7XG4gIH1cblxuICAvKipcbiAgICogU3RvcCB0aGUgbG9nIHN0cmVhbWluZyBzZXJ2aWNlXG4gICAqL1xuICBhc3luYyBzdG9wKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGlmICghdGhpcy5pc1J1bm5pbmcpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsb2dnZXIuaW5mbygnU3RvcHBpbmcgbG9nIHN0cmVhbWluZyBzZXJ2aWNlJyk7XG5cbiAgICB0aGlzLmlzUnVubmluZyA9IGZhbHNlO1xuXG4gICAgLy8gQ2xvc2UgV2ViU29ja2V0IHNlcnZlclxuICAgIGlmICh0aGlzLndzU2VydmVyKSB7XG4gICAgICB0aGlzLndzU2VydmVyLmNsb3NlKCk7XG4gICAgICB0aGlzLndzU2VydmVyID0gdW5kZWZpbmVkO1xuICAgIH1cblxuICAgIC8vIFN0b3AgYWxsIHdhdGNoZXJzXG4gICAgZm9yIChjb25zdCBbbmFtZSwgd2F0Y2hlcl0gb2YgdGhpcy53YXRjaGVycykge1xuICAgICAgdHJ5IHtcbiAgICAgICAgaWYgKCdraWxsJyBpbiB3YXRjaGVyKSB7XG4gICAgICAgICAgd2F0Y2hlci5raWxsKCdTSUdURVJNJyk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgd2F0Y2hlci5jbG9zZSgpO1xuICAgICAgICB9XG4gICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICBsb2dnZXIud2FybihgRmFpbGVkIHRvIHN0b3Agd2F0Y2hlcjogJHtuYW1lfWAsIHt9LCBlcnJvciBhcyBFcnJvcik7XG4gICAgICB9XG4gICAgfVxuXG4gICAgdGhpcy53YXRjaGVycy5jbGVhcigpO1xuICAgIHRoaXMuY2xpZW50cy5jbGVhcigpO1xuXG4gICAgY29uc29sZS5sb2coJ/Cfk6EgTG9nIHN0cmVhbWluZyBzZXJ2aWNlIHN0b3BwZWQnKTtcbiAgICB0aGlzLmVtaXQoJ3N0b3BwZWQnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXR1cCBXZWJTb2NrZXQgc2VydmVyXG4gICAqL1xuICBwcml2YXRlIHNldHVwV2ViU29ja2V0U2VydmVyKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy53c1NlcnZlcikgcmV0dXJuO1xuXG4gICAgdGhpcy53c1NlcnZlci5vbignY29ubmVjdGlvbicsICh3cywgcmVxdWVzdCkgPT4ge1xuICAgICAgY29uc3QgY2xpZW50SWQgPSB0aGlzLmdlbmVyYXRlQ2xpZW50SWQoKTtcbiAgICAgIGNvbnN0IGNsaWVudDogU3RyZWFtQ2xpZW50ID0ge1xuICAgICAgICBpZDogY2xpZW50SWQsXG4gICAgICAgIHdzLFxuICAgICAgICBmaWx0ZXJzOiBbXSxcbiAgICAgICAgc2VydmljZXM6IFtdLFxuICAgICAgICBsZXZlbHM6IFtdLFxuICAgICAgICBjb25uZWN0ZWQ6IG5ldyBEYXRlKClcbiAgICAgIH07XG5cbiAgICAgIHRoaXMuY2xpZW50cy5zZXQoY2xpZW50SWQsIGNsaWVudCk7XG5cbiAgICAgIGxvZ2dlci5pbmZvKCdDbGllbnQgY29ubmVjdGVkJywge1xuICAgICAgICBjbGllbnRJZCxcbiAgICAgICAgY2xpZW50Q291bnQ6IHRoaXMuY2xpZW50cy5zaXplLFxuICAgICAgICByZW1vdGVBZGRyZXNzOiByZXF1ZXN0LnNvY2tldC5yZW1vdGVBZGRyZXNzXG4gICAgICB9KTtcblxuICAgICAgLy8gU2VuZCB3ZWxjb21lIG1lc3NhZ2VcbiAgICAgIHRoaXMuc2VuZFRvQ2xpZW50KGNsaWVudCwge1xuICAgICAgICB0eXBlOiAnd2VsY29tZScsXG4gICAgICAgIGNsaWVudElkLFxuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCksXG4gICAgICAgIG1lc3NhZ2U6ICdDb25uZWN0ZWQgdG8gbG9nIHN0cmVhbWluZyBzZXJ2aWNlJyxcbiAgICAgICAgc291cmNlczogdGhpcy5jb25maWcubG9nU291cmNlcy5maWx0ZXIocyA9PiBzLmVuYWJsZWQpLm1hcChzID0+IHMubmFtZSksXG4gICAgICAgIGJ1ZmZlclNpemU6IHRoaXMubG9nQnVmZmVyLmxlbmd0aFxuICAgICAgfSk7XG5cbiAgICAgIC8vIFNlbmQgcmVjZW50IGxvZ3MgZnJvbSBidWZmZXJcbiAgICAgIHRoaXMubG9nQnVmZmVyLnNsaWNlKC0xMDApLmZvckVhY2gobG9nTWVzc2FnZSA9PiB7XG4gICAgICAgIHRoaXMuc2VuZExvZ1RvQ2xpZW50KGNsaWVudCwgbG9nTWVzc2FnZSk7XG4gICAgICB9KTtcblxuICAgICAgLy8gSGFuZGxlIGNsaWVudCBtZXNzYWdlc1xuICAgICAgd3Mub24oJ21lc3NhZ2UnLCAoZGF0YSkgPT4ge1xuICAgICAgICB0cnkge1xuICAgICAgICAgIGNvbnN0IG1lc3NhZ2UgPSBKU09OLnBhcnNlKGRhdGEudG9TdHJpbmcoKSk7XG4gICAgICAgICAgdGhpcy5oYW5kbGVDbGllbnRNZXNzYWdlKGNsaWVudCwgbWVzc2FnZSk7XG4gICAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgICAgbG9nZ2VyLndhcm4oJ0ludmFsaWQgbWVzc2FnZSBmcm9tIGNsaWVudCcsIHsgY2xpZW50SWQgfSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgICAgICB9XG4gICAgICB9KTtcblxuICAgICAgLy8gSGFuZGxlIGNsaWVudCBkaXNjb25uZWN0XG4gICAgICB3cy5vbignY2xvc2UnLCAoKSA9PiB7XG4gICAgICAgIHRoaXMuY2xpZW50cy5kZWxldGUoY2xpZW50SWQpO1xuICAgICAgICBsb2dnZXIuaW5mbygnQ2xpZW50IGRpc2Nvbm5lY3RlZCcsIHtcbiAgICAgICAgICBjbGllbnRJZCxcbiAgICAgICAgICBjbGllbnRDb3VudDogdGhpcy5jbGllbnRzLnNpemVcbiAgICAgICAgfSk7XG4gICAgICB9KTtcblxuICAgICAgd3Mub24oJ2Vycm9yJywgKGVycm9yKSA9PiB7XG4gICAgICAgIGxvZ2dlci5lcnJvcignV2ViU29ja2V0IGVycm9yJywgeyBjbGllbnRJZCB9LCBlcnJvcik7XG4gICAgICAgIHRoaXMuY2xpZW50cy5kZWxldGUoY2xpZW50SWQpO1xuICAgICAgfSk7XG4gICAgfSk7XG5cbiAgICB0aGlzLndzU2VydmVyLm9uKCdlcnJvcicsIChlcnJvcikgPT4ge1xuICAgICAgbG9nZ2VyLmVycm9yKCdXZWJTb2NrZXQgc2VydmVyIGVycm9yJywge30sIGVycm9yKTtcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBIYW5kbGUgY2xpZW50IG1lc3NhZ2VzXG4gICAqL1xuICBwcml2YXRlIGhhbmRsZUNsaWVudE1lc3NhZ2UoY2xpZW50OiBTdHJlYW1DbGllbnQsIG1lc3NhZ2U6IGFueSk6IHZvaWQge1xuICAgIHN3aXRjaCAobWVzc2FnZS50eXBlKSB7XG4gICAgICBjYXNlICdzdWJzY3JpYmUnOlxuICAgICAgICBpZiAobWVzc2FnZS5maWx0ZXJzKSBjbGllbnQuZmlsdGVycyA9IG1lc3NhZ2UuZmlsdGVycztcbiAgICAgICAgaWYgKG1lc3NhZ2Uuc2VydmljZXMpIGNsaWVudC5zZXJ2aWNlcyA9IG1lc3NhZ2Uuc2VydmljZXM7XG4gICAgICAgIGlmIChtZXNzYWdlLmxldmVscykgY2xpZW50LmxldmVscyA9IG1lc3NhZ2UubGV2ZWxzO1xuICAgICAgICBcbiAgICAgICAgdGhpcy5zZW5kVG9DbGllbnQoY2xpZW50LCB7XG4gICAgICAgICAgdHlwZTogJ3N1YnNjcmliZWQnLFxuICAgICAgICAgIGZpbHRlcnM6IGNsaWVudC5maWx0ZXJzLFxuICAgICAgICAgIHNlcnZpY2VzOiBjbGllbnQuc2VydmljZXMsXG4gICAgICAgICAgbGV2ZWxzOiBjbGllbnQubGV2ZWxzXG4gICAgICAgIH0pO1xuICAgICAgICBicmVhaztcblxuICAgICAgY2FzZSAndW5zdWJzY3JpYmUnOlxuICAgICAgICBjbGllbnQuZmlsdGVycyA9IFtdO1xuICAgICAgICBjbGllbnQuc2VydmljZXMgPSBbXTtcbiAgICAgICAgY2xpZW50LmxldmVscyA9IFtdO1xuICAgICAgICBcbiAgICAgICAgdGhpcy5zZW5kVG9DbGllbnQoY2xpZW50LCB7XG4gICAgICAgICAgdHlwZTogJ3Vuc3Vic2NyaWJlZCdcbiAgICAgICAgfSk7XG4gICAgICAgIGJyZWFrO1xuXG4gICAgICBjYXNlICdwaW5nJzpcbiAgICAgICAgdGhpcy5zZW5kVG9DbGllbnQoY2xpZW50LCB7XG4gICAgICAgICAgdHlwZTogJ3BvbmcnLFxuICAgICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKVxuICAgICAgICB9KTtcbiAgICAgICAgYnJlYWs7XG5cbiAgICAgIGNhc2UgJ2dldC1zb3VyY2VzJzpcbiAgICAgICAgdGhpcy5zZW5kVG9DbGllbnQoY2xpZW50LCB7XG4gICAgICAgICAgdHlwZTogJ3NvdXJjZXMnLFxuICAgICAgICAgIHNvdXJjZXM6IHRoaXMuY29uZmlnLmxvZ1NvdXJjZXMubWFwKHMgPT4gKHtcbiAgICAgICAgICAgIG5hbWU6IHMubmFtZSxcbiAgICAgICAgICAgIHR5cGU6IHMudHlwZSxcbiAgICAgICAgICAgIGVuYWJsZWQ6IHMuZW5hYmxlZFxuICAgICAgICAgIH0pKVxuICAgICAgICB9KTtcbiAgICAgICAgYnJlYWs7XG5cbiAgICAgIGRlZmF1bHQ6XG4gICAgICAgIGxvZ2dlci53YXJuKCdVbmtub3duIG1lc3NhZ2UgdHlwZSBmcm9tIGNsaWVudCcsIHtcbiAgICAgICAgICBjbGllbnRJZDogY2xpZW50LmlkLFxuICAgICAgICAgIG1lc3NhZ2VUeXBlOiBtZXNzYWdlLnR5cGVcbiAgICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0IGFsbCBsb2cgc291cmNlc1xuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBzdGFydExvZ1NvdXJjZXMoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgZm9yIChjb25zdCBzb3VyY2Ugb2YgdGhpcy5jb25maWcubG9nU291cmNlcykge1xuICAgICAgaWYgKCFzb3VyY2UuZW5hYmxlZCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgdHJ5IHtcbiAgICAgICAgYXdhaXQgdGhpcy5zdGFydExvZ1NvdXJjZShzb3VyY2UpO1xuICAgICAgICBsb2dnZXIuaW5mbyhgU3RhcnRlZCBsb2cgc291cmNlOiAke3NvdXJjZS5uYW1lfWAsIHtcbiAgICAgICAgICB0eXBlOiBzb3VyY2UudHlwZSxcbiAgICAgICAgICBzb3VyY2U6IHNvdXJjZS5zb3VyY2VcbiAgICAgICAgfSk7XG4gICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICBsb2dnZXIuZXJyb3IoYEZhaWxlZCB0byBzdGFydCBsb2cgc291cmNlOiAke3NvdXJjZS5uYW1lfWAsIHt9LCBlcnJvciBhcyBFcnJvcik7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0IGluZGl2aWR1YWwgbG9nIHNvdXJjZVxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBzdGFydExvZ1NvdXJjZShzb3VyY2U6IExvZ1NvdXJjZSk6IFByb21pc2U8dm9pZD4ge1xuICAgIHN3aXRjaCAoc291cmNlLnR5cGUpIHtcbiAgICAgIGNhc2UgJ2ZpbGUnOlxuICAgICAgICBhd2FpdCB0aGlzLnN0YXJ0RmlsZVdhdGNoZXIoc291cmNlKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICdjb21tYW5kJzpcbiAgICAgICAgYXdhaXQgdGhpcy5zdGFydENvbW1hbmRXYXRjaGVyKHNvdXJjZSk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAnZG9ja2VyJzpcbiAgICAgICAgYXdhaXQgdGhpcy5zdGFydERvY2tlcldhdGNoZXIoc291cmNlKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBkZWZhdWx0OlxuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYFVua25vd24gbG9nIHNvdXJjZSB0eXBlOiAke3NvdXJjZS50eXBlfWApO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTdGFydCBmaWxlIHdhdGNoZXJcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgc3RhcnRGaWxlV2F0Y2hlcihzb3VyY2U6IExvZ1NvdXJjZSk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IGxvZ0RpciA9IHBhdGguZGlybmFtZShzb3VyY2Uuc291cmNlKTtcbiAgICBjb25zdCBwYXR0ZXJuID0gcGF0aC5iYXNlbmFtZShzb3VyY2Uuc291cmNlKTtcblxuICAgIGlmICghZnMuZXhpc3RzU3luYyhsb2dEaXIpKSB7XG4gICAgICBmcy5ta2RpclN5bmMobG9nRGlyLCB7IHJlY3Vyc2l2ZTogdHJ1ZSB9KTtcbiAgICB9XG5cbiAgICBjb25zdCB3YXRjaGVyID0gZnMud2F0Y2gobG9nRGlyLCAoZXZlbnRUeXBlLCBmaWxlbmFtZSkgPT4ge1xuICAgICAgaWYgKGZpbGVuYW1lICYmIGZpbGVuYW1lLm1hdGNoKHBhdHRlcm4ucmVwbGFjZSgnKicsICcuKicpKSkge1xuICAgICAgICBjb25zdCBmaWxlUGF0aCA9IHBhdGguam9pbihsb2dEaXIsIGZpbGVuYW1lKTtcbiAgICAgICAgXG4gICAgICAgIGlmIChldmVudFR5cGUgPT09ICdjaGFuZ2UnICYmIGZzLmV4aXN0c1N5bmMoZmlsZVBhdGgpKSB7XG4gICAgICAgICAgdGhpcy5yZWFkRmlsZUNoYW5nZXMoZmlsZVBhdGgsIHNvdXJjZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9KTtcblxuICAgIC8vIFJlYWQgZXhpc3RpbmcgZmlsZXNcbiAgICBjb25zdCBmaWxlcyA9IGZzLnJlYWRkaXJTeW5jKGxvZ0RpcikuZmlsdGVyKGZpbGUgPT4gXG4gICAgICBmaWxlLm1hdGNoKHBhdHRlcm4ucmVwbGFjZSgnKicsICcuKicpKVxuICAgICk7XG5cbiAgICBmb3IgKGNvbnN0IGZpbGUgb2YgZmlsZXMpIHtcbiAgICAgIGNvbnN0IGZpbGVQYXRoID0gcGF0aC5qb2luKGxvZ0RpciwgZmlsZSk7XG4gICAgICB0aGlzLnJlYWRGaWxlQ2hhbmdlcyhmaWxlUGF0aCwgc291cmNlKTtcbiAgICB9XG5cbiAgICB0aGlzLndhdGNoZXJzLnNldChzb3VyY2UubmFtZSwgd2F0Y2hlcik7XG4gIH1cblxuICAvKipcbiAgICogU3RhcnQgY29tbWFuZCB3YXRjaGVyXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIHN0YXJ0Q29tbWFuZFdhdGNoZXIoc291cmNlOiBMb2dTb3VyY2UpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBbY29tbWFuZCwgLi4uYXJnc10gPSBzb3VyY2Uuc291cmNlLnNwbGl0KCcgJyk7XG4gICAgXG4gICAgY29uc3QgcHJvY2VzcyA9IHNwYXduKGNvbW1hbmQsIGFyZ3MsIHtcbiAgICAgIHN0ZGlvOiBbJ3BpcGUnLCAncGlwZScsICdwaXBlJ11cbiAgICB9KTtcblxuICAgIHByb2Nlc3Muc3Rkb3V0Py5vbignZGF0YScsIChkYXRhOiBCdWZmZXIpID0+IHtcbiAgICAgIGNvbnN0IGxpbmVzID0gZGF0YS50b1N0cmluZygpLnNwbGl0KCdcXG4nKS5maWx0ZXIobGluZSA9PiBsaW5lLnRyaW0oKSk7XG4gICAgICBcbiAgICAgIGZvciAoY29uc3QgbGluZSBvZiBsaW5lcykge1xuICAgICAgICBjb25zdCBsb2dNZXNzYWdlID0gdGhpcy5wYXJzZUxvZ0xpbmUobGluZSwgc291cmNlKTtcbiAgICAgICAgaWYgKGxvZ01lc3NhZ2UpIHtcbiAgICAgICAgICB0aGlzLmFkZExvZ01lc3NhZ2UobG9nTWVzc2FnZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHByb2Nlc3Muc3RkZXJyPy5vbignZGF0YScsIChkYXRhOiBCdWZmZXIpID0+IHtcbiAgICAgIGNvbnN0IGxpbmVzID0gZGF0YS50b1N0cmluZygpLnNwbGl0KCdcXG4nKS5maWx0ZXIobGluZSA9PiBsaW5lLnRyaW0oKSk7XG4gICAgICBcbiAgICAgIGZvciAoY29uc3QgbGluZSBvZiBsaW5lcykge1xuICAgICAgICBjb25zdCBsb2dNZXNzYWdlID0gdGhpcy5wYXJzZUxvZ0xpbmUobGluZSwgc291cmNlLCAnZXJyb3InKTtcbiAgICAgICAgaWYgKGxvZ01lc3NhZ2UpIHtcbiAgICAgICAgICB0aGlzLmFkZExvZ01lc3NhZ2UobG9nTWVzc2FnZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHByb2Nlc3Mub24oJ2Vycm9yJywgKGVycm9yKSA9PiB7XG4gICAgICBsb2dnZXIuZXJyb3IoYENvbW1hbmQgd2F0Y2hlciBlcnJvcjogJHtzb3VyY2UubmFtZX1gLCB7fSwgZXJyb3IpO1xuICAgIH0pO1xuXG4gICAgcHJvY2Vzcy5vbignZXhpdCcsIChjb2RlLCBzaWduYWwpID0+IHtcbiAgICAgIGxvZ2dlci53YXJuKGBDb21tYW5kIHdhdGNoZXIgZXhpdGVkOiAke3NvdXJjZS5uYW1lfWAsIHsgY29kZSwgc2lnbmFsIH0pO1xuICAgICAgXG4gICAgICAvLyBSZXN0YXJ0IGFmdGVyIGRlbGF5IGlmIHNlcnZpY2UgaXMgc3RpbGwgcnVubmluZ1xuICAgICAgaWYgKHRoaXMuaXNSdW5uaW5nKSB7XG4gICAgICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgIHRoaXMuc3RhcnRDb21tYW5kV2F0Y2hlcihzb3VyY2UpLmNhdGNoKGVycm9yID0+IHtcbiAgICAgICAgICAgIGxvZ2dlci5lcnJvcihgRmFpbGVkIHRvIHJlc3RhcnQgY29tbWFuZCB3YXRjaGVyOiAke3NvdXJjZS5uYW1lfWAsIHt9LCBlcnJvcik7XG4gICAgICAgICAgfSk7XG4gICAgICAgIH0sIDUwMDApO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy53YXRjaGVycy5zZXQoc291cmNlLm5hbWUsIHByb2Nlc3MpO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0IERvY2tlciB3YXRjaGVyXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIHN0YXJ0RG9ja2VyV2F0Y2hlcihzb3VyY2U6IExvZ1NvdXJjZSk6IFByb21pc2U8dm9pZD4ge1xuICAgIC8vIERvY2tlciBsb2dzIGFyZSBoYW5kbGVkIGJ5IGNvbW1hbmQgd2F0Y2hlciBmb3Igbm93XG4gICAgLy8gVGhpcyBjb3VsZCBiZSBleHRlbmRlZCB0byB1c2UgRG9ja2VyIEFQSSBkaXJlY3RseVxuICAgIGF3YWl0IHRoaXMuc3RhcnRDb21tYW5kV2F0Y2hlcih7XG4gICAgICAuLi5zb3VyY2UsXG4gICAgICB0eXBlOiAnY29tbWFuZCcsXG4gICAgICBzb3VyY2U6IGBkb2NrZXIgbG9ncyAtZiAke3NvdXJjZS5zb3VyY2V9YFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlYWQgZmlsZSBjaGFuZ2VzXG4gICAqL1xuICBwcml2YXRlIHJlYWRGaWxlQ2hhbmdlcyhmaWxlUGF0aDogc3RyaW5nLCBzb3VyY2U6IExvZ1NvdXJjZSk6IHZvaWQge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBjb250ZW50ID0gZnMucmVhZEZpbGVTeW5jKGZpbGVQYXRoLCAndXRmOCcpO1xuICAgICAgY29uc3QgbGluZXMgPSBjb250ZW50LnNwbGl0KCdcXG4nKS5maWx0ZXIobGluZSA9PiBsaW5lLnRyaW0oKSk7XG4gICAgICBcbiAgICAgIC8vIE9ubHkgcHJvY2VzcyBuZXcgbGluZXMgKHRoaXMgaXMgc2ltcGxpZmllZCAtIGluIHByb2R1Y3Rpb24geW91J2QgdHJhY2sgZmlsZSBwb3NpdGlvbilcbiAgICAgIGNvbnN0IHJlY2VudExpbmVzID0gbGluZXMuc2xpY2UoLTEwKTtcbiAgICAgIFxuICAgICAgZm9yIChjb25zdCBsaW5lIG9mIHJlY2VudExpbmVzKSB7XG4gICAgICAgIGNvbnN0IGxvZ01lc3NhZ2UgPSB0aGlzLnBhcnNlTG9nTGluZShsaW5lLCBzb3VyY2UpO1xuICAgICAgICBpZiAobG9nTWVzc2FnZSkge1xuICAgICAgICAgIHRoaXMuYWRkTG9nTWVzc2FnZShsb2dNZXNzYWdlKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoYEZhaWxlZCB0byByZWFkIGZpbGUgY2hhbmdlczogJHtmaWxlUGF0aH1gLCB7fSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBQYXJzZSBsb2cgbGluZSBiYXNlZCBvbiBzb3VyY2UgcGFyc2VyXG4gICAqL1xuICBwcml2YXRlIHBhcnNlTG9nTGluZShsaW5lOiBzdHJpbmcsIHNvdXJjZTogTG9nU291cmNlLCBkZWZhdWx0TGV2ZWw6IHN0cmluZyA9ICdpbmZvJyk6IExvZ01lc3NhZ2UgfCBudWxsIHtcbiAgICBpZiAoIWxpbmUudHJpbSgpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICBsZXQgbG9nTWVzc2FnZTogTG9nTWVzc2FnZTtcblxuICAgIHN3aXRjaCAoc291cmNlLnBhcnNlcikge1xuICAgICAgY2FzZSAnanNvbic6XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgY29uc3QgcGFyc2VkID0gSlNPTi5wYXJzZShsaW5lKTtcbiAgICAgICAgICBsb2dNZXNzYWdlID0ge1xuICAgICAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZShwYXJzZWQudGltZXN0YW1wIHx8IERhdGUubm93KCkpLFxuICAgICAgICAgICAgc291cmNlOiBzb3VyY2UubmFtZSxcbiAgICAgICAgICAgIGxldmVsOiBwYXJzZWQubGV2ZWwgfHwgZGVmYXVsdExldmVsLFxuICAgICAgICAgICAgc2VydmljZTogcGFyc2VkLnNlcnZpY2UgfHwgc291cmNlLm5hbWUsXG4gICAgICAgICAgICBtZXNzYWdlOiBwYXJzZWQubWVzc2FnZSB8fCBsaW5lLFxuICAgICAgICAgICAgbWV0YWRhdGE6IHBhcnNlZC5tZXRhZGF0YSxcbiAgICAgICAgICAgIHJhdzogbGluZVxuICAgICAgICAgIH07XG4gICAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgICAgLy8gRmFsbGJhY2sgdG8gdGV4dCBwYXJzaW5nXG4gICAgICAgICAgbG9nTWVzc2FnZSA9IHRoaXMucGFyc2VUZXh0TGluZShsaW5lLCBzb3VyY2UsIGRlZmF1bHRMZXZlbCk7XG4gICAgICAgIH1cbiAgICAgICAgYnJlYWs7XG5cbiAgICAgIGNhc2UgJ2RvY2tlci1jb21wb3NlJzpcbiAgICAgICAgbG9nTWVzc2FnZSA9IHRoaXMucGFyc2VEb2NrZXJDb21wb3NlTGluZShsaW5lLCBzb3VyY2UpO1xuICAgICAgICBicmVhaztcblxuICAgICAgY2FzZSAndGV4dCc6XG4gICAgICBkZWZhdWx0OlxuICAgICAgICBsb2dNZXNzYWdlID0gdGhpcy5wYXJzZVRleHRMaW5lKGxpbmUsIHNvdXJjZSwgZGVmYXVsdExldmVsKTtcbiAgICAgICAgYnJlYWs7XG4gICAgfVxuXG4gICAgcmV0dXJuIGxvZ01lc3NhZ2U7XG4gIH1cblxuICAvKipcbiAgICogUGFyc2UgdGV4dCBsb2cgbGluZVxuICAgKi9cbiAgcHJpdmF0ZSBwYXJzZVRleHRMaW5lKGxpbmU6IHN0cmluZywgc291cmNlOiBMb2dTb3VyY2UsIGRlZmF1bHRMZXZlbDogc3RyaW5nKTogTG9nTWVzc2FnZSB7XG4gICAgLy8gVHJ5IHRvIGV4dHJhY3QgdGltZXN0YW1wLCBsZXZlbCwgYW5kIG1lc3NhZ2VcbiAgICBjb25zdCB0aW1lc3RhbXBNYXRjaCA9IGxpbmUubWF0Y2goL14oXFxkezR9LVxcZHsyfS1cXGR7Mn1bVCBdXFxkezJ9OlxcZHsyfTpcXGR7Mn0oPzpcXC5cXGR7M30pPyg/Olp8WystXVxcZHsyfTpcXGR7Mn0pPykvKTtcbiAgICBjb25zdCBsZXZlbE1hdGNoID0gbGluZS5tYXRjaCgvXFxbKERFQlVHfElORk98V0FSTnxFUlJPUilcXF0vaSk7XG4gICAgXG4gICAgY29uc3QgdGltZXN0YW1wID0gdGltZXN0YW1wTWF0Y2ggPyBuZXcgRGF0ZSh0aW1lc3RhbXBNYXRjaFsxXSkgOiBuZXcgRGF0ZSgpO1xuICAgIGNvbnN0IGxldmVsID0gbGV2ZWxNYXRjaCA/IGxldmVsTWF0Y2hbMV0udG9Mb3dlckNhc2UoKSA6IGRlZmF1bHRMZXZlbDtcbiAgICBcbiAgICAvLyBFeHRyYWN0IHNlcnZpY2UgbmFtZSBmcm9tIGxvZyBsaW5lIG9yIHVzZSBzb3VyY2UgbmFtZVxuICAgIGNvbnN0IHNlcnZpY2VNYXRjaCA9IGxpbmUubWF0Y2goL1xcWyhbXlxcXV0rKVxcXS8pO1xuICAgIGNvbnN0IHNlcnZpY2UgPSBzZXJ2aWNlTWF0Y2ggPyBzZXJ2aWNlTWF0Y2hbMV0gOiBzb3VyY2UubmFtZTtcblxuICAgIHJldHVybiB7XG4gICAgICB0aW1lc3RhbXAsXG4gICAgICBzb3VyY2U6IHNvdXJjZS5uYW1lLFxuICAgICAgbGV2ZWw6IGxldmVsIGFzIGFueSxcbiAgICAgIHNlcnZpY2UsXG4gICAgICBtZXNzYWdlOiBsaW5lLFxuICAgICAgcmF3OiBsaW5lXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQYXJzZSBEb2NrZXIgQ29tcG9zZSBsb2cgbGluZVxuICAgKi9cbiAgcHJpdmF0ZSBwYXJzZURvY2tlckNvbXBvc2VMaW5lKGxpbmU6IHN0cmluZywgc291cmNlOiBMb2dTb3VyY2UpOiBMb2dNZXNzYWdlIHtcbiAgICAvLyBEb2NrZXIgQ29tcG9zZSBmb3JtYXQ6IHNlcnZpY2VfbmFtZSB8IGxvZyBtZXNzYWdlXG4gICAgY29uc3QgbWF0Y2ggPSBsaW5lLm1hdGNoKC9eKFtefF0rKVxccypcXHxcXHMqKC4rKSQvKTtcbiAgICBcbiAgICBpZiAobWF0Y2gpIHtcbiAgICAgIGNvbnN0IHNlcnZpY2VOYW1lID0gbWF0Y2hbMV0udHJpbSgpO1xuICAgICAgY29uc3QgbWVzc2FnZSA9IG1hdGNoWzJdLnRyaW0oKTtcbiAgICAgIFxuICAgICAgLy8gVHJ5IHRvIGV4dHJhY3QgbGV2ZWwgZnJvbSBtZXNzYWdlXG4gICAgICBjb25zdCBsZXZlbE1hdGNoID0gbWVzc2FnZS5tYXRjaCgvXFxiKERFQlVHfElORk98V0FSTnxFUlJPUilcXGIvaSk7XG4gICAgICBjb25zdCBsZXZlbCA9IGxldmVsTWF0Y2ggPyBsZXZlbE1hdGNoWzFdLnRvTG93ZXJDYXNlKCkgOiAnaW5mbyc7XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgICAgc291cmNlOiBzb3VyY2UubmFtZSxcbiAgICAgICAgbGV2ZWw6IGxldmVsIGFzIGFueSxcbiAgICAgICAgc2VydmljZTogc2VydmljZU5hbWUsXG4gICAgICAgIG1lc3NhZ2UsXG4gICAgICAgIHJhdzogbGluZVxuICAgICAgfTtcbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgc291cmNlOiBzb3VyY2UubmFtZSxcbiAgICAgIGxldmVsOiAnaW5mbycsXG4gICAgICBzZXJ2aWNlOiBzb3VyY2UubmFtZSxcbiAgICAgIG1lc3NhZ2U6IGxpbmUsXG4gICAgICByYXc6IGxpbmVcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZCBsb2cgbWVzc2FnZSB0byBidWZmZXIgYW5kIGJyb2FkY2FzdFxuICAgKi9cbiAgcHJpdmF0ZSBhZGRMb2dNZXNzYWdlKGxvZ01lc3NhZ2U6IExvZ01lc3NhZ2UpOiB2b2lkIHtcbiAgICAvLyBBZGQgdG8gYnVmZmVyXG4gICAgdGhpcy5sb2dCdWZmZXIucHVzaChsb2dNZXNzYWdlKTtcblxuICAgIC8vIEtlZXAgYnVmZmVyIHNpemUgbWFuYWdlYWJsZVxuICAgIGlmICh0aGlzLmxvZ0J1ZmZlci5sZW5ndGggPiB0aGlzLmNvbmZpZy5idWZmZXJTaXplKSB7XG4gICAgICB0aGlzLmxvZ0J1ZmZlci5zcGxpY2UoMCwgdGhpcy5sb2dCdWZmZXIubGVuZ3RoIC0gdGhpcy5jb25maWcuYnVmZmVyU2l6ZSk7XG4gICAgfVxuXG4gICAgLy8gQXBwbHkgZmlsdGVyc1xuICAgIGlmICghdGhpcy5wYXNzZXNGaWx0ZXJzKGxvZ01lc3NhZ2UpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgLy8gQnJvYWRjYXN0IHRvIGNsaWVudHNcbiAgICB0aGlzLmJyb2FkY2FzdExvZ01lc3NhZ2UobG9nTWVzc2FnZSk7XG5cbiAgICB0aGlzLmVtaXQoJ2xvZycsIGxvZ01lc3NhZ2UpO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGlmIGxvZyBtZXNzYWdlIHBhc3NlcyBmaWx0ZXJzXG4gICAqL1xuICBwcml2YXRlIHBhc3Nlc0ZpbHRlcnMobG9nTWVzc2FnZTogTG9nTWVzc2FnZSk6IGJvb2xlYW4ge1xuICAgIGZvciAoY29uc3QgZmlsdGVyIG9mIHRoaXMuY29uZmlnLmZpbHRlcnMpIHtcbiAgICAgIGlmICghZmlsdGVyLmVuYWJsZWQpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIGlmIChmaWx0ZXIubGV2ZWwgJiYgbG9nTWVzc2FnZS5sZXZlbCAhPT0gZmlsdGVyLmxldmVsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBpZiAoZmlsdGVyLnNlcnZpY2UgJiYgbG9nTWVzc2FnZS5zZXJ2aWNlICE9PSBmaWx0ZXIuc2VydmljZSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgaWYgKCFmaWx0ZXIucGF0dGVybi50ZXN0KGxvZ01lc3NhZ2UubWVzc2FnZSkpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cblxuICAgIHJldHVybiB0aGlzLmNvbmZpZy5maWx0ZXJzLmxlbmd0aCA9PT0gMDsgLy8gUGFzcyBpZiBubyBmaWx0ZXJzXG4gIH1cblxuICAvKipcbiAgICogQnJvYWRjYXN0IGxvZyBtZXNzYWdlIHRvIGFsbCBjbGllbnRzXG4gICAqL1xuICBwcml2YXRlIGJyb2FkY2FzdExvZ01lc3NhZ2UobG9nTWVzc2FnZTogTG9nTWVzc2FnZSk6IHZvaWQge1xuICAgIGZvciAoY29uc3QgY2xpZW50IG9mIHRoaXMuY2xpZW50cy52YWx1ZXMoKSkge1xuICAgICAgdGhpcy5zZW5kTG9nVG9DbGllbnQoY2xpZW50LCBsb2dNZXNzYWdlKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2VuZCBsb2cgbWVzc2FnZSB0byBzcGVjaWZpYyBjbGllbnRcbiAgICovXG4gIHByaXZhdGUgc2VuZExvZ1RvQ2xpZW50KGNsaWVudDogU3RyZWFtQ2xpZW50LCBsb2dNZXNzYWdlOiBMb2dNZXNzYWdlKTogdm9pZCB7XG4gICAgLy8gQ2hlY2sgY2xpZW50IGZpbHRlcnNcbiAgICBpZiAoY2xpZW50LnNlcnZpY2VzLmxlbmd0aCA+IDAgJiYgIWNsaWVudC5zZXJ2aWNlcy5pbmNsdWRlcyhsb2dNZXNzYWdlLnNlcnZpY2UpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKGNsaWVudC5sZXZlbHMubGVuZ3RoID4gMCAmJiAhY2xpZW50LmxldmVscy5pbmNsdWRlcyhsb2dNZXNzYWdlLmxldmVsKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmIChjbGllbnQuZmlsdGVycy5sZW5ndGggPiAwKSB7XG4gICAgICBjb25zdCBwYXNzZXNDbGllbnRGaWx0ZXJzID0gY2xpZW50LmZpbHRlcnMuc29tZShmaWx0ZXJOYW1lID0+IHtcbiAgICAgICAgY29uc3QgZmlsdGVyID0gdGhpcy5jb25maWcuZmlsdGVycy5maW5kKGYgPT4gZi5uYW1lID09PSBmaWx0ZXJOYW1lKTtcbiAgICAgICAgcmV0dXJuIGZpbHRlciAmJiBmaWx0ZXIucGF0dGVybi50ZXN0KGxvZ01lc3NhZ2UubWVzc2FnZSk7XG4gICAgICB9KTtcblxuICAgICAgaWYgKCFwYXNzZXNDbGllbnRGaWx0ZXJzKSB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICB9XG5cbiAgICB0aGlzLnNlbmRUb0NsaWVudChjbGllbnQsIHtcbiAgICAgIHR5cGU6ICdsb2cnLFxuICAgICAgLi4ubG9nTWVzc2FnZVxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFNlbmQgbWVzc2FnZSB0byBjbGllbnRcbiAgICovXG4gIHByaXZhdGUgc2VuZFRvQ2xpZW50KGNsaWVudDogU3RyZWFtQ2xpZW50LCBtZXNzYWdlOiBhbnkpOiB2b2lkIHtcbiAgICBpZiAoY2xpZW50LndzLnJlYWR5U3RhdGUgPT09IFdlYlNvY2tldC5PUEVOKSB7XG4gICAgICB0cnkge1xuICAgICAgICBjbGllbnQud3Muc2VuZChKU09OLnN0cmluZ2lmeShtZXNzYWdlKSk7XG4gICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICBsb2dnZXIuZXJyb3IoJ0ZhaWxlZCB0byBzZW5kIG1lc3NhZ2UgdG8gY2xpZW50JywgeyBjbGllbnRJZDogY2xpZW50LmlkIH0sIGVycm9yIGFzIEVycm9yKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGUgdW5pcXVlIGNsaWVudCBJRFxuICAgKi9cbiAgcHJpdmF0ZSBnZW5lcmF0ZUNsaWVudElkKCk6IHN0cmluZyB7XG4gICAgcmV0dXJuIGBjbGllbnQtJHtEYXRlLm5vdygpfS0ke01hdGgucmFuZG9tKCkudG9TdHJpbmcoMzYpLnN1YnN0cigyLCA5KX1gO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBzZXJ2aWNlIHN0YXRpc3RpY3NcbiAgICovXG4gIGdldFN0YXRzKCk6IGFueSB7XG4gICAgcmV0dXJuIHtcbiAgICAgIGlzUnVubmluZzogdGhpcy5pc1J1bm5pbmcsXG4gICAgICBwb3J0OiB0aGlzLmNvbmZpZy5wb3J0LFxuICAgICAgY2xpZW50Q291bnQ6IHRoaXMuY2xpZW50cy5zaXplLFxuICAgICAgbG9nQnVmZmVyU2l6ZTogdGhpcy5sb2dCdWZmZXIubGVuZ3RoLFxuICAgICAgYWN0aXZlV2F0Y2hlcnM6IHRoaXMud2F0Y2hlcnMuc2l6ZSxcbiAgICAgIGxvZ1NvdXJjZXM6IHRoaXMuY29uZmlnLmxvZ1NvdXJjZXMubWFwKHMgPT4gKHtcbiAgICAgICAgbmFtZTogcy5uYW1lLFxuICAgICAgICB0eXBlOiBzLnR5cGUsXG4gICAgICAgIGVuYWJsZWQ6IHMuZW5hYmxlZFxuICAgICAgfSkpXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBZGQgbG9nIHNvdXJjZSBkeW5hbWljYWxseVxuICAgKi9cbiAgYWRkTG9nU291cmNlKHNvdXJjZTogTG9nU291cmNlKTogdm9pZCB7XG4gICAgdGhpcy5jb25maWcubG9nU291cmNlcy5wdXNoKHNvdXJjZSk7XG4gICAgXG4gICAgaWYgKHNvdXJjZS5lbmFibGVkICYmIHRoaXMuaXNSdW5uaW5nKSB7XG4gICAgICB0aGlzLnN0YXJ0TG9nU291cmNlKHNvdXJjZSkuY2F0Y2goZXJyb3IgPT4ge1xuICAgICAgICBsb2dnZXIuZXJyb3IoYEZhaWxlZCB0byBzdGFydCBuZXcgbG9nIHNvdXJjZTogJHtzb3VyY2UubmFtZX1gLCB7fSwgZXJyb3IpO1xuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZSBsb2cgc291cmNlXG4gICAqL1xuICByZW1vdmVMb2dTb3VyY2Uoc291cmNlTmFtZTogc3RyaW5nKTogdm9pZCB7XG4gICAgY29uc3QgaW5kZXggPSB0aGlzLmNvbmZpZy5sb2dTb3VyY2VzLmZpbmRJbmRleChzID0+IHMubmFtZSA9PT0gc291cmNlTmFtZSk7XG4gICAgaWYgKGluZGV4ID49IDApIHtcbiAgICAgIHRoaXMuY29uZmlnLmxvZ1NvdXJjZXMuc3BsaWNlKGluZGV4LCAxKTtcbiAgICAgIFxuICAgICAgY29uc3Qgd2F0Y2hlciA9IHRoaXMud2F0Y2hlcnMuZ2V0KHNvdXJjZU5hbWUpO1xuICAgICAgaWYgKHdhdGNoZXIpIHtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICBpZiAoJ2tpbGwnIGluIHdhdGNoZXIpIHtcbiAgICAgICAgICAgIHdhdGNoZXIua2lsbCgnU0lHVEVSTScpO1xuICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICB3YXRjaGVyLmNsb3NlKCk7XG4gICAgICAgICAgfVxuICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgIGxvZ2dlci53YXJuKGBGYWlsZWQgdG8gc3RvcCB3YXRjaGVyOiAke3NvdXJjZU5hbWV9YCwge30sIGVycm9yIGFzIEVycm9yKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgdGhpcy53YXRjaGVycy5kZWxldGUoc291cmNlTmFtZSk7XG4gICAgICB9XG4gICAgfVxuICB9XG59XG5cbmV4cG9ydCB7IExvZ1N0cmVhbWluZ1NlcnZpY2UsIExvZ1N0cmVhbUNvbmZpZywgTG9nU291cmNlLCBMb2dGaWx0ZXIsIExvZ01lc3NhZ2UsIFN0cmVhbUNsaWVudCB9OyJdfQ==