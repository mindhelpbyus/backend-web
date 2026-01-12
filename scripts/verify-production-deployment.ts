#!/usr/bin/env node

/**
 * Production Deployment Verification Script
 * Verifies all aspects of the Prisma migration deployment
 * 
 * Usage:
 *   npx ts-node scripts/verify-production-deployment.ts [--phase pre|post|all]
 */

import { execSync } from 'child_process';

interface VerificationResult {
  name: string;
  status: 'PASS' | 'FAIL' | 'WARN';
  message: string;
  details?: string;
}

class DeploymentVerifier {
  private results: VerificationResult[] = [];
  private region: string;

  constructor(region: string = process.env.AWS_REGION || 'us-east-1') {
    this.region = region;
  }

  /**
   * Run AWS CLI command and return output
   */
  private runCommand(command: string): string {
    try {
      return execSync(command, { encoding: 'utf-8' }).trim();
    } catch (error) {
      throw new Error(`Command failed: ${command}`);
    }
  }

  /**
   * Add verification result
   */
  private addResult(result: VerificationResult): void {
    this.results.push(result);
  }

  /**
   * Verify RDS instance
   */
  async verifyRDSInstance(): Promise<void> {
    try {
      const output = this.runCommand(
        `aws rds describe-db-instances --db-instance-identifier bedrockhealth-prod --region ${this.region}`
      );
      const instance = JSON.parse(output).DBInstances[0];

      if (instance.DBInstanceStatus === 'available') {
        this.addResult({
          name: 'RDS Instance Status',
          status: 'PASS',
          message: 'RDS instance is available',
          details: `Instance: ${instance.DBInstanceIdentifier}, Engine: ${instance.Engine}, Status: ${instance.DBInstanceStatus}`,
        });
      } else {
        this.addResult({
          name: 'RDS Instance Status',
          status: 'FAIL',
          message: `RDS instance status is ${instance.DBInstanceStatus}`,
          details: `Expected: available, Got: ${instance.DBInstanceStatus}`,
        });
      }
    } catch (error) {
      this.addResult({
        name: 'RDS Instance Status',
        status: 'FAIL',
        message: 'Failed to verify RDS instance',
        details: String(error),
      });
    }
  }

  /**
   * Verify RDS Proxy
   */
  async verifyRDSProxy(): Promise<void> {
    try {
      const output = this.runCommand(
        `aws rds-proxy describe-db-proxies --db-proxy-name bedrockhealth-proxy --region ${this.region}`
      );
      const proxy = JSON.parse(output).DBProxies[0];

      if (proxy.Status === 'available') {
        this.addResult({
          name: 'RDS Proxy Status',
          status: 'PASS',
          message: 'RDS Proxy is available',
          details: `Proxy: ${proxy.DBProxyName}, Status: ${proxy.Status}`,
        });
      } else {
        this.addResult({
          name: 'RDS Proxy Status',
          status: 'FAIL',
          message: `RDS Proxy status is ${proxy.Status}`,
          details: `Expected: available, Got: ${proxy.Status}`,
        });
      }
    } catch (error) {
      this.addResult({
        name: 'RDS Proxy Status',
        status: 'FAIL',
        message: 'Failed to verify RDS Proxy',
        details: String(error),
      });
    }
  }

  /**
   * Verify Lambda functions
   */
  async verifyLambdaFunctions(): Promise<void> {
    const functions = [
      'therapist-profile',
      'therapist-extended-profile',
      'therapist-services',
      'therapist-availability',
      'clients',
      'appointments',
      'clinical-notes',
    ];

    for (const func of functions) {
      try {
        const output = this.runCommand(
          `aws lambda get-function --function-name ${func} --region ${this.region}`
        );
        const lambda = JSON.parse(output);

        if (lambda.Configuration.State === 'Active') {
          this.addResult({
            name: `Lambda Function: ${func}`,
            status: 'PASS',
            message: `Lambda function ${func} is active`,
            details: `Runtime: ${lambda.Configuration.Runtime}, Handler: ${lambda.Configuration.Handler}`,
          });
        } else {
          this.addResult({
            name: `Lambda Function: ${func}`,
            status: 'FAIL',
            message: `Lambda function ${func} is not active`,
            details: `State: ${lambda.Configuration.State}`,
          });
        }
      } catch (error) {
        this.addResult({
          name: `Lambda Function: ${func}`,
          status: 'FAIL',
          message: `Failed to verify Lambda function ${func}`,
          details: String(error),
        });
      }
    }
  }

  /**
   * Verify CloudWatch dashboards
   */
  async verifyCloudWatchDashboards(): Promise<void> {
    try {
      const output = this.runCommand(
        `aws cloudwatch describe-dashboards --dashboard-name-prefix BedrockHealth --region ${this.region}`
      );
      const dashboards = JSON.parse(output).DashboardEntries;

      if (dashboards.length > 0) {
        this.addResult({
          name: 'CloudWatch Dashboards',
          status: 'PASS',
          message: `Found ${dashboards.length} CloudWatch dashboard(s)`,
          details: dashboards.map((d: any) => d.DashboardName).join(', '),
        });
      } else {
        this.addResult({
          name: 'CloudWatch Dashboards',
          status: 'WARN',
          message: 'No CloudWatch dashboards found',
          details: 'Run setup-production-monitoring.ts to create dashboards',
        });
      }
    } catch (error) {
      this.addResult({
        name: 'CloudWatch Dashboards',
        status: 'FAIL',
        message: 'Failed to verify CloudWatch dashboards',
        details: String(error),
      });
    }
  }

  /**
   * Verify CloudWatch alarms
   */
  async verifyCloudWatchAlarms(): Promise<void> {
    try {
      const output = this.runCommand(
        `aws cloudwatch describe-alarms --alarm-name-prefix BedrockHealth-Production --region ${this.region}`
      );
      const alarms = JSON.parse(output).MetricAlarms;

      if (alarms.length > 0) {
        const okCount = alarms.filter((a: any) => a.StateValue === 'OK').length;
        const alarmCount = alarms.filter((a: any) => a.StateValue === 'ALARM').length;

        this.addResult({
          name: 'CloudWatch Alarms',
          status: alarmCount === 0 ? 'PASS' : 'WARN',
          message: `Found ${alarms.length} alarm(s): ${okCount} OK, ${alarmCount} ALARM`,
          details: alarms.map((a: any) => `${a.AlarmName}: ${a.StateValue}`).join(', '),
        });
      } else {
        this.addResult({
          name: 'CloudWatch Alarms',
          status: 'WARN',
          message: 'No CloudWatch alarms found',
          details: 'Run setup-production-monitoring.ts to create alarms',
        });
      }
    } catch (error) {
      this.addResult({
        name: 'CloudWatch Alarms',
        status: 'FAIL',
        message: 'Failed to verify CloudWatch alarms',
        details: String(error),
      });
    }
  }

  /**
   * Verify Secrets Manager
   */
  async verifySecretsManager(): Promise<void> {
    try {
      const output = this.runCommand(
        `aws secretsmanager describe-secret --secret-id bedrockhealth/prod/database --region ${this.region}`
      );
      const secret = JSON.parse(output);

      this.addResult({
        name: 'Secrets Manager',
        status: 'PASS',
        message: 'Database credentials stored in Secrets Manager',
        details: `Secret: ${secret.Name}, Last Updated: ${secret.LastChangedDate}`,
      });
    } catch (error) {
      this.addResult({
        name: 'Secrets Manager',
        status: 'FAIL',
        message: 'Failed to verify Secrets Manager',
        details: String(error),
      });
    }
  }

  /**
   * Verify API Gateway
   */
  async verifyAPIGateway(): Promise<void> {
    try {
      const output = this.runCommand(
        `aws apigateway get-rest-apis --region ${this.region}`
      );
      const apis = JSON.parse(output).items;

      const bedrockApi = apis.find((a: any) => a.name.includes('bedrockhealth'));
      if (bedrockApi) {
        this.addResult({
          name: 'API Gateway',
          status: 'PASS',
          message: 'API Gateway found',
          details: `API: ${bedrockApi.name}, ID: ${bedrockApi.id}`,
        });
      } else {
        this.addResult({
          name: 'API Gateway',
          status: 'FAIL',
          message: 'BedrockHealth API Gateway not found',
          details: `Found ${apis.length} API(s)`,
        });
      }
    } catch (error) {
      this.addResult({
        name: 'API Gateway',
        status: 'FAIL',
        message: 'Failed to verify API Gateway',
        details: String(error),
      });
    }
  }

  /**
   * Verify VPC and Security Groups
   */
  async verifyVPCConfiguration(): Promise<void> {
    try {
      const output = this.runCommand(
        `aws ec2 describe-security-groups --filters Name=group-name,Values=bedrockhealth-* --region ${this.region}`
      );
      const sgs = JSON.parse(output).SecurityGroups;

      if (sgs.length > 0) {
        this.addResult({
          name: 'VPC Security Groups',
          status: 'PASS',
          message: `Found ${sgs.length} security group(s)`,
          details: sgs.map((sg: any) => `${sg.GroupName} (${sg.GroupId})`).join(', '),
        });
      } else {
        this.addResult({
          name: 'VPC Security Groups',
          status: 'FAIL',
          message: 'No BedrockHealth security groups found',
        });
      }
    } catch (error) {
      this.addResult({
        name: 'VPC Security Groups',
        status: 'FAIL',
        message: 'Failed to verify VPC configuration',
        details: String(error),
      });
    }
  }

  /**
   * Run pre-deployment verification
   */
  async verifyPreDeployment(): Promise<void> {
    console.log('\n=== Pre-Deployment Verification ===\n');

    await this.verifyRDSInstance();
    await this.verifyRDSProxy();
    await this.verifyLambdaFunctions();
    await this.verifyCloudWatchDashboards();
    await this.verifyCloudWatchAlarms();
    await this.verifySecretsManager();
    await this.verifyAPIGateway();
    await this.verifyVPCConfiguration();
  }

  /**
   * Run post-deployment verification
   */
  async verifyPostDeployment(): Promise<void> {
    console.log('\n=== Post-Deployment Verification ===\n');

    // All checks are the same for post-deployment
    await this.verifyRDSInstance();
    await this.verifyRDSProxy();
    await this.verifyLambdaFunctions();
    await this.verifyCloudWatchDashboards();
    await this.verifyCloudWatchAlarms();
    await this.verifySecretsManager();
    await this.verifyAPIGateway();
    await this.verifyVPCConfiguration();
  }

  /**
   * Print verification results
   */
  printResults(): void {
    console.log('\n=== Verification Results ===\n');

    const passed = this.results.filter((r) => r.status === 'PASS').length;
    const failed = this.results.filter((r) => r.status === 'FAIL').length;
    const warned = this.results.filter((r) => r.status === 'WARN').length;

    for (const result of this.results) {
      const icon =
        result.status === 'PASS'
          ? '✓'
          : result.status === 'FAIL'
            ? '✗'
            : '⚠';
      console.log(`${icon} ${result.name}: ${result.message}`);
      if (result.details) {
        console.log(`  ${result.details}`);
      }
    }

    console.log(`\n=== Summary ===`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Warned: ${warned}`);
    console.log(`Total: ${this.results.length}`);

    if (failed > 0) {
      console.log('\n⚠ Deployment verification FAILED - Please fix issues before proceeding');
      process.exit(1);
    } else if (warned > 0) {
      console.log('\n⚠ Deployment verification completed with warnings');
      process.exit(0);
    } else {
      console.log('\n✓ Deployment verification PASSED');
      process.exit(0);
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  let phase = 'all';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--phase' && args[i + 1]) {
      phase = args[i + 1];
      i++;
    } else if (args[i] === '--help') {
      console.log(`
Production Deployment Verification Script

Usage:
  npx ts-node scripts/verify-production-deployment.ts [options]

Options:
  --phase <phase>   Verification phase: pre, post, or all (default: all)
  --help            Show this help message

Examples:
  npx ts-node scripts/verify-production-deployment.ts --phase pre
  npx ts-node scripts/verify-production-deployment.ts --phase post
      `);
      process.exit(0);
    }
  }

  const region = process.env.AWS_REGION || 'us-east-1';
  const verifier = new DeploymentVerifier(region);

  try {
    if (phase === 'pre' || phase === 'all') {
      await verifier.verifyPreDeployment();
    }

    if (phase === 'post' || phase === 'all') {
      await verifier.verifyPostDeployment();
    }

    verifier.printResults();
  } catch (error) {
    console.error('Verification failed:', error);
    process.exit(1);
  }
}

main();
