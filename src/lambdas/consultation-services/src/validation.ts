import { ValidationService, ValidationRule } from '../../../shared/validation';
import { ConsultationServiceCreateRequest, ConsultationServiceUpdateRequest, ConsultationType } from './types';

const VALID_SERVICE_TYPES: ConsultationType[] = ['video', 'chat', 'phone', 'in-person'];

export function validateCreateRequest(data: any): string[] {
  const rules: ValidationRule[] = [
    {
      field: 'doctorId',
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 100,
      custom: (value: string) => {
        if (value && value.trim().length === 0) {
          return 'doctorId cannot be empty';
        }
        return null;
      }
    },
    {
      field: 'type',
      required: true,
      type: 'string',
      custom: (value: string) => {
        if (value && !VALID_SERVICE_TYPES.includes(value as ConsultationType)) {
          return `type must be one of: ${VALID_SERVICE_TYPES.join(', ')}`;
        }
        return null;
      }
    },
    {
      field: 'pricePerHour',
      required: true,
      type: 'number',
      min: 0,
      custom: (value: number) => {
        if (typeof value === 'number' && !Number.isInteger(value)) {
          return 'pricePerHour must be an integer (price in cents)';
        }
        return null;
      }
    },
    {
      field: 'iconPath',
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 500,
      custom: (value: string) => {
        if (value && value.trim().length === 0) {
          return 'iconPath cannot be empty';
        }
        return null;
      }
    },
    {
      field: 'displayName',
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 100,
      custom: (value: string) => {
        if (value && value.trim().length === 0) {
          return 'displayName cannot be empty';
        }
        return null;
      }
    },
    {
      field: 'description',
      type: 'string',
      maxLength: 500
    },
    {
      field: 'duration',
      type: 'number',
      min: 1,
      max: 480,
      custom: (value: number) => {
        if (value !== undefined && typeof value === 'number' && !Number.isInteger(value)) {
          return 'duration must be an integer (minutes)';
        }
        return null;
      }
    }
  ];

  const result = ValidationService.validate(data, rules);
  return result.errors;
}

export function validateUpdateRequest(data: any): string[] {
  // At least one field must be provided for update
  const updateFields = ['pricePerHour', 'isEnabled', 'iconPath', 'displayName', 'description', 'duration'];
  const hasValidField = updateFields.some(field => data[field] !== undefined);
  
  if (!hasValidField) {
    return ['At least one field must be provided for update'];
  }

  const rules: ValidationRule[] = [
    {
      field: 'pricePerHour',
      type: 'number',
      min: 0,
      custom: (value: number) => {
        if (value !== undefined && typeof value === 'number' && !Number.isInteger(value)) {
          return 'pricePerHour must be an integer (price in cents)';
        }
        return null;
      }
    },
    {
      field: 'isEnabled',
      type: 'boolean'
    },
    {
      field: 'iconPath',
      type: 'string',
      minLength: 1,
      maxLength: 500,
      custom: (value: string) => {
        if (value !== undefined && value.trim().length === 0) {
          return 'iconPath cannot be empty';
        }
        return null;
      }
    },
    {
      field: 'displayName',
      type: 'string',
      minLength: 1,
      maxLength: 100,
      custom: (value: string) => {
        if (value !== undefined && value.trim().length === 0) {
          return 'displayName cannot be empty';
        }
        return null;
      }
    },
    {
      field: 'description',
      type: 'string',
      maxLength: 500
    },
    {
      field: 'duration',
      type: 'number',
      min: 1,
      max: 480,
      custom: (value: number) => {
        if (value !== undefined && typeof value === 'number' && !Number.isInteger(value)) {
          return 'duration must be an integer (minutes)';
        }
        return null;
      }
    }
  ];

  const result = ValidationService.validate(data, rules);
  return result.errors;
}

export function validateServiceType(type: string): boolean {
  return VALID_SERVICE_TYPES.includes(type as ConsultationType);
}

export function validateDoctorId(doctorId: string): boolean {
  return typeof doctorId === 'string' && doctorId.trim().length > 0;
}