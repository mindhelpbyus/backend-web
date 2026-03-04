#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { TelehealthStack } from '../lib/telehealth-stack';
import { DatabaseStack } from '../lib/database-stack';
import { ApiStack } from '../lib/api-stack';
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

// Create monitoring stack (depends on API stack)
const monitoringStack = new MonitoringStack(app, `${stackPrefix}-monitoring`, {
  env,
  environment,
  config,
  httpApiId: apiStack.httpApi.httpApiId,
  description: `Telehealth Monitoring Stack - ${environment.toUpperCase()} environment`,
});

// Explicit dependencies to enforce deployment order
apiStack.addDependency(databaseStack);
monitoringStack.addDependency(apiStack);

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
  cdk.Tags.of(monitoringStack).add(key, value);
});

app.synth();