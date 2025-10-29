"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLambdaFunctionName = exports.getTableName = exports.getEnvironmentConfig = void 0;
const baseConfig = {
    region: 'us-east-1',
    dynamodb: {
        billingMode: 'PAY_PER_REQUEST',
        pointInTimeRecovery: true,
        removalPolicy: 'DESTROY',
    },
    lambda: {
        runtime: 'nodejs18.x',
        timeout: 30,
        memorySize: 512,
        logRetention: 30,
        enableXRay: false,
    },
    api: {
        throttling: {
            rateLimit: 1000,
            burstLimit: 2000,
        },
        logging: {
            level: 'ERROR',
            dataTrace: false,
        },
    },
    monitoring: {
        enableDetailedMetrics: true,
        errorThreshold: 5,
        latencyThreshold: 5000,
    },
    security: {
        enableWAF: false,
        corsOrigins: ['*'],
    },
};
const environmentConfigs = {
    local: {
        ...baseConfig,
        nodeEnv: 'local',
        dynamodb: {
            ...baseConfig.dynamodb,
            removalPolicy: 'DESTROY',
        },
        lambda: {
            ...baseConfig.lambda,
            logRetention: 7,
        },
        api: {
            ...baseConfig.api,
            logging: {
                level: 'INFO',
                dataTrace: true,
            },
        },
        monitoring: {
            ...baseConfig.monitoring,
            enableDetailedMetrics: false,
        },
    },
    dev: {
        ...baseConfig,
        nodeEnv: 'development',
        dynamodb: {
            ...baseConfig.dynamodb,
            removalPolicy: 'DESTROY',
        },
        lambda: {
            ...baseConfig.lambda,
            logRetention: 14,
        },
        api: {
            ...baseConfig.api,
            logging: {
                level: 'INFO',
                dataTrace: true,
            },
        },
    },
    staging: {
        ...baseConfig,
        nodeEnv: 'staging',
        dynamodb: {
            ...baseConfig.dynamodb,
            pointInTimeRecovery: true,
            removalPolicy: 'RETAIN',
        },
        lambda: {
            ...baseConfig.lambda,
            logRetention: 30,
            enableXRay: true,
        },
        api: {
            ...baseConfig.api,
            throttling: {
                rateLimit: 2000,
                burstLimit: 4000,
            },
        },
        monitoring: {
            ...baseConfig.monitoring,
            errorThreshold: 3,
            latencyThreshold: 3000,
        },
        security: {
            ...baseConfig.security,
            enableWAF: true,
        },
    },
    prod: {
        ...baseConfig,
        nodeEnv: 'production',
        dynamodb: {
            ...baseConfig.dynamodb,
            pointInTimeRecovery: true,
            removalPolicy: 'RETAIN',
        },
        lambda: {
            ...baseConfig.lambda,
            logRetention: 90,
            enableXRay: true,
            memorySize: 1024,
        },
        api: {
            ...baseConfig.api,
            throttling: {
                rateLimit: 5000,
                burstLimit: 10000,
            },
            logging: {
                level: 'ERROR',
                dataTrace: false,
            },
        },
        monitoring: {
            ...baseConfig.monitoring,
            errorThreshold: 1,
            latencyThreshold: 2000,
            alarmNotificationEmail: 'alerts@telehealth.com',
        },
        security: {
            ...baseConfig.security,
            enableWAF: true,
            corsOrigins: ['https://telehealth.com', 'https://app.telehealth.com'],
        },
    },
};
function getEnvironmentConfig(environment) {
    const config = environmentConfigs[environment];
    if (!config) {
        throw new Error(`Unknown environment: ${environment}. Available environments: ${Object.keys(environmentConfigs).join(', ')}`);
    }
    return config;
}
exports.getEnvironmentConfig = getEnvironmentConfig;
function getTableName(baseName, environment) {
    return `${environment}-${baseName}`;
}
exports.getTableName = getTableName;
function getLambdaFunctionName(baseName, environment) {
    return `${environment}-${baseName}`;
}
exports.getLambdaFunctionName = getLambdaFunctionName;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZW52aXJvbm1lbnQuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyIuLi8uLi9jb25maWcvZW52aXJvbm1lbnQudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBK0NBLE1BQU0sVUFBVSxHQUF1QztJQUNyRCxNQUFNLEVBQUUsV0FBVztJQUVuQixRQUFRLEVBQUU7UUFDUixXQUFXLEVBQUUsaUJBQWlCO1FBQzlCLG1CQUFtQixFQUFFLElBQUk7UUFDekIsYUFBYSxFQUFFLFNBQVM7S0FDekI7SUFFRCxNQUFNLEVBQUU7UUFDTixPQUFPLEVBQUUsWUFBWTtRQUNyQixPQUFPLEVBQUUsRUFBRTtRQUNYLFVBQVUsRUFBRSxHQUFHO1FBQ2YsWUFBWSxFQUFFLEVBQUU7UUFDaEIsVUFBVSxFQUFFLEtBQUs7S0FDbEI7SUFFRCxHQUFHLEVBQUU7UUFDSCxVQUFVLEVBQUU7WUFDVixTQUFTLEVBQUUsSUFBSTtZQUNmLFVBQVUsRUFBRSxJQUFJO1NBQ2pCO1FBQ0QsT0FBTyxFQUFFO1lBQ1AsS0FBSyxFQUFFLE9BQU87WUFDZCxTQUFTLEVBQUUsS0FBSztTQUNqQjtLQUNGO0lBRUQsVUFBVSxFQUFFO1FBQ1YscUJBQXFCLEVBQUUsSUFBSTtRQUMzQixjQUFjLEVBQUUsQ0FBQztRQUNqQixnQkFBZ0IsRUFBRSxJQUFJO0tBQ3ZCO0lBRUQsUUFBUSxFQUFFO1FBQ1IsU0FBUyxFQUFFLEtBQUs7UUFDaEIsV0FBVyxFQUFFLENBQUMsR0FBRyxDQUFDO0tBQ25CO0NBQ0YsQ0FBQztBQUVGLE1BQU0sa0JBQWtCLEdBQXNDO0lBQzVELEtBQUssRUFBRTtRQUNMLEdBQUcsVUFBVTtRQUNiLE9BQU8sRUFBRSxPQUFPO1FBQ2hCLFFBQVEsRUFBRTtZQUNSLEdBQUcsVUFBVSxDQUFDLFFBQVE7WUFDdEIsYUFBYSxFQUFFLFNBQVM7U0FDekI7UUFDRCxNQUFNLEVBQUU7WUFDTixHQUFHLFVBQVUsQ0FBQyxNQUFNO1lBQ3BCLFlBQVksRUFBRSxDQUFDO1NBQ2hCO1FBQ0Qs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SSxDQUFDLGtCQUFrQixDQUFDLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUMsQ0FBQztLQUMvSDtJQUNELE9BQU8sTUFBTSxDQUFDO0FBQ2hCLENBQUM7QUFORCxvREFNQztBQUVELFNBQWdCLFlBQVksQ0FBQyxRQUFnQixFQUFFLFdBQW1CO0lBQ2hFLE9BQU8sR0FBRyxXQUFXLElBQUksUUFBUSxFQUFFLENBQUM7QUFDdEMsQ0FBQztBQUZELG9DQUVDO0FBRUQsU0FBZ0IscUJBQXFCLENBQUMsUUFBZ0IsRUFBRSxXQUFtQjtJQUN6RSxPQUFPLEdBQUcsV0FBVyxJQUFJLFFBQVEsRUFBRSxDQUFDO0FBQ3RDLENBQUM7QUFGRCxzREFFQyIsInNvdXJjZXNDb250ZW50IjpbImV4cG9ydCBpbnRlcmZhY2UgRW52aXJvbm1lbnRDb25maWcge1xuICByZWdpb246IHN0cmluZztcbiAgbm9kZUVudjogJ2xvY2FsJyB8ICdkZXZlbG9wbWVudCcgfCAnc3RhZ2luZycgfCAncHJvZHVjdGlvbic7XG4gIFxuICAvLyBEYXRhYmFzZSBjb25maWd1cmF0aW9uXG4gIGR5bmFtb2RiOiB7XG4gICAgYmlsbGluZ01vZGU6ICdQQVlfUEVSX1JFUVVFU1QnIHwgJ1BST1ZJU0lPTkVEJztcbiAgICBwb2ludEluVGltZVJlY292ZXJ5OiBib29sZWFuO1xuICAgIHJlbW92YWxQb2xpY3k6ICdERVNUUk9ZJyB8ICdSRVRBSU4nIHwgJ1NOQVBTSE9UJztcbiAgfTtcbiAgXG4gIC8vIExhbWJkYSBjb25maWd1cmF0aW9uXG4gIGxhbWJkYToge1xuICAgIHJ1bnRpbWU6IHN0cmluZztcbiAgICB0aW1lb3V0OiBudW1iZXI7XG4gICAgbWVtb3J5U2l6ZTogbnVtYmVyO1xuICAgIGxvZ1JldGVudGlvbjogbnVtYmVyOyAvLyBkYXlzXG4gICAgZW5hYmxlWFJheTogYm9vbGVhbjtcbiAgfTtcbiAgXG4gIC8vIEFQSSBHYXRld2F5IGNvbmZpZ3VyYXRpb25cbiAgYXBpOiB7XG4gICAgdGhyb3R0bGluZzoge1xuICAgICAgcmF0ZUxpbWl0OiBudW1iZXI7XG4gICAgICBidXJzdExpbWl0OiBudW1iZXI7XG4gICAgfTtcbiAgICBsb2dnaW5nOiB7XG4gICAgICBsZXZlbDogJ0VSUk9SJyB8ICdJTkZPJyB8ICdPRkYnO1xuICAgICAgZGF0YVRyYWNlOiBib29sZWFuO1xuICAgIH07XG4gIH07XG4gIFxuICAvLyBNb25pdG9yaW5nIGNvbmZpZ3VyYXRpb25cbiAgbW9uaXRvcmluZzoge1xuICAgIGVuYWJsZURldGFpbGVkTWV0cmljczogYm9vbGVhbjtcbiAgICBhbGFybU5vdGlmaWNhdGlvbkVtYWlsPzogc3RyaW5nO1xuICAgIGVycm9yVGhyZXNob2xkOiBudW1iZXI7XG4gICAgbGF0ZW5jeVRocmVzaG9sZDogbnVtYmVyOyAvLyBtaWxsaXNlY29uZHNcbiAgfTtcbiAgXG4gIC8vIFNlY3VyaXR5IGNvbmZpZ3VyYXRpb25cbiAgc2VjdXJpdHk6IHtcbiAgICBlbmFibGVXQUY6IGJvb2xlYW47XG4gICAgY29yc09yaWdpbnM6IHN0cmluZ1tdO1xuICB9O1xufVxuXG5jb25zdCBiYXNlQ29uZmlnOiBPbWl0PEVudmlyb25tZW50Q29uZmlnLCAnbm9kZUVudic+ID0ge1xuICByZWdpb246ICd1cy1lYXN0LTEnLFxuICBcbiAgZHluYW1vZGI6IHtcbiAgICBiaWxsaW5nTW9kZTogJ1BBWV9QRVJfUkVRVUVTVCcsXG4gICAgcG9pbnRJblRpbWVSZWNvdmVyeTogdHJ1ZSxcbiAgICByZW1vdmFsUG9saWN5OiAnREVTVFJPWScsXG4gIH0sXG4gIFxuICBsYW1iZGE6IHtcbiAgICBydW50aW1lOiAnbm9kZWpzMTgueCcsXG4gICAgdGltZW91dDogMzAsXG4gICAgbWVtb3J5U2l6ZTogNTEyLFxuICAgIGxvZ1JldGVudGlvbjogMzAsXG4gICAgZW5hYmxlWFJheTogZmFsc2UsXG4gIH0sXG4gIFxuICBhcGk6IHtcbiAgICB0aHJvdHRsaW5nOiB7XG4gICAgICByYXRlTGltaXQ6IDEwMDAsXG4gICAgICBidXJzdExpbWl0OiAyMDAwLFxuICAgIH0sXG4gICAgbG9nZ2luZzoge1xuICAgICAgbGV2ZWw6ICdFUlJPUicsXG4gICAgICBkYXRhVHJhY2U6IGZhbHNlLFxuICAgIH0sXG4gIH0sXG4gIFxuICBtb25pdG9yaW5nOiB7XG4gICAgZW5hYmxlRGV0YWlsZWRNZXRyaWNzOiB0cnVlLFxuICAgIGVycm9yVGhyZXNob2xkOiA1LFxuICAgIGxhdGVuY3lUaHJlc2hvbGQ6IDUwMDAsXG4gIH0sXG4gIFxuICBzZWN1cml0eToge1xuICAgIGVuYWJsZVdBRjogZmFsc2UsXG4gICAgY29yc09yaWdpbnM6IFsnKiddLFxuICB9LFxufTtcblxuY29uc3QgZW52aXJvbm1lbnRDb25maWdzOiBSZWNvcmQ8c3RyaW5nLCBFbnZpcm9ubWVudENvbmZpZz4gPSB7XG4gIGxvY2FsOiB7XG4gICAgLi4uYmFzZUNvbmZpZyxcbiAgICBub2RlRW52OiAnbG9jYWwnLFxuICAgIGR5bmFtb2RiOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLmR5bmFtb2RiLFxuICAgICAgcmVtb3ZhbFBvbGljeTogJ0RFU1RST1knLFxuICAgIH0sXG4gICAgbGFtYmRhOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLmxhbWJkYSxcbiAgICAgIGxvZ1JldGVudGlvbjogNyxcbiAgICB9LFxuICAgIGFwaToge1xuICAgICAgLi4uYmFzZUNvbmZpZy5hcGksXG4gICAgICBsb2dnaW5nOiB7XG4gICAgICAgIGxldmVsOiAnSU5GTycsXG4gICAgICAgIGRhdGFUcmFjZTogdHJ1ZSxcbiAgICAgIH0sXG4gICAgfSxcbiAgICBtb25pdG9yaW5nOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLm1vbml0b3JpbmcsXG4gICAgICBlbmFibGVEZXRhaWxlZE1ldHJpY3M6IGZhbHNlLFxuICAgIH0sXG4gIH0sXG4gIFxuICBkZXY6IHtcbiAgICAuLi5iYXNlQ29uZmlnLFxuICAgIG5vZGVFbnY6ICdkZXZlbG9wbWVudCcsXG4gICAgZHluYW1vZGI6IHtcbiAgICAgIC4uLmJhc2VDb25maWcuZHluYW1vZGIsXG4gICAgICByZW1vdmFsUG9saWN5OiAnREVTVFJPWScsXG4gICAgfSxcbiAgICBsYW1iZGE6IHtcbiAgICAgIC4uLmJhc2VDb25maWcubGFtYmRhLFxuICAgICAgbG9nUmV0ZW50aW9uOiAxNCxcbiAgICB9LFxuICAgIGFwaToge1xuICAgICAgLi4uYmFzZUNvbmZpZy5hcGksXG4gICAgICBsb2dnaW5nOiB7XG4gICAgICAgIGxldmVsOiAnSU5GTycsXG4gICAgICAgIGRhdGFUcmFjZTogdHJ1ZSxcbiAgICAgIH0sXG4gICAgfSxcbiAgfSxcbiAgXG4gIHN0YWdpbmc6IHtcbiAgICAuLi5iYXNlQ29uZmlnLFxuICAgIG5vZGVFbnY6ICdzdGFnaW5nJyxcbiAgICBkeW5hbW9kYjoge1xuICAgICAgLi4uYmFzZUNvbmZpZy5keW5hbW9kYixcbiAgICAgIHBvaW50SW5UaW1lUmVjb3Zlcnk6IHRydWUsXG4gICAgICByZW1vdmFsUG9saWN5OiAnUkVUQUlOJyxcbiAgICB9LFxuICAgIGxhbWJkYToge1xuICAgICAgLi4uYmFzZUNvbmZpZy5sYW1iZGEsXG4gICAgICBsb2dSZXRlbnRpb246IDMwLFxuICAgICAgZW5hYmxlWFJheTogdHJ1ZSxcbiAgICB9LFxuICAgIGFwaToge1xuICAgICAgLi4uYmFzZUNvbmZpZy5hcGksXG4gICAgICB0aHJvdHRsaW5nOiB7XG4gICAgICAgIHJhdGVMaW1pdDogMjAwMCxcbiAgICAgICAgYnVyc3RMaW1pdDogNDAwMCxcbiAgICAgIH0sXG4gICAgfSxcbiAgICBtb25pdG9yaW5nOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLm1vbml0b3JpbmcsXG4gICAgICBlcnJvclRocmVzaG9sZDogMyxcbiAgICAgIGxhdGVuY3lUaHJlc2hvbGQ6IDMwMDAsXG4gICAgfSxcbiAgICBzZWN1cml0eToge1xuICAgICAgLi4uYmFzZUNvbmZpZy5zZWN1cml0eSxcbiAgICAgIGVuYWJsZVdBRjogdHJ1ZSxcbiAgICB9LFxuICB9LFxuICBcbiAgcHJvZDoge1xuICAgIC4uLmJhc2VDb25maWcsXG4gICAgbm9kZUVudjogJ3Byb2R1Y3Rpb24nLFxuICAgIGR5bmFtb2RiOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLmR5bmFtb2RiLFxuICAgICAgcG9pbnRJblRpbWVSZWNvdmVyeTogdHJ1ZSxcbiAgICAgIHJlbW92YWxQb2xpY3k6ICdSRVRBSU4nLFxuICAgIH0sXG4gICAgbGFtYmRhOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLmxhbWJkYSxcbiAgICAgIGxvZ1JldGVudGlvbjogOTAsXG4gICAgICBlbmFibGVYUmF5OiB0cnVlLFxuICAgICAgbWVtb3J5U2l6ZTogMTAyNCxcbiAgICB9LFxuICAgIGFwaToge1xuICAgICAgLi4uYmFzZUNvbmZpZy5hcGksXG4gICAgICB0aHJvdHRsaW5nOiB7XG4gICAgICAgIHJhdGVMaW1pdDogNTAwMCxcbiAgICAgICAgYnVyc3RMaW1pdDogMTAwMDAsXG4gICAgICB9LFxuICAgICAgbG9nZ2luZzoge1xuICAgICAgICBsZXZlbDogJ0VSUk9SJyxcbiAgICAgICAgZGF0YVRyYWNlOiBmYWxzZSxcbiAgICAgIH0sXG4gICAgfSxcbiAgICBtb25pdG9yaW5nOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLm1vbml0b3JpbmcsXG4gICAgICBlcnJvclRocmVzaG9sZDogMSxcbiAgICAgIGxhdGVuY3lUaHJlc2hvbGQ6IDIwMDAsXG4gICAgICBhbGFybU5vdGlmaWNhdGlvbkVtYWlsOiAnYWxlcnRzQHRlbGVoZWFsdGguY29tJyxcbiAgICB9LFxuICAgIHNlY3VyaXR5OiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLnNlY3VyaXR5LFxuICAgICAgZW5hYmxlV0FGOiB0cnVlLFxuICAgICAgY29yc09yaWdpbnM6IFsnaHR0cHM6Ly90ZWxlaGVhbHRoLmNvbScsICdodHRwczovL2FwcC50ZWxlaGVhbHRoLmNvbSddLFxuICAgIH0sXG4gIH0sXG59O1xuXG5leHBvcnQgZnVuY3Rpb24gZ2V0RW52aXJvbm1lbnRDb25maWcoZW52aXJvbm1lbnQ6IHN0cmluZyk6IEVudmlyb25tZW50Q29uZmlnIHtcbiAgY29uc3QgY29uZmlnID0gZW52aXJvbm1lbnRDb25maWdzW2Vudmlyb25tZW50XTtcbiAgaWYgKCFjb25maWcpIHtcbiAgICB0aHJvdyBuZXcgRXJyb3IoYFVua25vd24gZW52aXJvbm1lbnQ6ICR7ZW52aXJvbm1lbnR9LiBBdmFpbGFibGUgZW52aXJvbm1lbnRzOiAke09iamVjdC5rZXlzKGVudmlyb25tZW50Q29uZmlncykuam9pbignLCAnKX1gKTtcbiAgfVxuICByZXR1cm4gY29uZmlnO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZ2V0VGFibGVOYW1lKGJhc2VOYW1lOiBzdHJpbmcsIGVudmlyb25tZW50OiBzdHJpbmcpOiBzdHJpbmcge1xuICByZXR1cm4gYCR7ZW52aXJvbm1lbnR9LSR7YmFzZU5hbWV9YDtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldExhbWJkYUZ1bmN0aW9uTmFtZShiYXNlTmFtZTogc3RyaW5nLCBlbnZpcm9ubWVudDogc3RyaW5nKTogc3RyaW5nIHtcbiAgcmV0dXJuIGAke2Vudmlyb25tZW50fS0ke2Jhc2VOYW1lfWA7XG59Il19