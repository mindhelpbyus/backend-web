export interface EnvironmentConfig {
  region: string;
  nodeEnv: 'local' | 'development' | 'staging' | 'production';
  
  // Database configuration
  dynamodb: {
    billingMode: 'PAY_PER_REQUEST' | 'PROVISIONED';
    pointInTimeRecovery: boolean;
    removalPolicy: 'DESTROY' | 'RETAIN' | 'SNAPSHOT';
  };
  
  // Lambda configuration
  lambda: {
    runtime: string;
    timeout: number;
    memorySize: number;
    logRetention: number; // days
    enableXRay: boolean;
  };
  
  // API Gateway configuration
  api: {
    throttling: {
      rateLimit: number;
      burstLimit: number;
    };
    logging: {
      level: 'ERROR' | 'INFO' | 'OFF';
      dataTrace: boolean;
    };
  };
  
  // Monitoring configuration
  monitoring: {
    enableDetailedMetrics: boolean;
    alarmNotificationEmail?: string;
    errorThreshold: number;
    latencyThreshold: number; // milliseconds
  };
  
  // Security configuration
  security: {
    enableWAF: boolean;
    corsOrigins: string[];
  };
}

const baseConfig: Omit<EnvironmentConfig, 'nodeEnv'> = {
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

const environmentConfigs: Record<string, EnvironmentConfig> = {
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

export function getEnvironmentConfig(environment: string): EnvironmentConfig {
  const config = environmentConfigs[environment];
  if (!config) {
    throw new Error(`Unknown environment: ${environment}. Available environments: ${Object.keys(environmentConfigs).join(', ')}`);
  }
  return config;
}

export function getTableName(baseName: string, environment: string): string {
  return `${environment}-${baseName}`;
}

export function getLambdaFunctionName(baseName: string, environment: string): string {
  return `${environment}-${baseName}`;
}