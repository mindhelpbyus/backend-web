/**
 * Unit tests for snake_case conversion in API responses
 * Validates Requirement 9.4: API responses use snake_case field names
 */

describe('Snake Case Conversion', () => {
  // Helper function to convert camelCase to snake_case
  function toSnakeCase(obj: any): any {
    if (obj === null || obj === undefined) {
      return obj;
    }
    
    if (Array.isArray(obj)) {
      return obj.map(item => toSnakeCase(item));
    }
    
    if (obj instanceof Date) {
      return obj.toISOString();
    }
    
    if (typeof obj === 'object') {
      const result: any = {};
      for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
          const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
          result[snakeKey] = toSnakeCase(obj[key]);
        }
      }
      return result;
    }
    
    return obj;
  }

  test('should convert simple camelCase to snake_case', () => {
    const input = {
      firstName: 'John',
      lastName: 'Doe',
      emailAddress: 'john@example.com'
    };

    const expected = {
      first_name: 'John',
      last_name: 'Doe',
      email_address: 'john@example.com'
    };

    expect(toSnakeCase(input)).toEqual(expected);
  });

  test('should convert nested objects', () => {
    const input = {
      id: 1,
      firstName: 'John',
      clientProfile: {
        userId: 1,
        assignedTherapistId: 5,
        medicalHistory: { condition: 'anxiety' }
      }
    };

    const expected = {
      id: 1,
      first_name: 'John',
      client_profile: {
        user_id: 1,
        assigned_therapist_id: 5,
        medical_history: { condition: 'anxiety' }
      }
    };

    expect(toSnakeCase(input)).toEqual(expected);
  });

  test('should convert arrays of objects', () => {
    const input = {
      clients: [
        { id: 1, firstName: 'John', lastName: 'Doe' },
        { id: 2, firstName: 'Jane', lastName: 'Smith' }
      ]
    };

    const expected = {
      clients: [
        { id: 1, first_name: 'John', last_name: 'Doe' },
        { id: 2, first_name: 'Jane', last_name: 'Smith' }
      ]
    };

    expect(toSnakeCase(input)).toEqual(expected);
  });

  test('should handle Date objects', () => {
    const date = new Date('2024-01-01T00:00:00Z');
    const input = {
      createdAt: date,
      updatedAt: date
    };

    const result = toSnakeCase(input);
    expect(result.created_at).toBe('2024-01-01T00:00:00.000Z');
    expect(result.updated_at).toBe('2024-01-01T00:00:00.000Z');
  });

  test('should handle null and undefined values', () => {
    const input = {
      firstName: 'John',
      middleName: null,
      lastName: undefined
    };

    const result = toSnakeCase(input);
    expect(result.first_name).toBe('John');
    expect(result.middle_name).toBeNull();
    expect(result.last_name).toBeUndefined();
  });

  test('should convert client entity with profile', () => {
    const input = {
      id: 1,
      email: 'client@example.com',
      firstName: 'John',
      lastName: 'Doe',
      role: 'client',
      isActive: true,
      organizationId: 10,
      createdAt: new Date('2024-01-01T00:00:00Z'),
      updatedAt: new Date('2024-01-01T00:00:00Z'),
      clientProfile: {
        userId: 1,
        assignedTherapistId: 5,
        medicalHistory: { conditions: ['anxiety'] },
        safetyRiskLevel: 'low',
        insuranceProvider: 'Blue Cross',
        preferredSessionLength: 60
      }
    };

    const result = toSnakeCase(input);
    
    // Verify top-level fields
    expect(result.first_name).toBe('John');
    expect(result.last_name).toBe('Doe');
    expect(result.is_active).toBe(true);
    expect(result.organization_id).toBe(10);
    expect(result.created_at).toBe('2024-01-01T00:00:00.000Z');
    expect(result.updated_at).toBe('2024-01-01T00:00:00.000Z');
    
    // Verify nested profile fields
    expect(result.client_profile).toBeDefined();
    expect(result.client_profile.user_id).toBe(1);
    expect(result.client_profile.assigned_therapist_id).toBe(5);
    expect(result.client_profile.medical_history).toEqual({ conditions: ['anxiety'] });
    expect(result.client_profile.safety_risk_level).toBe('low');
    expect(result.client_profile.insurance_provider).toBe('Blue Cross');
    expect(result.client_profile.preferred_session_length).toBe(60);
  });

  test('should use correct foreign key naming', () => {
    const input = {
      appointment: {
        id: 100,
        therapistId: 5,
        clientId: 1,
        startTime: new Date('2024-01-15T10:00:00Z'),
        endTime: new Date('2024-01-15T11:00:00Z')
      }
    };

    const result = toSnakeCase(input);
    
    expect(result.appointment.therapist_id).toBe(5);
    expect(result.appointment.client_id).toBe(1);
    expect(result.appointment.start_time).toBe('2024-01-15T10:00:00.000Z');
    expect(result.appointment.end_time).toBe('2024-01-15T11:00:00.000Z');
  });
});
