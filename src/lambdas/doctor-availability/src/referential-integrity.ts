import { GetCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "./config";

const DOCTOR_BASIC_INFO_TABLE = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
const DOCTOR_AVAILABILITY_TABLE = process.env.DOCTOR_AVAILABILITY_TABLE || "DoctorAvailabilityTable";
const APPOINTMENTS_TABLE = process.env.APPOINTMENTS_TABLE || "AppointmentsTable";

export interface IntegrityCheckResult {
  canDelete: boolean;
  relatedTables: string[];
}

export class ReferentialIntegrityService {
  private doc = getDynamoDBClient();

  /**
   * Validates that a doctor exists in the basic info table
   */
  async validateDoctorExists(doctorId: string): Promise<boolean> {
    try {
      const result = await this.doc.send(new GetCommand({
        TableName: DOCTOR_BASIC_INFO_TABLE,
        Key: { doctorId }
      }));
      
      return !!result.Item;
    } catch (error) {
      console.error('Error validating doctor existence:', error);
      return false;
    }
  }

  /**
   * Checks for duplicate availability records
   */
  async checkDuplicateAvailability(doctorId: string, isRecurring: boolean, specificDate?: string): Promise<boolean> {
    try {
      let availabilityId: string;
      
      if (isRecurring) {
        availabilityId = `${doctorId}#recurring`;
      } else if (specificDate) {
        availabilityId = `${doctorId}#${specificDate}`;
      } else {
        return false; // Invalid combination
      }
      
      const result = await this.doc.send(new GetCommand({
        TableName: DOCTOR_AVAILABILITY_TABLE,
        Key: { availabilityId }
      }));
      
      return !!result.Item;
    } catch (error) {
      console.error('Error checking duplicate availability:', error);
      return false;
    }
  }

  /**
   * Validates that availability can be deleted (no active appointments)
   */
  async validateAvailabilityDeletion(availabilityId: string): Promise<IntegrityCheckResult> {
    const relatedTables: string[] = [];
    
    try {
      // Extract doctorId from availabilityId
      const doctorId = availabilityId.split('#')[0];
      
      // Check for appointments that might reference this availability
      if (APPOINTMENTS_TABLE) {
        const appointmentsResult = await this.doc.send(new QueryCommand({
          TableName: APPOINTMENTS_TABLE,
          IndexName: "doctor-index",
          KeyConditionExpression: "doctorId = :doctorId",
          FilterExpression: "appointmentStatus = :status",
          ExpressionAttributeValues: {
            ":doctorId": doctorId,
            ":status": "scheduled"
          },
          Limit: 1 // We only need to know if any exist
        }));
        
        if (appointmentsResult.Items && appointmentsResult.Items.length > 0) {
          relatedTables.push("AppointmentsTable");
        }
      }
      
      return {
        canDelete: relatedTables.length === 0,
        relatedTables
      };
    } catch (error) {
      console.error('Error validating availability deletion:', error);
      return {
        canDelete: false,
        relatedTables: ['Unknown - validation error']
      };
    }
  }

  /**
   * Validates that a time slot can be booked (not already booked)
   */
  async validateSlotBooking(availabilityId: string, slotId: string): Promise<boolean> {
    try {
      const result = await this.doc.send(new GetCommand({
        TableName: DOCTOR_AVAILABILITY_TABLE,
        Key: { availabilityId }
      }));
      
      if (!result.Item) {
        return false;
      }
      
      const availability = result.Item;
      const timeSlots = availability.timeSlots || [];
      const slot = timeSlots.find((s: any) => s.slotId === slotId);
      
      return slot && slot.isAvailable && !slot.isBooked;
    } catch (error) {
      console.error('Error validating slot booking:', error);
      return false;
    }
  }

  /**
   * Updates slot booking status
   */
  async updateSlotBookingStatus(
    availabilityId: string, 
    slotId: string, 
    isBooked: boolean, 
    appointmentId?: string
  ): Promise<boolean> {
    try {
      const result = await this.doc.send(new GetCommand({
        TableName: DOCTOR_AVAILABILITY_TABLE,
        Key: { availabilityId }
      }));
      
      if (!result.Item) {
        return false;
      }
      
      const availability = result.Item;
      const timeSlots = availability.timeSlots || [];
      const slotIndex = timeSlots.findIndex((s: any) => s.slotId === slotId);
      
      if (slotIndex === -1) {
        return false;
      }
      
      // Update the slot
      timeSlots[slotIndex] = {
        ...timeSlots[slotIndex],
        isBooked,
        isAvailable: !isBooked,
        ...(appointmentId && { appointmentId })
      };
      
      // Update the availability record
      await this.doc.send(new UpdateCommand({
        TableName: DOCTOR_AVAILABILITY_TABLE,
        Key: { availabilityId },
        UpdateExpression: "SET timeSlots = :timeSlots, updatedAt = :updatedAt",
        ExpressionAttributeValues: {
          ":timeSlots": timeSlots,
          ":updatedAt": new Date().toISOString()
        }
      }));
      
      return true;
    } catch (error) {
      console.error('Error updating slot booking status:', error);
      return false;
    }
  }
}