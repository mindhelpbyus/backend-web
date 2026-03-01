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
export declare class TestDataFactory {
    static createTherapist(overrides?: Partial<TestTherapist>): TestTherapist;
    static createClient(overrides?: Partial<TestClient>): TestClient;
    static createConsultationService(therapistId: string, overrides?: Partial<TestConsultationService>): TestConsultationService;
    static createTherapistAvailability(therapistId: string, overrides?: Partial<TestTherapistAvailability>): TestTherapistAvailability;
    static createMultipleTherapists(count: number): TestTherapist[];
    static createMultipleClients(count: number): TestClient[];
}
