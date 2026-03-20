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

  // Cognito configuration (NEW — managed fully by AuthStack)
  cognito: {
    mfa: 'off' | 'optional' | 'required';
    sesFromEmail: string;           // Must be SES-verified identity
    sesFromName: string;
    callbackUrls: string[];         // Allowed OAuth callback URLs for the app client
    logoutUrls: string[];           // Allowed logout URLs
  };

  // Domain / DNS configuration (NEW — optional, enables Route53 + ACM automation)
  domain?: {
    hostedZoneDomain: string;       // e.g. 'mindhelpbyus.com'
    apiSubdomain?: string;          // e.g. 'api' → api.mindhelpbyus.com

    /**
     * Legacy CNAME records — keeps existing app endpoints working during and after migration.
     * Each entry creates a Route53 CNAME record pointing a friendly subdomain at the
     * existing AWS-generated hostname. The apps keep using these stable CNAMEs forever
     * and never need to know the raw AWS resource IDs.
     *
     * Example:
     *   { subdomain: 'appsync', target: 'e5v5xpri5bcnhoh3rtiyujngcq.appsync-api.us-east-1.amazonaws.com' }
     *   → appsync.mindhelpbyus.com CNAME e5v5xpri5bcnhoh3rtiyujngcq.appsync-api.us-east-1.amazonaws.com
     */
    legacyCnames?: Array<{
      subdomain: string;    // e.g. 'appsync', 'device-token-api'
      target: string;       // Raw AWS hostname to point at
      comment?: string;     // Human-readable note for what this CNAME is for
    }>;
  };

  // GitHub / CI-CD configuration (NEW — needed by BootstrapStack for OIDC)
  github: {
    /**
     * OIDC subject claim that GitHub Actions will present when assuming the
     * deployer role.  Set to 'repo:ORG/REPO:*' to allow all branches/tags.
     * Example: 'repo:mindhelpbyus/backend-initial:*'
     */
    repoSubjectClaim: string;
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

  // Cognito — shared defaults; override sesFromEmail per environment if needed
  cognito: {
    mfa: 'off',
    sesFromEmail: 'noreply@mindhelpbyus.com',
    sesFromName: 'MindHelp',
    callbackUrls: ['myapp://callback', 'http://localhost:3000/callback'],
    logoutUrls: ['myapp://logout', 'http://localhost:3000/logout'],
  },

  // Domain — set in environment overrides for environments that have DNS
  domain: {
    hostedZoneDomain: 'mindhelpbyus.com',
    apiSubdomain: 'api',

    /**
     * Legacy CNAME records for existing endpoints that are not yet managed by CDK.
     * These create stable Route53 subdomains so the Flutter apps never need to
     * reference raw AWS-generated hostnames again.
     *
     * Update both `amplifyconfiguration.dart` files to use these CNAMEs once DNS propagates:
     *   EventsAPI endpoint:    appsync.mindhelpbyus.com/graphql
     *   DeviceTokenAPI endpoint: device-api.mindhelpbyus.com
     */
    legacyCnames: [
      {
        subdomain: 'appsync',
        target: 'e5v5xpri5bcnhoh3rtiyujngcq.appsync-api.us-east-1.amazonaws.com',
        comment: 'AppSync GraphQL API — used by EventsAPI in amplifyconfiguration.dart',
      },
      {
        subdomain: 'device-api',
        target: 'f6879pv6vf.execute-api.us-east-1.amazonaws.com',
        comment: 'DeviceTokenAPI REST endpoint — used by DeviceTokenAPI in amplifyconfiguration.dart',
      },
    ],
  },

  // GitHub OIDC — update org/repo to match your repository
  github: {
    repoSubjectClaim: 'repo:mindhelpbyus/backend-initial:*',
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
    cognito: {
      ...baseConfig.cognito,
      mfa: 'off',
      callbackUrls: ['myapp://callback', 'http://localhost:3000/callback'],
      logoutUrls: ['myapp://logout', 'http://localhost:3000/logout'],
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
    cognito: {
      ...baseConfig.cognito,
      mfa: 'off',
      callbackUrls: ['myapp://callback', 'https://dev.mindhelpbyus.com/callback'],
      logoutUrls: ['myapp://logout', 'https://dev.mindhelpbyus.com/logout'],
    },
    domain: {
      hostedZoneDomain: 'mindhelpbyus.com',
      apiSubdomain: 'api-dev',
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
    cognito: {
      ...baseConfig.cognito,
      mfa: 'optional',
      callbackUrls: ['myapp://callback', 'https://staging.mindhelpbyus.com/callback'],
      logoutUrls: ['myapp://logout', 'https://staging.mindhelpbyus.com/logout'],
    },
    domain: {
      hostedZoneDomain: 'mindhelpbyus.com',
      apiSubdomain: 'api-staging',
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
      corsOrigins: ['https://mindhelpbyus.com', 'https://app.mindhelpbyus.com'],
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
    cognito: {
      mfa: 'optional',
      sesFromEmail: 'noreply@mindhelpbyus.com',
      sesFromName: 'MindHelp',
      callbackUrls: ['myapp://callback', 'https://app.mindhelpbyus.com/callback'],
      logoutUrls: ['myapp://logout', 'https://app.mindhelpbyus.com/logout'],
    },
    domain: {
      hostedZoneDomain: 'mindhelpbyus.com',
      apiSubdomain: 'api',
    },
    github: {
      // Production: lock to main branch only for tighter security
      repoSubjectClaim: 'repo:mindhelpbyus/backend-initial:ref:refs/heads/main',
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

/**
 * Validates required config values and throws a descriptive error early
 * (at synth time) if something is missing — prevents cryptic CloudFormation
 * failures mid-deployment.
 */
export function validateConfig(environment: string, config: EnvironmentConfig): void {
  const errors: string[] = [];

  if (!config.secrets.databaseSecretName) errors.push('secrets.databaseSecretName is required');
  if (!config.secrets.jwtSecretName) errors.push('secrets.jwtSecretName is required');
  if (!config.cognito.sesFromEmail) errors.push('cognito.sesFromEmail is required');
  if (!config.github.repoSubjectClaim) errors.push('github.repoSubjectClaim is required');

  if (config.cognito.callbackUrls.length === 0) {
    errors.push('cognito.callbackUrls must have at least one entry');
  }

  if (errors.length > 0) {
    throw new Error(
      `Configuration errors for environment '${environment}':\n` +
      errors.map(e => `  - ${e}`).join('\n'),
    );
  }
}

export function getTableName(baseName: string, environment: string): string {
  return `${environment}-${baseName}`;
}

export function getLambdaFunctionName(baseName: string, environment: string): string {
  return `${environment}-${baseName}`;
}