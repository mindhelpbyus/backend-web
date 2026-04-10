/**
 * migrate-quick-notes.ts
 *
 * One-time migration: copies quick_note records from the RDS ClinicalNote
 * table to the DynamoDB QuickNotesTable.
 *
 * Usage:
 *   npx ts-node scripts/migrate-quick-notes.ts
 *
 * Prerequisites:
 *   - DATABASE_URL env var pointing to the target RDS instance
 *   - AWS credentials with DynamoDB write access
 *   - QUICK_NOTES_TABLE env var (DynamoDB table name)
 */

import { PrismaClient } from '@prisma/client';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';

const prisma = new PrismaClient();
const ddbClient = new DynamoDBClient({ region: process.env.AWS_REGION || 'ap-south-1' });
const dynamo = DynamoDBDocumentClient.from(ddbClient);

const TABLE_NAME = process.env.QUICK_NOTES_TABLE;
const BATCH_SIZE = 25; // DynamoDB BatchWriteItem limit

async function migrate() {
  if (!TABLE_NAME) {
    console.error('❌ QUICK_NOTES_TABLE env var is required');
    process.exit(1);
  }

  console.log(`📋 Migrating quick notes from RDS → DynamoDB (${TABLE_NAME})`);

  // Fetch all quick_note type records from RDS
  const notes = await prisma.clinicalNote.findMany({
    where: { noteType: 'quick_note' },
    include: {
      therapist: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  console.log(`  Found ${notes.length} quick notes in RDS`);

  if (notes.length === 0) {
    console.log('✅ Nothing to migrate');
    return;
  }

  let migrated = 0;
  let errors = 0;

  // Process in batches of 25 (DynamoDB limit)
  for (let i = 0; i < notes.length; i += BATCH_SIZE) {
    const batch = notes.slice(i, i + BATCH_SIZE);

    const putRequests = batch.map((note) => ({
      PutRequest: {
        Item: {
          therapistId: String(note.therapistId),
          therapistName: `${note.therapist.firstName} ${note.therapist.lastName}`.trim(),
          noteId: String(note.id), // Use RDS ID as noteId for traceability
          content: (note.subjective || note.objective || note.assessment || note.plan || '').trim() || `Quick note #${note.id}`,
          createdAt: note.createdAt.getTime(),
          updatedAt: note.updatedAt.getTime(),
        },
      },
    }));

    try {
      const result = await dynamo.send(new BatchWriteCommand({
        RequestItems: {
          [TABLE_NAME]: putRequests,
        },
      }));

      const unprocessed = result.UnprocessedItems?.[TABLE_NAME]?.length || 0;
      migrated += batch.length - unprocessed;
      if (unprocessed > 0) {
        console.warn(`  ⚠️  ${unprocessed} items unprocessed in batch ${Math.floor(i / BATCH_SIZE) + 1}`);
        errors += unprocessed;
      }
    } catch (err) {
      console.error(`  ❌ Batch ${Math.floor(i / BATCH_SIZE) + 1} failed:`, err);
      errors += batch.length;
    }
  }

  console.log('');
  console.log(`✅ Migration complete:`);
  console.log(`   Migrated: ${migrated}`);
  console.log(`   Errors:   ${errors}`);
  console.log(`   Total:    ${notes.length}`);
}

migrate()
  .catch((err) => {
    console.error('❌ Migration failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
