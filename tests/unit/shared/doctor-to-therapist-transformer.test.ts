import { DoctorToTherapistTransformer } from '../../../src/shared/doctor-to-therapist-transformer';

describe('DoctorToTherapistTransformer', () => {
  describe('transformDoctorToTherapist', () => {
    it('should transform basic doctor data to therapist format', () => {
      const doctorData = {
        doctorId: '123',
        name: 'John Smith',
        email: 'john@example.com',
        isActive: true,
        consultationServices: ['anxiety-disorder', 'depression'],
        languages: ['English', 'Spanish'],
        sessionLengths: [30, 45, 60],
        acceptedInsurances: ['Aetna', 'Blue Cross'],
        bio: 'Experienced therapist',
        profileImagePath: '/images/john.jpg',
        yearsOfExperience: 10,
        acceptingNewClients: true,
        timezone: 'America/New_York',
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.user).toEqual({
        email: 'john@example.com',
        firstName: 'John',
        lastName: 'Smith',
        role: 'therapist',
        isActive: true,
        organizationId: undefined,
      });

      expect(result.therapistProfile.clinicalSpecialties).toContain('Anxiety Disorders');
      expect(result.therapistProfile.clinicalSpecialties).toContain('Depression');
      expect(result.therapistProfile.languagesSpoken).toEqual(['English', 'Spanish']);
      expect(result.therapistProfile.sessionLengthsOffered).toEqual([30, 45, 60]);
      expect(result.therapistProfile.acceptedInsurances).toEqual(['Aetna', 'Blue Cross']);
      expect(result.therapistProfile.bio).toBe('Experienced therapist');
      expect(result.therapistProfile.profilePhoto).toBe('/images/john.jpg');
      expect(result.therapistProfile.yearsOfExperience).toBe(10);
      expect(result.therapistProfile.acceptingNewClients).toBe(true);
      expect(result.therapistProfile.timezone).toBe('America/New_York');
    });

    it('should handle doctor data with missing optional fields', () => {
      const doctorData = {
        doctorId: '456',
        name: 'Jane Doe',
        email: 'jane@example.com',
        isActive: true,
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.user.firstName).toBe('Jane');
      expect(result.user.lastName).toBe('Doe');
      expect(result.therapistProfile.clinicalSpecialties).toEqual([]);
      expect(result.therapistProfile.languagesSpoken).toEqual([]);
      expect(result.therapistProfile.sessionLengthsOffered).toEqual([]); // Empty when no data provided
      expect(result.therapistProfile.acceptedInsurances).toEqual([]);
      expect(result.therapistProfile.bio).toBe('');
      expect(result.therapistProfile.profilePhoto).toBe('');
      expect(result.therapistProfile.yearsOfExperience).toBeUndefined();
      expect(result.therapistProfile.acceptingNewClients).toBe(true);
      expect(result.therapistProfile.timezone).toBe('UTC'); // Default
    });

    it('should handle single-word names', () => {
      const doctorData = {
        doctorId: '789',
        name: 'Madonna',
        email: 'madonna@example.com',
        isActive: true,
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.user.firstName).toBe('Madonna');
      expect(result.user.lastName).toBe('');
    });

    it('should handle multi-word last names', () => {
      const doctorData = {
        doctorId: '101',
        name: 'Juan Carlos Garcia Lopez',
        email: 'juan@example.com',
        isActive: true,
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.user.firstName).toBe('Juan');
      expect(result.user.lastName).toBe('Carlos Garcia Lopez');
    });

    it('should map consultation services to clinical specialties', () => {
      const doctorData = {
        doctorId: '202',
        name: 'Dr. Smith',
        email: 'smith@example.com',
        isActive: true,
        consultationServices: [
          'anxiety-disorder',
          'depression',
          'ptsd',
          'couples-therapy',
          'family-therapy',
        ],
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.therapistProfile.clinicalSpecialties).toContain('Anxiety Disorders');
      expect(result.therapistProfile.clinicalSpecialties).toContain('Depression');
      expect(result.therapistProfile.clinicalSpecialties).toContain('PTSD');
      expect(result.therapistProfile.clinicalSpecialties).toContain('Couples Therapy');
      expect(result.therapistProfile.clinicalSpecialties).toContain('Family Therapy');
    });

    it('should handle consultation services as objects with name property', () => {
      const doctorData = {
        doctorId: '303',
        name: 'Dr. Johnson',
        email: 'johnson@example.com',
        isActive: true,
        consultationServices: [
          { name: 'anxiety-disorder', duration: 60 },
          { name: 'depression', duration: 45 },
        ],
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.therapistProfile.clinicalSpecialties).toContain('Anxiety Disorders');
      expect(result.therapistProfile.clinicalSpecialties).toContain('Depression');
    });

    it('should map therapeutic modalities', () => {
      const doctorData = {
        doctorId: '404',
        name: 'Dr. Williams',
        email: 'williams@example.com',
        isActive: true,
        therapeuticModalities: ['cbt', 'dbt', 'emdr', 'mindfulness'],
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.therapistProfile.therapeuticModalities).toContain('Cognitive Behavioral Therapy');
      expect(result.therapistProfile.therapeuticModalities).toContain('Dialectical Behavior Therapy');
      expect(result.therapistProfile.therapeuticModalities).toContain('EMDR');
      expect(result.therapistProfile.therapeuticModalities).toContain('Mindfulness-Based Therapy');
    });

    it('should handle session lengths from various formats', () => {
      const doctorData = {
        doctorId: '505',
        name: 'Dr. Brown',
        email: 'brown@example.com',
        isActive: true,
        sessionLengths: [30, 45, 60],
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.therapistProfile.sessionLengthsOffered).toEqual([30, 45, 60]);
    });

    it('should handle session lengths from consultation services', () => {
      const doctorData = {
        doctorId: '606',
        name: 'Dr. Davis',
        email: 'davis@example.com',
        isActive: true,
        consultationServices: [
          { name: 'anxiety-disorder', duration: 30 },
          { name: 'depression', duration: 45 },
          { name: 'ptsd', duration: 60 },
        ],
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.therapistProfile.sessionLengthsOffered).toContain(30);
      expect(result.therapistProfile.sessionLengthsOffered).toContain(45);
      expect(result.therapistProfile.sessionLengthsOffered).toContain(60);
    });

    it('should handle inactive doctors', () => {
      const doctorData = {
        doctorId: '707',
        name: 'Dr. Miller',
        email: 'miller@example.com',
        isActive: false,
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.user.isActive).toBe(false);
      expect(result.therapistProfile.acceptingNewClients).toBe(false);
    });

    it('should handle license information', () => {
      const doctorData = {
        doctorId: '808',
        name: 'Dr. Taylor',
        email: 'taylor@example.com',
        isActive: true,
        licenseNumber: 'LIC123456',
        licenseState: 'CA',
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.therapistProfile.licenseNumber).toBe('LIC123456');
      expect(result.therapistProfile.licenseState).toBe('CA');
    });

    it('should handle weekly schedule from availability data', () => {
      const doctorData = {
        doctorId: '909',
        name: 'Dr. Anderson',
        email: 'anderson@example.com',
        isActive: true,
        availability: {
          monday: [{ startTime: '09:00', endTime: '17:00' }],
          tuesday: [{ startTime: '09:00', endTime: '17:00' }],
          wednesday: [{ startTime: '09:00', endTime: '17:00' }],
        },
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.therapistProfile.weeklySchedule).toBeDefined();
      expect(result.therapistProfile.weeklySchedule?.monday).toBeDefined();
      expect(result.therapistProfile.weeklySchedule?.tuesday).toBeDefined();
      expect(result.therapistProfile.weeklySchedule?.wednesday).toBeDefined();
    });

    it('should generate email if not provided', () => {
      const doctorData = {
        doctorId: '1010',
        name: 'Dr. Thomas',
        isActive: true,
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.user.email).toContain('doctor-');
      expect(result.user.email).toContain('@example.com');
    });

    it('should handle organization ID', () => {
      const doctorData = {
        doctorId: '1111',
        name: 'Dr. Jackson',
        email: 'jackson@example.com',
        isActive: true,
        organizationId: 42,
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.user.organizationId).toBe(42);
    });

    it('should use description as bio if bio not provided', () => {
      const doctorData = {
        doctorId: '1212',
        name: 'Dr. White',
        email: 'white@example.com',
        isActive: true,
        description: 'Experienced in trauma therapy',
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.therapistProfile.bio).toBe('Experienced in trauma therapy');
    });

    it('should use profileImage as profilePhoto if profileImagePath not provided', () => {
      const doctorData = {
        doctorId: '1313',
        name: 'Dr. Harris',
        email: 'harris@example.com',
        isActive: true,
        profileImage: '/images/harris.jpg',
      };

      const result = DoctorToTherapistTransformer.transformDoctorToTherapist(doctorData);

      expect(result.therapistProfile.profilePhoto).toBe('/images/harris.jpg');
    });
  });

  describe('transformTherapistToDoctor', () => {
    it('should transform therapist data back to doctor format', () => {
      const user = {
        id: 1,
        firstName: 'John',
        lastName: 'Smith',
        email: 'john@example.com',
        isActive: true,
      };

      const therapistProfile = {
        clinicalSpecialties: ['Anxiety Disorders', 'Depression'],
        therapeuticModalities: ['CBT', 'DBT'],
        languagesSpoken: ['English', 'Spanish'],
        sessionLengthsOffered: [30, 45, 60],
        acceptedInsurances: ['Aetna', 'Blue Cross'],
        bio: 'Experienced therapist',
        profilePhoto: '/images/john.jpg',
        yearsOfExperience: 10,
        acceptingNewClients: true,
        timezone: 'America/New_York',
        licenseNumber: 'LIC123456',
        licenseState: 'CA',
        weeklySchedule: {
          monday: [{ startTime: '09:00', endTime: '17:00' }],
        },
      };

      const result = DoctorToTherapistTransformer.transformTherapistToDoctor(user, therapistProfile);

      expect(result.doctorId).toBe(1);
      expect(result.name).toBe('John Smith');
      expect(result.email).toBe('john@example.com');
      expect(result.isActive).toBe(true);
      expect(result.consultationServices).toEqual(['Anxiety Disorders', 'Depression']);
      expect(result.languages).toEqual(['English', 'Spanish']);
      expect(result.sessionLengths).toEqual([30, 45, 60]);
      expect(result.acceptedInsurances).toEqual(['Aetna', 'Blue Cross']);
      expect(result.bio).toBe('Experienced therapist');
      expect(result.profileImagePath).toBe('/images/john.jpg');
      expect(result.yearsOfExperience).toBe(10);
      expect(result.acceptingNewClients).toBe(true);
      expect(result.timezone).toBe('America/New_York');
      expect(result.licenseNumber).toBe('LIC123456');
      expect(result.licenseState).toBe('CA');
      expect(result.availability).toBeDefined();
    });

    it('should handle missing optional fields in reverse transformation', () => {
      const user = {
        id: 2,
        firstName: 'Jane',
        lastName: 'Doe',
        email: 'jane@example.com',
        isActive: true,
      };

      const therapistProfile = {
        clinicalSpecialties: [],
        therapeuticModalities: [],
        languagesSpoken: [],
        sessionLengthsOffered: [],
        acceptedInsurances: [],
        timezone: 'UTC',
      };

      const result = DoctorToTherapistTransformer.transformTherapistToDoctor(user, therapistProfile);

      expect(result.doctorId).toBe(2);
      expect(result.name).toBe('Jane Doe');
      expect(result.consultationServices).toEqual([]);
      expect(result.languages).toEqual([]);
      expect(result.sessionLengths).toEqual([]);
      expect(result.acceptedInsurances).toEqual([]);
    });
  });

  describe('Round-trip transformation', () => {
    it('should preserve data through doctor -> therapist -> doctor transformation', () => {
      const originalDoctor = {
        doctorId: '1414',
        name: 'Dr. Martin',
        email: 'martin@example.com',
        isActive: true,
        consultationServices: ['anxiety-disorder', 'depression'],
        languages: ['English', 'Spanish'],
        sessionLengths: [30, 45, 60],
        acceptedInsurances: ['Aetna', 'Blue Cross'],
        bio: 'Experienced therapist',
        profileImagePath: '/images/martin.jpg',
        yearsOfExperience: 10,
        acceptingNewClients: true,
        timezone: 'America/New_York',
        licenseNumber: 'LIC123456',
        licenseState: 'CA',
      };

      // Transform doctor to therapist
      const transformed = DoctorToTherapistTransformer.transformDoctorToTherapist(originalDoctor);

      // Create mock user and profile objects
      const mockUser = {
        id: 1,
        ...transformed.user,
      };

      // Transform back to doctor
      const backToDoctor = DoctorToTherapistTransformer.transformTherapistToDoctor(
        mockUser,
        transformed.therapistProfile
      );

      // Verify key fields are preserved
      expect(backToDoctor.name).toBe(originalDoctor.name);
      expect(backToDoctor.email).toBe(originalDoctor.email);
      expect(backToDoctor.isActive).toBe(originalDoctor.isActive);
      expect(backToDoctor.yearsOfExperience).toBe(originalDoctor.yearsOfExperience);
      expect(backToDoctor.timezone).toBe(originalDoctor.timezone);
      expect(backToDoctor.licenseNumber).toBe(originalDoctor.licenseNumber);
      expect(backToDoctor.licenseState).toBe(originalDoctor.licenseState);
    });
  });
});
