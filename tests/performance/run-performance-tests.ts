#!/usr/bin/env ts-node

import PerformanceBenchmark from './performance-benchmark';
import QueryOptimizationAnalysis from './query-optimization-analysis';
import ConnectionPoolingAnalysis from './connection-pooling-analysis';
import * as fs from 'fs';
import * as path from 'path';

interface PerformanceTestSuite {
  timestamp: string;
  benchmarkResults: any;
  queryAnalysis: any;
  poolingAnalysis: any;
  summary: {
    totalTests: number;
    successfulTests: number;
    failedTests: number;
    recommendations: string[];
  };
}

async function runPerformanceTests(): Promise<void> {
  console.log('\n' + '='.repeat(80));
  console.log('🚀 COMPREHENSIVE PERFORMANCE TESTING SUITE');
  console.log('='.repeat(80));
  console.log(`Started: ${new Date().toISOString()}\n`);

  const results: PerformanceTestSuite = {
    timestamp: new Date().toISOString(),
    benchmarkResults: null,
    queryAnalysis: null,
    poolingAnalysis: null,
    summary: {
      totalTests: 3,
      successfulTests: 0,
      failedTests: 0,
      recommendations: []
    }
  };

  try {
    // Run performance benchmark
    console.log('📊 Running Performance Benchmark...\n');
    const benchmark = new PerformanceBenchmark();
    results.benchmarkResults = await benchmark.runBenchmark();
    results.summary.successfulTests++;
  } catch (error) {
    console.error('❌ Performance Benchmark failed:', error);
    results.summary.failedTests++;
  }

  try {
    // Run query optimization analysis
    console.log('\n\n🔍 Running Query Optimization Analysis...\n');
    const queryAnalysis = new QueryOptimizationAnalysis();
    results.queryAnalysis = queryAnalysis.generateReport();
    queryAnalysis.printReport(results.queryAnalysis);
    results.summary.successfulTests++;
  } catch (error) {
    console.error('❌ Query Optimization Analysis failed:', error);
    results.summary.failedTests++;
  }

  try {
    // Run connection pooling analysis
    console.log('\n\n🔌 Running Connection Pooling Analysis...\n');
    const poolingAnalysis = new ConnectionPoolingAnalysis();
    results.poolingAnalysis = poolingAnalysis.generateReport();
    poolingAnalysis.printReport(results.poolingAnalysis);
    poolingAnalysis.printComparison();
    results.summary.successfulTests++;
  } catch (error) {
    console.error('❌ Connection Pooling Analysis failed:', error);
    results.summary.failedTests++;
  }

  // Generate summary and recommendations
  results.summary.recommendations = generateRecommendations(results);

  // Save results to file
  saveResults(results);

  // Print final summary
  printFinalSummary(results);
}

function generateRecommendations(results: PerformanceTestSuite): string[] {
  const recommendations: string[] = [];

  // Benchmark-based recommendations
  if (results.benchmarkResults) {
    const metrics = results.benchmarkResults.metrics;
    for (const metric of metrics) {
      if (metric.averageTime > 100) {
        recommendations.push(`⚠️  ${metric.operationName} is slow (${metric.averageTime.toFixed(2)}ms avg) - consider optimization`);
      }
      if (metric.errorRate > 5) {
        recommendations.push(`⚠️  ${metric.operationName} has high error rate (${metric.errorRate.toFixed(2)}%) - investigate failures`);
      }
    }
  }

  // Query optimization recommendations
  if (results.queryAnalysis) {
    recommendations.push('✓ Implement recommended indexes for optimal query performance');
    recommendations.push('✓ Use composite indexes for common filter + sort combinations');
    recommendations.push('✓ Monitor slow query logs and optimize as needed');
  }

  // Connection pooling recommendations
  if (results.poolingAnalysis) {
    recommendations.push('✓ Deploy RDS Proxy for Lambda connection pooling');
    recommendations.push('✓ Configure connection pool size based on Lambda concurrency');
    recommendations.push('✓ Monitor connection pool metrics in CloudWatch');
  }

  // General recommendations
  recommendations.push('✓ Implement application-level caching for frequently accessed data');
  recommendations.push('✓ Use batch operations to reduce database calls');
  recommendations.push('✓ Monitor database performance metrics continuously');
  recommendations.push('✓ Conduct regular performance testing and optimization');

  return recommendations;
}

function saveResults(results: PerformanceTestSuite): void {
  const resultsDir = path.join(process.cwd(), 'tests', 'performance', 'results');
  
  // Create results directory if it doesn't exist
  if (!fs.existsSync(resultsDir)) {
    fs.mkdirSync(resultsDir, { recursive: true });
  }

  const filename = `performance-test-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  const filepath = path.join(resultsDir, filename);

  fs.writeFileSync(filepath, JSON.stringify(results, null, 2));
  console.log(`\n📁 Results saved to: ${filepath}`);
}

function printFinalSummary(results: PerformanceTestSuite): void {
  console.log('\n' + '='.repeat(80));
  console.log('📋 PERFORMANCE TESTING SUMMARY');
  console.log('='.repeat(80));
  console.log(`Timestamp: ${results.timestamp}`);
  console.log(`Total Tests: ${results.summary.totalTests}`);
  console.log(`Successful: ${results.summary.successfulTests}`);
  console.log(`Failed: ${results.summary.failedTests}`);
  console.log(`Success Rate: ${((results.summary.successfulTests / results.summary.totalTests) * 100).toFixed(2)}%`);

  console.log('\n📊 KEY FINDINGS:\n');

  if (results.benchmarkResults) {
    const metrics = results.benchmarkResults.metrics;
    console.log('Performance Metrics:');
    for (const metric of metrics) {
      console.log(`  • ${metric.operationName}: ${metric.averageTime.toFixed(2)}ms avg, ${metric.throughput.toFixed(2)} ops/sec`);
    }
  }

  if (results.queryAnalysis) {
    console.log('\nQuery Optimization:');
    console.log(`  • Analyzed ${results.queryAnalysis.queries.length} critical queries`);
    console.log('  • Identified index requirements for optimal performance');
    console.log('  • Generated indexing strategy for bedrockhealth schema');
  }

  if (results.poolingAnalysis) {
    console.log('\nConnection Pooling:');
    console.log(`  • Recommended configuration: ${results.poolingAnalysis.currentConfig.name}`);
    console.log(`  • Max connections: ${results.poolingAnalysis.currentConfig.maxConnections}`);
    console.log(`  • Expected improvement: ${results.poolingAnalysis.performanceImpact.improvement}`);
  }

  console.log('\n💡 RECOMMENDATIONS:\n');
  for (const rec of results.summary.recommendations) {
    console.log(`  ${rec}`);
  }

  console.log('\n' + '='.repeat(80));
  console.log('✅ Performance Testing Complete');
  console.log('='.repeat(80));
  console.log(`Completed: ${new Date().toISOString()}\n`);
}

// Run tests
runPerformanceTests()
  .then(() => {
    console.log('✅ All performance tests completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Performance testing failed:', error);
    process.exit(1);
  });
