import * as ec2 from 'aws-cdk-lib/aws-ec2';
console.log(typeof ec2.NatProvider.instance);
console.log(Object.keys(ec2).filter(k => k.toLowerCase().includes('nat')));
