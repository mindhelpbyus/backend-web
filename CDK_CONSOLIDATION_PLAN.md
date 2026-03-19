# CDK Consolidation Plan: community-app → backend-initial

> [!IMPORTANT]
> **Goal:** Create a single, unified AWS CDK project in `backend-initial/infrastructure/` that can deploy **ALL** resources from both `backend-initial` and `community-app` to **any AWS account** with a single `cdk deploy` command.

---

## Table of Contents

1. [Current State Analysis](#1-current-state-analysis)
2. [Resource Inventory & Gap Analysis](#2-resource-inventory--gap-analysis)
3. [Target Architecture](#3-target-architecture)
4. [Implementation Phases](#4-implementation-phases)
5. [Account Portability Checklist](#5-account-portability-checklist)
6. [Deployment Runbook](#6-deployment-runbook)

---

## 1. Current State Analysis

### backend-initial (CDK — TypeScript)

| Stack | File | Resources |
|-------|------|-----------|
| **DatabaseStack** | [database-stack.ts](file:///Users/prabuv/MentalHealthProject/backend-initial/infrastructure/lib/database-stack.ts) | VPC (2 AZ, NAT GW), RDS PostgreSQL 16.6, RDS Proxy, Security Groups, Secrets Manager credentials |
| **ApiStack** | [api-stack.ts](file:///Users/prabuv/MentalHealthProject/backend-initial/infrastructure/lib/api-stack.ts) | 16 Lambda functions, HTTP API Gateway (API GW v2), Prisma engine Lambda Layer, IAM roles, SES policy, S3 policy, DB Migrator trigger |
| **MonitoringStack** | [monitoring-stack.ts](file:///Users/prabuv/MentalHealthProject/backend-initial/infrastructure/lib/monitoring-stack.ts) | CloudWatch alarms (error, duration, throttle per Lambda), API GW 4XX/5XX/latency alarms, CloudWatch dashboard, SNS alarm topic |
| **Config** | [environment.ts](file:///Users/prabuv/MentalHealthProject/backend-initial/infrastructure/config/environment.ts) | Multi-env config (local, dev, staging, prod) with RDS, Lambda, API, monitoring, security settings |

**Lambda functions (16 total):** clients, therapists, therapist-profile, therapist-availability, therapist-search, therapist-aggregation, consultation-services, appointments, clinical-notes, journal, daily-mood, notifications, homework, intake-forms, file-upload, db-migrator

### community-app (CloudFormation — YAML)

| Stack | File | Resources |
|-------|------|-----------|
| **StorageStack** | [storage-stack.yaml](file:///Users/prabuv/MentalHealthProject/community-app/aws/cloudformation/nested/storage-stack.yaml) | 6 DynamoDB tables (chat-messages, conversations, device-tokens, user-endpoints, video-sessions, notification-deliveries), 2 S3 buckets (deployment, attachments), AWS Backup (prod), KMS encryption |
| **SecretsStack** | [secrets-stack.yaml](file:///Users/prabuv/MentalHealthProject/community-app/aws/cloudformation/nested/secrets-stack.yaml) | KMS key for secrets, 5 Secrets Manager entries (FCM, APNs, Zoom SDK, API keys/Razorpay, DB creds), resource policies, rotation role (prod) |
| **IAMStack** | [iam-stack.yaml](file:///Users/prabuv/MentalHealthProject/community-app/aws/cloudformation/nested/iam-stack.yaml) | 4 Lambda roles (chat-handler, notification-handler, token-manager, video-call-handler), 3 service roles (AppSync, CloudWatch Events, SNS publish) |
| **ChatStack** | [chat-stack.yaml](file:///Users/prabuv/MentalHealthProject/community-app/aws/cloudformation/nested/chat-stack.yaml) | Chat handler Lambda, DLQ (SQS), AppSync Event API permissions, log group, CloudWatch alarms, metric filters |
| **PushNotificationsStack** | [push-notifications-stack.yaml](file:///Users/prabuv/MentalHealthProject/community-app/aws/cloudformation/nested/push-notifications-stack.yaml) | Notification handler Lambda, Token manager Lambda, DLQs, API Gateway for token endpoints, CloudWatch alarms |
| **VideoCallsStack** | [video-calls-stack.yaml](file:///Users/prabuv/MentalHealthProject/community-app/aws/cloudformation/nested/video-calls-stack.yaml) | Video call handler Lambda, DLQ, Zoom session management *(currently disabled)* |
| **MonitoringStack** | [monitoring-stack.yaml](file:///Users/prabuv/MentalHealthProject/community-app/aws/cloudformation/nested/monitoring-stack.yaml) | Combined dashboard, SNS topic, alarms *(currently disabled)* |

**Lambda functions (4 total):** chat-handler, notification-handler, token-manager, video-call-handler

**External dependencies:** AppSync Event API, Cognito User Pool, AWS End User Messaging (Pinpoint)

---

## 2. Resource Inventory & Gap Analysis

### Resources MISSING from backend-initial CDK (must be added)

| Resource | Source | Priority |
|----------|--------|----------|
| **DynamoDB Tables** (6) | community-app StorageStack | 🔴 Critical |
| **S3 Attachments Bucket** | community-app StorageStack | 🔴 Critical |
| **S3 Deployment Bucket** | community-app StorageStack | 🟡 Medium |
| **Cognito User Pool + App Client** | community-app aws-cognito-setup.json | 🔴 Critical |
| **KMS Key for Secrets** | community-app SecretsStack | 🟡 Medium |
| **Secrets: FCM, APNs, Zoom SDK, API keys (Razorpay)** | community-app SecretsStack | 🔴 Critical |
| **Chat Handler Lambda** | community-app ChatStack | 🔴 Critical |
| **Notification Handler Lambda** | community-app PushNotificationsStack | 🔴 Critical |
| **Token Manager Lambda** | community-app PushNotificationsStack | 🔴 Critical |
| **Video Call Handler Lambda** | community-app VideoCallsStack | 🟢 Low (disabled) |
| **SQS Dead Letter Queues** (per community Lambda) | community-app various stacks | 🟡 Medium |
| **AppSync Event API** integration | community-app ChatStack | 🔴 Critical |
| **Token Management API Gateway** (REST) | community-app PushNotificationsStack | 🟡 Medium |
| **AWS Backup** (DynamoDB, production only) | community-app StorageStack | 🟡 Medium |
| **Secret Rotation** (production only) | community-app SecretsStack | 🟢 Low |
| **Log Metric Filters** (chat) | community-app ChatStack | 🟢 Low |

### Resources already in backend-initial CDK (keep as-is)

- VPC, Subnets, NAT Gateway
- RDS PostgreSQL + Proxy
- 16 existing Lambda functions
- HTTP API Gateway (v2) with all routes
- Prisma Lambda Layer
- Existing Secrets Manager (DB creds, JWT)
- CloudWatch monitoring (alarms + dashboard)
- IAM Lambda execution role with SES, S3, Secrets Manager policies

### Overlap / Conflicts to Resolve

| Conflict | Resolution |
|----------|------------|
| Both projects have DB credentials secrets | Keep backend-initial RDS auto-generated secret; add community-app's general DB creds secret separately |
| Both have monitoring stacks | Unify into single MonitoringStack; add community-app Lambdas to existing alarms/dashboard |
| Notification Lambda exists in both (SES email vs push) | Keep both — rename backend-initial's as `email-notifications`, community-app's as `push-notification-handler` |
| S3 bucket for file-upload | Already in backend-initial config; community-app adds attachments bucket — keep both |

---

## 3. Target Architecture

```mermaid
graph TB
    subgraph "Unified CDK App (backend-initial/infrastructure)"
        APP[bin/telehealth.ts] --> NET[NetworkStack]
        APP --> DB[DatabaseStack]
        APP --> DYN[DynamoDBStack]
        APP --> S3S[StorageStack]
        APP --> AUTH[AuthStack]
        APP --> SEC[SecretsStack]
        APP --> API[ApiStack]
        APP --> CHAT[ChatStack]
        APP --> PUSH[PushNotificationsStack]
        APP --> MON[MonitoringStack]
        
        NET --> |VPC, Subnets, SG| DB
        NET --> |VPC| API
        DB --> |RDS, Proxy, Creds| API
        DYN --> |Table names/ARNs| CHAT
        DYN --> |Table names/ARNs| PUSH
        SEC --> |Secret ARNs| API
        SEC --> |Secret ARNs| CHAT
        SEC --> |Secret ARNs| PUSH
        AUTH --> |User Pool| API
        S3S --> |Bucket ARNs| API
    end
```

### New Stack Decomposition

| Stack | Responsibility |
|-------|---------------|
| **NetworkStack** | VPC, subnets, NAT Gateway, security groups *(extracted from DatabaseStack)* |
| **DatabaseStack** | RDS PostgreSQL, RDS Proxy, DB credentials secret |
| **DynamoDBStack** *(NEW)* | 6 DynamoDB tables, GSIs, streams, TTL, backup config |
| **StorageStack** *(NEW)* | S3 buckets (deployment artifacts, attachments, file-uploads) |
| **AuthStack** *(NEW)* | Cognito User Pool, App Client, Identity Pool |
| **SecretsStack** *(NEW)* | KMS key, FCM, APNs, Zoom SDK, API keys, secret rotation |
| **ApiStack** | All 16 existing Lambdas + HTTP API Gateway + Prisma Layer |
| **ChatStack** *(NEW)* | Chat handler Lambda, AppSync integration, DLQ, metric filters |
| **PushNotificationsStack** *(NEW)* | Notification handler + Token manager Lambdas, DLQs, token API |
| **MonitoringStack** | Unified alarms, dashboard, SNS topic *(expanded to cover all Lambdas)* |

---

## 4. Implementation Phases

### Phase 0: Pre-Work & Preparation
**Estimated effort:** 1-2 hours

- [ ] **0.1** Back up the current `infrastructure/` directory
  ```bash
  cp -r infrastructure/ infrastructure.backup/
  ```
- [ ] **0.2** Run `cdk synth --context environment=dev` and save output as baseline
  ```bash
  cd infrastructure && npm run synth:dev > /tmp/baseline-synth.txt 2>&1
  ```
- [ ] **0.3** Document all currently deployed CloudFormation stacks and their physical resource IDs
  ```bash
  aws cloudformation list-stacks --stack-status-filter CREATE_COMPLETE UPDATE_COMPLETE
  ```
- [ ] **0.4** Update CDK and dependencies to latest in `infrastructure/package.json`
  ```json
  "aws-cdk-lib": "2.175.1",
  "aws-cdk": "2.175.1"
  ```
- [ ] **0.5** Copy community-app Lambda handler source code into `backend-initial/src/lambdas/`:
  ```
  src/lambdas/chat-handler/         ← from community-app/aws/lambda-handlers/chat-handler/
  src/lambdas/push-notifications/   ← from community-app/aws/lambda-handlers/notification-handler/
  src/lambdas/token-manager/        ← from community-app/aws/lambda-handlers/token-manager/
  src/lambdas/video-call-handler/   ← from community-app/aws/lambda-handlers/video-call-handler/
  ```
- [ ] **0.6** Add the `cognito-post-confirmation` Lambda already in `src/lambdas/` to the CDK

---

### Phase 1: Extract NetworkStack
**Estimated effort:** 1-2 hours
**File:** `infrastructure/lib/network-stack.ts` *(NEW)*

- [ ] **1.1** Create `NetworkStack` class that provisions:
  - VPC (`telehealth-vpc-{env}`, 2 AZ, 1 NAT GW)
  - Public, private (egress), and isolated subnets
  - RDS security group (`telehealth-rds-sg-{env}`)
  - Lambda security group (`telehealth-lambda-sg-{env}`)
  - Security group ingress rules (Lambda → RDS on 5432)
- [ ] **1.2** Export: `vpc`, `lambdaSecurityGroup`, `rdsSecurityGroup`, public/private/isolated subnets
- [ ] **1.3** Update `DatabaseStack` to accept `NetworkStack` props instead of creating its own VPC
- [ ] **1.4** Update `ApiStack` to reference VPC from `NetworkStack`
- [ ] **1.5** Verify with `cdk diff` that no resource replacements occur

> [!WARNING]
> **Moving VPC out of DatabaseStack will cause CloudFormation to try to delete and recreate it.** To avoid this, use `cdk import` or refactor gradually using construct IDs that match the existing logical IDs. Alternatively, skip this extraction for the initial consolidation and keep VPC in DatabaseStack for now.

**Recommended approach:** For the first iteration, **keep VPC in DatabaseStack** and skip this phase to minimize risk. Refactor later.

---

### Phase 2: Add DynamoDBStack
**Estimated effort:** 2-3 hours
**File:** `infrastructure/lib/dynamodb-stack.ts` *(NEW)*

- [ ] **2.1** Create `DynamoDBStack` class with all 6 tables:

| Table | Partition Key | Sort Key | GSIs | Streams | TTL |
|-------|--------------|----------|------|---------|-----|
| `{app}-{env}-chat-messages` | `conversationId` (S) | `messageId` (S) | TimestampIndex, SenderIndex | NEW_AND_OLD_IMAGES | ttl |
| `{app}-{env}-conversations` | `conversationId` (S) | — | UserConversationsIndex | NEW_AND_OLD_IMAGES | — |
| `{app}-{env}-device-tokens` | `userId` (S) | `deviceId` (S) | DeviceIdIndex, PlatformIndex | — | ttl |
| `{app}-{env}-user-endpoints` | `userId` (S) | `endpointId` (S) | EndpointIdIndex, PlatformIndex | — | ttl |
| `{app}-{env}-video-sessions` | `sessionId` (S) | — | UserSessionsIndex, StatusIndex | — | ttl |
| `{app}-{env}-notification-deliveries` | `notificationId` (S) | — | UserNotificationsIndex | — | ttl |

- [ ] **2.2** All tables: PAY_PER_REQUEST billing, KMS encryption (SSE), PITR enabled in prod
- [ ] **2.3** Export table names and ARNs for use by ChatStack, PushNotificationsStack, and IAM policies
- [ ] **2.4** Add to `environment.ts` config:
  ```typescript
  dynamodb: {
    billingMode: 'PAY_PER_REQUEST' | 'PROVISIONED';
    pointInTimeRecovery: boolean;
    removalPolicy: 'DESTROY' | 'RETAIN';
  };
  ```
  *(Already partially exists — verify and enhance)*
- [ ] **2.5** Add environment-specific config entries for DynamoDB table naming prefix

---

### Phase 3: Add StorageStack (S3)
**Estimated effort:** 1 hour
**File:** `infrastructure/lib/storage-stack.ts` *(NEW)*

- [ ] **3.1** Create `StorageStack` class with:
  - **Deployment bucket** (`{app}-{env}-deployments`)
    - AES256 encryption, versioning, lifecycle (90-day expiry, 30-day IA transition)
    - Block all public access
  - **Attachments bucket** (`{app}-{env}-attachments`)
    - AES256 encryption, versioning (prod), CORS config
    - Lifecycle: 90-day → IA, 180-day → Glacier
    - Block all public access
- [ ] **3.2** Export bucket names and ARNs
- [ ] **3.3** Update `environment.ts` to add `s3.attachmentsBucketName` and `s3.deploymentBucketName` (auto-derived from environment)

---

### Phase 4: Add AuthStack (Cognito)
**Estimated effort:** 2-3 hours
**File:** `infrastructure/lib/auth-stack.ts` *(NEW)*

- [ ] **4.1** Create `AuthStack` class with:
  - **Cognito User Pool** (`mental-health-{env}-user-pool`)
    - Password policy: min 8, require uppercase/lowercase/numbers/symbols
    - Auto-verify email
    - Username attributes: email (case insensitive)
    - MFA: optional
    - Account recovery: verified_email (primary), verified_phone (secondary)
    - Advanced security mode: ENFORCED
    - Custom attributes schema: email, phone_number, given_name, family_name
  - **Cognito App Client** (for mobile/web apps)
    - Auth flows: USER_SRP_AUTH, REFRESH_TOKEN_AUTH, CUSTOM_AUTH
    - Token validity (access, ID, refresh)
    - No client secret (public client for mobile)
  - **Cognito Identity Pool** (for AWS resource access from client)
  - **Post-Confirmation Lambda Trigger** → link to existing `cognito-post-confirmation` Lambda in `src/lambdas/`
- [ ] **4.2** Export: User Pool ID, User Pool ARN, App Client ID, Identity Pool ID
- [ ] **4.3** Add Cognito Authorizer to existing HTTP API Gateway in ApiStack
- [ ] **4.4** Update `environment.ts`:
  ```typescript
  cognito: {
    mfaConfiguration: 'OFF' | 'OPTIONAL' | 'ON';
    advancedSecurity: 'OFF' | 'AUDIT' | 'ENFORCED';
  };
  ```

---

### Phase 5: Add SecretsStack
**Estimated effort:** 1-2 hours
**File:** `infrastructure/lib/secrets-stack.ts` *(NEW)*

- [ ] **5.1** Create `SecretsStack` class with:
  - **KMS Key** for secrets encryption (with key rotation, appropriate key policy)
  - **FCM Server Key** secret (`{app}/{env}/push-notifications/fcm-server-key`)
  - **APNs Credentials** secret (`{app}/{env}/push-notifications/apns-credentials`)
  - **Zoom SDK Credentials** secret (`{app}/{env}/video-calls/zoom-sdk-credentials`)
  - **API Keys** secret (`{app}/{env}/api-keys/third-party`) — Razorpay, Twilio, SendGrid
  - **Resource policies** for each secret (principal tag-based access)
  - **Secret rotation role** (prod only)
- [ ] **5.2** Export: KMS key ID/ARN, all secret ARNs, all secret names
- [ ] **5.3** Note: Keep existing DB and JWT secrets in `DatabaseStack` / `ApiStack` — no duplication needed

> [!TIP]
> Secrets are created with **placeholder values**. After first deployment, use the AWS console or CLI to populate actual values:
> ```bash
> aws secretsmanager put-secret-value \
>   --secret-id "telehealth/dev/push-notifications/fcm-server-key" \
>   --secret-string '{"serverKey":"REAL_KEY","senderId":"REAL_ID","projectId":"REAL_PROJECT"}'
> ```

---

### Phase 6: Add ChatStack
**Estimated effort:** 2-3 hours
**File:** `infrastructure/lib/chat-stack.ts` *(NEW)*

- [ ] **6.1** Create `ChatStack` class with:
  - **Chat Handler Lambda** (`{env}-chat-handler`)
    - Runtime: Node.js 20.x
    - Code from `src/lambdas/chat-handler/dist/`
    - Environment: MESSAGES_TABLE, CONVERSATIONS_TABLE, APPSYNC_API_ID, LOG_LEVEL
    - Dead Letter Queue (SQS, 14-day retention, KMS encrypted)
    - Memory: 512 (prod), 256 (dev)
  - **Lambda Permission** for AppSync Event API invoke
  - **Lambda Alias** (`live`) for blue-green deployments
  - **CloudWatch Alarms**: error, duration, throttle, concurrent executions
  - **Log Metric Filters**: message processing success/error, DynamoDB write errors
  - **DLQ Alarm** for depth monitoring
- [ ] **6.2** Accept props: DynamoDB table names/ARNs from DynamoDBStack, KMS key ARN from SecretsStack
- [ ] **6.3** Create dedicated IAM role for chat handler with least-privilege:
  - DynamoDB: PutItem, GetItem, Query, UpdateItem on messages + conversations tables
  - AppSync: EventPublish
  - SQS: SendMessage to DLQ
  - CloudWatch Logs: basic execution
- [ ] **6.4** Add `appSyncApiId` to `environment.ts` config (passed as context or parameter)

---

### Phase 7: Add PushNotificationsStack
**Estimated effort:** 2-3 hours
**File:** `infrastructure/lib/push-notifications-stack.ts` *(NEW)*

- [ ] **7.1** Create `PushNotificationsStack` class with:
  - **Notification Handler Lambda** (`{env}-notification-handler`)
    - Env: DeviceTokensTableName, UserEndpointsTableName, EndUserMessagingAppId, FCMServerKeySecretArn, APNsCredentialsSecretArn
    - DLQ (SQS), CloudWatch alarms
  - **Token Manager Lambda** (`{env}-token-manager`)
    - Env: DeviceTokensTableName, UserEndpointsTableName, EndUserMessagingAppId
    - DLQ (SQS), CloudWatch alarms
  - **Dedicated IAM Roles** (least-privilege per Lambda):
    - Notification handler: DynamoDB (query/get/update user-endpoints), Pinpoint (SendMessages, Get/Update Endpoint), Secrets Manager (FCM + APNs), KMS decrypt, CloudWatch PutMetricData
    - Token manager: DynamoDB (CRUD device-tokens + user-endpoints), Pinpoint (endpoint management), CloudWatch PutMetricData
- [ ] **7.2** Accept props: DynamoDB table ARNs, secret ARNs, KMS key ARN
- [ ] **7.3** Add `endUserMessagingAppId` to `environment.ts` config
- [ ] **7.4** (Optional) Create REST API Gateway for token registration/unregistration endpoints

---

### Phase 8: Update Environment Config
**Estimated effort:** 1-2 hours
**File:** `infrastructure/config/environment.ts`

- [ ] **8.1** Add new config sections:
  ```typescript
  export interface EnvironmentConfig {
    // ... existing fields ...
    
    // Cognito (NEW)
    cognito: {
      mfaConfiguration: 'OFF' | 'OPTIONAL' | 'ON';
      advancedSecurity: 'OFF' | 'AUDIT' | 'ENFORCED';
    };
    
    // External service IDs (NEW — passed via context or SSM)
    externalServices: {
      appSyncApiId?: string;       // Created manually or via separate stack
      cognitoUserPoolId?: string;  // If importing existing pool
      endUserMessagingAppId?: string;
    };
    
    // S3 enhanced (NEW)
    s3: {
      fileUploadBucketName?: string;
      fileUploadBucketArn?: string;
      attachmentsBucketName?: string; // auto-derived if not set
    };
    
    // Push notifications (NEW)
    pushNotifications: {
      fcmSecretName: string;
      apnsSecretName: string;
    };
  }
  ```
- [ ] **8.2** Add environment-specific overrides for all new fields (dev, staging, prod)
- [ ] **8.3** Add config validation function to fail fast on missing required values

---

### Phase 9: Update Entrypoint & Stack Wiring
**Estimated effort:** 1-2 hours
**File:** [bin/telehealth.ts](file:///Users/prabuv/MentalHealthProject/backend-initial/infrastructure/bin/telehealth.ts)

- [ ] **9.1** Update entrypoint to instantiate all stacks with correct dependency order:

```typescript
// Phase 1: Foundation (no dependencies)
const databaseStack = new DatabaseStack(app, `${prefix}-database`, { ... });
const dynamodbStack = new DynamoDBStack(app, `${prefix}-dynamodb`, { ... });
const storageStack = new StorageStack(app, `${prefix}-storage`, { ... });
const secretsStack = new SecretsStack(app, `${prefix}-secrets`, { ... });
const authStack = new AuthStack(app, `${prefix}-auth`, { ... });

// Phase 2: Services (depend on foundation)
const apiStack = new ApiStack(app, `${prefix}-api`, {
  databaseStack, storageStack, secretsStack, authStack, ...
});
const chatStack = new ChatStack(app, `${prefix}-chat`, {
  dynamodbStack, secretsStack, ...
});
const pushStack = new PushNotificationsStack(app, `${prefix}-push`, {
  dynamodbStack, secretsStack, ...
});

// Phase 3: Observability (depends on services)
const monitoringStack = new MonitoringStack(app, `${prefix}-monitoring`, {
  apiStack, chatStack, pushStack, ...
});

// Dependencies
apiStack.addDependency(databaseStack);
apiStack.addDependency(storageStack);
apiStack.addDependency(secretsStack);
chatStack.addDependency(dynamodbStack);
pushStack.addDependency(dynamodbStack);
pushStack.addDependency(secretsStack);
monitoringStack.addDependency(apiStack);
monitoringStack.addDependency(chatStack);
monitoringStack.addDependency(pushStack);
```

- [ ] **9.2** Apply common tags to all new stacks
- [ ] **9.3** Add all stack names to deploy commands in `package.json`:
  ```json
  "deploy:dev": "npm run build && cdk deploy telehealth-dev-database telehealth-dev-dynamodb telehealth-dev-storage telehealth-dev-secrets telehealth-dev-auth telehealth-dev-api telehealth-dev-chat telehealth-dev-push telehealth-dev-monitoring --context environment=dev --require-approval never"
  ```

---

### Phase 10: Update MonitoringStack
**Estimated effort:** 1-2 hours
**File:** [monitoring-stack.ts](file:///Users/prabuv/MentalHealthProject/backend-initial/infrastructure/lib/monitoring-stack.ts)

- [ ] **10.1** Add community-app Lambda functions to alarm list:
  ```typescript
  { name: 'ChatHandler', baseName: 'chat-handler' },
  { name: 'NotificationHandler', baseName: 'notification-handler' },
  { name: 'TokenManager', baseName: 'token-manager' },
  ```
- [ ] **10.2** Add DynamoDB widgets to dashboard:
  - Read/Write capacity consumption per table
  - Throttled requests
  - System errors
- [ ] **10.3** Add SQS DLQ depth alarms
- [ ] **10.4** Add Cognito user pool sign-in metrics (optional)

---

### Phase 11: Update build-all.sh & CI/CD
**Estimated effort:** 1-2 hours

- [ ] **11.1** Update [build-all.sh](file:///Users/prabuv/MentalHealthProject/backend-initial/scripts/build-all.sh) to build new Lambda functions:
  ```bash
  # Add new community-app lambdas
  build_lambda "chat-handler"
  build_lambda "push-notifications"
  build_lambda "token-manager"
  # build_lambda "video-call-handler"  # disabled for now
  ```
- [ ] **11.2** Update [deploy.yml](file:///Users/prabuv/MentalHealthProject/backend-initial/.github/workflows/deploy.yml):
  - Add new stack names to `cdk deploy` commands
  - Add DynamoDB table creation verification step
  - Add Cognito output capture
- [ ] **11.3** Create a `setup-new-account.sh` bootstrap script:
  ```bash
  #!/bin/bash
  # One-time setup for a new AWS account
  # 1. CDK bootstrap
  npx cdk bootstrap aws://$ACCOUNT_ID/$REGION
  # 2. Deploy all stacks
  npm run deploy:dev
  # 3. Populate secrets with placeholder values
  ./scripts/setup-secrets.sh
  # 4. Run DB migrations
  # (triggered automatically via DbMigratorTrigger)
  # 5. Seed initial data (optional)
  # npx ts-node scripts/seed-therapist-data.ts
  ```

---

### Phase 12: AWS Backup (Production)
**Estimated effort:** 1 hour
**File:** `infrastructure/lib/backup-stack.ts` *(NEW, optional)*

- [ ] **12.1** Create `BackupStack` (production only) with:
  - Backup vault with KMS encryption
  - Backup plan: daily at 05:00 UTC, 30-day retention, 7-day cold storage transition
  - Backup selection: all 6 DynamoDB tables + RDS
  - IAM role for AWS Backup
- [ ] **12.2** Only instantiate when `environment === 'prod'`

---

### Phase 13: Testing & Validation
**Estimated effort:** 2-3 hours

- [ ] **13.1** Run `cdk synth --context environment=dev` — verify no errors
- [ ] **13.2** Run `cdk diff --context environment=dev` — review changes vs deployed state
- [ ] **13.3** Deploy to dev environment and verify:
  - All DynamoDB tables created with correct schemas
  - All S3 buckets created with correct policies
  - Cognito User Pool accessible
  - All secrets created (with placeholders)
  - Chat handler Lambda invokable
  - Push notification handler Lambda invokable
  - Existing 16 Lambdas still working
  - All CloudWatch alarms and dashboard widgets present
- [ ] **13.4** Run API health checks (`scripts/health-check.sh`)
- [ ] **13.5** Test account portability:
  - Configure `CDK_DEFAULT_ACCOUNT` and `CDK_DEFAULT_REGION` to a new account
  - Run `cdk bootstrap` + `cdk deploy` — verify clean deployment
- [ ] **13.6** Destroy and recreate in the new account to validate full lifecycle

---

## 5. Account Portability Checklist

> [!IMPORTANT]
> These items ensure the CDK can be deployed to **any** AWS account seamlessly.

| # | Requirement | Status |
|---|-------------|--------|
| 1 | **No hardcoded account IDs** — use `this.account` / `cdk.Aws.ACCOUNT_ID` | ⬜ Verify |
| 2 | **No hardcoded region** — use `this.region` / config | ⬜ Verify |
| 3 | **No hardcoded VPC/subnet IDs** — all created by CDK | ✅ Already done |
| 4 | **No hardcoded ARNs** — construct dynamically | ⬜ Verify |
| 5 | **CDK bootstrap** before first deploy | ⬜ Document |
| 6 | **Prisma Layer uploaded** to target account (`arn:aws:lambda:{region}:{account}:layer:prisma-engine-layer:2`) — use `lambda.Code.fromAsset()` instead of hardcoded ARN | 🔴 **Must fix** |
| 7 | **SES domain verified** in target account (`noreply@mindhelpbyus.com`) | ⬜ Manual step |
| 8 | **Cognito User Pool created** by CDK (not manually) | ⬜ Phase 4 |
| 9 | **AppSync Event API** — either create via CDK or pass ID as context | ⬜ Phase 6 |
| 10 | **Pinpoint/End User Messaging App** — create via CDK or pass ID as context | ⬜ Phase 7 |
| 11 | **Secrets** populated with real values after deployment | ⬜ Manual step |
| 12 | **DNS / Route 53** — configure domain in new account | ⬜ Manual step |
| 13 | **GitHub Actions** — update `AWS_DEPLOY_ROLE_ARN` secret for new account | ⬜ Manual step |
| 14 | **Database migrations** — auto-run via DbMigrator trigger | ✅ Already done |
| 15 | **Seed data** — run seed scripts after migration | ⬜ Manual step |

### Critical Fix: Prisma Lambda Layer

The current CDK **hardcodes** the Prisma layer ARN:
```typescript
// ❌ CURRENT — breaks on new account
const prismaLayer = lambda.LayerVersion.fromLayerVersionArn(
  this, 'PrismaEngineLayer',
  `arn:aws:lambda:${this.region}:${this.account}:layer:prisma-engine-layer:2`,
);
```

**Fix:** Publish the layer as part of CDK deployment:
```typescript
// ✅ PORTABLE — layer created in-stack
const prismaLayer = new lambda.LayerVersion(this, 'PrismaEngineLayer', {
  layerVersionName: `prisma-engine-layer-${environment}`,
  code: lambda.Code.fromAsset('../layers/prisma-engine'),
  compatibleRuntimes: [lambda.Runtime.NODEJS_18_X],
  description: 'Prisma query engine for Amazon Linux',
});
```

This requires ensuring `layers/prisma-engine/` contains the correct `nodejs/node_modules/.prisma/client/libquery_engine-rhel-openssl-1.0.x.so.node` binary.

---

## 6. Deployment Runbook

### First-Time Deployment to a New Account

```bash
# 1. Configure AWS credentials for the target account
export AWS_PROFILE=new-account   # or use access keys
export CDK_DEFAULT_ACCOUNT=123456789012
export CDK_DEFAULT_REGION=us-east-1

# 2. Bootstrap CDK in the new account
cd infrastructure
npx cdk bootstrap aws://123456789012/us-east-1

# 3. Build all Lambda functions
cd ..
./scripts/build-all.sh

# 4. Deploy all stacks (dev environment)
cd infrastructure
npm run build
npx cdk deploy --all --context environment=dev --require-approval never

# 5. Populate secrets with real values
../scripts/setup-secrets.sh --env dev

# 6. Verify SES domain (manual — in AWS Console)
# Navigate to SES → Verified identities → Add domain → mindhelpbyus.com

# 7. Configure AppSync Event API (if not CDK-managed)
# Set context: --context appSyncApiId=<ID>

# 8. Seed initial data
npx ts-node ../scripts/seed-therapist-data.ts

# 9. Verify deployment
../scripts/health-check.sh
```

### Routine Deployment (CI/CD)

```bash
# Already handled by .github/workflows/deploy.yml
# Push to main → builds → deploys to dev
# Tag v* → deploys to staging
# Manual dispatch → deploys to prod
```

### Destroy (for dev/testing only)

```bash
cd infrastructure
npx cdk destroy --all --context environment=dev --force
```

---

## Final File Structure

```
backend-initial/infrastructure/
├── bin/
│   └── telehealth.ts                    # Entrypoint — instantiates all stacks
├── config/
│   └── environment.ts                   # Multi-env config (ENHANCED)
├── lib/
│   ├── database-stack.ts                # RDS, Proxy, VPC (EXISTING)
│   ├── api-stack.ts                     # 16+ Lambdas, HTTP API GW (EXISTING)
│   ├── monitoring-stack.ts              # Alarms, dashboard (ENHANCED)
│   ├── dynamodb-stack.ts                # 6 DynamoDB tables (NEW)
│   ├── storage-stack.ts                 # S3 buckets (NEW)
│   ├── auth-stack.ts                    # Cognito (NEW)
│   ├── secrets-stack.ts                 # KMS + Secrets Manager (NEW)
│   ├── chat-stack.ts                    # Chat handler + AppSync (NEW)
│   ├── push-notifications-stack.ts      # Push notif + Token mgr (NEW)
│   └── backup-stack.ts                  # AWS Backup — prod only (NEW)
├── cdk.json
├── package.json
└── tsconfig.json
```

---

> [!CAUTION]
> **Do NOT attempt to deploy all phases at once on the first try.** Deploy incrementally:
> 1. Phase 2 (DynamoDB) → verify
> 2. Phase 3 (S3) → verify
> 3. Phase 4 (Auth) → verify
> 4. Phase 5 (Secrets) → verify
> 5. Phase 6-7 (Chat + Push) → verify
> 6. Phase 8-10 (Config + Wiring + Monitoring) → verify
> 7. Phase 11-13 (CI/CD + Testing) → final validation

> [!NOTE]
> **Total estimated effort:** 15-25 hours across all phases. Each phase is independently deployable and testable.
