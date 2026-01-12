#!/usr/bin/env node

/**
 * Production Monitoring Setup Script
 * Sets up CloudWatch dashboards and alarms for production Prisma migration
 * 
 * Usage:
 *   npx ts-node scripts/setup-production-monitoring.ts [--region us-east-1] [--email admin@example.com]
 */

import { setupProductionMonitoring } from '../src/lib/production-monitoring-setup';

async function main() {
  const args = process.argv.slice(2);
  
  let region = process.env.AWS_REGION || 'us-east-1';
  let adminEmail: string | undefined;

  // Parse command line arguments
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--region' && args[i + 1]) {
      region = args[i + 1];
      i++;
    } else if (args[i] === '--email' && args[i + 1]) {
      adminEmail = args[i + 1];
      i++;
    } else if (args[i] === '--help') {
      console.log(`
Production Monitoring Setup Script

Usage:
  npx ts-node scripts/setup-production-monitoring.ts [options]

Options:
  --region <region>     AWS region (default: us-east-1)
  --email <email>       Admin email for alarm notifications
  --help                Show this help message

Examples:
  npx ts-node scripts/setup-production-monitoring.ts
  npx ts-node scripts/setup-production-monitoring.ts --region us-west-2 --email admin@example.com
      `);
      process.exit(0);
    }
  }

  try {
    console.log('Setting up production monitoring...\n');
    console.log(`Region: ${region}`);
    if (adminEmail) {
      console.log(`Admin Email: ${adminEmail}`);
    }
    console.log();

    const result = await setupProductionMonitoring(region, adminEmail);
    
    console.log('\n✓ Monitoring setup completed successfully!');
    console.log(`SNS Topic ARN: ${result.topicArn}`);
    
    if (adminEmail) {
      console.log(`\nPlease check your email (${adminEmail}) for SNS subscription confirmation.`);
    }
    
    process.exit(0);
  } catch (error) {
    console.error('Failed to setup monitoring:', error);
    process.exit(1);
  }
}

main();
