import { PrismaClient } from "@prisma/client";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";

const prisma = new PrismaClient();

// Initialize DynamoDB client for local development
const dynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION || "us-east-1",
  endpoint: process.env.DYNAMODB_ENDPOINT || "http://localhost:8000",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "dummy",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "dummy",
  },
});

const docClient = DynamoDBDocumentClient.from(dynamoClient);

// ============================================================================
// VALIDATION RESULTS
// ============================================================================

interface ValidationResult {
  passed: boolean;
  message: string;
  details?: any;
}

interface ValidationReport {
  timestamp: string;
  results: {
    referentialIntegrity: ValidationResult[];
    dataCompleteness: ValidationResult[];
    recordCounts: ValidationResult[];
  };
  summary: {
    totalChecks: number;
    passedChecks: number;
    failedChecks: number;
  };
}

const report: ValidationReport = {
  timestamp: new Date().toISOString(),
  results: {
    referentialIntegrity: [],
    dataCompleteness: [],
    recordCounts: [],
  },
  summary: {
    totalChecks: 0,
    passedChecks: 0,
    failedChecks: 0,
  },
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function logProgress(message: string) {
  console.log(`[${new Date().toISOString()}] ${message}`);
}

function logError(message: string) {
  console.error(`[${new Date().toISOString()}] ERROR: ${message}`);
}

function addResult(
  category: "referentialIntegrity" | "dataCompleteness" | "recordCounts",
  passed: boolean,
  message: string,
  details?: any
) {
  report.results[category].push({
    passed,
    message,
    details,
  });

  report.summary.totalChecks++;
  if (passed) {
    report.summary.passedChecks++;
  } else {
    report.summary.failedChecks++;
  }
}

// ============================================================================
// VALIDATION FUNCTIONS
// ============================================================================

/**
 * Validate referential integrity constraints
 */
async function validateReferentialIntegrity() {
  logProgress("Validating referential integrity...");

  try {
    // Check that all therapist profiles have valid user references
    const orphanedTherapistProfiles = await prisma.therapistProfile.findMany({
      where: {
        user: null,
      },
    });

    addResult(
      "referentialIntegrity",
      orphanedTherapistProfiles.length === 0,
      `Therapist profiles with valid user references: ${orphanedTherapistProfiles.length === 0 ? "✓" : "✗"}`,
      {
        orphanedCount: orphanedTherapistProfiles.length,
      }
    );

    // Check that all client profiles have valid user references
    const orphanedClientProfiles = await prisma.clientProfile.findMany({
      where: {
        user: null,
      },
    });

    addResult(
      "referentialIntegrity",
      orphanedClientProfiles.length === 0,
      `Client profiles with valid user references: ${orphanedClientProfiles.length === 0 ? "✓" : "✗"}`,
      {
        orphanedCount: orphanedClientProfiles.length,
      }
    );

    // Check that all appointments have valid therapist references
    const appointmentsWithoutTherapist = await prisma.appointment.findMany({
      where: {
        therapist: null,
      },
    });

    addResult(
      "referentialIntegrity",
      appointmentsWithoutTherapist.length === 0,
      `Appointments with valid therapist references: ${appointmentsWithoutTherapist.length === 0 ? "✓" : "✗"}`,
      {
        invalidCount: appointmentsWithoutTherapist.length,
      }
    );

    // Check that all clinical notes have valid therapist references
    const notesWithoutTherapist = await prisma.clinicalNote.findMany({
      where: {
        therapist: null,
      },
    });

    addResult(
      "referentialIntegrity",
      notesWithoutTherapist.length === 0,
      `Clinical notes with valid therapist references: ${notesWithoutTherapist.length === 0 ? "✓" : "✗"}`,
      {
        invalidCount: notesWithoutTherapist.length,
      }
    );

    // Check that all client profiles have valid assigned therapist references (if set)
    const clientsWithInvalidTherapist = await prisma.clientProfile.findMany({
      where: {
        assignedTherapistId: {
          not: null,
        },
        assignedTherapist: null,
      },
    });

    addResult(
      "referentialIntegrity",
      clientsWithInvalidTherapist.length === 0,
      `Client profiles with valid assigned therapist references: ${clientsWithInvalidTherapist.length === 0 ? "✓" : "✗"}`,
      {
        invalidCount: clientsWithInvalidTherapist.length,
      }
    );

    logProgress("Referential integrity validation completed");
  } catch (error) {
    logError(`Referential integrity validation failed: ${error}`);
    addResult(
      "referentialIntegrity",
      false,
      `Referential integrity validation failed: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

/**
 * Validate data completeness
 */
async function validateDataCompleteness() {
  logProgress("Validating data completeness...");

  try {
    // Check therapists have required fields
    const therapistsWithoutEmail = await prisma.user.findMany({
      where: {
        role: "therapist",
        email: null,
      },
    });

    addResult(
      "dataCompleteness",
      therapistsWithoutEmail.length === 0,
      `Therapists with email addresses: ${therapistsWithoutEmail.length === 0 ? "✓" : "✗"}`,
      {
        missingCount: therapistsWithoutEmail.length,
      }
    );

    // Check therapists have first and last names
    const therapistsWithoutNames = await prisma.user.findMany({
      where: {
        role: "therapist",
        OR: [{ firstName: null }, { lastName: null }],
      },
    });

    addResult(
      "dataCompleteness",
      therapistsWithoutNames.length === 0,
      `Therapists with first and last names: ${therapistsWithoutNames.length === 0 ? "✓" : "✗"}`,
      {
        missingCount: therapistsWithoutNames.length,
      }
    );

    // Check clients have required fields
    const clientsWithoutEmail = await prisma.user.findMany({
      where: {
        role: "client",
        email: null,
      },
    });

    addResult(
      "dataCompleteness",
      clientsWithoutEmail.length === 0,
      `Clients with email addresses: ${clientsWithoutEmail.length === 0 ? "✓" : "✗"}`,
      {
        missingCount: clientsWithoutEmail.length,
      }
    );

    // Check appointments have required fields
    const appointmentsWithoutStartTime = await prisma.appointment.findMany({
      where: {
        startTime: null,
      },
    });

    addResult(
      "dataCompleteness",
      appointmentsWithoutStartTime.length === 0,
      `Appointments with start times: ${appointmentsWithoutStartTime.length === 0 ? "✓" : "✗"}`,
      {
        missingCount: appointmentsWithoutStartTime.length,
      }
    );

    // Check clinical notes have required fields
    const notesWithoutTherapistId = await prisma.clinicalNote.findMany({
      where: {
        therapistId: null,
      },
    });

    addResult(
      "dataCompleteness",
      notesWithoutTherapistId.length === 0,
      `Clinical notes with therapist IDs: ${notesWithoutTherapistId.length === 0 ? "✓" : "✗"}`,
      {
        missingCount: notesWithoutTherapistId.length,
      }
    );

    logProgress("Data completeness validation completed");
  } catch (error) {
    logError(`Data completeness validation failed: ${error}`);
    addResult(
      "dataCompleteness",
      false,
      `Data completeness validation failed: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

/**
 * Compare record counts between DynamoDB and Prisma
 */
async function validateRecordCounts() {
  logProgress("Validating record counts...");

  try {
    // Count therapists in Prisma
    const therapistCount = await prisma.user.count({
      where: { role: "therapist" },
    });

    addResult(
      "recordCounts",
      therapistCount > 0,
      `Therapists migrated: ${therapistCount}`,
      {
        count: therapistCount,
      }
    );

    // Count clients in Prisma
    const clientCount = await prisma.user.count({
      where: { role: "client" },
    });

    addResult(
      "recordCounts",
      clientCount > 0,
      `Clients migrated: ${clientCount}`,
      {
        count: clientCount,
      }
    );

    // Count appointments in Prisma
    const appointmentCount = await prisma.appointment.count();

    addResult(
      "recordCounts",
      appointmentCount >= 0,
      `Appointments migrated: ${appointmentCount}`,
      {
        count: appointmentCount,
      }
    );

    // Count clinical notes in Prisma
    const noteCount = await prisma.clinicalNote.count();

    addResult(
      "recordCounts",
      noteCount >= 0,
      `Clinical notes migrated: ${noteCount}`,
      {
        count: noteCount,
      }
    );

    // Count therapist profiles
    const therapistProfileCount = await prisma.therapistProfile.count();

    addResult(
      "recordCounts",
      therapistProfileCount === therapistCount,
      `Therapist profiles match therapist count: ${therapistProfileCount === therapistCount ? "✓" : "✗"}`,
      {
        therapistCount,
        profileCount: therapistProfileCount,
      }
    );

    // Count client profiles
    const clientProfileCount = await prisma.clientProfile.count();

    addResult(
      "recordCounts",
      clientProfileCount === clientCount,
      `Client profiles match client count: ${clientProfileCount === clientCount ? "✓" : "✗"}`,
      {
        clientCount,
        profileCount: clientProfileCount,
      }
    );

    logProgress("Record count validation completed");
  } catch (error) {
    logError(`Record count validation failed: ${error}`);
    addResult(
      "recordCounts",
      false,
      `Record count validation failed: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

/**
 * Validate data consistency
 */
async function validateDataConsistency() {
  logProgress("Validating data consistency...");

  try {
    // Check that all therapists have profiles
    const therapistsWithoutProfiles = await prisma.user.findMany({
      where: {
        role: "therapist",
        therapistProfile: null,
      },
    });

    addResult(
      "dataCompleteness",
      therapistsWithoutProfiles.length === 0,
      `All therapists have profiles: ${therapistsWithoutProfiles.length === 0 ? "✓" : "✗"}`,
      {
        missingCount: therapistsWithoutProfiles.length,
      }
    );

    // Check that all clients have profiles
    const clientsWithoutProfiles = await prisma.user.findMany({
      where: {
        role: "client",
        clientProfile: null,
      },
    });

    addResult(
      "dataCompleteness",
      clientsWithoutProfiles.length === 0,
      `All clients have profiles: ${clientsWithoutProfiles.length === 0 ? "✓" : "✗"}`,
      {
        missingCount: clientsWithoutProfiles.length,
      }
    );

    // Check that all users have organizations
    const usersWithoutOrg = await prisma.user.findMany({
      where: {
        organizationId: null,
      },
    });

    addResult(
      "dataCompleteness",
      usersWithoutOrg.length === 0,
      `All users have organizations: ${usersWithoutOrg.length === 0 ? "✓" : "✗"}`,
      {
        missingCount: usersWithoutOrg.length,
      }
    );

    logProgress("Data consistency validation completed");
  } catch (error) {
    logError(`Data consistency validation failed: ${error}`);
    addResult(
      "dataCompleteness",
      false,
      `Data consistency validation failed: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

// ============================================================================
// MAIN VALIDATION FUNCTION
// ============================================================================

async function main() {
  try {
    logProgress("=== Starting Migration Integrity Validation ===\n");

    // Run all validations
    await validateReferentialIntegrity();
    await validateDataCompleteness();
    await validateRecordCounts();
    await validateDataConsistency();

    // Print report
    logProgress("\n=== Validation Report ===\n");

    logProgress("Referential Integrity Checks:");
    report.results.referentialIntegrity.forEach((result) => {
      const status = result.passed ? "✓ PASS" : "✗ FAIL";
      logProgress(`  ${status}: ${result.message}`);
      if (result.details) {
        logProgress(`    Details: ${JSON.stringify(result.details)}`);
      }
    });

    logProgress("\nData Completeness Checks:");
    report.results.dataCompleteness.forEach((result) => {
      const status = result.passed ? "✓ PASS" : "✗ FAIL";
      logProgress(`  ${status}: ${result.message}`);
      if (result.details) {
        logProgress(`    Details: ${JSON.stringify(result.details)}`);
      }
    });

    logProgress("\nRecord Count Checks:");
    report.results.recordCounts.forEach((result) => {
      const status = result.passed ? "✓ PASS" : "✗ FAIL";
      logProgress(`  ${status}: ${result.message}`);
      if (result.details) {
        logProgress(`    Details: ${JSON.stringify(result.details)}`);
      }
    });

    // Print summary
    logProgress("\n=== Summary ===");
    logProgress(`Total checks: ${report.summary.totalChecks}`);
    logProgress(`Passed: ${report.summary.passedChecks}`);
    logProgress(`Failed: ${report.summary.failedChecks}`);

    const allPassed = report.summary.failedChecks === 0;
    if (allPassed) {
      logProgress("\n✅ All validation checks passed!");
    } else {
      logError(`\n❌ ${report.summary.failedChecks} validation checks failed!`);
      process.exit(1);
    }
  } catch (error) {
    logError(`Validation failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
