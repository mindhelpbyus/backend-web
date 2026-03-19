export interface EnvironmentConfig {
  region: string;
  nodeEnv: 'local' | 'development' | 'staging' | 'production';

  // RDS PostgreSQL configuration
  rds: {
    instanceClass: string;
    multiAz: boolean;
    backupRetentionDays: number;
    storageGb: number;
    maxStorageGb: number;
    deletionProtection: boolean;
    removalPolicy: 'DESTROY' | 'RETAIN' | 'SNAPSHOT';
  };

  // DynamoDB configuration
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

  // Secrets configuration
  secrets: {
    databaseSecretName: string;
    jwtSecretName: string;
  };

  // S3 configuration (optional — defaults to empty string if not set)
  s3BucketArn?: string;
  s3BucketName?: string;

  // Community services configuration
  community: {
    appSyncApiId: string;           // Pre-existing AppSync Event API ID
    endUserMessagingAppId: string;  // AWS End User Messaging (Pinpoint) App ID for push notifications
    attachmentsBucketName: string;  // S3 bucket for chat attachments
    alertEmail?: string;            // Email for community alarm SNS topic (prod only)
  };
}

const baseConfig: Omit<EnvironmentConfig, 'nodeEnv'> = {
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
  },

  community: {
    appSyncApiId: 'da2-dxq4bhifxvatndzlmeiqrsct5q',
    endUserMessagingAppId: '',  // Populate per environment below
    attachmentsBucketName: 'telehealth-attachments',
  },
};

const environmentConfigs: Record<string, EnvironmentConfig> = {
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
    },
    community: {
      ...baseConfig.community,
      attachmentsBucketName: 'telehealth-local-attachments',
      endUserMessagingAppId: 'f38b6ec6c53048a5b927ce32c5612ffc',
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
    },
    community: {
      ...baseConfig.community,
      appSyncApiId: 'yz6wtkfvyfhn5pcg56gwhwkpsq',
      endUserMessagingAppId: 'f38b6ec6c53048a5b927ce32c5612ffc',
      attachmentsBucketName: 'telehealth-dev-attachments',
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
    },
    community: {
      ...baseConfig.community,
      endUserMessagingAppId: 'REPLACE_WITH_STAGING_APP_ID',
      attachmentsBucketName: 'telehealth-staging-attachments',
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
    },
    community: {
      ...baseConfig.community,
      endUserMessagingAppId: 'REPLACE_WITH_PROD_APP_ID',
      attachmentsBucketName: 'telehealth-prod-attachments',
      alertEmail: 'alerts@telehealth.com',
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