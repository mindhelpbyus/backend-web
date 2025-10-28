const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { 
  PutItemCommand,
  ScanCommand,
  DeleteItemCommand,
  BatchWriteItemCommand
} = require("@aws-sdk/client-dynamodb");
const { v4: uuidv4 } = require('uuid');

const client = new DynamoDBClient({
  region: "us-east-1",
  endpoint: "http://localhost:8000",
  credentials: {
    accessKeyId: "dummy",
    secretAccessKey: "dummy"
  }
});

// ============================================================================
// TEST DATA GENERATORS
// ============================================================================

function generateDoctorBasicInfo(doctorId, index) {
  const doctors = [
    {
      name: "Dr. Arlene McCoy",
      title: "Clinical Psychologist",
      location: "New York, NY",
      rating: 4.7,
      yearsExperience: 8,
      imagePath: "public/images/doctor1.png"
    },
    {
      name: "Dr. Jerome Bell",
      title: "Psychiatrist",
      location: "Los Angeles, CA",
      rating: 4.9,
      yearsExperience: 12,
      imagePath: "public/images/doctor2.png"
    },
    {
      name: "Dr. Kathryn Murphy",
      title: "Therapist",
      location: "Chicago, IL",
      rating: 4.5,
      yearsExperience: 6,
      imagePath: "public/images/doctor3.png"
    },
    {
      name: "Dr. Jacob Jones",
      title: "Behavioral Therapist",
      location: "Houston, TX",
      rating: 4.8,
      yearsExperience: 10,
      imagePath: "public/images/doctor4.png"
    },
    {
      name: "Dr. Courtney Henry",
      title: "Family Counselor",
      location: "Phoenix, AZ",
      rating: 4.6,
      yearsExperience: 7,
      imagePath: "public/images/doctor5.png"
    }
  ];

  const doctor = doctors[index % doctors.length];
  const now = new Date().toISOString();

  return {
    doctorId: { S: doctorId },
    name: { S: doctor.name },
    title: { S: doctor.title },
    location: { S: doctor.location },
    rating: { N: doctor.rating.toString() },
    yearsExperience: { N: doctor.yearsExperience.toString() },
    imagePath: { S: doctor.imagePath },
    createdAt: { S: now },
    updatedAt: { S: now },
    isActive: { BOOL: true }
  };
}

function generateDoctorProfile(doctorId, index) {
  const profiles = [
    {
      educationalQualification: "PhD Clinical Psychology, Harvard University",
      specialties: ["anxiety", "depression", "cognitive therapy"],
      bio: "Dr. Arlene McCoy is a licensed clinical psychologist with over 8 years of experience helping individuals overcome anxiety and depression through evidence-based therapeutic approaches."
    },
    {
      educationalQualification: "MD Psychiatry, Johns Hopkins University",
      specialties: ["bipolar disorder", "schizophrenia", "medication management"],
      bio: "Dr. Jerome Bell is a board-certified psychiatrist specializing in severe mental health conditions and psychopharmacology with 12 years of clinical experience."
    },
    {
      educationalQualification: "MA Counseling Psychology, UCLA",
      specialties: ["relationship counseling", "trauma therapy", "mindfulness"],
      bio: "Dr. Kathryn Murphy focuses on helping individuals and couples navigate relationship challenges and trauma recovery through compassionate, evidence-based therapy."
    },
    {
      educationalQualification: "PhD Behavioral Psychology, Stanford University",
      specialties: ["behavioral therapy", "addiction counseling", "habit formation"],
      bio: "Dr. Jacob Jones specializes in behavioral interventions and addiction recovery, helping clients develop healthy coping mechanisms and sustainable lifestyle changes."
    },
    {
      educationalQualification: "MSW Family Therapy, University of Chicago",
      specialties: ["family therapy", "child psychology", "parenting support"],
      bio: "Dr. Courtney Henry works with families and children to improve communication, resolve conflicts, and strengthen family relationships through systemic therapy approaches."
    }
  ];

  const profile = profiles[index % profiles.length];
  const now = new Date().toISOString();

  // Generate sample reviews
  const reviews = generateReviews(3);

  return {
    doctorId: { S: doctorId },
    educationalQualification: { S: profile.educationalQualification },
    specialties: { SS: profile.specialties },
    bio: { S: profile.bio },
    profileImagePath: { S: `public/images/doctor${(index % 5) + 1}.png` },
    reviews: { S: JSON.stringify(reviews) },
    specialty: { S: profile.specialties[0] }, // For GSI
    createdAt: { S: now },
    updatedAt: { S: now }
  };
}

function generateReviews(count) {
  const reviewers = [
    { name: "Sarah Johnson", image: "public/images/reviewer1.png" },
    { name: "Michael Chen", image: "public/images/reviewer2.png" },
    { name: "Emily Davis", image: "public/images/reviewer3.png" },
    { name: "David Wilson", image: "public/images/reviewer4.png" },
    { name: "Lisa Anderson", image: "public/images/reviewer5.png" }
  ];

  const comments = [
    "Excellent therapist! Very understanding and helpful.",
    "Dr. helped me through a difficult time. Highly recommend.",
    "Professional and caring. Made a real difference in my life.",
    "Great listener and provides practical advice.",
    "Compassionate and knowledgeable. Would definitely return."
  ];

  const reviews = [];
  for (let i = 0; i < count; i++) {
    const reviewer = reviewers[i % reviewers.length];
    const weeksAgo = Math.floor(Math.random() * 12) + 1;
    
    reviews.push({
      reviewId: uuidv4(),
      reviewerName: reviewer.name,
      reviewerImagePath: reviewer.image,
      rating: Math.floor(Math.random() * 2) + 4, // 4-5 stars
      comment: comments[i % comments.length],
      timeAgo: `${weeksAgo} weeks ago`,
      createdAt: new Date(Date.now() - weeksAgo * 7 * 24 * 60 * 60 * 1000).toISOString()
    });
  }

  return reviews;
}

function generateConsultationServices(doctorId) {
  const serviceTypes = [
    {
      type: "video",
      displayName: "Video Consultation",
      iconPath: "public/images/videocam.svg",
      pricePerHour: 12000, // $120.00
      description: "Face-to-face video consultation from the comfort of your home"
    },
    {
      type: "chat",
      displayName: "Chat Consultation",
      iconPath: "public/images/chat.svg",
      pricePerHour: 8000, // $80.00
      description: "Text-based consultation for ongoing support"
    },
    {
      type: "phone",
      displayName: "Phone Consultation",
      iconPath: "public/images/phone.svg",
      pricePerHour: 10000, // $100.00
      description: "Voice consultation for convenient therapy sessions"
    },
    {
      type: "in-person",
      displayName: "In-Person Consultation",
      iconPath: "public/images/person.svg",
      pricePerHour: 15000, // $150.00
      description: "Traditional face-to-face therapy in our office"
    }
  ];

  const services = [];
  const now = new Date().toISOString();

  serviceTypes.forEach(service => {
    services.push({
      serviceId: { S: `${doctorId}#${service.type}` },
      doctorId: { S: doctorId },
      type: { S: service.type },
      pricePerHour: { N: service.pricePerHour.toString() },
      isEnabled: { S: "true" },
      iconPath: { S: service.iconPath },
      displayName: { S: service.displayName },
      description: { S: service.description },
      duration: { N: "60" }, // 60 minutes default
      createdAt: { S: now },
      updatedAt: { S: now }
    });
  });

  return services;
}

function generateDoctorAvailability(doctorId) {
  const now = new Date().toISOString();
  const availabilityId = `${doctorId}#recurring`;

  // Generate time slots for a typical work day
  const timeSlots = [];
  const startHour = 9; // 9 AM
  const endHour = 17; // 5 PM
  const slotDuration = 30; // 30 minutes

  for (let hour = startHour; hour < endHour; hour++) {
    for (let minute = 0; minute < 60; minute += slotDuration) {
      const startTime = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
      const endMinute = minute + slotDuration;
      const endHour = endMinute >= 60 ? hour + 1 : hour;
      const endMin = endMinute >= 60 ? endMinute - 60 : endMinute;
      const endTime = `${endHour.toString().padStart(2, '0')}:${endMin.toString().padStart(2, '0')}`;

      timeSlots.push({
        slotId: uuidv4(),
        startTime: convertTo12Hour(startTime),
        endTime: convertTo12Hour(endTime),
        isAvailable: true,
        isBooked: false
      });
    }
  }

  return {
    availabilityId: { S: availabilityId },
    doctorId: { S: doctorId },
    availableDays: { SS: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] },
    workStartTime: { S: "09:00 AM" },
    workEndTime: { S: "05:00 PM" },
    timeSlots: { S: JSON.stringify(timeSlots) },
    timezone: { S: "America/New_York" },
    isRecurring: { S: "true" },
    specificDate: { S: "N/A" }, // For GSI
    createdAt: { S: now },
    updatedAt: { S: now }
  };
}

function convertTo12Hour(time24) {
  const [hours, minutes] = time24.split(':');
  const hour = parseInt(hours);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12.toString().padStart(2, '0')}:${minutes} ${ampm}`;
}

// ============================================================================
// DATABASE OPERATIONS
// ============================================================================

async function clearTable(tableName) {
  try {
    console.log(`Clearing ${tableName}...`);
    const scanResult = await client.send(new ScanCommand({ TableName: tableName }));
    
    if (scanResult.Items && scanResult.Items.length > 0) {
      // Delete items one by one to handle different key schemas
      for (const item of scanResult.Items) {
        try {
          const key = {};
          
          // Determine the primary key based on table name
          switch (tableName) {
            case 'DoctorBasicInfoTable':
            case 'DoctorProfileTable':
              if (item.doctorId) key.doctorId = item.doctorId;
              break;
            case 'ConsultationServicesTable':
              if (item.serviceId) key.serviceId = item.serviceId;
              break;
            case 'DoctorAvailabilityTable':
              if (item.availabilityId) key.availabilityId = item.availabilityId;
              break;
            case 'AppointmentsTable':
              if (item.appointmentId) key.appointmentId = item.appointmentId;
              break;
            case 'PatientsTable':
              if (item.patientId) key.patientId = item.patientId;
              break;
            default:
              // Fallback: try to identify the key
              if (item.doctorId) key.doctorId = item.doctorId;
              else if (item.patientId) key.patientId = item.patientId;
              else if (item.serviceId) key.serviceId = item.serviceId;
              else if (item.availabilityId) key.availabilityId = item.availabilityId;
              else if (item.appointmentId) key.appointmentId = item.appointmentId;
          }

          if (Object.keys(key).length > 0) {
            await client.send(new DeleteItemCommand({
              TableName: tableName,
              Key: key
            }));
          }
        } catch (deleteError) {
          console.error(`Error deleting item from ${tableName}:`, deleteError.message);
        }
      }
    }
    
    console.log(`${tableName} cleared successfully`);
  } catch (error) {
    console.error(`Error clearing ${tableName}:`, error.message);
  }
}

async function seedDoctorBasicInfo(doctorIds) {
  console.log("Seeding DoctorBasicInfoTable...");
  
  for (let i = 0; i < doctorIds.length; i++) {
    const doctorData = generateDoctorBasicInfo(doctorIds[i], i);
    
    try {
      await client.send(new PutItemCommand({
        TableName: "DoctorBasicInfoTable",
        Item: doctorData
      }));
      console.log(`✓ Seeded basic info for ${doctorData.name.S}`);
    } catch (error) {
      console.error(`Error seeding doctor ${doctorIds[i]}:`, error.message);
    }
  }
}

async function seedDoctorProfiles(doctorIds) {
  console.log("Seeding DoctorProfileTable...");
  
  for (let i = 0; i < doctorIds.length; i++) {
    const profileData = generateDoctorProfile(doctorIds[i], i);
    
    try {
      await client.send(new PutItemCommand({
        TableName: "DoctorProfileTable",
        Item: profileData
      }));
      console.log(`✓ Seeded profile for doctor ${doctorIds[i]}`);
    } catch (error) {
      console.error(`Error seeding profile for ${doctorIds[i]}:`, error.message);
    }
  }
}

async function seedConsultationServices(doctorIds) {
  console.log("Seeding ConsultationServicesTable...");
  
  for (const doctorId of doctorIds) {
    const services = generateConsultationServices(doctorId);
    
    for (const service of services) {
      try {
        await client.send(new PutItemCommand({
          TableName: "ConsultationServicesTable",
          Item: service
        }));
        console.log(`✓ Seeded ${service.type.S} service for doctor ${doctorId}`);
      } catch (error) {
        console.error(`Error seeding service for ${doctorId}:`, error.message);
      }
    }
  }
}

async function seedDoctorAvailability(doctorIds) {
  console.log("Seeding DoctorAvailabilityTable...");
  
  for (const doctorId of doctorIds) {
    const availabilityData = generateDoctorAvailability(doctorId);
    
    try {
      await client.send(new PutItemCommand({
        TableName: "DoctorAvailabilityTable",
        Item: availabilityData
      }));
      console.log(`✓ Seeded availability for doctor ${doctorId}`);
    } catch (error) {
      console.error(`Error seeding availability for ${doctorId}:`, error.message);
    }
  }
}

// ============================================================================
// TEST DATA SCENARIOS
// ============================================================================

const TEST_SCENARIOS = {
  basic: {
    name: "Basic Test Data",
    description: "Minimal test data with 3 doctors",
    doctorCount: 3
  },
  comprehensive: {
    name: "Comprehensive Test Data",
    description: "Full test data with 5 doctors and all services",
    doctorCount: 5
  },
  edge_cases: {
    name: "Edge Cases Test Data",
    description: "Test data with edge cases and boundary conditions",
    doctorCount: 2
  }
};

async function seedTestScenario(scenarioName = 'basic') {
  const scenario = TEST_SCENARIOS[scenarioName];
  if (!scenario) {
    console.error(`Unknown scenario: ${scenarioName}`);
    console.log(`Available scenarios: ${Object.keys(TEST_SCENARIOS).join(', ')}`);
    return;
  }

  console.log(`\n=== Seeding ${scenario.name} ===`);
  console.log(scenario.description);

  // Generate doctor IDs
  const doctorIds = [];
  for (let i = 0; i < scenario.doctorCount; i++) {
    doctorIds.push(`doctor-${i + 1}-${Date.now()}`);
  }

  console.log(`Generated ${doctorIds.length} doctor IDs:`, doctorIds);

  // Seed all tables with referential integrity
  await seedDoctorBasicInfo(doctorIds);
  await seedDoctorProfiles(doctorIds);
  await seedConsultationServices(doctorIds);
  await seedDoctorAvailability(doctorIds);

  console.log(`\n✅ ${scenario.name} seeding completed successfully!`);
  console.log(`Seeded ${doctorIds.length} doctors with complete normalized data.`);
  
  return doctorIds;
}

async function clearAllTestData() {
  console.log("\n=== Clearing All Test Data ===");
  
  const tables = [
    "DoctorBasicInfoTable",
    "DoctorProfileTable", 
    "ConsultationServicesTable",
    "DoctorAvailabilityTable"
  ];

  for (const table of tables) {
    await clearTable(table);
  }

  console.log("✅ All test data cleared successfully!");
}

// ============================================================================
// MAIN FUNCTION
// ============================================================================

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'seed';
  const scenario = args[1] || 'basic';

  console.log("Test Data Seeding System for Normalized Doctor Tables");
  console.log("====================================================");

  try {
    switch (command) {
      case 'seed':
        await seedTestScenario(scenario);
        break;
        
      case 'clear':
        await clearAllTestData();
        break;
        
      case 'reset':
        await clearAllTestData();
        await seedTestScenario(scenario);
        break;
        
      case 'scenarios':
        console.log("\nAvailable test scenarios:");
        Object.entries(TEST_SCENARIOS).forEach(([key, scenario]) => {
          console.log(`  ${key}: ${scenario.name} - ${scenario.description}`);
        });
        break;
        
      default:
        console.log("\nUsage:");
        console.log("  node scripts/seed-test-data.js seed [scenario]     # Seed test data");
        console.log("  node scripts/seed-test-data.js clear              # Clear all test data");
        console.log("  node scripts/seed-test-data.js reset [scenario]   # Clear and reseed");
        console.log("  node scripts/seed-test-data.js scenarios          # List scenarios");
        console.log("\nScenarios: basic, comprehensive, edge_cases");
        break;
    }
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

main().catch(console.error);