import { DataTransformationService } from '../../../src/lib/data-transformation-service';

describe('DataTransformationService', () => {
  describe('transformTherapistToDoctor', () => {
    it('should transform therapist user and profile to doctor format', () => {
      const user = {
        id: 1,
        firstName: 'John',
        lastName: 'Smith',
        email: 'john@example.com',
        isActive: true,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-15'),
      };

      const therapistProfile = {
        bio: 'Clinical Psychologist',
        gender: 'Male',
        languagesSpoken: ['English', 'Spanish'],
        rating: 4.8,
        yearsOfExperience: 10,
        profilePhoto: '/images/john.jpg',
        location: 'New York, NY',
      };

      const result = DataTransformationService.transformTherapistToDoctor(user, therapistProfile);

      expect(result.doctorId).toBe('1');
      expect(result.name).toBe('John Smith');
      expect(result.email).toBe('john@example.com');
      expect(result.title).toBe('Clinical Psychologist');
      expect(result.gender).toBe('Male');
      expect(result.language).toEqual(['English', 'Spanish']);
      expect(result.rating).toBe(4.8);
      expect(result.yearsExperience).toBe(10);
      expect(result.imagePath).toBe('/images/john.jpg');
      expect(result.location).toBe('New York, NY');
      expect(result.isActive).toBe(true);
      expect(result.createdAt).toBe('2024-01-01T00:00:00.000Z');
      expect(result.updatedAt).toBe('2024-01-15T00:00:00.000Z');
    });

    it('should handle missing therapist profile', () => {
      const user = {
        id: 2,
        firstName: 'Jane',
        lastName: 'Doe',
        email: 'jane@example.com',
        isActive: true,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-15'),
      };

      const result = DataTransformationService.transformTherapistToDoctor(user);

      expect(result.doctorId).toBe('2');
      expect(result.name).toBe('Jane Doe');
      expect(result.email).toBe('jane@example.com');
      expect(result.title).toBe('Mental Health Professional');
      expect(result.gender).toBe('Not specified');
      expect(result.language).toEqual([]);
      expect(result.rating).toBe(0);
      expect(result.yearsExperience).toBe(0);
      expect(result.imagePath).toBe('');
      expect(result.location).toBe('');
    });

    it('should handle single-word names', () => {
      const user = {
        id: 3,
        firstName: 'Madonna',
        lastName: '',
        email: 'madonna@example.com',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = DataTransformationService.transformTherapistToDoctor(user);

      expect(result.name).toBe('Madonna');
    });

    it('should handle inactive therapists', () => {
      const user = {
        id: 4,
        firstName: 'Bob',
        lastName: 'Johnson',
        email: 'bob@example.com',
        isActive: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = DataTransformationService.transformTherapistToDoctor(user);

      expect(result.isActive).toBe(false);
    });
  });

  describe('transformTherapistsToDoctor', () => {
    it('should transform array of therapists to doctor format', () => {
      const therapists = [
        {
          id: 1,
          firstName: 'John',
          lastName: 'Smith',
          email: 'john@example.com',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          therapistProfile: {
            bio: 'Psychologist',
            gender: 'Male',
            languagesSpoken: ['English'],
            rating: 4.5,
            yearsOfExperience: 8,
            profilePhoto: '/images/john.jpg',
            location: 'NYC',
          },
        },
        {
          id: 2,
          firstName: 'Jane',
          lastName: 'Doe',
          email: 'jane@example.com',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          therapistProfile: {
            bio: 'Counselor',
            gender: 'Female',
            languagesSpoken: ['English', 'French'],
            rating: 4.8,
            yearsOfExperience: 12,
            profilePhoto: '/images/jane.jpg',
            location: 'LA',
          },
        },
      ];

      const result = DataTransformationService.transformTherapistsToDoctor(therapists);

      expect(result).toHaveLength(2);
      expect(result[0].doctorId).toBe('1');
      expect(result[0].name).toBe('John Smith');
      expect(result[1].doctorId).toBe('2');
      expect(result[1].name).toBe('Jane Doe');
    });

    it('should handle empty array', () => {
      const result = DataTransformationService.transformTherapistsToDoctor([]);

      expect(result).toEqual([]);
    });
  });

  describe('transformClientToPatient', () => {
    it('should transform client user and profile to patient format', () => {
      const user = {
        id: 10,
        firstName: 'Alice',
        lastName: 'Brown',
        email: 'alice@example.com',
        isActive: true,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-15'),
      };

      const clientProfile = {
        medicalHistory: { conditions: ['anxiety', 'depression'] },
        treatmentPlan: { goals: ['reduce anxiety', 'improve sleep'] },
        assignedTherapistId: 1,
        safetyRiskLevel: 'medium',
        safetyRiskAssessment: { suicideRisk: 'low', selfHarmRisk: 'medium' },
        emergencyContact: { name: 'John Brown', phone: '555-1234' },
        insuranceProvider: 'Blue Cross',
        insurancePolicyNumber: 'BC123456',
        insuranceGroupNumber: 'GRP789',
        preferredSessionLength: 60,
        preferredTherapyType: 'individual',
      };

      const result = DataTransformationService.transformClientToPatient(user, clientProfile);

      expect(result.patientId).toBe('10');
      expect(result.name).toBe('Alice Brown');
      expect(result.email).toBe('alice@example.com');
      expect(result.medicalHistory).toEqual({ conditions: ['anxiety', 'depression'] });
      expect(result.treatmentPlan).toEqual({ goals: ['reduce anxiety', 'improve sleep'] });
      expect(result.assignedTherapistId).toBe('1');
      expect(result.safetyRiskLevel).toBe('medium');
      expect(result.safetyRiskAssessment).toEqual({ suicideRisk: 'low', selfHarmRisk: 'medium' });
      expect(result.emergencyContact).toEqual({ name: 'John Brown', phone: '555-1234' });
      expect(result.insuranceProvider).toBe('Blue Cross');
      expect(result.insurancePolicyNumber).toBe('BC123456');
      expect(result.insuranceGroupNumber).toBe('GRP789');
      expect(result.preferredSessionLength).toBe(60);
      expect(result.preferredTherapyType).toBe('individual');
      expect(result.isActive).toBe(true);
    });

    it('should handle missing client profile', () => {
      const user = {
        id: 11,
        firstName: 'Bob',
        lastName: 'White',
        email: 'bob@example.com',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = DataTransformationService.transformClientToPatient(user);

      expect(result.patientId).toBe('11');
      expect(result.name).toBe('Bob White');
      expect(result.medicalHistory).toEqual({});
      expect(result.treatmentPlan).toEqual({});
      expect(result.assignedTherapistId).toBeNull();
      expect(result.safetyRiskLevel).toBe('low');
      expect(result.preferredSessionLength).toBe(60);
      expect(result.preferredTherapyType).toBe('individual');
    });

    it('should handle null assigned therapist ID', () => {
      const user = {
        id: 12,
        firstName: 'Carol',
        lastName: 'Green',
        email: 'carol@example.com',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const clientProfile = {
        assignedTherapistId: null,
      };

      const result = DataTransformationService.transformClientToPatient(user, clientProfile);

      expect(result.assignedTherapistId).toBeNull();
    });
  });

  describe('transformClientsToPatient', () => {
    it('should transform array of clients to patient format', () => {
      const clients = [
        {
          id: 10,
          firstName: 'Alice',
          lastName: 'Brown',
          email: 'alice@example.com',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          clientProfile: {
            medicalHistory: { conditions: ['anxiety'] },
            treatmentPlan: {},
            assignedTherapistId: 1,
            safetyRiskLevel: 'low',
            safetyRiskAssessment: {},
            emergencyContact: {},
            insuranceProvider: 'Aetna',
            insurancePolicyNumber: 'AET123',
            insuranceGroupNumber: 'GRP123',
            preferredSessionLength: 60,
            preferredTherapyType: 'individual',
          },
        },
        {
          id: 11,
          firstName: 'Bob',
          lastName: 'White',
          email: 'bob@example.com',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          clientProfile: {
            medicalHistory: { conditions: ['depression'] },
            treatmentPlan: {},
            assignedTherapistId: 2,
            safetyRiskLevel: 'medium',
            safetyRiskAssessment: {},
            emergencyContact: {},
            insuranceProvider: 'Blue Cross',
            insurancePolicyNumber: 'BC456',
            insuranceGroupNumber: 'GRP456',
            preferredSessionLength: 45,
            preferredTherapyType: 'couples',
          },
        },
      ];

      const result = DataTransformationService.transformClientsToPatient(clients);

      expect(result).toHaveLength(2);
      expect(result[0].patientId).toBe('10');
      expect(result[0].name).toBe('Alice Brown');
      expect(result[1].patientId).toBe('11');
      expect(result[1].name).toBe('Bob White');
    });
  });

  describe('transformAppointmentResponse', () => {
    it('should transform appointment to API format', () => {
      const appointment = {
        id: 100,
        therapistId: 1,
        clientId: 10,
        startTime: new Date('2024-02-01T10:00:00Z'),
        endTime: new Date('2024-02-01T11:00:00Z'),
        type: 'individual',
        status: 'scheduled',
        notes: 'Initial consultation',
        videoRoomUrl: 'https://video.example.com/room123',
        videoRoomId: 'room123',
        cancelledAt: null,
        cancelledBy: null,
        cancellationReason: null,
        createdAt: new Date('2024-01-15T00:00:00Z'),
        updatedAt: new Date('2024-01-15T00:00:00Z'),
      };

      const result = DataTransformationService.transformAppointmentResponse(appointment);

      expect(result.appointmentId).toBe('100');
      expect(result.doctorId).toBe('1');
      expect(result.patientId).toBe('10');
      expect(result.startTime).toBe('2024-02-01T10:00:00.000Z');
      expect(result.endTime).toBe('2024-02-01T11:00:00.000Z');
      expect(result.type).toBe('individual');
      expect(result.status).toBe('scheduled');
      expect(result.notes).toBe('Initial consultation');
      expect(result.videoRoomUrl).toBe('https://video.example.com/room123');
      expect(result.videoRoomId).toBe('room123');
      expect(result.cancelledAt).toBeNull();
      expect(result.cancelledBy).toBeNull();
      expect(result.cancellationReason).toBe('');
    });

    it('should handle appointment without client', () => {
      const appointment = {
        id: 101,
        therapistId: 1,
        clientId: null,
        startTime: new Date('2024-02-01T10:00:00Z'),
        endTime: new Date('2024-02-01T11:00:00Z'),
        type: 'individual',
        status: 'scheduled',
        notes: '',
        videoRoomUrl: '',
        videoRoomId: '',
        cancelledAt: null,
        cancelledBy: null,
        cancellationReason: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = DataTransformationService.transformAppointmentResponse(appointment);

      expect(result.patientId).toBeNull();
    });

    it('should handle cancelled appointment', () => {
      const appointment = {
        id: 102,
        therapistId: 1,
        clientId: 10,
        startTime: new Date('2024-02-01T10:00:00Z'),
        endTime: new Date('2024-02-01T11:00:00Z'),
        type: 'individual',
        status: 'cancelled',
        notes: '',
        videoRoomUrl: '',
        videoRoomId: '',
        cancelledAt: new Date('2024-01-30T15:00:00Z'),
        cancelledBy: 1,
        cancellationReason: 'Client requested reschedule',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = DataTransformationService.transformAppointmentResponse(appointment);

      expect(result.status).toBe('cancelled');
      expect(result.cancelledAt).toBe('2024-01-30T15:00:00.000Z');
      expect(result.cancelledBy).toBe('1');
      expect(result.cancellationReason).toBe('Client requested reschedule');
    });
  });

  describe('transformAppointmentsResponse', () => {
    it('should transform array of appointments', () => {
      const appointments = [
        {
          id: 100,
          therapistId: 1,
          clientId: 10,
          startTime: new Date('2024-02-01T10:00:00Z'),
          endTime: new Date('2024-02-01T11:00:00Z'),
          type: 'individual',
          status: 'scheduled',
          notes: 'Initial consultation',
          videoRoomUrl: 'https://video.example.com/room123',
          videoRoomId: 'room123',
          cancelledAt: null,
          cancelledBy: null,
          cancellationReason: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 101,
          therapistId: 2,
          clientId: 11,
          startTime: new Date('2024-02-02T14:00:00Z'),
          endTime: new Date('2024-02-02T15:00:00Z'),
          type: 'couples',
          status: 'confirmed',
          notes: 'Follow-up session',
          videoRoomUrl: 'https://video.example.com/room124',
          videoRoomId: 'room124',
          cancelledAt: null,
          cancelledBy: null,
          cancellationReason: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      const result = DataTransformationService.transformAppointmentsResponse(appointments);

      expect(result).toHaveLength(2);
      expect(result[0].appointmentId).toBe('100');
      expect(result[1].appointmentId).toBe('101');
    });
  });

  describe('transformClinicalNoteResponse', () => {
    it('should transform clinical note to API format', () => {
      const note = {
        id: 200,
        therapistId: 1,
        clientId: 10,
        appointmentId: 100,
        noteType: 'SOAP',
        subjective: 'Client reports feeling anxious',
        objective: 'Client appeared calm during session',
        assessment: 'Anxiety disorder, moderate severity',
        plan: 'Continue CBT, prescribe medication',
        diagnoses: ['F41.1', 'F32.9'],
        isSigned: true,
        signedAt: new Date('2024-02-01T12:00:00Z'),
        signedBy: 1,
        addendums: [{ date: '2024-02-02', content: 'Follow-up note' }],
        createdAt: new Date('2024-02-01T11:00:00Z'),
        updatedAt: new Date('2024-02-01T11:00:00Z'),
      };

      const result = DataTransformationService.transformClinicalNoteResponse(note);

      expect(result.noteId).toBe('200');
      expect(result.doctorId).toBe('1');
      expect(result.patientId).toBe('10');
      expect(result.appointmentId).toBe('100');
      expect(result.noteType).toBe('SOAP');
      expect(result.subjective).toBe('Client reports feeling anxious');
      expect(result.objective).toBe('Client appeared calm during session');
      expect(result.assessment).toBe('Anxiety disorder, moderate severity');
      expect(result.plan).toBe('Continue CBT, prescribe medication');
      expect(result.diagnoses).toEqual(['F41.1', 'F32.9']);
      expect(result.isSigned).toBe(true);
      expect(result.signedAt).toBe('2024-02-01T12:00:00.000Z');
      expect(result.signedBy).toBe('1');
      expect(result.addendums).toHaveLength(1);
    });

    it('should handle unsigned clinical note', () => {
      const note = {
        id: 201,
        therapistId: 1,
        clientId: 10,
        appointmentId: 100,
        noteType: 'DAP',
        subjective: 'Client reports improvement',
        objective: 'Vital signs stable',
        assessment: 'Progress noted',
        plan: 'Continue current treatment',
        diagnoses: [],
        isSigned: false,
        signedAt: null,
        signedBy: null,
        addendums: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = DataTransformationService.transformClinicalNoteResponse(note);

      expect(result.isSigned).toBe(false);
      expect(result.signedAt).toBeNull();
      expect(result.signedBy).toBeNull();
    });
  });

  describe('transformClinicalNotesResponse', () => {
    it('should transform array of clinical notes', () => {
      const notes = [
        {
          id: 200,
          therapistId: 1,
          clientId: 10,
          appointmentId: 100,
          noteType: 'SOAP',
          subjective: 'Client reports feeling anxious',
          objective: 'Client appeared calm',
          assessment: 'Anxiety disorder',
          plan: 'Continue CBT',
          diagnoses: ['F41.1'],
          isSigned: true,
          signedAt: new Date(),
          signedBy: 1,
          addendums: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 201,
          therapistId: 1,
          clientId: 10,
          appointmentId: 101,
          noteType: 'DAP',
          subjective: 'Client reports improvement',
          objective: 'Vital signs stable',
          assessment: 'Progress noted',
          plan: 'Continue treatment',
          diagnoses: [],
          isSigned: false,
          signedAt: null,
          signedBy: null,
          addendums: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      const result = DataTransformationService.transformClinicalNotesResponse(notes);

      expect(result).toHaveLength(2);
      expect(result[0].noteId).toBe('200');
      expect(result[1].noteId).toBe('201');
    });
  });

  describe('transformPaginatedResponse', () => {
    it('should transform paginated response with items', () => {
      const items = [
        { id: 1, name: 'Item 1' },
        { id: 2, name: 'Item 2' },
      ];

      const result = DataTransformationService.transformPaginatedResponse(
        items,
        100,
        (item) => ({ ...item, transformed: true })
      );

      expect(result.items).toHaveLength(2);
      expect(result.items[0]).toEqual({ id: 1, name: 'Item 1', transformed: true });
      expect(result.items[1]).toEqual({ id: 2, name: 'Item 2', transformed: true });
      expect(result.total).toBe(100);
    });

    it('should handle empty paginated response', () => {
      const result = DataTransformationService.transformPaginatedResponse(
        [],
        0,
        (item) => item
      );

      expect(result.items).toEqual([]);
      expect(result.total).toBe(0);
    });
  });

  describe('transformErrorResponse', () => {
    it('should transform error object to response format', () => {
      const error = new Error('Database connection failed');

      const result = DataTransformationService.transformErrorResponse(error, 500);

      expect(result.error.statusCode).toBe(500);
      expect(result.error.message).toBe('Database connection failed');
      expect(result.error.timestamp).toBeDefined();
    });

    it('should handle string error', () => {
      const result = DataTransformationService.transformErrorResponse('Not found', 404);

      expect(result.error.statusCode).toBe(404);
      expect(result.error.message).toBe('Not found');
    });

    it('should use default status code', () => {
      const result = DataTransformationService.transformErrorResponse('Unknown error');

      expect(result.error.statusCode).toBe(500);
    });
  });

  describe('validateTransformation', () => {
    it('should validate transformation with all required fields', () => {
      const transformed = {
        doctorId: '1',
        name: 'John Smith',
        email: 'john@example.com',
        isActive: true,
      };

      const result = DataTransformationService.validateTransformation(transformed, [
        'doctorId',
        'name',
        'email',
      ]);

      expect(result).toBe(true);
    });

    it('should fail validation with missing required fields', () => {
      const transformed = {
        doctorId: '1',
        name: 'John Smith',
      };

      const result = DataTransformationService.validateTransformation(transformed, [
        'doctorId',
        'name',
        'email',
        'isActive',
      ]);

      expect(result).toBe(false);
    });

    it('should pass validation with empty required fields array', () => {
      const transformed = { doctorId: '1' };

      const result = DataTransformationService.validateTransformation(transformed, []);

      expect(result).toBe(true);
    });
  });

  describe('Data transformation accuracy - Round trip properties', () => {
    it('should preserve therapist data through transformation', () => {
      const user = {
        id: 1,
        firstName: 'John',
        lastName: 'Smith',
        email: 'john@example.com',
        isActive: true,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-15'),
      };

      const therapistProfile = {
        bio: 'Clinical Psychologist',
        gender: 'Male',
        languagesSpoken: ['English', 'Spanish'],
        rating: 4.8,
        yearsOfExperience: 10,
        profilePhoto: '/images/john.jpg',
        location: 'New York, NY',
      };

      const transformed = DataTransformationService.transformTherapistToDoctor(user, therapistProfile);

      // Verify essential fields are preserved
      expect(transformed.doctorId).toBe(user.id.toString());
      expect(transformed.name).toContain(user.firstName);
      expect(transformed.name).toContain(user.lastName);
      expect(transformed.email).toBe(user.email);
      expect(transformed.isActive).toBe(user.isActive);
      expect(transformed.yearsExperience).toBe(therapistProfile.yearsOfExperience);
      expect(transformed.rating).toBe(therapistProfile.rating);
    });

    it('should preserve client data through transformation', () => {
      const user = {
        id: 10,
        firstName: 'Alice',
        lastName: 'Brown',
        email: 'alice@example.com',
        isActive: true,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-15'),
      };

      const clientProfile = {
        medicalHistory: { conditions: ['anxiety'] },
        treatmentPlan: { goals: ['reduce anxiety'] },
        assignedTherapistId: 1,
        safetyRiskLevel: 'medium',
        safetyRiskAssessment: {},
        emergencyContact: {},
        insuranceProvider: 'Blue Cross',
        insurancePolicyNumber: 'BC123456',
        insuranceGroupNumber: 'GRP789',
        preferredSessionLength: 60,
        preferredTherapyType: 'individual',
      };

      const transformed = DataTransformationService.transformClientToPatient(user, clientProfile);

      // Verify essential fields are preserved
      expect(transformed.patientId).toBe(user.id.toString());
      expect(transformed.name).toContain(user.firstName);
      expect(transformed.name).toContain(user.lastName);
      expect(transformed.email).toBe(user.email);
      expect(transformed.isActive).toBe(user.isActive);
      expect(transformed.assignedTherapistId).toBe(clientProfile.assignedTherapistId.toString());
      expect(transformed.safetyRiskLevel).toBe(clientProfile.safetyRiskLevel);
    });

    it('should preserve appointment data through transformation', () => {
      const appointment = {
        id: 100,
        therapistId: 1,
        clientId: 10,
        startTime: new Date('2024-02-01T10:00:00Z'),
        endTime: new Date('2024-02-01T11:00:00Z'),
        type: 'individual',
        status: 'scheduled',
        notes: 'Initial consultation',
        videoRoomUrl: 'https://video.example.com/room123',
        videoRoomId: 'room123',
        cancelledAt: null,
        cancelledBy: null,
        cancellationReason: null,
        createdAt: new Date('2024-01-15T00:00:00Z'),
        updatedAt: new Date('2024-01-15T00:00:00Z'),
      };

      const transformed = DataTransformationService.transformAppointmentResponse(appointment);

      // Verify essential fields are preserved
      expect(transformed.appointmentId).toBe(appointment.id.toString());
      expect(transformed.doctorId).toBe(appointment.therapistId.toString());
      expect(transformed.patientId).toBe(appointment.clientId.toString());
      expect(transformed.type).toBe(appointment.type);
      expect(transformed.status).toBe(appointment.status);
      expect(transformed.notes).toBe(appointment.notes);
    });
  });
});
