const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { ScanCommand } = require("@aws-sdk/client-dynamodb");

const client = new DynamoDBClient({
  region: "us-east-1",
  endpoint: "http://localhost:8000",
  credentials: {
    accessKeyId: "dummy",
    secretAccessKey: "dummy"
  }
});

// ============================================================================
// VALIDATION FUNCTIONS
// ============================================================================

async function getAllDoctorIds() {
  try {
    const result = await client.send(new ScanCommand({
      TableName: "DoctorBasicInfoTable",
      ProjectionExpression: "doctorId"
    }));
    
    return result.Items.map(item => item.doctorId.S);
  } catch (error) {
    console.error("Error getting doctor IDs:", error.message);
    return [];
  }
}

async function validateReferentialIntegrity() {
  console.log("=== Validating Referential Integrity ===");
  
  const doctorIds = await getAllDoctorIds();
  console.log(`Found ${doctorIds.length} doctors in DoctorBasicInfoTable`);
  
  let errors = [];
  let warnings = [];

  // Check DoctorProfileTable
  try {
    const profileResult = await client.send(new ScanCommand({
      TableName: "DoctorProfileTable",
      ProjectionExpression: "doctorId"
    }));
    
    const profileDoctorIds = profileResult.Items.map(item => item.doctorId.S);
    console.log(`Found ${profileDoctorIds.length} doctors in DoctorProfileTable`);
    
    // Check for missing profiles
    const missingProfiles = doctorIds.filter(id => !profileDoctorIds.includes(id));
    if (missingProfiles.length > 0) {
      errors.push(`Missing profiles for doctors: ${missingProfiles.join(', ')}`);
    }
    
    // Check for orphaned profiles
    const orphanedProfiles = profileDoctorIds.filter(id => !doctorIds.includes(id));
    if (orphanedProfiles.length > 0) {
      warnings.push(`Orphaned profiles for doctors: ${orphanedProfiles.join(', ')}`);
    }
    
  } catch (error) {
    errors.push(`Error validating DoctorProfileTable: ${error.message}`);
  }

  // Check ConsultationServicesTable
  try {
    const servicesResult = await client.send(new ScanCommand({
      TableName: "ConsultationServicesTable",
      ProjectionExpression: "doctorId, serviceId, #type",
      ExpressionAttributeNames: {
        "#type": "type"
      }
    }));
    
    const serviceDoctorIds = [...new Set(servicesResult.Items.map(item => item.doctorId.S))];
    console.log(`Found services for ${serviceDoctorIds.length} doctors in ConsultationServicesTable`);
    
    // Check for missing services
    const missingServices = doctorIds.filter(id => !serviceDoctorIds.includes(id));
    if (missingServices.length > 0) {
      errors.push(`Missing services for doctors: ${missingServices.join(', ')}`);
    }
    
    // Check service types per doctor
    const servicesByDoctor = {};
    servicesResult.Items.forEach(item => {
      const doctorId = item.doctorId.S;
      const serviceType = item.type.S;
      if (!servicesByDoctor[doctorId]) {
        servicesByDoctor[doctorId] = [];
      }
      servicesByDoctor[doctorId].push(serviceType);
    });
    
    const expectedServiceTypes = ['video', 'chat', 'phone', 'in-person'];
    Object.entries(servicesByDoctor).forEach(([doctorId, services]) => {
      const missingServiceTypes = expectedServiceTypes.filter(type => !services.includes(type));
      if (missingServiceTypes.length > 0) {
        warnings.push(`Doctor ${doctorId} missing service types: ${missingServiceTypes.join(', ')}`);
      }
    });
    
  } catch (error) {
    errors.push(`Error validating ConsultationServicesTable: ${error.message}`);
  }

  // Check DoctorAvailabilityTable
  try {
    const availabilityResult = await client.send(new ScanCommand({
      TableName: "DoctorAvailabilityTable",
      ProjectionExpression: "doctorId, availabilityId"
    }));
    
    const availabilityDoctorIds = availabilityResult.Items.map(item => item.doctorId.S);
    console.log(`Found availability for ${availabilityDoctorIds.length} doctors in DoctorAvailabilityTable`);
    
    // Check for missing availability
    const missingAvailability = doctorIds.filter(id => !availabilityDoctorIds.includes(id));
    if (missingAvailability.length > 0) {
      errors.push(`Missing availability for doctors: ${missingAvailability.join(', ')}`);
    }
    
  } catch (error) {
    errors.push(`Error validating DoctorAvailabilityTable: ${error.message}`);
  }

  // Report results
  console.log("\n=== Validation Results ===");
  
  if (errors.length === 0 && warnings.length === 0) {
    console.log("✅ All referential integrity checks passed!");
  } else {
    if (errors.length > 0) {
      console.log("\n❌ ERRORS:");
      errors.forEach(error => console.log(`  - ${error}`));
    }
    
    if (warnings.length > 0) {
      console.log("\n⚠️  WARNINGS:");
      warnings.forEach(warning => console.log(`  - ${warning}`));
    }
  }
  
  return { errors, warnings };
}

async function validateDataQuality() {
  console.log("\n=== Validating Data Quality ===");
  
  let issues = [];

  // Check DoctorBasicInfoTable data quality
  try {
    const basicInfoResult = await client.send(new ScanCommand({
      TableName: "DoctorBasicInfoTable"
    }));
    
    basicInfoResult.Items.forEach(item => {
      const doctorId = item.doctorId.S;
      
      // Check required fields
      if (!item.name || !item.name.S) {
        issues.push(`Doctor ${doctorId}: Missing name`);
      }
      if (!item.title || !item.title.S) {
        issues.push(`Doctor ${doctorId}: Missing title`);
      }
      if (!item.location || !item.location.S) {
        issues.push(`Doctor ${doctorId}: Missing location`);
      }
      
      // Check rating range
      if (item.rating && item.rating.N) {
        const rating = parseFloat(item.rating.N);
        if (rating < 0 || rating > 5) {
          issues.push(`Doctor ${doctorId}: Invalid rating ${rating} (should be 0-5)`);
        }
      }
      
      // Check years experience
      if (item.yearsExperience && item.yearsExperience.N) {
        const years = parseInt(item.yearsExperience.N);
        if (years < 0 || years > 50) {
          issues.push(`Doctor ${doctorId}: Suspicious years of experience ${years}`);
        }
      }
    });
    
  } catch (error) {
    issues.push(`Error validating DoctorBasicInfoTable data quality: ${error.message}`);
  }

  // Check ConsultationServicesTable data quality
  try {
    const servicesResult = await client.send(new ScanCommand({
      TableName: "ConsultationServicesTable"
    }));
    
    servicesResult.Items.forEach(item => {
      const serviceId = item.serviceId.S;
      
      // Check price range
      if (item.pricePerHour && item.pricePerHour.N) {
        const price = parseInt(item.pricePerHour.N);
        if (price < 1000 || price > 50000) { // $10 - $500 per hour
          issues.push(`Service ${serviceId}: Suspicious price ${price} cents ($${price/100})`);
        }
      }
      
      // Check service type
      if (item.type && item.type.S) {
        const validTypes = ['video', 'chat', 'phone', 'in-person'];
        if (!validTypes.includes(item.type.S)) {
          issues.push(`Service ${serviceId}: Invalid service type ${item.type.S}`);
        }
      }
    });
    
  } catch (error) {
    issues.push(`Error validating ConsultationServicesTable data quality: ${error.message}`);
  }

  // Report data quality results
  if (issues.length === 0) {
    console.log("✅ All data quality checks passed!");
  } else {
    console.log("\n⚠️  DATA QUALITY ISSUES:");
    issues.forEach(issue => console.log(`  - ${issue}`));
  }
  
  return issues;
}

async function generateDataSummary() {
  console.log("\n=== Data Summary ===");
  
  try {
    // Count records in each table
    const tables = [
      "DoctorBasicInfoTable",
      "DoctorProfileTable", 
      "ConsultationServicesTable",
      "DoctorAvailabilityTable"
    ];
    
    for (const tableName of tables) {
      try {
        const result = await client.send(new ScanCommand({
          TableName: tableName,
          Select: "COUNT"
        }));
        console.log(`${tableName}: ${result.Count} records`);
      } catch (error) {
        console.log(`${tableName}: Error counting records - ${error.message}`);
      }
    }
    
    // Get sample doctor data
    const basicInfoResult = await client.send(new ScanCommand({
      TableName: "DoctorBasicInfoTable",
      Limit: 1
    }));
    
    if (basicInfoResult.Items && basicInfoResult.Items.length > 0) {
      const sampleDoctor = basicInfoResult.Items[0];
      console.log(`\nSample Doctor: ${sampleDoctor.name.S} (${sampleDoctor.doctorId.S})`);
      console.log(`  Title: ${sampleDoctor.title.S}`);
      console.log(`  Location: ${sampleDoctor.location.S}`);
      console.log(`  Rating: ${sampleDoctor.rating.N}`);
      console.log(`  Experience: ${sampleDoctor.yearsExperience.N} years`);
    }
    
  } catch (error) {
    console.error("Error generating data summary:", error.message);
  }
}

// ============================================================================
// MAIN FUNCTION
// ============================================================================

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'all';

  console.log("Test Data Validation System");
  console.log("===========================");

  try {
    switch (command) {
      case 'integrity':
        await validateReferentialIntegrity();
        break;
        
      case 'quality':
        await validateDataQuality();
        break;
        
      case 'summary':
        await generateDataSummary();
        break;
        
      case 'all':
        await validateReferentialIntegrity();
        await validateDataQuality();
        await generateDataSummary();
        break;
        
      default:
        console.log("\nUsage:");
        console.log("  node scripts/validate-test-data.js [command]");
        console.log("\nCommands:");
        console.log("  integrity  # Validate referential integrity");
        console.log("  quality    # Validate data quality");
        console.log("  summary    # Generate data summary");
        console.log("  all        # Run all validations (default)");
        break;
    }
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

main().catch(console.error);