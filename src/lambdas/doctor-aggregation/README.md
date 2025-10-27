# Doctor Aggregation Service

This Lambda function provides data aggregation services for complete doctor profiles by fetching and combining data from the four normalized doctor tables:

- `DoctorBasicInfoTable` - Core identification and contact information
- `DoctorProfileTable` - Detailed profile including education, specialties, bio, and reviews
- `ConsultationServicesTable` - Available consultation types and pricing
- `DoctorAvailabilityTable` - Doctor schedules and time slots

## Features

### 1. Aggregated Doctor Profile Retrieval
- Fetches data from all four tables in parallel for optimal performance
- Combines data into a complete doctor profile
- Includes in-memory caching for frequently accessed profiles
- Supports filtering options (inactive services, unavailable slots)

### 2. Backward Compatibility
- Provides legacy format transformation for existing API consumers
- Maintains compatibility during migration from monolithic schema
- Maps new normalized data to old structure

### 3. Batch Operations
- Supports batch retrieval of multiple doctor profiles
- Optimized for bulk operations with parallel processing

### 4. Cache Management
- In-memory caching with configurable TTL
- Cache statistics and monitoring
- Manual cache invalidation and cleanup

## API Endpoints

### New Aggregated Endpoints

#### GET /doctors/aggregated/{doctorId}
Returns complete doctor profile in new normalized format.

**Query Parameters:**
- `includeInactiveServices` (boolean) - Include disabled consultation services
- `includeUnavailableSlots` (boolean) - Include booked/unavailable time slots
- `useCache` (boolean) - Enable/disable caching (default: true)
- `cacheTtl` (number) - Cache TTL in milliseconds

#### POST /doctors/aggregated/batch
Batch retrieval of multiple doctor profiles.

**Request Body:**
```json
{
  "doctorIds": ["doctor1", "doctor2", "doctor3"]
}
```

### Backward Compatibility Endpoint

#### GET /doctors/{doctorId}/complete
Returns complete doctor profile in legacy format for backward compatibility.

### Cache Management Endpoints

#### GET /doctors/aggregated/cache/stats
Returns cache statistics (size, hit rate, etc.)

#### DELETE /doctors/aggregated/cache/{doctorId}
Invalidates cache for specific doctor

#### POST /doctors/aggregated/cache/cleanup
Cleans up expired cache entries

## Environment Variables

- `DOCTOR_BASIC_INFO_TABLE` - DynamoDB table name for basic info
- `DOCTOR_PROFILE_TABLE` - DynamoDB table name for profiles
- `CONSULTATION_SERVICES_TABLE` - DynamoDB table name for services
- `DOCTOR_AVAILABILITY_TABLE` - DynamoDB table name for availability
- `CACHE_TTL` - Default cache TTL in milliseconds (default: 300000 = 5 minutes)
- `CACHE_MAX_ENTRIES` - Maximum cache entries (default: 1000)
- `REGION` - AWS region
- `LOG_LEVEL` - Logging level (INFO, DEBUG, ERROR)

## Data Flow

1. **Request received** - API Gateway routes request to Lambda
2. **Cache check** - Check in-memory cache for existing data
3. **Parallel queries** - If not cached, fetch from all four tables simultaneously
4. **Data aggregation** - Combine results into complete profile
5. **Cache storage** - Store result in cache for future requests
6. **Response** - Return aggregated data with metadata

## Performance Considerations

- **Parallel queries** minimize response time by fetching from all tables simultaneously
- **In-memory caching** reduces database load for frequently accessed profiles
- **Configurable TTL** balances data freshness with performance
- **Batch operations** optimize bulk retrievals

## Error Handling

- Graceful degradation when individual tables are unavailable
- Detailed error responses with request tracking
- Automatic retry logic for transient failures
- Comprehensive logging for debugging

## Migration Support

The service supports gradual migration from the monolithic doctor schema:

1. **Phase 1**: Deploy alongside existing system, write to both schemas
2. **Phase 2**: Route read requests to aggregation service
3. **Phase 3**: Remove legacy schema after validation

## Building and Deployment

```bash
# Install dependencies
npm install

# Build for production
npm run build

# Run tests
npm test

# Deploy via CDK
cdk deploy
```

## Monitoring

The service provides comprehensive monitoring through:

- CloudWatch logs with structured logging
- Cache hit/miss metrics
- Response time tracking
- Error rate monitoring
- DynamoDB query performance metrics