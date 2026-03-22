import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';
import * as path from 'path';
import { EnvironmentConfig } from '../config/environment';

export interface PrismaLayerStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
}

/**
 * PrismaLayerStack — Builds and publishes the Prisma query engine Lambda Layer.
 *
 * PROBLEM: The previous implementation hardcoded the layer ARN:
 *   arn:aws:lambda:{region}:{account}:layer:prisma-engine-layer:2
 * This ARN is account-specific and will NEVER exist in a new AWS account,
 * breaking every deployment there.
 *
 * SOLUTION: Define the layer as a CDK asset using `lambda.Code.fromAsset()`.
 * CDK uploads the layer content to the CDK assets S3 bucket during bootstrap
 * and creates the LayerVersion as a CloudFormation-managed resource with a
 * stable construct ID. Moving to a new account simply re-uploads and re-creates
 * the layer — no manual steps required.
 *
 * Layer structure expected at layers/prisma-engine/:
 *   nodejs/
 *     node_modules/
 *       .prisma/
 *         client/
 *           libquery_engine-rhel-openssl-1.0.x.so.node  (arm64 or x86_64)
 *           schema.prisma
 *       @prisma/
 *         client/
 *           ...
 *
 * The layer is built by scripts/build-prisma-layer.sh which runs
 * `prisma generate --generator client` inside a Docker container
 * targeting the Amazon Linux 2 runtime environment.
 */
export class PrismaLayerStack extends cdk.Stack {
  public readonly prismaLayer: lambda.LayerVersion;

  constructor(scope: Construct, id: string, props: PrismaLayerStackProps) {
    super(scope, id, props);

    const { environment, config } = props;
    const prefix = `telehealth-${environment}`;

    // -------------------------------------------------------
    // Prisma Engine Lambda Layer
    //
    // The asset path points to layers/prisma-engine/ which must contain
    // the compiled Prisma query engine binary for Amazon Linux 2.
    // scripts/build-prisma-layer.sh generates this content.
    //
    // CDK will:
    //   1. Hash the content of the directory
    //   2. Upload it to s3://<cdk-assets-bucket>/<hash>.zip on `cdk deploy`
    //   3. Create/update an AWS::Lambda::LayerVersion referencing it
    //
    // If the directory doesn't exist yet (first account onboarding), the
    // bootstrap script runs build-prisma-layer.sh first to generate it.
    // -------------------------------------------------------
    this.prismaLayer = new lambda.LayerVersion(this, 'PrismaEngineLayer', {
      layerVersionName: `${prefix}-prisma-engine`,
      description: `Prisma query engine for Amazon Linux 2 (${environment})`,
      code: lambda.Code.fromAsset(
        path.join(__dirname, '../../layers/prisma-engine'),
      ),
      compatibleRuntimes: [
        lambda.Runtime.NODEJS_18_X,
        lambda.Runtime.NODEJS_20_X,
      ],
      compatibleArchitectures: [lambda.Architecture.X86_64],
      // Keep old versions for rollback safety; Lambda version retention
      // is managed via removal policy.
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // -------------------------------------------------------
    // Stack Output & SSM Parameter
    // -------------------------------------------------------
    // We store the Layer ARN in an SSM parameter rather than relying solely
    // on a CDK export. This prevents CloudFormation 'Export cannot be updated'
    // lock errors when a new engine layer version is published but the API stack
    // still holds the old export.
    new ssm.StringParameter(this, 'PrismaLayerArnParam', {
      parameterName: `/telehealth/${environment}/prisma-layer-arn`,
      stringValue: this.prismaLayer.layerVersionArn,
      description: `Prisma Layer ARN for ${environment}`,
    });

    new cdk.CfnOutput(this, 'PrismaLayerArn', {
      value: this.prismaLayer.layerVersionArn,
      exportName: `${environment}-prisma-layer-arn`,
      description: 'Prisma query engine layer ARN',
    });
  }
}
