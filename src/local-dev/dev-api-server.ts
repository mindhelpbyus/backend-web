/**
 * Development API Server
 * Provides endpoints for local development features like hot-swap, build status, and test data management
 */

import express from 'express';
import cors from 'cors';
import { HotSwapService } from './hot-swap-service';
import { BuildManager } from './build-manager';
import { TestDataSeeder } from './test-data-seeder';
import { APIValidator } from './api-validator';

export interface DevAPIServerConfig {
  port: number;
  corsOrigins: string[];
  hotSwapService: HotSwapService;
  buildManager: BuildManager;
  testDataSeeder: TestDataSeeder;
  apiValidator: APIValidator;
}

export class DevAPIServer {
  private app: express.Application;
  private config: DevAPIServerConfig;

  constructor(config: DevAPIServerConfig) {
    this.config = config;
    this.app = express();
    this.setupMiddleware();
    this.setupRoutes();
  }

  private setupMiddleware(): void {
    this.app.use(cors({
      origin: this.config.corsOrigins,
      credentials: true
    }));
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));
  }

  private setupRoutes(): void {
    // Health check endpoint
    this.app.get('/health', this.handleHealthCheck.bind(this));
    
    // Development endpoints
    this.app.get('/dev/health', this.handleDevHealthCheck.bind(this));
    this.app.post('/dev/hot-swap', this.handleHotSwap.bind(this));
    this.app.post('/dev/build', this.handleBuild.bind(this));
    this.app.get('/dev/build/status', this.handleBuildStatus.bind(this));
    this.app.get('/dev/build/logs', this.handleBuildLogs.bind(this));
    
    // Test data management
    this.app.post('/dev/test-data', this.handleSeedTestData.bind(this));
    this.app.delete('/dev/test-data', this.handleResetTestData.bind(this));
    this.app.get('/dev/test-data/validate', this.handleValidateTestData.bind(this));
    
    // API validation
    this.app.post('/dev/validate-apis', this.handleValidateAPIs.bind(this));
    this.app.get('/dev/validation-report', this.handleGetValidationReport.bind(this));
    
    // Hot-swap status streaming
    this.app.get('/dev/hot-swap/status', this.handleHotSwapStatus.bind(this));
    
    // Build logs streaming
    this.app.get('/dev/build/logs/stream', this.handleBuildLogsStream.bind(this));
  }

  // Health check handlers
  private async handleHealthCheck(req: express.Request, res: express.Response): Promise<void> {
    try {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        environment: 'local-development'
      });
    } catch (error) {
      res.status(500).json({
        status: 'unhealthy',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  private async handleDevHealthCheck(req: express.Request, res: express.Response): Promise<void> {
    try {
      const services = {
        dynamodb: await this.checkDynamoDBHealth(),
        lambda: await this.checkLambdaHealth(),
        proxy: await this.checkProxyHealth()
      };

      const allHealthy = Object.values(services).every(status => status === 'online');

      res.json({
        status: allHealthy ? 'healthy' : 'degraded',
        services,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      res.status(500).json({
        status: 'error',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  // Hot-swap handlers
  private async handleHotSwap(req: express.Request, res: express.Response): Promise<void> {
    try {
      const { action, functionName } = req.body;

      let result;
      switch (action) {
        case 'trigger':
          result = await this.config.hotSwapService.triggerHotSwap(functionName);
          break;
        case 'status':
          result = await this.config.hotSwapService.getStatus();
          break;
        default:
          throw new Error(`Unknown hot-swap action: ${action}`);
      }

      res.json({
        success: true,
        message: 'Hot swap operation completed',
        result
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Hot swap failed'
      });
    }
  }

  private async handleHotSwapStatus(req: express.Request, res: express.Response): Promise<void> {
    try {
      const status = await this.config.hotSwapService.getStatus();
      res.json(status);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to get hot-swap status'
      });
    }
  }

  // Build handlers
  private async handleBuild(req: express.Request, res: express.Response): Promise<void> {
    try {
      const { action, functionName } = req.body;

      let result;
      switch (action) {
        case 'rebuild-all':
          result = await this.config.buildManager.buildAll();
          break;
        case 'build-function':
          if (!functionName) {
            throw new Error('Function name is required for build-function action');
          }
          result = await this.config.buildManager.buildFunction(functionName);
          break;
        default:
          throw new Error(`Unknown build action: ${action}`);
      }

      const successfulBuilds = result.filter(r => r.success);
      
      res.json({
        success: true,
        message: `Build completed: ${successfulBuilds.length}/${result.length} functions built successfully`,
        functionsBuilt: successfulBuilds.length,
        totalFunctions: result.length,
        results: result
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Build failed'
      });
    }
  }

  private async handleBuildStatus(req: express.Request, res: express.Response): Promise<void> {
    try {
      const status = await this.config.buildManager.getStatus();
      res.json(status);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to get build status'
      });
    }
  }

  private async handleBuildLogs(req: express.Request, res: express.Response): Promise<void> {
    try {
      const { lines } = req.query;
      const logs = await this.config.buildManager.getLogs(lines ? parseInt(lines as string) : undefined);
      res.json({ logs });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to get build logs'
      });
    }
  }

  private async handleBuildLogsStream(req: express.Request, res: express.Response): Promise<void> {
    try {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Cache-Control'
      });

      // Set up log streaming
      const logStream = this.config.buildManager.createLogStream();
      
      logStream.on('data', (logEntry) => {
        res.write(`data: ${JSON.stringify(logEntry)}\n\n`);
      });

      logStream.on('error', (error) => {
        res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
      });

      req.on('close', () => {
        logStream.destroy();
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to stream build logs'
      });
    }
  }

  // Test data handlers
  private async handleSeedTestData(req: express.Request, res: express.Response): Promise<void> {
    try {
      const { action, type } = req.body;

      if (action !== 'seed') {
        throw new Error(`Unknown test data action: ${action}`);
      }

      const result = await this.config.testDataSeeder.seedData(type || 'basic');
      
      res.json({
        success: true,
        message: `Test data seeded successfully`,
        recordsCreated: result.recordsCreated,
        type: type || 'basic'
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Test data seeding failed'
      });
    }
  }

  private async handleResetTestData(req: express.Request, res: express.Response): Promise<void> {
    try {
      await this.config.testDataSeeder.clearAllData();
      
      res.json({
        success: true,
        message: 'All test data reset successfully'
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Test data reset failed'
      });
    }
  }

  private async handleValidateTestData(req: express.Request, res: express.Response): Promise<void> {
    try {
      const result = await this.config.testDataSeeder.validateData();
      
      res.json({
        valid: result.valid,
        errors: result.errors || [],
        warnings: result.warnings || [],
        summary: result.summary
      });
    } catch (error) {
      res.status(500).json({
        valid: false,
        error: error instanceof Error ? error.message : 'Test data validation failed'
      });
    }
  }

  // API validation handlers
  private async handleValidateAPIs(req: express.Request, res: express.Response): Promise<void> {
    try {
      const { suite } = req.body;
      
      const report = suite 
        ? await this.config.apiValidator.runTestSuite(suite)
        : await this.config.apiValidator.runAllTests();
      
      res.json({
        success: true,
        report
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'API validation failed'
      });
    }
  }

  private async handleGetValidationReport(req: express.Request, res: express.Response): Promise<void> {
    try {
      const { format } = req.query;
      const report = await this.config.apiValidator.getLastReport();
      
      if (format === 'html') {
        const htmlReport = this.config.apiValidator.generateReport('html');
        res.setHeader('Content-Type', 'text/html');
        res.send(htmlReport);
      } else {
        res.json(report);
      }
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to get validation report'
      });
    }
  }

  // Health check utilities
  private async checkDynamoDBHealth(): Promise<string> {
    try {
      // This would check DynamoDB Local connection
      // For now, return a mock status
      return 'online';
    } catch (error) {
      return 'offline';
    }
  }

  private async checkLambdaHealth(): Promise<string> {
    try {
      // This would check Lambda functions status
      // For now, return a mock status
      return 'online';
    } catch (error) {
      return 'offline';
    }
  }

  private async checkProxyHealth(): Promise<string> {
    try {
      // This would check proxy server status
      // For now, return a mock status
      return 'online';
    } catch (error) {
      return 'offline';
    }
  }

  public async start(): Promise<void> {
    return new Promise((resolve) => {
      this.app.listen(this.config.port, () => {
        console.log(`Development API Server running on port ${this.config.port}`);
        resolve();
      });
    });
  }

  public getApp(): express.Application {
    return this.app;
  }
}