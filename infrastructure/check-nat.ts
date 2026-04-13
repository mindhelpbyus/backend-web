import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as cdk from 'aws-cdk-lib';

console.log(Object.keys(ec2).filter(k => k.toLowerCase().includes('nat')));
