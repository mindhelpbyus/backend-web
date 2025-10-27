# Doctor Schema - Table Relationships and Migration Guide

This document provides detailed information about the relationships between normalized doctor tables and comprehensive migration guidance from the existing monolithic structure.

## Table of Contents
- [Table Relationships](#table-relationships)
- [Referential Integrity](#referential-integrity)
- [Migration Strategy](#migration-strategy)
- [Data Transformation](#data-transformation)
- [Backward Compatibility](#backward-compatibility)
- [Migration Scripts](#migration-scripts)
- [Validation and Testing](#validation-and-testing)
- [Rollback Procedures](#rollback-procedures)

---

## Table Relationships

### Entity Relationship Diagram

```mermaid
erDiagram
    DoctorBasicInfo ||--o| DoctorProfile : "has"
    DoctorBasicInfo ||--o{ ConsultationServices : "offers"
    DoctorBasicInfo ||--o| DoctorAvailability : "has"
    
    DoctorBasicInfo {
        string doctorId PK
        string name
        string title
        string location
        number rating
        number yearsExperience
        string imagePath
        boolean isActive
        string createdAt
        string updatedAt
    }
    
    DoctorProfile {
        string doctorId PK,FK
        string educationalQualification
        array specialties
        string bio
        string profileImagePath
        array reviews
        string createdAt
        string updatedAt
    }
    
    ConsultationServices {
        string serviceId PK
        string doctorId FK
        string type
        number pricePerHour
        boolean isEnabled
        string iconPath
        string displayName
        string description
        number duration
        string createdAt
        string updatedAt
    }
    
    DoctorAvailability {
        string availabilityId PK
        string doctorId FK
        array availableDays
        string workStartTime
        string workEndTime
        array timeSlots
        string timezone
        boolean isRecurring
        string specificDate
        string createdAt
        string updatedAt
    }
```

### Relationship Details

#### 1. DoctorBasicInfo → DoctorProfile (1:1)
- **Primary Key**: `doctorId` in DoctorBasicInfo
- **Foreign Key**: `doctorId` in DoctorProfile
- **Relationship**: One doctor has one profile
- **Cascade**: DELETE from DoctorBasicInfo removes DoctorProfile

#### 2. DoctorBasicInfo → ConsultationServices (1:N)
- **Primary Key**: `doctorId` in DoctorBasicInfo
- **Foreign Key**: `doctorId` in ConsultationServices
- **Composite Key**: `serviceId` = `doctorId#serviceType`
- **Relationship**: One doctor can offer multiple consultation services
- **Cascade**: DELETE from DoctorBasicInfo removes all ConsultationServices

#### 3. DoctorBasicInfo → DoctorAvailability (1:1 or 1:N)
- **Primary Key**: `doctorId` in DoctorBasicInfo
- **Foreign Key**: `doctorId` in DoctorAvailability
- **Composite Key**: `availabilityId` = `doctorId#recurring` or `doctorId#date`
- **Relationship**: One doctor can have recurring availability and/or date-specific availability
- **Cascade**: DELETE from DoctorBasicInfo removes all DoctorAvailability records

### Table Dependencies

```
DoctorBasicInfo (Root)
├── DoctorProfile (Dependent)
├── ConsultationServices (Dependent)
└── DoctorAvailability (Dependent)
```

**Creation Order**: DoctorBasicInfo → DoctorProfile, ConsultationServices, DoctorAvailability
**Deletion Order**: DoctorProfile, ConsultationServices, DoctorAvailability → DoctorBasicInfo

---

## Referential Integrity

### Foreign Key Constraints

#### DoctorProfile Constraints
```typescript
interface DoctorProfileConstraints {
  doctorId: {
    required: true;
    references: 'DoctorBasicInfo.doctorId';
    onDelete: 'CASCADE';
    onUpdate: 'CASCADE';
  };
}
```

#### ConsultationServices Constraints
```typescript
interface ConsultationServicesConstraints {
  doctorId: {
    required: true;
    references: 'DoctorBasicInfo.doctorId';
    onDelete: 'CASCADE';
    onUpdate: 'CASCADE';
  };
  serviceId: {
    format: 'doctorId#serviceType';
    unique: true;
  };
}
```

#### DoctorAvailability Constraints
```typescript
interface DoctorAvailabilityConstraints {
  doctorId: {
    required: true;
    references: 'DoctorBasicInfo.doctorId';
    onDelete: 'CASCADE';
    onUpdate: 'CASCADE';
  };
  availabilityId: {
    format: 'doctorId#(recurring|YYYY-MM-DD)';
    unique: true;
  };
}
```

### Validation Rules

#### Cross-Table Validation
1. **Doctor Existence**: All dependent tables must reference existing `doctorId`
2. **Service Type Uniqueness**: Each doctor can have only one service per type
3. **Availability Consistency**: Work hours must be logical (start < end)
4. **Review Integrity**: Reviews must have valid ratings (1-5)

#### Business Rules
1. **Active Status**: Inactive doctors cannot have enabled services
2. **Rating Calculation**: Doctor rating should reflect average of all reviews
3. **Time Slot Generation**: Availability changes should regenerate time slots
4. **Service Dependencies**: Certain services may require specific availability patterns

---

## Migration Strategy

### Phase 1: Preparation and Setup

#### 1.1 Infrastructure Setup
```bash
# Create new DynamoDB tables
aws dynamodb create-table --table-name DoctorBasicInfo --cli-input-json file://basic-info-table.json
aws dynamodb create-table --table-name DoctorProfile --cli-input-json file://profile-table.json
aws dynamodb create-table --table-name ConsultationServices --cli-input-json file://services-table.json
aws dynamodb create-table --table-name DoctorAvailability --cli-input-json file://availability-table.json
```

#### 1.2 Lambda Function Deployment
```bash
# Deploy new Lambda functions
cdk deploy --require-approval never
```

#### 1.3 API Gateway Configuration
```bash
# Update API Gateway with new routes
aws apigateway put-rest-api --rest-api-id {api-id} --body file://api-definition.json
```

### Phase 2: Data Migration

#### 2.1 Extract Legacy Data
```typescript
interface LegacyDoctorRecord {
  doctorId: string;
  email: string;
  firstName: string;
  lastName: string;
  specialization: string;
  licenseNumber: string;
  phoneNumber?: string;
  address?: string;
  bio?: string;
  experience?: number;
  education?: string[];
  certifications?: string[];
  availability?: {
    [day: string]: {
      start: string;
      end: string;
    };
  };
  rating?: number;
  reviewCount?: number;
  createdAt: string;
  updatedAt?: string;
  isActive: boolean;
}
```

#### 2.2 Transform to Normalized Structure
```typescript
class DataTransformer {
  transformToBasicInfo(legacy: LegacyDoctorRecord): DoctorBasicInfo {
    return {
      doctorId: legacy.doctorId,
      name: `${legacy.firstName} ${legacy.lastName}`,
      title: legacy.specialization,
      location: legacy.address || 'Not specified',
      rating: legacy.rating || 0,
      yearsExperience: legacy.experience || 0,
      imagePath: `public/images/${legacy.doctorId}.png`,
      isActive: legacy.isActive,
      createdAt: legacy.createdAt,
      updatedAt: legacy.updatedAt
    };
  }

  transformToProfile(legacy: LegacyDoctorRecord): DoctorProfile {
    return {
      doctorId: legacy.doctorId,
      educationalQualification: legacy.education?.join(', ') || 'Not specified',
      specialties: [legacy.specialization],
      bio: legacy.bio || 'No biography available',
      profileImagePath: `public/images/${legacy.doctorId}_profile.png`,
      reviews: [], // Reviews will be migrated separately
      createdAt: legacy.createdAt,
      updatedAt: legacy.updatedAt
    };
  }

  transformToServices(legacy: LegacyDoctorRecord): ConsultationService[] {
    const services: ConsultationService[] = [];
    
    // Default services based on legacy data
    const defaultServices = [
      { type: 'video', price: 12000, icon: 'videocam.svg', name: 'Video Consultation' },
      { type: 'chat', price: 8000, icon: 'chat.svg', name: 'Chat Consultation' }
    ];

    defaultServices.forEach(service => {
      services.push({
        serviceId: `${legacy.doctorId}#${service.type}`,
        doctorId: legacy.doctorId,
        type: service.type as any,
        pricePerHour: service.price,
        isEnabled: legacy.isActive,
        iconPath: `public/images/${service.icon}`,
        displayName: service.name,
        duration: 60,
        createdAt: legacy.createdAt,
        updatedAt: legacy.updatedAt
      });
    });

    return services;
  }

  transformToAvailability(legacy: LegacyDoctorRecord): DoctorAvailability {
    const availableDays = Object.keys(legacy.availability || {});
    const workHours = Object.values(legacy.availability || {})[0];

    return {
      availabilityId: `${legacy.doctorId}#recurring`,
      doctorId: legacy.doctorId,
      availableDays: availableDays.length > 0 ? availableDays : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      workStartTime: workHours?.start || '09:00 AM',
      workEndTime: workHours?.end || '05:00 PM',
      timeSlots: [],
      timezone: 'UTC',
      isRecurring: true,
      createdAt: legacy.createdAt,
      updatedAt: legacy.updatedAt
    };
  }
}
```

### Phase 3: Parallel Operation

#### 3.1 Dual Write Implementation
```typescript
class DualWriteService {
  async createDoctor(doctorData: any) {
    // Write to legacy table
    await this.legacyService.createDoctor(doctorData);
    
    // Transform and write to new tables
    const transformer = new DataTransformer();
    const basicInfo = transformer.transformToBasicInfo(doctorData);
    const profile = transformer.transformToProfile(doctorData);
    const services = transformer.transformToServices(doctorData);
    const availability = transformer.transformToAvailability(doctorData);

    await Promise.all([
      this.basicInfoService.create(basicInfo),
      this.profileService.create(profile),
      this.servicesService.createMultiple(services),
      this.availabilityService.create(availability)
    ]);
  }

  async updateDoctor(doctorId: string, updates: any) {
    // Update legacy table
    await this.legacyService.updateDoctor(doctorId, updates);
    
    // Update relevant new tables based on what changed
    if (updates.firstName || updates.lastName || updates.rating) {
      await this.basicInfoService.update(doctorId, updates);
    }
    
    if (updates.bio || updates.specialization) {
      await this.profileService.update(doctorId, updates);
    }
    
    if (updates.availability) {
      await this.availabilityService.update(doctorId, updates);
    }
  }
}
```

### Phase 4: Migration Execution

#### 4.1 Batch Migration Script
```typescript
class MigrationExecutor {
  async migrateDoctors(batchSize: number = 25) {
    let lastEvaluatedKey: any = null;
    let totalMigrated = 0;
    const errors: any[] = [];

    do {
      try {
        // Fetch batch from legacy table
        const result = await this.legacyTable.scan({
          Limit: batchSize,
          ExclusiveStartKey: lastEvaluatedKey
        }).promise();

        // Transform and migrate batch
        const migrationPromises = result.Items?.map(async (item) => {
          try {
            await this.migrateSingleDoctor(item);
            totalMigrated++;
          } catch (error) {
            errors.push({ doctorId: item.doctorId, error: error.message });
          }
        }) || [];

        await Promise.all(migrationPromises);
        
        lastEvaluatedKey = result.LastEvaluatedKey;
        
        console.log(`Migrated ${totalMigrated} doctors so far...`);
        
      } catch (error) {
        console.error('Batch migration error:', error);
        break;
      }
    } while (lastEvaluatedKey);

    return { totalMigrated, errors };
  }

  private async migrateSingleDoctor(legacyDoctor: any) {
    const transformer = new DataTransformer();
    
    // Transform data
    const basicInfo = transformer.transformToBasicInfo(legacyDoctor);
    const profile = transformer.transformToProfile(legacyDoctor);
    const services = transformer.transformToServices(legacyDoctor);
    const availability = transformer.transformToAvailability(legacyDoctor);

    // Use transaction to ensure atomicity
    const transactionItems = [
      {
        Put: {
          TableName: 'DoctorBasicInfo',
          Item: basicInfo,
          ConditionExpression: 'attribute_not_exists(doctorId)'
        }
      },
      {
        Put: {
          TableName: 'DoctorProfile',
          Item: profile,
          ConditionExpression: 'attribute_not_exists(doctorId)'
        }
      },
      {
        Put: {
          TableName: 'DoctorAvailability',
          Item: availability,
          ConditionExpression: 'attribute_not_exists(availabilityId)'
        }
      }
    ];

    // Add service items
    services.forEach(service => {
      transactionItems.push({
        Put: {
          TableName: 'ConsultationServices',
          Item: service,
          ConditionExpression: 'attribute_not_exists(serviceId)'
        }
      });
    });

    await this.dynamodb.transactWrite({
      TransactItems: transactionItems
    }).promise();
  }
}
```

### Phase 5: Validation and Cutover

#### 5.1 Data Validation
```typescript
class MigrationValidator {
  async validateMigration() {
    const results = {
      totalLegacyRecords: 0,
      totalMigratedRecords: 0,
      missingRecords: [],
      dataInconsistencies: [],
      orphanedRecords: []
    };

    // Count legacy records
    const legacyCount = await this.countLegacyRecords();
    results.totalLegacyRecords = legacyCount;

    // Count migrated records
    const migratedCount = await this.countMigratedRecords();
    results.totalMigratedRecords = migratedCount;

    // Find missing records
    results.missingRecords = await this.findMissingRecords();

    // Validate data consistency
    results.dataInconsistencies = await this.validateDataConsistency();

    // Find orphaned records
    results.orphanedRecords = await this.findOrphanedRecords();

    return results;
  }

  private async validateDataConsistency() {
    const inconsistencies = [];
    
    // Get all basic info records
    const basicInfoRecords = await this.getAllBasicInfoRecords();
    
    for (const basicInfo of basicInfoRecords) {
      // Check if profile exists
      const profile = await this.getProfile(basicInfo.doctorId);
      if (!profile) {
        inconsistencies.push({
          type: 'MISSING_PROFILE',
          doctorId: basicInfo.doctorId
        });
      }

      // Check if services exist
      const services = await this.getServices(basicInfo.doctorId);
      if (services.length === 0) {
        inconsistencies.push({
          type: 'MISSING_SERVICES',
          doctorId: basicInfo.doctorId
        });
      }

      // Check if availability exists
      const availability = await this.getAvailability(basicInfo.doctorId);
      if (!availability) {
        inconsistencies.push({
          type: 'MISSING_AVAILABILITY',
          doctorId: basicInfo.doctorId
        });
      }
    }

    return inconsistencies;
  }
}
```

---

## Data Transformation

### Mapping Rules

#### Legacy → DoctorBasicInfo
| Legacy Field | New Field | Transformation |
|--------------|-----------|----------------|
| `doctorId` | `doctorId` | Direct copy |
| `firstName + lastName` | `name` | Concatenate with "Dr." prefix |
| `specialization` | `title` | Direct copy |
| `address` | `location` | Direct copy or default |
| `rating` | `rating` | Direct copy or 0 |
| `experience` | `yearsExperience` | Direct copy or 0 |
| N/A | `imagePath` | Generate from doctorId |

#### Legacy → DoctorProfile
| Legacy Field | New Field | Transformation |
|--------------|-----------|----------------|
| `doctorId` | `doctorId` | Direct copy |
| `education[]` | `educationalQualification` | Join array with commas |
| `specialization` | `specialties[]` | Convert to array |
| `bio` | `bio` | Direct copy or default |
| N/A | `profileImagePath` | Generate from doctorId |
| N/A | `reviews[]` | Empty array initially |

#### Legacy → ConsultationServices
| Legacy Field | New Field | Transformation |
|--------------|-----------|----------------|
| `doctorId` | `doctorId` | Direct copy |
| N/A | `type` | Default services (video, chat) |
| N/A | `pricePerHour` | Default pricing |
| `isActive` | `isEnabled` | Direct copy |
| N/A | `iconPath` | Generate from service type |
| N/A | `displayName` | Generate from service type |

#### Legacy → DoctorAvailability
| Legacy Field | New Field | Transformation |
|--------------|-----------|----------------|
| `doctorId` | `doctorId` | Direct copy |
| `availability` keys | `availableDays[]` | Extract day names |
| `availability.start` | `workStartTime` | First available day's start time |
| `availability.end` | `workEndTime` | First available day's end time |
| N/A | `timeSlots[]` | Generate based on work hours |
| N/A | `timezone` | Default to UTC |
| N/A | `isRecurring` | Default to true |

### Data Quality Rules

#### Validation During Migration
1. **Required Fields**: Ensure all required fields have values
2. **Data Types**: Validate data types match schema requirements
3. **Constraints**: Check business rule constraints (rating 0-5, experience 0-50)
4. **Relationships**: Verify foreign key relationships
5. **Uniqueness**: Ensure unique constraints are maintained

#### Data Cleansing
```typescript
class DataCleanser {
  cleanseBasicInfo(data: any): DoctorBasicInfo {
    return {
      doctorId: data.doctorId,
      name: this.cleanseName(data.firstName, data.lastName),
      title: this.cleanseTitle(data.specialization),
      location: this.cleanseLocation(data.address),
      rating: this.cleanseRating(data.rating),
      yearsExperience: this.cleanseExperience(data.experience),
      imagePath: this.generateImagePath(data.doctorId),
      isActive: Boolean(data.isActive),
      createdAt: data.createdAt || new Date().toISOString(),
      updatedAt: data.updatedAt
    };
  }

  private cleanseName(firstName: string, lastName: string): string {
    const first = (firstName || '').trim();
    const last = (lastName || '').trim();
    return `Dr. ${first} ${last}`.trim();
  }

  private cleanseRating(rating: any): number {
    const num = Number(rating);
    if (isNaN(num) || num < 0) return 0;
    if (num > 5) return 5;
    return Math.round(num * 10) / 10; // Round to 1 decimal place
  }

  private cleanseExperience(experience: any): number {
    const num = Number(experience);
    if (isNaN(num) || num < 0) return 0;
    if (num > 50) return 50;
    return Math.floor(num);
  }
}
```

---

## Backward Compatibility

### Compatibility Layer

#### Legacy API Endpoint Mapping
```typescript
class CompatibilityLayer {
  // Legacy: GET /doctors/{doctorId}
  async getLegacyDoctor(doctorId: string) {
    // Fetch from all new tables
    const [basicInfo, profile, services, availability] = await Promise.all([
      this.basicInfoService.get(doctorId),
      this.profileService.get(doctorId),
      this.servicesService.getByDoctor(doctorId),
      this.availabilityService.get(doctorId)
    ]);

    // Transform to legacy format
    return this.transformToLegacyFormat(basicInfo, profile, services, availability);
  }

  // Legacy: POST /doctors
  async createLegacyDoctor(legacyData: any) {
    const transformer = new DataTransformer();
    
    // Transform to new format
    const basicInfo = transformer.transformToBasicInfo(legacyData);
    const profile = transformer.transformToProfile(legacyData);
    const services = transformer.transformToServices(legacyData);
    const availability = transformer.transformToAvailability(legacyData);

    // Create in new tables using transaction
    await this.createDoctorTransaction(basicInfo, profile, services, availability);
    
    return { doctorId: basicInfo.doctorId };
  }

  private transformToLegacyFormat(basicInfo: any, profile: any, services: any[], availability: any) {
    return {
      doctorId: basicInfo.doctorId,
      firstName: this.extractFirstName(basicInfo.name),
      lastName: this.extractLastName(basicInfo.name),
      specialization: basicInfo.title,
      address: basicInfo.location,
      rating: basicInfo.rating,
      experience: basicInfo.yearsExperience,
      bio: profile?.bio,
      education: profile?.educationalQualification?.split(', '),
      specialties: profile?.specialties,
      consultationTypes: services.map(s => s.type),
      pricePerHour: Math.min(...services.map(s => s.pricePerHour)) / 100, // Convert from cents
      availability: this.transformAvailabilityToLegacy(availability),
      isActive: basicInfo.isActive,
      createdAt: basicInfo.createdAt,
      updatedAt: basicInfo.updatedAt
    };
  }
}
```

### Gradual Migration Approach

#### Phase-by-Phase Client Migration
1. **Phase 1**: Maintain legacy endpoints with new backend
2. **Phase 2**: Introduce new endpoints alongside legacy
3. **Phase 3**: Deprecate legacy endpoints with warnings
4. **Phase 4**: Remove legacy endpoints

#### Client Migration Timeline
```
Week 1-2:  Deploy new backend with compatibility layer
Week 3-4:  Update internal services to use new endpoints
Week 5-6:  Notify external clients of new endpoints
Week 7-8:  Add deprecation warnings to legacy endpoints
Week 9-10: Monitor usage and assist client migrations
Week 11-12: Remove legacy endpoints
```

---

## Migration Scripts

### Complete Migration Script
```typescript
#!/usr/bin/env node

import { MigrationExecutor } from './migration-executor';
import { MigrationValidator } from './migration-validator';
import { RollbackService } from './rollback-service';

class CompleteMigration {
  private executor = new MigrationExecutor();
  private validator = new MigrationValidator();
  private rollback = new RollbackService();

  async run() {
    console.log('Starting doctor schema migration...');
    
    try {
      // Step 1: Pre-migration validation
      console.log('Step 1: Pre-migration validation...');
      const preValidation = await this.validator.validatePreMigration();
      if (!preValidation.isValid) {
        throw new Error(`Pre-migration validation failed: ${preValidation.errors.join(', ')}`);
      }

      // Step 2: Create backup
      console.log('Step 2: Creating backup...');
      const backupId = await this.rollback.createBackup();
      console.log(`Backup created: ${backupId}`);

      // Step 3: Execute migration
      console.log('Step 3: Executing migration...');
      const migrationResult = await this.executor.migrateDoctors();
      console.log(`Migration completed: ${migrationResult.totalMigrated} doctors migrated`);
      
      if (migrationResult.errors.length > 0) {
        console.warn(`Migration warnings: ${migrationResult.errors.length} errors occurred`);
        migrationResult.errors.forEach(error => console.warn(error));
      }

      // Step 4: Post-migration validation
      console.log('Step 4: Post-migration validation...');
      const postValidation = await this.validator.validateMigration();
      
      if (postValidation.dataInconsistencies.length > 0) {
        console.error('Data inconsistencies found:', postValidation.dataInconsistencies);
        
        // Ask for rollback confirmation
        const shouldRollback = await this.promptForRollback();
        if (shouldRollback) {
          await this.rollback.executeRollback(backupId);
          throw new Error('Migration rolled back due to data inconsistencies');
        }
      }

      // Step 5: Enable new endpoints
      console.log('Step 5: Enabling new endpoints...');
      await this.enableNewEndpoints();

      console.log('Migration completed successfully!');
      
    } catch (error) {
      console.error('Migration failed:', error.message);
      process.exit(1);
    }
  }

  private async promptForRollback(): Promise<boolean> {
    // Implementation would prompt user for confirmation
    return false; // Default to not rollback for automated runs
  }

  private async enableNewEndpoints() {
    // Update API Gateway configuration to enable new routes
    // This would be environment-specific implementation
  }
}

// Run migration if called directly
if (require.main === module) {
  new CompleteMigration().run();
}
```

### Rollback Script
```typescript
class RollbackService {
  async createBackup(): Promise<string> {
    const backupId = `backup_${Date.now()}`;
    
    // Export all legacy table data
    const legacyData = await this.exportLegacyTable();
    
    // Store backup
    await this.storeBackup(backupId, legacyData);
    
    return backupId;
  }

  async executeRollback(backupId: string) {
    console.log(`Executing rollback for backup: ${backupId}`);
    
    try {
      // Step 1: Disable new endpoints
      await this.disableNewEndpoints();
      
      // Step 2: Clear new tables
      await this.clearNewTables();
      
      // Step 3: Restore legacy table if needed
      const backup = await this.getBackup(backupId);
      await this.restoreLegacyTable(backup);
      
      // Step 4: Re-enable legacy endpoints
      await this.enableLegacyEndpoints();
      
      console.log('Rollback completed successfully');
      
    } catch (error) {
      console.error('Rollback failed:', error.message);
      throw error;
    }
  }

  private async clearNewTables() {
    const tables = ['DoctorBasicInfo', 'DoctorProfile', 'ConsultationServices', 'DoctorAvailability'];
    
    for (const tableName of tables) {
      console.log(`Clearing table: ${tableName}`);
      
      // Scan and delete all items
      let lastEvaluatedKey: any = null;
      
      do {
        const result = await this.dynamodb.scan({
          TableName: tableName,
          ExclusiveStartKey: lastEvaluatedKey,
          ProjectionExpression: this.getKeyAttributes(tableName)
        }).promise();

        if (result.Items && result.Items.length > 0) {
          const deleteRequests = result.Items.map(item => ({
            DeleteRequest: { Key: this.extractKey(item, tableName) }
          }));

          await this.dynamodb.batchWrite({
            RequestItems: {
              [tableName]: deleteRequests
            }
          }).promise();
        }

        lastEvaluatedKey = result.LastEvaluatedKey;
      } while (lastEvaluatedKey);
    }
  }
}
```

---

## Validation and Testing

### Migration Testing Strategy

#### 1. Unit Tests for Transformation Logic
```typescript
describe('DataTransformer', () => {
  const transformer = new DataTransformer();

  describe('transformToBasicInfo', () => {
    it('should correctly transform legacy doctor to basic info', () => {
      const legacy = {
        doctorId: 'doc_123',
        firstName: 'John',
        lastName: 'Doe',
        specialization: 'Cardiologist',
        address: 'New York, NY',
        rating: 4.5,
        experience: 10,
        isActive: true,
        createdAt: '2024-01-01T00:00:00Z'
      };

      const result = transformer.transformToBasicInfo(legacy);

      expect(result).toEqual({
        doctorId: 'doc_123',
        name: 'Dr. John Doe',
        title: 'Cardiologist',
        location: 'New York, NY',
        rating: 4.5,
        yearsExperience: 10,
        imagePath: 'public/images/doc_123.png',
        isActive: true,
        createdAt: '2024-01-01T00:00:00Z',
        updatedAt: undefined
      });
    });
  });
});
```

#### 2. Integration Tests for Migration Process
```typescript
describe('MigrationExecutor', () => {
  let executor: MigrationExecutor;
  let testData: any[];

  beforeEach(async () => {
    executor = new MigrationExecutor();
    testData = await setupTestData();
  });

  afterEach(async () => {
    await cleanupTestData();
  });

  it('should migrate all doctors successfully', async () => {
    const result = await executor.migrateDoctors(10);
    
    expect(result.totalMigrated).toBe(testData.length);
    expect(result.errors).toHaveLength(0);
    
    // Verify data in new tables
    for (const doctor of testData) {
      const basicInfo = await getBasicInfo(doctor.doctorId);
      const profile = await getProfile(doctor.doctorId);
      const services = await getServices(doctor.doctorId);
      const availability = await getAvailability(doctor.doctorId);
      
      expect(basicInfo).toBeDefined();
      expect(profile).toBeDefined();
      expect(services.length).toBeGreaterThan(0);
      expect(availability).toBeDefined();
    }
  });
});
```

#### 3. Data Validation Tests
```typescript
describe('MigrationValidator', () => {
  let validator: MigrationValidator;

  beforeEach(() => {
    validator = new MigrationValidator();
  });

  it('should detect missing records', async () => {
    // Setup: Create basic info without profile
    await createBasicInfo({ doctorId: 'doc_orphan' });
    
    const result = await validator.validateMigration();
    
    expect(result.dataInconsistencies).toContainEqual({
      type: 'MISSING_PROFILE',
      doctorId: 'doc_orphan'
    });
  });

  it('should detect orphaned records', async () => {
    // Setup: Create profile without basic info
    await createProfile({ doctorId: 'doc_nonexistent' });
    
    const result = await validator.validateMigration();
    
    expect(result.orphanedRecords).toContainEqual({
      table: 'DoctorProfile',
      doctorId: 'doc_nonexistent'
    });
  });
});
```

### Performance Testing

#### Load Testing Migration Process
```typescript
describe('Migration Performance', () => {
  it('should handle large datasets efficiently', async () => {
    const startTime = Date.now();
    const largeDataset = generateTestDoctors(1000);
    
    await seedLegacyTable(largeDataset);
    
    const executor = new MigrationExecutor();
    const result = await executor.migrateDoctors(50); // Batch size 50
    
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    expect(result.totalMigrated).toBe(1000);
    expect(duration).toBeLessThan(60000); // Should complete within 1 minute
    expect(result.errors.length).toBe(0);
  });
});
```

---

## Rollback Procedures

### Rollback Triggers

#### Automatic Rollback Conditions
1. **Data Loss**: More than 5% of records failed to migrate
2. **Integrity Violations**: Critical referential integrity errors
3. **Performance Degradation**: Response times exceed 2x baseline
4. **Service Unavailability**: New endpoints return >10% error rate

#### Manual Rollback Scenarios
1. **Business Decision**: Stakeholder decision to revert
2. **Client Issues**: Critical client applications break
3. **Data Quality**: Discovered data quality issues post-migration
4. **Operational Issues**: Monitoring alerts indicate problems

### Rollback Process

#### 1. Immediate Actions
```bash
# Disable new API endpoints
aws apigateway update-stage --rest-api-id {api-id} --stage-name prod --patch-ops op=replace,path=/variables/USE_NEW_SCHEMA,value=false

# Enable legacy endpoints
aws apigateway update-stage --rest-api-id {api-id} --stage-name prod --patch-ops op=replace,path=/variables/USE_LEGACY_SCHEMA,value=true
```

#### 2. Data Restoration
```typescript
class EmergencyRollback {
  async executeEmergencyRollback() {
    console.log('Executing emergency rollback...');
    
    // Step 1: Immediate traffic routing
    await this.routeTrafficToLegacy();
    
    // Step 2: Verify legacy system health
    const healthCheck = await this.verifyLegacySystemHealth();
    if (!healthCheck.isHealthy) {
      throw new Error('Legacy system is not healthy for rollback');
    }
    
    // Step 3: Clear new tables to prevent confusion
    await this.clearNewTables();
    
    // Step 4: Restore from backup if needed
    const latestBackup = await this.getLatestBackup();
    if (latestBackup) {
      await this.restoreFromBackup(latestBackup);
    }
    
    // Step 5: Verify rollback success
    await this.verifyRollbackSuccess();
    
    console.log('Emergency rollback completed');
  }
}
```

### Post-Rollback Analysis

#### Root Cause Analysis
1. **Migration Logs**: Analyze migration execution logs
2. **Error Patterns**: Identify common failure patterns
3. **Data Analysis**: Compare pre/post migration data
4. **Performance Metrics**: Review system performance during migration
5. **Client Feedback**: Gather feedback from affected clients

#### Lessons Learned Documentation
```markdown
# Migration Rollback Report - [Date]

## Summary
Brief description of what happened and why rollback was necessary.

## Timeline
- [Time]: Migration started
- [Time]: Issues detected
- [Time]: Rollback decision made
- [Time]: Rollback completed

## Root Cause
Detailed analysis of what went wrong.

## Impact Assessment
- Affected records: X
- Downtime: X minutes
- Client impact: Description

## Corrective Actions
1. Immediate fixes applied
2. Process improvements needed
3. Additional testing required

## Prevention Measures
Steps to prevent similar issues in future migrations.
```

This comprehensive migration guide provides the foundation for successfully transitioning from the monolithic doctor schema to the new normalized structure while maintaining data integrity and system availability throughout the process.