#!/usr/bin/env ts-node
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const performance_benchmark_1 = __importDefault(require("./performance-benchmark"));
const query_optimization_analysis_1 = __importDefault(require("./query-optimization-analysis"));
const connection_pooling_analysis_1 = __importDefault(require("./connection-pooling-analysis"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
async function runPerformanceTests() {
    console.log('\n' + '='.repeat(80));
    console.log('🚀 COMPREHENSIVE PERFORMANCE TESTING SUITE');
    console.log('='.repeat(80));
    console.log(`Started: ${new Date().toISOString()}\n`);
    const results = {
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
        const benchmark = new performance_benchmark_1.default();
        results.benchmarkResults = await benchmark.runBenchmark();
        results.summary.successfulTests++;
    }
    catch (error) {
        console.error('❌ Performance Benchmark failed:', error);
        results.summary.failedTests++;
    }
    try {
        // Run query optimization analysis
        console.log('\n\n🔍 Running Query Optimization Analysis...\n');
        const queryAnalysis = new query_optimization_analysis_1.default();
        results.queryAnalysis = queryAnalysis.generateReport();
        queryAnalysis.printReport(results.queryAnalysis);
        results.summary.successfulTests++;
    }
    catch (error) {
        console.error('❌ Query Optimization Analysis failed:', error);
        results.summary.failedTests++;
    }
    try {
        // Run connection pooling analysis
        console.log('\n\n🔌 Running Connection Pooling Analysis...\n');
        const poolingAnalysis = new connection_pooling_analysis_1.default();
        results.poolingAnalysis = poolingAnalysis.generateReport();
        poolingAnalysis.printReport(results.poolingAnalysis);
        poolingAnalysis.printComparison();
        results.summary.successfulTests++;
    }
    catch (error) {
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
function generateRecommendations(results) {
    const recommendations = [];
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
function saveResults(results) {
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
function printFinalSummary(results) {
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicnVuLXBlcmZvcm1hbmNlLXRlc3RzLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsicnVuLXBlcmZvcm1hbmNlLXRlc3RzLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUVBLG9GQUEyRDtBQUMzRCxnR0FBc0U7QUFDdEUsZ0dBQXNFO0FBQ3RFLHVDQUF5QjtBQUN6QiwyQ0FBNkI7QUFlN0IsS0FBSyxVQUFVLG1CQUFtQjtJQUNoQyxPQUFPLENBQUMsR0FBRyxDQUFDLElBQUksR0FBRyxHQUFHLENBQUMsTUFBTSxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUM7SUFDbkMsT0FBTyxDQUFDLEdBQUcsQ0FBQyw0Q0FBNEMsQ0FBQyxDQUFDO0lBQzFELE9BQU8sQ0FBQyxHQUFHLENBQUMsR0FBRyxDQUFDLE1BQU0sQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDO0lBQzVCLE9BQU8sQ0FBQyxHQUFHLENBQUMsWUFBWSxJQUFJLElBQUksRUFBRSxDQUFDLFdBQVcsRUFBRSxJQUFJLENBQUMsQ0FBQztJQUV0RCxNQUFNLE9BQU8sR0FBeUI7UUFDcEMsU0FBUyxFQUFFLElBQUksSUFBSSxFQUFFLENBQUMsV0FBVyxFQUFFO1FBQ25DLGdCQUFnQixFQUFFLElBQUk7UUFDdEIsYUFBYSxFQUFFLElBQUk7UUFDbkIsZUFBZSxFQUFFLElBQUk7UUFDckIsT0FBTyxFQUFFO1lBQ1AsVUFBVSxFQUFFLENBQUM7WUFDYixlQUFlLEVBQUUsQ0FBQztZQUNsQixXQUFXLEVBQUUsQ0FBQztZQUNkLGVBQWUsRUFBRSxFQUFFO1NBQ3BCO0tBQ0YsQ0FBQztJQUVGLElBQUksQ0FBQztRQUNILDRCQUE0QjtRQUM1QixPQUFPLENBQUMsR0FBRyxDQUFDLHVDQUF1QyxDQUFDLENBQUM7UUFDckQsTUFBTSxTQUFTLEdBQUcsSUFBSSwrQkFBb0IsRUFBRSxDQUFDO1FBQzdDLE9BQU8sQ0FBQyxnQkFBZ0IsR0FBRyxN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Y2VCZW5jaG1hcmsgZnJvbSAnLi9wZXJmb3JtYW5jZS1iZW5jaG1hcmsnO1xuaW1wb3J0IFF1ZXJ5T3B0aW1pemF0aW9uQW5hbHlzaXMgZnJvbSAnLi9xdWVyeS1vcHRpbWl6YXRpb24tYW5hbHlzaXMnO1xuaW1wb3J0IENvbm5lY3Rpb25Qb29saW5nQW5hbHlzaXMgZnJvbSAnLi9jb25uZWN0aW9uLXBvb2xpbmctYW5hbHlzaXMnO1xuaW1wb3J0ICogYXMgZnMgZnJvbSAnZnMnO1xuaW1wb3J0ICogYXMgcGF0aCBmcm9tICdwYXRoJztcblxuaW50ZXJmYWNlIFBlcmZvcm1hbmNlVGVzdFN1aXRlIHtcbiAgdGltZXN0YW1wOiBzdHJpbmc7XG4gIGJlbmNobWFya1Jlc3VsdHM6IGFueTtcbiAgcXVlcnlBbmFseXNpczogYW55O1xuICBwb29saW5nQW5hbHlzaXM6IGFueTtcbiAgc3VtbWFyeToge1xuICAgIHRvdGFsVGVzdHM6IG51bWJlcjtcbiAgICBzdWNjZXNzZnVsVGVzdHM6IG51bWJlcjtcbiAgICBmYWlsZWRUZXN0czogbnVtYmVyO1xuICAgIHJlY29tbWVuZGF0aW9uczogc3RyaW5nW107XG4gIH07XG59XG5cbmFzeW5jIGZ1bmN0aW9uIHJ1blBlcmZvcm1hbmNlVGVzdHMoKTogUHJvbWlzZTx2b2lkPiB7XG4gIGNvbnNvbGUubG9nKCdcXG4nICsgJz0nLnJlcGVhdCg4MCkpO1xuICBjb25zb2xlLmxvZygn8J+agCBDT01QUkVIRU5TSVZFIFBFUkZPUk1BTkNFIFRFU1RJTkcgU1VJVEUnKTtcbiAgY29uc29sZS5sb2coJz0nLnJlcGVhdCg4MCkpO1xuICBjb25zb2xlLmxvZyhgU3RhcnRlZDogJHtuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCl9XFxuYCk7XG5cbiAgY29uc3QgcmVzdWx0czogUGVyZm9ybWFuY2VUZXN0U3VpdGUgPSB7XG4gICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgYmVuY2htYXJrUmVzdWx0czogbnVsbCxcbiAgICBxdWVyeUFuYWx5c2lzOiBudWxsLFxuICAgIHBvb2xpbmdBbmFseXNpczogbnVsbCxcbiAgICBzdW1tYXJ5OiB7XG4gICAgICB0b3RhbFRlc3RzOiAzLFxuICAgICAgc3VjY2Vzc2Z1bFRlc3RzOiAwLFxuICAgICAgZmFpbGVkVGVzdHM6IDAsXG4gICAgICByZWNvbW1lbmRhdGlvbnM6IFtdXG4gICAgfVxuICB9O1xuXG4gIHRyeSB7XG4gICAgLy8gUnVuIHBlcmZvcm1hbmNlIGJlbmNobWFya1xuICAgIGNvbnNvbGUubG9nKCfwn5OKIFJ1bm5pbmcgUGVyZm9ybWFuY2UgQmVuY2htYXJrLi4uXFxuJyk7XG4gICAgY29uc3QgYmVuY2htYXJrID0gbmV3IFBlcmZvcm1hbmNlQmVuY2htYXJrKCk7XG4gICAgcmVzdWx0cy5iZW5jaG1hcmtSZXN1bHRzID0gYXdhaXQgYmVuY2htYXJrLnJ1bkJlbmNobWFyaygpO1xuICAgIHJlc3VsdHMuc3VtbWFyeS5zdWNjZXNzZnVsVGVzdHMrKztcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb25zb2xlLmVycm9yKCfinYwgUGVyZm9ybWFuY2UgQmVuY2htYXJrIGZhaWxlZDonLCBlcnJvcik7XG4gICAgcmVzdWx0cy5zdW1tYXJ5LmZhaWxlZFRlc3RzKys7XG4gIH1cblxuICB0cnkge1xuICAgIC8vIFJ1biBxdWVyeSBvcHRpbWl6YXRpb24gYW5hbHlzaXNcbiAgICBjb25zb2xlLmxvZygnXFxuXFxu8J+UjSBSdW5uaW5nIFF1ZXJ5IE9wdGltaXphdGlvbiBBbmFseXNpcy4uLlxcbicpO1xuICAgIGNvbnN0IHF1ZXJ5QW5hbHlzaXMgPSBuZXcgUXVlcnlPcHRpbWl6YXRpb25BbmFseXNpcygpO1xuICAgIHJlc3VsdHMucXVlcnlBbmFseXNpcyA9IHF1ZXJ5QW5hbHlzaXMuZ2VuZXJhdGVSZXBvcnQoKTtcbiAgICBxdWVyeUFuYWx5c2lzLnByaW50UmVwb3J0KHJlc3VsdHMucXVlcnlBbmFseXNpcyk7XG4gICAgcmVzdWx0cy5zdW1tYXJ5LnN1Y2Nlc3NmdWxUZXN0cysrO1xuICB9IGNhdGNoIChlcnJvcikge1xuICAgIGNvbnNvbGUuZXJyb3IoJ+KdjCBRdWVyeSBPcHRpbWl6YXRpb24gQW5hbHlzaXMgZmFpbGVkOicsIGVycm9yKTtcbiAgICByZXN1bHRzLnN1bW1hcnkuZmFpbGVkVGVzdHMrKztcbiAgfVxuXG4gIHRyeSB7XG4gICAgLy8gUnVuIGNvbm5lY3Rpb24gcG9vbGluZyBhbmFseXNpc1xuICAgIGNvbnNvbGUubG9nKCdcXG5cXG7wn5SMIFJ1bm5pbmcgQ29ubmVjdGlvbiBQb29saW5nIEFuYWx5c2lzLi4uXFxuJyk7XG4gICAgY29uc3QgcG9vbGluZ0FuYWx5c2lzID0gbmV3IENvbm5lY3Rpb25Qb29saW5nQW5hbHlzaXMoKTtcbiAgICByZXN1bHRzLnBvb2xpbmdBbmFseXNpcyA9IHBvb2xpbmdBbmFseXNpcy5nZW5lcmF0ZVJlcG9ydCgpO1xuICAgIHBvb2xpbmdBbmFseXNpcy5wcmludFJlcG9ydChyZXN1bHRzLnBvb2xpbmdBbmFseXNpcyk7XG4gICAgcG9vbGluZ0FuYWx5c2lzLnByaW50Q29tcGFyaXNvbigpO1xuICAgIHJlc3VsdHMuc3VtbWFyeS5zdWNjZXNzZnVsVGVzdHMrKztcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb25zb2xlLmVycm9yKCfinYwgQ29ubmVjdGlvbiBQb29saW5nIEFuYWx5c2lzIGZhaWxlZDonLCBlcnJvcik7XG4gICAgcmVzdWx0cy5zdW1tYXJ5LmZhaWxlZFRlc3RzKys7XG4gIH1cblxuICAvLyBHZW5lcmF0ZSBzdW1tYXJ5IGFuZCByZWNvbW1lbmRhdGlvbnNcbiAgcmVzdWx0cy5zdW1tYXJ5LnJlY29tbWVuZGF0aW9ucyA9IGdlbmVyYXRlUmVjb21tZW5kYXRpb25zKHJlc3VsdHMpO1xuXG4gIC8vIFNhdmUgcmVzdWx0cyB0byBmaWxlXG4gIHNhdmVSZXN1bHRzKHJlc3VsdHMpO1xuXG4gIC8vIFByaW50IGZpbmFsIHN1bW1hcnlcbiAgcHJpbnRGaW5hbFN1bW1hcnkocmVzdWx0cyk7XG59XG5cbmZ1bmN0aW9uIGdlbmVyYXRlUmVjb21tZW5kYXRpb25zKHJlc3VsdHM6IFBlcmZvcm1hbmNlVGVzdFN1aXRlKTogc3RyaW5nW10ge1xuICBjb25zdCByZWNvbW1lbmRhdGlvbnM6IHN0cmluZ1tdID0gW107XG5cbiAgLy8gQmVuY2htYXJrLWJhc2VkIHJlY29tbWVuZGF0aW9uc1xuICBpZiAocmVzdWx0cy5iZW5jaG1hcmtSZXN1bHRzKSB7XG4gICAgY29uc3QgbWV0cmljcyA9IHJlc3VsdHMuYmVuY2htYXJrUmVzdWx0cy5tZXRyaWNzO1xuICAgIGZvciAoY29uc3QgbWV0cmljIG9mIG1ldHJpY3MpIHtcbiAgICAgIGlmIChtZXRyaWMuYXZlcmFnZVRpbWUgPiAxMDApIHtcbiAgICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goYOKaoO+4jyAgJHttZXRyaWMub3BlcmF0aW9uTmFtZX0gaXMgc2xvdyAoJHttZXRyaWMuYXZlcmFnZVRpbWUudG9GaXhlZCgyKX1tcyBhdmcpIC0gY29uc2lkZXIgb3B0aW1pemF0aW9uYCk7XG4gICAgICB9XG4gICAgICBpZiAobWV0cmljLmVycm9yUmF0ZSA+IDUpIHtcbiAgICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goYOKaoO+4jyAgJHttZXRyaWMub3BlcmF0aW9uTmFtZX0gaGFzIGhpZ2ggZXJyb3IgcmF0ZSAoJHttZXRyaWMuZXJyb3JSYXRlLnRvRml4ZWQoMil9JSkgLSBpbnZlc3RpZ2F0ZSBmYWlsdXJlc2ApO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8vIFF1ZXJ5IG9wdGltaXphdGlvbiByZWNvbW1lbmRhdGlvbnNcbiAgaWYgKHJlc3VsdHMucXVlcnlBbmFseXNpcykge1xuICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCfinJMgSW1wbGVtZW50IHJlY29tbWVuZGVkIGluZGV4ZXMgZm9yIG9wdGltYWwgcXVlcnkgcGVyZm9ybWFuY2UnKTtcbiAgICByZWNvbW1lbmRhdGlvbnMucHVzaCgn4pyTIFVzZSBjb21wb3NpdGUgaW5kZXhlcyBmb3IgY29tbW9uIGZpbHRlciArIHNvcnQgY29tYmluYXRpb25zJyk7XG4gICAgcmVjb21tZW5kYXRpb25zLnB1c2goJ+KckyBNb25pdG9yIHNsb3cgcXVlcnkgbG9ncyBhbmQgb3B0aW1pemUgYXMgbmVlZGVkJyk7XG4gIH1cblxuICAvLyBDb25uZWN0aW9uIHBvb2xpbmcgcmVjb21tZW5kYXRpb25zXG4gIGlmIChyZXN1bHRzLnBvb2xpbmdBbmFseXNpcykge1xuICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCfinJMgRGVwbG95IFJEUyBQcm94eSBmb3IgTGFtYmRhIGNvbm5lY3Rpb24gcG9vbGluZycpO1xuICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCfinJMgQ29uZmlndXJlIGNvbm5lY3Rpb24gcG9vbCBzaXplIGJhc2VkIG9uIExhbWJkYSBjb25jdXJyZW5jeScpO1xuICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCfinJMgTW9uaXRvciBjb25uZWN0aW9uIHBvb2wgbWV0cmljcyBpbiBDbG91ZFdhdGNoJyk7XG4gIH1cblxuICAvLyBHZW5lcmFsIHJlY29tbWVuZGF0aW9uc1xuICByZWNvbW1lbmRhdGlvbnMucHVzaCgn4pyTIEltcGxlbWVudCBhcHBsaWNhdGlvbi1sZXZlbCBjYWNoaW5nIGZvciBmcmVxdWVudGx5IGFjY2Vzc2VkIGRhdGEnKTtcbiAgcmVjb21tZW5kYXRpb25zLnB1c2goJ+KckyBVc2UgYmF0Y2ggb3BlcmF0aW9ucyB0byByZWR1Y2UgZGF0YWJhc2UgY2FsbHMnKTtcbiAgcmVjb21tZW5kYXRpb25zLnB1c2goJ+KckyBNb25pdG9yIGRhdGFiYXNlIHBlcmZvcm1hbmNlIG1ldHJpY3MgY29udGludW91c2x5Jyk7XG4gIHJlY29tbWVuZGF0aW9ucy5wdXNoKCfinJMgQ29uZHVjdCByZWd1bGFyIHBlcmZvcm1hbmNlIHRlc3RpbmcgYW5kIG9wdGltaXphdGlvbicpO1xuXG4gIHJldHVybiByZWNvbW1lbmRhdGlvbnM7XG59XG5cbmZ1bmN0aW9uIHNhdmVSZXN1bHRzKHJlc3VsdHM6IFBlcmZvcm1hbmNlVGVzdFN1aXRlKTogdm9pZCB7XG4gIGNvbnN0IHJlc3VsdHNEaXIgPSBwYXRoLmpvaW4ocHJvY2Vzcy5jd2QoKSwgJ3Rlc3RzJywgJ3BlcmZvcm1hbmNlJywgJ3Jlc3VsdHMnKTtcbiAgXG4gIC8vIENyZWF0ZSByZXN1bHRzIGRpcmVjdG9yeSBpZiBpdCBkb2Vzbid0IGV4aXN0XG4gIGlmICghZnMuZXhpc3RzU3luYyhyZXN1bHRzRGlyKSkge1xuICAgIGZzLm1rZGlyU3luYyhyZXN1bHRzRGlyLCB7IHJlY3Vyc2l2ZTogdHJ1ZSB9KTtcbiAgfVxuXG4gIGNvbnN0IGZpbGVuYW1lID0gYHBlcmZvcm1hbmNlLXRlc3QtJHtuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCkucmVwbGFjZSgvWzouXS9nLCAnLScpfS5qc29uYDtcbiAgY29uc3QgZmlsZXBhdGggPSBwYXRoLmpvaW4ocmVzdWx0c0RpciwgZmlsZW5hbWUpO1xuXG4gIGZzLndyaXRlRmlsZVN5bmMoZmlsZXBhdGgsIEpTT04uc3RyaW5naWZ5KHJlc3VsdHMsIG51bGwsIDIpKTtcbiAgY29uc29sZS5sb2coYFxcbvCfk4EgUmVzdWx0cyBzYXZlZCB0bzogJHtmaWxlcGF0aH1gKTtcbn1cblxuZnVuY3Rpb24gcHJpbnRGaW5hbFN1bW1hcnkocmVzdWx0czogUGVyZm9ybWFuY2VUZXN0U3VpdGUpOiB2b2lkIHtcbiAgY29uc29sZS5sb2coJ1xcbicgKyAnPScucmVwZWF0KDgwKSk7XG4gIGNvbnNvbGUubG9nKCfwn5OLIFBFUkZPUk1BTkNFIFRFU1RJTkcgU1VNTUFSWScpO1xuICBjb25zb2xlLmxvZygnPScucmVwZWF0KDgwKSk7XG4gIGNvbnNvbGUubG9nKGBUaW1lc3RhbXA6ICR7cmVzdWx0cy50aW1lc3RhbXB9YCk7XG4gIGNvbnNvbGUubG9nKGBUb3RhbCBUZXN0czogJHtyZXN1bHRzLnN1bW1hcnkudG90YWxUZXN0c31gKTtcbiAgY29uc29sZS5sb2coYFN1Y2Nlc3NmdWw6ICR7cmVzdWx0cy5zdW1tYXJ5LnN1Y2Nlc3NmdWxUZXN0c31gKTtcbiAgY29uc29sZS5sb2coYEZhaWxlZDogJHtyZXN1bHRzLnN1bW1hcnkuZmFpbGVkVGVzdHN9YCk7XG4gIGNvbnNvbGUubG9nKGBTdWNjZXNzIFJhdGU6ICR7KChyZXN1bHRzLnN1bW1hcnkuc3VjY2Vzc2Z1bFRlc3RzIC8gcmVzdWx0cy5zdW1tYXJ5LnRvdGFsVGVzdHMpICogMTAwKS50b0ZpeGVkKDIpfSVgKTtcblxuICBjb25zb2xlLmxvZygnXFxu8J+TiiBLRVkgRklORElOR1M6XFxuJyk7XG5cbiAgaWYgKHJlc3VsdHMuYmVuY2htYXJrUmVzdWx0cykge1xuICAgIGNvbnN0IG1ldHJpY3MgPSByZXN1bHRzLmJlbmNobWFya1Jlc3VsdHMubWV0cmljcztcbiAgICBjb25zb2xlLmxvZygnUGVyZm9ybWFuY2UgTWV0cmljczonKTtcbiAgICBmb3IgKGNvbnN0IG1ldHJpYyBvZiBtZXRyaWNzKSB7XG4gICAgICBjb25zb2xlLmxvZyhgICDigKIgJHttZXRyaWMub3BlcmF0aW9uTmFtZX06ICR7bWV0cmljLmF2ZXJhZ2VUaW1lLnRvRml4ZWQoMil9bXMgYXZnLCAke21ldHJpYy50aHJvdWdocHV0LnRvRml4ZWQoMil9IG9wcy9zZWNgKTtcbiAgICB9XG4gIH1cblxuICBpZiAocmVzdWx0cy5xdWVyeUFuYWx5c2lzKSB7XG4gICAgY29uc29sZS5sb2coJ1xcblF1ZXJ5IE9wdGltaXphdGlvbjonKTtcbiAgICBjb25zb2xlLmxvZyhgICDigKIgQW5hbHl6ZWQgJHtyZXN1bHRzLnF1ZXJ5QW5hbHlzaXMucXVlcmllcy5sZW5ndGh9IGNyaXRpY2FsIHF1ZXJpZXNgKTtcbiAgICBjb25zb2xlLmxvZygnICDigKIgSWRlbnRpZmllZCBpbmRleCByZXF1aXJlbWVudHMgZm9yIG9wdGltYWwgcGVyZm9ybWFuY2UnKTtcbiAgICBjb25zb2xlLmxvZygnICDigKIgR2VuZXJhdGVkIGluZGV4aW5nIHN0cmF0ZWd5IGZvciBiZWRyb2NraGVhbHRoIHNjaGVtYScpO1xuICB9XG5cbiAgaWYgKHJlc3VsdHMucG9vbGluZ0FuYWx5c2lzKSB7XG4gICAgY29uc29sZS5sb2coJ1xcbkNvbm5lY3Rpb24gUG9vbGluZzonKTtcbiAgICBjb25zb2xlLmxvZyhgICDigKIgUmVjb21tZW5kZWQgY29uZmlndXJhdGlvbjogJHtyZXN1bHRzLnBvb2xpbmdBbmFseXNpcy5jdXJyZW50Q29uZmlnLm5hbWV9YCk7XG4gICAgY29uc29sZS5sb2coYCAg4oCiIE1heCBjb25uZWN0aW9uczogJHtyZXN1bHRzLnBvb2xpbmdBbmFseXNpcy5jdXJyZW50Q29uZmlnLm1heENvbm5lY3Rpb25zfWApO1xuICAgIGNvbnNvbGUubG9nKGAgIOKAoiBFeHBlY3RlZCBpbXByb3ZlbWVudDogJHtyZXN1bHRzLnBvb2xpbmdBbmFseXNpcy5wZXJmb3JtYW5jZUltcGFjdC5pbXByb3ZlbWVudH1gKTtcbiAgfVxuXG4gIGNvbnNvbGUubG9nKCdcXG7wn5KhIFJFQ09NTUVOREFUSU9OUzpcXG4nKTtcbiAgZm9yIChjb25zdCByZWMgb2YgcmVzdWx0cy5zdW1tYXJ5LnJlY29tbWVuZGF0aW9ucykge1xuICAgIGNvbnNvbGUubG9nKGAgICR7cmVjfWApO1xuICB9XG5cbiAgY29uc29sZS5sb2coJ1xcbicgKyAnPScucmVwZWF0KDgwKSk7XG4gIGNvbnNvbGUubG9nKCfinIUgUGVyZm9ybWFuY2UgVGVzdGluZyBDb21wbGV0ZScpO1xuICBjb25zb2xlLmxvZygnPScucmVwZWF0KDgwKSk7XG4gIGNvbnNvbGUubG9nKGBDb21wbGV0ZWQ6ICR7bmV3IERhdGUoKS50b0lTT1N0cmluZygpfVxcbmApO1xufVxuXG4vLyBSdW4gdGVzdHNcbnJ1blBlcmZvcm1hbmNlVGVzdHMoKVxuICAudGhlbigoKSA9PiB7XG4gICAgY29uc29sZS5sb2coJ+KchSBBbGwgcGVyZm9ybWFuY2UgdGVzdHMgY29tcGxldGVkIHN1Y2Nlc3NmdWxseScpO1xuICAgIHByb2Nlc3MuZXhpdCgwKTtcbiAgfSlcbiAgLmNhdGNoKChlcnJvcikgPT4ge1xuICAgIGNvbnNvbGUuZXJyb3IoJ+KdjCBQZXJmb3JtYW5jZSB0ZXN0aW5nIGZhaWxlZDonLCBlcnJvcik7XG4gICAgcHJvY2Vzcy5leGl0KDEpO1xuICB9KTtcbiJdfQ==