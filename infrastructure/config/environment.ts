// ─────────────────────────────────────────────────────────────────────────────
// Prisma engine constants — single source of truth.
// Referenced by api-stack.ts and webpack.lambda.js.
// ─────────────────────────────────────────────────────────────────────────────
// Phase 1: arm64 binary — matches arm64 Lambda architecture (Graviton2).
// build-prisma-layer.sh must produce this binary for Amazon Linux 2 arm64.
export const PRISMA_ENGINE_BINARY_NAME = 'libquery_engine-linux-arm64-openssl-1.0.x.so.node';
export const PRISMA_LAYER_ENGINE_PATH = `/opt/nodejs/node_modules/.prisma/client/${PRISMA_ENGINE_BINARY_NAME}`;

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
    attachmentsBucketName: string;  // S3 bucket for chat attachments
    alertEmail?: string;            // Email for community alarm SNS topic (prod only)
  };

  // SES configuration
  ses: {
    region: string;              // SES region (may differ from stack region)
    fromEmail: string;           // Must be SES-verified identity
    fromName: string;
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
    hostedZoneDomain: string;       // e.g. 'bedrockhealthsolutions.com'
    hostedZoneId?: string;          // e.g. 'Z039175523J8ZGGOYVZ11' — avoids cross-stack export
    apiSubdomain?: string;          // e.g. 'api-dev' → api-dev.bedrockhealthsolutions.com

    /**
     * Legacy CNAME records — keeps existing app endpoints working during and after migration.
     * Each entry creates a Route53 CNAME record pointing a friendly subdomain at the
     * existing AWS-generated hostname. The apps keep using these stable CNAMEs forever
     * and never need to know the raw AWS resource IDs.
     *
     * Example:
     *   { subdomain: 'appsync', target: 'e5v5xpri5bcnhoh3rtiyujngcq.appsync-api.us-east-1.amazonaws.com' }
     *   → appsync.bedrockhealthsolutions.com CNAME e5v5xpri5bcnhoh3rtiyujngcq.appsync-api.us-east-1.amazonaws.com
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
  region: 'ap-south-1',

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
    // Phase 1: upgraded to 20.x across all environments
    runtime: 'nodejs20.x',
    timeout: 30,
    // Phase 1: right-sized from 512 → 256MB for I/O-bound CRUD Lambdas.
    // Compute-intensive Lambdas (therapist-aggregation) override this to 512MB.
    memorySize: 256,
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
    attachmentsBucketName: 'telehealth-attachments',
  },

  ses: {
    region: 'ap-south-1',
    fromEmail: 'noreply@bedrockhealthsolutions.com',
    fromName: 'MindHelp',
  },

  // Cognito — shared defaults; override sesFromEmail per environment if needed
  cognito: {
    mfa: 'off',
    sesFromEmail: 'noreply@bedrockhealthsolutions.com',
    sesFromName: 'MindHelp',
    callbackUrls: ['myapp://callback', 'http://localhost:3000/callback'],
    logoutUrls: ['myapp://logout', 'http://localhost:3000/logout'],
  },

  // Domain — set in environment overrides for environments that have DNS
  domain: {
    hostedZoneDomain: 'bedrockhealthsolutions.com',
    apiSubdomain: 'api',

    // Legacy CNAMEs removed — both services are now CDK-managed:
    //   • AppSync Events API: created by CommunityStack (endpoint in stack outputs)
    //   • DeviceTokenAPI: migrated to HTTP API Gateway routes in CommunityStack
    // The old CNAME targets were account-specific AWS hostnames that break on migration.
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
      // Phase 1: reduced from 14 → 3 days for dev (only active debugging needed)
      logRetention: 3,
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
      attachmentsBucketName: 'telehealth-dev-attachments',
    },
    cognito: {
      ...baseConfig.cognito,
      mfa: 'off',
      callbackUrls: ['myapp://callback', 'https://dev.bedrockhealthsolutions.com/callback'],
      logoutUrls: ['myapp://logout', 'https://dev.bedrockhealthsolutions.com/logout'],
    },
    domain: {
      hostedZoneDomain: 'bedrockhealthsolutions.com',
      hostedZoneId: 'Z039175523J8ZGGOYVZ11',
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
      // Phase 1: reduced from 30 → 7 days for staging
      logRetention: 7,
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
      // Phase 1: WAF removed from staging — saves ~$18/month, no real user traffic
      enableWAF: false,
    },
    secrets: {
      ...baseConfig.secrets,
      databaseSecretName: 'telehealth/staging/database',
      jwtSecretName: 'telehealth/staging/jwt-secret',
    },
    community: {
      ...baseConfig.community,
      attachmentsBucketName: 'telehealth-staging-attachments',
    },
    cognito: {
      ...baseConfig.cognito,
      mfa: 'optional',
      callbackUrls: ['myapp://callback', 'https://staging.bedrockhealthsolutions.com/callback'],
      logoutUrls: ['myapp://logout', 'https://staging.bedrockhealthsolutions.com/logout'],
    },
    domain: {
      hostedZoneDomain: 'bedrockhealthsolutions.com',
      hostedZoneId: 'Z039175523J8ZGGOYVZ11',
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
      // Phase 1: reduced from 90 → 30 days for prod CloudWatch cost
      logRetention: 30,
      enableXRay: true,
      // Prod: 512MB (reduced from 1024MB — still appropriate for higher concurrency)
      memorySize: 512,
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
      corsOrigins: ['https://bedrockhealthsolutions.com', 'https://app.bedrockhealthsolutions.com'],
    },
    secrets: {
      ...baseConfig.secrets,
      databaseSecretName: 'telehealth/prod/database',
      jwtSecretName: 'telehealth/prod/jwt-secret',
    },
    community: {
      ...baseConfig.community,
      attachmentsBucketName: 'telehealth-prod-attachments',
      alertEmail: 'alerts@telehealth.com',
    },
    cognito: {
      mfa: 'optional',
      sesFromEmail: 'noreply@bedrockhealthsolutions.com',
      sesFromName: 'MindHelp',
      callbackUrls: ['myapp://callback', 'https://app.bedrockhealthsolutions.com/callback'],
      logoutUrls: ['myapp://logout', 'https://app.bedrockhealthsolutions.com/logout'],
    },
    domain: {
      hostedZoneDomain: 'bedrockhealthsolutions.com',
      hostedZoneId: 'Z039175523J8ZGGOYVZ11',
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

  // Domain config: if a domain is declared with an apiSubdomain, a hostedZoneId is required
  // so the ApiStack can resolve the hosted zone without a cross-stack Fn::ImportValue export.
  if (config.domain?.apiSubdomain && !config.domain?.hostedZoneId) {
    errors.push(
      `domain.hostedZoneId is required when domain.apiSubdomain ('${config.domain.apiSubdomain}') is set. ` +
      `Find the zone ID in the Route53 console for '${config.domain.hostedZoneDomain}' and add it to environment.ts.`
    );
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