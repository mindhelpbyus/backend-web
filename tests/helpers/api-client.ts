import axios, { AxiosInstance, AxiosResponse } from 'axios';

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

export class ApiTestClient {
  private client: AxiosInstance;
  private baseUrl: string;

  constructor(baseUrl: string = 'http://localhost:8080') {
    this.baseUrl = baseUrl;
    this.client = axios.create({
      baseURL: baseUrl,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }

  // Therapist Basic Info API
  async createTherapist(therapistData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.post('/api-proxy/therapists', therapistData);
  }

  async getTherapist(therapistId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get(`/api-proxy/therapists/${therapistId}`);
  }

  async updateTherapist(therapistId: string, therapistData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.put(`/api-proxy/therapists/${therapistId}`, therapistData);
  }

  async deleteTherapist(therapistId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.delete(`/api-proxy/therapists/${therapistId}`);
  }

  async listTherapists(): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get('/api-proxy/therapists');
  }

  // Therapist Profile API
  async createTherapistProfile(therapistId: string, profileData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.post(`/api-proxy/therapists/${therapistId}/profile`, profileData);
  }

  async getTherapistProfile(therapistId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get(`/api-proxy/therapists/${therapistId}/profile`);
  }

  async updateTherapistProfile(therapistId: string, profileData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.put(`/api-proxy/therapists/${therapistId}/profile`, profileData);
  }

  // Consultation Services API
  async createConsultationService(therapistId: string, serviceData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.post(`/api-proxy/therapists/${therapistId}/services`, serviceData);
  }

  async getConsultationServices(therapistId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get(`/api-proxy/therapists/${therapistId}/services`);
  }

  async updateConsultationService(therapistId: string, serviceId: string, serviceData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.put(`/api-proxy/therapists/${therapistId}/services/${serviceId}`, serviceData);
  }

  async deleteConsultationService(therapistId: string, serviceId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.delete(`/api-proxy/therapists/${therapistId}/services/${serviceId}`);
  }

  // Therapist Availability API
  async createTherapistAvailability(therapistId: string, availabilityData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.post(`/api-proxy/therapists/${therapistId}/availability`, availabilityData);
  }

  async getTherapistAvailability(therapistId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get(`/api-proxy/therapists/${therapistId}/availability`);
  }

  async updateTherapistAvailability(therapistId: string, availabilityId: string, availabilityData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.put(`/api-proxy/therapists/${therapistId}/availability/${availabilityId}`, availabilityData);
  }

  async deleteTherapistAvailability(therapistId: string, availabilityId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.delete(`/api-proxy/therapists/${therapistId}/availability/${availabilityId}`);
  }

  // Client API
  async createClient(clientData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.post('/api-proxy/clients', clientData);
  }

  async getClient(clientId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get(`/api-proxy/clients/${clientId}`);
  }

  async listClients(): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get('/api-proxy/clients');
  }

  // Appointment API
  async createAppointment(appointmentData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.post('/api-proxy/appointments', appointmentData);
  }

  async getAppointment(appointmentId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get(`/api-proxy/appointments/${appointmentId}`);
  }

  async listAppointments(): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get('/api-proxy/appointments');
  }

  // Health check
  async healthCheck(): Promise<AxiosResponse> {
    return this.client.get('/health');
  }

  // Utility methods
  async waitForApiReady(maxAttempts: number = 30, intervalMs: number = 1000): Promise<boolean> {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await this.healthCheck();
        return true;
      } catch (error) {
        if (attempt === maxAttempts) {
          return false;
        }
        await new Promise(resolve => setTimeout(resolve, intervalMs));
      }
    }
    return false;
  }

  setAuthToken(token: string): void {
    this.client.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  }

  clearAuthToken(): void {
    delete this.client.defaults.headers.common['Authorization'];
  }
}