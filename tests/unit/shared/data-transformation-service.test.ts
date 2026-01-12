import { DataTransformationService } from '../../../src/lib/data-transformation-service';

describe('DataTransformationService', () => {
  describe('transformTherapistToDoctor', () => {
    it('should transform therapist to doctor format', () => {
      const user = {
        id: 1,
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const therapistProfile = {
        bio: 'Licensed Therapist',
        gender: 'M',
        languagesSpoken: ['English', 'Spanish'],
        rating: 4.5,
        yearsOfExperience: 10,
        profilePhoto: '/images/therapist.jpg',
        location: 'New York, NY',
      };

      const result = DataTransformationService.transformTherapistToDoctor(user, therapistProfile);

      expect(result.doctorId).toBe('1');
      expect(result.name).toBe('John Doe');
      expect(result.email).toBe('john@example.com');
      expect(result.title).toBe('Licensed Therapist');
      expect(result.gender).toBe('M');
      expect(result.language).toContain('English');
      expect(result.rating).toBe(4.5);
      expect(result.yearsExperience).toBe(10);
    });
  });

  describe('transformClientToPatient', () => {
    it('should transform client to patient format', () => {
      const user = {
        id: 2,
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane@example.com',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const clientProfile = {
        medicalHistory: 'Anxiety disorder',
        treatmentPlan: 'Weekly therapy',
        assignedTherapistId: 1,
      };

      const result = DataTransformationService.transformClientToPatient(user, clientProfile);

      expect(result.patientId).toBe('2');
      expect(result.name).toBe('Jane Smith');
      expect(result.email).toBe('jane@example.com');
      expect(result.medicalHistory).toBe('Anxiety disorder');
      expect(result.treatmentPlan).toBe('Weekly therapy');
      expect(result.assignedTherapistId).toBe('1');
    });
  });

  describe('transformAppointmentResponse', () => {
    it('should transform appointment to API format', () => {
      const appointment = {
        id: 1,
        therapistId: 1,
        clientId: 2,
        startTime: new Date('2024-01-15T10:00:00'),
        endTime: new Date('2024-01-15T11:00:00'),
        type: 'individual',
        status: 'scheduled',
        notes: 'Initial consultation',
        videoRoomUrl: 'https://example.com/room/123',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = DataTransformationService.transformAppointmentResponse(appointment);

      expect(result.appointmentId).toBe('1');
      expect(result.doctorId).toBe('1');
      expect(result.patientId).toBe('2');
      expect(result.type).toBe('individual');
      expect(result.status).toBe('scheduled');
      expect(result.notes).toBe('Initial consultation');
    });
  });
});
