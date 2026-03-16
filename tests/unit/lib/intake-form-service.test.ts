/**
 * Unit Tests for IntakeFormService
 * Requirements: 1.2, 1.3, 3.2, 3.4, 4.2, 5.4, 6.2
 */

import {
  IntakeFormService,
  CreateIntakeFormInput,
  UpdateIntakeFormInput,
  GetIntakeFormFilters,
} from '../../../src/lib/intake-form-service';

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

function makeIntakeFormRecord(overrides: Partial<any> = {}) {
  return {
    id: 1,
    clientId: 2,
    therapistId: 3,
    appointmentId: null,
    presentingConcerns: 'Anxiety',
    treatmentGoals: 'Reduce anxiety',
    emergencyContactName: 'Jane Doe',
    emergencyContactPhone: '+1-555-0100',
    referralSource: 'GP',
    medications: 'None',
    medicalHistory: 'No significant history',
    treatmentNotes: null,
    createdAt: new Date('2025-01-01T00:00:00Z'),
    updatedAt: new Date('2025-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('IntakeFormService', () => {
  let prisma: ReturnType<typeof makePrismaMock>;
  let service: IntakeFormService;

  beforeEach(() => {
    prisma = makePrismaMock();
    service = new IntakeFormService(prisma);
  });

  // ─── createIntakeForm ─────────────────────────────────────────────────────

  describe('createIntakeForm', () => {
    it('returns the created record with all fields matching input', async () => {
      const input: CreateIntakeFormInput = {
        therapistId: 3,
        clientId: 2,
        presentingConcerns: 'Anxiety',
        treatmentGoals: 'Reduce anxiety',
        emergencyContactName: 'Jane Doe',
        emergencyContactPhone: '+1-555-0100',
        referralSource: 'GP',
        medications: 'None',
        medicalHistory: 'No significant history',
      };
      const expected = makeIntakeFormRecord();
      prisma.intakeForm.create.mockResolvedValue(expected);

      const result = await service.createIntakeForm(input);

      expect(result).toEqual(expected);
      expect(prisma.intakeForm.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            therapistId: 3,
            clientId: 2,
            presentingConcerns: 'Anxiety',
            treatmentGoals: 'Reduce anxiety',
          }),
        })
      );
    });

    it('propagates Prisma P2003 error for non-existent clientId', async () => {
      const p2003 = Object.assign(new Error('Foreign key constraint failed on clientId'), { code: 'P2003' });
      prisma.intakeForm.create.mockRejectedValue(p2003);

      await expect(
        service.createIntakeForm({ therapistId: 3, clientId: 9999 })
      ).rejects.toMatchObject({ code: 'P2003' });
    });

    it('propagates Prisma P2003 error for non-existent therapistId', async () => {
      const p2003 = Object.assign(new Error('Foreign key constraint failed on therapistId'), { code: 'P2003' });
      prisma.intakeForm.create.mockRejectedValue(p2003);

      await expect(
        service.createIntakeForm({ therapistId: 9999, clientId: 2 })
      ).rejects.toMatchObject({ code: 'P2003' });
    });
  });

  // ─── getIntakeFormForClient ───────────────────────────────────────────────

  describe('getIntakeFormForClient', () => {
    it('returns null for a clientId with no record', async () => {
      prisma.intakeForm.findFirst.mockResolvedValue(null);

      const result = await service.getIntakeFormForClient({ clientId: 9999 });

      expect(result).toBeNull();
      expect(prisma.intakeForm.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { clientId: 9999 } })
      );
    });

    it('filters by clientId only when therapistId is not provided', async () => {
      const record = makeIntakeFormRecord();
      prisma.intakeForm.findFirst.mockResolvedValue(record);

      const filters: GetIntakeFormFilters = { clientId: 2 };
      await service.getIntakeFormForClient(filters);

      const whereArg = prisma.intakeForm.findFirst.mock.calls[0][0].where;
      expect(whereArg).toEqual({ clientId: 2 });
      expect(whereArg.therapistId).toBeUndefined();
    });

    it('filters by both clientId and therapistId when both are provided', async () => {
      const record = makeIntakeFormRecord();
      prisma.intakeForm.findFirst.mockResolvedValue(record);

      const filters: GetIntakeFormFilters = { clientId: 2, therapistId: 3 };
      await service.getIntakeFormForClient(filters);

      const whereArg = prisma.intakeForm.findFirst.mock.calls[0][0].where;
      expect(whereArg).toEqual({ clientId: 2, therapistId: 3 });
    });

    it('returns the record when found', async () => {
      const record = makeIntakeFormRecord();
      prisma.intakeForm.findFirst.mockResolvedValue(record);

      const result = await service.getIntakeFormForClient({ clientId: 2 });

      expect(result).toEqual(record);
    });
  });

  // ─── getIntakeFormById ────────────────────────────────────────────────────

  describe('getIntakeFormById', () => {
    it('returns null for a non-existent ID', async () => {
      prisma.intakeForm.findUnique.mockResolvedValue(null);

      const result = await service.getIntakeFormById(9999);

      expect(result).toBeNull();
      expect(prisma.intakeForm.findUnique).toHaveBeenCalledWith({ where: { id: 9999 } });
    });

    it('returns the record when found', async () => {
      const record = makeIntakeFormRecord();
      prisma.intakeForm.findUnique.mockResolvedValue(record);

      const result = await service.getIntakeFormById(1);

      expect(result).toEqual(record);
    });
  });

  // ─── updateIntakeForm ─────────────────────────────────────────────────────

  describe('updateIntakeForm', () => {
    it('updates only the fields present in data and leaves others unchanged', async () => {
      const original = makeIntakeFormRecord();
      const updated = makeIntakeFormRecord({ medications: 'Sertraline 50mg', updatedAt: new Date() });
      prisma.intakeForm.update.mockResolvedValue(updated);

      const data: UpdateIntakeFormInput = { medications: 'Sertraline 50mg' };
      const result = await service.updateIntakeForm(1, data);

      const updateCall = prisma.intakeForm.update.mock.calls[0][0];
      // Only medications should be in the update data
      expect(updateCall.data).toEqual({ medications: 'Sertraline 50mg' });
      // Other fields should NOT be in the update data
      expect(updateCall.data.presentingConcerns).toBeUndefined();
      expect(updateCall.data.treatmentGoals).toBeUndefined();
      expect(updateCall.data.emergencyContactName).toBeUndefined();
      expect(result).toEqual(updated);
    });

    it('does not include undefined fields in the update payload', async () => {
      prisma.intakeForm.update.mockResolvedValue(makeIntakeFormRecord());

      const data: UpdateIntakeFormInput = {
        treatmentNotes: 'Session 3: good progress',
        medicalHistory: 'Updated history',
      };
      await service.updateIntakeForm(1, data);

      const updateCall = prisma.intakeForm.update.mock.calls[0][0];
      expect(Object.keys(updateCall.data)).toHaveLength(2);
      expect(Object.keys(updateCall.data)).toEqual(expect.arrayContaining(['treatmentNotes', 'medicalHistory']));
    });

    it('calls prisma.intakeForm.update with the correct id', async () => {
      prisma.intakeForm.update.mockResolvedValue(makeIntakeFormRecord());

      await service.updateIntakeForm(42, { medications: 'Aspirin' });

      expect(prisma.intakeForm.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 42 } })
      );
    });
  });

  // ─── deleteIntakeForm ─────────────────────────────────────────────────────

  describe('deleteIntakeForm', () => {
    it('calls prisma.intakeForm.delete with the correct id', async () => {
      prisma.intakeForm.delete.mockResolvedValue(undefined);

      await service.deleteIntakeForm(42);

      expect(prisma.intakeForm.delete).toHaveBeenCalledWith({ where: { id: 42 } });
    });

    it('subsequent getIntakeFormById returns null after delete', async () => {
      prisma.intakeForm.delete.mockResolvedValue(undefined);
      prisma.intakeForm.findUnique.mockResolvedValue(null);

      await service.deleteIntakeForm(1);
      const result = await service.getIntakeFormById(1);

      expect(result).toBeNull();
    });
  });
});
