const { SecretsManagerClient, GetSecretValueCommand } = require("@aws-sdk/client-secrets-manager");
const client = new SecretsManagerClient({ region: "ap-south-1" }); // or us-east-1? AWS_REGION is ap-south-1 usually
// Check both dev and prod just in case
async function check() {
  for (const env of ['dev', 'prod', 'staging']) {
    try {
      const command = new GetSecretValueCommand({ SecretId: `telehealth/${env}/api-keys/third-party` });
      const response = await client.send(command);
      console.log(`Secret for ${env}:`, response.SecretString);
    } catch (e) {
      console.log(`Failed to fetch for ${env}:`, e.message);
    }
  }
}
check();
