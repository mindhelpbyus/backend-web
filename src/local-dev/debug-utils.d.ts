#!/usr/bin/env ts-node
/**
 * Debug and Troubleshooting Utilities
 * Provides comprehensive debugging tools for local development environment
 */
interface DebugOptions {
    verbose: boolean;
    output: 'console' | 'file' | 'json';
    includeSystemInfo: boolean;
    includeLogs: boolean;
    includeConfig: boolean;
}
interface SystemInfo {
    platform: string;
    arch: string;
    nodeVersion: string;
    npmVersion: string;
    dockerVersion?: string;
    dockerComposeVersion?: string;
    samVersion?: string;
    memory: {
        total: number;
        free: number;
        used: number;
    };
    cpu: {
        model: string;
        cores: number;
        speed: number;
    };
}
interface ServiceHealth {
    name: string;
    status: 'healthy' | 'unhealthy' | 'unknown';
    url: string;
    responseTime?: number;
    error?: string;
    details?: any;
}
interface PortInfo {
    port: number;
    status: 'open' | 'closed' | 'unknown';
    process?: string;
    pid?: number;
}
interface DebugReport {
    timestamp: Date;
    systemInfo: SystemInfo;
    serviceHealth: ServiceHealth[];
    portStatus: PortInfo[];
    configuration: any;
    logs: {
        [service: string]: string[];
    };
    recommendations: string[];
}
export declare class DebugUtils {
    private config;
    constructor();
    /**
     * Generate comprehensive debug report
     */
    generateDebugReport(options?: Partial<DebugOptions>): Promise<DebugReport>;
    /**
     * Get system information
     */
    getSystemInfo(): Promise<SystemInfo>;
    /**
     * Check health of all services
     */
    checkAllServices(): Promise<ServiceHealth[]>;
    /**
     * Check individual service health
     */
    checkServiceHealth(service: {
        name: string;
        url: string;
    }): Promise<ServiceHealth>;
    /**
     * Check port status
     */
    checkPorts(): Promise<PortInfo[]>;
    /**
     * Check individual port
     */
    checkPort(port: number): Promise<PortInfo>;
    /**
     * Collect logs from various sources
     */
    collectLogs(): Promise<{
        [service: string]: string[];
    }>;
    /**
     * Generate recommendations based on debug findings
     */
    private generateRecommendations;
    /**
     * Display debug report in console
     */
    displayReport(report: DebugReport, options?: Partial<DebugOptions>): void;
    /**
     * Save debug report to file
     */
    saveReport(report: DebugReport, filename?: string): Promise<string>;
    private getCommandVersion;
    private executeCommand;
    private formatBytes;
}
export { DebugUtils, DebugOptions, DebugReport, SystemInfo, ServiceHealth };
