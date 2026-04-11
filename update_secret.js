const { SecretsManagerClient, UpdateSecretCommand, GetSecretValueCommand } = require("@aws-sdk/client-secrets-manager");

const client = new SecretsManagerClient({ region: "ap-south-1" }); // Make sure region is right

async function update() {
  try {
    const command = new GetSecretValueCommand({ SecretId: "telehealth/dev/api-keys/third-party" });
    const response = await client.send(command);
    
    let secretObj = JSON.parse(response.SecretString);
    
    // Inject the found razorpay keys
    secretObj.razorpayKeyId = "rzp_test_Rj2dYIRyp99oaS";
    secretObj.razorpayKeySecret = "NNBbFElOijSCAsqlBySTkMUF";
    
    const updateCommand = new UpdateSecretCommand({
      SecretId: "telehealth/dev/api-keys/third-party",
      SecretString: JSON.stringify(secretObj)
    });
    
    await client.send(updateCommand);
    console.log("Successfully updated AWS Secrets Manager with Razorpay keys!");
  } catch (e) {
    console.log("Failed to update secret:", e.message);
  }
}

update();
