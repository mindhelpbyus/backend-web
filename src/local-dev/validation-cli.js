#!/usr/bin/env node
"use strict";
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
const commander_1 = require("commander");
const api_validator_1 = require("./api-validator");
const validation_reporter_1 = require("./validation-reporter");
const performance_benchmarker_1 = require("./performance-benchmarker");
const test_data_scenarios_1 = require("./test-data-scenarios");
const logger_1 = require("../shared/logger");
const config_manager_1 = require("./config-manager");
const logger = (0, logger_1.createLogger)('validation-cli');
const program = new commander_1.Command();
program
    .name('api-validator')
    .description('API Validation and Performance Testing CLI')
    .version('1.0.0');
// Validate command
program
    .command('validate')
    .description('Run API validation tests')
    .option('-u, --url <url>', 'Base URL for API testing', `http://localhost:${config_manager_1.configManager.get('server.proxyPort', 3001)}`)
    .option('-s, --suite <suite>', 'Test suite to run (all, basic-info, profile, services, availability, aggregation)')
    .option('-f, --format <format>', 'Report format (console, json, html, csv)', 'console')
    .option('-o, --output <dir>', 'Output directory for reports', './reports')
    .option('--timeout <ms>', 'Request timeout in milliseconds', '30000')
    .option('--retries <count>', 'Number of retries for failed requests', '1')
    .action(async (options) => {
    try {
        logger.info('Starting API validation', options);
        const validator = new api_validator_1.APIValidator(options.url);
        const reporter = new validation_reporter_1.ValidationReporter({
            outputDir: options.output,
            formats: [options.format]
        });
        let report;
        if (options.suite && options.suite !== 'all') {
            report = await validator.runTestSuite(options.suite);
        }
        else {
            report = await validator.runAllTests();
        }
        // Generate reports
        const files = await reporter.generateReports(report);
        if (options.format === 'console') {
            console.log(validator.generateReport(report, 'console'));
        }
        else {
            console.log(`\nReports generated:`);
            files.forEach(file => console.log(`  - ${file}`));
        }
        // Exit with error code if tests failed
        if (report.failed > 0) {
            process.exit(1);
        }
    }
    catch (error) {
        logger.error('Validation failed', {}, error);
        console.error(`Error: ${error}`);
        process.exit(1);
    }
});
// Benchmark command
program
    .command('benchmark')
    .description('Run performance benchmarks')
    .option('-u, --url <url>', 'Base URL for API testing', `http://localhost:${config_manager_1.configManager.get('server.proxyPort', 3001)}`)
    .option('-w, --warmup <count>', 'Number of warmup requests', '10')
    .option('-r, --requests <count>', 'Number of benchmark requests', '100')
    .option('-c, --concurrency <count>', 'Concurrent requests', '5')
    .option('-o, --output <dir>', 'Output directory for reports', './reports')
    .option('--save-baseline', 'Save results as baseline for regression testing')
    .action(async (options) => {
    try {
        logger.info('Starting performance benchmark', options);
        const benchmarker = new performance_benchmarker_1.PerformanceBenchmarker(options.url);
        const config = {
            warmupRequests: parseInt(options.warmup),
            benchmarkRequests: parseInt(options.requests),
            concurrency: parseInt(options.concurrency)
        };
        const report = await benchmarker.runBenchmark(config);
        // Save report
        const filename = options.saveBaseline ? 'baseline-benchmark.json' : undefined;
        const filepath = await benchmarker.saveBenchmarkReport(report, filename);
        console.log('\n=== PERFORMANCE BENCHMARK RESULTS ===');
        console.log(`Total Endpoints: ${report.summary.totalEndpoints}`);
        console.log(`Total Requests: ${report.summary.totalRequests}`);
        console.log(`Success Rate: ${report.summary.overallSuccessRate.toFixed(1)}%`);
        console.log(`Average Response Time: ${report.summary.overallAverageResponseTime.toFixed(0)}ms`);
        console.log(`Overall Throughput: ${report.summary.overallThroughput.toFixed(1)} req/sec`);
        console.log(`Threshold Violations: ${report.summary.thresholdViolations}`);
        if (report.recommendations.length > 0) {
            console.log('\nRecommendations:');
            report.recommendations.forEach(rec => console.log(`  - ${rec}`));
        }
        console.log(`\nDetailed report saved to: ${filepath}`);
        // Exit with error code if there are threshold violations
        if (report.summary.thresholdViolations > 0) {
            process.exit(1);
        }
    }
    catch (error) {
        logger.error('Benchmark failed', {}, error);
        console.error(`Error: ${error}`);
        process.exit(1);
    }
});
// Regression command
program
    .command('regression')
    .description('Run regression testing against baseline')
    .option('-u, --url <url>', 'Base URL for API testing', `http://localhost:${config_manager_1.configManager.get('server.proxyPort', 3001)}`)
    .option('-b, --baseline <file>', 'Baseline benchmark file', './reports/baseline-benchmark.json')
    .option('-w, --warmup <count>', 'Number of warmup requests', '10')
    .option('-r, --requests <count>', 'Number of benchmark requests', '100')
    .option('-c, --concurrency <count>', 'Concurrent requests', '5')
    .option('--response-time-tolerance <percent>', 'Response time increase tolerance (%)', '20')
    .option('--throughput-tolerance <percent>', 'Throughput decrease tolerance (%)', '20')
    .option('--error-rate-tolerance <percent>', 'Error rate increase tolerance (%)', '5')
    .option('--critical-endpoints <endpoints>', 'Comma-separated list of critical endpoints')
    .action(async (options) => {
    try {
        logger.info('Starting regression testing', options);
        const benchmarker = new performance_benchmarker_1.PerformanceBenchmarker(options.url);
        const benchmarkConfig = {
            warmupRequests: parseInt(options.warmup),
            benchmarkRequests: parseInt(options.requests),
            concurrency: parseInt(options.concurrency)
        };
        const regressionConfig = {
            baselineFile: options.baseline,
            tolerances: {
                responseTimeIncrease: parseFloat(options.responseTimeTolerance),
                throughputDecrease: parseFloat(options.throughputTolerance),
                errorRateIncrease: parseFloat(options.errorRateTolerance)
            },
            criticalEndpoints: options.criticalEndpoints ? options.criticalEndpoints.split(',') : []
        };
        // Run current benchmark
        const currentReport = await benchmarker.runBenchmark(benchmarkConfig);
        // Run regression test
        const regressionReport = await benchmarker.runRegressionTest(currentReport, regressionConfig);
        console.log('\n=== REGRESSION TEST RESULTS ===');
        console.log(`Status: ${regressionReport.summary.overallStatus.toUpperCase()}`);
        console.log(`Total Regressions: ${regressionReport.summary.totalRegressions}`);
        console.log(`Critical Regressions: ${regressionReport.summary.criticalRegressions}`);
        console.log(`Improvements: ${regressionReport.summary.totalImprovements}`);
        if (regressionReport.regressions.length > 0) {
            console.log('\nRegressions:');
            regressionReport.regressions.forEach(reg => {
                console.log(`  ${reg.severity.toUpperCase()}: ${reg.endpoint} - ${reg.metric}`);
                console.log(`    Baseline: ${reg.baseline.toFixed(2)}, Current: ${reg.current.toFixed(2)}`);
                console.log(`    Change: ${reg.changePercentage.toFixed(1)}%`);
            });
        }
        if (regressionReport.improvements.length > 0) {
            console.log('\nImprovements:');
            regressionReport.improvements.forEach(imp => {
                console.log(`  ${imp.endpoint} - ${imp.metric}: ${Math.abs(imp.changePercentage).toFixed(1)}% better`);
            });
        }
        // Exit with error code if there are critical regressions
        if (regressionReport.summary.overallStatus === 'fail') {
            process.exit(1);
        }
    }
    catch (error) {
        logger.error('Regression testing failed', {}, error);
        console.error(`Error: ${error}`);
        process.exit(1);
    }
});
// Seed data command
program
    .command('seed')
    .description('Seed test data for validation')
    .option('-d, --dataset <name>', 'Dataset to seed (basic, comprehensive, edge-cases)', 'basic')
    .option('--clear', 'Clear existing data before seeding')
    .action(async (options) => {
    try {
        logger.info('Starting data seeding', options);
        const seeder = new test_data_scenarios_1.TestDataSeeder();
        if (options.clear) {
            await seeder.clearAllData();
            console.log('Existing data cleared');
        }
        let dataSet;
        switch (options.dataset) {
            case 'comprehensive':
                dataSet = seeder.getComprehensiveTestDataSet();
                break;
            case 'edge-cases':
                dataSet = seeder.getEdgeCasesTestDataSet();
                break;
            case 'basic':
            default:
                dataSet = seeder.getBasicTestDataSet();
                break;
        }
        await seeder.seedData(dataSet);
        console.log(`\nTest data seeded successfully:`);
        console.log(`  Dataset: ${dataSet.name}`);
        console.log(`  Doctors: ${dataSet.doctors.length}`);
        console.log(`  Description: ${dataSet.description}`);
        // Validate data integrity
        const integrity = await seeder.validateDataIntegrity();
        if (integrity.isValid) {
            console.log('  Data integrity: ✓ Valid');
        }
        else {
            console.log('  Data integrity: ✗ Issues found');
            integrity.errors.forEach(error => console.log(`    Error: ${error}`));
            integrity.warnings.forEach(warning => console.log(`    Warning: ${warning}`));
        }
    }
    catch (error) {
        logger.error('Data seeding failed', {}, error);
        console.error(`Error: ${error}`);
        process.exit(1);
    }
});
// Status command
program
    .command('status')
    .description('Check API validation system status')
    .option('-u, --url <url>', 'Base URL for API testing', `http://localhost:${config_manager_1.configManager.get('server.proxyPort', 3001)}`)
    .action(async (options) => {
    try {
        const axios = await Promise.resolve().then(() => __importStar(require('axios')));
        console.log('=== API VALIDATION SYSTEM STATUS ===\n');
        // Check API server status
        try {
            const response = await axios.default.get(`${options.url}/health`, { timeout: 5000 });
            console.log('✓ API Server: Online');
            console.log(`  URL: ${options.url}`);
            console.log(`  Status: ${response.data.status}`);
            console.log(`  Environment: ${response.data.environment}`);
        }
        catch (error) {
            console.log('✗ API Server: Offline');
            console.log(`  URL: ${options.url}`);
            console.log(`  Error: ${error}`);
        }
        // Check configuration
        try {
            const config = config_manager_1.configManager.loadConfig();
            console.log('\n✓ Configuration: Loaded');
            console.log(`  Environment: ${config.name}`);
            console.log(`  DynamoDB: ${config.database.endpoint}`);
            console.log(`  Log Level: ${config.logging.level}`);
        }
        catch (error) {
            console.log('\n✗ Configuration: Error');
            console.log(`  Error: ${error}`);
        }
        // Check report directory
        const fs = await Promise.resolve().then(() => __importStar(require('fs')));
        const reportDir = './reports';
        if (fs.existsSync(reportDir)) {
            const files = fs.readdirSync(reportDir);
            const reportFiles = files.filter(f => f.includes('validation-report') || f.includes('benchmark-report'));
            console.log('\n✓ Reports Directory: Available');
            console.log(`  Location: ${reportDir}`);
            console.log(`  Report Files: ${reportFiles.length}`);
        }
        else {
            console.log('\n⚠ Reports Directory: Not found');
            console.log(`  Will be created on first report generation`);
        }
        // Check test data
        try {
            const seeder = new test_data_scenarios_1.TestDataSeeder();
            const integrity = await seeder.validateDataIntegrity();
            console.log('\n✓ Test Data: Available');
            console.log(`  Integrity: ${integrity.isValid ? 'Valid' : 'Issues found'}`);
            if (!integrity.isValid) {
                console.log(`  Errors: ${integrity.errors.length}`);
                console.log(`  Warnings: ${integrity.warnings.length}`);
            }
        }
        catch (error) {
            console.log('\n✗ Test Data: Error');
            console.log(`  Error: ${error}`);
        }
    }
    catch (error) {
        logger.error('Status check failed', {}, error);
        console.error(`Error: ${error}`);
        process.exit(1);
    }
});
// Clean command
program
    .command('clean')
    .description('Clean up old reports and test data')
    .option('--reports', 'Clean old report files')
    .option('--data', 'Clean test data')
    .option('--max-age <days>', 'Maximum age for reports in days', '30')
    .action(async (options) => {
    try {
        logger.info('Starting cleanup', options);
        if (options.reports) {
            const reporter = new validation_reporter_1.ValidationReporter();
            const deletedCount = reporter.cleanupOldReports(parseInt(options.maxAge));
            console.log(`Cleaned up ${deletedCount} old report files`);
        }
        if (options.data) {
            const seeder = new test_data_scenarios_1.TestDataSeeder();
            await seeder.clearAllData();
            console.log('Test data cleared');
        }
        if (!options.reports && !options.data) {
            console.log('No cleanup options specified. Use --reports or --data');
        }
    }
    catch (error) {
        logger.error('Cleanup failed', {}, error);
        console.error(`Error: ${error}`);
        process.exit(1);
    }
});
// Parse command line arguments
program.parse();
// If no command provided, show help
if (!process.argv.slice(2).length) {
    program.outputHelp();
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidmFsaWRhdGlvbi1jbGkuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJ2YWxpZGF0aW9uLWNsaS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFFQSx5Q0FBb0M7QUFDcEMsbURBQStDO0FBQy9DLCtEQUEyRDtBQUMzRCx1RUFBbUU7QUFDbkUsK0RBQXVEO0FBQ3ZELDZDQUFnRDtBQUNoRCxxREFBaUQ7QUFFakQsTUFBTSxNQUFNLEdBQUcsSUFBQSxxQkFBWSxFQUFDLGdCQUFnQixDQUFDLENBQUM7QUFDOUMsTUFBTSxPQUFPLEdBQUcsSUFBSSxtQkFBTyxFQUFFLENBQUM7QUFFOUIsT0FBTztLQUNKLElBQUksQ0FBQyxlQUFlLENBQUM7S0FDckIsV0FBVyxDQUFDLDRDQUE0QyxDQUFDO0tBQ3pELE9BQU8sQ0FBQyxPQUFPLENBQUMsQ0FBQztBQUVwQixtQkFBbUI7QUFDbkIsT0FBTztLQUNKLE9BQU8sQ0FBQyxVQUFVLENBQUM7S0FDbkIsV0FBVyxDQUFDLDBCQUEwQixDQUFDO0tBQ3ZDLE1BQU0sQ0FBQyxpQkFBaUIsRUFBRSwwQkFBMEIsRUFBRSxvQkFBb0IsOEJBQWEsQ0FBQyxHQUFHLENBQUMsa0JBQWtCLEVBQUUsSUFBSSxDQUFDLEVBQUUsQ0FBQztLQUN4SCxNQUFNLENBQUMscUJBQXFCLEVBQUUsbUZBQW1GLENBQUM7S0FDbEgsTUFBTSxDQUFDLHVCQUF1QixFQUFFLDBDQUEwQyxFQUFFLFNBQVMsQ0FBQztLQUN0RixNQUFNLENBQUMsb0JBQW9CLEVBQUUsOEJBQThCLEVBQUUsV0FBVyxDQUFDO0tBQ3pFLE1BQU0sQ0FBQyxnQkFBZ0IsRUFBRSxpQ0FBaUMsRUFBRSxPQUFPLENBQUM7S0FDcEUsTUFBTSxDQUFDLG1CQUFtQixFQUFFLHVDQUF1QyxFQUFFLEdBQUcsQ0FBQztLQUN6RSxNQUFNLENBQUMsS0FBSyxFQUFFLE9BQU8sRUFBRSxFQUFFO0lBQ3hCLElBQUksQ0FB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QyxDQUFDO1FBQzFDLE9BQU8sQ0FBQyxLQUFLLENBQUMsVUFBVSxLQUFLLEVBQUUsQ0FBQyxDQUFDO1FBQ2pDLE9BQU8sQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUM7SUFDbEIsQ0FBQztBQUNILENBQUMsQ0FBQyxDQUFDO0FBRUwsK0JBQStCO0FBQy9CLE9BQU8sQ0FBQyxLQUFLLEVBQUUsQ0FBQztBQUVoQixvQ0FBb0M7QUFDcEMsSUFBSSxDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUMsQ0FBQyxDQUFDLE1BQU0sRUFBRSxDQUFDO0lBQ2xDLE9BQU8sQ0FBQyxVQUFVLEVBQUUsQ0FBQztBQUN2QixDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiIyEvdXNyL2Jpbi9lbnYgbm9kZVxuXG5pbXBvcnQgeyBDb21tYW5kIH0gZnJvbSAnY29tbWFuZGVyJztcbmltcG9ydCB7IEFQSVZhbGlkYXRvciB9IGZyb20gJy4vYXBpLXZhbGlkYXRvcic7XG5pbXBvcnQgeyBWYWxpZGF0aW9uUmVwb3J0ZXIgfSBmcm9tICcuL3ZhbGlkYXRpb24tcmVwb3J0ZXInO1xuaW1wb3J0IHsgUGVyZm9ybWFuY2VCZW5jaG1hcmtlciB9IGZyb20gJy4vcGVyZm9ybWFuY2UtYmVuY2htYXJrZXInO1xuaW1wb3J0IHsgVGVzdERhdGFTZWVkZXIgfSBmcm9tICcuL3Rlc3QtZGF0YS1zY2VuYXJpb3MnO1xuaW1wb3J0IHsgY3JlYXRlTG9nZ2VyIH0gZnJvbSAnLi4vc2hhcmVkL2xvZ2dlcic7XG5pbXBvcnQgeyBjb25maWdNYW5hZ2VyIH0gZnJvbSAnLi9jb25maWctbWFuYWdlcic7XG5cbmNvbnN0IGxvZ2dlciA9IGNyZWF0ZUxvZ2dlcigndmFsaWRhdGlvbi1jbGknKTtcbmNvbnN0IHByb2dyYW0gPSBuZXcgQ29tbWFuZCgpO1xuXG5wcm9ncmFtXG4gIC5uYW1lKCdhcGktdmFsaWRhdG9yJylcbiAgLmRlc2NyaXB0aW9uKCdBUEkgVmFsaWRhdGlvbiBhbmQgUGVyZm9ybWFuY2UgVGVzdGluZyBDTEknKVxuICAudmVyc2lvbignMS4wLjAnKTtcblxuLy8gVmFsaWRhdGUgY29tbWFuZFxucHJvZ3JhbVxuICAuY29tbWFuZCgndmFsaWRhdGUnKVxuICAuZGVzY3JpcHRpb24oJ1J1biBBUEkgdmFsaWRhdGlvbiB0ZXN0cycpXG4gIC5vcHRpb24oJy11LCAtLXVybCA8dXJsPicsICdCYXNlIFVSTCBmb3IgQVBJIHRlc3RpbmcnLCBgaHR0cDovL2xvY2FsaG9zdDoke2NvbmZpZ01hbmFnZXIuZ2V0KCdzZXJ2ZXIucHJveHlQb3J0JywgMzAwMSl9YClcbiAgLm9wdGlvbignLXMsIC0tc3VpdGUgPHN1aXRlPicsICdUZXN0IHN1aXRlIHRvIHJ1biAoYWxsLCBiYXNpYy1pbmZvLCBwcm9maWxlLCBzZXJ2aWNlcywgYXZhaWxhYmlsaXR5LCBhZ2dyZWdhdGlvbiknKVxuICAub3B0aW9uKCctZiwgLS1mb3JtYXQgPGZvcm1hdD4nLCAnUmVwb3J0IGZvcm1hdCAoY29uc29sZSwganNvbiwgaHRtbCwgY3N2KScsICdjb25zb2xlJylcbiAgLm9wdGlvbignLW8sIC0tb3V0cHV0IDxkaXI+JywgJ091dHB1dCBkaXJlY3RvcnkgZm9yIHJlcG9ydHMnLCAnLi9yZXBvcnRzJylcbiAgLm9wdGlvbignLS10aW1lb3V0IDxtcz4nLCAnUmVxdWVzdCB0aW1lb3V0IGluIG1pbGxpc2Vjb25kcycsICczMDAwMCcpXG4gIC5vcHRpb24oJy0tcmV0cmllcyA8Y291bnQ+JywgJ051bWJlciBvZiByZXRyaWVzIGZvciBmYWlsZWQgcmVxdWVzdHMnLCAnMScpXG4gIC5hY3Rpb24oYXN5bmMgKG9wdGlvbnMpID0+IHtcbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIEFQSSB2YWxpZGF0aW9uJywgb3B0aW9ucyk7XG4gICAgICBcbiAgICAgIGNvbnN0IHZhbGlkYXRvciA9IG5ldyBBUElWYWxpZGF0b3Iob3B0aW9ucy51cmwpO1xuICAgICAgY29uc3QgcmVwb3J0ZXIgPSBuZXcgVmFsaWRhdGlvblJlcG9ydGVyKHtcbiAgICAgICAgb3V0cHV0RGlyOiBvcHRpb25zLm91dHB1dCxcbiAgICAgICAgZm9ybWF0czogW29wdGlvbnMuZm9ybWF0XVxuICAgICAgfSk7XG5cbiAgICAgIGxldCByZXBvcnQ7XG4gICAgICBpZiAob3B0aW9ucy5zdWl0ZSAmJiBvcHRpb25zLnN1aXRlICE9PSAnYWxsJykge1xuICAgICAgICByZXBvcnQgPSBhd2FpdCB2YWxpZGF0b3IucnVuVGVzdFN1aXRlKG9wdGlvbnMuc3VpdGUpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgcmVwb3J0ID0gYXdhaXQgdmFsaWRhdG9yLnJ1bkFsbFRlc3RzKCk7XG4gICAgICB9XG5cbiAgICAgIC8vIEdlbmVyYXRlIHJlcG9ydHNcbiAgICAgIGNvbnN0IGZpbGVzID0gYXdhaXQgcmVwb3J0ZXIuZ2VuZXJhdGVSZXBvcnRzKHJlcG9ydCk7XG4gICAgICBcbiAgICAgIGlmIChvcHRpb25zLmZvcm1hdCA9PT0gJ2NvbnNvbGUnKSB7XG4gICAgICAgIGNvbnNvbGUubG9nKHZhbGlkYXRvci5nZW5lcmF0ZVJlcG9ydChyZXBvcnQsICdjb25zb2xlJykpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc29sZS5sb2coYFxcblJlcG9ydHMgZ2VuZXJhdGVkOmApO1xuICAgICAgICBmaWxlcy5mb3JFYWNoKGZpbGUgPT4gY29uc29sZS5sb2coYCAgLSAke2ZpbGV9YCkpO1xuICAgICAgfVxuXG4gICAgICAvLyBFeGl0IHdpdGggZXJyb3IgY29kZSBpZiB0ZXN0cyBmYWlsZWRcbiAgICAgIGlmIChyZXBvcnQuZmFpbGVkID4gMCkge1xuICAgICAgICBwcm9jZXNzLmV4aXQoMSk7XG4gICAgICB9XG5cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdWYWxpZGF0aW9uIGZhaWxlZCcsIHt9LCBlcnJvcik7XG4gICAgICBjb25zb2xlLmVycm9yKGBFcnJvcjogJHtlcnJvcn1gKTtcbiAgICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgICB9XG4gIH0pO1xuXG4vLyBCZW5jaG1hcmsgY29tbWFuZFxucHJvZ3JhbVxuICAuY29tbWFuZCgnYmVuY2htYXJrJylcbiAgLmRlc2NyaXB0aW9uKCdSdW4gcGVyZm9ybWFuY2UgYmVuY2htYXJrcycpXG4gIC5vcHRpb24oJy11LCAtLXVybCA8dXJsPicsICdCYXNlIFVSTCBmb3IgQVBJIHRlc3RpbmcnLCBgaHR0cDovL2xvY2FsaG9zdDoke2NvbmZpZ01hbmFnZXIuZ2V0KCdzZXJ2ZXIucHJveHlQb3J0JywgMzAwMSl9YClcbiAgLm9wdGlvbignLXcsIC0td2FybXVwIDxjb3VudD4nLCAnTnVtYmVyIG9mIHdhcm11cCByZXF1ZXN0cycsICcxMCcpXG4gIC5vcHRpb24oJy1yLCAtLXJlcXVlc3RzIDxjb3VudD4nLCAnTnVtYmVyIG9mIGJlbmNobWFyayByZXF1ZXN0cycsICcxMDAnKVxuICAub3B0aW9uKCctYywgLS1jb25jdXJyZW5jeSA8Y291bnQ+JywgJ0NvbmN1cnJlbnQgcmVxdWVzdHMnLCAnNScpXG4gIC5vcHRpb24oJy1vLCAtLW91dHB1dCA8ZGlyPicsICdPdXRwdXQgZGlyZWN0b3J5IGZvciByZXBvcnRzJywgJy4vcmVwb3J0cycpXG4gIC5vcHRpb24oJy0tc2F2ZS1iYXNlbGluZScsICdTYXZlIHJlc3VsdHMgYXMgYmFzZWxpbmUgZm9yIHJlZ3Jlc3Npb24gdGVzdGluZycpXG4gIC5hY3Rpb24oYXN5bmMgKG9wdGlvbnMpID0+IHtcbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIHBlcmZvcm1hbmNlIGJlbmNobWFyaycsIG9wdGlvbnMpO1xuICAgICAgXG4gICAgICBjb25zdCBiZW5jaG1hcmtlciA9IG5ldyBQZXJmb3JtYW5jZUJlbmNobWFya2VyKG9wdGlvbnMudXJsKTtcbiAgICAgIFxuICAgICAgY29uc3QgY29uZmlnID0ge1xuICAgICAgICB3YXJtdXBSZXF1ZXN0czogcGFyc2VJbnQob3B0aW9ucy53YXJtdXApLFxuICAgICAgICBiZW5jaG1hcmtSZXF1ZXN0czogcGFyc2VJbnQob3B0aW9ucy5yZXF1ZXN0cyksXG4gICAgICAgIGNvbmN1cnJlbmN5OiBwYXJzZUludChvcHRpb25zLmNvbmN1cnJlbmN5KVxuICAgICAgfTtcblxuICAgICAgY29uc3QgcmVwb3J0ID0gYXdhaXQgYmVuY2htYXJrZXIucnVuQmVuY2htYXJrKGNvbmZpZyk7XG4gICAgICBcbiAgICAgIC8vIFNhdmUgcmVwb3J0XG4gICAgICBjb25zdCBmaWxlbmFtZSA9IG9wdGlvbnMuc2F2ZUJhc2VsaW5lID8gJ2Jhc2VsaW5lLWJlbmNobWFyay5qc29uJyA6IHVuZGVmaW5lZDtcbiAgICAgIGNvbnN0IGZpbGVwYXRoID0gYXdhaXQgYmVuY2htYXJrZXIuc2F2ZUJlbmNobWFya1JlcG9ydChyZXBvcnQsIGZpbGVuYW1lKTtcbiAgICAgIFxuICAgICAgY29uc29sZS5sb2coJ1xcbj09PSBQRVJGT1JNQU5DRSBCRU5DSE1BUksgUkVTVUxUUyA9PT0nKTtcbiAgICAgIGNvbnNvbGUubG9nKGBUb3RhbCBFbmRwb2ludHM6ICR7cmVwb3J0LnN1bW1hcnkudG90YWxFbmRwb2ludHN9YCk7XG4gICAgICBjb25zb2xlLmxvZyhgVG90YWwgUmVxdWVzdHM6ICR7cmVwb3J0LnN1bW1hcnkudG90YWxSZXF1ZXN0c31gKTtcbiAgICAgIGNvbnNvbGUubG9nKGBTdWNjZXNzIFJhdGU6ICR7cmVwb3J0LnN1bW1hcnkub3ZlcmFsbFN1Y2Nlc3NSYXRlLnRvRml4ZWQoMSl9JWApO1xuICAgICAgY29uc29sZS5sb2coYEF2ZXJhZ2UgUmVzcG9uc2UgVGltZTogJHtyZXBvcnQuc3VtbWFyeS5vdmVyYWxsQXZlcmFnZVJlc3BvbnNlVGltZS50b0ZpeGVkKDApfW1zYCk7XG4gICAgICBjb25zb2xlLmxvZyhgT3ZlcmFsbCBUaHJvdWdocHV0OiAke3JlcG9ydC5zdW1tYXJ5Lm92ZXJhbGxUaHJvdWdocHV0LnRvRml4ZWQoMSl9IHJlcS9zZWNgKTtcbiAgICAgIGNvbnNvbGUubG9nKGBUaHJlc2hvbGQgVmlvbGF0aW9uczogJHtyZXBvcnQuc3VtbWFyeS50aHJlc2hvbGRWaW9sYXRpb25zfWApO1xuICAgICAgXG4gICAgICBpZiAocmVwb3J0LnJlY29tbWVuZGF0aW9ucy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCdcXG5SZWNvbW1lbmRhdGlvbnM6Jyk7XG4gICAgICAgIHJlcG9ydC5yZWNvbW1lbmRhdGlvbnMuZm9yRWFjaChyZWMgPT4gY29uc29sZS5sb2coYCAgLSAke3JlY31gKSk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIGNvbnNvbGUubG9nKGBcXG5EZXRhaWxlZCByZXBvcnQgc2F2ZWQgdG86ICR7ZmlsZXBhdGh9YCk7XG5cbiAgICAgIC8vIEV4aXQgd2l0aCBlcnJvciBjb2RlIGlmIHRoZXJlIGFyZSB0aHJlc2hvbGQgdmlvbGF0aW9uc1xuICAgICAgaWYgKHJlcG9ydC5zdW1tYXJ5LnRocmVzaG9sZFZpb2xhdGlvbnMgPiAwKSB7XG4gICAgICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgICAgIH1cblxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0JlbmNobWFyayBmYWlsZWQnLCB7fSwgZXJyb3IpO1xuICAgICAgY29uc29sZS5lcnJvcihgRXJyb3I6ICR7ZXJyb3J9YCk7XG4gICAgICBwcm9jZXNzLmV4aXQoMSk7XG4gICAgfVxuICB9KTtcblxuLy8gUmVncmVzc2lvbiBjb21tYW5kXG5wcm9ncmFtXG4gIC5jb21tYW5kKCdyZWdyZXNzaW9uJylcbiAgLmRlc2NyaXB0aW9uKCdSdW4gcmVncmVzc2lvbiB0ZXN0aW5nIGFnYWluc3QgYmFzZWxpbmUnKVxuICAub3B0aW9uKCctdSwgLS11cmwgPHVybD4nLCAnQmFzZSBVUkwgZm9yIEFQSSB0ZXN0aW5nJywgYGh0dHA6Ly9sb2NhbGhvc3Q6JHtjb25maWdNYW5hZ2VyLmdldCgnc2VydmVyLnByb3h5UG9ydCcsIDMwMDEpfWApXG4gIC5vcHRpb24oJy1iLCAtLWJhc2VsaW5lIDxmaWxlPicsICdCYXNlbGluZSBiZW5jaG1hcmsgZmlsZScsICcuL3JlcG9ydHMvYmFzZWxpbmUtYmVuY2htYXJrLmpzb24nKVxuICAub3B0aW9uKCctdywgLS13YXJtdXAgPGNvdW50PicsICdOdW1iZXIgb2Ygd2FybXVwIHJlcXVlc3RzJywgJzEwJylcbiAgLm9wdGlvbignLXIsIC0tcmVxdWVzdHMgPGNvdW50PicsICdOdW1iZXIgb2YgYmVuY2htYXJrIHJlcXVlc3RzJywgJzEwMCcpXG4gIC5vcHRpb24oJy1jLCAtLWNvbmN1cnJlbmN5IDxjb3VudD4nLCAnQ29uY3VycmVudCByZXF1ZXN0cycsICc1JylcbiAgLm9wdGlvbignLS1yZXNwb25zZS10aW1lLXRvbGVyYW5jZSA8cGVyY2VudD4nLCAnUmVzcG9uc2UgdGltZSBpbmNyZWFzZSB0b2xlcmFuY2UgKCUpJywgJzIwJylcbiAgLm9wdGlvbignLS10aHJvdWdocHV0LXRvbGVyYW5jZSA8cGVyY2VudD4nLCAnVGhyb3VnaHB1dCBkZWNyZWFzZSB0b2xlcmFuY2UgKCUpJywgJzIwJylcbiAgLm9wdGlvbignLS1lcnJvci1yYXRlLXRvbGVyYW5jZSA8cGVyY2VudD4nLCAnRXJyb3IgcmF0ZSBpbmNyZWFzZSB0b2xlcmFuY2UgKCUpJywgJzUnKVxuICAub3B0aW9uKCctLWNyaXRpY2FsLWVuZHBvaW50cyA8ZW5kcG9pbnRzPicsICdDb21tYS1zZXBhcmF0ZWQgbGlzdCBvZiBjcml0aWNhbCBlbmRwb2ludHMnKVxuICAuYWN0aW9uKGFzeW5jIChvcHRpb25zKSA9PiB7XG4gICAgdHJ5IHtcbiAgICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyByZWdyZXNzaW9uIHRlc3RpbmcnLCBvcHRpb25zKTtcbiAgICAgIFxuICAgICAgY29uc3QgYmVuY2htYXJrZXIgPSBuZXcgUGVyZm9ybWFuY2VCZW5jaG1hcmtlcihvcHRpb25zLnVybCk7XG4gICAgICBcbiAgICAgIGNvbnN0IGJlbmNobWFya0NvbmZpZyA9IHtcbiAgICAgICAgd2FybXVwUmVxdWVzdHM6IHBhcnNlSW50KG9wdGlvbnMud2FybXVwKSxcbiAgICAgICAgYmVuY2htYXJrUmVxdWVzdHM6IHBhcnNlSW50KG9wdGlvbnMucmVxdWVzdHMpLFxuICAgICAgICBjb25jdXJyZW5jeTogcGFyc2VJbnQob3B0aW9ucy5jb25jdXJyZW5jeSlcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IHJlZ3Jlc3Npb25Db25maWcgPSB7XG4gICAgICAgIGJhc2VsaW5lRmlsZTogb3B0aW9ucy5iYXNlbGluZSxcbiAgICAgICAgdG9sZXJhbmNlczoge1xuICAgICAgICAgIHJlc3BvbnNlVGltZUluY3JlYXNlOiBwYXJzZUZsb2F0KG9wdGlvbnMucmVzcG9uc2VUaW1lVG9sZXJhbmNlKSxcbiAgICAgICAgICB0aHJvdWdocHV0RGVjcmVhc2U6IHBhcnNlRmxvYXQob3B0aW9ucy50aHJvdWdocHV0VG9sZXJhbmNlKSxcbiAgICAgICAgICBlcnJvclJhdGVJbmNyZWFzZTogcGFyc2VGbG9hdChvcHRpb25zLmVycm9yUmF0ZVRvbGVyYW5jZSlcbiAgICAgICAgfSxcbiAgICAgICAgY3JpdGljYWxFbmRwb2ludHM6IG9wdGlvbnMuY3JpdGljYWxFbmRwb2ludHMgPyBvcHRpb25zLmNyaXRpY2FsRW5kcG9pbnRzLnNwbGl0KCcsJykgOiBbXVxuICAgICAgfTtcblxuICAgICAgLy8gUnVuIGN1cnJlbnQgYmVuY2htYXJrXG4gICAgICBjb25zdCBjdXJyZW50UmVwb3J0ID0gYXdhaXQgYmVuY2htYXJrZXIucnVuQmVuY2htYXJrKGJlbmNobWFya0NvbmZpZyk7XG4gICAgICBcbiAgICAgIC8vIFJ1biByZWdyZXNzaW9uIHRlc3RcbiAgICAgIGNvbnN0IHJlZ3Jlc3Npb25SZXBvcnQgPSBhd2FpdCBiZW5jaG1hcmtlci5ydW5SZWdyZXNzaW9uVGVzdChjdXJyZW50UmVwb3J0LCByZWdyZXNzaW9uQ29uZmlnKTtcbiAgICAgIFxuICAgICAgY29uc29sZS5sb2coJ1xcbj09PSBSRUdSRVNTSU9OIFRFU1QgUkVTVUxUUyA9PT0nKTtcbiAgICAgIGNvbnNvbGUubG9nKGBTdGF0dXM6ICR7cmVncmVzc2lvblJlcG9ydC5zdW1tYXJ5Lm92ZXJhbGxTdGF0dXMudG9VcHBlckNhc2UoKX1gKTtcbiAgICAgIGNvbnNvbGUubG9nKGBUb3RhbCBSZWdyZXNzaW9uczogJHtyZWdyZXNzaW9uUmVwb3J0LnN1bW1hcnkudG90YWxSZWdyZXNzaW9uc31gKTtcbiAgICAgIGNvbnNvbGUubG9nKGBDcml0aWNhbCBSZWdyZXNzaW9uczogJHtyZWdyZXNzaW9uUmVwb3J0LnN1bW1hcnkuY3JpdGljYWxSZWdyZXNzaW9uc31gKTtcbiAgICAgIGNvbnNvbGUubG9nKGBJbXByb3ZlbWVudHM6ICR7cmVncmVzc2lvblJlcG9ydC5zdW1tYXJ5LnRvdGFsSW1wcm92ZW1lbnRzfWApO1xuICAgICAgXG4gICAgICBpZiAocmVncmVzc2lvblJlcG9ydC5yZWdyZXNzaW9ucy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCdcXG5SZWdyZXNzaW9uczonKTtcbiAgICAgICAgcmVncmVzc2lvblJlcG9ydC5yZWdyZXNzaW9ucy5mb3JFYWNoKHJlZyA9PiB7XG4gICAgICAgICAgY29uc29sZS5sb2coYCAgJHtyZWcuc2V2ZXJpdHkudG9VcHBlckNhc2UoKX06ICR7cmVnLmVuZHBvaW50fSAtICR7cmVnLm1ldHJpY31gKTtcbiAgICAgICAgICBjb25zb2xlLmxvZyhgICAgIEJhc2VsaW5lOiAke3JlZy5iYXNlbGluZS50b0ZpeGVkKDIpfSwgQ3VycmVudDogJHtyZWcuY3VycmVudC50b0ZpeGVkKDIpfWApO1xuICAgICAgICAgIGNvbnNvbGUubG9nKGAgICAgQ2hhbmdlOiAke3JlZy5jaGFuZ2VQZXJjZW50YWdlLnRvRml4ZWQoMSl9JWApO1xuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgaWYgKHJlZ3Jlc3Npb25SZXBvcnQuaW1wcm92ZW1lbnRzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgY29uc29sZS5sb2coJ1xcbkltcHJvdmVtZW50czonKTtcbiAgICAgICAgcmVncmVzc2lvblJlcG9ydC5pbXByb3ZlbWVudHMuZm9yRWFjaChpbXAgPT4ge1xuICAgICAgICAgIGNvbnNvbGUubG9nKGAgICR7aW1wLmVuZHBvaW50fSAtICR7aW1wLm1ldHJpY306ICR7TWF0aC5hYnMoaW1wLmNoYW5nZVBlcmNlbnRhZ2UpLnRvRml4ZWQoMSl9JSBiZXR0ZXJgKTtcbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIC8vIEV4aXQgd2l0aCBlcnJvciBjb2RlIGlmIHRoZXJlIGFyZSBjcml0aWNhbCByZWdyZXNzaW9uc1xuICAgICAgaWYgKHJlZ3Jlc3Npb25SZXBvcnQuc3VtbWFyeS5vdmVyYWxsU3RhdHVzID09PSAnZmFpbCcpIHtcbiAgICAgICAgcHJvY2Vzcy5leGl0KDEpO1xuICAgICAgfVxuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignUmVncmVzc2lvbiB0ZXN0aW5nIGZhaWxlZCcsIHt9LCBlcnJvcik7XG4gICAgICBjb25zb2xlLmVycm9yKGBFcnJvcjogJHtlcnJvcn1gKTtcbiAgICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgICB9XG4gIH0pO1xuXG4vLyBTZWVkIGRhdGEgY29tbWFuZFxucHJvZ3JhbVxuICAuY29tbWFuZCgnc2VlZCcpXG4gIC5kZXNjcmlwdGlvbignU2VlZCB0ZXN0IGRhdGEgZm9yIHZhbGlkYXRpb24nKVxuICAub3B0aW9uKCctZCwgLS1kYXRhc2V0IDxuYW1lPicsICdEYXRhc2V0IHRvIHNlZWQgKGJhc2ljLCBjb21wcmVoZW5zaXZlLCBlZGdlLWNhc2VzKScsICdiYXNpYycpXG4gIC5vcHRpb24oJy0tY2xlYXInLCAnQ2xlYXIgZXhpc3RpbmcgZGF0YSBiZWZvcmUgc2VlZGluZycpXG4gIC5hY3Rpb24oYXN5bmMgKG9wdGlvbnMpID0+IHtcbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIGRhdGEgc2VlZGluZycsIG9wdGlvbnMpO1xuICAgICAgXG4gICAgICBjb25zdCBzZWVkZXIgPSBuZXcgVGVzdERhdGFTZWVkZXIoKTtcbiAgICAgIFxuICAgICAgaWYgKG9wdGlvbnMuY2xlYXIpIHtcbiAgICAgICAgYXdhaXQgc2VlZGVyLmNsZWFyQWxsRGF0YSgpO1xuICAgICAgICBjb25zb2xlLmxvZygnRXhpc3RpbmcgZGF0YSBjbGVhcmVkJyk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIGxldCBkYXRhU2V0O1xuICAgICAgc3dpdGNoIChvcHRpb25zLmRhdGFzZXQpIHtcbiAgICAgICAgY2FzZSAnY29tcHJlaGVuc2l2ZSc6XG4gICAgICAgICAgZGF0YVNldCA9IHNlZWRlci5nZXRDb21wcmVoZW5zaXZlVGVzdERhdGFTZXQoKTtcbiAgICAgICAgICBicmVhaztcbiAgICAgICAgY2FzZSAnZWRnZS1jYXNlcyc6XG4gICAgICAgICAgZGF0YVNldCA9IHNlZWRlci5nZXRFZGdlQ2FzZXNUZXN0RGF0YVNldCgpO1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICBjYXNlICdiYXNpYyc6XG4gICAgICAgIGRlZmF1bHQ6XG4gICAgICAgICAgZGF0YVNldCA9IHNlZWRlci5nZXRCYXNpY1Rlc3REYXRhU2V0KCk7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgICBcbiAgICAgIGF3YWl0IHNlZWRlci5zZWVkRGF0YShkYXRhU2V0KTtcbiAgICAgIFxuICAgICAgY29uc29sZS5sb2coYFxcblRlc3QgZGF0YSBzZWVkZWQgc3VjY2Vzc2Z1bGx5OmApO1xuICAgICAgY29uc29sZS5sb2coYCAgRGF0YXNldDogJHtkYXRhU2V0Lm5hbWV9YCk7XG4gICAgICBjb25zb2xlLmxvZyhgICBEb2N0b3JzOiAke2RhdGFTZXQuZG9jdG9ycy5sZW5ndGh9YCk7XG4gICAgICBjb25zb2xlLmxvZyhgICBEZXNjcmlwdGlvbjogJHtkYXRhU2V0LmRlc2NyaXB0aW9ufWApO1xuICAgICAgXG4gICAgICAvLyBWYWxpZGF0ZSBkYXRhIGludGVncml0eVxuICAgICAgY29uc3QgaW50ZWdyaXR5ID0gYXdhaXQgc2VlZGVyLnZhbGlkYXRlRGF0YUludGVncml0eSgpO1xuICAgICAgaWYgKGludGVncml0eS5pc1ZhbGlkKSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCcgIERhdGEgaW50ZWdyaXR5OiDinJMgVmFsaWQnKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCcgIERhdGEgaW50ZWdyaXR5OiDinJcgSXNzdWVzIGZvdW5kJyk7XG4gICAgICAgIGludGVncml0eS5lcnJvcnMuZm9yRWFjaChlcnJvciA9PiBjb25zb2xlLmxvZyhgICAgIEVycm9yOiAke2Vycm9yfWApKTtcbiAgICAgICAgaW50ZWdyaXR5Lndhcm5pbmdzLmZvckVhY2god2FybmluZyA9PiBjb25zb2xlLmxvZyhgICAgIFdhcm5pbmc6ICR7d2FybmluZ31gKSk7XG4gICAgICB9XG5cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgbG9nZ2VyLmVycm9yKCdEYXRhIHNlZWRpbmcgZmFpbGVkJywge30sIGVycm9yKTtcbiAgICAgIGNvbnNvbGUuZXJyb3IoYEVycm9yOiAke2Vycm9yfWApO1xuICAgICAgcHJvY2Vzcy5leGl0KDEpO1xuICAgIH1cbiAgfSk7XG5cbi8vIFN0YXR1cyBjb21tYW5kXG5wcm9ncmFtXG4gIC5jb21tYW5kKCdzdGF0dXMnKVxuICAuZGVzY3JpcHRpb24oJ0NoZWNrIEFQSSB2YWxpZGF0aW9uIHN5c3RlbSBzdGF0dXMnKVxuICAub3B0aW9uKCctdSwgLS11cmwgPHVybD4nLCAnQmFzZSBVUkwgZm9yIEFQSSB0ZXN0aW5nJywgYGh0dHA6Ly9sb2NhbGhvc3Q6JHtjb25maWdNYW5hZ2VyLmdldCgnc2VydmVyLnByb3h5UG9ydCcsIDMwMDEpfWApXG4gIC5hY3Rpb24oYXN5bmMgKG9wdGlvbnMpID0+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgYXhpb3MgPSBhd2FpdCBpbXBvcnQoJ2F4aW9zJyk7XG4gICAgICBcbiAgICAgIGNvbnNvbGUubG9nKCc9PT0gQVBJIFZBTElEQVRJT04gU1lTVEVNIFNUQVRVUyA9PT1cXG4nKTtcbiAgICAgIFxuICAgICAgLy8gQ2hlY2sgQVBJIHNlcnZlciBzdGF0dXNcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgYXhpb3MuZGVmYXVsdC5nZXQoYCR7b3B0aW9ucy51cmx9L2hlYWx0aGAsIHsgdGltZW91dDogNTAwMCB9KTtcbiAgICAgICAgY29uc29sZS5sb2coJ+KckyBBUEkgU2VydmVyOiBPbmxpbmUnKTtcbiAgICAgICAgY29uc29sZS5sb2coYCAgVVJMOiAke29wdGlvbnMudXJsfWApO1xuICAgICAgICBjb25zb2xlLmxvZyhgICBTdGF0dXM6ICR7cmVzcG9uc2UuZGF0YS5zdGF0dXN9YCk7XG4gICAgICAgIGNvbnNvbGUubG9nKGAgIEVudmlyb25tZW50OiAke3Jlc3BvbnNlLmRhdGEuZW52aXJvbm1lbnR9YCk7XG4gICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICBjb25zb2xlLmxvZygn4pyXIEFQSSBTZXJ2ZXI6IE9mZmxpbmUnKTtcbiAgICAgICAgY29uc29sZS5sb2coYCAgVVJMOiAke29wdGlvbnMudXJsfWApO1xuICAgICAgICBjb25zb2xlLmxvZyhgICBFcnJvcjogJHtlcnJvcn1gKTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgLy8gQ2hlY2sgY29uZmlndXJhdGlvblxuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgY29uZmlnID0gY29uZmlnTWFuYWdlci5sb2FkQ29uZmlnKCk7XG4gICAgICAgIGNvbnNvbGUubG9nKCdcXG7inJMgQ29uZmlndXJhdGlvbjogTG9hZGVkJyk7XG4gICAgICAgIGNvbnNvbGUubG9nKGAgIEVudmlyb25tZW50OiAke2NvbmZpZy5uYW1lfWApO1xuICAgICAgICBjb25zb2xlLmxvZyhgICBEeW5hbW9EQjogJHtjb25maWcuZGF0YWJhc2UuZW5kcG9pbnR9YCk7XG4gICAgICAgIGNvbnNvbGUubG9nKGAgIExvZyBMZXZlbDogJHtjb25maWcubG9nZ2luZy5sZXZlbH1gKTtcbiAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCdcXG7inJcgQ29uZmlndXJhdGlvbjogRXJyb3InKTtcbiAgICAgICAgY29uc29sZS5sb2coYCAgRXJyb3I6ICR7ZXJyb3J9YCk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIC8vIENoZWNrIHJlcG9ydCBkaXJlY3RvcnlcbiAgICAgIGNvbnN0IGZzID0gYXdhaXQgaW1wb3J0KCdmcycpO1xuICAgICAgY29uc3QgcmVwb3J0RGlyID0gJy4vcmVwb3J0cyc7XG4gICAgICBpZiAoZnMuZXhpc3RzU3luYyhyZXBvcnREaXIpKSB7XG4gICAgICAgIGNvbnN0IGZpbGVzID0gZnMucmVhZGRpclN5bmMocmVwb3J0RGlyKTtcbiAgICAgICAgY29uc3QgcmVwb3J0RmlsZXMgPSBmaWxlcy5maWx0ZXIoZiA9PiBmLmluY2x1ZGVzKCd2YWxpZGF0aW9uLXJlcG9ydCcpIHx8IGYuaW5jbHVkZXMoJ2JlbmNobWFyay1yZXBvcnQnKSk7XG4gICAgICAgIGNvbnNvbGUubG9nKCdcXG7inJMgUmVwb3J0cyBEaXJlY3Rvcnk6IEF2YWlsYWJsZScpO1xuICAgICAgICBjb25zb2xlLmxvZyhgICBMb2NhdGlvbjogJHtyZXBvcnREaXJ9YCk7XG4gICAgICAgIGNvbnNvbGUubG9nKGAgIFJlcG9ydCBGaWxlczogJHtyZXBvcnRGaWxlcy5sZW5ndGh9YCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zb2xlLmxvZygnXFxu4pqgIFJlcG9ydHMgRGlyZWN0b3J5OiBOb3QgZm91bmQnKTtcbiAgICAgICAgY29uc29sZS5sb2coYCAgV2lsbCBiZSBjcmVhdGVkIG9uIGZpcnN0IHJlcG9ydCBnZW5lcmF0aW9uYCk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIC8vIENoZWNrIHRlc3QgZGF0YVxuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3Qgc2VlZGVyID0gbmV3IFRlc3REYXRhU2VlZGVyKCk7XG4gICAgICAgIGNvbnN0IGludGVncml0eSA9IGF3YWl0IHNlZWRlci52YWxpZGF0ZURhdGFJbnRlZ3JpdHkoKTtcbiAgICAgICAgY29uc29sZS5sb2coJ1xcbuKckyBUZXN0IERhdGE6IEF2YWlsYWJsZScpO1xuICAgICAgICBjb25zb2xlLmxvZyhgICBJbnRlZ3JpdHk6ICR7aW50ZWdyaXR5LmlzVmFsaWQgPyAnVmFsaWQnIDogJ0lzc3VlcyBmb3VuZCd9YCk7XG4gICAgICAgIGlmICghaW50ZWdyaXR5LmlzVmFsaWQpIHtcbiAgICAgICAgICBjb25zb2xlLmxvZyhgICBFcnJvcnM6ICR7aW50ZWdyaXR5LmVycm9ycy5sZW5ndGh9YCk7XG4gICAgICAgICAgY29uc29sZS5sb2coYCAgV2FybmluZ3M6ICR7aW50ZWdyaXR5Lndhcm5pbmdzLmxlbmd0aH1gKTtcbiAgICAgICAgfVxuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgY29uc29sZS5sb2coJ1xcbuKclyBUZXN0IERhdGE6IEVycm9yJyk7XG4gICAgICAgIGNvbnNvbGUubG9nKGAgIEVycm9yOiAke2Vycm9yfWApO1xuICAgICAgfVxuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignU3RhdHVzIGNoZWNrIGZhaWxlZCcsIHt9LCBlcnJvcik7XG4gICAgICBjb25zb2xlLmVycm9yKGBFcnJvcjogJHtlcnJvcn1gKTtcbiAgICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgICB9XG4gIH0pO1xuXG4vLyBDbGVhbiBjb21tYW5kXG5wcm9ncmFtXG4gIC5jb21tYW5kKCdjbGVhbicpXG4gIC5kZXNjcmlwdGlvbignQ2xlYW4gdXAgb2xkIHJlcG9ydHMgYW5kIHRlc3QgZGF0YScpXG4gIC5vcHRpb24oJy0tcmVwb3J0cycsICdDbGVhbiBvbGQgcmVwb3J0IGZpbGVzJylcbiAgLm9wdGlvbignLS1kYXRhJywgJ0NsZWFuIHRlc3QgZGF0YScpXG4gIC5vcHRpb24oJy0tbWF4LWFnZSA8ZGF5cz4nLCAnTWF4aW11bSBhZ2UgZm9yIHJlcG9ydHMgaW4gZGF5cycsICczMCcpXG4gIC5hY3Rpb24oYXN5bmMgKG9wdGlvbnMpID0+IHtcbiAgICB0cnkge1xuICAgICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIGNsZWFudXAnLCBvcHRpb25zKTtcbiAgICAgIFxuICAgICAgaWYgKG9wdGlvbnMucmVwb3J0cykge1xuICAgICAgICBjb25zdCByZXBvcnRlciA9IG5ldyBWYWxpZGF0aW9uUmVwb3J0ZXIoKTtcbiAgICAgICAgY29uc3QgZGVsZXRlZENvdW50ID0gcmVwb3J0ZXIuY2xlYW51cE9sZFJlcG9ydHMocGFyc2VJbnQob3B0aW9ucy5tYXhBZ2UpKTtcbiAgICAgICAgY29uc29sZS5sb2coYENsZWFuZWQgdXAgJHtkZWxldGVkQ291bnR9IG9sZCByZXBvcnQgZmlsZXNgKTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgaWYgKG9wdGlvbnMuZGF0YSkge1xuICAgICAgICBjb25zdCBzZWVkZXIgPSBuZXcgVGVzdERhdGFTZWVkZXIoKTtcbiAgICAgICAgYXdhaXQgc2VlZGVyLmNsZWFyQWxsRGF0YSgpO1xuICAgICAgICBjb25zb2xlLmxvZygnVGVzdCBkYXRhIGNsZWFyZWQnKTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgaWYgKCFvcHRpb25zLnJlcG9ydHMgJiYgIW9wdGlvbnMuZGF0YSkge1xuICAgICAgICBjb25zb2xlLmxvZygnTm8gY2xlYW51cCBvcHRpb25zIHNwZWNpZmllZC4gVXNlIC0tcmVwb3J0cyBvciAtLWRhdGEnKTtcbiAgICAgIH1cblxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0NsZWFudXAgZmFpbGVkJywge30sIGVycm9yKTtcbiAgICAgIGNvbnNvbGUuZXJyb3IoYEVycm9yOiAke2Vycm9yfWApO1xuICAgICAgcHJvY2Vzcy5leGl0KDEpO1xuICAgIH1cbiAgfSk7XG5cbi8vIFBhcnNlIGNvbW1hbmQgbGluZSBhcmd1bWVudHNcbnByb2dyYW0ucGFyc2UoKTtcblxuLy8gSWYgbm8gY29tbWFuZCBwcm92aWRlZCwgc2hvdyBoZWxwXG5pZiAoIXByb2Nlc3MuYXJndi5zbGljZSgyKS5sZW5ndGgpIHtcbiAgcHJvZ3JhbS5vdXRwdXRIZWxwKCk7XG59Il19