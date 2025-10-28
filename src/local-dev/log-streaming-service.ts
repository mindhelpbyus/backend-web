/**
 * Log Streaming Service
 * Provides real-time log streaming and aggregation capabilities
 */

import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import { spawn, ChildProcess } from 'child_process';
import { WebSocketServer, WebSocket } from 'ws';
import { createLogger } from '../../shared/logger';

const logger = createLogger('log-streaming-service');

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

export class LogStreamingService extends EventEmitter {
  private config: LogStreamConfig;
  private wsServer?: WebSocketServer;
  private clients: Map<string, StreamClient> = new Map();
  private logBuffer: LogMessage[] = [];
  private watchers: Map<string, ChildProcess | fs.FSWatcher> = new Map();
  private isRunning = false;

  constructor(config?: Partial<LogStreamConfig>) {
    super();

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
  async start(): Promise<void> {
    if (this.isRunning) {
      logger.warn('Log streaming service is already running');
      return;
    }

    logger.info('Starting log streaming service', {
      port: this.config.port,
      sources: this.config.logSources.length
    });

    // Start WebSocket server
    this.wsServer = new WebSocketServer({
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
  async stop(): Promise<void> {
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
        } else {
          watcher.close();
        }
      } catch (error) {
        logger.warn(`Failed to stop watcher: ${name}`, {}, error as Error);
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
  private setupWebSocketServer(): void {
    if (!this.wsServer) return;

    this.wsServer.on('connection', (ws, request) => {
      const clientId = this.generateClientId();
      const client: StreamClient = {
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
        } catch (error) {
          logger.warn('Invalid message from client', { clientId }, error as Error);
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
  private handleClientMessage(client: StreamClient, message: any): void {
    switch (message.type) {
      case 'subscribe':
        if (message.filters) client.filters = message.filters;
        if (message.services) client.services = message.services;
        if (message.levels) client.levels = message.levels;
        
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
  private async startLogSources(): Promise<void> {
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
      } catch (error) {
        logger.error(`Failed to start log source: ${source.name}`, {}, error as Error);
      }
    }
  }

  /**
   * Start individual log source
   */
  private async startLogSource(source: LogSource): Promise<void> {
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
  private async startFileWatcher(source: LogSource): Promise<void> {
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
    const files = fs.readdirSync(logDir).filter(file => 
      file.match(pattern.replace('*', '.*'))
    );

    for (const file of files) {
      const filePath = path.join(logDir, file);
      this.readFileChanges(filePath, source);
    }

    this.watchers.set(source.name, watcher);
  }

  /**
   * Start command watcher
   */
  private async startCommandWatcher(source: LogSource): Promise<void> {
    const [command, ...args] = source.source.split(' ');
    
    const process = spawn(command, args, {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    process.stdout?.on('data', (data: Buffer) => {
      const lines = data.toString().split('\n').filter(line => line.trim());
      
      for (const line of lines) {
        const logMessage = this.parseLogLine(line, source);
        if (logMessage) {
          this.addLogMessage(logMessage);
        }
      }
    });

    process.stderr?.on('data', (data: Buffer) => {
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
  private async startDockerWatcher(source: LogSource): Promise<void> {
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
  private readFileChanges(filePath: string, source: LogSource): void {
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
    } catch (error) {
      logger.error(`Failed to read file changes: ${filePath}`, {}, error as Error);
    }
  }

  /**
   * Parse log line based on source parser
   */
  private parseLogLine(line: string, source: LogSource, defaultLevel: string = 'info'): LogMessage | null {
    if (!line.trim()) {
      return null;
    }

    let logMessage: LogMessage;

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
        } catch (error) {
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
  private parseTextLine(line: string, source: LogSource, defaultLevel: string): LogMessage {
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
      level: level as any,
      service,
      message: line,
      raw: line
    };
  }

  /**
   * Parse Docker Compose log line
   */
  private parseDockerComposeLine(line: string, source: LogSource): LogMessage {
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
        level: level as any,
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
  private addLogMessage(logMessage: LogMessage): void {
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
  private passesFilters(logMessage: LogMessage): boolean {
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
  private broadcastLogMessage(logMessage: LogMessage): void {
    for (const client of this.clients.values()) {
      this.sendLogToClient(client, logMessage);
    }
  }

  /**
   * Send log message to specific client
   */
  private sendLogToClient(client: StreamClient, logMessage: LogMessage): void {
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
  private sendToClient(client: StreamClient, message: any): void {
    if (client.ws.readyState === WebSocket.OPEN) {
      try {
        client.ws.send(JSON.stringify(message));
      } catch (error) {
        logger.error('Failed to send message to client', { clientId: client.id }, error as Error);
      }
    }
  }

  /**
   * Generate unique client ID
   */
  private generateClientId(): string {
    return `client-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get service statistics
   */
  getStats(): any {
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
  addLogSource(source: LogSource): void {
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
  removeLogSource(sourceName: string): void {
    const index = this.config.logSources.findIndex(s => s.name === sourceName);
    if (index >= 0) {
      this.config.logSources.splice(index, 1);
      
      const watcher = this.watchers.get(sourceName);
      if (watcher) {
        try {
          if ('kill' in watcher) {
            watcher.kill('SIGTERM');
          } else {
            watcher.close();
          }
        } catch (error) {
          logger.warn(`Failed to stop watcher: ${sourceName}`, {}, error as Error);
        }
        
        this.watchers.delete(sourceName);
      }
    }
  }
}

export { LogStreamingService, LogStreamConfig, LogSource, LogFilter, LogMessage, StreamClient };