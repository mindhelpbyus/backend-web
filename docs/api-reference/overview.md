# API Reference Overview

The Telehealth API provides a comprehensive set of RESTful endpoints for managing telehealth services, including doctor profiles, patient management, appointments, and real-time communication.

## API Architecture

### Base URLs

| Environment | Base URL | Description |
|-------------|----------|-------------|
| Local Development | `http://localhost:3001` | Local development server |
| AWS Development | `https://dev-api.telehealth.com` | Development environment |
| AWS Staging | `https://staging-api.telehealth.com` | Staging environment |
| AWS Production | `https://api.telehealth.com` | Production environment |

### API Conventions

#### HTTP Methods
- **GET**: Retrieve resources
- **POST**: Create new resources
- **PUT**: Update existing resources (full replacement)
- **PATCH**: Partial updates (not currently implemented)
- **DELETE**: Remove resources

#### Response Format
All API responses follow a consistent format:

```json
{
  "success": true,
  "data": {
    // Response data here
  },
  "message": "Optional success message",
  "requestId": "uuid-correlation-id",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

#### Error Response Format
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": {
      // Additional error context
    }
  },
  "requestId": "uuid-correlation-id",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

#### Status Codes
- **200 OK**: Successful GET, PUT requests
- **201 Created**: Successful POST requests
- **400 Bad Request**: Invalid request data
- **401 Unauthorized**: Authentication required
- **403 Forbidden**: Insufficient permissions
- **404 Not Found**: Resource not found
- **409 Conflict**: Resource already exists
- **422 Unprocessable Entity**: Validation errors
- **500 Internal Server Error**: Server errors

## Authentication

### JWT Token Authentication

Most endpoints require authentication using JWT tokens:

```http
Authorization: Bearer <jwt-token>
```

### Getting a Token

#### User Registration
```http
POST /auth/signup
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePassword123!",
  "firstName": "John",
  "lastName": "Doe",
  "role": "patient"
}
```

#### User Login
```http
POST /auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePassword123!"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "user-123",
      "email": "user@example.com",
      "role": "patient"
    }
  }
}
```

### Token Usage

Include the token in the Authorization header:
```http
GET /doctors/basic
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

## API Endpoints Overview

### Authentication Endpoints
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/auth/signup` | User registration | No |
| POST | `/auth/login` | User authentication | No |
| POST | `/auth/refresh` | Refresh JWT token | Yes |
| POST | `/auth/logout` | User logout | Yes |

### Doctor Management

#### Doctor Basic Information
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/doctors/basic` | List all doctors | Yes |
| POST | `/doctors/basic` | Create doctor | Yes (Admin) |
| GET | `/doctors/basic/{doctorId}` | Get doctor by ID | Yes |
| PUT | `/doctors/basic/{doctorId}` | Update doctor | Yes (Doctor/Admin) |
| DELETE | `/doctors/basic/{doctorId}` | Delete doctor | Yes (Admin) |

#### Doctor Profile
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/doctors/profile` | Create doctor profile | Yes (Doctor/Admin) |
| GET | `/doctors/profile/{doctorId}` | Get doctor profile | Yes |
| PUT | `/doctors/profile/{doctorId}` | Update doctor profile | Yes (Doctor/Admin) |
| POST | `/doctors/profile/{doctorId}/reviews` | Add review | Yes (Patient) |
| PUT | `/doctors/profile/{doctorId}/reviews/{reviewId}` | Update review | Yes (Patient) |
| DELETE | `/doctors/profile/{doctorId}/reviews/{reviewId}` | Delete review | Yes (Patient/Admin) |

#### Consultation Services
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/doctors/services` | Create service | Yes (Doctor/Admin) |
| GET | `/doctors/services/{doctorId}` | Get doctor services | Yes |
| PUT | `/doctors/services/{serviceId}` | Update service | Yes (Doctor/Admin) |
| DELETE | `/doctors/services/{serviceId}` | Delete service | Yes (Doctor/Admin) |

#### Doctor Availability
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/doctors/availability` | Create availability | Yes (Doctor/Admin) |
| GET | `/doctors/availability/{doctorId}` | Get availability | Yes |
| PUT | `/doctors/availability/{availabilityId}` | Update availability | Yes (Doctor/Admin) |
| DELETE | `/doctors/availability/{availabilityId}` | Delete availability | Yes (Doctor/Admin) |

#### Doctor Aggregation
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/doctors/aggregated/{doctorId}` | Get complete doctor profile | Yes |
| POST | `/doctors/aggregated/batch` | Batch doctor retrieval | Yes |
| GET | `/doctors/search` | Search doctors | Yes |

### Patient Management
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/patients` | List patients | Yes (Admin) |
| POST | `/patients` | Create patient | Yes (Admin) |
| GET | `/patients/{patientId}` | Get patient by ID | Yes (Patient/Admin) |
| PUT | `/patients/{patientId}` | Update patient | Yes (Patient/Admin) |
| DELETE | `/patients/{patientId}` | Delete patient | Yes (Admin) |
| GET | `/patients/by-email` | Find patient by email | Yes |

### Appointment Management
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/appointments` | List appointments | Yes |
| POST | `/appointments` | Create appointment | Yes (Patient) |
| GET | `/appointments/{appointmentId}` | Get appointment | Yes |
| PUT | `/appointments/{appointmentId}` | Update appointment | Yes |
| DELETE | `/appointments/{appointmentId}` | Cancel appointment | Yes |

### Communication
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/chat/message` | Send chat message | Yes |
| GET | `/chat/history/{conversationId}` | Get chat history | Yes |
| WebSocket | `/ws` | Real-time chat connection | Yes |

## Request/Response Examples

### Create Doctor Basic Information

**Request:**
```http
POST /doctors/basic
Authorization: Bearer <token>
Content-Type: application/json

{
  "firstName": "John",
  "lastName": "Smith",
  "email": "john.smith@example.com",
  "phone": "+1234567890",
  "specialization": "Cardiology",
  "licenseNumber": "MD123456",
  "yearsOfExperience": 15,
  "location": {
    "address": "123 Medical Center Dr",
    "city": "New York",
    "state": "NY",
    "zipCode": "10001",
    "country": "USA"
  }
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "doctorId": "doctor-uuid-123",
    "firstName": "John",
    "lastName": "Smith",
    "email": "john.smith@example.com",
    "phone": "+1234567890",
    "specialization": "Cardiology",
    "licenseNumber": "MD123456",
    "yearsOfExperience": 15,
    "location": {
      "address": "123 Medical Center Dr",
      "city": "New York",
      "state": "NY",
      "zipCode": "10001",
      "country": "USA"
    },
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T10:30:00.000Z"
  },
  "message": "Doctor created successfully",
  "requestId": "req-uuid-456",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

### Get Doctor Profile

**Request:**
```http
GET /doctors/profile/doctor-uuid-123
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "doctorId": "doctor-uuid-123",
    "biography": "Experienced cardiologist with 15 years of practice...",
    "education": [
      "MD from Harvard Medical School",
      "Residency at Johns Hopkins Hospital"
    ],
    "certifications": [
      "Board Certified Cardiologist",
      "Advanced Cardiac Life Support"
    ],
    "languages": ["English", "Spanish"],
    "profileImageUrl": "https://example.com/profile.jpg",
    "averageRating": 4.8,
    "totalReviews": 127,
    "reviews": [
      {
        "reviewId": "review-123",
        "patientId": "patient-456",
        "rating": 5,
        "comment": "Excellent doctor, very thorough",
        "createdAt": "2024-01-10T14:20:00.000Z"
      }
    ],
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T10:30:00.000Z"
  },
  "requestId": "req-uuid-789",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

## Pagination

For endpoints that return lists, pagination is supported:

### Query Parameters
- `limit`: Number of items per page (default: 20, max: 100)
- `lastEvaluatedKey`: Token for next page (from previous response)

### Example Request
```http
GET /doctors/basic?limit=10&lastEvaluatedKey=eyJkb2N0b3JJZCI6ImRvY3Rvci0xMjMifQ==
```

### Paginated Response
```json
{
  "success": true,
  "data": {
    "items": [
      // Array of doctor objects
    ],
    "count": 10,
    "lastEvaluatedKey": "eyJkb2N0b3JJZCI6ImRvY3Rvci0xMjQifQ=="
  }
}
```

## Filtering and Searching

### Query Parameters
- `specialization`: Filter by medical specialization
- `location`: Filter by location (city, state, or zipCode)
- `rating`: Minimum rating filter
- `availability`: Filter by availability status

### Example Search Request
```http
GET /doctors/search?specialization=Cardiology&location=New York&rating=4.5
```

## Rate Limiting

API requests are rate-limited to ensure fair usage:

- **Authenticated requests**: 1000 requests per hour per user
- **Unauthenticated requests**: 100 requests per hour per IP
- **WebSocket connections**: 10 concurrent connections per user

Rate limit headers are included in responses:
```http
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 999
X-RateLimit-Reset: 1642248000
```

## CORS Configuration

Cross-Origin Resource Sharing (CORS) is configured to allow:

- **Allowed Origins**: Configurable per environment
- **Allowed Methods**: GET, POST, PUT, DELETE, OPTIONS
- **Allowed Headers**: Authorization, Content-Type, X-Requested-With
- **Credentials**: Supported for authenticated requests

## WebSocket API

Real-time communication is supported via WebSocket connections:

### Connection
```javascript
const ws = new WebSocket('ws://localhost:3001/ws');
ws.onopen = () => {
  // Send authentication
  ws.send(JSON.stringify({
    type: 'auth',
    token: 'your-jwt-token'
  }));
};
```

### Message Format
```json
{
  "type": "message",
  "conversationId": "conv-123",
  "content": "Hello, I need help with...",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

## Error Handling

### Common Error Codes

| Code | Description | HTTP Status |
|------|-------------|-------------|
| `VALIDATION_ERROR` | Request validation failed | 400 |
| `UNAUTHORIZED` | Authentication required | 401 |
| `FORBIDDEN` | Insufficient permissions | 403 |
| `NOT_FOUND` | Resource not found | 404 |
| `DUPLICATE_ERROR` | Resource already exists | 409 |
| `RATE_LIMIT_EXCEEDED` | Too many requests | 429 |
| `INTERNAL_SERVER_ERROR` | Server error | 500 |

### Error Response Example
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request data",
    "details": {
      "field": "email",
      "issue": "Invalid email format"
    }
  },
  "requestId": "req-uuid-error",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

## SDK and Client Libraries

### JavaScript/TypeScript Client
```javascript
import { TelehealthAPI } from '@telehealth/api-client';

const client = new TelehealthAPI({
  baseURL: 'http://localhost:3001',
  token: 'your-jwt-token'
});

// Get all doctors
const doctors = await client.doctors.getAll();

// Create a doctor
const newDoctor = await client.doctors.create({
  firstName: 'John',
  lastName: 'Smith',
  // ... other fields
});
```

### cURL Examples
See individual endpoint documentation for detailed cURL examples.

## Testing Tools

### API Explorer
Interactive web interface available at http://localhost:8080 (local development)

### Postman Collection
Import the Postman collection from `/docs/postman/telehealth-api.json`

### OpenAPI Specification
Full OpenAPI 3.0 specification available at `/docs/openapi/telehealth-api.yaml`

---

**Next**: [Authentication](./authentication.md) | [Doctor APIs](./doctor-apis.md) | [Error Handling](./error-handling.md)