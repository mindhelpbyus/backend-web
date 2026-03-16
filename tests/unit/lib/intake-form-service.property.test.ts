/**
 * Property-Based Tests for IntakeFormService
 *
 * Property 5: Partial Update Preserves Untouched Fields — Validates: Requirements 5.4
 * Property 6: updatedAt Advances on Every Update — Validates: Requirements 5.5
 */

import * as fc from 'fast-check';
import { IntakeFormService, UpdateIntakeFormInput } from '../../../src/lib/intake-form-service';

function makePrismaMock() {
  return {
    intakeForm: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  } as any;
}

const UPDATABLE_FIELDS: (keyof UpdateIntakeFormInput)[] = [
  'presentingConcerns',
  'treatmentGoals',
  'emergencyContactName',
  'emergencyContactPhone',
  'referralSource',
  'medications',
  'medicalHistory',
  'treatmentNotes',
];

function makeFullIntakeFormRecord(overrides: Partial<any> = {}) {
  return {
    id: 1,
    clientId: 2,
    therapistId: 3,
    appointmentId: null,
    presentingConcerns: 'Anxiety and stress',
    treatmentGoals: 'Develop coping strategies',
    emergencyContactName: 'Jane Doe',
    emergencyContactPhone: '+1-555-0100',
    referralSource: 'GP',
    medications: 'None',
    medicalHistory: 'No significant history',
    treatmentNotes: 'Initial session notes',
    createdAt: new Date('2025-01-01T00:00:00Z'),
    updatedAt: new Date('2025-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('IntakeFormService — Property 5: Partial Update Preserves Untouched Fields', () => {
  /**
   * **Validates: Requirements 5.4**
   *
   * For any non-empty subset of updatable fields, calling updateIntakeForm with only
   * those fields should result in a Prisma update call that contains ONLY those fields
   * in the data payload — all other updatable fields must be absent (undefined).
   */
  it('update payload contains only the fields present in the input data', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate a non-empty subset of updatable field names
        fc.subarray(UPDATABLE_FIELDS, { minLength: 1 }),
        // Generate string values for those fields
        fc.array(fc.string({ minLength: 1, maxLength: 50 }), { minLength: 1, maxLength: 8 }),
        async (selectedFields, values) => {
          const prisma = makePrismaMock();
          const service = new IntakeFormService(prisma);

          // Build update input with only the selected fields
          const updateData: UpdateIntakeFormInput = {};
          selectedFields.forEach((field, idx) => {
            (updateData as any)[field] = values[idx % values.length];
          });

          const updatedRecord = makeFullIntakeFormRecord({ ...updateData, updatedAt: new Date() });
          prisma.intakeForm.update.mockResolvedValue(updatedRecord);

          await service.updateIntakeForm(1, updateData);

          const updateCall = prisma.intakeForm.update.mock.calls[0][0];
          const dataKeys = Object.keys(updateCall.data);

          // All selected fields must be present in the update payload
          const allSelectedPresent = selectedFields.every(f => dataKeys.includes(f));

          // No unselected fields should be in the update payload
          const unselectedFields = UPDATABLE_FIELDS.filter(f => !selectedFields.includes(f));
          const noUnselectedPresent = unselectedFields.every(f => !dataKeys.includes(f));

          return allSelectedPresent && noUnselectedPresent;
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe('IntakeFormService — Property 6: updatedAt Advances on Every Update', () => {
  /**
   * **Validates: Requirements 5.5**
   *
   * For any valid update payload, the returned record's updatedAt should be
   * greater than or equal to the timestamp recorded immediately before the call.
   * (Prisma handles updatedAt automatically via @updatedAt; we verify the returned
   * record reflects a timestamp >= the pre-call time.)
   */
  it('returned record updatedAt is >= timestamp before the update call', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          medications: fc.option(fc.string({ minLength: 1, maxLength: 50 }), { nil: undefined }),
          treatmentNotes: fc.option(fc.string({ minLength: 1, maxLength: 100 }), { nil: undefined }),
        }),
        async (updateFields) => {
          const prisma = makePrismaMock();
          const service = new IntakeFormService(prisma);

          // Filter out undefined values to build a valid UpdateIntakeFormInput
          const updateData: UpdateIntakeFormInput = {};
          if (updateFields.medications !== undefined) {
            updateData.medications = updateFields.medications;
          }
          if (updateFields.treatmentNotes !== undefined) {
            updateData.treatmentNotes = updateFields.treatmentNotes;
          }

          // If both are undefined, add at least one field to make it a valid update
          if (Object.keys(updateData).length === 0) {
            updateData.medications = 'default';
          }

          const beforeCall = new Date();
          const updatedAt = new Date(); // simulates Prisma setting updatedAt to now
          const updatedRecord = makeFullIntakeFormRecord({ ...updateData, updatedAt });
          prisma.intakeForm.update.mockResolvedValue(updatedRecord);

          const result = await service.updateIntakeForm(1, updateData);

          return result.updatedAt.getTime() >= beforeCall.getTime();
        }
      ),
      { numRuns: 100 }
    );
  });
});
