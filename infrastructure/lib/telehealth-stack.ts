import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { DatabaseStack } from './database-stack';
import { ApiStack } from './api-stack';
import { CommunityStack } from './community-stack';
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
  public readonly communityStack: CommunityStack;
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

    // Create community stack (depends on API)
    this.communityStack = new CommunityStack(this, 'Community', {
      environment,
      config,
      httpApiId: this.apiStack.httpApi.httpApiId,
    });

    // Create monitoring stack (depends on API + community)
    this.monitoringStack = new MonitoringStack(this, 'Monitoring', {
      environment,
      config,
      httpApiId: this.apiStack.httpApi.httpApiId,
      community: {
        chatHandlerName: this.communityStack.chatHandlerFn.functionName,
        notificationHandlerName: this.communityStack.notificationHandlerFn.functionName,
        tokenManagerName: this.communityStack.tokenManagerFn.functionName,
        chatDlqUrl: this.communityStack.chatHandlerDlq.queueUrl,
        notificationDlqUrl: this.communityStack.notificationHandlerDlq.queueUrl,
        tokenManagerDlqUrl: this.communityStack.tokenManagerDlq.queueUrl,
      },
    });

    // Add dependencies
    this.apiStack.addDependency(this.databaseStack);
    this.communityStack.addDependency(this.apiStack);
    this.monitoringStack.addDependency(this.apiStack);
    this.monitoringStack.addDependency(this.communityStack);
  }
}