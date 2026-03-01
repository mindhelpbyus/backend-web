/**
 * Development API Server
 * Provides endpoints for local development features like hot-swap, build status, and test data management
 */
import express from 'express';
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
export declare class DevAPIServer {
    private app;
    private config;
    constructor(config: DevAPIServerConfig);
    private setupMiddleware;
    private setupRoutes;
    private handleHealthCheck;
    private handleDevHealthCheck;
    private handleHotSwap;
    private handleHotSwapStatus;
    private handleBuild;
    private handleBuildStatus;
    private handleBuildLogs;
    private handleBuildLogsStream;
    private handleSeedTestData;
    private handleResetTestData;
    private handleValidateTestData;
    private handleValidateAPIs;
    private handleGetValidationReport;
    private checkDynamoDBHealth;
    private checkLambdaHealth;
    private checkProxyHealth;
    start(): Promise<void>;
    getApp(): express.Application;
}
