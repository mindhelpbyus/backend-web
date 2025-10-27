import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "./config";

export class ReferentialIntegrityService {
  /**
   * Validates that a doctor exists in the DoctorBasicInfo table
   */
  async validateDoctorExists(doctorId: string): Promise<boolean> {
    try {
      const doc = getDynamoDBClient(); // Get fresh client instance
      const basicInfoTable = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
      
      const result = await doc.send(new GetCommand({
        TableName: basicInfoTable,
        Key: { doctorId }
      }));
      
      return !!result.Item;
    } catch (error) {
      console.error('Error validating doctor existence:', error);
      return false;
    }
  }
  
  /**
   * Checks if a doctor profile already exists
   */
  async checkDuplicateProfile(doctorId: string): Promise<boolean> {
    try {
      const doc = getDynamoDBClient(); // Get fresh client instance
      const profileTable = process.env.DOCTOR_PROFILE_TABLE || "DoctorProfileTable";
      
      const result = await doc.send(new GetCommand({
        TableName: profileTable,
        Key: { doctorId }
      }));
      
      return !!result.Item;
    } catch (error) {
      console.error('Error checking duplicate profile:', error);
      return false;
    }
  }
}