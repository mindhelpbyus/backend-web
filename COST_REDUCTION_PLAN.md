# AWS Cost Reduction Plan

## Overview

**Current Cost**: ~$100/month
**Target Cost**: ~$14/month
**Estimated Savings**: ~$86/month
**Strategy**: Eliminate `staging` — merge into a single `dev` environment, then optimize `dev`

> `prod` is untouched throughout all phases.

---

## Environment Strategy Change

| Before | After |
|---|---|
| `local`, `dev`, `staging`, `prod` | `local`, `dev`, `prod` |

The `staging` environment is eliminated. `dev` becomes the single pre-production environment used for both development testing and pre-release validation. The `staging` CDK stacks are destroyed as part of Phase 0.

---

## Cost Baseline vs Target

| Resource | Current | After Plan | Savings |
|---|---|---|---|
| Staging stacks (RDS + NAT + Proxy) | ~$67/month | $0 (destroyed) | ~$67 |
| Dev NAT Gateway | ~$32/month | ~$3/month (NAT Instance) | ~$29 |
| Dev RDS Proxy | ~$22/month | $0 (removed) | ~$22 |
| Dev RDS Instance (auto-stop) | ~$12.50/month | ~$5-6/month | ~$7 |
| Dev Enhanced Monitoring | ~$2/month | $0 (disabled) | ~$2 |
| Prod backup retention (30→7 days) | ~$5/month | ~$1/month | ~$4 |
| **Total** | **~$100/month** | **~$14/month** | **~$86/month** |

> Staging cost breakdown: NAT Gateway ~$32 + RDS Proxy ~$22 + RDS t3.micro ~$12.50 = ~$66.50/month

---

## Phase 0 — Eliminate Staging Environment

**Savings: ~$67/month | Risk: Medium | Staging data will be lost**
**Do this first — biggest single saving**

### Step 0.1 — Back up staging data (if needed)

```bash
aws rds create-db-snapshot \
  --db-instance-identifier telehealth-db-staging \
  --db-snapshot-identifier telehealth-db-staging-final-backup
```

### Step 0.2 — Disable deletion protection on staging RDS

Staging currently has `deletionProtection: true`. Update `environment.ts` first:

```typescript
// staging config — temporary, before destroying
staging: {
  ...baseConfig,
  rds: {
    ...baseConfig.rds,
    deletionProtection: false,
    removalPolicy: 'DESTROY',
  },
}
```

Deploy the config change only:
```bash
cdk deploy telehealth-staging-database --context environment=staging
```

### Step 0.3 — Destroy staging stacks

```bash
cdk destroy telehealth-staging-api telehealth-staging-database telehealth-staging-monitoring \
  --context environment=staging --force
```

### Step 0.4 — Remove staging config from codebase

**File:** `infrastructure/config/environment.ts`

Delete the entire `staging` block from `environmentConfigs`:

```typescript
// Remove this entire block:
staging: {
  ...
}
```

Update the description comment on `getEnvironmentConfig` if it lists available environments.

**Saves: ~$67/month**

---

## Phase 1 — Zero-Risk Config Changes on Dev

**Savings: ~$2.50/month | Risk: None | In-place updates only**

### 1a — Disable Enhanced Monitoring

**Files:** `infrastructure/config/environment.ts` + `infrastructure/lib/database-stack.ts` (line 124)

Add `enableEnhancedMonitoring: boolean` to `EnvironmentConfig.rds`:

```typescript
rds: {
  // ... existing fields
  enableEnhancedMonitoring: boolean;
}
```

Set values:
- `baseConfig`: `false`
- `dev`, `local`: inherit `false`
- `prod`: `true`

Replace hardcoded line in `database-stack.ts`:

```typescript
// Before (line 124)
monitoringInterval: cdk.Duration.seconds(60),

// After
monitoringInterval: config.rds.enableEnhancedMonitoring
  ? cdk.Duration.seconds(60)
  : cdk.Duration.seconds(0),
```

**Deployment:**
```bash
cdk deploy telehealth-dev-database --context environment=dev
```

**Saves: ~$2/month**

---

### 1b — Reduce Dev Log Retention

**File:** `infrastructure/config/environment.ts`

```typescript
// dev config
lambda: {
  ...baseConfig.lambda,
  logRetention: 7,  // was 14
},
```

**Deployment:**
```bash
cdk deploy telehealth-dev-api --context environment=dev
```

**Saves: ~$0.50/month**

---

## Phase 2 — Remove RDS Proxy for Dev

**Savings: ~$22/month | Risk: Low | Proxy deleted, Lambdas unaffected**

> **Why it's safe:** `api-stack.ts` line 142 already points `DATABASE_URL` directly at `rdsInstance.dbInstanceEndpointAddress`, not the proxy. No Lambda code changes needed.

### Changes

**File:** `infrastructure/config/environment.ts`

Add `enableProxy: boolean` to `EnvironmentConfig.rds`:

```typescript
rds: {
  // ... existing fields
  enableProxy: boolean;
}
```

Set values:
- `baseConfig`: `false`
- `dev`, `local`: inherit `false`
- `prod`: `true`

**File:** `infrastructure/lib/database-stack.ts`

Change property declaration:
```typescript
// Before
public readonly rdsProxy: rds.DatabaseProxy;

// After
public readonly rdsProxy?: rds.DatabaseProxy;
```

Wrap proxy creation in a conditional:
```typescript
if (config.rds.enableProxy) {
  this.rdsProxy = new rds.DatabaseProxy(this, 'TelehealthProxy', {
    // ... existing config
  });

  this.exportValue(this.rdsProxy.endpoint);

  new cdk.CfnOutput(this, 'RdsProxyEndpoint', {
    value: this.rdsProxy.endpoint,
    exportName: `${environment}-rds-proxy-endpoint`,
  });
}
```

### Pre-Deploy Check (Critical)

```bash
aws cloudformation list-imports --export-name dev-rds-proxy-endpoint
```

If the command returns nothing, the export is safe to remove.

**Deployment:**
```bash
cdk deploy telehealth-dev-database --context environment=dev
```

**Saves: ~$22/month**

---

## Phase 3 — Replace NAT Gateway with NAT Instance

**Savings: ~$29/month | Risk: HIGH | Requires full VPC recreation**

> `ec2.NatProvider.instanceV2` (t4g.nano ARM) costs ~$3/month vs ~$32/month managed NAT Gateway.
> CDK 2.97.0+ required — currently installed: 2.114.1 ✓

### Changes

**File:** `infrastructure/config/environment.ts`

Add top-level field:

```typescript
export interface EnvironmentConfig {
  // ... existing fields
  useNatInstance: boolean;
}
```

Set values:
- `baseConfig`: `false`
- `dev`, `local`: `true`
- `prod`: `false`

**File:** `infrastructure/lib/database-stack.ts`

```typescript
const natProvider = config.useNatInstance
  ? ec2.NatProvider.instanceV2({
      instanceType: ec2.InstanceType.of(
        ec2.InstanceClass.T4G,
        ec2.InstanceSize.NANO
      ),
    })
  : undefined;

this.vpc = new ec2.Vpc(this, 'TelehealthVpc', {
  vpcName: `telehealth-vpc-${environment}`,
  maxAzs: 2,
  natGatewayProvider: natProvider,
  natGateways: config.useNatInstance ? undefined : 1,
  subnetConfiguration: [
    // ... unchanged
  ],
});
```

### Deployment (destroy + redeploy required)

Dev has `removalPolicy: 'DESTROY'` — safe to destroy:

```bash
# Step 1: Optional snapshot
aws rds create-db-snapshot \
  --db-instance-identifier telehealth-db-dev \
  --db-snapshot-identifier telehealth-db-dev-pre-nat-migration

# Step 2: Destroy
cdk destroy telehealth-dev-api telehealth-dev-database \
  --context environment=dev --force

# Step 3: Redeploy with NAT instance
cdk deploy telehealth-dev-database telehealth-dev-api \
  --context environment=dev --require-approval never
```

### What Gets Recreated

| Resource | Impact |
|---|---|
| VPC, Subnets | Replaced (new IDs) |
| RDS Instance | Replaced — dev data lost (`DESTROY` policy) |
| Lambda ENIs | Auto-recreated on next invocation |
| Security Groups | Replaced (same CDK logical IDs) |

**Saves: ~$29/month**

---

## Phase 4 — RDS Auto-Stop for Dev

**Savings: ~$7/month | Risk: Very Low | Purely additive**

Stops RDS at 10pm IST (16:00 UTC), starts at 7am IST (01:00 UTC), weekdays only.

### Changes

**File:** `infrastructure/config/environment.ts`

Add to `EnvironmentConfig.rds`:

```typescript
rds: {
  // ... existing fields
  autoStop: boolean;
  autoStopCron?: {
    stopHour: number;   // UTC hour to stop (0-23)
    startHour: number;  // UTC hour to start (0-23)
  };
}
```

Set values:
- `baseConfig`: `autoStop: false`
- `dev`, `local`: `autoStop: true`, `autoStopCron: { stopHour: 16, startHour: 1 }`
- `prod`: `autoStop: false`

**File:** `infrastructure/lib/database-stack.ts`

Add imports:
```typescript
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
```

Add after the RDS instance creation block:

```typescript
if (config.rds.autoStop && config.rds.autoStopCron) {
  const { stopHour, startHour } = config.rds.autoStopCron;

  const rdsSchedulerRole = new iam.Role(this, 'RdsSchedulerRole', {
    assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
    managedPolicies: [
      iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'),
    ],
    inlinePolicies: {
      RdsStopStart: new iam.PolicyDocument({
        statements: [
          new iam.PolicyStatement({
            actions: [
              'rds:StopDBInstance',
              'rds:StartDBInstance',
              'rds:DescribeDBInstances',
            ],
            resources: [this.rdsInstance.instanceArn],
          }),
        ],
      }),
    },
  });

  const rdsSchedulerFn = new lambda.Function(this, 'RdsSchedulerFunction', {
    functionName: `telehealth-rds-scheduler-${environment}`,
    runtime: lambda.Runtime.NODEJS_18_X,
    handler: 'index.handler',
    role: rdsSchedulerRole,
    timeout: cdk.Duration.seconds(30),
    environment: {
      DB_INSTANCE_ID: `telehealth-db-${environment}`,
    },
    code: lambda.Code.fromInline(`
      const AWS = require('aws-sdk');
      const rds = new AWS.RDS();
      exports.handler = async (event) => {
        const id = process.env.DB_INSTANCE_ID;
        if (event.action === 'stop') {
          await rds.stopDBInstance({ DBInstanceIdentifier: id }).promise();
        } else {
          await rds.startDBInstance({ DBInstanceIdentifier: id }).promise();
        }
      };
    `),
  });

  new events.Rule(this, 'RdsStopRule', {
    ruleName: `telehealth-rds-stop-${environment}`,
    schedule: events.Schedule.cron({
      minute: '0',
      hour: String(stopHour),
      weekDay: 'MON-FRI',
    }),
    targets: [
      new targets.LambdaFunction(rdsSchedulerFn, {
        event: events.RuleTargetInput.fromObject({ action: 'stop' }),
      }),
    ],
  });

  new events.Rule(this, 'RdsStartRule', {
    ruleName: `telehealth-rds-start-${environment}`,
    schedule: events.Schedule.cron({
      minute: '0',
      hour: String(startHour),
      weekDay: 'MON-FRI',
    }),
    targets: [
      new targets.LambdaFunction(rdsSchedulerFn, {
        event: events.RuleTargetInput.fromObject({ action: 'start' }),
      }),
    ],
  });
}
```

**Deployment:**
```bash
cdk deploy telehealth-dev-database --context environment=dev
```

> **Note:** AWS auto-restarts RDS after 7 consecutive stopped days. Plan a manual start for long holidays.

**Saves: ~$7/month**

---

## Prod Optimizations

> These changes touch production. Apply carefully during a low-traffic window.

### Prod DB Storage — Already 20GB ✓

No change required. `baseConfig.rds.storageGb: 20` and the `prod` config does not override it — prod already inherits 20GB. `maxAllocatedStorage` remains at 100GB for auto-scaling headroom.

### Prod Backup Retention — 30 days → 7 days

**File:** `infrastructure/config/environment.ts`

```typescript
// prod config
rds: {
  ...baseConfig.rds,
  instanceClass: 'db.t3.small',
  multiAz: true,
  backupRetentionDays: 7,   // was 30 — weekly retention only
  deletionProtection: true,
  removalPolicy: 'RETAIN',
},
```

RDS automated backups are always daily — this change reduces how long they are *kept*, from 30 days down to 7. Older snapshots are automatically purged by AWS.

**Deployment:**
```bash
cdk deploy telehealth-prod-database --context environment=prod
```

> In-place CloudFormation property update — no instance replacement, no downtime.

**Saves: ~$3-5/month** (eliminates ~23 days of incremental backup storage at $0.095/GB-month)

---

## Phased Savings Progression

| After Phase | Change | Monthly Cost | Cumulative Saved |
|---|---|---|---|
| Baseline | — | ~$100 | — |
| Phase 0 | Staging stacks destroyed | ~$33 | ~$67 |
| Phase 1 | Monitoring off + log retention | ~$30 | ~$70 |
| Phase 2 | RDS Proxy removed | ~$8 | ~$92 |
| Phase 3 | NAT Instance replaces NAT Gateway | ~$21 | ~$79 |
| Phase 4 | RDS auto-stop | ~$18 | ~$82 |
| Prod | Backup retention 30 → 7 days | **~$14** | **~$86** |

---

## Files to Modify

| File | Phases | Type of Change |
|---|---|---|
| `infrastructure/config/environment.ts` | 0, 1, 2, 3, 4 | Remove staging block, add config flags |
| `infrastructure/lib/database-stack.ts` | 1, 2, 3, 4 | Consume flags, gate resources |

---

## Key Constraints

- `prod` config is not modified in any phase
- All changes are gated via `EnvironmentConfig` — same CDK code serves `dev` and `prod`
- No database migrations required
- No Lambda code changes required
- Phase 0 and Phase 3 are the only destructive phases
