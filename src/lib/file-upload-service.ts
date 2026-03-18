/**
 * File Upload Service Layer
 * Handles file record registration, access control, pre-signed URL generation,
 * document listing, and file deletion.
 */

import { PrismaClient, FileRecord } from '@prisma/client';
import { S3Client, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface RegisterFileInput {
  s3Key: string;
  url: string;
  thumbnailUrl?: string;
  mimeType: string;
  sizeBytes: number;
  context: 'chat_attachment' | 'profile_picture' | 'document_storage';
  uploaderId: number;
  linkedEntityId?: string;
  linkedEntityType?: string;
}

export class FileUploadService {
  constructor(
    private prisma: PrismaClient,
    private s3: S3Client,
    private s3BucketName: string,
  ) {}

  /**
   * Register a new file record in the database.
   * Validates that all required fields are present before creating the record.
   */
  async registerFile(data: RegisterFileInput): Promise<FileRecord> {
    const requiredFields: (keyof RegisterFileInput)[] = [
      's3Key',
      'mimeType',
      'sizeBytes',
      'context',
      'uploaderId',
    ];

    for (const field of requiredFields) {
      if (data[field] === undefined || data[field] === null) {
        throw new Error(`Missing required field: ${field}`);
      }
    }

    return await this.prisma.fileRecord.create({
      data: {
        s3Key: data.s3Key,
        url: data.url,
        thumbnailUrl: data.thumbnailUrl,
        mimeType: data.mimeType,
        sizeBytes: data.sizeBytes,
        context: data.context,
        uploaderId: data.uploaderId,
        linkedEntityId: data.linkedEntityId,
        linkedEntityType: data.linkedEntityType,
      },
    });
  }

  /**
   * Fetch a file record by ID, enforcing access control.
   * Throws 404 if not found, 403 if the requesting user is not authorized.
   */
  async getFileById(id: string, requestingUserId: number): Promise<FileRecord> {
    const record = await this.prisma.fileRecord.findUnique({ where: { id } });

    if (!record) {
      const err = new Error('File not found');
      (err as any).statusCode = 404;
      throw err;
    }

    const authorized = await this.canAccess(record, requestingUserId);
    if (!authorized) {
      const err = new Error('Access denied');
      (err as any).statusCode = 403;
      throw err;
    }

    return record;
  }

  /**
   * Generate a pre-signed S3 URL for a file record.
   * Always uses the s3Key stored in the record — never a caller-supplied key.
   * Expiry: 3600 seconds (1 hour).
   */
  async generatePresignedUrl(id: string, requestingUserId: number): Promise<string> {
    const record = await this.getFileById(id, requestingUserId);

    const command = new GetObjectCommand({
      Bucket: this.s3BucketName,
      Key: record.s3Key,
    });

    return await getSignedUrl(this.s3, command, { expiresIn: 3600 });
  }

  /**
   * List all document_storage records belonging to the given uploader.
   */
  async listDocuments(uploaderId: number): Promise<FileRecord[]> {
    return await this.prisma.fileRecord.findMany({
      where: {
        uploaderId,
        context: 'document_storage',
      },
    });
  }

  /**
   * Delete a file record and its corresponding S3 object.
   * Only the owner (uploader) may delete a file.
   * Throws 404 if not found, 403 if the requesting user is not the owner.
   */
  async deleteFile(id: string, requestingUserId: number): Promise<void> {
    const record = await this.prisma.fileRecord.findUnique({ where: { id } });

    if (!record) {
      const err = new Error('File not found');
      (err as any).statusCode = 404;
      throw err;
    }

    if (record.uploaderId !== requestingUserId) {
      const err = new Error('Access denied');
      (err as any).statusCode = 403;
      throw err;
    }

    // Delete the S3 object first, then the DB record
    await this.s3.send(
      new DeleteObjectCommand({
        Bucket: this.s3BucketName,
        Key: record.s3Key,
      }),
    );

    await this.prisma.fileRecord.delete({ where: { id } });
  }

  /**
   * Determine whether requestingUserId is authorized to access the given file record.
   * Returns true if:
   *   - requestingUserId is the uploader, OR
   *   - a ClientProfile row links the two users as therapist-client (either direction)
   */
  private async canAccess(fileRecord: FileRecord, requestingUserId: number): Promise<boolean> {
    if (requestingUserId === fileRecord.uploaderId) {
      return true;
    }

    // Check therapist-client relationship in either direction:
    // 1. requestingUser is the therapist of the uploader (uploader is a client)
    // 2. requestingUser is the client of the uploader (uploader is a therapist)
    const relationship = await this.prisma.clientProfile.findFirst({
      where: {
        OR: [
          // requestingUser is therapist, uploader is client
          {
            userId: fileRecord.uploaderId,
            assignedTherapistId: requestingUserId,
          },
          // requestingUser is client, uploader is therapist
          {
            userId: requestingUserId,
            assignedTherapistId: fileRecord.uploaderId,
          },
        ],
      },
    });

    return relationship !== null;
  }
}
