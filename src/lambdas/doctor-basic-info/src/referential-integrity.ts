import { getDynamoDBClient } from './config';
import { QueryCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { createLogger } from "../../../shared/logger";

const doc = getDynamoDBClient();
const logger = createLogger('referential-integrity');

export class ReferentialIntegrityService {
  
  /**
   * Check if a doctor has related data in other tables before deletion
   */
  async validateDoctorDeletion(doctorId: string): Promise<{ canDelete: boolean; relatedTables: string[] }> {
    const relatedTables: string[] = [];
    
    try {
      logger.info('Validating doctor deletion', { doctorId });
      
      // Check DoctorProfile table - handle case where table might not exist
      try {
        const profileTable = process.env.DOCTOR_PROFILE_TABLE || "DoctorProfileTable";
        const profileResult = await doc.send(new QueryCommand({
          TableName: profileTable,
          KeyConditionExpression: "doctorId = :doctorId",
          ExpressionAttributeValues: { ":doctorId": doctorId },
          Select: "COUNT"
        }));
        
        if (profileResult.Count && profileResult.Count > 0) {
          relatedTables.push("DoctorProfile");
        }
      } catch (profileError: any) {
        logger.warn('Could not check DoctorProfile table', { 
          doctorId, 
          error: profileError.message,
          errorCode: profileError.name 
        });
        // If table doesn't exist, continue - don't block deletion
        if (profileError.name !== 'ResourceNotFoundException') {
          throw profileError;
        }
      }
      
      // Check ConsultationServices table - handle case where table might not exist
      try {
        const servicesTable = process.env.CONSULTATION_SERVICES_TABLE || "ConsultationServicesTable";
        const servicesResult = await doc.send(new QueryCommand({
          TableName: servicesTable,
          IndexName: "doctor-services-index",
          KeyConditionExpression: "doctorId = :doctorId",
          ExpressionAttributeValues: { ":doctorId": doctorId },
          Select: "COUNT"
        }));
        
        if (servicesResult.Count && servicesResult.Count > 0) {
          relatedTables.push("ConsultationServices");
        }
      } catch (servicesError: any) {
        logger.warn('Could not check ConsultationServices table', { 
          doctorId, 
          error: servicesError.message,
          errorCode: servicesError.name 
        });
        // If table doesn't exist, continue - don't block deletion
        if (servicesError.name !== 'ResourceNotFoundException') {
          throw servicesError;
        }
      }
      
      // Check DoctorAvailability table - handle case where table might not exist
      try {
        const availabilityTable = process.env.DOCTOR_AVAILABILITY_TABLE || "DoctorAvailabilityTable";
        const availabilityResult = await doc.send(new QueryCommand({
          TableName: availabilityTable,
          IndexName: "doctor-availability-index",
          KeyConditionExpression: "doctorId = :doctorId",
          ExpressionAttributeValues: { ":doctorId": doctorId },
          Select: "COUNT"
        }));
        
        if (availabilityResult.Count && availabilityResult.Count > 0) {
          relatedTables.push("DoctorAvailability");
        }
      } catch (availabilityError: any) {
        logger.warn('Could not check DoctorAvailability table', { 
          doctorId, 
          error: availabilityError.message,
          errorCode: availabilityError.name 
        });
        // If table doesn't exist, continue - don't block deletion
        if (availabilityError.name !== 'ResourceNotFoundException') {
          throw availabilityError;
        }
      }
      
      const result = {
        canDelete: relatedTables.length === 0,
        relatedTables
      };
      
      logger.info('Doctor deletion validation completed', { doctorId, ...result });
      return result;
      
    } catch (error: any) {
      logger.error('Error validating doctor deletion', { doctorId, error: error.message });
      throw new Error(`Failed to validate referential integrity: ${error.message}`);
    }
  }
  
  /**
   * Check for duplicate doctor names in the same location
   */
  async checkDuplicateDoctor(name: string, location: string, excludeDoctorId?: string): Promise<boolean> {
    try {
      logger.info('Checking for duplicate doctor', { name, location, excludeDoctorId });
      
      const table = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
      
      // First try with location-index, fallback to scan if index doesn't exist
      try {
        const result = await doc.send(new QueryCommand({
          TableName: table,
          IndexName: "location-index",
          KeyConditionExpression: "#location = :location",
          FilterExpression: "#name = :name" + (excludeDoctorId ? " AND doctorId <> :excludeId" : ""),
          ExpressionAttributeNames: {
            "#location": "location",
            "#name": "name"
          },
          ExpressionAttributeValues: {
            ":location": location,
            ":name": name,
            ...(excludeDoctorId && { ":excludeId": excludeDoctorId })
          },
          Select: "COUNT"
        }));
        
        const isDuplicate = (result.Count || 0) > 0;
        logger.info('Duplicate check completed using index', { name, location, isDuplicate });
        return isDuplicate;
        
      } catch (indexError: any) {
        logger.warn('Location index not available, falling back to scan', { 
          error: indexError.message,
          errorCode: indexError.name 
        });
        
        // Fallback to scan if index doesn't exist
        const result = await doc.send(new ScanCommand({
          TableName: table,
          FilterExpression: "#location = :location AND #name = :name" + (excludeDoctorId ? " AND doctorId <> :excludeId" : ""),
          ExpressionAttributeNames: {
            "#location": "location",
            "#name": "name"
          },
          ExpressionAttributeValues: {
            ":location": location,
            ":name": name,
            ...(excludeDoctorId && { ":excludeId": excludeDoctorId })
          },
          Select: "COUNT"
        }));
        
        const isDuplicate = (result.Count || 0) > 0;
        logger.info('Duplicate check completed using scan', { name, location, isDuplicate });
        return isDuplicate;
      }
      
    } catch (error: any) {
      logger.error('Error checking duplicate doctor', { name, location, error: error.message });
      throw new Error(`Failed to check for duplicate doctor: ${error.message}`);
    }
  }
}
