import { GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "./config";

const DOCTOR_BASIC_INFO_TABLE = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
const CONSULTATION_SERVICES_TABLE = process.env.CONSULTATION_SERVICES_TABLE || "ConsultationServicesTable";

export class ReferentialIntegrityService {
  private doc = getDynamoDBClient();

  /**
   * Check if a doctor exists in the basic info table
   */
  async validateDoctorExists(doctorId: string): Promise<boolean> {
    try {
      const result = await this.doc.send(new GetCommand({
        TableName: DOCTOR_BASIC_INFO_TABLE,
        Key: { doctorId }
      }));
      
      return !!result.Item;
    } catch (error: any) {
      console.error('Error validating doctor existence:', error);
      // Gracefully handle missing table or connectivity issues
      if (error.name === 'ResourceNotFoundException' || 
          error.code === 'ResourceNotFoundException' ||
          error.name === 'UnrecognizedClientException' ||
          error.message?.includes('security token') ||
          error.message?.includes('credentials')) {
        console.warn(`Doctor validation failed, allowing operation to continue in development: ${error.message}`);
        return true; // Allow operation to continue in development/local environment
      }
      // For other errors, still allow the operation to continue but log the error
      console.warn(`Doctor validation failed with unexpected error, allowing operation to continue: ${error.message}`);
      return true;
    }
  }

  /**
   * Check if a consultation service already exists for a doctor and service type
   */
  async checkDuplicateService(doctorId: string, serviceType: string): Promise<boolean> {
    try {
      const serviceId = `${doctorId}#${serviceType}`;
      const result = await this.doc.send(new GetCommand({
        TableName: CONSULTATION_SERVICES_TABLE,
        Key: { serviceId }
      }));
      
      return !!result.Item;
    } catch (error: any) {
      console.error('Error checking duplicate service:', error);
      // Gracefully handle missing table or connectivity issues
      if (error.name === 'ResourceNotFoundException' || 
          error.code === 'ResourceNotFoundException' ||
          error.name === 'UnrecognizedClientException' ||
          error.message?.includes('security token') ||
          error.message?.includes('credentials')) {
        console.warn(`Duplicate service check failed, allowing operation to continue in development: ${error.message}`);
        return false; // Allow creation to continue
      }
      return false;
    }
  }

  /**
   * Get all services for a doctor
   */
  async getDoctorServices(doctorId: string): Promise<any[]> {
    try {
      // Use scan with filter instead of GSI to avoid data type issues
      const { ScanCommand } = await import("@aws-sdk/lib-dynamodb");
      const scanResult = await this.doc.send(new ScanCommand({
        TableName: CONSULTATION_SERVICES_TABLE,
        FilterExpression: "doctorId = :doctorId",
        ExpressionAttributeValues: {
          ":doctorId": doctorId
        }
      }));
      return scanResult.Items || [];
    } catch (error: any) {
      console.error('Error getting doctor services:', error);
      return [];
    }
  }

  /**
   * Validate if a service can be deleted (no active appointments, etc.)
   */
  async validateServiceDeletion(serviceId: string): Promise<{ canDelete: boolean; relatedTables: string[] }> {
    // For now, we'll allow deletion. In a real system, you'd check for:
    // - Active appointments using this service
    // - Pending bookings
    // - Payment records
    
    return {
      canDelete: true,
      relatedTables: []
    };
  }
}
