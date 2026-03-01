import { AxiosResponse } from 'axios';
export interface ApiResponse<T = any> {
    success: boolean;
    data?: T;
    error?: {
        code: string;
        message: string;
        details?: any;
    };
    requestId: string;
    timestamp: string;
}
export interface ApiErrorResponse {
    success: false;
    error: {
        code: string;
        message: string;
        details?: any;
    };
    requestId: string;
    timestamp: string;
}
export declare class ApiTestClient {
    private client;
    private baseUrl;
    constructor(baseUrl?: string);
    createTherapist(therapistData: any): Promise<AxiosResponse<ApiResponse>>;
    getTherapist(therapistId: string): Promise<AxiosResponse<ApiResponse>>;
    updateTherapist(therapistId: string, therapistData: any): Promise<AxiosResponse<ApiResponse>>;
    deleteTherapist(therapistId: string): Promise<AxiosResponse<ApiResponse>>;
    listTherapists(): Promise<AxiosResponse<ApiResponse>>;
    createTherapistProfile(therapistId: string, profileData: any): Promise<AxiosResponse<ApiResponse>>;
    getTherapistProfile(therapistId: string): Promise<AxiosResponse<ApiResponse>>;
    updateTherapistProfile(therapistId: string, profileData: any): Promise<AxiosResponse<ApiResponse>>;
    createConsultationService(therapistId: string, serviceData: any): Promise<AxiosResponse<ApiResponse>>;
    getConsultationServices(therapistId: string): Promise<AxiosResponse<ApiResponse>>;
    updateConsultationService(therapistId: string, serviceId: string, serviceData: any): Promise<AxiosResponse<ApiResponse>>;
    deleteConsultationService(therapistId: string, serviceId: string): Promise<AxiosResponse<ApiResponse>>;
    createTherapistAvailability(therapistId: string, availabilityData: any): Promise<AxiosResponse<ApiResponse>>;
    getTherapistAvailability(therapistId: string): Promise<AxiosResponse<ApiResponse>>;
    updateTherapistAvailability(therapistId: string, availabilityId: string, availabilityData: any): Promise<AxiosResponse<ApiResponse>>;
    deleteTherapistAvailability(therapistId: string, availabilityId: string): Promise<AxiosResponse<ApiResponse>>;
    createClient(clientData: any): Promise<AxiosResponse<ApiResponse>>;
    getClient(clientId: string): Promise<AxiosResponse<ApiResponse>>;
    listClients(): Promise<AxiosResponse<ApiResponse>>;
    createAppointment(appointmentData: any): Promise<AxiosResponse<ApiResponse>>;
    getAppointment(appointmentId: string): Promise<AxiosResponse<ApiResponse>>;
    listAppointments(): Promise<AxiosResponse<ApiResponse>>;
    healthCheck(): Promise<AxiosResponse>;
    waitForApiReady(maxAttempts?: number, intervalMs?: number): Promise<boolean>;
    setAuthToken(token: string): void;
    clearAuthToken(): void;
}
