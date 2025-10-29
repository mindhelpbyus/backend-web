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

  // Doctor Basic Info API
  async createDoctor(doctorData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.post('/api-proxy/doctors', doctorData);
  }

  async getDoctor(doctorId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get(`/api-proxy/doctors/${doctorId}`);
  }

  async updateDoctor(doctorId: string, doctorData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.put(`/api-proxy/doctors/${doctorId}`, doctorData);
  }

  async deleteDoctor(doctorId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.delete(`/api-proxy/doctors/${doctorId}`);
  }

  async listDoctors(): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get('/api-proxy/doctors');
  }

  // Doctor Profile API
  async createDoctorProfile(doctorId: string, profileData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.post(`/api-proxy/doctors/${doctorId}/profile`, profileData);
  }

  async getDoctorProfile(doctorId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get(`/api-proxy/doctors/${doctorId}/profile`);
  }

  async updateDoctorProfile(doctorId: string, profileData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.put(`/api-proxy/doctors/${doctorId}/profile`, profileData);
  }

  // Consultation Services API
  async createConsultationService(doctorId: string, serviceData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.post(`/api-proxy/doctors/${doctorId}/services`, serviceData);
  }

  async getConsultationServices(doctorId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get(`/api-proxy/doctors/${doctorId}/services`);
  }

  async updateConsultationService(doctorId: string, serviceId: string, serviceData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.put(`/api-proxy/doctors/${doctorId}/services/${serviceId}`, serviceData);
  }

  async deleteConsultationService(doctorId: string, serviceId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.delete(`/api-proxy/doctors/${doctorId}/services/${serviceId}`);
  }

  // Doctor Availability API
  async createDoctorAvailability(doctorId: string, availabilityData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.post(`/api-proxy/doctors/${doctorId}/availability`, availabilityData);
  }

  async getDoctorAvailability(doctorId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get(`/api-proxy/doctors/${doctorId}/availability`);
  }

  async updateDoctorAvailability(doctorId: string, availabilityId: string, availabilityData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.put(`/api-proxy/doctors/${doctorId}/availability/${availabilityId}`, availabilityData);
  }

  async deleteDoctorAvailability(doctorId: string, availabilityId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.delete(`/api-proxy/doctors/${doctorId}/availability/${availabilityId}`);
  }

  // Patient API
  async createPatient(patientData: any): Promise<AxiosResponse<ApiResponse>> {
    return this.client.post('/api-proxy/patients', patientData);
  }

  async getPatient(patientId: string): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get(`/api-proxy/patients/${patientId}`);
  }

  async listPatients(): Promise<AxiosResponse<ApiResponse>> {
    return this.client.get('/api-proxy/patients');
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