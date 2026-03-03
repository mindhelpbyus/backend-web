"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLambdaFunctionName = exports.getTableName = exports.getEnvironmentConfig = void 0;
const baseConfig = {
    region: 'us-east-1',
    rds: {
        instanceClass: 'db.t3.micro',
        multiAz: false,
        backupRetentionDays: 7,
        storageGb: 20,
        maxStorageGb: 100,
        deletionProtection: false,
        removalPolicy: 'DESTROY',
    },
    dynamodb: {
        billingMode: 'PAY_PER_REQUEST',
        pointInTimeRecovery: false,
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
    secrets: {
        databaseSecretName: 'telehealth/database',
        jwtSecretName: 'telehealth/jwt-secret',
        openaiKeySecretName: 'telehealth/openai-api-key',
    },
};
const environmentConfigs = {
    local: {
        ...baseConfig,
        nodeEnv: 'local',
        rds: {
            ...baseConfig.rds,
            removalPolicy: 'DESTROY',
        },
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
        secrets: {
            ...baseConfig.secrets,
            databaseSecretName: 'telehealth/local/database',
            jwtSecretName: 'telehealth/local/jwt-secret',
            openaiKeySecretName: 'telehealth/local/openai-api-key',
        },
    },
    dev: {
        ...baseConfig,
        nodeEnv: 'development',
        rds: {
            ...baseConfig.rds,
            removalPolicy: 'DESTROY',
        },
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
        secrets: {
            ...baseConfig.secrets,
            databaseSecretName: 'telehealth/dev/database',
            jwtSecretName: 'telehealth/dev/jwt-secret',
            openaiKeySecretName: 'telehealth/dev/openai-api-key',
        },
    },
    staging: {
        ...baseConfig,
        nodeEnv: 'staging',
        rds: {
            ...baseConfig.rds,
            multiAz: true,
            backupRetentionDays: 14,
            deletionProtection: true,
            removalPolicy: 'RETAIN',
        },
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
        secrets: {
            ...baseConfig.secrets,
            databaseSecretName: 'telehealth/staging/database',
            jwtSecretName: 'telehealth/staging/jwt-secret',
            openaiKeySecretName: 'telehealth/staging/openai-api-key',
        },
    },
    prod: {
        ...baseConfig,
        nodeEnv: 'production',
        rds: {
            ...baseConfig.rds,
            instanceClass: 'db.t3.small',
            multiAz: true,
            backupRetentionDays: 30,
            deletionProtection: true,
            removalPolicy: 'RETAIN',
        },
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
        secrets: {
            ...baseConfig.secrets,
            databaseSecretName: 'telehealth/prod/database',
            jwtSecretName: 'telehealth/prod/jwt-secret',
            openaiKeySecretName: 'telehealth/prod/openai-api-key',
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZW52aXJvbm1lbnQuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyIuLi8uLi9jb25maWcvZW52aXJvbm1lbnQudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBaUVBLE1BQU0sVUFBVSxHQUF1QztJQUNyRCxNQUFNLEVBQUUsV0FBVztJQUVuQixHQUFHLEVBQUU7UUFDSCxhQUFhLEVBQUUsYUFBYTtRQUM1QixPQUFPLEVBQUUsS0FBSztRQUNkLG1CQUFtQixFQUFFLENBQUM7UUFDdEIsU0FBUyxFQUFFLEVBQUU7UUFDYixZQUFZLEVBQUUsR0FBRztRQUNqQixrQkFBa0IsRUFBRSxLQUFLO1FBQ3pCLGFBQWEsRUFBRSxTQUFTO0tBQ3pCO0lBRUQsUUFBUSxFQUFFO1FBQ1IsV0FBVyxFQUFFLGlCQUFpQjtRQUM5QixtQkFBbUIsRUFBRSxLQUFLO1FBQzFCLGFBQWEsRUFBRSxTQUFTO0tBQ3pCO0lBRUQsTUFBTSxFQUFFO1FBQ04sT0FBTyxFQUFFLFlBQVk7UUFDckIsT0FBTyxFQUFFLEVBQUU7UUFDWCxVQUFVLEVBQUUsR0FBRztRQUNmLFlBQVksRUFBRSxFQUFFO1FBQ2hCLFVBQVUsRUFBRSxLQUFLO0tBQ2xCO0lBRUQsR0FBRyxFQUFFO1FBQ0gsVUFBVSxFQUFFO1lBQ1YsU0FBUyxFQUFFLElBQUk7WUFDZixVQUFVLEVBQUUsSUFBSTtTQUNqQjtRQUNELE9BQU8sRUFBRTtZQUNQLEtBQUssRUFBRSxPQUFPO1lBQ2QsU0FBUyxFQUFFLEtBQUs7U0FDakI7S0FDRjtJQUVELFVBQVUsRUFBRTtRQUNWLHFCQUFxQixFQUFFLElBQUk7UUFDM0IsY0FBYyxFQUFFLENBQUM7UUFDakIsZ0JBQWdCLEVBQUUsSUFBSTtLQUN2QjtJQUVELFFBQVEsRUFBRTtRQUNSLFNBQVMsRUFBRSxLQUFLO1FBQ2hCLFdBQVcsRUFBRSxDQUFDLEdBQUcsQ0FBQztLQUNuQjtJQUVELE9BQU8sRUFBRTtRQUNQLGtCQUFrQixFQUFFLHFCQUFxQjtRQUN6QyxhQUFhLEVBQUUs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T0FBTztZQUNyQixrQkFBa0IsRUFBRSwwQkFBMEI7WUFDOUMsYUFBYSxFQUFFLDRCQUE0QjtZQUMzQyxtQkFBbUIsRUFBRSxnQ0FBZ0M7U0FDdEQ7S0FDRjtDQUNGLENBQUM7QUFFRixTQUFnQixvQkFBb0IsQ0FBQyxXQUFtQjtJQUN0RCxNQUFNLE1BQU0sR0FBRyxrQkFBa0IsQ0FBQyxXQUFXLENBQUMsQ0FBQztJQUMvQyxJQUFJLENBQUMsTUFBTSxFQUFFO1FBQ1gsTUFBTSxJQUFJLEtBQUssQ0FBQyx3QkFBd0IsV0FBVyw2QkFBNkIsTUFBTSxDQUFDLElBQUksQ0FBQyxrQkFBa0IsQ0FBQyxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDLENBQUM7S0FDL0g7SUFDRCxPQUFPLE1BQU0sQ0FBQztBQUNoQixDQUFDO0FBTkQsb0RBTUM7QUFFRCxTQUFnQixZQUFZLENBQUMsUUFBZ0IsRUFBRSxXQUFtQjtJQUNoRSxPQUFPLEdBQUcsV0FBVyxJQUFJLFFBQVEsRUFBRSxDQUFDO0FBQ3RDLENBQUM7QUFGRCxvQ0FFQztBQUVELFNBQWdCLHFCQUFxQixDQUFDLFFBQWdCLEVBQUUsV0FBbUI7SUFDekUsT0FBTyxHQUFHLFdBQVcsSUFBSSxRQUFRLEVBQUUsQ0FBQztBQUN0QyxDQUFDO0FBRkQsc0RBRUMiLCJzb3VyY2VzQ29udGVudCI6WyJleHBvcnQgaW50ZXJmYWNlIEVudmlyb25tZW50Q29uZmlnIHtcbiAgcmVnaW9uOiBzdHJpbmc7XG4gIG5vZGVFbnY6ICdsb2NhbCcgfCAnZGV2ZWxvcG1lbnQnIHwgJ3N0YWdpbmcnIHwgJ3Byb2R1Y3Rpb24nO1xuXG4gIC8vIFJEUyBQb3N0Z3JlU1FMIGNvbmZpZ3VyYXRpb25cbiAgcmRzOiB7XG4gICAgaW5zdGFuY2VDbGFzczogc3RyaW5nO1xuICAgIG11bHRpQXo6IGJvb2xlYW47XG4gICAgYmFja3VwUmV0ZW50aW9uRGF5czogbnVtYmVyO1xuICAgIHN0b3JhZ2VHYjogbnVtYmVyO1xuICAgIG1heFN0b3JhZ2VHYjogbnVtYmVyO1xuICAgIGRlbGV0aW9uUHJvdGVjdGlvbjogYm9vbGVhbjtcbiAgICByZW1vdmFsUG9saWN5OiAnREVTVFJPWScgfCAnUkVUQUlOJyB8ICdTTkFQU0hPVCc7XG4gIH07XG5cbiAgLy8gRHluYW1vREIgY29uZmlndXJhdGlvbiAoY2hhdGJvdC93ZWJzb2NrZXQgdGFibGVzIG9ubHkpXG4gIGR5bmFtb2RiOiB7XG4gICAgYmlsbGluZ01vZGU6ICdQQVlfUEVSX1JFUVVFU1QnIHwgJ1BST1ZJU0lPTkVEJztcbiAgICBwb2ludEluVGltZVJlY292ZXJ5OiBib29sZWFuO1xuICAgIHJlbW92YWxQb2xpY3k6ICdERVNUUk9ZJyB8ICdSRVRBSU4nIHwgJ1NOQVBTSE9UJztcbiAgfTtcblxuICAvLyBMYW1iZGEgY29uZmlndXJhdGlvblxuICBsYW1iZGE6IHtcbiAgICBydW50aW1lOiBzdHJpbmc7XG4gICAgdGltZW91dDogbnVtYmVyO1xuICAgIG1lbW9yeVNpemU6IG51bWJlcjtcbiAgICBsb2dSZXRlbnRpb246IG51bWJlcjsgLy8gZGF5c1xuICAgIGVuYWJsZVhSYXk6IGJvb2xlYW47XG4gIH07XG5cbiAgLy8gQVBJIEdhdGV3YXkgY29uZmlndXJhdGlvblxuICBhcGk6IHtcbiAgICB0aHJvdHRsaW5nOiB7XG4gICAgICByYXRlTGltaXQ6IG51bWJlcjtcbiAgICAgIGJ1cnN0TGltaXQ6IG51bWJlcjtcbiAgICB9O1xuICAgIGxvZ2dpbmc6IHtcbiAgICAgIGxldmVsOiAnRVJST1InIHwgJ0lORk8nIHwgJ09GRic7XG4gICAgICBkYXRhVHJhY2U6IGJvb2xlYW47XG4gICAgfTtcbiAgfTtcblxuICAvLyBNb25pdG9yaW5nIGNvbmZpZ3VyYXRpb25cbiAgbW9uaXRvcmluZzoge1xuICAgIGVuYWJsZURldGFpbGVkTWV0cmljczogYm9vbGVhbjtcbiAgICBhbGFybU5vdGlmaWNhdGlvbkVtYWlsPzogc3RyaW5nO1xuICAgIGVycm9yVGhyZXNob2xkOiBudW1iZXI7XG4gICAgbGF0ZW5jeVRocmVzaG9sZDogbnVtYmVyOyAvLyBtaWxsaXNlY29uZHNcbiAgfTtcblxuICAvLyBTZWN1cml0eSBjb25maWd1cmF0aW9uXG4gIHNlY3VyaXR5OiB7XG4gICAgZW5hYmxlV0FGOiBib29sZWFuO1xuICAgIGNvcnNPcmlnaW5zOiBzdHJpbmdbXTtcbiAgfTtcblxuICAvLyBTZWNyZXRzIGNvbmZpZ3VyYXRpb25cbiAgc2VjcmV0czoge1xuICAgIGRhdGFiYXNlU2VjcmV0TmFtZTogc3RyaW5nO1xuICAgIGp3dFNlY3JldE5hbWU6IHN0cmluZztcbiAgICBvcGVuYWlLZXlTZWNyZXROYW1lOiBzdHJpbmc7XG4gIH07XG59XG5cbmNvbnN0IGJhc2VDb25maWc6IE9taXQ8RW52aXJvbm1lbnRDb25maWcsICdub2RlRW52Jz4gPSB7XG4gIHJlZ2lvbjogJ3VzLWVhc3QtMScsXG5cbiAgcmRzOiB7XG4gICAgaW5zdGFuY2VDbGFzczogJ2RiLnQzLm1pY3JvJyxcbiAgICBtdWx0aUF6OiBmYWxzZSxcbiAgICBiYWNrdXBSZXRlbnRpb25EYXlzOiA3LFxuICAgIHN0b3JhZ2VHYjogMjAsXG4gICAgbWF4U3RvcmFnZUdiOiAxMDAsXG4gICAgZGVsZXRpb25Qcm90ZWN0aW9uOiBmYWxzZSxcbiAgICByZW1vdmFsUG9saWN5OiAnREVTVFJPWScsXG4gIH0sXG5cbiAgZHluYW1vZGI6IHtcbiAgICBiaWxsaW5nTW9kZTogJ1BBWV9QRVJfUkVRVUVTVCcsXG4gICAgcG9pbnRJblRpbWVSZWNvdmVyeTogZmFsc2UsXG4gICAgcmVtb3ZhbFBvbGljeTogJ0RFU1RST1knLFxuICB9LFxuXG4gIGxhbWJkYToge1xuICAgIHJ1bnRpbWU6ICdub2RlanMxOC54JyxcbiAgICB0aW1lb3V0OiAzMCxcbiAgICBtZW1vcnlTaXplOiA1MTIsXG4gICAgbG9nUmV0ZW50aW9uOiAzMCxcbiAgICBlbmFibGVYUmF5OiBmYWxzZSxcbiAgfSxcblxuICBhcGk6IHtcbiAgICB0aHJvdHRsaW5nOiB7XG4gICAgICByYXRlTGltaXQ6IDEwMDAsXG4gICAgICBidXJzdExpbWl0OiAyMDAwLFxuICAgIH0sXG4gICAgbG9nZ2luZzoge1xuICAgICAgbGV2ZWw6ICdFUlJPUicsXG4gICAgICBkYXRhVHJhY2U6IGZhbHNlLFxuICAgIH0sXG4gIH0sXG5cbiAgbW9uaXRvcmluZzoge1xuICAgIGVuYWJsZURldGFpbGVkTWV0cmljczogdHJ1ZSxcbiAgICBlcnJvclRocmVzaG9sZDogNSxcbiAgICBsYXRlbmN5VGhyZXNob2xkOiA1MDAwLFxuICB9LFxuXG4gIHNlY3VyaXR5OiB7XG4gICAgZW5hYmxlV0FGOiBmYWxzZSxcbiAgICBjb3JzT3JpZ2luczogWycqJ10sXG4gIH0sXG5cbiAgc2VjcmV0czoge1xuICAgIGRhdGFiYXNlU2VjcmV0TmFtZTogJ3RlbGVoZWFsdGgvZGF0YWJhc2UnLFxuICAgIGp3dFNlY3JldE5hbWU6ICd0ZWxlaGVhbHRoL2p3dC1zZWNyZXQnLFxuICAgIG9wZW5haUtleVNlY3JldE5hbWU6ICd0ZWxlaGVhbHRoL29wZW5haS1hcGkta2V5JyxcbiAgfSxcbn07XG5cbmNvbnN0IGVudmlyb25tZW50Q29uZmlnczogUmVjb3JkPHN0cmluZywgRW52aXJvbm1lbnRDb25maWc+ID0ge1xuICBsb2NhbDoge1xuICAgIC4uLmJhc2VDb25maWcsXG4gICAgbm9kZUVudjogJ2xvY2FsJyxcbiAgICByZHM6IHtcbiAgICAgIC4uLmJhc2VDb25maWcucmRzLFxuICAgICAgcmVtb3ZhbFBvbGljeTogJ0RFU1RST1knLFxuICAgIH0sXG4gICAgZHluYW1vZGI6IHtcbiAgICAgIC4uLmJhc2VDb25maWcuZHluYW1vZGIsXG4gICAgICByZW1vdmFsUG9saWN5OiAnREVTVFJPWScsXG4gICAgfSxcbiAgICBsYW1iZGE6IHtcbiAgICAgIC4uLmJhc2VDb25maWcubGFtYmRhLFxuICAgICAgbG9nUmV0ZW50aW9uOiA3LFxuICAgIH0sXG4gICAgYXBpOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLmFwaSxcbiAgICAgIGxvZ2dpbmc6IHtcbiAgICAgICAgbGV2ZWw6ICdJTkZPJyxcbiAgICAgICAgZGF0YVRyYWNlOiB0cnVlLFxuICAgICAgfSxcbiAgICB9LFxuICAgIG1vbml0b3Jpbmc6IHtcbiAgICAgIC4uLmJhc2VDb25maWcubW9uaXRvcmluZyxcbiAgICAgIGVuYWJsZURldGFpbGVkTWV0cmljczogZmFsc2UsXG4gICAgfSxcbiAgICBzZWNyZXRzOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLnNlY3JldHMsXG4gICAgICBkYXRhYmFzZVNlY3JldE5hbWU6ICd0ZWxlaGVhbHRoL2xvY2FsL2RhdGFiYXNlJyxcbiAgICAgIGp3dFNlY3JldE5hbWU6ICd0ZWxlaGVhbHRoL2xvY2FsL2p3dC1zZWNyZXQnLFxuICAgICAgb3BlbmFpS2V5U2VjcmV0TmFtZTogJ3RlbGVoZWFsdGgvbG9jYWwvb3BlbmFpLWFwaS1rZXknLFxuICAgIH0sXG4gIH0sXG5cbiAgZGV2OiB7XG4gICAgLi4uYmFzZUNvbmZpZyxcbiAgICBub2RlRW52OiAnZGV2ZWxvcG1lbnQnLFxuICAgIHJkczoge1xuICAgICAgLi4uYmFzZUNvbmZpZy5yZHMsXG4gICAgICByZW1vdmFsUG9saWN5OiAnREVTVFJPWScsXG4gICAgfSxcbiAgICBkeW5hbW9kYjoge1xuICAgICAgLi4uYmFzZUNvbmZpZy5keW5hbW9kYixcbiAgICAgIHJlbW92YWxQb2xpY3k6ICdERVNUUk9ZJyxcbiAgICB9LFxuICAgIGxhbWJkYToge1xuICAgICAgLi4uYmFzZUNvbmZpZy5sYW1iZGEsXG4gICAgICBsb2dSZXRlbnRpb246IDE0LFxuICAgIH0sXG4gICAgYXBpOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLmFwaSxcbiAgICAgIGxvZ2dpbmc6IHtcbiAgICAgICAgbGV2ZWw6ICdJTkZPJyxcbiAgICAgICAgZGF0YVRyYWNlOiB0cnVlLFxuICAgICAgfSxcbiAgICB9LFxuICAgIHNlY3JldHM6IHtcbiAgICAgIC4uLmJhc2VDb25maWcuc2VjcmV0cyxcbiAgICAgIGRhdGFiYXNlU2VjcmV0TmFtZTogJ3RlbGVoZWFsdGgvZGV2L2RhdGFiYXNlJyxcbiAgICAgIGp3dFNlY3JldE5hbWU6ICd0ZWxlaGVhbHRoL2Rldi9qd3Qtc2VjcmV0JyxcbiAgICAgIG9wZW5haUtleVNlY3JldE5hbWU6ICd0ZWxlaGVhbHRoL2Rldi9vcGVuYWktYXBpLWtleScsXG4gICAgfSxcbiAgfSxcblxuICBzdGFnaW5nOiB7XG4gICAgLi4uYmFzZUNvbmZpZyxcbiAgICBub2RlRW52OiAnc3RhZ2luZycsXG4gICAgcmRzOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLnJkcyxcbiAgICAgIG11bHRpQXo6IHRydWUsXG4gICAgICBiYWNrdXBSZXRlbnRpb25EYXlzOiAxNCxcbiAgICAgIGRlbGV0aW9uUHJvdGVjdGlvbjogdHJ1ZSxcbiAgICAgIHJlbW92YWxQb2xpY3k6ICdSRVRBSU4nLFxuICAgIH0sXG4gICAgZHluYW1vZGI6IHtcbiAgICAgIC4uLmJhc2VDb25maWcuZHluYW1vZGIsXG4gICAgICBwb2ludEluVGltZVJlY292ZXJ5OiB0cnVlLFxuICAgICAgcmVtb3ZhbFBvbGljeTogJ1JFVEFJTicsXG4gICAgfSxcbiAgICBsYW1iZGE6IHtcbiAgICAgIC4uLmJhc2VDb25maWcubGFtYmRhLFxuICAgICAgbG9nUmV0ZW50aW9uOiAzMCxcbiAgICAgIGVuYWJsZVhSYXk6IHRydWUsXG4gICAgfSxcbiAgICBhcGk6IHtcbiAgICAgIC4uLmJhc2VDb25maWcuYXBpLFxuICAgICAgdGhyb3R0bGluZzoge1xuICAgICAgICByYXRlTGltaXQ6IDIwMDAsXG4gICAgICAgIGJ1cnN0TGltaXQ6IDQwMDAsXG4gICAgICB9LFxuICAgIH0sXG4gICAgbW9uaXRvcmluZzoge1xuICAgICAgLi4uYmFzZUNvbmZpZy5tb25pdG9yaW5nLFxuICAgICAgZXJyb3JUaHJlc2hvbGQ6IDMsXG4gICAgICBsYXRlbmN5VGhyZXNob2xkOiAzMDAwLFxuICAgIH0sXG4gICAgc2VjdXJpdHk6IHtcbiAgICAgIC4uLmJhc2VDb25maWcuc2VjdXJpdHksXG4gICAgICBlbmFibGVXQUY6IHRydWUsXG4gICAgfSxcbiAgICBzZWNyZXRzOiB7XG4gICAgICAuLi5iYXNlQ29uZmlnLnNlY3JldHMsXG4gICAgICBkYXRhYmFzZVNlY3JldE5hbWU6ICd0ZWxlaGVhbHRoL3N0YWdpbmcvZGF0YWJhc2UnLFxuICAgICAgand0U2VjcmV0TmFtZTogJ3RlbGVoZWFsdGgvc3RhZ2luZy9qd3Qtc2VjcmV0JyxcbiAgICAgIG9wZW5haUtleVNlY3JldE5hbWU6ICd0ZWxlaGVhbHRoL3N0YWdpbmcvb3BlbmFpLWFwaS1rZXknLFxuICAgIH0sXG4gIH0sXG5cbiAgcHJvZDoge1xuICAgIC4uLmJhc2VDb25maWcsXG4gICAgbm9kZUVudjogJ3Byb2R1Y3Rpb24nLFxuICAgIHJkczoge1xuICAgICAgLi4uYmFzZUNvbmZpZy5yZHMsXG4gICAgICBpbnN0YW5jZUNsYXNzOiAnZGIudDMuc21hbGwnLFxuICAgICAgbXVsdGlBejogdHJ1ZSxcbiAgICAgIGJhY2t1cFJldGVudGlvbkRheXM6IDMwLFxuICAgICAgZGVsZXRpb25Qcm90ZWN0aW9uOiB0cnVlLFxuICAgICAgcmVtb3ZhbFBvbGljeTogJ1JFVEFJTicsXG4gICAgfSxcbiAgICBkeW5hbW9kYjoge1xuICAgICAgLi4uYmFzZUNvbmZpZy5keW5hbW9kYixcbiAgICAgIHBvaW50SW5UaW1lUmVjb3Zlcnk6IHRydWUsXG4gICAgICByZW1vdmFsUG9saWN5OiAnUkVUQUlOJyxcbiAgICB9LFxuICAgIGxhbWJkYToge1xuICAgICAgLi4uYmFzZUNvbmZpZy5sYW1iZGEsXG4gICAgICBsb2dSZXRlbnRpb246IDkwLFxuICAgICAgZW5hYmxlWFJheTogdHJ1ZSxcbiAgICAgIG1lbW9yeVNpemU6IDEwMjQsXG4gICAgfSxcbiAgICBhcGk6IHtcbiAgICAgIC4uLmJhc2VDb25maWcuYXBpLFxuICAgICAgdGhyb3R0bGluZzoge1xuICAgICAgICByYXRlTGltaXQ6IDUwMDAsXG4gICAgICAgIGJ1cnN0TGltaXQ6IDEwMDAwLFxuICAgICAgfSxcbiAgICAgIGxvZ2dpbmc6IHtcbiAgICAgICAgbGV2ZWw6ICdFUlJPUicsXG4gICAgICAgIGRhdGFUcmFjZTogZmFsc2UsXG4gICAgICB9LFxuICAgIH0sXG4gICAgbW9uaXRvcmluZzoge1xuICAgICAgLi4uYmFzZUNvbmZpZy5tb25pdG9yaW5nLFxuICAgICAgZXJyb3JUaHJlc2hvbGQ6IDEsXG4gICAgICBsYXRlbmN5VGhyZXNob2xkOiAyMDAwLFxuICAgICAgYWxhcm1Ob3RpZmljYXRpb25FbWFpbDogJ2FsZXJ0c0B0ZWxlaGVhbHRoLmNvbScsXG4gICAgfSxcbiAgICBzZWN1cml0eToge1xuICAgICAgLi4uYmFzZUNvbmZpZy5zZWN1cml0eSxcbiAgICAgIGVuYWJsZVdBRjogdHJ1ZSxcbiAgICAgIGNvcnNPcmlnaW5zOiBbJ2h0dHBzOi8vdGVsZWhlYWx0aC5jb20nLCAnaHR0cHM6Ly9hcHAudGVsZWhlYWx0aC5jb20nXSxcbiAgICB9LFxuICAgIHNlY3JldHM6IHtcbiAgICAgIC4uLmJhc2VDb25maWcuc2VjcmV0cyxcbiAgICAgIGRhdGFiYXNlU2VjcmV0TmFtZTogJ3RlbGVoZWFsdGgvcHJvZC9kYXRhYmFzZScsXG4gICAgICBqd3RTZWNyZXROYW1lOiAndGVsZWhlYWx0aC9wcm9kL2p3dC1zZWNyZXQnLFxuICAgICAgb3BlbmFpS2V5U2VjcmV0TmFtZTogJ3RlbGVoZWFsdGgvcHJvZC9vcGVuYWktYXBpLWtleScsXG4gICAgfSxcbiAgfSxcbn07XG5cbmV4cG9ydCBmdW5jdGlvbiBnZXRFbnZpcm9ubWVudENvbmZpZyhlbnZpcm9ubWVudDogc3RyaW5nKTogRW52aXJvbm1lbnRDb25maWcge1xuICBjb25zdCBjb25maWcgPSBlbnZpcm9ubWVudENvbmZpZ3NbZW52aXJvbm1lbnRdO1xuICBpZiAoIWNvbmZpZykge1xuICAgIHRocm93IG5ldyBFcnJvcihgVW5rbm93biBlbnZpcm9ubWVudDogJHtlbnZpcm9ubWVudH0uIEF2YWlsYWJsZSBlbnZpcm9ubWVudHM6ICR7T2JqZWN0LmtleXMoZW52aXJvbm1lbnRDb25maWdzKS5qb2luKCcsICcpfWApO1xuICB9XG4gIHJldHVybiBjb25maWc7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBnZXRUYWJsZU5hbWUoYmFzZU5hbWU6IHN0cmluZywgZW52aXJvbm1lbnQ6IHN0cmluZyk6IHN0cmluZyB7XG4gIHJldHVybiBgJHtlbnZpcm9ubWVudH0tJHtiYXNlTmFtZX1gO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZ2V0TGFtYmRhRnVuY3Rpb25OYW1lKGJhc2VOYW1lOiBzdHJpbmcsIGVudmlyb25tZW50OiBzdHJpbmcpOiBzdHJpbmcge1xuICByZXR1cm4gYCR7ZW52aXJvbm1lbnR9LSR7YmFzZU5hbWV9YDtcbn0iXX0=