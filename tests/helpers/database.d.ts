import { TestTherapist, TestClient, TestConsultationService, TestTherapistAvailability } from './test-data';
export declare class DatabaseTestHelper {
    private client;
    private config;
    createTablesIfNotExist(): Promise<void>;
    private createTableIfNotExists;
    private waitForTableActive;
    seedTherapist(therapist: TestTherapist): Promise<void>;
    seedClient(client: TestClient): Promise<void>;
    seedConsultationService(service: TestConsultationService): Promise<void>;
    seedTherapistAvailability(availability: TestTherapistAvailability): Promise<void>;
    cleanupAllTables(): Promise<void>;
    private cleanupTable;
    verifyTherapistExists(therapistId: string): Promise<boolean>;
}
