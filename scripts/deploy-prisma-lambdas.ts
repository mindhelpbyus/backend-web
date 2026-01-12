#!/usr/bin/env node

/**
 * Deploy Prisma-enabled Lambda Functions
 * Deploys all updated Lambda functions for the Prisma migration
 * 
 * Usage:
 *   npx ts-node scripts/deploy-prisma-lambdas.ts [--function <name>] [--dry-run]
 */

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

interface LambdaFunction {
  name: string;
  path: string;
  handler: string;
  timeout: number;
  memorySize: number;
  environment?: Record<string, string>;
}

class LambdaDeployer {
  private region: string;
  private functions: LambdaFunction[] = [
    {
      name: 'therapist-profile',
      path: 'src/lambdas/doctor-profile',
      handler: 'dist/index.handler',
      timeout: 30,
      memorySize: 512,
    },
    {
      name: 'therapist-extended-profile',
      path: 'src/lambdas/doctor-profile',
      handler: 'dist/index.handler',
      timeout: 30,
      memorySize: 512,
    },
    {
      name: 'therapist-services',
      path: 'src/lambdas/consultation-services',
      handler: 'dist/index.handler',
      timeout: 30,
      memorySize: 512,
    },
    {
      name: 'therapist-availability',
      path: 'src/lambdas/doctor-availability',
      handler: 'dist/index.handler',
      timeout: 30,
      memorySize: 512,
    },
    {
      name: 'clients',
      path: 'src/lambdas/patients',
      handler: 'dist/index.handler',
      timeout: 30,
      memorySize: 512,
    },
    {
      name: 'appointments',
      path: 'src/lambdas/appointments',
      handler: 'dist/index.handler',
      timeout: 30,
      memorySize: 512,
    },
    {
      name: 'clinical-notes',
      path: 'src/lambdas/clinical-notes',
      handler: 'dist/index.handler',
      timeout: 30,
      memorySize: 512,
    },
  ];

  constructor(region: string = process.env.AWS_REGION || 'us-east-1') {
    this.region = region;
  }

  /**
   * Run shell command
   */
  private runCommand(command: string, cwd?: string): string {
    try {
      const options = cwd ? { cwd, encoding: 'utf-8' as const } : { encoding: 'utf-8' as const };
      return execSync(command, options).trim();
    } catch (error) {
      throw new Error(`Command failed: ${command}\n${error}`);
    }
  }

  /**
   * Build Lambda function
   */
  private buildFunction(func: LambdaFunction): void {
    console.log(`\n📦 Building ${func.name}...`);

    const funcPath = path.join(process.cwd(), func.path);

    if (!fs.existsSync(funcPath)) {
      throw new Error(`Function path not found: ${funcPath}`);
    }

    // Install dependencies
    console.log(`  Installing dependencies...`);
    this.runCommand('npm install', funcPath);

    // Build TypeScript
    console.log(`  Compiling TypeScript...`);
    this.runCommand('npm run build', funcPath);

    // Create deployment package
    console.log(`  Creating deployment package...`);
    const distPath = path.join(funcPath, 'dist');
    const zipPath = path.join(funcPath, `${func.name}.zip`);

    if (fs.existsSync(zipPath)) {
      fs.unlinkSync(zipPath);
    }

    this.runCommand(
      `cd ${distPath} && zip -r ../${func.name}.zip . && cd -`,
      funcPath
    );

    console.log(`  ✓ Build complete: ${zipPath}`);
  }

  /**
   * Deploy Lambda function
   */
  private deployFunction(func: LambdaFunction, dryRun: boolean = false): void {
    console.log(`\n🚀 Deploying ${func.name}...`);

    const funcPath = path.join(process.cwd(), func.path);
    const zipPath = path.join(funcPath, `${func.name}.zip`);

    if (!fs.existsSync(zipPath)) {
      throw new Error(`Deployment package not found: ${zipPath}`);
    }

    if (dryRun) {
      console.log(`  [DRY RUN] Would deploy ${func.name}`);
      console.log(`  Function: ${func.name}`);
      console.log(`  Handler: ${func.handler}`);
      console.log(`  Timeout: ${func.timeout}s`);
      console.log(`  Memory: ${func.memorySize}MB`);
      return;
    }

    try {
      // Check if function exists
      try {
        this.runCommand(
          `aws lambda get-function --function-name ${func.name} --region ${this.region}`
        );
        console.log(`  Updating existing function...`);

        // Update function code
        this.runCommand(
          `aws lambda update-function-code --function-name ${func.name} --zip-file fileb://${zipPath} --region ${this.region}`
        );

        // Update function configuration
        this.runCommand(
          `aws lambda update-function-configuration --function-name ${func.name} --handler ${func.handler} --timeout ${func.timeout} --memory-size ${func.memorySize} --region ${this.region}`
        );
      } catch {
        console.log(`  Creating new function...`);

        // Create new function
        const createCmd = `aws lambda create-function --function-name ${func.name} --runtime nodejs18.x --role arn:aws:iam::$(aws sts get-caller-identity --query Account --output text):role/lambda-execution-role --handler ${func.handler} --zip-file fileb://${zipPath} --timeout ${func.timeout} --memory-size ${func.memorySize} --region ${this.region}`;

        this.runCommand(createCmd);
      }

      console.log(`  ✓ Deployment complete`);
    } catch (error) {
      throw new Error(`Failed to deploy ${func.name}: ${error}`);
    }
  }

  /**
   * Verify Lambda function
   */
  private verifyFunction(func: LambdaFunction): void {
    console.log(`\n✓ Verifying ${func.name}...`);

    try {
      const output = this.runCommand(
        `aws lambda get-function --function-name ${func.name} --region ${this.region}`
      );
      const lambda = JSON.parse(output);

      console.log(`  Function: ${lambda.Configuration.FunctionName}`);
      console.log(`  Runtime: ${lambda.Configuration.Runtime}`);
      console.log(`  Handler: ${lambda.Configuration.Handler}`);
      console.log(`  Timeout: ${lambda.Configuration.Timeout}s`);
      console.log(`  Memory: ${lambda.Configuration.MemorySize}MB`);
      console.log(`  State: ${lambda.Configuration.State}`);
      console.log(`  Last Modified: ${lambda.Configuration.LastModified}`);

      if (lambda.Configuration.State !== 'Active') {
        throw new Error(`Function is not active: ${lambda.Configuration.State}`);
      }
    } catch (error) {
      throw new Error(`Failed to verify ${func.name}: ${error}`);
    }
  }

  /**
   * Deploy all functions
   */
  async deployAll(dryRun: boolean = false): Promise<void> {
    console.log('=== Deploying Prisma Lambda Functions ===');
    console.log(`Region: ${this.region}`);
    console.log(`Dry Run: ${dryRun}`);

    const results = {
      built: 0,
      deployed: 0,
      verified: 0,
      failed: 0,
    };

    for (const func of this.functions) {
      try {
        // Build
        this.buildFunction(func);
        results.built++;

        // Deploy
        this.deployFunction(func, dryRun);
        results.deployed++;

        // Verify (skip in dry-run)
        if (!dryRun) {
          this.verifyFunction(func);
          results.verified++;
        }
      } catch (error) {
        console.error(`  ✗ Error: ${error}`);
        results.failed++;
      }
    }

    // Print summary
    console.log('\n=== Deployment Summary ===');
    console.log(`Built: ${results.built}/${this.functions.length}`);
    console.log(`Deployed: ${results.deployed}/${this.functions.length}`);
    console.log(`Verified: ${results.verified}/${this.functions.length}`);
    console.log(`Failed: ${results.failed}/${this.functions.length}`);

    if (results.failed > 0) {
      console.log('\n✗ Deployment failed');
      process.exit(1);
    } else {
      console.log('\n✓ Deployment successful');
      process.exit(0);
    }
  }

  /**
   * Deploy specific function
   */
  async deploySingle(functionName: string, dryRun: boolean = false): Promise<void> {
    const func = this.functions.find((f) => f.name === functionName);

    if (!func) {
      console.error(`Function not found: ${functionName}`);
      console.log(`Available functions: ${this.functions.map((f) => f.name).join(', ')}`);
      process.exit(1);
    }

    console.log('=== Deploying Single Lambda Function ===');
    console.log(`Function: ${functionName}`);
    console.log(`Region: ${this.region}`);
    console.log(`Dry Run: ${dryRun}`);

    try {
      this.buildFunction(func);
      this.deployFunction(func, dryRun);

      if (!dryRun) {
        this.verifyFunction(func);
      }

      console.log('\n✓ Deployment successful');
      process.exit(0);
    } catch (error) {
      console.error(`\n✗ Deployment failed: ${error}`);
      process.exit(1);
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  let functionName: string | undefined;
  let dryRun = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--function' && args[i + 1]) {
      functionName = args[i + 1];
      i++;
    } else if (args[i] === '--dry-run') {
      dryRun = true;
    } else if (args[i] === '--help') {
      console.log(`
Deploy Prisma Lambda Functions

Usage:
  npx ts-node scripts/deploy-prisma-lambdas.ts [options]

Options:
  --function <name>   Deploy specific function
  --dry-run           Show what would be deployed without deploying
  --help              Show this help message

Examples:
  npx ts-node scripts/deploy-prisma-lambdas.ts
  npx ts-node scripts/deploy-prisma-lambdas.ts --function therapist-profile
  npx ts-node scripts/deploy-prisma-lambdas.ts --dry-run
      `);
      process.exit(0);
    }
  }

  const region = process.env.AWS_REGION || 'us-east-1';
  const deployer = new LambdaDeployer(region);

  try {
    if (functionName) {
      await deployer.deploySingle(functionName, dryRun);
    } else {
      await deployer.deployAll(dryRun);
    }
  } catch (error) {
    console.error('Deployment failed:', error);
    process.exit(1);
  }
}

main();
