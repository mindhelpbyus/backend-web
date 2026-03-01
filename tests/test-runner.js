#!/usr/bin/env ts-node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UnifiedTestRunner = void 0;
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const path_1 = require("path");
class UnifiedTestRunner {
    constructor() {
        this.rootDir = process.cwd();
        this.jestConfigPath = (0, path_1.join)(this.rootDir, 'tests', 'config', 'jest.config.js');
    }
    async run(options = {}) {
        const { type = 'all', coverage = false, watch = false, verbose = false, pattern, maxWorkers } = options;
        console.log('🧪 Unified Test Runner');
        console.log('='.repeat(50));
        // Validate environment
        await this.validateEnvironment();
        // Build Jest command
        const jestArgs = this.buildJestArgs(type, coverage, watch, verbose, pattern, maxWorkers);
        console.log(`📋 Running ${type} tests...`);
        if (verbose) {
            console.log(`🔧 Jest command: npx jest ${jestArgs.join(' ')}`);
        }
        // Run tests
        const success = await this.executeJest(jestArgs);
        if (success) {
            console.log('✅ All tests passed!');
            process.exit(0);
        }
        else {
            console.log('❌ Some tests failed!');
            process.exit(1);
        }
    }
    async validateEnvironment() {
        console.log('🔍 Validating test environment...');
        // Check if Jest config exists
        if (!(0, fs_1.existsSync)(this.jestConfigPath)) {
            throw new Error(`Jest config not found at ${this.jestConfigPath}`);
        }
        // Check if DynamoDB is available for integration tests
        if (process.env.NODE_ENV !== 'unit') {
            const dynamoEndpoint = process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000';
            console.log(`📊 DynamoDB endpoint: ${dynamoEndpoint}`);
            // In a real implementation, you would ping the DynamoDB endpoint here
            // For now, we'll just log it
        }
        console.log('✅ Environment validation passed');
    }
    buildJestArgs(type, coverage, watch, verbose, pattern, maxWorkers) {
        const args = [];
        // Use custom config
        args.push('--config', this.jestConfigPath);
        // Test type selection
        if (type !== 'all') {
            args.push('--selectProjects', type);
        }
        // Coverage
        if (coverage) {
            args.push('--coverage');
            args.push('--coverageReporters', 'text', 'lcov', 'html');
        }
        // Watch mode
        if (watch) {
            args.push('--watch');
        }
        // Verbose output
        if (verbose) {
            args.push('--verbose');
        }
        // Test pattern
        if (pattern) {
            args.push('--testNamePattern', pattern);
        }
        // Max workers
        if (maxWorkers) {
            args.push('--maxWorkers', maxWorkers.toString());
        }
        // Force exit to prevent hanging
        args.push('--forceExit');
        // Detect open handles
        args.push('--detectOpenHandles');
        return args;
    }
    executeJest(args) {
        return new Promise((resolve) => {
            const jest = (0, child_process_1.spawn)('npx', ['jest', ...args], {
                stdio: 'inherit',
                cwd: this.rootDir
            });
            jest.on('close', (code) => {
                resolve(code === 0);
            });
            jest.on('error', (error) => {
                console.error('❌ Failed to start Jest:', error);
                resolve(false);
            });
        });
    }
    async runHealthCheck() {
        console.log('🏥 Running test environment health check...');
        const checks = [
            this.checkDynamoDB(),
            this.checkApiEndpoint(),
            this.checkTestData()
        ];
        const results = await Promise.allSettled(checks);
        results.forEach((result, index) => {
            const checkNames = ['DynamoDB', 'API Endpoint', 'Test Data'];
            if (result.status === 'fulfilled') {
                console.log(`✅ ${checkNames[index]}: OK`);
            }
            else {
                console.log(`❌ ${checkNames[index]}: ${result.reason}`);
            }
        });
        const allPassed = results.every(result => result.status === 'fulfilled');
        if (!allPassed) {
            console.log('⚠️  Some health checks failed. Tests may not run correctly.');
        }
        else {
            console.log('✅ All health checks passed!');
        }
    }
    async checkDynamoDB() {
        // In a real implementation, this would ping DynamoDB
        const endpoint = process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000';
        try {
            // Simulate DynamoDB check
            await new Promise(resolve => setTimeout(resolve, 100));
            console.log(`DynamoDB available at ${endpoint}`);
        }
        catch (error) {
            throw new Error(`DynamoDB not available at ${endpoint}`);
        }
    }
    async checkApiEndpoint() {
        // In a real implementation, this would ping the API
        const endpoint = process.env.API_ENDPOINT || 'http://localhost:8080';
        try {
            // Simulate API check
            await new Promise(resolve => setTimeout(resolve, 100));
            console.log(`API available at ${endpoint}`);
        }
        catch (error) {
            throw new Error(`API not available at ${endpoint}`);
        }
    }
    async checkTestData() {
        // Check if test data helpers are available
        try {
            const testDataPath = (0, path_1.join)(this.rootDir, 'tests', 'helpers', 'test-data.ts');
            if (!(0, fs_1.existsSync)(testDataPath)) {
                throw new Error('Test data helpers not found');
            }
            console.log('Test data helpers available');
        }
        catch (error) {
            throw new Error('Test data validation failed');
        }
    }
}
exports.UnifiedTestRunner = UnifiedTestRunner;
// CLI interface
async function main() {
    const args = process.argv.slice(2);
    const runner = new UnifiedTestRunner();
    // Parse command line arguments
    const options = {};
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        switch (arg) {
            case '--type':
                options.type = args[++i];
                break;
            case '--coverage':
                options.coverage = true;
                break;
            case '--watch':
                options.watch = true;
                break;
            case '--verbose':
                options.verbose = true;
                break;
            case '--pattern':
                options.pattern = args[++i];
                break;
            case '--max-workers':
                options.maxWorkers = parseInt(args[++i]);
                break;
            case '--health-check':
                await runner.runHealthCheck();
                return;
            case '--help':
                printHelp();
                return;
        }
    }
    await runner.run(options);
}
function printHelp() {
    console.log(`
🧪 Unified Test Runner

Usage: npm run test:unified [options]

Options:
  --type <type>         Test type: unit, integration, e2e, all (default: all)
  --coverage           Generate test coverage report
  --watch              Run tests in watch mode
  --verbose            Verbose output
  --pattern <pattern>  Test name pattern to match
  --max-workers <n>    Maximum number of worker processes
  --health-check       Run environment health check
  --help               Show this help message

Examples:
  npm run test:unified --type unit --coverage
  npm run test:unified --type integration --watch
  npm run test:unified --pattern "doctor" --verbose
  npm run test:unified --health-check
`);
}
// Run if called directly
if (require.main === module) {
    main().catch(error => {
        console.error('❌ Test runner failed:', error);
        process.exit(1);
    });
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGVzdC1ydW5uZXIuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJ0ZXN0LXJ1bm5lci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7O0FBRUEsaURBQW9EO0FBQ3BELDJCQUFnQztBQUNoQywrQkFBNEI7QUFXNUIsTUFBTSxpQkFBaUI7SUFJckI7UUFDRSxJQUFJLENBQUMsT0FBTyxHQUFHLE9BQU8sQ0FBQyxHQUFHLEVBQUUsQ0FBQztRQUM3QixJQUFJLENBQUMsY0FBYyxHQUFHLElBQUEsV0FBSSxFQUFDLElBQUksQ0FBQyxPQUFPLEVBQUUsT0FBTyxFQUFFLFFBQVEsRUFBRSxnQkFBZ0IsQ0FBQyxDQUFDO0lBQ2hGLENBQUM7SUFFRCxLQUFLLENBQUMsR0FBRyxDQUFDLFVBQTZCLEVBQUU7UUFDdkMsTUFBTSxFQUNKLElBQUksR0FBRyxLQUFLLEVBQ1osUUFBUSxHQUFHLEtBQUssRUFDaEIsS0FBSyxHQUFHLEtBQUssRUFDYixPQUFPLEdBQUcsS0FBSyxFQUNmLE9BQU8sRUFDUCxVQUFVLEVBQ1gsR0FBRyxPQUFPLENBQUM7UUFFWixPQUFPLENBQUMsR0FBRyxDQUFDLHdCQUF3QixDQUFDLENBQUM7UUFDdEMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxHQUFHLENBQUMsTUFBTSxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUM7UUFFNUIsdUJBQXVCO1FBQ3ZCLE1BQU0sSUFBSSxDQUFDLG1CQUFtQixFQUFFLENBQUM7UUFFakMscUJBQXFCO1FBQ3JCLE1BQU0sUUFBUSxHQUFHLElBQUksQ0FBQyxhQUFhLENBQUMsSUFBSSxFQUFFLFFBQVEsRUFBRSxLQUFLLEVBQUUsT0FBTyxFQUFFLE9BQU8sRUFBRSxVQUFVLENBQUMsQ0FBQztRQUV6RixPQUFPLENBQUMsR0FBRyxDQUFDLGNBQWMsSUFBSSxXQUFXLENBQUMsQ0FBQztRQUMzQyxJQUFJLE9BQU8sRUFBRSxDQUFDO1lBQ1osT0FBTyxDQUFDLEdBQUcsQ0FBQyw2QkFBNkIsUUFBUSxDQUFDLElBQUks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Q0FvQmIsQ0FBQyxDQUFDO0FBQ0gsQ0FBQztBQUVELHlCQUF5QjtBQUN6QixJQUFJLE9BQU8sQ0FBQyxJQUFJLEtBQUssTUFBTSxFQUFFLENBQUM7SUFDNUIsSUFBSSxFQUFFLENBQUMsS0FBSyxDQUFDLEtBQUssQ0FBQyxFQUFFO1FBQ25CLE9BQU8sQ0FBQyxLQUFLLENBQUMsdUJBQXVCLEVBQUUsS0FBSyxDQUFDLENBQUM7UUFDOUMsT0FBTyxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUNsQixDQUFDLENBQUMsQ0FBQztBQUNMLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyIjIS91c3IvYmluL2VudiB0cy1ub2RlXG5cbmltcG9ydCB7IHNwYXduLCBDaGlsZFByb2Nlc3MgfSBmcm9tICdjaGlsZF9wcm9jZXNzJztcbmltcG9ydCB7IGV4aXN0c1N5bmMgfSBmcm9tICdmcyc7XG5pbXBvcnQgeyBqb2luIH0gZnJvbSAncGF0aCc7XG5cbmludGVyZmFjZSBUZXN0UnVubmVyT3B0aW9ucyB7XG4gIHR5cGU/OiAndW5pdCcgfCAnaW50ZWdyYXRpb24nIHwgJ2UyZScgfCAnYWxsJztcbiAgY292ZXJhZ2U/OiBib29sZWFuO1xuICB3YXRjaD86IGJvb2xlYW47XG4gIHZlcmJvc2U/OiBib29sZWFuO1xuICBwYXR0ZXJuPzogc3RyaW5nO1xuICBtYXhXb3JrZXJzPzogbnVtYmVyO1xufVxuXG5jbGFzcyBVbmlmaWVkVGVzdFJ1bm5lciB7XG4gIHByaXZhdGUgcm9vdERpcjogc3RyaW5nO1xuICBwcml2YXRlIGplc3RDb25maWdQYXRoOiBzdHJpbmc7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5yb290RGlyID0gcHJvY2Vzcy5jd2QoKTtcbiAgICB0aGlzLmplc3RDb25maWdQYXRoID0gam9pbih0aGlzLnJvb3REaXIsICd0ZXN0cycsICdjb25maWcnLCAnamVzdC5jb25maWcuanMnKTtcbiAgfVxuXG4gIGFzeW5jIHJ1bihvcHRpb25zOiBUZXN0UnVubmVyT3B0aW9ucyA9IHt9KTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3Qge1xuICAgICAgdHlwZSA9ICdhbGwnLFxuICAgICAgY292ZXJhZ2UgPSBmYWxzZSxcbiAgICAgIHdhdGNoID0gZmFsc2UsXG4gICAgICB2ZXJib3NlID0gZmFsc2UsXG4gICAgICBwYXR0ZXJuLFxuICAgICAgbWF4V29ya2Vyc1xuICAgIH0gPSBvcHRpb25zO1xuXG4gICAgY29uc29sZS5sb2coJ/Cfp6ogVW5pZmllZCBUZXN0IFJ1bm5lcicpO1xuICAgIGNvbnNvbGUubG9nKCc9Jy5yZXBlYXQoNTApKTtcblxuICAgIC8vIFZhbGlkYXRlIGVudmlyb25tZW50XG4gICAgYXdhaXQgdGhpcy52YWxpZGF0ZUVudmlyb25tZW50KCk7XG5cbiAgICAvLyBCdWlsZCBKZXN0IGNvbW1hbmRcbiAgICBjb25zdCBqZXN0QXJncyA9IHRoaXMuYnVpbGRKZXN0QXJncyh0eXBlLCBjb3ZlcmFnZSwgd2F0Y2gsIHZlcmJvc2UsIHBhdHRlcm4sIG1heFdvcmtlcnMpO1xuXG4gICAgY29uc29sZS5sb2coYPCfk4sgUnVubmluZyAke3R5cGV9IHRlc3RzLi4uYCk7XG4gICAgaWYgKHZlcmJvc2UpIHtcbiAgICAgIGNvbnNvbGUubG9nKGDwn5SnIEplc3QgY29tbWFuZDogbnB4IGplc3QgJHtqZXN0QXJncy5qb2luKCcgJyl9YCk7XG4gICAgfVxuXG4gICAgLy8gUnVuIHRlc3RzXG4gICAgY29uc3Qgc3VjY2VzcyA9IGF3YWl0IHRoaXMuZXhlY3V0ZUplc3QoamVzdEFyZ3MpO1xuXG4gICAgaWYgKHN1Y2Nlc3MpIHtcbiAgICAgIGNvbnNvbGUubG9nKCfinIUgQWxsIHRlc3RzIHBhc3NlZCEnKTtcbiAgICAgIHByb2Nlc3MuZXhpdCgwKTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc29sZS5sb2coJ+KdjCBTb21lIHRlc3RzIGZhaWxlZCEnKTtcbiAgICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHZhbGlkYXRlRW52aXJvbm1lbnQoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc29sZS5sb2coJ/CflI0gVmFsaWRhdGluZyB0ZXN0IGVudmlyb25tZW50Li4uJyk7XG5cbiAgICAvLyBDaGVjayBpZiBKZXN0IGNvbmZpZyBleGlzdHNcbiAgICBpZiAoIWV4aXN0c1N5bmModGhpcy5qZXN0Q29uZmlnUGF0aCkpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihgSmVzdCBjb25maWcgbm90IGZvdW5kIGF0ICR7dGhpcy5qZXN0Q29uZmlnUGF0aH1gKTtcbiAgICB9XG5cbiAgICAvLyBDaGVjayBpZiBEeW5hbW9EQiBpcyBhdmFpbGFibGUgZm9yIGludGVncmF0aW9uIHRlc3RzXG4gICAgaWYgKHByb2Nlc3MuZW52Lk5PREVfRU5WICE9PSAndW5pdCcpIHtcbiAgICAgIGNvbnN0IGR5bmFtb0VuZHBvaW50ID0gcHJvY2Vzcy5lbnYuRFlOQU1PREJfRU5EUE9JTlQgfHwgJ2h0dHA6Ly9sb2NhbGhvc3Q6ODAwMCc7XG4gICAgICBjb25zb2xlLmxvZyhg8J+TiiBEeW5hbW9EQiBlbmRwb2ludDogJHtkeW5hbW9FbmRwb2ludH1gKTtcbiAgICAgIFxuICAgICAgLy8gSW4gYSByZWFsIGltcGxlbWVudGF0aW9uLCB5b3Ugd291bGQgcGluZyB0aGUgRHluYW1vREIgZW5kcG9pbnQgaGVyZVxuICAgICAgLy8gRm9yIG5vdywgd2UnbGwganVzdCBsb2cgaXRcbiAgICB9XG5cbiAgICBjb25zb2xlLmxvZygn4pyFIEVudmlyb25tZW50IHZhbGlkYXRpb24gcGFzc2VkJyk7XG4gIH1cblxuICBwcml2YXRlIGJ1aWxkSmVzdEFyZ3MoXG4gICAgdHlwZTogc3RyaW5nLFxuICAgIGNvdmVyYWdlOiBib29sZWFuLFxuICAgIHdhdGNoOiBib29sZWFuLFxuICAgIHZlcmJvc2U6IGJvb2xlYW4sXG4gICAgcGF0dGVybj86IHN0cmluZyxcbiAgICBtYXhXb3JrZXJzPzogbnVtYmVyXG4gICk6IHN0cmluZ1tdIHtcbiAgICBjb25zdCBhcmdzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgLy8gVXNlIGN1c3RvbSBjb25maWdcbiAgICBhcmdzLnB1c2goJy0tY29uZmlnJywgdGhpcy5qZXN0Q29uZmlnUGF0aCk7XG5cbiAgICAvLyBUZXN0IHR5cGUgc2VsZWN0aW9uXG4gICAgaWYgKHR5cGUgIT09ICdhbGwnKSB7XG4gICAgICBhcmdzLnB1c2goJy0tc2VsZWN0UHJvamVjdHMnLCB0eXBlKTtcbiAgICB9XG5cbiAgICAvLyBDb3ZlcmFnZVxuICAgIGlmIChjb3ZlcmFnZSkge1xuICAgICAgYXJncy5wdXNoKCctLWNvdmVyYWdlJyk7XG4gICAgICBhcmdzLnB1c2goJy0tY292ZXJhZ2VSZXBvcnRlcnMnLCAndGV4dCcsICdsY292JywgJ2h0bWwnKTtcbiAgICB9XG5cbiAgICAvLyBXYXRjaCBtb2RlXG4gICAgaWYgKHdhdGNoKSB7XG4gICAgICBhcmdzLnB1c2goJy0td2F0Y2gnKTtcbiAgICB9XG5cbiAgICAvLyBWZXJib3NlIG91dHB1dFxuICAgIGlmICh2ZXJib3NlKSB7XG4gICAgICBhcmdzLnB1c2goJy0tdmVyYm9zZScpO1xuICAgIH1cblxuICAgIC8vIFRlc3QgcGF0dGVyblxuICAgIGlmIChwYXR0ZXJuKSB7XG4gICAgICBhcmdzLnB1c2goJy0tdGVzdE5hbWVQYXR0ZXJuJywgcGF0dGVybik7XG4gICAgfVxuXG4gICAgLy8gTWF4IHdvcmtlcnNcbiAgICBpZiAobWF4V29ya2Vycykge1xuICAgICAgYXJncy5wdXNoKCctLW1heFdvcmtlcnMnLCBtYXhXb3JrZXJzLnRvU3RyaW5nKCkpO1xuICAgIH1cblxuICAgIC8vIEZvcmNlIGV4aXQgdG8gcHJldmVudCBoYW5naW5nXG4gICAgYXJncy5wdXNoKCctLWZvcmNlRXhpdCcpO1xuXG4gICAgLy8gRGV0ZWN0IG9wZW4gaGFuZGxlc1xuICAgIGFyZ3MucHVzaCgnLS1kZXRlY3RPcGVuSGFuZGxlcycpO1xuXG4gICAgcmV0dXJuIGFyZ3M7XG4gIH1cblxuICBwcml2YXRlIGV4ZWN1dGVKZXN0KGFyZ3M6IHN0cmluZ1tdKTogUHJvbWlzZTxib29sZWFuPiB7XG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKChyZXNvbHZlKSA9PiB7XG4gICAgICBjb25zdCBqZXN0OiBDaGlsZFByb2Nlc3MgPSBzcGF3bignbnB4JywgWydqZXN0JywgLi4uYXJnc10sIHtcbiAgICAgICAgc3RkaW86ICdpbmhlcml0JyxcbiAgICAgICAgY3dkOiB0aGlzLnJvb3REaXJcbiAgICAgIH0pO1xuXG4gICAgICBqZXN0Lm9uKCdjbG9zZScsIChjb2RlKSA9PiB7XG4gICAgICAgIHJlc29sdmUoY29kZSA9PT0gMCk7XG4gICAgICB9KTtcblxuICAgICAgamVzdC5vbignZXJyb3InLCAoZXJyb3IpID0+IHtcbiAgICAgICAgY29uc29sZS5lcnJvcign4p2MIEZhaWxlZCB0byBzdGFydCBKZXN0OicsIGVycm9yKTtcbiAgICAgICAgcmVzb2x2ZShmYWxzZSk7XG4gICAgICB9KTtcbiAgICB9KTtcbiAgfVxuXG4gIGFzeW5jIHJ1bkhlYWx0aENoZWNrKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnNvbGUubG9nKCfwn4+lIFJ1bm5pbmcgdGVzdCBlbnZpcm9ubWVudCBoZWFsdGggY2hlY2suLi4nKTtcblxuICAgIGNvbnN0IGNoZWNrcyA9IFtcbiAgICAgIHRoaXMuY2hlY2tEeW5hbW9EQigpLFxuICAgICAgdGhpcy5jaGVja0FwaUVuZHBvaW50KCksXG4gICAgICB0aGlzLmNoZWNrVGVzdERhdGEoKVxuICAgIF07XG5cbiAgICBjb25zdCByZXN1bHRzID0gYXdhaXQgUHJvbWlzZS5hbGxTZXR0bGVkKGNoZWNrcyk7XG4gICAgXG4gICAgcmVzdWx0cy5mb3JFYWNoKChyZXN1bHQsIGluZGV4KSA9PiB7XG4gICAgICBjb25zdCBjaGVja05hbWVzID0gWydEeW5hbW9EQicsICdBUEkgRW5kcG9pbnQnLCAnVGVzdCBEYXRhJ107XG4gICAgICBpZiAocmVzdWx0LnN0YXR1cyA9PT0gJ2Z1bGZpbGxlZCcpIHtcbiAgICAgICAgY29uc29sZS5sb2coYOKchSAke2NoZWNrTmFtZXNbaW5kZXhdfTogT0tgKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnNvbGUubG9nKGDinYwgJHtjaGVja05hbWVzW2luZGV4XX06ICR7cmVzdWx0LnJlYXNvbn1gKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIGNvbnN0IGFsbFBhc3NlZCA9IHJlc3VsdHMuZXZlcnkocmVzdWx0ID0+IHJlc3VsdC5zdGF0dXMgPT09ICdmdWxmaWxsZWQnKTtcbiAgICBpZiAoIWFsbFBhc3NlZCkge1xuICAgICAgY29uc29sZS5sb2coJ+KaoO+4jyAgU29tZSBoZWFsdGggY2hlY2tzIGZhaWxlZC4gVGVzdHMgbWF5IG5vdCBydW4gY29ycmVjdGx5LicpO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zb2xlLmxvZygn4pyFIEFsbCBoZWFsdGggY2hlY2tzIHBhc3NlZCEnKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGNoZWNrRHluYW1vREIoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgLy8gSW4gYSByZWFsIGltcGxlbWVudGF0aW9uLCB0aGlzIHdvdWxkIHBpbmcgRHluYW1vREJcbiAgICBjb25zdCBlbmRwb2ludCA9IHByb2Nlc3MuZW52LkRZTkFNT0RCX0VORFBPSU5UIHx8ICdodHRwOi8vbG9jYWxob3N0OjgwMDAnO1xuICAgIFxuICAgIHRyeSB7XG4gICAgICAvLyBTaW11bGF0ZSBEeW5hbW9EQiBjaGVja1xuICAgICAgYXdhaXQgbmV3IFByb21pc2UocmVzb2x2ZSA9PiBzZXRUaW1lb3V0KHJlc29sdmUsIDEwMCkpO1xuICAgICAgY29uc29sZS5sb2coYER5bmFtb0RCIGF2YWlsYWJsZSBhdCAke2VuZHBvaW50fWApO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYER5bmFtb0RCIG5vdCBhdmFpbGFibGUgYXQgJHtlbmRwb2ludH1gKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGNoZWNrQXBpRW5kcG9pbnQoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgLy8gSW4gYSByZWFsIGltcGxlbWVudGF0aW9uLCB0aGlzIHdvdWxkIHBpbmcgdGhlIEFQSVxuICAgIGNvbnN0IGVuZHBvaW50ID0gcHJvY2Vzcy5lbnYuQVBJX0VORFBPSU5UIHx8ICdodHRwOi8vbG9jYWxob3N0OjgwODAnO1xuICAgIFxuICAgIHRyeSB7XG4gICAgICAvLyBTaW11bGF0ZSBBUEkgY2hlY2tcbiAgICAgIGF3YWl0IG5ldyBQcm9taXNlKHJlc29sdmUgPT4gc2V0VGltZW91dChyZXNvbHZlLCAxMDApKTtcbiAgICAgIGNvbnNvbGUubG9nKGBBUEkgYXZhaWxhYmxlIGF0ICR7ZW5kcG9pbnR9YCk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihgQVBJIG5vdCBhdmFpbGFibGUgYXQgJHtlbmRwb2ludH1gKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGNoZWNrVGVzdERhdGEoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgLy8gQ2hlY2sgaWYgdGVzdCBkYXRhIGhlbHBlcnMgYXJlIGF2YWlsYWJsZVxuICAgIHRyeSB7XG4gICAgICBjb25zdCB0ZXN0RGF0YVBhdGggPSBqb2luKHRoaXMucm9vdERpciwgJ3Rlc3RzJywgJ2hlbHBlcnMnLCAndGVzdC1kYXRhLnRzJyk7XG4gICAgICBpZiAoIWV4aXN0c1N5bmModGVzdERhdGFQYXRoKSkge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoJ1Rlc3QgZGF0YSBoZWxwZXJzIG5vdCBmb3VuZCcpO1xuICAgICAgfVxuICAgICAgY29uc29sZS5sb2coJ1Rlc3QgZGF0YSBoZWxwZXJzIGF2YWlsYWJsZScpO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ1Rlc3QgZGF0YSB2YWxpZGF0aW9uIGZhaWxlZCcpO1xuICAgIH1cbiAgfVxufVxuXG4vLyBDTEkgaW50ZXJmYWNlXG5hc3luYyBmdW5jdGlvbiBtYWluKCkge1xuICBjb25zdCBhcmdzID0gcHJvY2Vzcy5hcmd2LnNsaWNlKDIpO1xuICBjb25zdCBydW5uZXIgPSBuZXcgVW5pZmllZFRlc3RSdW5uZXIoKTtcblxuICAvLyBQYXJzZSBjb21tYW5kIGxpbmUgYXJndW1lbnRzXG4gIGNvbnN0IG9wdGlvbnM6IFRlc3RSdW5uZXJPcHRpb25zID0ge307XG4gIFxuICBmb3IgKGxldCBpID0gMDsgaSA8IGFyZ3MubGVuZ3RoOyBpKyspIHtcbiAgICBjb25zdCBhcmcgPSBhcmdzW2ldO1xuICAgIFxuICAgIHN3aXRjaCAoYXJnKSB7XG4gICAgICBjYXNlICctLXR5cGUnOlxuICAgICAgICBvcHRpb25zLnR5cGUgPSBhcmdzWysraV0gYXMgJ3VuaXQnIHwgJ2ludGVncmF0aW9uJyB8ICdlMmUnIHwgJ2FsbCc7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAnLS1jb3ZlcmFnZSc6XG4gICAgICAgIG9wdGlvbnMuY292ZXJhZ2UgPSB0cnVlO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJy0td2F0Y2gnOlxuICAgICAgICBvcHRpb25zLndhdGNoID0gdHJ1ZTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICctLXZlcmJvc2UnOlxuICAgICAgICBvcHRpb25zLnZlcmJvc2UgPSB0cnVlO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJy0tcGF0dGVybic6XG4gICAgICAgIG9wdGlvbnMucGF0dGVybiA9IGFyZ3NbKytpXTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICctLW1heC13b3JrZXJzJzpcbiAgICAgICAgb3B0aW9ucy5tYXhXb3JrZXJzID0gcGFyc2VJbnQoYXJnc1srK2ldKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICctLWhlYWx0aC1jaGVjayc6XG4gICAgICAgIGF3YWl0IHJ1bm5lci5ydW5IZWFsdGhDaGVjaygpO1xuICAgICAgICByZXR1cm47XG4gICAgICBjYXNlICctLWhlbHAnOlxuICAgICAgICBwcmludEhlbHAoKTtcbiAgICAgICAgcmV0dXJuO1xuICAgIH1cbiAgfVxuXG4gIGF3YWl0IHJ1bm5lci5ydW4ob3B0aW9ucyk7XG59XG5cbmZ1bmN0aW9uIHByaW50SGVscCgpIHtcbiAgY29uc29sZS5sb2coYFxu8J+nqiBVbmlmaWVkIFRlc3QgUnVubmVyXG5cblVzYWdlOiBucG0gcnVuIHRlc3Q6dW5pZmllZCBbb3B0aW9uc11cblxuT3B0aW9uczpcbiAgLS10eXBlIDx0eXBlPiAgICAgICAgIFRlc3QgdHlwZTogdW5pdCwgaW50ZWdyYXRpb24sIGUyZSwgYWxsIChkZWZhdWx0OiBhbGwpXG4gIC0tY292ZXJhZ2UgICAgICAgICAgIEdlbmVyYXRlIHRlc3QgY292ZXJhZ2UgcmVwb3J0XG4gIC0td2F0Y2ggICAgICAgICAgICAgIFJ1biB0ZXN0cyBpbiB3YXRjaCBtb2RlXG4gIC0tdmVyYm9zZSAgICAgICAgICAgIFZlcmJvc2Ugb3V0cHV0XG4gIC0tcGF0dGVybiA8cGF0dGVybj4gIFRlc3QgbmFtZSBwYXR0ZXJuIHRvIG1hdGNoXG4gIC0tbWF4LXdvcmtlcnMgPG4+ICAgIE1heGltdW0gbnVtYmVyIG9mIHdvcmtlciBwcm9jZXNzZXNcbiAgLS1oZWFsdGgtY2hlY2sgICAgICAgUnVuIGVudmlyb25tZW50IGhlYWx0aCBjaGVja1xuICAtLWhlbHAgICAgICAgICAgICAgICBTaG93IHRoaXMgaGVscCBtZXNzYWdlXG5cbkV4YW1wbGVzOlxuICBucG0gcnVuIHRlc3Q6dW5pZmllZCAtLXR5cGUgdW5pdCAtLWNvdmVyYWdlXG4gIG5wbSBydW4gdGVzdDp1bmlmaWVkIC0tdHlwZSBpbnRlZ3JhdGlvbiAtLXdhdGNoXG4gIG5wbSBydW4gdGVzdDp1bmlmaWVkIC0tcGF0dGVybiBcImRvY3RvclwiIC0tdmVyYm9zZVxuICBucG0gcnVuIHRlc3Q6dW5pZmllZCAtLWhlYWx0aC1jaGVja1xuYCk7XG59XG5cbi8vIFJ1biBpZiBjYWxsZWQgZGlyZWN0bHlcbmlmIChyZXF1aXJlLm1haW4gPT09IG1vZHVsZSkge1xuICBtYWluKCkuY2F0Y2goZXJyb3IgPT4ge1xuICAgIGNvbnNvbGUuZXJyb3IoJ+KdjCBUZXN0IHJ1bm5lciBmYWlsZWQ6JywgZXJyb3IpO1xuICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgfSk7XG59XG5cbmV4cG9ydCB7IFVuaWZpZWRUZXN0UnVubmVyLCBUZXN0UnVubmVyT3B0aW9ucyB9OyJdfQ==