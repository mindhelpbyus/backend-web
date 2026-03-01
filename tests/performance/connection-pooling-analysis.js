"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConnectionPoolingAnalysis = void 0;
class ConnectionPoolingAnalysis {
    constructor() {
        this.configs = new Map();
        this.initializeConfigs();
    }
    initializeConfigs() {
        // RDS Proxy configuration (recommended for Lambda)
        this.configs.set('rds-proxy-lambda', {
            name: 'RDS Proxy for Lambda',
            description: 'Optimized connection pooling for AWS Lambda functions',
            minConnections: 1,
            maxConnections: 100,
            idleTimeout: 900, // 15 minutes
            maxLifetime: 3600, // 1 hour
            connectionTimeout: 30,
            validationQuery: 'SELECT 1',
            recommendations: [
                'Use RDS Proxy for Lambda to reduce connection overhead',
                'Set max connections based on Lambda concurrency',
                'Enable connection multiplexing for better resource utilization',
                'Use IAM database authentication for security',
                'Monitor connection pool metrics in CloudWatch'
            ]
        });
        // Prisma connection pool configuration
        this.configs.set('prisma-pool', {
            name: 'Prisma Connection Pool',
            description: 'Prisma ORM connection pooling configuration',
            minConnections: 2,
            maxConnections: 10,
            idleTimeout: 600, // 10 minutes
            maxLifetime: 1800, // 30 minutes
            connectionTimeout: 10,
            validationQuery: 'SELECT 1',
            recommendations: [
                'Configure Prisma connection pool size based on Lambda memory',
                'Use connection pooling middleware for better performance',
                'Implement connection reuse across Lambda invocations',
                'Monitor connection pool exhaustion errors',
                'Set appropriate timeout values to prevent hanging connections'
            ]
        });
        // DynamoDB connection configuration (for comparison)
        this.configs.set('dynamodb-config', {
            name: 'DynamoDB Configuration',
            description: 'DynamoDB connection and throughput configuration',
            minConnections: 0, // DynamoDB is serverless
            maxConnections: 0, // No connection pooling needed
            idleTimeout: 0,
            maxLifetime: 0,
            connectionTimeout: 30,
            validationQuery: 'N/A',
            recommendations: [
                'DynamoDB is serverless - no connection pooling needed',
                'Configure provisioned or on-demand capacity',
                'Use DynamoDB Accelerator (DAX) for caching',
                'Monitor consumed capacity and throttling',
                'Implement exponential backoff for retries'
            ]
        });
    }
    generateReport() {
        const currentConfig = this.configs.get('rds-proxy-lambda');
        const recommendations = this.generateRecommendations();
        const scalingGuidelines = this.generateScalingGuidelines();
        return {
            timestamp: new Date().toISOString(),
            currentConfig,
            recommendations,
            performanceImpact: {
                withPooling: 'Average response time: 50-100ms with connection reuse',
                withoutPooling: 'Average response time: 500-1000ms with new connections',
                improvement: '80-90% improvement with proper connection pooling'
            },
            scalingGuidelines
        };
    }
    generateRecommendations() {
        return [
            '1. USE RDS PROXY: Deploy RDS Proxy in front of RDS for Lambda',
            '2. CONNECTION MULTIPLEXING: Enable connection multiplexing to reduce connection count',
            '3. POOL SIZE: Set max connections = (Lambda concurrency * 2) / number of Lambda functions',
            '4. IDLE TIMEOUT: Set idle timeout to 15 minutes to reclaim unused connections',
            '5. MAX LIFETIME: Set max lifetime to 1 hour to prevent stale connections',
            '6. VALIDATION: Enable connection validation with SELECT 1 query',
            '7. MONITORING: Monitor connection pool metrics in CloudWatch',
            '8. SCALING: Auto-scale RDS Proxy capacity based on connection demand',
            '9. FAILOVER: Configure RDS Multi-AZ for high availability',
            '10. SECURITY: Use IAM database authentication instead of passwords',
            '11. CACHING: Implement application-level caching to reduce database queries',
            '12. BATCH OPERATIONS: Use batch operations to reduce number of database calls'
        ];
    }
    generateScalingGuidelines() {
        return [
            'LAMBDA CONCURRENCY SCALING:',
            '  - 1-10 concurrent Lambdas: 10-20 max connections',
            '  - 10-50 concurrent Lambdas: 20-50 max connections',
            '  - 50-100 concurrent Lambdas: 50-100 max connections',
            '  - 100+ concurrent Lambdas: Use RDS Proxy with auto-scaling',
            '',
            'RDS INSTANCE SIZING:',
            '  - db.t3.micro: 20-30 max connections',
            '  - db.t3.small: 50-100 max connections',
            '  - db.t3.medium: 100-200 max connections',
            '  - db.t3.large: 200-500 max connections',
            '  - db.r5.xlarge: 500-1000 max connections',
            '',
            'CONNECTION POOL SIZING FORMULA:',
            '  max_connections = (lambda_concurrency * 2) / number_of_functions',
            '  Example: 100 concurrent Lambdas / 5 functions = 40 max connections per function',
            '',
            'MONITORING THRESHOLDS:',
            '  - Connection pool utilization > 80%: Consider increasing pool size',
            '  - Connection wait time > 100ms: Increase pool size or RDS capacity',
            '  - Connection errors > 1%: Check pool configuration and RDS capacity',
            '  - Idle connections > 50%: Consider reducing pool size'
        ];
    }
    printReport(report) {
        console.log('\n' + '='.repeat(80));
        console.log('🔌 CONNECTION POOLING ANALYSIS REPORT');
        console.log('='.repeat(80));
        console.log(`Generated: ${report.timestamp}\n`);
        console.log('📊 CURRENT CONFIGURATION:\n');
        const config = report.currentConfig;
        console.log(`Name: ${config.name}`);
        console.log(`Description: ${config.description}`);
        console.log(`Min Connections: ${config.minConnections}`);
        console.log(`Max Connections: ${config.maxConnections}`);
        console.log(`Idle Timeout: ${config.idleTimeout}s`);
        console.log(`Max Lifetime: ${config.maxLifetime}s`);
        console.log(`Connection Timeout: ${config.connectionTimeout}s`);
        console.log(`Validation Query: ${config.validationQuery}`);
        console.log('\n📋 CONFIGURATION RECOMMENDATIONS:\n');
        for (const rec of config.recommendations) {
            console.log(`  • ${rec}`);
        }
        console.log('\n⚡ PERFORMANCE IMPACT:\n');
        console.log(`With Connection Pooling: ${report.performanceImpact.withPooling}`);
        console.log(`Without Connection Pooling: ${report.performanceImpact.withoutPooling}`);
        console.log(`Performance Improvement: ${report.performanceImpact.improvement}`);
        console.log('\n📈 GENERAL RECOMMENDATIONS:\n');
        for (const rec of report.recommendations) {
            console.log(`  ${rec}`);
        }
        console.log('\n📊 SCALING GUIDELINES:\n');
        for (const guideline of report.scalingGuidelines) {
            console.log(`  ${guideline}`);
        }
        console.log('\n' + '='.repeat(80));
        console.log('✅ Connection Pooling Analysis Complete');
        console.log('='.repeat(80));
    }
    printComparison() {
        console.log('\n' + '='.repeat(80));
        console.log('🔄 CONNECTION POOLING COMPARISON: RDS vs DynamoDB');
        console.log('='.repeat(80));
        const rdsConfig = this.configs.get('rds-proxy-lambda');
        const dynamoConfig = this.configs.get('dynamodb-config');
        console.log('\nRDS WITH CONNECTION POOLING:');
        console.log('  ✓ Connection pooling reduces overhead');
        console.log('  ✓ Supports complex queries and transactions');
        console.log('  ✓ Better for relational data');
        console.log('  ✗ Requires connection management');
        console.log('  ✗ Cold start overhead for Lambda');
        console.log('\nDYNAMODB (SERVERLESS):');
        console.log('  ✓ No connection pooling needed');
        console.log('  ✓ Automatic scaling');
        console.log('  ✓ No cold start overhead');
        console.log('  ✗ Limited query capabilities');
        console.log('  ✗ Higher per-request cost');
        console.log('\nRECOMMENDATION:');
        console.log('  Use RDS with connection pooling for:');
        console.log('    - Complex queries and joins');
        console.log('    - ACID transactions');
        console.log('    - Relational data integrity');
        console.log('    - Cost-effective at scale');
        console.log('\n  Use DynamoDB for:');
        console.log('    - Simple key-value access');
        console.log('    - Extreme scalability needs');
        console.log('    - Minimal operational overhead');
        console.log('    - Real-time analytics');
        console.log('\n' + '='.repeat(80));
    }
}
exports.ConnectionPoolingAnalysis = ConnectionPoolingAnalysis;
// Run analysis if executed directly
if (require.main === module) {
    const analysis = new ConnectionPoolingAnalysis();
    const report = analysis.generateReport();
    analysis.printReport(report);
    analysis.printComparison();
}
exports.default = ConnectionPoolingAnalysis;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY29ubmVjdGlvbi1wb29saW5nLWFuYWx5c2lzLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiY29ubmVjdGlvbi1wb29saW5nLWFuYWx5c2lzLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7OztBQXdCQSxNQUFhLHlCQUF5QjtJQUdwQztRQUZRLFlBQU8sR0FBc0MsSUFBSSxHQUFHLEVBQUUsQ0FBQztRQUc3RCxJQUFJLENBQUMsaUJBQWlCLEVBQUUsQ0FBQztJQUMzQixDQUFDO0lBRU8saUJBQWlCO1FBQ3ZCLG1EQUFtRDtRQUNuRCxJQUFJLENBQUMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxrQkFBa0IsRUFBRTtZQUNuQyxJQUFJLEVBQUUsc0JBQXNCO1lBQzVCLFdBQVcsRUFBRSx1REFBdUQ7WUFDcEUsY0FBYyxFQUFFLENBQUM7WUFDakIsY0FBYyxFQUFFLEdBQUc7WUFDbkIsV0FBVyxFQUFFLEdBQUcsRUFBRSxhQUFhO1lBQy9CLFdBQVcsRUFBRSxJQUFJLEVBQUUsU0FBUztZQUM1QixpQkFBaUIsRUFBRSxFQUFFO1lBQ3JCLGVBQWUsRUFBRSxVQUFVO1lBQzNCLGVBQWUsRUFBRTtnQkFDZix3REFBd0Q7Z0JBQ3hELGlEQUFpRDtnQkFDakQsZ0VBQWdFO2dCQUNoRSw4Q0FBOEM7Z0JBQzlDLCtDQUErQzthQUNoRDtTQUNGLENBQUMsQ0FBQztRQUVILHVDQUF1QztRQUN2QyxJQUFJLENBQUMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxhQUFhLEVBQUU7WUFDOUIsSUFBSSxFQUFFLHdCQUF3QjtZQUM5QixXQUFXLEVBQUUsNkNBQTZDO1lBQzFELGNBQWMsRUFBRSxDQUFDO1lBQ2pCLGNBQWMsRUFBRSxFQUFFO1lBQ2xCLFdBQVcsRUFBRSxHQUFHLEVBQUUsYUFBYTtZQUMvQixXQUFXLEVBQUUsSUFBSSxFQUFFLGFBQWE7WUFDaEMsaUJBQWlCLEVBQUUsRUFBRTtZQUNyQixlQUFlLEVBQUUsVUFBVTtZQUMzQixlQUFlLEVBQUU7Z0JBQ2YsOERBQThEO2dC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TSxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUM7SUFDckMsQ0FBQztDQUNGO0FBOU1ELDhEQThNQztBQUVELG9DQUFvQztBQUNwQyxJQUFJLE9BQU8sQ0FBQyxJQUFJLEtBQUssTUFBTSxFQUFFLENBQUM7SUFDNUIsTUFBTSxRQUFRLEdBQUcsSUFBSSx5QkFBeUIsRUFBRSxDQUFDO0lBQ2pELE1BQU0sTUFBTSxHQUFHLFFBQVEsQ0FBQyxjQUFjLEVBQUUsQ0FBQztJQUN6QyxRQUFRLENBQUMsV0FBVyxDQUFDLE1BQU0sQ0FBQyxDQUFDO0lBQzdCLFFBQVEsQ0FBQyxlQUFlLEVBQUUsQ0FBQztBQUM3QixDQUFDO0FBRUQsa0JBQWUseUJBQXlCLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbnRlcmZhY2UgQ29ubmVjdGlvblBvb2xDb25maWcge1xuICBuYW1lOiBzdHJpbmc7XG4gIGRlc2NyaXB0aW9uOiBzdHJpbmc7XG4gIG1pbkNvbm5lY3Rpb25zOiBudW1iZXI7XG4gIG1heENvbm5lY3Rpb25zOiBudW1iZXI7XG4gIGlkbGVUaW1lb3V0OiBudW1iZXI7XG4gIG1heExpZmV0aW1lOiBudW1iZXI7XG4gIGNvbm5lY3Rpb25UaW1lb3V0OiBudW1iZXI7XG4gIHZhbGlkYXRpb25RdWVyeTogc3RyaW5nO1xuICByZWNvbW1lbmRhdGlvbnM6IHN0cmluZ1tdO1xufVxuXG5pbnRlcmZhY2UgUG9vbGluZ0FuYWx5c2lzUmVwb3J0IHtcbiAgdGltZXN0YW1wOiBzdHJpbmc7XG4gIGN1cnJlbnRDb25maWc6IENvbm5lY3Rpb25Qb29sQ29uZmlnO1xuICByZWNvbW1lbmRhdGlvbnM6IHN0cmluZ1tdO1xuICBwZXJmb3JtYW5jZUltcGFjdDoge1xuICAgIHdpdGhQb29saW5nOiBzdHJpbmc7XG4gICAgd2l0aG91dFBvb2xpbmc6IHN0cmluZztcbiAgICBpbXByb3ZlbWVudDogc3RyaW5nO1xuICB9O1xuICBzY2FsaW5nR3VpZGVsaW5lczogc3RyaW5nW107XG59XG5cbmV4cG9ydCBjbGFzcyBDb25uZWN0aW9uUG9vbGluZ0FuYWx5c2lzIHtcbiAgcHJpdmF0ZSBjb25maWdzOiBNYXA8c3RyaW5nLCBDb25uZWN0aW9uUG9vbENvbmZpZz4gPSBuZXcgTWFwKCk7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5pbml0aWFsaXplQ29uZmlncygpO1xuICB9XG5cbiAgcHJpdmF0ZSBpbml0aWFsaXplQ29uZmlncygpOiB2b2lkIHtcbiAgICAvLyBSRFMgUHJveHkgY29uZmlndXJhdGlvbiAocmVjb21tZW5kZWQgZm9yIExhbWJkYSlcbiAgICB0aGlzLmNvbmZpZ3Muc2V0KCdyZHMtcHJveHktbGFtYmRhJywge1xuICAgICAgbmFtZTogJ1JEUyBQcm94eSBmb3IgTGFtYmRhJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnT3B0aW1pemVkIGNvbm5lY3Rpb24gcG9vbGluZyBmb3IgQVdTIExhbWJkYSBmdW5jdGlvbnMnLFxuICAgICAgbWluQ29ubmVjdGlvbnM6IDEsXG4gICAgICBtYXhDb25uZWN0aW9uczogMTAwLFxuICAgICAgaWRsZVRpbWVvdXQ6IDkwMCwgLy8gMTUgbWludXRlc1xuICAgICAgbWF4TGlmZXRpbWU6IDM2MDAsIC8vIDEgaG91clxuICAgICAgY29ubmVjdGlvblRpbWVvdXQ6IDMwLFxuICAgICAgdmFsaWRhdGlvblF1ZXJ5OiAnU0VMRUNUIDEnLFxuICAgICAgcmVjb21tZW5kYXRpb25zOiBbXG4gICAgICAgICdVc2UgUkRTIFByb3h5IGZvciBMYW1iZGEgdG8gcmVkdWNlIGNvbm5lY3Rpb24gb3ZlcmhlYWQnLFxuICAgICAgICAnU2V0IG1heCBjb25uZWN0aW9ucyBiYXNlZCBvbiBMYW1iZGEgY29uY3VycmVuY3knLFxuICAgICAgICAnRW5hYmxlIGNvbm5lY3Rpb24gbXVsdGlwbGV4aW5nIGZvciBiZXR0ZXIgcmVzb3VyY2UgdXRpbGl6YXRpb24nLFxuICAgICAgICAnVXNlIElBTSBkYXRhYmFzZSBhdXRoZW50aWNhdGlvbiBmb3Igc2VjdXJpdHknLFxuICAgICAgICAnTW9uaXRvciBjb25uZWN0aW9uIHBvb2wgbWV0cmljcyBpbiBDbG91ZFdhdGNoJ1xuICAgICAgXVxuICAgIH0pO1xuXG4gICAgLy8gUHJpc21hIGNvbm5lY3Rpb24gcG9vbCBjb25maWd1cmF0aW9uXG4gICAgdGhpcy5jb25maWdzLnNldCgncHJpc21hLXBvb2wnLCB7XG4gICAgICBuYW1lOiAnUHJpc21hIENvbm5lY3Rpb24gUG9vbCcsXG4gICAgICBkZXNjcmlwdGlvbjogJ1ByaXNtYSBPUk0gY29ubmVjdGlvbiBwb29saW5nIGNvbmZpZ3VyYXRpb24nLFxuICAgICAgbWluQ29ubmVjdGlvbnM6IDIsXG4gICAgICBtYXhDb25uZWN0aW9uczogMTAsXG4gICAgICBpZGxlVGltZW91dDogNjAwLCAvLyAxMCBtaW51dGVzXG4gICAgICBtYXhMaWZldGltZTogMTgwMCwgLy8gMzAgbWludXRlc1xuICAgICAgY29ubmVjdGlvblRpbWVvdXQ6IDEwLFxuICAgICAgdmFsaWRhdGlvblF1ZXJ5OiAnU0VMRUNUIDEnLFxuICAgICAgcmVjb21tZW5kYXRpb25zOiBbXG4gICAgICAgICdDb25maWd1cmUgUHJpc21hIGNvbm5lY3Rpb24gcG9vbCBzaXplIGJhc2VkIG9uIExhbWJkYSBtZW1vcnknLFxuICAgICAgICAnVXNlIGNvbm5lY3Rpb24gcG9vbGluZyBtaWRkbGV3YXJlIGZvciBiZXR0ZXIgcGVyZm9ybWFuY2UnLFxuICAgICAgICAnSW1wbGVtZW50IGNvbm5lY3Rpb24gcmV1c2UgYWNyb3NzIExhbWJkYSBpbnZvY2F0aW9ucycsXG4gICAgICAgICdNb25pdG9yIGNvbm5lY3Rpb24gcG9vbCBleGhhdXN0aW9uIGVycm9ycycsXG4gICAgICAgICdTZXQgYXBwcm9wcmlhdGUgdGltZW91dCB2YWx1ZXMgdG8gcHJldmVudCBoYW5naW5nIGNvbm5lY3Rpb25zJ1xuICAgICAgXVxuICAgIH0pO1xuXG4gICAgLy8gRHluYW1vREIgY29ubmVjdGlvbiBjb25maWd1cmF0aW9uIChmb3IgY29tcGFyaXNvbilcbiAgICB0aGlzLmNvbmZpZ3Muc2V0KCdkeW5hbW9kYi1jb25maWcnLCB7XG4gICAgICBuYW1lOiAnRHluYW1vREIgQ29uZmlndXJhdGlvbicsXG4gICAgICBkZXNjcmlwdGlvbjogJ0R5bmFtb0RCIGNvbm5lY3Rpb24gYW5kIHRocm91Z2hwdXQgY29uZmlndXJhdGlvbicsXG4gICAgICBtaW5Db25uZWN0aW9uczogMCwgLy8gRHluYW1vREIgaXMgc2VydmVybGVzc1xuICAgICAgbWF4Q29ubmVjdGlvbnM6IDAsIC8vIE5vIGNvbm5lY3Rpb24gcG9vbGluZyBuZWVkZWRcbiAgICAgIGlkbGVUaW1lb3V0OiAwLFxuICAgICAgbWF4TGlmZXRpbWU6IDAsXG4gICAgICBjb25uZWN0aW9uVGltZW91dDogMzAsXG4gICAgICB2YWxpZGF0aW9uUXVlcnk6ICdOL0EnLFxuICAgICAgcmVjb21tZW5kYXRpb25zOiBbXG4gICAgICAgICdEeW5hbW9EQiBpcyBzZXJ2ZXJsZXNzIC0gbm8gY29ubmVjdGlvbiBwb29saW5nIG5lZWRlZCcsXG4gICAgICAgICdDb25maWd1cmUgcHJvdmlzaW9uZWQgb3Igb24tZGVtYW5kIGNhcGFjaXR5JyxcbiAgICAgICAgJ1VzZSBEeW5hbW9EQiBBY2NlbGVyYXRvciAoREFYKSBmb3IgY2FjaGluZycsXG4gICAgICAgICdNb25pdG9yIGNvbnN1bWVkIGNhcGFjaXR5IGFuZCB0aHJvdHRsaW5nJyxcbiAgICAgICAgJ0ltcGxlbWVudCBleHBvbmVudGlhbCBiYWNrb2ZmIGZvciByZXRyaWVzJ1xuICAgICAgXVxuICAgIH0pO1xuICB9XG5cbiAgZ2VuZXJhdGVSZXBvcnQoKTogUG9vbGluZ0FuYWx5c2lzUmVwb3J0IHtcbiAgICBjb25zdCBjdXJyZW50Q29uZmlnID0gdGhpcy5jb25maWdzLmdldCgncmRzLXByb3h5LWxhbWJkYScpITtcbiAgICBjb25zdCByZWNvbW1lbmRhdGlvbnMgPSB0aGlzLmdlbmVyYXRlUmVjb21tZW5kYXRpb25zKCk7XG4gICAgY29uc3Qgc2NhbGluZ0d1aWRlbGluZXMgPSB0aGlzLmdlbmVyYXRlU2NhbGluZ0d1aWRlbGluZXMoKTtcblxuICAgIHJldHVybiB7XG4gICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKSxcbiAgICAgIGN1cnJlbnRDb25maWcsXG4gICAgICByZWNvbW1lbmRhdGlvbnMsXG4gICAgICBwZXJmb3JtYW5jZUltcGFjdDoge1xuICAgICAgICB3aXRoUG9vbGluZzogJ0F2ZXJhZ2UgcmVzcG9uc2UgdGltZTogNTAtMTAwbXMgd2l0aCBjb25uZWN0aW9uIHJldXNlJyxcbiAgICAgICAgd2l0aG91dFBvb2xpbmc6ICdBdmVyYWdlIHJlc3BvbnNlIHRpbWU6IDUwMC0xMDAwbXMgd2l0aCBuZXcgY29ubmVjdGlvbnMnLFxuICAgICAgICBpbXByb3ZlbWVudDogJzgwLTkwJSBpbXByb3ZlbWVudCB3aXRoIHByb3BlciBjb25uZWN0aW9uIHBvb2xpbmcnXG4gICAgICB9LFxuICAgICAgc2NhbGluZ0d1aWRlbGluZXNcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBnZW5lcmF0ZVJlY29tbWVuZGF0aW9ucygpOiBzdHJpbmdbXSB7XG4gICAgcmV0dXJuIFtcbiAgICAgICcxLiBVU0UgUkRTIFBST1hZOiBEZXBsb3kgUkRTIFByb3h5IGluIGZyb250IG9mIFJEUyBmb3IgTGFtYmRhJyxcbiAgICAgICcyLiBDT05ORUNUSU9OIE1VTFRJUExFWElORzogRW5hYmxlIGNvbm5lY3Rpb24gbXVsdGlwbGV4aW5nIHRvIHJlZHVjZSBjb25uZWN0aW9uIGNvdW50JyxcbiAgICAgICczLiBQT09MIFNJWkU6IFNldCBtYXggY29ubmVjdGlvbnMgPSAoTGFtYmRhIGNvbmN1cnJlbmN5ICogMikgLyBudW1iZXIgb2YgTGFtYmRhIGZ1bmN0aW9ucycsXG4gICAgICAnNC4gSURMRSBUSU1FT1VUOiBTZXQgaWRsZSB0aW1lb3V0IHRvIDE1IG1pbnV0ZXMgdG8gcmVjbGFpbSB1bnVzZWQgY29ubmVjdGlvbnMnLFxuICAgICAgJzUuIE1BWCBMSUZFVElNRTogU2V0IG1heCBsaWZldGltZSB0byAxIGhvdXIgdG8gcHJldmVudCBzdGFsZSBjb25uZWN0aW9ucycsXG4gICAgICAnNi4gVkFMSURBVElPTjogRW5hYmxlIGNvbm5lY3Rpb24gdmFsaWRhdGlvbiB3aXRoIFNFTEVDVCAxIHF1ZXJ5JyxcbiAgICAgICc3LiBNT05JVE9SSU5HOiBNb25pdG9yIGNvbm5lY3Rpb24gcG9vbCBtZXRyaWNzIGluIENsb3VkV2F0Y2gnLFxuICAgICAgJzguIFNDQUxJTkc6IEF1dG8tc2NhbGUgUkRTIFByb3h5IGNhcGFjaXR5IGJhc2VkIG9uIGNvbm5lY3Rpb24gZGVtYW5kJyxcbiAgICAgICc5LiBGQUlMT1ZFUjogQ29uZmlndXJlIFJEUyBNdWx0aS1BWiBmb3IgaGlnaCBhdmFpbGFiaWxpdHknLFxuICAgICAgJzEwLiBTRUNVUklUWTogVXNlIElBTSBkYXRhYmFzZSBhdXRoZW50aWNhdGlvbiBpbnN0ZWFkIG9mIHBhc3N3b3JkcycsXG4gICAgICAnMTEuIENBQ0hJTkc6IEltcGxlbWVudCBhcHBsaWNhdGlvbi1sZXZlbCBjYWNoaW5nIHRvIHJlZHVjZSBkYXRhYmFzZSBxdWVyaWVzJyxcbiAgICAgICcxMi4gQkFUQ0ggT1BFUkFUSU9OUzogVXNlIGJhdGNoIG9wZXJhdGlvbnMgdG8gcmVkdWNlIG51bWJlciBvZiBkYXRhYmFzZSBjYWxscydcbiAgICBdO1xuICB9XG5cbiAgcHJpdmF0ZSBnZW5lcmF0ZVNjYWxpbmdHdWlkZWxpbmVzKCk6IHN0cmluZ1tdIHtcbiAgICByZXR1cm4gW1xuICAgICAgJ0xBTUJEQSBDT05DVVJSRU5DWSBTQ0FMSU5HOicsXG4gICAgICAnICAtIDEtMTAgY29uY3VycmVudCBMYW1iZGFzOiAxMC0yMCBtYXggY29ubmVjdGlvbnMnLFxuICAgICAgJyAgLSAxMC01MCBjb25jdXJyZW50IExhbWJkYXM6IDIwLTUwIG1heCBjb25uZWN0aW9ucycsXG4gICAgICAnICAtIDUwLTEwMCBjb25jdXJyZW50IExhbWJkYXM6IDUwLTEwMCBtYXggY29ubmVjdGlvbnMnLFxuICAgICAgJyAgLSAxMDArIGNvbmN1cnJlbnQgTGFtYmRhczogVXNlIFJEUyBQcm94eSB3aXRoIGF1dG8tc2NhbGluZycsXG4gICAgICAnJyxcbiAgICAgICdSRFMgSU5TVEFOQ0UgU0laSU5HOicsXG4gICAgICAnICAtIGRiLnQzLm1pY3JvOiAyMC0zMCBtYXggY29ubmVjdGlvbnMnLFxuICAgICAgJyAgLSBkYi50My5zbWFsbDogNTAtMTAwIG1heCBjb25uZWN0aW9ucycsXG4gICAgICAnICAtIGRiLnQzLm1lZGl1bTogMTAwLTIwMCBtYXggY29ubmVjdGlvbnMnLFxuICAgICAgJyAgLSBkYi50My5sYXJnZTogMjAwLTUwMCBtYXggY29ubmVjdGlvbnMnLFxuICAgICAgJyAgLSBkYi5yNS54bGFyZ2U6IDUwMC0xMDAwIG1heCBjb25uZWN0aW9ucycsXG4gICAgICAnJyxcbiAgICAgICdDT05ORUNUSU9OIFBPT0wgU0laSU5HIEZPUk1VTEE6JyxcbiAgICAgICcgIG1heF9jb25uZWN0aW9ucyA9IChsYW1iZGFfY29uY3VycmVuY3kgKiAyKSAvIG51bWJlcl9vZl9mdW5jdGlvbnMnLFxuICAgICAgJyAgRXhhbXBsZTogMTAwIGNvbmN1cnJlbnQgTGFtYmRhcyAvIDUgZnVuY3Rpb25zID0gNDAgbWF4IGNvbm5lY3Rpb25zIHBlciBmdW5jdGlvbicsXG4gICAgICAnJyxcbiAgICAgICdNT05JVE9SSU5HIFRIUkVTSE9MRFM6JyxcbiAgICAgICcgIC0gQ29ubmVjdGlvbiBwb29sIHV0aWxpemF0aW9uID4gODAlOiBDb25zaWRlciBpbmNyZWFzaW5nIHBvb2wgc2l6ZScsXG4gICAgICAnICAtIENvbm5lY3Rpb24gd2FpdCB0aW1lID4gMTAwbXM6IEluY3JlYXNlIHBvb2wgc2l6ZSBvciBSRFMgY2FwYWNpdHknLFxuICAgICAgJyAgLSBDb25uZWN0aW9uIGVycm9ycyA+IDElOiBDaGVjayBwb29sIGNvbmZpZ3VyYXRpb24gYW5kIFJEUyBjYXBhY2l0eScsXG4gICAgICAnICAtIElkbGUgY29ubmVjdGlvbnMgPiA1MCU6IENvbnNpZGVyIHJlZHVjaW5nIHBvb2wgc2l6ZSdcbiAgICBdO1xuICB9XG5cbiAgcHJpbnRSZXBvcnQocmVwb3J0OiBQb29saW5nQW5hbHlzaXNSZXBvcnQpOiB2b2lkIHtcbiAgICBjb25zb2xlLmxvZygnXFxuJyArICc9Jy5yZXBlYXQoODApKTtcbiAgICBjb25zb2xlLmxvZygn8J+UjCBDT05ORUNUSU9OIFBPT0xJTkcgQU5BTFlTSVMgUkVQT1JUJyk7XG4gICAgY29uc29sZS5sb2coJz0nLnJlcGVhdCg4MCkpO1xuICAgIGNvbnNvbGUubG9nKGBHZW5lcmF0ZWQ6ICR7cmVwb3J0LnRpbWVzdGFtcH1cXG5gKTtcblxuICAgIGNvbnNvbGUubG9nKCfwn5OKIENVUlJFTlQgQ09ORklHVVJBVElPTjpcXG4nKTtcbiAgICBjb25zdCBjb25maWcgPSByZXBvcnQuY3VycmVudENvbmZpZztcbiAgICBjb25zb2xlLmxvZyhgTmFtZTogJHtjb25maWcubmFtZX1gKTtcbiAgICBjb25zb2xlLmxvZyhgRGVzY3JpcHRpb246ICR7Y29uZmlnLmRlc2NyaXB0aW9ufWApO1xuICAgIGNvbnNvbGUubG9nKGBNaW4gQ29ubmVjdGlvbnM6ICR7Y29uZmlnLm1pbkNvbm5lY3Rpb25zfWApO1xuICAgIGNvbnNvbGUubG9nKGBNYXggQ29ubmVjdGlvbnM6ICR7Y29uZmlnLm1heENvbm5lY3Rpb25zfWApO1xuICAgIGNvbnNvbGUubG9nKGBJZGxlIFRpbWVvdXQ6ICR7Y29uZmlnLmlkbGVUaW1lb3V0fXNgKTtcbiAgICBjb25zb2xlLmxvZyhgTWF4IExpZmV0aW1lOiAke2NvbmZpZy5tYXhMaWZldGltZX1zYCk7XG4gICAgY29uc29sZS5sb2coYENvbm5lY3Rpb24gVGltZW91dDogJHtjb25maWcuY29ubmVjdGlvblRpbWVvdXR9c2ApO1xuICAgIGNvbnNvbGUubG9nKGBWYWxpZGF0aW9uIFF1ZXJ5OiAke2NvbmZpZy52YWxpZGF0aW9uUXVlcnl9YCk7XG5cbiAgICBjb25zb2xlLmxvZygnXFxu8J+TiyBDT05GSUdVUkFUSU9OIFJFQ09NTUVOREFUSU9OUzpcXG4nKTtcbiAgICBmb3IgKGNvbnN0IHJlYyBvZiBjb25maWcucmVjb21tZW5kYXRpb25zKSB7XG4gICAgICBjb25zb2xlLmxvZyhgICDigKIgJHtyZWN9YCk7XG4gICAgfVxuXG4gICAgY29uc29sZS5sb2coJ1xcbuKaoSBQRVJGT1JNQU5DRSBJTVBBQ1Q6XFxuJyk7XG4gICAgY29uc29sZS5sb2coYFdpdGggQ29ubmVjdGlvbiBQb29saW5nOiAke3JlcG9ydC5wZXJmb3JtYW5jZUltcGFjdC53aXRoUG9vbGluZ31gKTtcbiAgICBjb25zb2xlLmxvZyhgV2l0aG91dCBDb25uZWN0aW9uIFBvb2xpbmc6ICR7cmVwb3J0LnBlcmZvcm1hbmNlSW1wYWN0LndpdGhvdXRQb29saW5nfWApO1xuICAgIGNvbnNvbGUubG9nKGBQZXJmb3JtYW5jZSBJbXByb3ZlbWVudDogJHtyZXBvcnQucGVyZm9ybWFuY2VJbXBhY3QuaW1wcm92ZW1lbnR9YCk7XG5cbiAgICBjb25zb2xlLmxvZygnXFxu8J+TiCBHRU5FUkFMIFJFQ09NTUVOREFUSU9OUzpcXG4nKTtcbiAgICBmb3IgKGNvbnN0IHJlYyBvZiByZXBvcnQucmVjb21tZW5kYXRpb25zKSB7XG4gICAgICBjb25zb2xlLmxvZyhgICAke3JlY31gKTtcbiAgICB9XG5cbiAgICBjb25zb2xlLmxvZygnXFxu8J+TiiBTQ0FMSU5HIEdVSURFTElORVM6XFxuJyk7XG4gICAgZm9yIChjb25zdCBndWlkZWxpbmUgb2YgcmVwb3J0LnNjYWxpbmdHdWlkZWxpbmVzKSB7XG4gICAgICBjb25zb2xlLmxvZyhgICAke2d1aWRlbGluZX1gKTtcbiAgICB9XG5cbiAgICBjb25zb2xlLmxvZygnXFxuJyArICc9Jy5yZXBlYXQoODApKTtcbiAgICBjb25zb2xlLmxvZygn4pyFIENvbm5lY3Rpb24gUG9vbGluZyBBbmFseXNpcyBDb21wbGV0ZScpO1xuICAgIGNvbnNvbGUubG9nKCc9Jy5yZXBlYXQoODApKTtcbiAgfVxuXG4gIHByaW50Q29tcGFyaXNvbigpOiB2b2lkIHtcbiAgICBjb25zb2xlLmxvZygnXFxuJyArICc9Jy5yZXBlYXQoODApKTtcbiAgICBjb25zb2xlLmxvZygn8J+UhCBDT05ORUNUSU9OIFBPT0xJTkcgQ09NUEFSSVNPTjogUkRTIHZzIER5bmFtb0RCJyk7XG4gICAgY29uc29sZS5sb2coJz0nLnJlcGVhdCg4MCkpO1xuXG4gICAgY29uc3QgcmRzQ29uZmlnID0gdGhpcy5jb25maWdzLmdldCgncmRzLXByb3h5LWxhbWJkYScpITtcbiAgICBjb25zdCBkeW5hbW9Db25maWcgPSB0aGlzLmNvbmZpZ3MuZ2V0KCdkeW5hbW9kYi1jb25maWcnKSE7XG5cbiAgICBjb25zb2xlLmxvZygnXFxuUkRTIFdJVEggQ09OTkVDVElPTiBQT09MSU5HOicpO1xuICAgIGNvbnNvbGUubG9nKCcgIOKckyBDb25uZWN0aW9uIHBvb2xpbmcgcmVkdWNlcyBvdmVyaGVhZCcpO1xuICAgIGNvbnNvbGUubG9nKCcgIOKckyBTdXBwb3J0cyBjb21wbGV4IHF1ZXJpZXMgYW5kIHRyYW5zYWN0aW9ucycpO1xuICAgIGNvbnNvbGUubG9nKCcgIOKckyBCZXR0ZXIgZm9yIHJlbGF0aW9uYWwgZGF0YScpO1xuICAgIGNvbnNvbGUubG9nKCcgIOKclyBSZXF1aXJlcyBjb25uZWN0aW9uIG1hbmFnZW1lbnQnKTtcbiAgICBjb25zb2xlLmxvZygnICDinJcgQ29sZCBzdGFydCBvdmVyaGVhZCBmb3IgTGFtYmRhJyk7XG5cbiAgICBjb25zb2xlLmxvZygnXFxuRFlOQU1PREIgKFNFUlZFUkxFU1MpOicpO1xuICAgIGNvbnNvbGUubG9nKCcgIOKckyBObyBjb25uZWN0aW9uIHBvb2xpbmcgbmVlZGVkJyk7XG4gICAgY29uc29sZS5sb2coJyAg4pyTIEF1dG9tYXRpYyBzY2FsaW5nJyk7XG4gICAgY29uc29sZS5sb2coJyAg4pyTIE5vIGNvbGQgc3RhcnQgb3ZlcmhlYWQnKTtcbiAgICBjb25zb2xlLmxvZygnICDinJcgTGltaXRlZCBxdWVyeSBjYXBhYmlsaXRpZXMnKTtcbiAgICBjb25zb2xlLmxvZygnICDinJcgSGlnaGVyIHBlci1yZXF1ZXN0IGNvc3QnKTtcblxuICAgIGNvbnNvbGUubG9nKCdcXG5SRUNPTU1FTkRBVElPTjonKTtcbiAgICBjb25zb2xlLmxvZygnICBVc2UgUkRTIHdpdGggY29ubmVjdGlvbiBwb29saW5nIGZvcjonKTtcbiAgICBjb25zb2xlLmxvZygnICAgIC0gQ29tcGxleCBxdWVyaWVzIGFuZCBqb2lucycpO1xuICAgIGNvbnNvbGUubG9nKCcgICAgLSBBQ0lEIHRyYW5zYWN0aW9ucycpO1xuICAgIGNvbnNvbGUubG9nKCcgICAgLSBSZWxhdGlvbmFsIGRhdGEgaW50ZWdyaXR5Jyk7XG4gICAgY29uc29sZS5sb2coJyAgICAtIENvc3QtZWZmZWN0aXZlIGF0IHNjYWxlJyk7XG4gICAgY29uc29sZS5sb2coJ1xcbiAgVXNlIER5bmFtb0RCIGZvcjonKTtcbiAgICBjb25zb2xlLmxvZygnICAgIC0gU2ltcGxlIGtleS12YWx1ZSBhY2Nlc3MnKTtcbiAgICBjb25zb2xlLmxvZygnICAgIC0gRXh0cmVtZSBzY2FsYWJpbGl0eSBuZWVkcycpO1xuICAgIGNvbnNvbGUubG9nKCcgICAgLSBNaW5pbWFsIG9wZXJhdGlvbmFsIG92ZXJoZWFkJyk7XG4gICAgY29uc29sZS5sb2coJyAgICAtIFJlYWwtdGltZSBhbmFseXRpY3MnKTtcblxuICAgIGNvbnNvbGUubG9nKCdcXG4nICsgJz0nLnJlcGVhdCg4MCkpO1xuICB9XG59XG5cbi8vIFJ1biBhbmFseXNpcyBpZiBleGVjdXRlZCBkaXJlY3RseVxuaWYgKHJlcXVpcmUubWFpbiA9PT0gbW9kdWxlKSB7XG4gIGNvbnN0IGFuYWx5c2lzID0gbmV3IENvbm5lY3Rpb25Qb29saW5nQW5hbHlzaXMoKTtcbiAgY29uc3QgcmVwb3J0ID0gYW5hbHlzaXMuZ2VuZXJhdGVSZXBvcnQoKTtcbiAgYW5hbHlzaXMucHJpbnRSZXBvcnQocmVwb3J0KTtcbiAgYW5hbHlzaXMucHJpbnRDb21wYXJpc29uKCk7XG59XG5cbmV4cG9ydCBkZWZhdWx0IENvbm5lY3Rpb25Qb29saW5nQW5hbHlzaXM7XG4iXX0=