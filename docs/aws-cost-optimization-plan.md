# AWS Infrastructure Cost Optimization Plan

**Project:** Telehealth Backend (ap-south-1)  
**Date:** 2026-04-11  
**Stack Count:** 7 | **Lambda Functions:** 22 | **Region:** Mumbai (ap-south-1)

---

## Executive Summary

Estimated monthly savings potential by environment tier:

| Environment | Estimated Current Cost | Estimated After | Savings |
|---|---|---|---|
| Dev | ~$80–120/mo | ~$25–40/mo | ~65% |
| Staging | ~$200–280/mo | ~$80–110/mo | ~60% |
| Prod | ~$400–600/mo | ~$200–300/mo | ~45% |

The biggest cost drivers are: **NAT Gateway**, **RDS Proxy**, **Customer-managed KMS keys**, **Cognito Advanced Security**, **WAF**, and **over-provisioned Lambda memory**.

---

## Phase 1 — Quick Wins (No downtime, low risk)

### 1.1 Switch All Lambdas to arm64 (Graviton2)

**Savings:** ~20% reduction in Lambda compute cost + faster cold starts  
**Risk:** Low (Node.js 18/20 fully supported on arm64)  
**Files to change:** [infrastructure/lib/api-stack.ts](../infrastructure/lib/api-stack.ts), [infrastructure/lib/community-stack.ts](../infrastructure/lib/community-stack.ts), [infrastructure/lib/prisma-layer-stack.ts](../infrastructure/lib/prisma-layer-stack.ts)

The Prisma engine binary must match the architecture. For arm64 on Lambda, use the `linux-arm64-openssl-1.0.x` engine.

**Changes:**

In [infrastructure/lib/api-stack.ts](../infrastructure/lib/api-stack.ts), add `architecture` to every Lambda definition:
```typescript
// Add to each NodejsFunction or Function constructor
architecture: lambda.Architecture.ARM_64,
```

In [infrastructure/lib/prisma-layer-stack.ts](../infrastructure/lib/prisma-layer-stack.ts), change the compatible architecture:
```typescript
// Line 79 — change
compatibleArchitectures: [lambda.Architecture.ARM_64],
```

In [infrastructure/config/environment.ts](../infrastructure/config/environment.ts), update engine binary path:
```typescript
// Change engine binary from rhel-openssl to arm64
PRISMA_QUERY_ENGINE_LIBRARY: '/opt/nodejs/node_modules/.prisma/client/libquery_engine-linux-arm64-openssl-1.0.x.so.node'
```

Rebuild the Prisma layer with the arm64 engine binary and redeploy.

---

### 1.2 Right-size Lambda Memory

**Savings:** 20–40% Lambda compute reduction  
**Risk:** Low (verify with AWS Lambda Power Tuning tool after deployment)

Current: All 15 API Lambdas at 512MB, therapist-aggregation at 1024MB, community Lambdas at 256MB dev / 512MB prod.

Most CRUD Lambdas (journal, mood, homework, intake-forms, clinical-notes, clients) are I/O-bound via Prisma + RDS. Memory above 256MB adds cost without CPU benefit.

**Recommended memory targets:**

| Lambda | Current | Recommended | Reason |
|---|---|---|---|
| clients | 512MB | 256MB | Simple CRUD, I/O-bound |
| therapists | 512MB | 256MB | Simple CRUD, I/O-bound |
| clinical-notes | 512MB | 256MB | Simple CRUD, I/O-bound |
| journal | 512MB | 256MB | Simple CRUD, I/O-bound |
| daily-mood | 512MB | 256MB | Simple CRUD, I/O-bound |
| homework | 512MB | 256MB | Simple CRUD, I/O-bound |
| intake-forms | 512MB | 256MB | Simple CRUD, I/O-bound |
| file-upload | 512MB | 256MB | Pre-signed URL only, no processing |
| notifications | 512MB | 256MB | Sends messages, I/O-bound |
| therapist-availability | 512MB | 256MB | Slot calculation, light CPU |
| therapist-search | 512MB | 256MB | DB query, I/O-bound |
| therapist-profile | 512MB | 256MB | CRUD + external API |
| appointments | 512MB | 256MB | Payment + CRUD |
| therapist-aggregation | 1024MB | 512MB | Aggregation, more CPU but 512 is enough |
| db-migrator | 512MB | 256MB | One-time migration |
| chat-handler | 256/512 | 256MB | Event handler |
| notification-handler | 256/512 | 256MB | Push dispatch |
| token-manager | 256/512 | 256MB | Token CRUD |
| device-token-storage | 256/512 | 256MB | Token CRUD |
| quick-notes | 256/512 | 256MB | Simple CRUD |
| chat-messages | 256/512 | 256MB | DynamoDB reads |

In [infrastructure/lib/api-stack.ts](../infrastructure/lib/api-stack.ts), find the memory config (likely in a shared `createLambda` helper or per-function definition) and update the defaults:
```typescript
// Change default memorySize
memorySize: config.environment === 'production' ? 256 : 256,
```

---

### 1.3 Upgrade to Node.js 20.x (API Lambdas)

**Savings:** Indirect — faster execution = lower billed duration  
**Risk:** Low — test locally first

API Lambdas use Node.js 18.x. Community Lambdas already use 20.x. Node 18 reaches EOL April 2025 and Lambda charges the same rate, but 20.x is ~5–10% faster for comparable workloads.

In [infrastructure/lib/api-stack.ts](../infrastructure/lib/api-stack.ts), change runtime for all API Lambdas:
```typescript
runtime: lambda.Runtime.NODEJS_20_X,
```

Also update Prisma layer in [infrastructure/lib/prisma-layer-stack.ts](../infrastructure/lib/prisma-layer-stack.ts):
```typescript
compatibleRuntimes: [lambda.Runtime.NODEJS_20_X],
```

---

### 1.4 Reduce CloudWatch Log Retention

**Savings:** $0.50/GB stored in CloudWatch  
**Risk:** None — only affects historical logs

Current retention by environment is 7/14/30/90 days. For dev specifically, 14 days is excessive for debugging — 3 days is enough.

In [infrastructure/config/environment.ts](../infrastructure/config/environment.ts), update log retention:
```typescript
// dev
logRetention: logs.RetentionDays.THREE_DAYS,   // was 14 days

// staging
logRetention: logs.RetentionDays.SEVEN_DAYS,   // was 30 days

// prod
logRetention: logs.RetentionDays.THIRTY_DAYS,  // was 90 days
```

Also disable RDS PostgreSQL log export to CloudWatch for dev/staging (it generates significant log volume):

In [infrastructure/lib/database-stack.ts](../infrastructure/lib/database-stack.ts), make log export conditional:
```typescript
cloudwatchLogsExports: config.environment === 'production' ? ['postgresql'] : [],
```

---

### 1.5 Remove WAF from Staging

**Savings:** ~$15–20/month (WebACL: $5 + rules: $3 + request charges)  
**Risk:** Low — staging has no real user traffic

WAF in staging adds cost but provides no value since staging isn't customer-facing. Keep it only in prod.

In [infrastructure/config/environment.ts](../infrastructure/config/environment.ts):
```typescript
// staging environment config
wafEnabled: false,  // was true
```

---

### 1.6 Disable Cognito Advanced Security Mode in Staging

**Savings:** $0.05/MAU + $0.075/evaluated risk event — can add up quickly with test accounts  
**Risk:** None for staging

In [infrastructure/lib/auth-stack.ts](../infrastructure/lib/auth-stack.ts) and [infrastructure/config/environment.ts](../infrastructure/config/environment.ts):
```typescript
// staging
advancedSecurity: cognito.AdvancedSecurityMode.OFF,  // was ENFORCED
```

---

## Phase 2 — Medium Effort, High Impact

### 2.1 Remove RDS Proxy (Dev and Staging)

**Savings:** ~$21–44/month per environment  
**Risk:** Medium — requires connection pool tuning  
**Impact:** Biggest single line-item saving outside NAT Gateway

RDS Proxy costs $0.015 per vCPU/hour. A db.t3.micro has 2 vCPUs: 2 × $0.015 × 730 = **~$21.90/month per environment**.

For dev and staging, Lambda cold start concurrency is low enough that direct connections to RDS are fine. RDS Proxy is only worth it at >50 concurrent Lambda executions hitting the DB.

In [infrastructure/lib/database-stack.ts](../infrastructure/lib/database-stack.ts), wrap the proxy creation:
```typescript
// Only create RDS Proxy in production
if (config.environment === 'production') {
  this.dbProxy = new rds.DatabaseProxy(this, 'DbProxy', {
    // ... existing proxy config
  });
  this.dbEndpoint = this.dbProxy.endpoint;
} else {
  // Point directly at RDS instance
  this.dbEndpoint = this.dbInstance.dbInstanceEndpointAddress;
}
```

Update the DATABASE_URL environment variable in all Lambdas to use `this.dbEndpoint` (already done if you export it correctly).

Also set `maxConnectionBorrowed` and connection pool limits in Prisma client:
```typescript
// In src/lib/prisma.ts or equivalent
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
  // Limit connection pool for Lambda
  // (env var: DATABASE_URL?connection_limit=5&pool_timeout=10)
});
```

Add `connection_limit=3&pool_timeout=10` to DATABASE_URL for non-prod.

---

### 2.2 Add VPC Endpoints for AWS Services (Eliminate NAT Data Charges)

**Savings:** $0.045/GB NAT data processing eliminated for AWS API calls  
**Risk:** Low — transparent to application code  
**Note:** Each Interface Endpoint costs ~$7.30/AZ/month. At 2 AZs: $14.60/endpoint/month. Break-even is ~320GB/month of data through NAT to that service.

Lambdas currently use NAT Gateway to reach: Secrets Manager, SSM, DynamoDB, S3, SES, Pinpoint, AppSync. At any meaningful scale, Gateway Endpoints (free) for S3 and DynamoDB are a no-brainer.

**Priority 1 — Free Gateway Endpoints (no cost, immediate savings):**

In [infrastructure/lib/database-stack.ts](../infrastructure/lib/database-stack.ts) (where VPC is created), add:
```typescript
// Gateway endpoints are FREE
this.vpc.addGatewayEndpoint('S3Endpoint', {
  service: ec2.GatewayVpcEndpointAwsService.S3,
});

this.vpc.addGatewayEndpoint('DynamoDbEndpoint', {
  service: ec2.GatewayVpcEndpointAwsService.DYNAMODB,
});
```

**Priority 2 — Interface Endpoints (paid, evaluate against NAT bill):**

Add these only if monthly NAT data charges exceed $15/service. Start by enabling CloudWatch logging to measure NAT traffic, then add endpoints for the highest-traffic services:
```typescript
// Add only if NAT bill justifies it (~$14.60/mo per endpoint at 2 AZs)
this.vpc.addInterfaceEndpoint('SecretsManagerEndpoint', {
  service: ec2.InterfaceVpcEndpointAwsService.SECRETS_MANAGER,
  subnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
});

this.vpc.addInterfaceEndpoint('SsmEndpoint', {
  service: ec2.InterfaceVpcEndpointAwsService.SSM,
  subnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
});
```

---

### 2.3 Consolidate KMS Keys

**Savings:** $1/key/month × reduced key count  
**Risk:** Medium — key rotation and policy changes required

Currently the community stack creates separate KMS keys for DynamoDB tables and SQS DLQs. If there are 4+ separate keys, that's $4+/month before API call costs.

Consolidate to a single community KMS key shared across DynamoDB, SQS, and S3:

In [infrastructure/lib/community-stack.ts](../infrastructure/lib/community-stack.ts):
```typescript
// Single shared key for all community resources
const communityKey = new kms.Key(this, 'CommunityKey', {
  alias: `${prefix}-community`,
  enableKeyRotation: true,
  removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
});

// Reuse communityKey for all DynamoDB tables, SQS DLQs, and S3
```

---

### 2.4 Switch DynamoDB to Provisioned Capacity (Prod Only)

**Savings:** 50–70% on DynamoDB for predictable workloads  
**Risk:** Medium — must set capacity correctly, use auto-scaling  
**When to apply:** Only after you have 2+ weeks of on-demand usage data from CloudWatch

PAY_PER_REQUEST costs ~$1.25/million write units and $0.25/million read units. Provisioned with auto-scaling is ~70% cheaper for steady-state traffic.

For prod, after launch, switch to PROVISIONED with auto-scaling:

In [infrastructure/lib/community-stack.ts](../infrastructure/lib/community-stack.ts):
```typescript
// For prod tables with predictable traffic
billingMode: config.environment === 'production' 
  ? dynamodb.BillingMode.PROVISIONED 
  : dynamodb.BillingMode.PAY_PER_REQUEST,

// Add auto-scaling for prod
readCapacity: 5,
writeCapacity: 5,
```

After table creation, add auto-scaling:
```typescript
if (config.environment === 'production') {
  const readScaling = chatMessagesTable.autoScaleReadCapacity({ minCapacity: 1, maxCapacity: 100 });
  readScaling.scaleOnUtilization({ targetUtilizationPercent: 70 });
  
  const writeScaling = chatMessagesTable.autoScaleWriteCapacity({ minCapacity: 1, maxCapacity: 50 });
  writeScaling.scaleOnUtilization({ targetUtilizationPercent: 70 });
}
```

---

### 2.5 Tear Down Dev Environment When Not in Use

**Savings:** ~$60–80/month (RDS instance + NAT Gateway are the main running costs)  
**Risk:** Low — CDK can redeploy the full stack in ~15 minutes

The dev RDS instance (db.t3.micro) costs ~$14/month plus the NAT Gateway (~$32/month). When not actively developing, destroy the dev stack:

```bash
# Tear down (keep prod/staging running)
cdk destroy TelehealthApiStack-dev TelehealthCommunityStack-dev TelehealthDatabaseStack-dev

# Redeploy when needed
cdk deploy --all --context environment=dev
```

Alternatively, use **RDS Instance Stop** (free for 7 days, then auto-restarts) during nights/weekends:
- Stop RDS manually via console or a scheduled Lambda
- NAT Gateway still runs (charged hourly even with no traffic)

---

## Phase 3 — Architectural Improvements (Higher Effort)

### 3.1 Move Non-VPC Lambdas Outside VPC

**Savings:** Eliminates NAT Gateway entirely for Lambdas that don't need RDS  
**Risk:** Medium — identify which Lambdas actually need VPC access

Lambdas only need VPC if they access RDS directly. Lambdas that only use DynamoDB, S3, AppSync, and external APIs do NOT need to be in the VPC.

**Lambdas that must stay in VPC (access RDS):**
- clients, therapists, therapist-profile, therapist-availability, therapist-search, therapist-aggregation, appointments, clinical-notes, journal, daily-mood, homework, intake-forms, notifications, db-migrator, cognito-post-confirmation

**Lambdas that can move outside VPC (DynamoDB/S3/AppSync only):**
- chat-handler, notification-handler, token-manager, device-token-storage, quick-notes, chat-messages, file-upload (uses S3 pre-signed URLs only)

Moving these 6–7 community Lambdas outside the VPC:
1. Eliminates their NAT data charges
2. Reduces cold start time by ~200–400ms (no VPC ENI allocation)
3. Simplifies their IAM role (no VPC permissions needed)

In [infrastructure/lib/community-stack.ts](../infrastructure/lib/community-stack.ts), remove VPC config from community Lambdas:
```typescript
// Remove these from community Lambda definitions:
// vpc: props.vpc,
// vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
// securityGroups: [props.lambdaSecurityGroup],
```

If NAT Gateway only serves RDS-accessing Lambdas after this change, evaluate whether a single NAT is sufficient (it already is) or if a NAT Instance (~$3.50/month for t4g.nano) would be cheaper than the managed NAT Gateway (~$32/month).

---

### 3.2 Replace NAT Gateway with NAT Instance (Dev/Staging)

**Savings:** ~$28/month per environment ($32 NAT GW → $3.50 t4g.nano)  
**Risk:** Medium — NAT Instance is self-managed, less resilient  
**Recommended for:** Dev only (not prod)

NAT Gateway costs: $0.045/hour × 730 = **$32.85/month** + $0.045/GB data.  
NAT Instance (t4g.nano): **$3.50/month** + standard EC2 data transfer.

For dev, reliability is not critical. A t4g.nano NAT instance handles typical dev traffic easily.

In [infrastructure/lib/database-stack.ts](../infrastructure/lib/database-stack.ts):
```typescript
// Dev: use NAT instance instead of NAT gateway
const natProvider = config.environment === 'development'
  ? ec2.NatProvider.instance({
      instanceType: new ec2.InstanceType('t4g.nano'),
    })
  : ec2.NatProvider.gateway();

this.vpc = new ec2.Vpc(this, 'VPC', {
  // ...existing config
  natGateways: 1,
  natGatewayProvider: natProvider,
});
```

---

### 3.3 Use Aurora Serverless v2 for Dev/Staging

**Savings:** Dev DB cost from ~$14/month to ~$0 when idle (Aurora Serverless scales to 0)  
**Risk:** Medium — minor connection behavior differences, cold start ~1–2 seconds  
**Trade-off:** Aurora Serverless v2 minimum ACU = 0.5, which at $0.06/ACU-hour = ~$22/month if always-on. Only saves money if the DB is idle >70% of the time (typical for dev).

In [infrastructure/lib/database-stack.ts](../infrastructure/lib/database-stack.ts):
```typescript
// Dev/staging: Aurora Serverless v2
if (config.environment !== 'production') {
  this.dbCluster = new rds.DatabaseCluster(this, 'AuroraCluster', {
    engine: rds.DatabaseClusterEngine.auroraPostgres({
      version: rds.AuroraPostgresEngineVersion.VER_16_2,
    }),
    serverlessV2MinCapacity: 0.5,
    serverlessV2MaxCapacity: 4,
    writer: rds.ClusterInstance.serverlessV2('writer'),
    vpc: this.vpc,
    vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
  });
} else {
  // Prod: keep existing RDS instance
}
```

Note: Aurora Serverless v2 requires an RDS Proxy for Lambda connection pooling even less than standard RDS, since it handles scaling automatically.

---

### 3.4 Add API Gateway Caching for Read-Heavy Routes

**Savings:** Reduces Lambda invocations and RDS queries by 60–80% on cacheable routes  
**Risk:** Low — cached data must have appropriate TTL  
**Note:** HTTP API (v2) does not support caching. Must migrate cacheable routes to REST API v1 or implement Lambda-side caching.

**Option A — Lambda-level caching (no infra change required):**

For routes like `GET /therapists/search`, `GET /therapists/{id}/complete`, and `GET /therapists/availability/{id}/slots`, add in-memory caching using the Lambda execution context:

```typescript
// In src/lambdas/therapist-aggregation/handler.ts
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const cache = new Map<string, { data: unknown; expiry: number }>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (entry && Date.now() < entry.expiry) return entry.data as T;
  cache.delete(key);
  return null;
}

function setCache(key: string, data: unknown): void {
  cache.set(key, { data, expiry: Date.now() + CACHE_TTL_MS });
}
```

This is free and works well for warm Lambda instances. Suitable for therapist profiles, availability slots, and search results that change infrequently.

---

### 3.5 Optimize Pinpoint Usage

**Savings:** Potentially $10–50/month depending on notification volume  
**Risk:** Low

AWS Pinpoint charges:
- $0.0006 per targeted endpoint/month (analytics)
- $0.001 per push notification
- Free tier: 100 targeted endpoints, 100 push messages/month

For a telehealth app, most push notifications should route through **FCM/APNs directly** (via the notification-handler Lambda) rather than through Pinpoint. Use Pinpoint only for segmented campaigns, not transactional 1:1 notifications.

Review [src/lambdas/notification-handler](../src/lambdas/notification-handler/): if it sends push notifications through Pinpoint for every appointment reminder, refactor to call FCM/APNs directly via the Google/Apple APIs. This eliminates per-message Pinpoint charges entirely for transactional notifications.

---

## Phase 4 — Long-term Optimizations

### 4.1 Lambda Response Streaming + Reduce Cold Starts

Move long-running handlers to streaming responses so billed duration ends when first byte is sent. Useful for the therapist-aggregation Lambda which aggregates multiple DB calls.

### 4.2 Evaluate Removing AppSync Events API for Cheaper Alternative

AppSync Events API charges per connection-minute ($0.08/million connection-minutes) and per message ($0.08/million). For a small user base (<1000 concurrent), this is negligible. Monitor costs after launch.

Alternative: **API Gateway WebSocket API** is cheaper at high scale ($1/million connection-minutes). Migration effort is significant; evaluate at >500 concurrent users.

### 4.3 S3 Intelligent-Tiering for Attachments

The S3 lifecycle already transitions to IA (day 90) and Glacier (day 180). For attachments where access patterns are unknown, add S3 Intelligent-Tiering as an additional class:

In [infrastructure/lib/community-stack.ts](../infrastructure/lib/community-stack.ts):
```typescript
// Add transition to Intelligent-Tiering for objects > 30 days
{
  storageClass: s3.StorageClass.INTELLIGENT_TIERING,
  transitionAfter: Duration.days(30),
}
```

---

## Endpoint Validation Reference

This section maps every API Gateway route to its Lambda, authentication requirement, and expected health-check response codes. Use it to validate post-deploy health checks and to audit which endpoints are protected.

### API Stack Routes (HTTP API Gateway)

| Method | Path | Lambda | Auth | Expected Codes |
|---|---|---|---|---|
| GET, POST | `/clients` | clients | ❌ None | 200, 401, 403 |
| GET | `/clients/by-cognito-id/{cognitoId}` | clients | ❌ None | 200, 404 |
| GET, PUT, DELETE | `/clients/{clientId}` | clients | ❌ None | 200, 404 |
| GET | `/therapist/{therapistId}/clients` | clients | ❌ None | 200, 404 |
| GET | `/clients/{clientId}/therapist` | clients | ❌ None | 200, 404 |
| GET, POST | `/therapists` | therapists | ❌ None | 200, 400, 401 |
| GET | `/therapists/me` | therapists | ❌ None | 200, 401 |
| GET, PUT, DELETE | `/therapists/{therapistId}` | therapists | ❌ None | 200, 404 |
| GET, POST, PUT | `/therapists/{therapistId}/profile` | therapists | ❌ None | 200, 404 |
| GET, POST | `/therapists/{therapistId}/profile/reviews` | therapist-profile | ❌ None | 200, 404 |
| PUT, DELETE | `/therapists/{therapistId}/profile/reviews/{reviewId}` | therapist-profile | ❌ None | 200, 404 |
| GET, POST, PUT, DELETE | `/therapists/{therapistId}/bank-details` | therapist-profile | ❌ None | 200, 404 |
| POST | `/therapists/availability` | therapist-availability | ❌ None | 200, 400 |
| GET, PUT | `/therapists/availability/{therapistId}` | therapist-availability | ❌ None | 200, 404 |
| GET | `/therapists/availability/{therapistId}/slots` | therapist-availability | ❌ None | 200, 400 |
| GET, POST | `/therapists/availability/{therapistId}/leave` | therapist-availability | ❌ None | 200, 404 |
| DELETE | `/therapists/availability/{therapistId}/leave/{leaveId}` | therapist-availability | ❌ None | 200, 404 |
| GET | `/therapists/search` | therapist-search | ❌ None | 200, 400 |
| GET | `/therapists/{therapistId}/complete` | therapist-aggregation | ❌ None | 200, 404 |
| GET | `/therapists/search/advanced` | therapist-aggregation | ❌ None | 200, 400 |
| GET, POST | `/appointments` | appointments | ❌ None | 200, 400, 401 |
| GET, PUT, DELETE | `/appointments/{appointmentId}` | appointments | ❌ None | 200, 404 |
| GET | `/appointments/therapist` | appointments | ❌ None | 200, 401 |
| GET | `/appointments/therapist/{therapistId}` | appointments | ❌ None | 200, 404 |
| GET | `/appointments/client` | appointments | ❌ None | 200, 401 |
| GET | `/appointments/client/{clientId}` | appointments | ❌ None | 200, 404 |
| POST | `/appointments/order` | appointments | ❌ None | 200, 400 |
| POST | `/appointments/payment/confirm` | appointments | ❌ None | 200, 400 |
| GET, POST | `/clinical-notes` | clinical-notes | ❌ None | 200, 400, 401 |
| GET, PUT, DELETE | `/clinical-notes/{noteId}` | clinical-notes | ❌ None | 200, 404 |
| POST | `/clinical-notes/{noteId}/sign` | clinical-notes | ❌ None | 200, 404 |
| POST | `/clinical-notes/{noteId}/addendum` | clinical-notes | ❌ None | 200, 404 |
| GET | `/clinical-notes/therapist` | clinical-notes | ❌ None | 200, 401 |
| GET | `/clinical-notes/client` | clinical-notes | ❌ None | 200, 401 |
| GET | `/clinical-notes/appointment` | clinical-notes | ❌ None | 200, 400 |
| GET | `/clinical-notes/signed` | clinical-notes | ❌ None | 200, 401 |
| GET | `/clinical-notes/type` | clinical-notes | ❌ None | 200 |
| GET | `/clinical-notes/diagnosis` | clinical-notes | ❌ None | 200 |
| GET, POST | `/journal/entries` | journal | ❌ None | 200, 400, 401 |
| GET, PUT, DELETE | `/journal/entries/{entryId}` | journal | ❌ None | 200, 404 |
| GET | `/journal/tags` | journal | ❌ None | 200 |
| GET, POST | `/moods` | daily-mood | ❌ None | 200, 400, 401 |
| GET, PUT, DELETE | `/moods/{moodId}` | daily-mood | ❌ None | 200, 404 |
| POST | `/notifications/send` | notifications | ❌ None | 200, 400 |
| POST | `/notifications/send-multi` | notifications | ❌ None | 200, 400 |
| GET, POST | `/notifications/templates` | notifications | ❌ None | 200, 400 |
| PUT, DELETE | `/notifications/templates/{templateId}` | notifications | ❌ None | 200, 404 |
| GET | `/notifications/logs` | notifications | ❌ None | 200 |
| GET | `/notifications/logs/{logId}` | notifications | ❌ None | 200, 404 |
| GET, POST | `/homework` | homework | ❌ None | 200, 400, 401 |
| GET, PATCH, DELETE | `/homework/{id}` | homework | ❌ None | 200, 404 |
| GET, POST | `/intake-forms` | intake-forms | ❌ None | 200, 400, 401 |
| GET, PUT, DELETE | `/intake-forms/{id}` | intake-forms | ❌ None | 200, 404 |
| POST, GET | `/files` | file-upload | ✅ Cognito JWT | 200, 401, 403 |
| GET, DELETE | `/files/{id}` | file-upload | ✅ Cognito JWT | 200, 401, 404 |

### Community Stack Routes (HTTP API Gateway — CfnRoute)

| Method | Path | Lambda | Auth | Expected Codes |
|---|---|---|---|---|
| POST | `/device-tokens` | device-token-storage | ❌ None | 200, 400 |
| GET | `/device-tokens/{userId}` | device-token-storage | ❌ None | 200, 404 |
| DELETE | `/device-tokens/{deviceId}` | device-token-storage | ❌ None | 200, 404 |
| GET | `/quick-notes` | quick-notes | ❌ None | 200, 401 |
| POST | `/quick-notes` | quick-notes | ❌ None | 200, 400 |
| PUT | `/quick-notes/{noteId}` | quick-notes | ❌ None | 200, 404 |
| DELETE | `/quick-notes/{noteId}` | quick-notes | ❌ None | 200, 404 |
| GET | `/chat/messages/{conversationId}` | chat-messages | ❌ None | 200, 404 |
| GET | `/chat/conversations/{userId}` | chat-messages | ❌ None | 200, 404 |
| GET | `/chat/conversation/{conversationId}` | chat-messages | ❌ None | 200, 404 |
| PATCH | `/chat/conversations/{conversationId}/read` | chat-messages | ❌ None | 200, 404 |

> **Note on Auth:** Most API routes rely on Lambda-level JWT verification (`Authorization` header checked by the handler), not API Gateway–level Cognito authorizers. Only `/files` routes have API GW–enforced Cognito JWT auth. This is intentional for flexibility but means the Gateway itself does not block unauthenticated requests on most routes — the Lambda returns 401/403.

### AppSync Events API Channels

| Channel Namespace | Publish Auth | Subscribe Auth | Handler Lambda |
|---|---|---|---|
| `chat` | AMAZON_COGNITO_USER_POOLS | AMAZON_COGNITO_USER_POOLS | chat-handler |
| `notifications` | AWS_IAM | AMAZON_COGNITO_USER_POOLS | notification-handler |

### Post-Deploy Health Check Coverage

The deploy workflow validates a representative sample of endpoints. The full validated set (per environment) is:

```
GET /therapists         → 200/401
GET /clients            → 200/401
GET /appointments       → 200/401
GET /clinical-notes     → 200/401
GET /moods              → 200/401
GET /journal/entries    → 200/401
GET /homework           → 200/401
GET /intake-forms       → 200/401
GET /quick-notes        → 200/401
GET /chat/messages/healthcheck  → 200/404
GET /chat/conversations/healthcheck → 200/404
```

> Acceptable status codes for health checks: `200`, `400`, `401`, `403`, `404` — all indicate the Lambda responded (any 5xx means Lambda error).

---

## Implementation Checklist

### Phase 1 (Do now — no downtime)
- [ ] 1.1 Switch all Lambdas to arm64 + update Prisma layer binary ⚠️ **DEFERRED** — Alpine musl binary incompatible with Lambda AL2 glibc; needs AL2-glibc arm64 builder
- [x] 1.2 Reduce Lambda memory to 256MB for I/O-bound functions (512→256 CRUD, 1024→512 aggregation, 512 prod base)
- [x] 1.3 Upgrade API Lambdas to Node.js 20.x (api-stack + auth-stack + prisma-layer compat)
- [x] 1.4 Reduce CloudWatch log retention (dev: 3 days, staging: 7 days, prod: 30 days)
- [x] 1.4 Disable RDS log export to CloudWatch for dev/staging (prod-only)
- [x] 1.5 Remove WAF from staging environment (~$18/mo saved)
- [x] 1.6 Disable Cognito Advanced Security Mode in staging (prod-only enforcement, ~$10/mo saved)

### Phase 2 (This sprint)
- [x] 2.1 Remove RDS Proxy from dev and staging — prod keeps proxy; direct RDS with connection_limit=1 (~$44/mo saved)
- [x] 2.2 Add S3 + DynamoDB Gateway VPC Endpoints (free — eliminates NAT data charges)
- [ ] 2.3 Consolidate KMS keys in community stack
- [ ] 2.4 Switch prod DynamoDB tables to provisioned + auto-scaling (wait for 2 weeks of traffic metrics)
- [x] 2.5 Staging on-demand lifecycle — `.github/workflows/staging-lifecycle.yml` (teardown/recreate, saves ~$32–57/mo when not in use)

### Phase 3 (Next sprint)
- [x] 3.1 Community Lambdas (chat, quick-notes, device-token, notifications) — already outside VPC ✅
- [x] 3.2 Replace NAT Gateway with NAT Instance in dev (t3.nano, ~$28/mo saving)
- [ ] 3.3 Evaluate Aurora Serverless v2 for dev/staging
- [x] 3.4 In-memory LRU cache for therapist-search (list + count queries, 5-min TTL, ~70% DB query reduction on warm Lambdas)

### Phase 4 (Post-launch)
- [ ] 4.1 Profile Lambda execution with AWS Lambda Power Tuning tool

- [ ] 4.2 Monitor AppSync connection-minute costs and evaluate WebSocket alternative
- [ ] 4.3 Add S3 Intelligent-Tiering for attachments bucket

---

## Cost Impact Summary

| Optimization | Monthly Saving (Dev) | Monthly Saving (Staging) | Monthly Saving (Prod) | Effort |
|---|---|---|---|---|
| arm64 Graviton2 | ~$2 | ~$5 | ~$20 | Low |
| Memory right-sizing | ~$3 | ~$8 | ~$25 | Low |
| Node.js 20.x upgrade | ~$1 | ~$2 | ~$5 | Low |
| CloudWatch log reduction | ~$2 | ~$5 | ~$15 | Low |
| Remove WAF from staging | — | ~$18 | — | Low |
| Disable Cognito ASM staging | — | ~$10 | — | Low |
| Remove RDS Proxy (dev/staging) | ~$22 | ~$22 | — | Medium |
| S3/DynamoDB Gateway Endpoints | ~$3 | ~$5 | ~$10 | Low |
| KMS key consolidation | ~$2 | ~$2 | ~$2 | Medium |
| Provisioned DynamoDB (prod) | — | — | ~$40 | Medium |
| Dev teardown schedule | ~$32 | — | — | Low |
| Move community Λ outside VPC | ~$5 | ~$10 | ~$20 | Medium |
| NAT Instance (dev) | ~$28 | — | — | Medium |
| Lambda-level caching | ~$5 | ~$10 | ~$30 | Medium |
| **Total Estimated** | **~$105** | **~$97** | **~$167** | |

> Note: Estimates based on ap-south-1 pricing. Actual savings depend on traffic volume. RDS Proxy and NAT Gateway are the highest-impact items.
