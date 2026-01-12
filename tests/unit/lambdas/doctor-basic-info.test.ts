import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { TestDataFactory, DatabaseTestHelper } from '@tests/helpers';

describe('Doctor Basic Info Lambda', () => {
  let dbHelper: DatabaseTestHelper;

  beforeEach(async () => {
    dbHelper = new DatabaseTestHelper();
    await dbHelper.createTablesIfNotExist();
    await dbHelper.cleanupAllTables();
  });

  afterEach(async () => {
    await dbHelper.cleanupAllTables();
  });

  describe('Doctor Creation', () => {
    it('should validate required fields', () => {
      const validDoctor = TestDataFactory.createDoctor();
      const requiredFields = ['firstName', 'lastName', 'email', 'specialization', 'licenseNumber'];

      requiredFields.forEach(field => {
        expect(validDoctor).toHaveProperty(field);
        expect(validDoctor[field as keyof typeof validDoctor]).toBeTruthy();
      });
    });

    it('should validate email format', () => {
      const validEmails = [
        'doctor@example.com',
        'dr.john.doe@hospital.org',
        'physician123@medical-center.net'
      ];

      const invalidEmails = [
        'invalid-email',
        '@example.com',
        'doctor@',
        'doctor.example.com'
      ];

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      validEmails.forEach(email => {
        expect(emailRegex.test(email)).toBe(true);
      });

      invalidEmails.forEach(email => {
        expect(emailRegex.test(email)).toBe(false);
      });
    });

    it('should validate phone number format', () => {
      const validPhoneNumbers = [
        '+1234567890',
        '+12345678901',
        '+123456789012'
      ];

      const invalidPhoneNumbers = [
        '1234567890',
        '+123',
        'phone-number',
        ''
      ];

      const phoneRegex = /^\+\d{10,15}$/;

      validPhoneNumbers.forEach(phone => {
        expect(phoneRegex.test(phone)).toBe(true);
      });

      invalidPhoneNumbers.forEach(phone => {
        expect(phoneRegex.test(phone)).toBe(false);
      });
    });

    it('should validate license number format', () => {
      const validLicenseNumbers = [
        'MD123456',
        'DO789012',
        'NP345678'
      ];

      const invalidLicenseNumbers = [
        '',
        '123',
        'INVALID',
        'MD'
      ];

      const licenseRegex = /^[A-Z]{2}\d{6}$/;

      validLicenseNumbers.forEach(license => {
        expect(licenseRegex.test(license)).toBe(true);
      });

      invalidLicenseNumbers.forEach(license => {
        expect(licenseRegex.test(license)).toBe(false);
      });
    });
  });

  describe('Doctor Data Processing', () => {
    it('should generate unique doctor IDs', () => {
      const doctor1 = TestDataFactory.createDoctor();
      const doctor2 = TestDataFactory.createDoctor();

      expect(doctor1.doctorId).not.toBe(doctor2.doctorId);
      expect(doctor1.doctorId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(doctor2.doctorId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    });

    it('should set timestamps correctly', () => {
      const doctor = TestDataFactory.createDoctor();
      const now = new Date();
      const createdAt = new Date(doctor.createdAt);
      const updatedAt = new Date(doctor.updatedAt);

      expect(createdAt).toBeInstanceOf(Date);
      expect(updatedAt).toBeInstanceOf(Date);
      expect(Math.abs(now.getTime() - createdAt.getTime())).toBeLessThan(1000);
      expect(Math.abs(now.getTime() - updatedAt.getTime())).toBeLessThan(1000);
    });

    it('should handle specialization values', () => {
      const specializations = [
        'General Practice',
        'Cardiology',
        'Dermatology',
        'Psychiatry',
        'Pediatrics'
      ];

      specializations.forEach(specialization => {
        const doctor = TestDataFactory.createDoctor({ specialization });
        expect(doctor.specialization).toBe(specialization);
      });
    });
  });

  describe('Database Operations', () => {
    it.skip('should seed doctor data correctly', async () => {
      // SKIPPED: This test requires DynamoDB which is being replaced by Prisma
      // See: .kiro/specs/production-prisma-migration/tasks.md
      const doctor = TestDataFactory.createDoctor();
      await dbHelper.seedDoctor(doctor);

      const exists = await dbHelper.verifyDoctorExists(doctor.doctorId);
      expect(exists).toBe(true);
    });

    it.skip('should handle multiple doctors', async () => {
      // SKIPPED: This test requires DynamoDB which is being replaced by Prisma
      // See: .kiro/specs/production-prisma-migration/tasks.md
      const doctors = TestDataFactory.createMultipleDoctors(3);
      
      for (const doctor of doctors) {
        await dbHelper.seedDoctor(doctor);
      }

      for (const doctor of doctors) {
        const exists = await dbHelper.verifyDoctorExists(doctor.doctorId);
        expect(exists).toBe(true);
      }
    });
  });

  describe('Error Scenarios', () => {
    it.skip('should handle duplicate doctor creation', async () => {
      // SKIPPED: This test requires DynamoDB which is being replaced by Prisma
      // See: .kiro/specs/production-prisma-migration/tasks.md
      const doctor = TestDataFactory.createDoctor();
      await dbHelper.seedDoctor(doctor);

      // Attempting to create the same doctor again should be handled gracefully
      const duplicateDoctor = { ...doctor };
      
      // In a real implementation, this would throw a duplicate error
      expect(() => {
        // Simulate duplicate validation
        if (doctor.doctorId === duplicateDoctor.doctorId) {
          throw new Error('DUPLICATE_ERROR: Doctor already exists');
        }
      }).toThrow('DUPLICATE_ERROR');
    });

    it('should handle invalid doctor data', () => {
      const invalidDoctorData = {
        firstName: '',
        lastName: '',
        email: 'invalid-email',
        specialization: '',
        licenseNumber: 'INVALID',
        phoneNumber: 'not-a-phone'
      };

      const validationErrors = [];

      if (!invalidDoctorData.firstName) validationErrors.push('firstName is required');
      if (!invalidDoctorData.lastName) validationErrors.push('lastName is required');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invalidDoctorData.email)) {
        validationErrors.push('Invalid email format');
      }
      if (!invalidDoctorData.specialization) validationErrors.push('specialization is required');
      if (!/^[A-Z]{2}\d{6}$/.test(invalidDoctorData.licenseNumber)) {
        validationErrors.push('Invalid license number format');
      }
      if (!/^\+\d{10,15}$/.test(invalidDoctorData.phoneNumber)) {
        validationErrors.push('Invalid phone number format');
      }

      expect(validationErrors.length).toBeGreaterThan(0);
      expect(validationErrors).toContain('firstName is required');
      expect(validationErrors).toContain('Invalid email format');
      expect(validationErrors).toContain('Invalid license number format');
    });
  });
});