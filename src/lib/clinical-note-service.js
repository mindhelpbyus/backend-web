"use strict";
/**
 * Clinical Note Service Layer
 * Handles all database operations for clinical notes
 * Abstracts Prisma queries from Lambda handlers
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClinicalNoteService = void 0;
class ClinicalNoteService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    /**
     * Create a new clinical note
     */
    async createClinicalNote(data) {
        return this.prisma.clinicalNote.create({
            data: {
                therapistId: data.therapistId,
                clientId: data.clientId,
                appointmentId: data.appointmentId,
                organizationId: data.organizationId,
                noteType: data.noteType,
                subjective: data.subjective,
                objective: data.objective,
                assessment: data.assessment,
                plan: data.plan,
                diagnoses: data.diagnoses || [],
                isSigned: false,
            },
        });
    }
    /**
     * Get all clinical notes with pagination
     */
    async getClinicalNotes(limit = 20, offset = 0, filters) {
        const where = {};
        if (filters?.therapistId) {
            where.therapistId = filters.therapistId;
        }
        if (filters?.clientId) {
            where.clientId = filters.clientId;
        }
        if (filters?.noteType) {
            where.noteType = filters.noteType;
        }
        const [notes, total] = await Promise.all([
            this.prisma.clinicalNote.findMany({
                where,
                take: Math.min(limit, 100),
                skip: offset,
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.clinicalNote.count({ where }),
        ]);
        return { notes, total };
    }
    /**
     * Get clinical note by ID
     */
    async getClinicalNoteById(id) {
        return this.prisma.clinicalNote.findUnique({
            where: { id },
        });
    }
    /**
     * Get clinical notes for a therapist
     */
    async getTherapistNotes(therapistId, limit = 20, filters) {
        const where = { therapistId };
        if (filters?.noteType) {
            where.noteType = filters.noteType;
        }
        if (filters?.isSigned !== undefined) {
            where.isSigned = filters.isSigned;
        }
        return this.prisma.clinicalNote.findMany({
            where,
            take: Math.min(limit, 100),
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Find clinical notes by therapist
     */
    async findByTherapist(therapistId) {
        return this.prisma.clinicalNote.findMany({
            where: { therapistId },
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Get clinical notes for a client
     */
    async getClientNotes(clientId, limit = 20, filters) {
        const where = { clientId };
        if (filters?.noteType) {
            where.noteType = filters.noteType;
        }
        if (filters?.isSigned !== undefined) {
            where.isSigned = filters.isSigned;
        }
        return this.prisma.clinicalNote.findMany({
            where,
            take: Math.min(limit, 100),
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Find clinical notes by client
     */
    async findByClient(clientId) {
        return this.prisma.clinicalNote.findMany({
            where: { clientId },
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Get clinical notes for an appointment
     */
    async getAppointmentNotes(appointmentId) {
        return this.prisma.clinicalNote.findMany({
            where: { appointmentId },
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Find clinical notes by appointment
     */
    async findByAppointment(appointmentId) {
        return this.prisma.clinicalNote.findMany({
            where: { appointmentId },
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Update clinical note
     */
    async updateClinicalNote(id, data) {
        return this.prisma.clinicalNote.update({
            where: { id },
            data,
        });
    }
    /**
     * Sign clinical note
     */
    async signClinicalNote(id, data) {
        return this.prisma.clinicalNote.update({
            where: { id },
            data: {
                isSigned: true,
                signedAt: new Date(),
                signedBy: data.signedBy,
            },
        });
    }
    /**
     * Add addendum to clinical note
     */
    async addAddendum(id, data) {
        const note = await this.prisma.clinicalNote.findUnique({
            where: { id },
        });
        if (!note) {
            throw new Error(`Clinical note ${id} not found`);
        }
        const addendums = Array.isArray(note.addendums) ? note.addendums : [];
        const newAddendum = {
            date: new Date().toISOString(),
            content: data.content,
            addedBy: data.addedBy,
        };
        return this.prisma.clinicalNote.update({
            where: { id },
            data: {
                addendums: [...addendums, newAddendum],
            },
        });
    }
    /**
     * Delete clinical note
     */
    async deleteClinicalNote(id) {
        return this.prisma.clinicalNote.delete({
            where: { id },
        });
    }
    /**
     * Get unsigned clinical notes for a therapist
     */
    async getUnsignedNotes(therapistId, limit = 20) {
        return this.prisma.clinicalNote.findMany({
            where: {
                therapistId,
                isSigned: false,
            },
            take: Math.min(limit, 100),
            orderBy: { createdAt: 'asc' },
        });
    }
    /**
     * Get signed clinical notes for a therapist
     */
    async getSignedNotes(therapistId, limit = 20) {
        return this.prisma.clinicalNote.findMany({
            where: {
                therapistId,
                isSigned: true,
            },
            take: Math.min(limit, 100),
            orderBy: { signedAt: 'desc' },
        });
    }
    /**
     * Get clinical notes by type
     */
    async getNotesByType(noteType, limit = 20) {
        return this.prisma.clinicalNote.findMany({
            where: { noteType },
            take: Math.min(limit, 100),
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Find clinical notes by type
     */
    async findByNoteType(noteType) {
        return this.prisma.clinicalNote.findMany({
            where: { noteType },
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Get clinical notes with specific diagnosis
     */
    async getNotesByDiagnosis(diagnosis, limit = 20) {
        return this.prisma.clinicalNote.findMany({
            where: {
                diagnoses: {
                    hasSome: [diagnosis],
                },
            },
            take: Math.min(limit, 100),
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Find clinical notes by diagnosis
     */
    async findByDiagnosis(diagnosis) {
        return this.prisma.clinicalNote.findMany({
            where: {
                diagnoses: {
                    hasSome: [diagnosis],
                },
            },
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Find all signed clinical notes
     */
    async findSignedNotes() {
        return this.prisma.clinicalNote.findMany({
            where: { isSigned: true },
            orderBy: { signedAt: 'desc' },
        });
    }
    /**
     * Check if clinical note exists
     */
    async clinicalNoteExists(id) {
        const note = await this.prisma.clinicalNote.findUnique({
            where: { id },
            select: { id: true },
        });
        return !!note;
    }
    /**
     * Get clinical note count
     */
    async getClinicalNoteCount() {
        return this.prisma.clinicalNote.count();
    }
    /**
     * Get clinical notes created in date range
     */
    async getNotesByDateRange(startDate, endDate, limit = 20) {
        return this.prisma.clinicalNote.findMany({
            where: {
                createdAt: {
                    gte: startDate,
                    lte: endDate,
                },
            },
            take: Math.min(limit, 100),
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Get clinical notes for therapist in date range
     */
    async getTherapistNotesByDateRange(therapistId, startDate, endDate, limit = 20) {
        return this.prisma.clinicalNote.findMany({
            where: {
                therapistId,
                createdAt: {
                    gte: startDate,
                    lte: endDate,
                },
            },
            take: Math.min(limit, 100),
            orderBy: { createdAt: 'desc' },
        });
    }
    /**
     * Update diagnoses for clinical note
     */
    async updateDiagnoses(id, diagnoses) {
        return this.prisma.clinicalNote.update({
            where: { id },
            data: { diagnoses },
        });
    }
    /**
     * Add diagnosis to clinical note
     */
    async addDiagnosis(id, diagnosis) {
        const note = await this.prisma.clinicalNote.findUnique({
            where: { id },
        });
        if (!note) {
            throw new Error(`Clinical note ${id} not found`);
        }
        const diagnoses = Array.isArray(note.diagnoses) ? note.diagnoses : [];
        if (!diagnoses.includes(diagnosis)) {
            diagnoses.push(diagnosis);
        }
        return this.prisma.clinicalNote.update({
            where: { id },
            data: { diagnoses },
        });
    }
    /**
     * Remove diagnosis from clinical note
     */
    async removeDiagnosis(id, diagnosis) {
        const note = await this.prisma.clinicalNote.findUnique({
            where: { id },
        });
        if (!note) {
            throw new Error(`Clinical note ${id} not found`);
        }
        const diagnoses = Array.isArray(note.diagnoses)
            ? note.diagnoses.filter((d) => d !== diagnosis)
            : [];
        return this.prisma.clinicalNote.update({
            where: { id },
            data: { diagnoses },
        });
    }
}
exports.ClinicalNoteService = ClinicalNoteService;
//# sourceMappingURL=clinical-note-service.js.map