"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReferentialIntegrityService = void 0;
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const config_1 = require("./config");
const DOCTOR_BASIC_INFO_TABLE = process.env.DOCTOR_BASIC_INFO_TABLE || "DoctorBasicInfoTable";
const DOCTOR_AVAILABILITY_TABLE = process.env.DOCTOR_AVAILABILITY_TABLE || "DoctorAvailabilityTable";
const APPOINTMENTS_TABLE = process.env.APPOINTMENTS_TABLE || "AppointmentsTable";
class ReferentialIntegrityService {
    constructor() {
        this.doc = (0, config_1.getDynamoDBClient)();
    }
    /**
     * Validates that a doctor exists in the basic info table
     */
    async validateDoctorExists(doctorId) {
        try {
            const result = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_BASIC_INFO_TABLE,
                Key: { doctorId }
            }));
            return !!result.Item;
        }
        catch (error) {
            console.error('Error validating doctor existence:', error);
            return false;
        }
    }
    /**
     * Checks for duplicate availability records
     */
    async checkDuplicateAvailability(doctorId, isRecurring, specificDate) {
        try {
            let availabilityId;
            if (isRecurring) {
                availabilityId = `${doctorId}#recurring`;
            }
            else if (specificDate) {
                availabilityId = `${doctorId}#${specificDate}`;
            }
            else {
                return false; // Invalid combination
            }
            const result = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_AVAILABILITY_TABLE,
                Key: { availabilityId }
            }));
            return !!result.Item;
        }
        catch (error) {
            console.error('Error checking duplicate availability:', error);
            return false;
        }
    }
    /**
     * Validates that availability can be deleted (no active appointments)
     */
    async validateAvailabilityDeletion(availabilityId) {
        const relatedTables = [];
        try {
            // Extract doctorId from availabilityId
            const doctorId = availabilityId.split('#')[0];
            // Check for appointments that might reference this availability
            if (APPOINTMENTS_TABLE) {
                const appointmentsResult = await this.doc.send(new lib_dynamodb_1.QueryCommand({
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
        }
        catch (error) {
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
    async validateSlotBooking(availabilityId, slotId) {
        try {
            const result = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_AVAILABILITY_TABLE,
                Key: { availabilityId }
            }));
            if (!result.Item) {
                return false;
            }
            const availability = result.Item;
            const timeSlots = availability.timeSlots || [];
            const slot = timeSlots.find((s) => s.slotId === slotId);
            return slot && slot.isAvailable && !slot.isBooked;
        }
        catch (error) {
            console.error('Error validating slot booking:', error);
            return false;
        }
    }
    /**
     * Updates slot booking status
     */
    async updateSlotBookingStatus(availabilityId, slotId, isBooked, appointmentId) {
        try {
            const result = await this.doc.send(new lib_dynamodb_1.GetCommand({
                TableName: DOCTOR_AVAILABILITY_TABLE,
                Key: { availabilityId }
            }));
            if (!result.Item) {
                return false;
            }
            const availability = result.Item;
            const timeSlots = availability.timeSlots || [];
            const slotIndex = timeSlots.findIndex((s) => s.slotId === slotId);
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
            await this.doc.send(new lib_dynamodb_1.UpdateCommand({
                TableName: DOCTOR_AVAILABILITY_TABLE,
                Key: { availabilityId },
                UpdateExpression: "SET timeSlots = :timeSlots, updatedAt = :updatedAt",
                ExpressionAttributeValues: {
                    ":timeSlots": timeSlots,
                    ":updatedAt": new Date().toISOString()
                }
            }));
            return true;
        }
        catch (error) {
            console.error('Error updating slot booking status:', error);
            return false;
        }
    }
}
exports.ReferentialIntegrityService = ReferentialIntegrityService;
//# sourceMappingURL=referential-integrity.js.map