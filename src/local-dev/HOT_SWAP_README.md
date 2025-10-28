# Hot-Swap Deployment System

The Hot-Swap Deployment System provides zero-downtime deployment capabilities for Lambda functions during local development. It enables rapid development cycles by automatically detecting code changes, building, and deploying functions without restarting the entire local stack.

## Features

- **Zero-Downtime Deployment**: Update running Lambda functions without service interruption
- **Automatic Change Detection**: File watcher monitors source code changes
- **Build Integration**: Seamless integration with the build system
- **Health Monitoring**: Continuous health checks and performance monitoring
- **Rollback Capabilities**: Automatic rollback on deployment failures
- **Batch Operations**: Support for batch hot-swapping multiple functions
- **Performance Validation**: Response time and resource usage validation
- **Alert System**: Configurable alerts for health and performance issues

## Architecture

The hot-swap system consists of several interconnected components:

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   File Watcher  │───▶│  Hot-Swap Service │───▶│  SAM Local Mgr  │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                        │                        │
         ▼                        ▼                        ▼
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│  Build Manager  │    │ Deployment       │    │ Lambda Functions│
│                 │    │ Validator        │    │                 │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                        │
         ▼                        ▼
┌─────────────────┐    ┌──────────────────┐
│ Health Monitor  │    │ Alert System     │
│                 │    │                  │
└─────────────────┘    └──────────────────┘
```

## Components

### 1. HotSwapService
Core service that orchestrates the hot-swap process:
- Detects file changes through FileWatcher
- Triggers builds through BuildManager
- Deploys functions through SAMLocalManager
- Manages rollback operations

### 2. DeploymentValidator
Validates deployments and performs health checks:
- Basic health checks (endpoint availability, response validation)
- Custom health checks (configurable endpoints and payloads)
- Performance validation (response time, resource usage)
- Schema validation

### 3. DeploymentHealthMonitor
Continuous monitoring and alerting:
- Periodic health checks
- Performance metrics collection
- Alert generation based on thresholds
- Automatic rollback recommendations

### 4. HotSwapManager
High-level manager that coordinates all components:
- Configuration management
- Event forwarding
- Status reporting
- Lifecycle management

## Usage

### Basic Setup

```typescript
import { HotSwapManager } from './hot-swap-manager';
import { BuildManager } from './build-manager';
import { SAMLocalManager } from './sam-manager';
import { FileWatcher } from './file-watcher';

// Initialize dependencies
const buildManager = new BuildManager(buildConfig);
const samManager = new SAMLocalManager(samConfig);
const fileWatcher = new FileWatcher(watcherConfig);

// Create hot-swap manager
const hotSwapManager = new HotSwapManager(
  buildManager,
  samManager,
  fileWatcher,
  {
    enableAutoSwap: true,
    enableHealthMonitoring: true,
    enableValidation: true
  }
);

// Initialize and start
await hotSwapManager.initialize();
await hotSwapManager.start();
```

### Manual Operations

```typescript
// Manual hot-swap
const swapResult = await hotSwapManager.swapFunction('my-function');
console.log(`Swap ${swapResult.success ? 'succeeded' : 'failed'} in ${swapResult.totalTime}ms`);

// Batch hot-swap
const batchResults = await hotSwapManager.swapFunctions(['func1', 'func2']);

// Manual validation
const validationResult = await hotSwapManager.validateFunction('my-function');
console.log(`Validation ${validationResult.success ? 'passed' : 'failed'}`);
```

### Event Handling

```typescript
// Listen for hot-swap events
hotSwapManager.on('swapStarted', (event) => {
  console.log(`Hot-swap started: ${event.functionName}`);
});

hotSwapManager.on('swapCompleted', (event) => {
  if (event.success) {
    console.log(`✅ ${event.functionName} swapped in ${event.totalTime}ms`);
  } else {
    console.log(`❌ ${event.functionName} swap failed: ${event.error}`);
  }
});

// Listen for health alerts
hotSwapManager.on('alertCreated', (alert) => {
  console.log(`🚨 Alert: ${alert.message} (${alert.functionName})`);
});

// Listen for auto-rollback events
hotSwapManager.on('autoRollbackTriggered', (event) => {
  console.log(`🔄 Auto-rollback triggered for ${event.functionName}`);
});
```

## Configuration

### Hot-Swap Configuration

```typescript
const hotSwapConfig = {
  debounceMs: 2000,              // Debounce file changes
  maxRetries: 3,                 // Max retry attempts
  rollbackOnFailure: true,       // Auto-rollback on failure
  healthCheckTimeout: 10000,     // Health check timeout
  enableBatchSwap: true,         // Enable batch operations
  batchTimeoutMs: 5000          // Batch timeout
};
```

### Validation Configuration

```typescript
const validationConfig = {
  healthCheckTimeout: 10000,
  maxRetries: 3,
  retryDelay: 1000,
  enableSchemaValidation: true,
  enablePerformanceValidation: true,
  performanceThresholds: {
    maxResponseTime: 5000,       // 5 seconds
    maxMemoryUsage: 512 * 1024 * 1024, // 512MB
    maxCpuUsage: 80,            // 80%
    minSuccessRate: 95          // 95%
  },
  customHealthChecks: [
    {
      name: 'Custom Health Check',
      endpoint: '/health',
      method: 'GET',
      expectedStatus: 200,
      timeout: 5000
    }
  ]
};
```

### Health Monitor Configuration

```typescript
const healthMonitorConfig = {
  monitoringInterval: 30000,     // 30 seconds
  healthCheckTimeout: 10000,
  maxConsecutiveFailures: 3,
  autoRollbackEnabled: true,
  alertThresholds: {
    responseTimeWarning: 3000,   // 3 seconds
    responseTimeError: 5000,     // 5 seconds
    errorRateWarning: 5,         // 5%
    errorRateError: 10,          // 10%
    availabilityWarning: 98,     // 98%
    availabilityError: 95        // 95%
  },
  retentionPeriod: 24 * 60 * 60 * 1000 // 24 hours
};
```

## Status and Monitoring

### Get System Status

```typescript
const status = hotSwapManager.getStatus();
console.log('Hot-swap enabled:', status.hotSwapStatus.isEnabled);
console.log('Active swaps:', status.activeSwaps.length);
console.log('Overall health:', status.lastMonitoringReport?.overallHealth);
```

### Get Histories

```typescript
// Get swap history
const swapHistory = hotSwapManager.getSwapHistory(10); // Last 10 swaps

// Get validation history
const validationHistory = hotSwapManager.getValidationHistory('my-function', 5);

// Get health statuses
const healthStatuses = hotSwapManager.getHealthStatuses();

// Get active alerts
const alerts = hotSwapManager.getActiveAlerts();
```

## Best Practices

### 1. Configuration
- Set appropriate debounce times to avoid excessive builds
- Configure realistic performance thresholds
- Enable rollback for critical environments
- Use batch operations for related changes

### 2. Monitoring
- Monitor health check results regularly
- Set up appropriate alert thresholds
- Review swap history for performance trends
- Address alerts promptly

### 3. Development Workflow
- Make small, incremental changes
- Test functions after hot-swaps
- Monitor performance impact
- Use manual validation for critical changes

### 4. Error Handling
- Review failed swap logs
- Check rollback status after failures
- Validate health checks are appropriate
- Monitor consecutive failure counts

## Troubleshooting

### Common Issues

1. **Hot-swap fails consistently**
   - Check build errors in build manager
   - Verify SAM Local is running
   - Check function health endpoints
   - Review validation configuration

2. **Performance alerts**
   - Check function resource usage
   - Review response time trends
   - Validate performance thresholds
   - Monitor system resources

3. **Health checks failing**
   - Verify function endpoints exist
   - Check custom health check configuration
   - Review function logs
   - Validate SAM Local connectivity

4. **Rollback issues**
   - Check snapshot availability
   - Review rollback logs
   - Verify SAM Local restart capability
   - Check function artifact integrity

### Debug Mode

Enable debug logging for detailed information:

```typescript
// Set log level to debug
process.env.LOG_LEVEL = 'debug';

// Or configure logger directly
import { createLogger } from '../../shared/logger';
const logger = createLogger('hot-swap-debug');
logger.setLevel('debug');
```

## Integration with API Explorer

The hot-swap system integrates with the API Explorer to provide:
- Real-time swap status indicators
- Health check results display
- Performance metrics visualization
- Alert notifications
- Manual swap controls

Access the enhanced API Explorer at: `http://localhost:8080/api-explorer-normalized.html`

## Performance Considerations

- **Build Performance**: Use incremental builds and parallel processing
- **Deployment Speed**: Optimize SAM Local restart times
- **Health Check Frequency**: Balance monitoring accuracy with resource usage
- **Memory Usage**: Monitor snapshot storage and cleanup old data
- **Network Overhead**: Minimize health check payload sizes

## Security Considerations

- **Local Environment Only**: System designed for local development only
- **No Production Use**: Never use in production environments
- **Credential Management**: Use local-only credentials
- **Network Access**: Restrict to localhost interfaces
- **Data Sensitivity**: Avoid sensitive data in test payloads

## Future Enhancements

- **Advanced Rollback Strategies**: Blue-green deployments, canary releases
- **Performance Profiling**: Detailed performance analysis and optimization suggestions
- **Integration Testing**: Automated integration test execution after swaps
- **Dependency Management**: Smart dependency change detection
- **Multi-Service Coordination**: Coordinate swaps across dependent services