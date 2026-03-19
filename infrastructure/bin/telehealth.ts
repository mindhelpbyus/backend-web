#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { TelehealthStack } from '../lib/telehealth-stack';
import { DatabaseStack } from '../lib/database-stack';
import { ApiStack } from '../lib/api-stack';
import { CommunityStack } from '../lib/community-stack';
import { MonitoringStack } from '../lib/monitoring-stack';
import { getEnvironmentConfig } from '../config/environment';

const app = new cdk.App();

// Get environment from context or default to 'dev'
const environment = app.node.tryGetContext('environment') || process.env.ENVIRONMENT || 'dev';
const config = getEnvironmentConfig(environment);

// Create environment object for CDK
const env: cdk.Environment = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION || config.region,
};

// Create stack name prefix
const stackPrefix = `telehealth-${environment}`;

// Create database stack first (other stacks depend on it)
const databaseStack = new DatabaseStack(app, `${stackPrefix}-database`, {
  env,
  environment,
  config,
  description: `Telehealth Database Stack - ${environment.toUpperCase()} environment`,
});

// Create API stack (depends on database)
const apiStack = new ApiStack(app, `${stackPrefix}-api`, {
  env,
  environment,
  config,
  databaseStack,
  description: `Telehealth API Stack - ${environment.toUpperCase()} environment`,
});

// Create community stack (httpApiId passed as string — avoids circular dependency)
const communityStack = new CommunityStack(app, `${stackPrefix}-community`, {
  env,
  environment,
  config,
  httpApiId: apiStack.httpApi.httpApiId,
  description: `Telehealth Community Stack - ${environment.toUpperCase()} environment`,
});

// Create monitoring stack (depends on API stack + community stack)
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

// Explicit dependencies to enforce deployment order: database → api → community → monitoring
apiStack.addDependency(databaseStack);
communityStack.addDependency(apiStack);
monitoringStack.addDependency(apiStack);
monitoringStack.addDependency(communityStack);

// Add common tags to all stacks
const commonTags = {
  Project: 'Telehealth',
  Environment: environment,
  ManagedBy: 'CDK',
  Owner: 'TelehealthTeam',
};

Object.entries(commonTags).forEach(([key, value]) => {
  cdk.Tags.of(databaseStack).add(key, value);
  cdk.Tags.of(apiStack).add(key, value);
  cdk.Tags.of(communityStack).add(key, value);
  cdk.Tags.of(monitoringStack).add(key, value);
});

app.synth();