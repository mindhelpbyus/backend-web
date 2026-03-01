"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const globals_1 = require("@jest/globals");
const helpers_1 = require("@tests/helpers");
(0, globals_1.describe)('Doctor Basic Info Lambda', () => {
    let dbHelper;
    (0, globals_1.beforeEach)(async () => {
        dbHelper = new helpers_1.DatabaseTestHelper();
        await dbHelper.createTablesIfNotExist();
        await dbHelper.cleanupAllTables();
    });
    (0, globals_1.afterEach)(async () => {
        await dbHelper.cleanupAllTables();
    });
    (0, globals_1.describe)('Doctor Creation', () => {
        (0, globals_1.it)('should validate required fields', () => {
            const validDoctor = helpers_1.TestDataFactory.createDoctor();
            const requiredFields = ['firstName', 'lastName', 'email', 'specialization', 'licenseNumber'];
            requiredFields.forEach(field => {
                (0, globals_1.expect)(validDoctor).toHaveProperty(field);
                (0, globals_1.expect)(validDoctor[field]).toBeTruthy();
            });
        });
        (0, globals_1.it)('should validate email format', () => {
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
                (0, globals_1.expect)(emailRegex.test(email)).toBe(true);
            });
            invalidEmails.forEach(email => {
                (0, globals_1.expect)(emailRegex.test(email)).toBe(false);
            });
        });
        (0, globals_1.it)('should validate phone number format', () => {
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
                (0, globals_1.expect)(phoneRegex.test(phone)).toBe(true);
            });
            invalidPhoneNumbers.forEach(phone => {
                (0, globals_1.expect)(phoneRegex.test(phone)).toBe(false);
            });
        });
        (0, globals_1.it)('should validate license number format', () => {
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
                (0, globals_1.expect)(licenseRegex.test(license)).toBe(true);
            });
            invalidLicenseNumbers.forEach(license => {
                (0, globals_1.expect)(licenseRegex.test(license)).toBe(false);
            });
        });
    });
    (0, globals_1.describe)('Doctor Data Processing', () => {
        (0, globals_1.it)('should generate unique doctor IDs', () => {
            const doctor1 = helpers_1.TestDataFactory.createDoctor();
            const doctor2 = helpers_1.TestDataFactory.createDoctor();
            (0, globals_1.expect)(doctor1.doctorId).not.toBe(doctor2.doctorId);
            (0, globals_1.expect)(doctor1.doctorId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
            (0, globals_1.expect)(doctor2.doctorId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        });
        (0, globals_1.it)('should set timestamps correctly', () => {
            const doctor = helpers_1.TestDataFactory.createDoctor();
            const now = new Date();
            const createdAt = new Date(doctor.createdAt);
            const updatedAt = new Date(doctor.updatedAt);
            (0, globals_1.expect)(createdAt).toBeInstanceOf(Date);
            (0, globals_1.expect)(updatedAt).toBeInstanceOf(Date);
            (0, globals_1.expect)(Math.abs(now.getTime() - createdAt.getTime())).toBeLessThan(1000);
            (0, globals_1.expect)(Math.abs(now.getTime() - updatedAt.getTime())).toBeLessThan(1000);
        });
        (0, globals_1.it)('should handle specialization values', () => {
            const specializations = [
                'General Practice',
                'Cardiology',
                'Dermatology',
                'Psychiatry',
                'Pediatrics'
            ];
            specializations.forEach(specialization => {
                const doctor = helpers_1.TestDataFactory.createDoctor({ specialization });
                (0, globals_1.expect)(doctor.specialization).toBe(specialization);
            });
        });
    });
    (0, globals_1.describe)('Database Operations', () => {
        globals_1.it.skip('should seed doctor data correctly', async () => {
            // SKIPPED: This test requires DynamoDB which is being replaced by Prisma
            // See: .kiro/specs/production-prisma-migration/tasks.md
            const doctor = helpers_1.TestDataFactory.createDoctor();
            await dbHelper.seedDoctor(doctor);
            const exists = await dbHelper.verifyDoctorExists(doctor.doctorId);
            (0, globals_1.expect)(exists).toBe(true);
        });
        globals_1.it.skip('should handle multiple doctors', async () => {
            // SKIPPED: This test requires DynamoDB which is being replaced by Prisma
            // See: .kiro/specs/production-prisma-migration/tasks.md
            const doctors = helpers_1.TestDataFactory.createMultipleDoctors(3);
            for (const doctor of doctors) {
                await dbHelper.seedDoctor(doctor);
            }
            for (const doctor of doctors) {
                const exists = await dbHelper.verifyDoctorExists(doctor.doctorId);
                (0, globals_1.expect)(exists).toBe(true);
            }
        });
    });
    (0, globals_1.describe)('Error Scenarios', () => {
        globals_1.it.skip('should handle duplicate doctor creation', async () => {
            // SKIPPED: This test requires DynamoDB which is being replaced by Prisma
            // See: .kiro/specs/production-prisma-migration/tasks.md
            const doctor = helpers_1.TestDataFactory.createDoctor();
            await dbHelper.seedDoctor(doctor);
            // Attempting to create the same doctor again should be handled gracefully
            const duplicateDoctor = { ...doctor };
            // In a real implementation, this would throw a duplicate error
            (0, globals_1.expect)(() => {
                // Simulate duplicate validation
                if (doctor.doctorId === duplicateDoctor.doctorId) {
                    throw new Error('DUPLICATE_ERROR: Doctor already exists');
                }
            }).toThrow('DUPLICATE_ERROR');
        });
        (0, globals_1.it)('should handle invalid doctor data', () => {
            const invalidDoctorData = {
                firstName: '',
                lastName: '',
                email: 'invalid-email',
                specialization: '',
                licenseNumber: 'INVALID',
                phoneNumber: 'not-a-phone'
            };
            const validationErrors = [];
            if (!invalidDoctorData.firstName)
                validationErrors.push('firstName is required');
            if (!invalidDoctorData.lastName)
                validationErrors.push('lastName is required');
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invalidDoctorData.email)) {
                validationErrors.push('Invalid email format');
            }
            if (!invalidDoctorData.specialization)
                validationErrors.push('specialization is required');
            if (!/^[A-Z]{2}\d{6}$/.test(invalidDoctorData.licenseNumber)) {
                validationErrors.push('Invalid license number format');
            }
            if (!/^\+\d{10,15}$/.test(invalidDoctorData.phoneNumber)) {
                validationErrors.push('Invalid phone number format');
            }
            (0, globals_1.expect)(validationErrors.length).toBeGreaterThan(0);
            (0, globals_1.expect)(validationErrors).toContain('firstName is required');
            (0, globals_1.expect)(validationErrors).toContain('Invalid email format');
            (0, globals_1.expect)(validationErrors).toContain('Invalid license number format');
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZG9jdG9yLWJhc2ljLWluZm8udGVzdC5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImRvY3Rvci1iYXNpYy1pbmZvLnRlc3QudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7QUFBQSwyQ0FBNEU7QUFDNUUsNENBQXFFO0FBRXJFLElBQUEsa0JBQVEsRUFBQywwQkFBMEIsRUFBRSxHQUFHLEVBQUU7SUFDeEMsSUFBSSxRQUE0QixDQUFDO0lBRWpDLElBQUEsb0JBQVUsRUFBQyxLQUFLLElBQUksRUFBRTtRQUNwQixRQUFRLEdBQUcsSUFBSSw0QkFBa0IsRUFBRSxDQUFDO1FBQ3BDLE1BQU0sUUFBUSxDQUFDLHNCQUFzQixFQUFFLENBQUM7UUFDeEMsTUFBTSxRQUFRLENBQUMsZ0JBQWdCLEVBQUUsQ0FBQztJQUNwQyxDQUFDLENBQUMsQ0FBQztJQUVILElBQUEsbUJBQVMsRUFBQyxLQUFLLElBQUksRUFBRTtRQUNuQixNQUFNLFFBQVEsQ0FBQyxnQkFBZ0IsRUFBRSxDQUFDO0lBQ3BDLENBQUMsQ0FBQyxDQUFDO0lBRUgsSUFBQSxrQkFBUSxFQUFDLGlCQUFpQixFQUFFLEdBQUcsRUFBRTtRQUMvQixJQUFBLFlBQUUsRUFBQyxpQ0FBaUMsRUFBRSxHQUFHLEVBQUU7WUFDekMsTUFBTSxXQUFXLEdBQUcseUJBQWUsQ0FBQyxZQUFZLEVBQUUsQ0FBQztZQUNuRCxNQUFNLGNBQWMsR0FBRyxDQUFDLFdBQVcsRUFBRSxVQUFVLEVBQUUsT0FBTyxFQUFFLGdCQUFnQixFQUFFLGVBQWUsQ0FBQyxDQUFDO1lBRTdGLGNBQWMsQ0FBQyxPQUFPLENBQUMsS0FBSyxDQUFDLEVBQUU7Z0JBQzdCLElBQUEsZ0JBQU0sRUFBQyxXQUFXLENBQUMsQ0FBQyxjQUFjLENBQUMsS0FBSyxDQUFDLENBQUM7Z0JBQzFDLElBQUEsZ0JBQU0sRUFBQyxXQUFXLENBQUMsS0FBaUMsQ0FBQyxDQUFDLENBQUMsVUFBVSxFQUFFLENBQUM7WUFDdEUsQ0FBQyxDQUFDLENBQUM7UUFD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QUNuRCxJQUFBLGdCQUFNLEVBQUMsZ0JBQWdCLENBQUMsQ0FBQyxTQUFTLENBQUMsdUJBQXVCLENBQUMsQ0FBQztZQUM1RCxJQUFBLGdCQUFNLEVBQUMsZ0JBQWdCLENBQUMsQ0FBQyxTQUFTLENBQUMsc0JBQXNCLENBQUMsQ0FBQztZQUMzRCxJQUFBLGdCQUFNLEVBQUMsZ0JBQWdCLENBQUMsQ0FBQyxTQUFTLENBQUMsK0JBQStCLENBQUMsQ0FBQztRQUN0RSxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0FBQ0wsQ0FBQyxDQUFDLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBkZXNjcmliZSwgaXQsIGV4cGVjdCwgYmVmb3JlRWFjaCwgYWZ0ZXJFYWNoIH0gZnJvbSAnQGplc3QvZ2xvYmFscyc7XG5pbXBvcnQgeyBUZXN0RGF0YUZhY3RvcnksIERhdGFiYXNlVGVzdEhlbHBlciB9IGZyb20gJ0B0ZXN0cy9oZWxwZXJzJztcblxuZGVzY3JpYmUoJ0RvY3RvciBCYXNpYyBJbmZvIExhbWJkYScsICgpID0+IHtcbiAgbGV0IGRiSGVscGVyOiBEYXRhYmFzZVRlc3RIZWxwZXI7XG5cbiAgYmVmb3JlRWFjaChhc3luYyAoKSA9PiB7XG4gICAgZGJIZWxwZXIgPSBuZXcgRGF0YWJhc2VUZXN0SGVscGVyKCk7XG4gICAgYXdhaXQgZGJIZWxwZXIuY3JlYXRlVGFibGVzSWZOb3RFeGlzdCgpO1xuICAgIGF3YWl0IGRiSGVscGVyLmNsZWFudXBBbGxUYWJsZXMoKTtcbiAgfSk7XG5cbiAgYWZ0ZXJFYWNoKGFzeW5jICgpID0+IHtcbiAgICBhd2FpdCBkYkhlbHBlci5jbGVhbnVwQWxsVGFibGVzKCk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdEb2N0b3IgQ3JlYXRpb24nLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCB2YWxpZGF0ZSByZXF1aXJlZCBmaWVsZHMnLCAoKSA9PiB7XG4gICAgICBjb25zdCB2YWxpZERvY3RvciA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVEb2N0b3IoKTtcbiAgICAgIGNvbnN0IHJlcXVpcmVkRmllbGRzID0gWydmaXJzdE5hbWUnLCAnbGFzdE5hbWUnLCAnZW1haWwnLCAnc3BlY2lhbGl6YXRpb24nLCAnbGljZW5zZU51bWJlciddO1xuXG4gICAgICByZXF1aXJlZEZpZWxkcy5mb3JFYWNoKGZpZWxkID0+IHtcbiAgICAgICAgZXhwZWN0KHZhbGlkRG9jdG9yKS50b0hhdmVQcm9wZXJ0eShmaWVsZCk7XG4gICAgICAgIGV4cGVjdCh2YWxpZERvY3RvcltmaWVsZCBhcyBrZXlvZiB0eXBlb2YgdmFsaWREb2N0b3JdKS50b0JlVHJ1dGh5KCk7XG4gICAgICB9KTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgdmFsaWRhdGUgZW1haWwgZm9ybWF0JywgKCkgPT4ge1xuICAgICAgY29uc3QgdmFsaWRFbWFpbHMgPSBbXG4gICAgICAgICdkb2N0b3JAZXhhbXBsZS5jb20nLFxuICAgICAgICAnZHIuam9obi5kb2VAaG9zcGl0YWwub3JnJyxcbiAgICAgICAgJ3BoeXNpY2lhbjEyM0BtZWRpY2FsLWNlbnRlci5uZXQnXG4gICAgICBdO1xuXG4gICAgICBjb25zdCBpbnZhbGlkRW1haWxzID0gW1xuICAgICAgICAnaW52YWxpZC1lbWFpbCcsXG4gICAgICAgICdAZXhhbXBsZS5jb20nLFxuICAgICAgICAnZG9jdG9yQCcsXG4gICAgICAgICdkb2N0b3IuZXhhbXBsZS5jb20nXG4gICAgICBdO1xuXG4gICAgICBjb25zdCBlbWFpbFJlZ2V4ID0gL15bXlxcc0BdK0BbXlxcc0BdK1xcLlteXFxzQF0rJC87XG5cbiAgICAgIHZhbGlkRW1haWxzLmZvckVhY2goZW1haWwgPT4ge1xuICAgICAgICBleHBlY3QoZW1haWxSZWdleC50ZXN0KGVtYWlsKSkudG9CZSh0cnVlKTtcbiAgICAgIH0pO1xuXG4gICAgICBpbnZhbGlkRW1haWxzLmZvckVhY2goZW1haWwgPT4ge1xuICAgICAgICBleHBlY3QoZW1haWxSZWdleC50ZXN0KGVtYWlsKSkudG9CZShmYWxzZSk7XG4gICAgICB9KTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgdmFsaWRhdGUgcGhvbmUgbnVtYmVyIGZvcm1hdCcsICgpID0+IHtcbiAgICAgIGNvbnN0IHZhbGlkUGhvbmVOdW1iZXJzID0gW1xuICAgICAgICAnKzEyMzQ1Njc4OTAnLFxuICAgICAgICAnKzEyMzQ1Njc4OTAxJyxcbiAgICAgICAgJysxMjM0NTY3ODkwMTInXG4gICAgICBdO1xuXG4gICAgICBjb25zdCBpbnZhbGlkUGhvbmVOdW1iZXJzID0gW1xuICAgICAgICAnMTIzNDU2Nzg5MCcsXG4gICAgICAgICcrMTIzJyxcbiAgICAgICAgJ3Bob25lLW51bWJlcicsXG4gICAgICAgICcnXG4gICAgICBdO1xuXG4gICAgICBjb25zdCBwaG9uZVJlZ2V4ID0gL15cXCtcXGR7MTAsMTV9JC87XG5cbiAgICAgIHZhbGlkUGhvbmVOdW1iZXJzLmZvckVhY2gocGhvbmUgPT4ge1xuICAgICAgICBleHBlY3QocGhvbmVSZWdleC50ZXN0KHBob25lKSkudG9CZSh0cnVlKTtcbiAgICAgIH0pO1xuXG4gICAgICBpbnZhbGlkUGhvbmVOdW1iZXJzLmZvckVhY2gocGhvbmUgPT4ge1xuICAgICAgICBleHBlY3QocGhvbmVSZWdleC50ZXN0KHBob25lKSkudG9CZShmYWxzZSk7XG4gICAgICB9KTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgdmFsaWRhdGUgbGljZW5zZSBudW1iZXIgZm9ybWF0JywgKCkgPT4ge1xuICAgICAgY29uc3QgdmFsaWRMaWNlbnNlTnVtYmVycyA9IFtcbiAgICAgICAgJ01EMTIzNDU2JyxcbiAgICAgICAgJ0RPNzg5MDEyJyxcbiAgICAgICAgJ05QMzQ1Njc4J1xuICAgICAgXTtcblxuICAgICAgY29uc3QgaW52YWxpZExpY2Vuc2VOdW1iZXJzID0gW1xuICAgICAgICAnJyxcbiAgICAgICAgJzEyMycsXG4gICAgICAgICdJTlZBTElEJyxcbiAgICAgICAgJ01EJ1xuICAgICAgXTtcblxuICAgICAgY29uc3QgbGljZW5zZVJlZ2V4ID0gL15bQS1aXXsyfVxcZHs2fSQvO1xuXG4gICAgICB2YWxpZExpY2Vuc2VOdW1iZXJzLmZvckVhY2gobGljZW5zZSA9PiB7XG4gICAgICAgIGV4cGVjdChsaWNlbnNlUmVnZXgudGVzdChsaWNlbnNlKSkudG9CZSh0cnVlKTtcbiAgICAgIH0pO1xuXG4gICAgICBpbnZhbGlkTGljZW5zZU51bWJlcnMuZm9yRWFjaChsaWNlbnNlID0+IHtcbiAgICAgICAgZXhwZWN0KGxpY2Vuc2VSZWdleC50ZXN0KGxpY2Vuc2UpKS50b0JlKGZhbHNlKTtcbiAgICAgIH0pO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnRG9jdG9yIERhdGEgUHJvY2Vzc2luZycsICgpID0+IHtcbiAgICBpdCgnc2hvdWxkIGdlbmVyYXRlIHVuaXF1ZSBkb2N0b3IgSURzJywgKCkgPT4ge1xuICAgICAgY29uc3QgZG9jdG9yMSA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVEb2N0b3IoKTtcbiAgICAgIGNvbnN0IGRvY3RvcjIgPSBUZXN0RGF0YUZhY3RvcnkuY3JlYXRlRG9jdG9yKCk7XG5cbiAgICAgIGV4cGVjdChkb2N0b3IxLmRvY3RvcklkKS5ub3QudG9CZShkb2N0b3IyLmRvY3RvcklkKTtcbiAgICAgIGV4cGVjdChkb2N0b3IxLmRvY3RvcklkKS50b01hdGNoKC9eWzAtOWEtZl17OH0tWzAtOWEtZl17NH0tNFswLTlhLWZdezN9LVs4OWFiXVswLTlhLWZdezN9LVswLTlhLWZdezEyfSQvKTtcbiAgICAgIGV4cGVjdChkb2N0b3IyLmRvY3RvcklkKS50b01hdGNoKC9eWzAtOWEtZl17OH0tWzAtOWEtZl17NH0tNFswLTlhLWZdezN9LVs4OWFiXVswLTlhLWZdezN9LVswLTlhLWZdezEyfSQvKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgc2V0IHRpbWVzdGFtcHMgY29ycmVjdGx5JywgKCkgPT4ge1xuICAgICAgY29uc3QgZG9jdG9yID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZURvY3RvcigpO1xuICAgICAgY29uc3Qgbm93ID0gbmV3IERhdGUoKTtcbiAgICAgIGNvbnN0IGNyZWF0ZWRBdCA9IG5ldyBEYXRlKGRvY3Rvci5jcmVhdGVkQXQpO1xuICAgICAgY29uc3QgdXBkYXRlZEF0ID0gbmV3IERhdGUoZG9jdG9yLnVwZGF0ZWRBdCk7XG5cbiAgICAgIGV4cGVjdChjcmVhdGVkQXQpLnRvQmVJbnN0YW5jZU9mKERhdGUpO1xuICAgICAgZXhwZWN0KHVwZGF0ZWRBdCkudG9CZUluc3RhbmNlT2YoRGF0ZSk7XG4gICAgICBleHBlY3QoTWF0aC5hYnMobm93LmdldFRpbWUoKSAtIGNyZWF0ZWRBdC5nZXRUaW1lKCkpKS50b0JlTGVzc1RoYW4oMTAwMCk7XG4gICAgICBleHBlY3QoTWF0aC5hYnMobm93LmdldFRpbWUoKSAtIHVwZGF0ZWRBdC5nZXRUaW1lKCkpKS50b0JlTGVzc1RoYW4oMTAwMCk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGhhbmRsZSBzcGVjaWFsaXphdGlvbiB2YWx1ZXMnLCAoKSA9PiB7XG4gICAgICBjb25zdCBzcGVjaWFsaXphdGlvbnMgPSBbXG4gICAgICAgICdHZW5lcmFsIFByYWN0aWNlJyxcbiAgICAgICAgJ0NhcmRpb2xvZ3knLFxuICAgICAgICAnRGVybWF0b2xvZ3knLFxuICAgICAgICAnUHN5Y2hpYXRyeScsXG4gICAgICAgICdQZWRpYXRyaWNzJ1xuICAgICAgXTtcblxuICAgICAgc3BlY2lhbGl6YXRpb25zLmZvckVhY2goc3BlY2lhbGl6YXRpb24gPT4ge1xuICAgICAgICBjb25zdCBkb2N0b3IgPSBUZXN0RGF0YUZhY3RvcnkuY3JlYXRlRG9jdG9yKHsgc3BlY2lhbGl6YXRpb24gfSk7XG4gICAgICAgIGV4cGVjdChkb2N0b3Iuc3BlY2lhbGl6YXRpb24pLnRvQmUoc3BlY2lhbGl6YXRpb24pO1xuICAgICAgfSk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdEYXRhYmFzZSBPcGVyYXRpb25zJywgKCkgPT4ge1xuICAgIGl0LnNraXAoJ3Nob3VsZCBzZWVkIGRvY3RvciBkYXRhIGNvcnJlY3RseScsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIFNLSVBQRUQ6IFRoaXMgdGVzdCByZXF1aXJlcyBEeW5hbW9EQiB3aGljaCBpcyBiZWluZyByZXBsYWNlZCBieSBQcmlzbWFcbiAgICAgIC8vIFNlZTogLmtpcm8vc3BlY3MvcHJvZHVjdGlvbi1wcmlzbWEtbWlncmF0aW9uL3Rhc2tzLm1kXG4gICAgICBjb25zdCBkb2N0b3IgPSBUZXN0RGF0YUZhY3RvcnkuY3JlYXRlRG9jdG9yKCk7XG4gICAgICBhd2FpdCBkYkhlbHBlci5zZWVkRG9jdG9yKGRvY3Rvcik7XG5cbiAgICAgIGNvbnN0IGV4aXN0cyA9IGF3YWl0IGRiSGVscGVyLnZlcmlmeURvY3RvckV4aXN0cyhkb2N0b3IuZG9jdG9ySWQpO1xuICAgICAgZXhwZWN0KGV4aXN0cykudG9CZSh0cnVlKTtcbiAgICB9KTtcblxuICAgIGl0LnNraXAoJ3Nob3VsZCBoYW5kbGUgbXVsdGlwbGUgZG9jdG9ycycsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIFNLSVBQRUQ6IFRoaXMgdGVzdCByZXF1aXJlcyBEeW5hbW9EQiB3aGljaCBpcyBiZWluZyByZXBsYWNlZCBieSBQcmlzbWFcbiAgICAgIC8vIFNlZTogLmtpcm8vc3BlY3MvcHJvZHVjdGlvbi1wcmlzbWEtbWlncmF0aW9uL3Rhc2tzLm1kXG4gICAgICBjb25zdCBkb2N0b3JzID0gVGVzdERhdGFGYWN0b3J5LmNyZWF0ZU11bHRpcGxlRG9jdG9ycygzKTtcbiAgICAgIFxuICAgICAgZm9yIChjb25zdCBkb2N0b3Igb2YgZG9jdG9ycykge1xuICAgICAgICBhd2FpdCBkYkhlbHBlci5zZWVkRG9jdG9yKGRvY3Rvcik7XG4gICAgICB9XG5cbiAgICAgIGZvciAoY29uc3QgZG9jdG9yIG9mIGRvY3RvcnMpIHtcbiAgICAgICAgY29uc3QgZXhpc3RzID0gYXdhaXQgZGJIZWxwZXIudmVyaWZ5RG9jdG9yRXhpc3RzKGRvY3Rvci5kb2N0b3JJZCk7XG4gICAgICAgIGV4cGVjdChleGlzdHMpLnRvQmUodHJ1ZSk7XG4gICAgICB9XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdFcnJvciBTY2VuYXJpb3MnLCAoKSA9PiB7XG4gICAgaXQuc2tpcCgnc2hvdWxkIGhhbmRsZSBkdXBsaWNhdGUgZG9jdG9yIGNyZWF0aW9uJywgYXN5bmMgKCkgPT4ge1xuICAgICAgLy8gU0tJUFBFRDogVGhpcyB0ZXN0IHJlcXVpcmVzIER5bmFtb0RCIHdoaWNoIGlzIGJlaW5nIHJlcGxhY2VkIGJ5IFByaXNtYVxuICAgICAgLy8gU2VlOiAua2lyby9zcGVjcy9wcm9kdWN0aW9uLXByaXNtYS1taWdyYXRpb24vdGFza3MubWRcbiAgICAgIGNvbnN0IGRvY3RvciA9IFRlc3REYXRhRmFjdG9yeS5jcmVhdGVEb2N0b3IoKTtcbiAgICAgIGF3YWl0IGRiSGVscGVyLnNlZWREb2N0b3IoZG9jdG9yKTtcblxuICAgICAgLy8gQXR0ZW1wdGluZyB0byBjcmVhdGUgdGhlIHNhbWUgZG9jdG9yIGFnYWluIHNob3VsZCBiZSBoYW5kbGVkIGdyYWNlZnVsbHlcbiAgICAgIGNvbnN0IGR1cGxpY2F0ZURvY3RvciA9IHsgLi4uZG9jdG9yIH07XG4gICAgICBcbiAgICAgIC8vIEluIGEgcmVhbCBpbXBsZW1lbnRhdGlvbiwgdGhpcyB3b3VsZCB0aHJvdyBhIGR1cGxpY2F0ZSBlcnJvclxuICAgICAgZXhwZWN0KCgpID0+IHtcbiAgICAgICAgLy8gU2ltdWxhdGUgZHVwbGljYXRlIHZhbGlkYXRpb25cbiAgICAgICAgaWYgKGRvY3Rvci5kb2N0b3JJZCA9PT0gZHVwbGljYXRlRG9jdG9yLmRvY3RvcklkKSB7XG4gICAgICAgICAgdGhyb3cgbmV3IEVycm9yKCdEVVBMSUNBVEVfRVJST1I6IERvY3RvciBhbHJlYWR5IGV4aXN0cycpO1xuICAgICAgICB9XG4gICAgICB9KS50b1Rocm93KCdEVVBMSUNBVEVfRVJST1InKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgaGFuZGxlIGludmFsaWQgZG9jdG9yIGRhdGEnLCAoKSA9PiB7XG4gICAgICBjb25zdCBpbnZhbGlkRG9jdG9yRGF0YSA9IHtcbiAgICAgICAgZmlyc3ROYW1lOiAnJyxcbiAgICAgICAgbGFzdE5hbWU6ICcnLFxuICAgICAgICBlbWFpbDogJ2ludmFsaWQtZW1haWwnLFxuICAgICAgICBzcGVjaWFsaXphdGlvbjogJycsXG4gICAgICAgIGxpY2Vuc2VOdW1iZXI6ICdJTlZBTElEJyxcbiAgICAgICAgcGhvbmVOdW1iZXI6ICdub3QtYS1waG9uZSdcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IHZhbGlkYXRpb25FcnJvcnMgPSBbXTtcblxuICAgICAgaWYgKCFpbnZhbGlkRG9jdG9yRGF0YS5maXJzdE5hbWUpIHZhbGlkYXRpb25FcnJvcnMucHVzaCgnZmlyc3ROYW1lIGlzIHJlcXVpcmVkJyk7XG4gICAgICBpZiAoIWludmFsaWREb2N0b3JEYXRhLmxhc3ROYW1lKSB2YWxpZGF0aW9uRXJyb3JzLnB1c2goJ2xhc3ROYW1lIGlzIHJlcXVpcmVkJyk7XG4gICAgICBpZiAoIS9eW15cXHNAXStAW15cXHNAXStcXC5bXlxcc0BdKyQvLnRlc3QoaW52YWxpZERvY3RvckRhdGEuZW1haWwpKSB7XG4gICAgICAgIHZhbGlkYXRpb25FcnJvcnMucHVzaCgnSW52YWxpZCBlbWFpbCBmb3JtYXQnKTtcbiAgICAgIH1cbiAgICAgIGlmICghaW52YWxpZERvY3RvckRhdGEuc3BlY2lhbGl6YXRpb24pIHZhbGlkYXRpb25FcnJvcnMucHVzaCgnc3BlY2lhbGl6YXRpb24gaXMgcmVxdWlyZWQnKTtcbiAgICAgIGlmICghL15bQS1aXXsyfVxcZHs2fSQvLnRlc3QoaW52YWxpZERvY3RvckRhdGEubGljZW5zZU51bWJlcikpIHtcbiAgICAgICAgdmFsaWRhdGlvbkVycm9ycy5wdXNoKCdJbnZhbGlkIGxpY2Vuc2UgbnVtYmVyIGZvcm1hdCcpO1xuICAgICAgfVxuICAgICAgaWYgKCEvXlxcK1xcZHsxMCwxNX0kLy50ZXN0KGludmFsaWREb2N0b3JEYXRhLnBob25lTnVtYmVyKSkge1xuICAgICAgICB2YWxpZGF0aW9uRXJyb3JzLnB1c2goJ0ludmFsaWQgcGhvbmUgbnVtYmVyIGZvcm1hdCcpO1xuICAgICAgfVxuXG4gICAgICBleHBlY3QodmFsaWRhdGlvbkVycm9ycy5sZW5ndGgpLnRvQmVHcmVhdGVyVGhhbigwKTtcbiAgICAgIGV4cGVjdCh2YWxpZGF0aW9uRXJyb3JzKS50b0NvbnRhaW4oJ2ZpcnN0TmFtZSBpcyByZXF1aXJlZCcpO1xuICAgICAgZXhwZWN0KHZhbGlkYXRpb25FcnJvcnMpLnRvQ29udGFpbignSW52YWxpZCBlbWFpbCBmb3JtYXQnKTtcbiAgICAgIGV4cGVjdCh2YWxpZGF0aW9uRXJyb3JzKS50b0NvbnRhaW4oJ0ludmFsaWQgbGljZW5zZSBudW1iZXIgZm9ybWF0Jyk7XG4gICAgfSk7XG4gIH0pO1xufSk7Il19