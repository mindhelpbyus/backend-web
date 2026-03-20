import * as cdk from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as route53 from 'aws-cdk-lib/aws-route53';
import { Construct } from 'constructs';
import { EnvironmentConfig } from '../config/environment';

export interface BootstrapStackProps extends cdk.StackProps {
  environment: string;
  config: EnvironmentConfig;
}

/**
 * BootstrapStack — Zero-touch account provisioning.
 *
 * Creates the GitHub OIDC identity provider and the deployer IAM role
 * needed by GitHub Actions to assume credentials via OIDC (no long-lived
 * access keys required).
 *
 * Deployment order: this stack FIRST, then everything else via CI/CD.
 *
 * One-time local run to onboard a brand-new AWS account:
 *   AWS_PROFILE=new-account npx cdk deploy telehealth-<env>-bootstrap
 *
 * After this, GitHub Actions can deploy all remaining stacks automatically
 * using the role created here.
 */
export class BootstrapStack extends cdk.Stack {
  public readonly deployerRole: iam.Role;
  public readonly hostedZone?: route53.HostedZone;

  constructor(scope: Construct, id: string, props: BootstrapStackProps) {
    super(scope, id, props);

    const { environment, config } = props;
    const prefix = `telehealth-${environment}`;

    // -------------------------------------------------------
    // GitHub OIDC Identity Provider
    // The GitHub OIDC provider is a GLOBAL IAM resource — exactly one exists
    // per AWS account regardless of region. We import it by its deterministic
    // ARN rather than creating it, so this stack is idempotent even when the
    // provider was previously created manually or by a prior deployment.
    //
    // For brand-new accounts, bootstrap-new-account.sh creates the provider
    // via AWS CLI before running this CDK deploy.
    // -------------------------------------------------------
    const githubProvider = iam.OpenIdConnectProvider.fromOpenIdConnectProviderArn(
      this,
      'GitHubOidcProvider',
      `arn:aws:iam::${this.account}:oidc-provider/token.actions.githubusercontent.com`,
    );

    // -------------------------------------------------------
    // GitHub Actions Deployer Role
    // Assumes by GitHub Actions only for the configured org/repo.
    // The StringLike condition allows all branches/environments for the
    // given repository — tighten to specific branches in production.
    // -------------------------------------------------------
    const subjectClaim = config.github.repoSubjectClaim;

    this.deployerRole = new iam.Role(this, 'GitHubDeployerRole', {
      roleName: `${prefix}-github-deployer`,
      description: `GitHub Actions OIDC role for ${prefix} CDK deployments`,
      assumedBy: new iam.WebIdentityPrincipal(
        githubProvider.openIdConnectProviderArn,
        {
          StringEquals: {
            'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          },
          StringLike: {
            'token.actions.githubusercontent.com:sub': subjectClaim,
          },
        },
      ),
      maxSessionDuration: cdk.Duration.hours(2),
    });

    // Attach AdministratorAccess so CDK can manage all resource types.
    // For tighter security, replace with a custom policy scoped to CloudFormation,
    // S3 (CDK assets bucket), ECR, and the specific service namespaces in use.
    this.deployerRole.addManagedPolicy(
      iam.ManagedPolicy.fromAwsManagedPolicyName('AdministratorAccess'),
    );

    // -------------------------------------------------------
    // Route53 Hosted Zone (created once per account)
    // This is only created if a domain is configured in the environment.
    // After creation, copy the NameServer records output to your Domain
    // Registrar — this is the ONLY manual step required after running
    // this bootstrap stack.
    // -------------------------------------------------------
    if (config.domain?.hostedZoneDomain) {
      this.hostedZone = new route53.HostedZone(this, 'HostedZone', {
        zoneName: config.domain.hostedZoneDomain,
        comment: `Managed by CDK — Telehealth ${environment.toUpperCase()}`,
      });

      new cdk.CfnOutput(this, 'HostedZoneId', {
        value: this.hostedZone.hostedZoneId,
        exportName: `${environment}-hosted-zone-id`,
        description: 'Route53 Hosted Zone ID',
      });

      new cdk.CfnOutput(this, 'NameServers', {
        value: cdk.Fn.join(', ', this.hostedZone.hostedZoneNameServers!),
        description: 'Copy these NameServers to your Domain Registrar (one-time manual step)',
      });

      // -------------------------------------------------------
      // Legacy CNAME records — keeps existing endpoints stable.
      // The apps reference e.g. appsync.mindhelpbyus.com which is
      // a CNAME to the real AppSync/DeviceToken API hostname.
      // When you eventually migrate those resources to CDK, simply
      // update the CNAME target — zero app code change needed.
      // -------------------------------------------------------
      const legacyCnames = config.domain?.legacyCnames ?? [];
      legacyCnames.forEach((entry, idx) => {
        new route53.CnameRecord(this, `LegacyCname${idx}`, {
          zone: this.hostedZone!,
          recordName: entry.subdomain,
          domainName: entry.target,
          ttl: cdk.Duration.minutes(5),
          comment: entry.comment,
        });
      });
    }

    // -------------------------------------------------------
    // Outputs
    // -------------------------------------------------------
    new cdk.CfnOutput(this, 'DeployerRoleArn', {
      value: this.deployerRole.roleArn,
      exportName: `${environment}-deployer-role-arn`,
      description: 'Set this as AWS_DEPLOY_ROLE_ARN in GitHub repository secrets',
    });

    new cdk.CfnOutput(this, 'GitHubOidcProviderArn', {
      value: githubProvider.openIdConnectProviderArn,
      exportName: `${environment}-oidc-provider-arn`,
    });
  }
}
