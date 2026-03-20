#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { DatabaseStack } from '../lib/database-stack';
import { PrismaLayerStack } from '../lib/prisma-layer-stack';
import { AuthStack } from '../lib/auth-stack';
import { ApiStack } from '../lib/api-stack';
import { CommunityStack } from '../lib/community-stack';
import { MonitoringStack } from '../lib/monitoring-stack';
import { BootstrapStack } from '../lib/bootstrap-stack';
import { getEnvironmentConfig, validateConfig } from '../config/environment';

const app = new cdk.App();

// Get environment from context or default to 'dev'
const environment = app.node.tryGetContext('environment') || process.env.ENVIRONMENT || 'dev';
const config = getEnvironmentConfig(environment);

// Validate config immediately — fail at synth time not mid-deployment
validateConfig(environment, config);

// Create environment object for CDK
const env: cdk.Environment = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION || config.region,
};

// Create stack name prefix
const stackPrefix = `telehealth-${environment}`;

// ─────────────────────────────────────────────────────────────────────────────
// Tier 0: Account Bootstrap
// Run this ONCE per new AWS account with local admin credentials.
// After this stack is deployed, GitHub Actions can deploy everything else.
// ─────────────────────────────────────────────────────────────────────────────
const bootstrapStack = new BootstrapStack(app, `${stackPrefix}-bootstrap`, {
  env,
  environment,
  config,
  description: `Telehealth Bootstrap Stack - ${environment.toUpperCase()} (GitHub OIDC + Route53)`,
});

// ─────────────────────────────────────────────────────────────────────────────
// Tier 1: Foundation stacks (no inter-stack dependencies, deploy in parallel)
// ─────────────────────────────────────────────────────────────────────────────

// Database: VPC + RDS + RDS Proxy + credentials secret
const databaseStack = new DatabaseStack(app, `${stackPrefix}-database`, {
  env,
  environment,
  config,
  description: `Telehealth Database Stack - ${environment.toUpperCase()} environment`,
});

// Prisma Layer: builds and uploads the Prisma query engine as a CDK asset.
// Eliminates the hardcoded layer ARN that broke new-account deployments.
const prismaLayerStack = new PrismaLayerStack(app, `${stackPrefix}-prisma-layer`, {
  env,
  environment,
  config,
  description: `Telehealth Prisma Engine Lambda Layer - ${environment.toUpperCase()}`,
});

// Auth: Cognito User Pool + App Client + post-confirmation Lambda trigger.
// Fully managed — no manual User Pool creation needed on account migration.
const authStack = new AuthStack(app, `${stackPrefix}-auth`, {
  env,
  environment,
  config,
  description: `Telehealth Auth Stack - ${environment.toUpperCase()} (Cognito User Pool)`,
});

// ─────────────────────────────────────────────────────────────────────────────
// Tier 2: Service stacks (depend on Tier 1)
// ─────────────────────────────────────────────────────────────────────────────

// API: all 16+ Lambda functions + HTTP API Gateway with Cognito JWT authorizer.
// Receives prismaLayer from PrismaLayerStack (not hardcoded ARN) and authStack.
const apiStack = new ApiStack(app, `${stackPrefix}-api`, {
  env,
  environment,
  config,
  databaseStack,
  prismaLayerStack,
  authStack,
  // Pass the CDK-owned HostedZone directly — avoids fromLookup() which
  // requires AWS API calls at synth time and breaks local/CI synth.
  hostedZone: bootstrapStack.hostedZone,
  description: `Telehealth API Stack - ${environment.toUpperCase()} environment`,
});

// Community: DynamoDB + S3 + SQS DLQs + chat/push/token Lambdas + KMS + secrets + AppSync Events API
// + Pinpoint (analytics/push) + Cognito Identity Pool (S3/Pinpoint/AppSync credentials)
const communityStack = new CommunityStack(app, `${stackPrefix}-community`, {
  env,
  environment,
  config,
  httpApiId: apiStack.httpApi.httpApiId,
  userPoolId: authStack.userPoolId,
  userPoolProviderName: authStack.userPool.userPoolProviderName,
  userPoolClientId: authStack.appClientId,
  description: `Telehealth Community Stack - ${environment.toUpperCase()} environment`,
});

// ─────────────────────────────────────────────────────────────────────────────
// Tier 3: Observability (depends on all Tier 2 stacks)
// ─────────────────────────────────────────────────────────────────────────────
const monitoringStack = new MonitoringStack(app, `${stackPrefix}-monitoring`, {
  env,
  environment,
  config,
  httpApiId: apiStack.httpApi.httpApiId,
  community: {
    chatHandlerName: communityStack.chatHandlerFn.functionName,
    notificationHandlerName: communityStack.notificationHandlerFn.functionName,
    tokenManagerName: communityStack.tokenManagerFn.functionName,
    chatDlqUrl: communityStack.chatHandlerDlq.queueUrl,
    notificationDlqUrl: communityStack.notificationHandlerDlq.queueUrl,
    tokenManagerDlqUrl: communityStack.tokenManagerDlq.queueUrl,
  },
  description: `Telehealth Monitoring Stack - ${environment.toUpperCase()} environment`,
});

// ─────────────────────────────────────────────────────────────────────────────
// Explicit dependency declarations (enforce CloudFormation deployment order)
// ─────────────────────────────────────────────────────────────────────────────

// Tier 2 depends on Tier 1 (and ApiStack depends on BootstrapStack for the HostedZone)
apiStack.addDependency(bootstrapStack);
apiStack.addDependency(databaseStack);
apiStack.addDependency(prismaLayerStack);
apiStack.addDependency(authStack);
authStack.addDependency(prismaLayerStack); // auth Lambda shares runtime

communityStack.addDependency(apiStack);    // needs httpApiId from apiStack

// Tier 3 depends on all Tier 2
monitoringStack.addDependency(apiStack);
monitoringStack.addDependency(communityStack);

// ─────────────────────────────────────────────────────────────────────────────
// Common tags applied to every stack
// ─────────────────────────────────────────────────────────────────────────────
const allStacks = [
  bootstrapStack, databaseStack, prismaLayerStack,
  authStack, apiStack, communityStack, monitoringStack,
];

const commonTags: Record<string, string> = {
  Project: 'Telehealth',
  Environment: environment,
  ManagedBy: 'CDK',
  Owner: 'TelehealthTeam',
};

allStacks.forEach(stack => {
  Object.entries(commonTags).forEach(([key, value]) => {
    cdk.Tags.of(stack).add(key, value);
  });
});

app.synth();