/**
 * Intake Form Service Layer
 * Handles all database operations for intake forms
 * Abstracts Prisma queries from Lambda handlers
 */

import { PrismaClient, IntakeForm } from '@prisma/client';

/**
 * Input interface for creating a new intake form
 */
export interface CreateIntakeFormInput {
  therapistId: number;
  clientId: number;
  appointmentId?: number;
  presentingConcerns?: string;
  treatmentGoals?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  referralSource?: string;
  medications?: string;
  medicalHistory?: string;
  treatmentNotes?: string;
}

/**
 * Input interface for updating an existing intake form (partial update)
 */
export interface UpdateIntakeFormInput {
  presentingConcerns?: string;
  treatmentGoals?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  referralSource?: string;
  medications?: string;
  medicalHistory?: string;
  treatmentNotes?: string;
}

/**
 * Filter interface for querying intake forms by client
 */
export interface GetIntakeFormFilters {
  clientId: number;
  therapistId?: number;
}

/**
 * Intake Form Service Class
 * Provides business logic for intake form operations
 */
export class IntakeFormService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Create a new intake form
   * @param data - Intake form data including therapistId, clientId, and optional fields
   * @returns Created intake form record
   */
  async createIntakeForm(data: CreateIntakeFormInput): Promise<IntakeForm> {
    return await this.prisma.intakeForm.create({
      data: {
        therapistId: data.therapistId,
        clientId: data.clientId,
        appointmentId: data.appointmentId,
        presentingConcerns: data.presentingConcerns,
        treatmentGoals: data.treatmentGoals,
        emergencyContactName: data.emergencyContactName,
        emergencyContactPhone: data.emergencyContactPhone,
        referralSource: data.referralSource,
        medications: data.medications,
        medicalHistory: data.medicalHistory,
        treatmentNotes: data.treatmentNotes,
      },
    });
  }

  /**
   * Get the intake form for a specific client, with optional therapist filter
   * @param filters - Required clientId, optional therapistId
   * @returns Intake form record or null if not found
   */
  async getIntakeFormForClient(filters: GetIntakeFormFilters): Promise<IntakeForm | null> {
    const where: any = { clientId: filters.clientId };

    if (filters.therapistId !== undefined) {
      where.therapistId = filters.therapistId;
    }

    return await this.prisma.intakeForm.findFirst({ where });
  }

  /**
   * Get a single intake form by ID
   * @param id - Intake form ID to fetch
   * @returns Intake form record or null if not found
   */
  async getIntakeFormById(id: number): Promise<IntakeForm | null> {
    return await this.prisma.intakeForm.findUnique({
      where: { id },
    });
  }

  /**
   * Update an existing intake form (partial update — only fields present in data are updated)
   * @param id - Intake form ID to update
   * @param data - Partial update data
   * @returns Updated intake form record
   */
  async updateIntakeForm(id: number, data: UpdateIntakeFormInput): Promise<IntakeForm> {
    const updateData: any = {};

    if (data.presentingConcerns !== undefined) {
      updateData.presentingConcerns = data.presentingConcerns;
    }
    if (data.treatmentGoals !== undefined) {
      updateData.treatmentGoals = data.treatmentGoals;
    }
    if (data.emergencyContactName !== undefined) {
      updateData.emergencyContactName = data.emergencyContactName;
    }
    if (data.emergencyContactPhone !== undefined) {
      updateData.emergencyContactPhone = data.emergencyContactPhone;
    }
    if (data.referralSource !== undefined) {
      updateData.referralSource = data.referralSource;
    }
    if (data.medications !== undefined) {
      updateData.medications = data.medications;
    }
    if (data.medicalHistory !== undefined) {
      updateData.medicalHistory = data.medicalHistory;
    }
    if (data.treatmentNotes !== undefined) {
      updateData.treatmentNotes = data.treatmentNotes;
    }

    return await this.prisma.intakeForm.update({
      where: { id },
      data: updateData,
    });
  }

  /**
   * Delete an intake form
   * @param id - Intake form ID to delete
   */
  async deleteIntakeForm(id: number): Promise<void> {
    await this.prisma.intakeForm.delete({
      where: { id },
    });
  }
}
