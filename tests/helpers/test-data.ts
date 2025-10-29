import { v4 as uuidv4 } from 'uuid';

export interface TestDoctor {
  doctorId: string;
  firstName: string;
  lastName: string;
  email: string;
  specialization: string;
  licenseNumber: string;
  phoneNumber: string;
  createdAt: string;
  updatedAt: string;
}

export interface TestPatient {
  patientId: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  dateOfBirth: string;
  createdAt: string;
  updatedAt: string;
}

export interface TestConsultationService {
  serviceId: string;
  doctorId: string;
  serviceName: string;
  description: string;
  duration: number;
  price: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TestDoctorAvailability {
  availabilityId: string;
  doctorId: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export class TestDataFactory {
  static createDoctor(overrides: Partial<TestDoctor> = {}): TestDoctor {
    const now = new Date().toISOString();
    return {
      doctorId: uuidv4(),
      firstName: 'John',
      lastName: 'Doe',
      email: 'john.doe@example.com',
      specialization: 'General Practice',
      licenseNumber: 'MD123456',
      phoneNumber: '+1234567890',
      createdAt: now,
      updatedAt: now,
      ...overrides
    };
  }

  static createPatient(overrides: Partial<TestPatient> = {}): TestPatient {
    const now = new Date().toISOString();
    return {
      patientId: uuidv4(),
      firstName: 'Jane',
      lastName: 'Smith',
      email: 'jane.smith@example.com',
      phoneNumber: '+1987654321',
      dateOfBirth: '1990-01-01',
      createdAt: now,
      updatedAt: now,
      ...overrides
    };
  }

  static createConsultationService(doctorId: string, overrides: Partial<TestConsultationService> = {}): TestConsultationService {
    const now = new Date().toISOString();
    return {
      serviceId: uuidv4(),
      doctorId,
      serviceName: 'General Consultation',
      description: 'Standard consultation service',
      duration: 30,
      price: 100,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      ...overrides
    };
  }

  static createDoctorAvailability(doctorId: string, overrides: Partial<TestDoctorAvailability> = {}): TestDoctorAvailability {
    const now = new Date().toISOString();
    return {
      availabilityId: uuidv4(),
      doctorId,
      dayOfWeek: 'Monday',
      startTime: '09:00',
      endTime: '17:00',
      isAvailable: true,
      createdAt: now,
      updatedAt: now,
      ...overrides
    };
  }

  static createMultipleDoctors(count: number): TestDoctor[] {
    return Array.from({ length: count }, (_, index) => 
      this.createDoctor({
        firstName: `Doctor${index + 1}`,
        email: `doctor${index + 1}@example.com`,
        licenseNumber: `MD${String(index + 1).padStart(6, '0')}`
      })
    );
  }

  static createMultiplePatients(count: number): TestPatient[] {
    return Array.from({ length: count }, (_, index) => 
      this.createPatient({
        firstName: `Patient${index + 1}`,
        email: `patient${index + 1}@example.com`
      })
    );
  }
}