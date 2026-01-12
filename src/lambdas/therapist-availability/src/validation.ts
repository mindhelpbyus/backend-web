import { DoctorAvailabilityCreateRequest, DoctorAvailabilityUpdateRequest, VALID_DAYS, WorkSchedule } from './types';

/**
 * Validates time format (HH:MM in 24-hour format)
 */
export function validateTimeFormat24Hour(time: string): boolean {
  const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
  return timeRegex.test(time);
}

/**
 * Validates that start time is before end time (24-hour format)
 */
export function validateTimeRange24Hour(startTime: string, endTime: string): boolean {
  if (!validateTimeFormat24Hour(startTime) || !validateTimeFormat24Hour(endTime)) {
    return false;
  }
  
  const [startHour, startMin] = startTime.split(':').map(Number);
  const [endHour, endMin] = endTime.split(':').map(Number);
  
  const startTotalMin = startHour * 60 + startMin;
  const endTotalMin = endHour * 60 + endMin;
  
  return startTotalMin < endTotalMin;
}

/**
 * Validates work schedule format
 */
export function validateWorkSchedule(schedule: WorkSchedule): string[] {
  const errors: string[] = [];
  
  if (!schedule || typeof schedule !== 'object' || Object.keys(schedule).length === 0) {
    errors.push("Work schedule is required and must be a non-empty object");
    return errors;
  }
  
  // Validate each day in the schedule
  for (const [day, daySchedule] of Object.entries(schedule)) {
    // Validate day name
    if (!VALID_DAYS.includes(day as any)) {
      errors.push(`Invalid day: ${day}. Valid days are: ${VALID_DAYS.join(', ')}`);
      continue;
    }
    
    // Validate day schedule structure
    if (!daySchedule || typeof daySchedule !== 'object') {
      errors.push(`Schedule for ${day} must be an object with 'start' and 'end' times`);
      continue;
    }
    
    // Validate start time
    if (!daySchedule.start || !validateTimeFormat24Hour(daySchedule.start)) {
      errors.push(`Start time for ${day} must be in format 'HH:MM' (24-hour format)`);
    }
    
    // Validate end time
    if (!daySchedule.end || !validateTimeFormat24Hour(daySchedule.end)) {
      errors.push(`End time for ${day} must be in format 'HH:MM' (24-hour format)`);
    }
    
    // Validate time range
    if (daySchedule.start && daySchedule.end && 
        validateTimeFormat24Hour(daySchedule.start) && validateTimeFormat24Hour(daySchedule.end)) {
      if (!validateTimeRange24Hour(daySchedule.start, daySchedule.end)) {
        errors.push(`Start time must be before end time for ${day}`);
      }
    }
  }
  
  return errors;
}

/**
 * Validates doctor ID format
 */
export function validateDoctorId(doctorId: string): boolean {
  return typeof doctorId === 'string' && doctorId.trim().length > 0;
}

/**
 * Validates timezone format
 */
export function validateTimezone(timezone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch (error) {
    return false;
  }
}

export function validateCreateRequest(data: DoctorAvailabilityCreateRequest): string[] {
  const errors: string[] = [];
  
  // Validate required fields
  if (!data.doctorId || !validateDoctorId(data.doctorId)) {
    errors.push("Doctor ID is required and must be a valid string");
  }
  
  if (!data.workSchedule) {
    errors.push("Work schedule is required");
  } else {
    const scheduleErrors = validateWorkSchedule(data.workSchedule);
    errors.push(...scheduleErrors);
  }
  
  if (data.timezone !== undefined && data.timezone !== null) {
    if (typeof data.timezone !== 'string' || !validateTimezone(data.timezone)) {
      errors.push("Timezone must be a valid timezone identifier (e.g., 'America/New_York')");
    }
  }
  
  if (data.isRecurring !== undefined && typeof data.isRecurring !== 'boolean') {
    errors.push("isRecurring must be a boolean");
  }
  
  return errors;
}

export function validateUpdateRequest(data: DoctorAvailabilityUpdateRequest): string[] {
  const errors: string[] = [];
  
  if (data.workSchedule !== undefined) {
    const scheduleErrors = validateWorkSchedule(data.workSchedule);
    errors.push(...scheduleErrors);
  }
  
  if (data.timezone !== undefined && data.timezone !== null) {
    if (typeof data.timezone !== 'string' || !validateTimezone(data.timezone)) {
      errors.push("Timezone must be a valid timezone identifier (e.g., 'America/New_York')");
    }
  }
  
  if (data.isRecurring !== undefined) {
    if (typeof data.isRecurring !== 'boolean') {
      errors.push("isRecurring must be a boolean");
    }
  }
  
  return errors;
}
