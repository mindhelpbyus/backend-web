#!/usr/bin/env node

import { Command } from 'commander';
import { APIValidator } from './api-validator';
import { ValidationReporter } from './validation-reporter';
import { PerformanceBenchmarker } from './performance-benchmarker';
import { TestDataSeeder } from './test-data-scenarios';
import { createLogger } from '../shared/logger';
import { configManager } from './config-manager';

const logger = createLogger('validation-cli');
const program = new Command();

program
  .name('api-validator')
  .description('API Validation and Performance Testing CLI')
  .version('1.0.0');

// Validate command
program
  .command('validate')
  .description('Run API validation tests')
  .option('-u, --url <url>', 'Base URL for API testing', `http://localhost:${configManager.get('server.proxyPort', 3001)}`)
  .option('-s, --suite <suite>', 'Test suite to run (all, basic-info, profile, services, availability, aggregation)')
  .option('-f, --format <format>', 'Report format (console, json, html, csv)', 'console')
  .option('-o, --output <dir>', 'Output directory for reports', './reports')
  .option('--timeout <ms>', 'Request timeout in milliseconds', '30000')
  .option('--retries <count>', 'Number of retries for failed requests', '1')
  .action(async (options) => {
    try {
      logger.info('Starting API validation', options);
      
      const validator = new APIValidator(options.url);
      const reporter = new ValidationReporter({
        outputDir: options.output,
        formats: [options.format]
      });

      let report;
      if (options.suite && options.suite !== 'all') {
        report = await validator.runTestSuite(options.suite);
      } else {
        report = await validator.runAllTests();
      }

      // Generate reports
      const files = await reporter.generateReports(report);
      
      if (options.format === 'console') {
        console.log(validator.generateReport(report, 'console'));
      } else {
        console.log(`\nReports generated:`);
        files.forEach(file => console.log(`  - ${file}`));
      }

      // Exit with error code if tests failed
      if (report.failed > 0) {
        process.exit(1);
      }

    } catch (error) {
      logger.error('Validation failed', {}, error);
      console.error(`Error: ${error}`);
      process.exit(1);
    }
  });

// Benchmark command
program
  .command('benchmark')
  .description('Run performance benchmarks')
  .option('-u, --url <url>', 'Base URL for API testing', `http://localhost:${configManager.get('server.proxyPort', 3001)}`)
  .option('-w, --warmup <count>', 'Number of warmup requests', '10')
  .option('-r, --requests <count>', 'Number of benchmark requests', '100')
  .option('-c, --concurrency <count>', 'Concurrent requests', '5')
  .option('-o, --output <dir>', 'Output directory for reports', './reports')
  .option('--save-baseline', 'Save results as baseline for regression testing')
  .action(async (options) => {
    try {
      logger.info('Starting performance benchmark', options);
      
      const benchmarker = new PerformanceBenchmarker(options.url);
      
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

    } catch (error) {
      logger.error('Benchmark failed', {}, error);
      console.error(`Error: ${error}`);
      process.exit(1);
    }
  });

// Regression command
program
  .command('regression')
  .description('Run regression testing against baseline')
  .option('-u, --url <url>', 'Base URL for API testing', `http://localhost:${configManager.get('server.proxyPort', 3001)}`)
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
      
      const benchmarker = new PerformanceBenchmarker(options.url);
      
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

    } catch (error) {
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
      
      const seeder = new TestDataSeeder();
      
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
      } else {
        console.log('  Data integrity: ✗ Issues found');
        integrity.errors.forEach(error => console.log(`    Error: ${error}`));
        integrity.warnings.forEach(warning => console.log(`    Warning: ${warning}`));
      }

    } catch (error) {
      logger.error('Data seeding failed', {}, error);
      console.error(`Error: ${error}`);
      process.exit(1);
    }
  });

// Status command
program
  .command('status')
  .description('Check API validation system status')
  .option('-u, --url <url>', 'Base URL for API testing', `http://localhost:${configManager.get('server.proxyPort', 3001)}`)
  .action(async (options) => {
    try {
      const axios = await import('axios');
      
      console.log('=== API VALIDATION SYSTEM STATUS ===\n');
      
      // Check API server status
      try {
        const response = await axios.default.get(`${options.url}/health`, { timeout: 5000 });
        console.log('✓ API Server: Online');
        console.log(`  URL: ${options.url}`);
        console.log(`  Status: ${response.data.status}`);
        console.log(`  Environment: ${response.data.environment}`);
      } catch (error) {
        console.log('✗ API Server: Offline');
        console.log(`  URL: ${options.url}`);
        console.log(`  Error: ${error}`);
      }
      
      // Check configuration
      try {
        const config = configManager.loadConfig();
        console.log('\n✓ Configuration: Loaded');
        console.log(`  Environment: ${config.name}`);
        console.log(`  DynamoDB: ${config.database.endpoint}`);
        console.log(`  Log Level: ${config.logging.level}`);
      } catch (error) {
        console.log('\n✗ Configuration: Error');
        console.log(`  Error: ${error}`);
      }
      
      // Check report directory
      const fs = await import('fs');
      const reportDir = './reports';
      if (fs.existsSync(reportDir)) {
        const files = fs.readdirSync(reportDir);
        const reportFiles = files.filter(f => f.includes('validation-report') || f.includes('benchmark-report'));
        console.log('\n✓ Reports Directory: Available');
        console.log(`  Location: ${reportDir}`);
        console.log(`  Report Files: ${reportFiles.length}`);
      } else {
        console.log('\n⚠ Reports Directory: Not found');
        console.log(`  Will be created on first report generation`);
      }
      
      // Check test data
      try {
        const seeder = new TestDataSeeder();
        const integrity = await seeder.validateDataIntegrity();
        console.log('\n✓ Test Data: Available');
        console.log(`  Integrity: ${integrity.isValid ? 'Valid' : 'Issues found'}`);
        if (!integrity.isValid) {
          console.log(`  Errors: ${integrity.errors.length}`);
          console.log(`  Warnings: ${integrity.warnings.length}`);
        }
      } catch (error) {
        console.log('\n✗ Test Data: Error');
        console.log(`  Error: ${error}`);
      }

    } catch (error) {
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
        const reporter = new ValidationReporter();
        const deletedCount = reporter.cleanupOldReports(parseInt(options.maxAge));
        console.log(`Cleaned up ${deletedCount} old report files`);
      }
      
      if (options.data) {
        const seeder = new TestDataSeeder();
        await seeder.clearAllData();
        console.log('Test data cleared');
      }
      
      if (!options.reports && !options.data) {
        console.log('No cleanup options specified. Use --reports or --data');
      }

    } catch (error) {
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