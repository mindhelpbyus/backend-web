import { v4 as uuidv4 } from 'uuid';

export interface TestTherapist {
  therapistId: string;
  firstName: string;
  lastName: string;
  email: string;
  specialization: string;
  licenseNumber: string;
  phoneNumber: string;
  createdAt: string;
  updatedAt: string;
}

export interface TestClient {
  clientId: string;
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
  therapistId: string;
  serviceName: string;
  description: string;
  duration: number;
  price: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TestTherapistAvailability {
  availabilityId: string;
  therapistId: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export class TestDataFactory {
  static createTherapist(overrides: Partial<TestTherapist> = {}): TestTherapist {
    const now = new Date().toISOString();
    return {
      therapistId: uuidv4(),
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

  static createClient(overrides: Partial<TestClient> = {}): TestClient {
    const now = new Date().toISOString();
    return {
      clientId: uuidv4(),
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

  static createConsultationService(therapistId: string, overrides: Partial<TestConsultationService> = {}): TestConsultationService {
    const now = new Date().toISOString();
    return {
      serviceId: uuidv4(),
      therapistId,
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

  static createTherapistAvailability(therapistId: string, overrides: Partial<TestTherapistAvailability> = {}): TestTherapistAvailability {
    const now = new Date().toISOString();
    return {
      availabilityId: uuidv4(),
      therapistId,
      dayOfWeek: 'Monday',
      startTime: '09:00',
      endTime: '17:00',
      isAvailable: true,
      createdAt: now,
      updatedAt: now,
      ...overrides
    };
  }

  static createMultipleTherapists(count: number): TestTherapist[] {
    return Array.from({ length: count }, (_, index) => 
      this.createTherapist({
        firstName: `Therapist${index + 1}`,
        email: `therapist${index + 1}@example.com`,
        licenseNumber: `MD${String(index + 1).padStart(6, '0')}`
      })
    );
  }

  static createMultipleClients(count: number): TestClient[] {
    return Array.from({ length: count }, (_, index) => 
      this.createClient({
        firstName: `Client${index + 1}`,
        email: `client${index + 1}@example.com`
      })
    );
  }

}
