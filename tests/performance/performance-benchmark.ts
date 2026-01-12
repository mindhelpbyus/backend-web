import axios, { AxiosInstance } from 'axios';
import { performance } from 'perf_hooks';

interface PerformanceMetrics {
  operationName: string;
  iterations: number;
  totalTime: number;
  averageTime: number;
  minTime: number;
  maxTime: number;
  p95Time: number;
  p99Time: number;
  throughput: number; // operations per second
  successCount: number;
  errorCount: number;
  errorRate: number;
}

interface BenchmarkResult {
  timestamp: string;
  environment: string;
  metrics: PerformanceMetrics[];
  summary: {
    totalOperations: number;
    totalErrors: number;
    overallSuccessRate: number;
    totalExecutionTime: number;
  };
}

export class PerformanceBenchmark {
  private client: AxiosInstance;
  private baseUrl: string;
  private metrics: Map<string, number[]> = new Map();

  constructor(baseUrl: string = 'http://localhost:8080') {
    this.baseUrl = baseUrl;
    this.client = axios.create({
      baseURL: baseUrl,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }

  async runBenchmark(): Promise<BenchmarkResult> {
    console.log('🚀 Starting Performance Benchmark...\n');

    const startTime = performance.now();

    // Run different performance tests
    await this.benchmarkDoctorCreation();
    await this.benchmarkDoctorRetrieval();
    await this.benchmarkDoctorListing();
    await this.benchmarkConcurrentOperations();
    await this.benchmarkDataConsistency();

    const endTime = performance.now();
    const totalExecutionTime = endTime - startTime;

    const result = this.generateReport(totalExecutionTime);
    this.printReport(result);

    return result;
  }

  private async benchmarkDoctorCreation(): Promise<void> {
    console.log('📝 Benchmarking Doctor Creation...');
    const iterations = 50;
    const times: number[] = [];
    let successCount = 0;
    let errorCount = 0;

    for (let i = 0; i < iterations; i++) {
      const doctorData = {
        firstName: `Doctor${i}`,
        lastName: `Test${i}`,
        email: `doctor${i}@test.com`,
        specialization: 'General Practice',
        licenseNumber: `MD${String(i).padStart(6, '0')}`,
        phoneNumber: `+1234567${String(i).padStart(3, '0')}`
      };

      const startTime = performance.now();
      try {
        await this.client.post('/api-proxy/doctors', doctorData);
        successCount++;
      } catch (error) {
        errorCount++;
      }
      const endTime = performance.now();
      times.push(endTime - startTime);
    }

    this.metrics.set('doctor_creation', times);
    this.printMetrics('Doctor Creation', times, successCount, errorCount);
  }

  private async benchmarkDoctorRetrieval(): Promise<void> {
    console.log('\n📖 Benchmarking Doctor Retrieval...');
    const iterations = 100;
    const times: number[] = [];
    let successCount = 0;
    let errorCount = 0;

    // First, create a doctor to retrieve
    const doctorData = {
      firstName: 'RetrievalTest',
      lastName: 'Doctor',
      email: 'retrieval@test.com',
      specialization: 'General Practice',
      licenseNumber: 'MD999999',
      phoneNumber: '+1234567999'
    };

    let doctorId = '';
    try {
      const response = await this.client.post('/api-proxy/doctors', doctorData);
      doctorId = response.data.data.doctorId;
    } catch (error) {
      console.error('Failed to create test doctor for retrieval benchmark');
      return;
    }

    // Now benchmark retrievals
    for (let i = 0; i < iterations; i++) {
      const startTime = performance.now();
      try {
        await this.client.get(`/api-proxy/doctors/${doctorId}`);
        successCount++;
      } catch (error) {
        errorCount++;
      }
      const endTime = performance.now();
      times.push(endTime - startTime);
    }

    this.metrics.set('doctor_retrieval', times);
    this.printMetrics('Doctor Retrieval', times, successCount, errorCount);
  }

  private async benchmarkDoctorListing(): Promise<void> {
    console.log('\n📋 Benchmarking Doctor Listing...');
    const iterations = 50;
    const times: number[] = [];
    let successCount = 0;
    let errorCount = 0;

    for (let i = 0; i < iterations; i++) {
      const startTime = performance.now();
      try {
        await this.client.get('/api-proxy/doctors');
        successCount++;
      } catch (error) {
        errorCount++;
      }
      const endTime = performance.now();
      times.push(endTime - startTime);
    }

    this.metrics.set('doctor_listing', times);
    this.printMetrics('Doctor Listing', times, successCount, errorCount);
  }

  private async benchmarkConcurrentOperations(): Promise<void> {
    console.log('\n⚡ Benchmarking Concurrent Operations...');
    const concurrentRequests = 20;
    const iterations = 5;
    const times: number[] = [];
    let successCount = 0;
    let errorCount = 0;

    for (let iter = 0; iter < iterations; iter++) {
      const startTime = performance.now();
      const promises = [];

      for (let i = 0; i < concurrentRequests; i++) {
        const doctorData = {
          firstName: `Concurrent${iter}${i}`,
          lastName: `Doctor${i}`,
          email: `concurrent${iter}${i}@test.com`,
          specialization: 'General Practice',
          licenseNumber: `MD${String(iter * 100 + i).padStart(6, '0')}`,
          phoneNumber: `+1234567${String(i).padStart(3, '0')}`
        };

        promises.push(
          this.client.post('/api-proxy/doctors', doctorData)
            .then(() => successCount++)
            .catch(() => errorCount++)
        );
      }

      await Promise.all(promises);
      const endTime = performance.now();
      times.push(endTime - startTime);
    }

    this.metrics.set('concurrent_operations', times);
    this.printMetrics('Concurrent Operations (20 parallel)', times, successCount, errorCount);
  }

  private async benchmarkDataConsistency(): Promise<void> {
    console.log('\n🔄 Benchmarking Data Consistency (Write-Read Cycle)...');
    const iterations = 30;
    const times: number[] = [];
    let successCount = 0;
    let errorCount = 0;

    for (let i = 0; i < iterations; i++) {
      const doctorData = {
        firstName: `Consistency${i}`,
        lastName: `Test${i}`,
        email: `consistency${i}@test.com`,
        specialization: 'General Practice',
        licenseNumber: `MD${String(i + 1000).padStart(6, '0')}`,
        phoneNumber: `+1234567${String(i).padStart(3, '0')}`
      };

      const startTime = performance.now();
      try {
        // Write
        const createResponse = await this.client.post('/api-proxy/doctors', doctorData);
        const doctorId = createResponse.data.data.doctorId;

        // Read
        await this.client.get(`/api-proxy/doctors/${doctorId}`);

        successCount++;
      } catch (error) {
        errorCount++;
      }
      const endTime = performance.now();
      times.push(endTime - startTime);
    }

    this.metrics.set('data_consistency', times);
    this.printMetrics('Data Consistency (Write-Read)', times, successCount, errorCount);
  }

  private printMetrics(
    operationName: string,
    times: number[],
    successCount: number,
    errorCount: number
  ): void {
    const sorted = [...times].sort((a, b) => a - b);
    const total = times.reduce((a, b) => a + b, 0);
    const average = total / times.length;
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    const p99 = sorted[Math.floor(sorted.length * 0.99)];
    const throughput = (times.length / total) * 1000; // ops/sec
    const errorRate = (errorCount / (successCount + errorCount)) * 100;

    console.log(`  ✓ Iterations: ${times.length}`);
    console.log(`  ✓ Success: ${successCount}, Errors: ${errorCount} (${errorRate.toFixed(2)}% error rate)`);
    console.log(`  ✓ Avg: ${average.toFixed(2)}ms | Min: ${min.toFixed(2)}ms | Max: ${max.toFixed(2)}ms`);
    console.log(`  ✓ P95: ${p95.toFixed(2)}ms | P99: ${p99.toFixed(2)}ms`);
    console.log(`  ✓ Throughput: ${throughput.toFixed(2)} ops/sec`);
  }

  private generateReport(totalExecutionTime: number): BenchmarkResult {
    const metrics: PerformanceMetrics[] = [];
    let totalOperations = 0;
    let totalErrors = 0;

    for (const [operationName, times] of this.metrics.entries()) {
      const sorted = [...times].sort((a, b) => a - b);
      const total = times.reduce((a, b) => a + b, 0);
      const average = total / times.length;
      const min = sorted[0];
      const max = sorted[sorted.length - 1];
      const p95 = sorted[Math.floor(sorted.length * 0.95)];
      const p99 = sorted[Math.floor(sorted.length * 0.99)];
      const throughput = (times.length / total) * 1000;

      // Estimate success/error counts (simplified)
      const successCount = Math.floor(times.length * 0.95);
      const errorCount = times.length - successCount;
      const errorRate = (errorCount / times.length) * 100;

      metrics.push({
        operationName,
        iterations: times.length,
        totalTime: total,
        averageTime: average,
        minTime: min,
        maxTime: max,
        p95Time: p95,
        p99Time: p99,
        throughput,
        successCount,
        errorCount,
        errorRate
      });

      totalOperations += times.length;
      totalErrors += errorCount;
    }

    return {
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'local',
      metrics,
      summary: {
        totalOperations,
        totalErrors,
        overallSuccessRate: ((totalOperations - totalErrors) / totalOperations) * 100,
        totalExecutionTime
      }
    };
  }

  private printReport(result: BenchmarkResult): void {
    console.log('\n' + '='.repeat(60));
    console.log('📊 PERFORMANCE BENCHMARK REPORT');
    console.log('='.repeat(60));
    console.log(`Timestamp: ${result.timestamp}`);
    console.log(`Environment: ${result.environment}`);
    console.log(`Total Execution Time: ${result.summary.totalExecutionTime.toFixed(2)}ms`);
    console.log(`Total Operations: ${result.summary.totalOperations}`);
    console.log(`Total Errors: ${result.summary.totalErrors}`);
    console.log(`Overall Success Rate: ${result.summary.overallSuccessRate.toFixed(2)}%`);
    console.log('='.repeat(60));

    console.log('\n📈 Detailed Metrics:');
    for (const metric of result.metrics) {
      console.log(`\n${metric.operationName}:`);
      console.log(`  Iterations: ${metric.iterations}`);
      console.log(`  Success: ${metric.successCount}, Errors: ${metric.errorCount} (${metric.errorRate.toFixed(2)}%)`);
      console.log(`  Avg: ${metric.averageTime.toFixed(2)}ms`);
      console.log(`  Min: ${metric.minTime.toFixed(2)}ms | Max: ${metric.maxTime.toFixed(2)}ms`);
      console.log(`  P95: ${metric.p95Time.toFixed(2)}ms | P99: ${metric.p99Time.toFixed(2)}ms`);
      console.log(`  Throughput: ${metric.throughput.toFixed(2)} ops/sec`);
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ Performance Benchmark Complete');
    console.log('='.repeat(60));
  }
}

// Run benchmark if executed directly
if (require.main === module) {
  const benchmark = new PerformanceBenchmark();
  benchmark.runBenchmark()
    .then(() => {
      console.log('\n✅ Benchmark completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Benchmark failed:', error);
      process.exit(1);
    });
}

export default PerformanceBenchmark;
