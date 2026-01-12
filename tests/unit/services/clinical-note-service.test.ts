import { ClinicalNoteService } from '../../../src/lib/clinical-note-service';

describe('ClinicalNoteService', () => {
  let clinicalNoteService: ClinicalNoteService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      clinicalNote: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
    };

    clinicalNoteService = new ClinicalNoteService(mockPrisma);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createClinicalNote', () => {
    it('should create a new clinical note', async () => {
      const noteData = {
        therapistId: 1,
        clientId: 2,
        appointmentId: 1,
        noteType: 'SOAP',
        subjective: 'Patient reports feeling anxious',
        objective: 'Vital signs normal',
        assessment: 'Anxiety disorder',
        plan: 'Continue therapy',
        diagnoses: ['F41.1'],
      };

      const mockNote = {
        id: 1,
        ...noteData,
        organizationId: null,
        isSigned: false,
        signedAt: null,
        signedBy: null,
        addendums: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.clinicalNote.create.mockResolvedValue(mockNote);

      const result = await clinicalNoteService.createClinicalNote(noteData);

      expect(result.id).toBe(1);
      expect(result.noteType).toBe('SOAP');
      expect(result.isSigned).toBe(false);
      expect(mockPrisma.clinicalNote.create).toHaveBeenCalled();
    });
  });

  describe('getClinicalNoteById', () => {
    it('should get clinical note by ID', async () => {
      const mockNote = {
        id: 1,
        therapistId: 1,
        clientId: 2,
        appointmentId: 1,
        noteType: 'SOAP',
        subjective: 'Patient reports feeling anxious',
        objective: 'Vital signs normal',
        assessment: 'Anxiety disorder',
        plan: 'Continue therapy',
        diagnoses: ['F41.1'],
        organizationId: null,
        isSigned: false,
        signedAt: null,
        signedBy: null,
        addendums: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.clinicalNote.findUnique.mockResolvedValue(mockNote);

      const result = await clinicalNoteService.getClinicalNoteById(1);

      expect(result?.id).toBe(1);
      expect(result?.noteType).toBe('SOAP');
      expect(mockPrisma.clinicalNote.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });

    it('should return null if note not found', async () => {
      mockPrisma.clinicalNote.findUnique.mockResolvedValue(null);

      const result = await clinicalNoteService.getClinicalNoteById(999);

      expect(result).toBeNull();
    });
  });

  describe('getTherapistNotes', () => {
    it('should get notes for therapist', async () => {
      const mockNotes = [
        {
          id: 1,
          therapistId: 1,
          clientId: 2,
          appointmentId: 1,
          noteType: 'SOAP',
          subjective: 'Patient reports feeling anxious',
          objective: 'Vital signs normal',
          assessment: 'Anxiety disorder',
          plan: 'Continue therapy',
          diagnoses: ['F41.1'],
          organizationId: null,
          isSigned: false,
          signedAt: null,
          signedBy: null,
          addendums: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockPrisma.clinicalNote.findMany.mockResolvedValue(mockNotes);

      const result = await clinicalNoteService.getTherapistNotes(1);

      expect(result).toHaveLength(1);
      expect(result[0].therapistId).toBe(1);
    });
  });

  describe('getClientNotes', () => {
    it('should get notes for client', async () => {
      const mockNotes = [
        {
          id: 1,
          therapistId: 1,
          clientId: 2,
          appointmentId: 1,
          noteType: 'SOAP',
          subjective: 'Patient reports feeling anxious',
          objective: 'Vital signs normal',
          assessment: 'Anxiety disorder',
          plan: 'Continue therapy',
          diagnoses: ['F41.1'],
          organizationId: null,
          isSigned: false,
          signedAt: null,
          signedBy: null,
          addendums: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockPrisma.clinicalNote.findMany.mockResolvedValue(mockNotes);

      const result = await clinicalNoteService.getClientNotes(2);

      expect(result).toHaveLength(1);
      expect(result[0].clientId).toBe(2);
    });
  });

  describe('signClinicalNote', () => {
    it('should sign clinical note', async () => {
      const mockNote = {
        id: 1,
        therapistId: 1,
        clientId: 2,
        appointmentId: 1,
        noteType: 'SOAP',
        subjective: 'Patient reports feeling anxious',
        objective: 'Vital signs normal',
        assessment: 'Anxiety disorder',
        plan: 'Continue therapy',
        diagnoses: ['F41.1'],
        organizationId: null,
        isSigned: true,
        signedAt: new Date(),
        signedBy: 1,
        addendums: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.clinicalNote.update.mockResolvedValue(mockNote);

      const result = await clinicalNoteService.signClinicalNote(1, {
        signedBy: 1,
      });

      expect(result.isSigned).toBe(true);
      expect(result.signedBy).toBe(1);
    });
  });

  describe('updateClinicalNote', () => {
    it('should update clinical note', async () => {
      const mockNote = {
        id: 1,
        therapistId: 1,
        clientId: 2,
        appointmentId: 1,
        noteType: 'SOAP',
        subjective: 'Updated subjective',
        objective: 'Vital signs normal',
        assessment: 'Anxiety disorder',
        plan: 'Continue therapy',
        diagnoses: ['F41.1'],
        organizationId: null,
        isSigned: false,
        signedAt: null,
        signedBy: null,
        addendums: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.clinicalNote.update.mockResolvedValue(mockNote);

      const result = await clinicalNoteService.updateClinicalNote(1, {
        subjective: 'Updated subjective',
      });

      expect(result.subjective).toBe('Updated subjective');
    });
  });

  describe('addAddendum', () => {
    it('should add addendum to clinical note', async () => {
      const mockNote = {
        id: 1,
        therapistId: 1,
        clientId: 2,
        appointmentId: 1,
        noteType: 'SOAP',
        subjective: 'Patient reports feeling anxious',
        objective: 'Vital signs normal',
        assessment: 'Anxiety disorder',
        plan: 'Continue therapy',
        diagnoses: ['F41.1'],
        organizationId: null,
        isSigned: false,
        signedAt: null,
        signedBy: null,
        addendums: [
          {
            date: new Date().toISOString(),
            content: 'Follow-up note',
            addedBy: 1,
          },
        ],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.clinicalNote.findUnique.mockResolvedValue({
        ...mockNote,
        addendums: [],
      });
      mockPrisma.clinicalNote.update.mockResolvedValue(mockNote);

      const result = await clinicalNoteService.addAddendum(1, {
        content: 'Follow-up note',
        addedBy: 1,
      });

      expect(result.addendums).toHaveLength(1);
    });
  });

  describe('getNotesByType', () => {
    it('should get notes by type', async () => {
      const mockNotes = [
        {
          id: 1,
          therapistId: 1,
          clientId: 2,
          appointmentId: 1,
          noteType: 'SOAP',
          subjective: 'Patient reports feeling anxious',
          objective: 'Vital signs normal',
          assessment: 'Anxiety disorder',
          plan: 'Continue therapy',
          diagnoses: ['F41.1'],
          organizationId: null,
          isSigned: false,
          signedAt: null,
          signedBy: null,
          addendums: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockPrisma.clinicalNote.findMany.mockResolvedValue(mockNotes);

      const result = await clinicalNoteService.getNotesByType('SOAP');

      expect(result).toHaveLength(1);
      expect(result[0].noteType).toBe('SOAP');
    });
  });

  describe('getNotesByDiagnosis', () => {
    it('should get notes by diagnosis', async () => {
      const mockNotes = [
        {
          id: 1,
          therapistId: 1,
          clientId: 2,
          appointmentId: 1,
          noteType: 'SOAP',
          subjective: 'Patient reports feeling anxious',
          objective: 'Vital signs normal',
          assessment: 'Anxiety disorder',
          plan: 'Continue therapy',
          diagnoses: ['F41.1'],
          organizationId: null,
          isSigned: false,
          signedAt: null,
          signedBy: null,
          addendums: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockPrisma.clinicalNote.findMany.mockResolvedValue(mockNotes);

      const result = await clinicalNoteService.getNotesByDiagnosis('F41.1');

      expect(result).toHaveLength(1);
      expect(result[0].diagnoses).toContain('F41.1');
    });
  });

  describe('deleteClinicalNote', () => {
    it('should delete clinical note', async () => {
      const mockNote = {
        id: 1,
        therapistId: 1,
        clientId: 2,
        appointmentId: 1,
        noteType: 'SOAP',
        subjective: 'Patient reports feeling anxious',
        objective: 'Vital signs normal',
        assessment: 'Anxiety disorder',
        plan: 'Continue therapy',
        diagnoses: ['F41.1'],
        organizationId: null,
        isSigned: false,
        signedAt: null,
        signedBy: null,
        addendums: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.clinicalNote.delete.mockResolvedValue(mockNote);

      const result = await clinicalNoteService.deleteClinicalNote(1);

      expect(result.id).toBe(1);
      expect(mockPrisma.clinicalNote.delete).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });
  });
});
