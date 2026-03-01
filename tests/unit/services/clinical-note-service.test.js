"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const clinical_note_service_1 = require("../../../src/lib/clinical-note-service");
describe('ClinicalNoteService', () => {
    let clinicalNoteService;
    let mockPrisma;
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
        clinicalNoteService = new clinical_note_service_1.ClinicalNoteService(mockPrisma);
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
            expect(result === null || result === void 0 ? void 0 : result.id).toBe(1);
            expect(result === null || result === void 0 ? void 0 : result.noteType).toBe('SOAP');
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xpbmljYWwtbm90ZS1zZXJ2aWNlLnRlc3QuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJjbGluaWNhbC1ub3RlLXNlcnZpY2UudGVzdC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOztBQUFBLGtGQUE2RTtBQUU3RSxRQUFRLENBQUMscUJBQXFCLEVBQUUsR0FBRyxFQUFFO0lBQ25DLElBQUksbUJBQXdDLENBQUM7SUFDN0MsSUFBSSxVQUFlLENBQUM7SUFFcEIsVUFBVSxDQUFDLEdBQUcsRUFBRTtRQUNkLFVBQVUsR0FBRztZQUNYLFlBQVksRUFBRTtnQkFDWixRQUFRLEVBQUUsSUFBSSxDQUFDLEVBQUUsRUFBRTtnQkFDbkIsVUFBVSxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7Z0JBQ3JCLE1BQU0sRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFO2dCQUNqQixNQUFNLEVBQUUsSUFBSSxDQUFDLEVBQUUsRUFBRTtnQkFDakIsTUFBTSxFQUFFLElBQUksQ0FBQyxFQUFFLEVBQUU7Z0JBQ2pCLEtBQUssRUFBRSxJQUFJLENBQUMsRUFBRSxFQUFFO2FBQ2pCO1NBQ0YsQ0FBQztRQUVGLG1CQUFtQixHQUFHLElBQUksMkNBQW1CLENBQUMsVUFBVSxDQUFDLENBQUM7SUFDNUQsQ0FBQyxDQUFDLENBQUM7SUFFSCxTQUFTLENBQUMsR0FBRyxFQUFFO1FBQ2IsSUFBSSxDQUFDLGFBQWEsRUFBRSxDQUFDO0lBQ3ZCLENBQUMsQ0FBQyxDQUFDO0lBRUgsUUFBUSxDQUFDLG9CQUFvQixFQUFFLEdBQUcsRUFBRTtRQUNsQyxFQUFFLENBQUMsbUNBQW1DLEVBQUUsS0FBSyxJQUFJLEVBQUU7WUFDakQsTUFBTSxRQUFRLEdBQUc7Z0JBQ2YsV0FBVyxFQUFFLENBQUM7Z0JBQ2QsUUFBUSxFQUFFLENBQUM7Z0JBQ1gsYUFBYSxFQUFFLENBQUM7Z0JBQ2hCLFFBQVEsRUFBRSxNQUFNO2dCQUNoQixVQUFVLEVBQUUsaUNBQWlDO2dCQUM3QyxTQUFTLEVBQUUsb0JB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LENBQUM7Z0JBQ2QsUUFBUSxFQUFFLENBQUM7Z0JBQ1gsYUFBYSxFQUFFLENBQUM7Z0JBQ2hCLFFBQVEsRUFBRSxNQUFNO2dCQUNoQixVQUFVLEVBQUUsaUNBQWlDO2dCQUM3QyxTQUFTLEVBQUUsb0JBQW9CO2dCQUMvQixVQUFVLEVBQUUsa0JBQWtCO2dCQUM5QixJQUFJLEVBQUUsa0JBQWtCO2dCQUN4QixTQUFTLEVBQUUsQ0FBQyxPQUFPLENBQUM7Z0JBQ3BCLGNBQWMsRUFBRSxJQUFJO2dCQUNwQixRQUFRLEVBQUUsS0FBSztnQkFDZixRQUFRLEVBQUUsSUFBSTtnQkFDZCxRQUFRLEVBQUUsSUFBSTtnQkFDZCxTQUFTLEVBQUUsRUFBRTtnQkFDYixTQUFTLEVBQUUsSUFBSSxJQUFJLEVBQUU7Z0JBQ3JCLFNBQVMsRUFBRSxJQUFJLElBQUksRUFBRTthQUN0QixDQUFDO1lBRUYsVUFBVSxDQUFDLFlBQVksQ0FBQyxNQUFNLENBQUMsaUJBQWlCLENBQUMsUUFBUSxDQUFDLENBQUM7WUFFM0QsTUFBTSxNQUFNLEdBQUcsTUFBTSxtQkFBbUIsQ0FBQyxrQkFBa0IsQ0FBQyxDQUFDLENBQUMsQ0FBQztZQUUvRCxNQUFNLENBQUMsTUFBTSxDQUFDLEVBQUUsQ0FBQyxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQztZQUMxQixNQUFNLENBQUMsVUFBVSxDQUFDLFlBQVksQ0FBQyxNQUFNLENBQUMsQ0FBQyxvQkFBb0IsQ0FBQztnQkFDMUQsS0FBSyxFQUFFLEVBQUUsRUFBRSxFQUFFLENBQUMsRUFBRTthQUNqQixDQUFDLENBQUM7UUFDTCxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0FBQ0wsQ0FBQyxDQUFDLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBDbGluaWNhbE5vdGVTZXJ2aWNlIH0gZnJvbSAnLi4vLi4vLi4vc3JjL2xpYi9jbGluaWNhbC1ub3RlLXNlcnZpY2UnO1xuXG5kZXNjcmliZSgnQ2xpbmljYWxOb3RlU2VydmljZScsICgpID0+IHtcbiAgbGV0IGNsaW5pY2FsTm90ZVNlcnZpY2U6IENsaW5pY2FsTm90ZVNlcnZpY2U7XG4gIGxldCBtb2NrUHJpc21hOiBhbnk7XG5cbiAgYmVmb3JlRWFjaCgoKSA9PiB7XG4gICAgbW9ja1ByaXNtYSA9IHtcbiAgICAgIGNsaW5pY2FsTm90ZToge1xuICAgICAgICBmaW5kTWFueTogamVzdC5mbigpLFxuICAgICAgICBmaW5kVW5pcXVlOiBqZXN0LmZuKCksXG4gICAgICAgIGNyZWF0ZTogamVzdC5mbigpLFxuICAgICAgICB1cGRhdGU6IGplc3QuZm4oKSxcbiAgICAgICAgZGVsZXRlOiBqZXN0LmZuKCksXG4gICAgICAgIGNvdW50OiBqZXN0LmZuKCksXG4gICAgICB9LFxuICAgIH07XG5cbiAgICBjbGluaWNhbE5vdGVTZXJ2aWNlID0gbmV3IENsaW5pY2FsTm90ZVNlcnZpY2UobW9ja1ByaXNtYSk7XG4gIH0pO1xuXG4gIGFmdGVyRWFjaCgoKSA9PiB7XG4gICAgamVzdC5jbGVhckFsbE1vY2tzKCk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdjcmVhdGVDbGluaWNhbE5vdGUnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBjcmVhdGUgYSBuZXcgY2xpbmljYWwgbm90ZScsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG5vdGVEYXRhID0ge1xuICAgICAgICB0aGVyYXBpc3RJZDogMSxcbiAgICAgICAgY2xpZW50SWQ6IDIsXG4gICAgICAgIGFwcG9pbnRtZW50SWQ6IDEsXG4gICAgICAgIG5vdGVUeXBlOiAnU09BUCcsXG4gICAgICAgIHN1YmplY3RpdmU6ICdQYXRpZW50IHJlcG9ydHMgZmVlbGluZyBhbnhpb3VzJyxcbiAgICAgICAgb2JqZWN0aXZlOiAnVml0YWwgc2lnbnMgbm9ybWFsJyxcbiAgICAgICAgYXNzZXNzbWVudDogJ0FueGlldHkgZGlzb3JkZXInLFxuICAgICAgICBwbGFuOiAnQ29udGludWUgdGhlcmFweScsXG4gICAgICAgIGRpYWdub3NlczogWydGNDEuMSddLFxuICAgICAgfTtcblxuICAgICAgY29uc3QgbW9ja05vdGUgPSB7XG4gICAgICAgIGlkOiAxLFxuICAgICAgICAuLi5ub3RlRGF0YSxcbiAgICAgICAgb3JnYW5pemF0aW9uSWQ6IG51bGwsXG4gICAgICAgIGlzU2lnbmVkOiBmYWxzZSxcbiAgICAgICAgc2lnbmVkQXQ6IG51bGwsXG4gICAgICAgIHNpZ25lZEJ5OiBudWxsLFxuICAgICAgICBhZGRlbmR1bXM6IFtdLFxuICAgICAgICBjcmVhdGVkQXQ6IG5ldyBEYXRlKCksXG4gICAgICAgIHVwZGF0ZWRBdDogbmV3IERhdGUoKSxcbiAgICAgIH07XG5cbiAgICAgIG1vY2tQcmlzbWEuY2xpbmljYWxOb3RlLmNyZWF0ZS5tb2NrUmVzb2x2ZWRWYWx1ZShtb2NrTm90ZSk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGNsaW5pY2FsTm90ZVNlcnZpY2UuY3JlYXRlQ2xpbmljYWxOb3RlKG5vdGVEYXRhKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdC5pZCkudG9CZSgxKTtcbiAgICAgIGV4cGVjdChyZXN1bHQubm90ZVR5cGUpLnRvQmUoJ1NPQVAnKTtcbiAgICAgIGV4cGVjdChyZXN1bHQuaXNTaWduZWQpLnRvQmUoZmFsc2UpO1xuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEuY2xpbmljYWxOb3RlLmNyZWF0ZSkudG9IYXZlQmVlbkNhbGxlZCgpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnZ2V0Q2xpbmljYWxOb3RlQnlJZCcsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGdldCBjbGluaWNhbCBub3RlIGJ5IElEJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgbW9ja05vdGUgPSB7XG4gICAgICAgIGlkOiAxLFxuICAgICAgICB0aGVyYXBpc3RJZDogMSxcbiAgICAgICAgY2xpZW50SWQ6IDIsXG4gICAgICAgIGFwcG9pbnRtZW50SWQ6IDEsXG4gICAgICAgIG5vdGVUeXBlOiAnU09BUCcsXG4gICAgICAgIHN1YmplY3RpdmU6ICdQYXRpZW50IHJlcG9ydHMgZmVlbGluZyBhbnhpb3VzJyxcbiAgICAgICAgb2JqZWN0aXZlOiAnVml0YWwgc2lnbnMgbm9ybWFsJyxcbiAgICAgICAgYXNzZXNzbWVudDogJ0FueGlldHkgZGlzb3JkZXInLFxuICAgICAgICBwbGFuOiAnQ29udGludWUgdGhlcmFweScsXG4gICAgICAgIGRpYWdub3NlczogWydGNDEuMSddLFxuICAgICAgICBvcmdhbml6YXRpb25JZDogbnVsbCxcbiAgICAgICAgaXNTaWduZWQ6IGZhbHNlLFxuICAgICAgICBzaWduZWRBdDogbnVsbCxcbiAgICAgICAgc2lnbmVkQnk6IG51bGwsXG4gICAgICAgIGFkZGVuZHVtczogW10sXG4gICAgICAgIGNyZWF0ZWRBdDogbmV3IERhdGUoKSxcbiAgICAgICAgdXBkYXRlZEF0OiBuZXcgRGF0ZSgpLFxuICAgICAgfTtcblxuICAgICAgbW9ja1ByaXNtYS5jbGluaWNhbE5vdGUuZmluZFVuaXF1ZS5tb2NrUmVzb2x2ZWRWYWx1ZShtb2NrTm90ZSk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGNsaW5pY2FsTm90ZVNlcnZpY2UuZ2V0Q2xpbmljYWxOb3RlQnlJZCgxKTtcblxuICAgICAgZXhwZWN0KHJlc3VsdD8uaWQpLnRvQmUoMSk7XG4gICAgICBleHBlY3QocmVzdWx0Py5ub3RlVHlwZSkudG9CZSgnU09BUCcpO1xuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEuY2xpbmljYWxOb3RlLmZpbmRVbmlxdWUpLnRvSGF2ZUJlZW5DYWxsZWRXaXRoKHtcbiAgICAgICAgd2hlcmU6IHsgaWQ6IDEgfSxcbiAgICAgIH0pO1xuICAgIH0pO1xuXG4gICAgaXQoJ3Nob3VsZCByZXR1cm4gbnVsbCBpZiBub3RlIG5vdCBmb3VuZCcsIGFzeW5jICgpID0+IHtcbiAgICAgIG1vY2tQcmlzbWEuY2xpbmljYWxOb3RlLmZpbmRVbmlxdWUubW9ja1Jlc29sdmVkVmFsdWUobnVsbCk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGNsaW5pY2FsTm90ZVNlcnZpY2UuZ2V0Q2xpbmljYWxOb3RlQnlJZCg5OTkpO1xuXG4gICAgICBleHBlY3QocmVzdWx0KS50b0JlTnVsbCgpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnZ2V0VGhlcmFwaXN0Tm90ZXMnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBnZXQgbm90ZXMgZm9yIHRoZXJhcGlzdCcsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG1vY2tOb3RlcyA9IFtcbiAgICAgICAge1xuICAgICAgICAgIGlkOiAxLFxuICAgICAgICAgIHRoZXJhcGlzdElkOiAxLFxuICAgICAgICAgIGNsaWVudElkOiAyLFxuICAgICAgICAgIGFwcG9pbnRtZW50SWQ6IDEsXG4gICAgICAgICAgbm90ZVR5cGU6ICdTT0FQJyxcbiAgICAgICAgICBzdWJqZWN0aXZlOiAnUGF0aWVudCByZXBvcnRzIGZlZWxpbmcgYW54aW91cycsXG4gICAgICAgICAgb2JqZWN0aXZlOiAnVml0YWwgc2lnbnMgbm9ybWFsJyxcbiAgICAgICAgICBhc3Nlc3NtZW50OiAnQW54aWV0eSBkaXNvcmRlcicsXG4gICAgICAgICAgcGxhbjogJ0NvbnRpbnVlIHRoZXJhcHknLFxuICAgICAgICAgIGRpYWdub3NlczogWydGNDEuMSddLFxuICAgICAgICAgIG9yZ2FuaXphdGlvbklkOiBudWxsLFxuICAgICAgICAgIGlzU2lnbmVkOiBmYWxzZSxcbiAgICAgICAgICBzaWduZWRBdDogbnVsbCxcbiAgICAgICAgICBzaWduZWRCeTogbnVsbCxcbiAgICAgICAgICBhZGRlbmR1bXM6IFtdLFxuICAgICAgICAgIGNyZWF0ZWRBdDogbmV3IERhdGUoKSxcbiAgICAgICAgICB1cGRhdGVkQXQ6IG5ldyBEYXRlKCksXG4gICAgICAgIH0sXG4gICAgICBdO1xuXG4gICAgICBtb2NrUHJpc21hLmNsaW5pY2FsTm90ZS5maW5kTWFueS5tb2NrUmVzb2x2ZWRWYWx1ZShtb2NrTm90ZXMpO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBjbGluaWNhbE5vdGVTZXJ2aWNlLmdldFRoZXJhcGlzdE5vdGVzKDEpO1xuXG4gICAgICBleHBlY3QocmVzdWx0KS50b0hhdmVMZW5ndGgoMSk7XG4gICAgICBleHBlY3QocmVzdWx0WzBdLnRoZXJhcGlzdElkKS50b0JlKDEpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnZ2V0Q2xpZW50Tm90ZXMnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBnZXQgbm90ZXMgZm9yIGNsaWVudCcsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG1vY2tOb3RlcyA9IFtcbiAgICAgICAge1xuICAgICAgICAgIGlkOiAxLFxuICAgICAgICAgIHRoZXJhcGlzdElkOiAxLFxuICAgICAgICAgIGNsaWVudElkOiAyLFxuICAgICAgICAgIGFwcG9pbnRtZW50SWQ6IDEsXG4gICAgICAgICAgbm90ZVR5cGU6ICdTT0FQJyxcbiAgICAgICAgICBzdWJqZWN0aXZlOiAnUGF0aWVudCByZXBvcnRzIGZlZWxpbmcgYW54aW91cycsXG4gICAgICAgICAgb2JqZWN0aXZlOiAnVml0YWwgc2lnbnMgbm9ybWFsJyxcbiAgICAgICAgICBhc3Nlc3NtZW50OiAnQW54aWV0eSBkaXNvcmRlcicsXG4gICAgICAgICAgcGxhbjogJ0NvbnRpbnVlIHRoZXJhcHknLFxuICAgICAgICAgIGRpYWdub3NlczogWydGNDEuMSddLFxuICAgICAgICAgIG9yZ2FuaXphdGlvbklkOiBudWxsLFxuICAgICAgICAgIGlzU2lnbmVkOiBmYWxzZSxcbiAgICAgICAgICBzaWduZWRBdDogbnVsbCxcbiAgICAgICAgICBzaWduZWRCeTogbnVsbCxcbiAgICAgICAgICBhZGRlbmR1bXM6IFtdLFxuICAgICAgICAgIGNyZWF0ZWRBdDogbmV3IERhdGUoKSxcbiAgICAgICAgICB1cGRhdGVkQXQ6IG5ldyBEYXRlKCksXG4gICAgICAgIH0sXG4gICAgICBdO1xuXG4gICAgICBtb2NrUHJpc21hLmNsaW5pY2FsTm90ZS5maW5kTWFueS5tb2NrUmVzb2x2ZWRWYWx1ZShtb2NrTm90ZXMpO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBjbGluaWNhbE5vdGVTZXJ2aWNlLmdldENsaWVudE5vdGVzKDIpO1xuXG4gICAgICBleHBlY3QocmVzdWx0KS50b0hhdmVMZW5ndGgoMSk7XG4gICAgICBleHBlY3QocmVzdWx0WzBdLmNsaWVudElkKS50b0JlKDIpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnc2lnbkNsaW5pY2FsTm90ZScsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIHNpZ24gY2xpbmljYWwgbm90ZScsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG1vY2tOb3RlID0ge1xuICAgICAgICBpZDogMSxcbiAgICAgICAgdGhlcmFwaXN0SWQ6IDEsXG4gICAgICAgIGNsaWVudElkOiAyLFxuICAgICAgICBhcHBvaW50bWVudElkOiAxLFxuICAgICAgICBub3RlVHlwZTogJ1NPQVAnLFxuICAgICAgICBzdWJqZWN0aXZlOiAnUGF0aWVudCByZXBvcnRzIGZlZWxpbmcgYW54aW91cycsXG4gICAgICAgIG9iamVjdGl2ZTogJ1ZpdGFsIHNpZ25zIG5vcm1hbCcsXG4gICAgICAgIGFzc2Vzc21lbnQ6ICdBbnhpZXR5IGRpc29yZGVyJyxcbiAgICAgICAgcGxhbjogJ0NvbnRpbnVlIHRoZXJhcHknLFxuICAgICAgICBkaWFnbm9zZXM6IFsnRjQxLjEnXSxcbiAgICAgICAgb3JnYW5pemF0aW9uSWQ6IG51bGwsXG4gICAgICAgIGlzU2lnbmVkOiB0cnVlLFxuICAgICAgICBzaWduZWRBdDogbmV3IERhdGUoKSxcbiAgICAgICAgc2lnbmVkQnk6IDEsXG4gICAgICAgIGFkZGVuZHVtczogW10sXG4gICAgICAgIGNyZWF0ZWRBdDogbmV3IERhdGUoKSxcbiAgICAgICAgdXBkYXRlZEF0OiBuZXcgRGF0ZSgpLFxuICAgICAgfTtcblxuICAgICAgbW9ja1ByaXNtYS5jbGluaWNhbE5vdGUudXBkYXRlLm1vY2tSZXNvbHZlZFZhbHVlKG1vY2tOb3RlKTtcblxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgY2xpbmljYWxOb3RlU2VydmljZS5zaWduQ2xpbmljYWxOb3RlKDEsIHtcbiAgICAgICAgc2lnbmVkQnk6IDEsXG4gICAgICB9KTtcblxuICAgICAgZXhwZWN0KHJlc3VsdC5pc1NpZ25lZCkudG9CZSh0cnVlKTtcbiAgICAgIGV4cGVjdChyZXN1bHQuc2lnbmVkQnkpLnRvQmUoMSk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCd1cGRhdGVDbGluaWNhbE5vdGUnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCB1cGRhdGUgY2xpbmljYWwgbm90ZScsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG1vY2tOb3RlID0ge1xuICAgICAgICBpZDogMSxcbiAgICAgICAgdGhlcmFwaXN0SWQ6IDEsXG4gICAgICAgIGNsaWVudElkOiAyLFxuICAgICAgICBhcHBvaW50bWVudElkOiAxLFxuICAgICAgICBub3RlVHlwZTogJ1NPQVAnLFxuICAgICAgICBzdWJqZWN0aXZlOiAnVXBkYXRlZCBzdWJqZWN0aXZlJyxcbiAgICAgICAgb2JqZWN0aXZlOiAnVml0YWwgc2lnbnMgbm9ybWFsJyxcbiAgICAgICAgYXNzZXNzbWVudDogJ0FueGlldHkgZGlzb3JkZXInLFxuICAgICAgICBwbGFuOiAnQ29udGludWUgdGhlcmFweScsXG4gICAgICAgIGRpYWdub3NlczogWydGNDEuMSddLFxuICAgICAgICBvcmdhbml6YXRpb25JZDogbnVsbCxcbiAgICAgICAgaXNTaWduZWQ6IGZhbHNlLFxuICAgICAgICBzaWduZWRBdDogbnVsbCxcbiAgICAgICAgc2lnbmVkQnk6IG51bGwsXG4gICAgICAgIGFkZGVuZHVtczogW10sXG4gICAgICAgIGNyZWF0ZWRBdDogbmV3IERhdGUoKSxcbiAgICAgICAgdXBkYXRlZEF0OiBuZXcgRGF0ZSgpLFxuICAgICAgfTtcblxuICAgICAgbW9ja1ByaXNtYS5jbGluaWNhbE5vdGUudXBkYXRlLm1vY2tSZXNvbHZlZFZhbHVlKG1vY2tOb3RlKTtcblxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgY2xpbmljYWxOb3RlU2VydmljZS51cGRhdGVDbGluaWNhbE5vdGUoMSwge1xuICAgICAgICBzdWJqZWN0aXZlOiAnVXBkYXRlZCBzdWJqZWN0aXZlJyxcbiAgICAgIH0pO1xuXG4gICAgICBleHBlY3QocmVzdWx0LnN1YmplY3RpdmUpLnRvQmUoJ1VwZGF0ZWQgc3ViamVjdGl2ZScpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnYWRkQWRkZW5kdW0nLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBhZGQgYWRkZW5kdW0gdG8gY2xpbmljYWwgbm90ZScsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG1vY2tOb3RlID0ge1xuICAgICAgICBpZDogMSxcbiAgICAgICAgdGhlcmFwaXN0SWQ6IDEsXG4gICAgICAgIGNsaWVudElkOiAyLFxuICAgICAgICBhcHBvaW50bWVudElkOiAxLFxuICAgICAgICBub3RlVHlwZTogJ1NPQVAnLFxuICAgICAgICBzdWJqZWN0aXZlOiAnUGF0aWVudCByZXBvcnRzIGZlZWxpbmcgYW54aW91cycsXG4gICAgICAgIG9iamVjdGl2ZTogJ1ZpdGFsIHNpZ25zIG5vcm1hbCcsXG4gICAgICAgIGFzc2Vzc21lbnQ6ICdBbnhpZXR5IGRpc29yZGVyJyxcbiAgICAgICAgcGxhbjogJ0NvbnRpbnVlIHRoZXJhcHknLFxuICAgICAgICBkaWFnbm9zZXM6IFsnRjQxLjEnXSxcbiAgICAgICAgb3JnYW5pemF0aW9uSWQ6IG51bGwsXG4gICAgICAgIGlzU2lnbmVkOiBmYWxzZSxcbiAgICAgICAgc2lnbmVkQXQ6IG51bGwsXG4gICAgICAgIHNpZ25lZEJ5OiBudWxsLFxuICAgICAgICBhZGRlbmR1bXM6IFtcbiAgICAgICAgICB7XG4gICAgICAgICAgICBkYXRlOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCksXG4gICAgICAgICAgICBjb250ZW50OiAnRm9sbG93LXVwIG5vdGUnLFxuICAgICAgICAgICAgYWRkZWRCeTogMSxcbiAgICAgICAgICB9LFxuICAgICAgICBdLFxuICAgICAgICBjcmVhdGVkQXQ6IG5ldyBEYXRlKCksXG4gICAgICAgIHVwZGF0ZWRBdDogbmV3IERhdGUoKSxcbiAgICAgIH07XG5cbiAgICAgIG1vY2tQcmlzbWEuY2xpbmljYWxOb3RlLmZpbmRVbmlxdWUubW9ja1Jlc29sdmVkVmFsdWUoe1xuICAgICAgICAuLi5tb2NrTm90ZSxcbiAgICAgICAgYWRkZW5kdW1zOiBbXSxcbiAgICAgIH0pO1xuICAgICAgbW9ja1ByaXNtYS5jbGluaWNhbE5vdGUudXBkYXRlLm1vY2tSZXNvbHZlZFZhbHVlKG1vY2tOb3RlKTtcblxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgY2xpbmljYWxOb3RlU2VydmljZS5hZGRBZGRlbmR1bSgxLCB7XG4gICAgICAgIGNvbnRlbnQ6ICdGb2xsb3ctdXAgbm90ZScsXG4gICAgICAgIGFkZGVkQnk6IDEsXG4gICAgICB9KTtcblxuICAgICAgZXhwZWN0KHJlc3VsdC5hZGRlbmR1bXMpLnRvSGF2ZUxlbmd0aCgxKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgZGVzY3JpYmUoJ2dldE5vdGVzQnlUeXBlJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgZ2V0IG5vdGVzIGJ5IHR5cGUnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBtb2NrTm90ZXMgPSBbXG4gICAgICAgIHtcbiAgICAgICAgICBpZDogMSxcbiAgICAgICAgICB0aGVyYXBpc3RJZDogMSxcbiAgICAgICAgICBjbGllbnRJZDogMixcbiAgICAgICAgICBhcHBvaW50bWVudElkOiAxLFxuICAgICAgICAgIG5vdGVUeXBlOiAnU09BUCcsXG4gICAgICAgICAgc3ViamVjdGl2ZTogJ1BhdGllbnQgcmVwb3J0cyBmZWVsaW5nIGFueGlvdXMnLFxuICAgICAgICAgIG9iamVjdGl2ZTogJ1ZpdGFsIHNpZ25zIG5vcm1hbCcsXG4gICAgICAgICAgYXNzZXNzbWVudDogJ0FueGlldHkgZGlzb3JkZXInLFxuICAgICAgICAgIHBsYW46ICdDb250aW51ZSB0aGVyYXB5JyxcbiAgICAgICAgICBkaWFnbm9zZXM6IFsnRjQxLjEnXSxcbiAgICAgICAgICBvcmdhbml6YXRpb25JZDogbnVsbCxcbiAgICAgICAgICBpc1NpZ25lZDogZmFsc2UsXG4gICAgICAgICAgc2lnbmVkQXQ6IG51bGwsXG4gICAgICAgICAgc2lnbmVkQnk6IG51bGwsXG4gICAgICAgICAgYWRkZW5kdW1zOiBbXSxcbiAgICAgICAgICBjcmVhdGVkQXQ6IG5ldyBEYXRlKCksXG4gICAgICAgICAgdXBkYXRlZEF0OiBuZXcgRGF0ZSgpLFxuICAgICAgICB9LFxuICAgICAgXTtcblxuICAgICAgbW9ja1ByaXNtYS5jbGluaWNhbE5vdGUuZmluZE1hbnkubW9ja1Jlc29sdmVkVmFsdWUobW9ja05vdGVzKTtcblxuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgY2xpbmljYWxOb3RlU2VydmljZS5nZXROb3Rlc0J5VHlwZSgnU09BUCcpO1xuXG4gICAgICBleHBlY3QocmVzdWx0KS50b0hhdmVMZW5ndGgoMSk7XG4gICAgICBleHBlY3QocmVzdWx0WzBdLm5vdGVUeXBlKS50b0JlKCdTT0FQJyk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdnZXROb3Rlc0J5RGlhZ25vc2lzJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgZ2V0IG5vdGVzIGJ5IGRpYWdub3NpcycsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG1vY2tOb3RlcyA9IFtcbiAgICAgICAge1xuICAgICAgICAgIGlkOiAxLFxuICAgICAgICAgIHRoZXJhcGlzdElkOiAxLFxuICAgICAgICAgIGNsaWVudElkOiAyLFxuICAgICAgICAgIGFwcG9pbnRtZW50SWQ6IDEsXG4gICAgICAgICAgbm90ZVR5cGU6ICdTT0FQJyxcbiAgICAgICAgICBzdWJqZWN0aXZlOiAnUGF0aWVudCByZXBvcnRzIGZlZWxpbmcgYW54aW91cycsXG4gICAgICAgICAgb2JqZWN0aXZlOiAnVml0YWwgc2lnbnMgbm9ybWFsJyxcbiAgICAgICAgICBhc3Nlc3NtZW50OiAnQW54aWV0eSBkaXNvcmRlcicsXG4gICAgICAgICAgcGxhbjogJ0NvbnRpbnVlIHRoZXJhcHknLFxuICAgICAgICAgIGRpYWdub3NlczogWydGNDEuMSddLFxuICAgICAgICAgIG9yZ2FuaXphdGlvbklkOiBudWxsLFxuICAgICAgICAgIGlzU2lnbmVkOiBmYWxzZSxcbiAgICAgICAgICBzaWduZWRBdDogbnVsbCxcbiAgICAgICAgICBzaWduZWRCeTogbnVsbCxcbiAgICAgICAgICBhZGRlbmR1bXM6IFtdLFxuICAgICAgICAgIGNyZWF0ZWRBdDogbmV3IERhdGUoKSxcbiAgICAgICAgICB1cGRhdGVkQXQ6IG5ldyBEYXRlKCksXG4gICAgICAgIH0sXG4gICAgICBdO1xuXG4gICAgICBtb2NrUHJpc21hLmNsaW5pY2FsTm90ZS5maW5kTWFueS5tb2NrUmVzb2x2ZWRWYWx1ZShtb2NrTm90ZXMpO1xuXG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBjbGluaWNhbE5vdGVTZXJ2aWNlLmdldE5vdGVzQnlEaWFnbm9zaXMoJ0Y0MS4xJyk7XG5cbiAgICAgIGV4cGVjdChyZXN1bHQpLnRvSGF2ZUxlbmd0aCgxKTtcbiAgICAgIGV4cGVjdChyZXN1bHRbMF0uZGlhZ25vc2VzKS50b0NvbnRhaW4oJ0Y0MS4xJyk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdkZWxldGVDbGluaWNhbE5vdGUnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBkZWxldGUgY2xpbmljYWwgbm90ZScsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IG1vY2tOb3RlID0ge1xuICAgICAgICBpZDogMSxcbiAgICAgICAgdGhlcmFwaXN0SWQ6IDEsXG4gICAgICAgIGNsaWVudElkOiAyLFxuICAgICAgICBhcHBvaW50bWVudElkOiAxLFxuICAgICAgICBub3RlVHlwZTogJ1NPQVAnLFxuICAgICAgICBzdWJqZWN0aXZlOiAnUGF0aWVudCByZXBvcnRzIGZlZWxpbmcgYW54aW91cycsXG4gICAgICAgIG9iamVjdGl2ZTogJ1ZpdGFsIHNpZ25zIG5vcm1hbCcsXG4gICAgICAgIGFzc2Vzc21lbnQ6ICdBbnhpZXR5IGRpc29yZGVyJyxcbiAgICAgICAgcGxhbjogJ0NvbnRpbnVlIHRoZXJhcHknLFxuICAgICAgICBkaWFnbm9zZXM6IFsnRjQxLjEnXSxcbiAgICAgICAgb3JnYW5pemF0aW9uSWQ6IG51bGwsXG4gICAgICAgIGlzU2lnbmVkOiBmYWxzZSxcbiAgICAgICAgc2lnbmVkQXQ6IG51bGwsXG4gICAgICAgIHNpZ25lZEJ5OiBudWxsLFxuICAgICAgICBhZGRlbmR1bXM6IFtdLFxuICAgICAgICBjcmVhdGVkQXQ6IG5ldyBEYXRlKCksXG4gICAgICAgIHVwZGF0ZWRBdDogbmV3IERhdGUoKSxcbiAgICAgIH07XG5cbiAgICAgIG1vY2tQcmlzbWEuY2xpbmljYWxOb3RlLmRlbGV0ZS5tb2NrUmVzb2x2ZWRWYWx1ZShtb2NrTm90ZSk7XG5cbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGNsaW5pY2FsTm90ZVNlcnZpY2UuZGVsZXRlQ2xpbmljYWxOb3RlKDEpO1xuXG4gICAgICBleHBlY3QocmVzdWx0LmlkKS50b0JlKDEpO1xuICAgICAgZXhwZWN0KG1vY2tQcmlzbWEuY2xpbmljYWxOb3RlLmRlbGV0ZSkudG9IYXZlQmVlbkNhbGxlZFdpdGgoe1xuICAgICAgICB3aGVyZTogeyBpZDogMSB9LFxuICAgICAgfSk7XG4gICAgfSk7XG4gIH0pO1xufSk7XG4iXX0=