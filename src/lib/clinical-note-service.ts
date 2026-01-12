/**
 * Clinical Note Service Layer
 * Handles all database operations for clinical notes
 * Abstracts Prisma queries from Lambda handlers
 */

import { PrismaClient, ClinicalNote } from '@prisma/client';

export interface CreateClinicalNoteInput {
  therapistId: number;
  clientId?: number;
  appointmentId?: number;
  organizationId?: number;
  noteType: string; // 'SOAP', 'DAP', 'progress_note'
  subjective?: string;
  objective?: string;
  assessment?: string;
  plan?: string;
  diagnoses?: string[];
}

export interface UpdateClinicalNoteInput {
  subjective?: string;
  objective?: string;
  assessment?: string;
  plan?: string;
  diagnoses?: string[];
}

export interface SignClinicalNoteInput {
  signedBy: number;
}

export interface AddAddendumInput {
  content: string;
  addedBy: number;
}

export class ClinicalNoteService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Create a new clinical note
   */
  async createClinicalNote(data: CreateClinicalNoteInput): Promise<ClinicalNote> {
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
  async getClinicalNotes(
    limit: number = 20,
    offset: number = 0,
    filters?: { therapistId?: number; clientId?: number; noteType?: string }
  ): Promise<{ notes: ClinicalNote[]; total: number }> {
    const where: any = {};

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
  async getClinicalNoteById(id: number): Promise<ClinicalNote | null> {
    return this.prisma.clinicalNote.findUnique({
      where: { id },
    });
  }

  /**
   * Get clinical notes for a therapist
   */
  async getTherapistNotes(
    therapistId: number,
    limit: number = 20,
    filters?: { noteType?: string; isSigned?: boolean }
  ): Promise<ClinicalNote[]> {
    const where: any = { therapistId };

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
  async findByTherapist(therapistId: number): Promise<ClinicalNote[]> {
    return this.prisma.clinicalNote.findMany({
      where: { therapistId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get clinical notes for a client
   */
  async getClientNotes(
    clientId: number,
    limit: number = 20,
    filters?: { noteType?: string; isSigned?: boolean }
  ): Promise<ClinicalNote[]> {
    const where: any = { clientId };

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
  async findByClient(clientId: number): Promise<ClinicalNote[]> {
    return this.prisma.clinicalNote.findMany({
      where: { clientId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get clinical notes for an appointment
   */
  async getAppointmentNotes(appointmentId: number): Promise<ClinicalNote[]> {
    return this.prisma.clinicalNote.findMany({
      where: { appointmentId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Find clinical notes by appointment
   */
  async findByAppointment(appointmentId: number): Promise<ClinicalNote[]> {
    return this.prisma.clinicalNote.findMany({
      where: { appointmentId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Update clinical note
   */
  async updateClinicalNote(
    id: number,
    data: UpdateClinicalNoteInput
  ): Promise<ClinicalNote> {
    return this.prisma.clinicalNote.update({
      where: { id },
      data,
    });
  }

  /**
   * Sign clinical note
   */
  async signClinicalNote(
    id: number,
    data: SignClinicalNoteInput
  ): Promise<ClinicalNote> {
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
  async addAddendum(
    id: number,
    data: AddAddendumInput
  ): Promise<ClinicalNote> {
    const note = await this.prisma.clinicalNote.findUnique({
      where: { id },
    });

    if (!note) {
      throw new Error(`Clinical note ${id} not found`);
    }

    const addendums = Array.isArray(note.addendums) ? (note.addendums as any[]) : [];
    const newAddendum = {
      date: new Date().toISOString(),
      content: data.content,
      addedBy: data.addedBy,
    };

    return this.prisma.clinicalNote.update({
      where: { id },
      data: {
        addendums: [...addendums, newAddendum] as any,
      },
    });
  }

  /**
   * Delete clinical note
   */
  async deleteClinicalNote(id: number): Promise<ClinicalNote> {
    return this.prisma.clinicalNote.delete({
      where: { id },
    });
  }

  /**
   * Get unsigned clinical notes for a therapist
   */
  async getUnsignedNotes(
    therapistId: number,
    limit: number = 20
  ): Promise<ClinicalNote[]> {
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
  async getSignedNotes(
    therapistId: number,
    limit: number = 20
  ): Promise<ClinicalNote[]> {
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
  async getNotesByType(
    noteType: string,
    limit: number = 20
  ): Promise<ClinicalNote[]> {
    return this.prisma.clinicalNote.findMany({
      where: { noteType },
      take: Math.min(limit, 100),
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Find clinical notes by type
   */
  async findByNoteType(noteType: string): Promise<ClinicalNote[]> {
    return this.prisma.clinicalNote.findMany({
      where: { noteType },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get clinical notes with specific diagnosis
   */
  async getNotesByDiagnosis(
    diagnosis: string,
    limit: number = 20
  ): Promise<ClinicalNote[]> {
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
  async findByDiagnosis(diagnosis: string): Promise<ClinicalNote[]> {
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
  async findSignedNotes(): Promise<ClinicalNote[]> {
    return this.prisma.clinicalNote.findMany({
      where: { isSigned: true },
      orderBy: { signedAt: 'desc' },
    });
  }

  /**
   * Check if clinical note exists
   */
  async clinicalNoteExists(id: number): Promise<boolean> {
    const note = await this.prisma.clinicalNote.findUnique({
      where: { id },
      select: { id: true },
    });
    return !!note;
  }

  /**
   * Get clinical note count
   */
  async getClinicalNoteCount(): Promise<number> {
    return this.prisma.clinicalNote.count();
  }

  /**
   * Get clinical notes created in date range
   */
  async getNotesByDateRange(
    startDate: Date,
    endDate: Date,
    limit: number = 20
  ): Promise<ClinicalNote[]> {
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
  async getTherapistNotesByDateRange(
    therapistId: number,
    startDate: Date,
    endDate: Date,
    limit: number = 20
  ): Promise<ClinicalNote[]> {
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
  async updateDiagnoses(
    id: number,
    diagnoses: string[]
  ): Promise<ClinicalNote> {
    return this.prisma.clinicalNote.update({
      where: { id },
      data: { diagnoses },
    });
  }

  /**
   * Add diagnosis to clinical note
   */
  async addDiagnosis(id: number, diagnosis: string): Promise<ClinicalNote> {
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
  async removeDiagnosis(id: number, diagnosis: string): Promise<ClinicalNote> {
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
