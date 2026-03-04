import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { DatabaseStack } from './database-stack';
import { ApiStack } from './api-stack';
import { MonitoringStack } from './monitoring-stack';
import { EnvironmentConfig } from '../config/environment';

export interface TelehealthStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
}

/**
 * Main Telehealth Stack that orchestrates all sub-stacks
 * This is kept for backward compatibility but the new approach uses separate stacks
 */
export class TelehealthStack extends cdk.Stack {
  public readonly databaseStack: DatabaseStack;
  public readonly apiStack: ApiStack;
  public readonly monitoringStack: MonitoringStack;

  constructor(scope: Construct, id: string, props: TelehealthStackProps) {
    super(scope, id, props);

    const { environment, config } = props;

    // Create database stack
    this.databaseStack = new DatabaseStack(this, 'Database', {
      environment,
      config,
    });

    // Create API stack (depends on database)
    this.apiStack = new ApiStack(this, 'Api', {
      environment,
      config,
      databaseStack: this.databaseStack,
    });

    // Create monitoring stack (depends on API)
    this.monitoringStack = new MonitoringStack(this, 'Monitoring', {
      environment,
      config,
      httpApiId: this.apiStack.httpApi.httpApiId,
    });

    // Add dependencies
    this.apiStack.addDependency(this.databaseStack);
    this.monitoringStack.addDependency(this.apiStack);
  }
}