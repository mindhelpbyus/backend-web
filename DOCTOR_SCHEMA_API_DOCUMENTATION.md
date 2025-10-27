# Doctor Schema API Documentation - Normalized Structure

This document provides comprehensive API documentation for the new normalized doctor schema with separate endpoints for Basic Information, Profile Details, Consultation Services, and Availability management.

## Table of Contents
- [Overview](#overview)
- [Base URLs](#base-urls)
- [Authentication](#authentication)
- [Doctor Basic Information APIs](#doctor-basic-information-apis)
- [Doctor Profile APIs](#doctor-profile-apis)
- [Consultation Services APIs](#consultation-services-apis)
- [Doctor Availability APIs](#doctor-availability-apis)
- [Aggregated Doctor APIs](#aggregated-doctor-apis)
- [Data Models](#data-models)
- [Error Responses](#error-responses)
- [Migration Guide](#migration-guide)

---

## Overview

The new normalized doctor schema separates doctor data into four distinct domains:

1. **Basic Information**: Core identification and contact details
2. **Profile Details**: Education, specialties, bio, and reviews
3. **Consultation Services**: Available service types and pricing
4. **Availability**: Schedules and time slot management

Each domain has its own set of CRUD endpoints, allowing for more granular data management and improved performance.

---

## Base URLs

### Production (AWS)
- **Base URL**: `https://{api-id}.execute-api.us-east-1.amazonaws.com`
- **Region**: `us-east-1`

### Development (Local)
- **Base URL**: `http://localhost:8080/api-proxy`
- **API Explorer**: `http://localhost:8080/api-explorer.html`

---

## Authentication

All endpoints require JWT authentication via Bearer token in the Authorization header:
```
Authorization: Bearer <jwt_token>
```

---

## Doctor Basic Information APIs

### 1. Create Doctor Basic Information
**POST** `/doctors/basic`

Creates basic doctor information record.

**Request Body:**
```json
{
  "name": "Dr. Arlene McCoy",
  "title": "Clinical Psychologist",
  "location": "New York, NY",
  "rating": 4.7,
  "yearsExperience": 8,
  "imagePath": "public/images/doctor1.png"
}
```

**Response (201):**
```json
{
  "doctorId": "doc_123456789",
  "message": "Doctor basic information created successfully"
}
```

**Validation Rules:**
- `name`: Required, minimum 2 characters
- `title`: Required, minimum 2 characters
- `location`: Required
- `rating`: Required, must be between 0 and 5
- `yearsExperience`: Required, must be between 0 and 50
- `imagePath`: Optional

---

### 2. Get All Doctors Basic Information
**GET** `/doctors/basic`

Retrieves all doctors basic information with pagination support.

**Query Parameters:**
- `limit` (optional): Number of records to return (default: 50, max: 100)
- `lastEvaluatedKey` (optional): Pagination token from previous response
- `location` (optional): Filter by location
- `minRating` (optional): Filter by minimum rating

**Response (200):**
```json
{
  "items": [
    {
      "doctorId": "doc_123456789",
      "name": "Dr. Arlene McCoy",
      "title": "Clinical Psychologist",
      "location": "New York, NY",
      "rating": 4.7,
      "yearsExperience": 8,
      "imagePath": "public/images/doctor1.png",
      "isActive": true,
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-20T14:45:00Z"
    }
  ],
  "lastEvaluatedKey": "doc_123456789",
  "count": 1
}
```

---

### 3. Get Doctor Basic Information by ID
**GET** `/doctors/basic/{doctorId}`

Retrieves specific doctor's basic information.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Response (200):**
```json
{
  "doctorId": "doc_123456789",
  "name": "Dr. Arlene McCoy",
  "title": "Clinical Psychologist",
  "location": "New York, NY",
  "rating": 4.7,
  "yearsExperience": 8,
  "imagePath": "public/images/doctor1.png",
  "isActive": true,
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-20T14:45:00Z"
}
```

**Error Responses:**
- 404: Doctor not found

---

### 4. Update Doctor Basic Information
**PUT** `/doctors/basic/{doctorId}`

Updates doctor's basic information.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Request Body:**
```json
{
  "name": "Dr. Arlene McCoy-Smith",
  "title": "Senior Clinical Psychologist",
  "location": "Manhattan, NY",
  "rating": 4.8,
  "yearsExperience": 9,
  "imagePath": "public/images/doctor1_updated.png"
}
```

**Response (200):**
```json
{
  "message": "Doctor basic information updated successfully"
}
```

---

### 5. Delete Doctor Basic Information
**DELETE** `/doctors/basic/{doctorId}`

Deletes doctor and cascades to all related tables.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Response (200):**
```json
{
  "message": "Doctor deleted successfully",
  "cascadeResults": {
    "profileDeleted": true,
    "servicesDeleted": 3,
    "availabilityDeleted": true
  }
}
```

**Note:** This operation cascades to delete all related data in Profile, Services, and Availability tables.

---

## Doctor Profile APIs

### 1. Create Doctor Profile
**POST** `/doctors/profile`

Creates detailed doctor profile information.

**Request Body:**
```json
{
  "doctorId": "doc_123456789",
  "educationalQualification": "PhD Clinical Psychology, Harvard University",
  "specialties": ["anxiety", "depression", "cognitive therapy"],
  "bio": "Dr. McCoy is a licensed clinical psychologist with over 8 years of experience...",
  "profileImagePath": "public/images/doctor1_profile.png",
  "reviews": []
}
```

**Response (201):**
```json
{
  "message": "Doctor profile created successfully"
}
```

**Validation Rules:**
- `doctorId`: Required, must exist in DoctorBasicInfo table
- `educationalQualification`: Required, minimum 10 characters
- `specialties`: Required, array with at least 1 specialty
- `bio`: Optional, maximum 2000 characters
- `profileImagePath`: Optional

---

### 2. Get Doctor Profile
**GET** `/doctors/profile/{doctorId}`

Retrieves doctor's detailed profile information.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Response (200):**
```json
{
  "doctorId": "doc_123456789",
  "educationalQualification": "PhD Clinical Psychology, Harvard University",
  "specialties": ["anxiety", "depression", "cognitive therapy"],
  "bio": "Dr. McCoy is a licensed clinical psychologist with over 8 years of experience...",
  "profileImagePath": "public/images/doctor1_profile.png",
  "reviews": [
    {
      "reviewId": "rev_987654321",
      "reviewerName": "Sarah Johnson",
      "reviewerImagePath": "public/images/patient1.png",
      "rating": 5,
      "comment": "Excellent doctor, very understanding and helpful.",
      "timeAgo": "2 weeks ago",
      "createdAt": "2024-01-05T09:15:00Z"
    }
  ],
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-20T14:45:00Z"
}
```

---

### 3. Update Doctor Profile
**PUT** `/doctors/profile/{doctorId}`

Updates doctor's profile information.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Request Body:**
```json
{
  "educationalQualification": "PhD Clinical Psychology, Harvard University; MS Psychology, Yale",
  "specialties": ["anxiety", "depression", "cognitive therapy", "trauma therapy"],
  "bio": "Updated biography with new achievements...",
  "profileImagePath": "public/images/doctor1_profile_new.png"
}
```

**Response (200):**
```json
{
  "message": "Doctor profile updated successfully"
}
```

---

### 4. Add Review to Doctor Profile
**POST** `/doctors/profile/{doctorId}/reviews`

Adds a new review to doctor's profile.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Request Body:**
```json
{
  "reviewerName": "John Smith",
  "reviewerImagePath": "public/images/patient2.png",
  "rating": 4,
  "comment": "Great experience, would recommend to others."
}
```

**Response (201):**
```json
{
  "reviewId": "rev_123456789",
  "message": "Review added successfully"
}
```

---

### 5. Update Review
**PUT** `/doctors/profile/{doctorId}/reviews/{reviewId}`

Updates an existing review.

**Path Parameters:**
- `doctorId`: Unique doctor identifier
- `reviewId`: Unique review identifier

**Request Body:**
```json
{
  "rating": 5,
  "comment": "Updated comment - absolutely fantastic doctor!"
}
```

**Response (200):**
```json
{
  "message": "Review updated successfully"
}
```

---

### 6. Delete Review
**DELETE** `/doctors/profile/{doctorId}/reviews/{reviewId}`

Removes a review from doctor's profile.

**Path Parameters:**
- `doctorId`: Unique doctor identifier
- `reviewId`: Unique review identifier

**Response (200):**
```json
{
  "message": "Review deleted successfully"
}
```

---

## Consultation Services APIs

### 1. Create Consultation Service
**POST** `/doctors/services`

Creates a new consultation service for a doctor.

**Request Body:**
```json
{
  "doctorId": "doc_123456789",
  "type": "video",
  "pricePerHour": 12000,
  "isEnabled": true,
  "iconPath": "public/images/videocam.svg",
  "displayName": "Video Consultation",
  "description": "High-quality video consultation with screen sharing capabilities",
  "duration": 60
}
```

**Response (201):**
```json
{
  "serviceId": "doc_123456789#video",
  "message": "Consultation service created successfully"
}
```

**Validation Rules:**
- `doctorId`: Required, must exist in DoctorBasicInfo table
- `type`: Required, must be one of: 'video', 'chat', 'phone', 'in-person'
- `pricePerHour`: Required, must be positive integer (in cents)
- `isEnabled`: Optional, defaults to true
- `displayName`: Required
- `duration`: Optional, defaults to 60 minutes

---

### 2. Get All Services for Doctor
**GET** `/doctors/services/{doctorId}`

Retrieves all consultation services for a specific doctor.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Query Parameters:**
- `enabled` (optional): Filter by enabled status (true/false)

**Response (200):**
```json
{
  "services": [
    {
      "serviceId": "doc_123456789#video",
      "doctorId": "doc_123456789",
      "type": "video",
      "pricePerHour": 12000,
      "isEnabled": true,
      "iconPath": "public/images/videocam.svg",
      "displayName": "Video Consultation",
      "description": "High-quality video consultation with screen sharing capabilities",
      "duration": 60,
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-20T14:45:00Z"
    },
    {
      "serviceId": "doc_123456789#chat",
      "doctorId": "doc_123456789",
      "type": "chat",
      "pricePerHour": 8000,
      "isEnabled": true,
      "iconPath": "public/images/chat.svg",
      "displayName": "Chat Consultation",
      "description": "Real-time text-based consultation",
      "duration": 45,
      "createdAt": "2024-01-15T10:35:00Z"
    }
  ]
}
```

---

### 3. Get Specific Service
**GET** `/doctors/services/{doctorId}/{serviceType}`

Retrieves a specific consultation service.

**Path Parameters:**
- `doctorId`: Unique doctor identifier
- `serviceType`: Service type ('video', 'chat', 'phone', 'in-person')

**Response (200):**
```json
{
  "serviceId": "doc_123456789#video",
  "doctorId": "doc_123456789",
  "type": "video",
  "pricePerHour": 12000,
  "isEnabled": true,
  "iconPath": "public/images/videocam.svg",
  "displayName": "Video Consultation",
  "description": "High-quality video consultation with screen sharing capabilities",
  "duration": 60,
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-20T14:45:00Z"
}
```

---

### 4. Update Consultation Service
**PUT** `/doctors/services/{doctorId}/{serviceType}`

Updates a consultation service.

**Path Parameters:**
- `doctorId`: Unique doctor identifier
- `serviceType`: Service type

**Request Body:**
```json
{
  "pricePerHour": 13000,
  "isEnabled": true,
  "displayName": "Premium Video Consultation",
  "description": "Enhanced video consultation with additional features",
  "duration": 75
}
```

**Response (200):**
```json
{
  "message": "Consultation service updated successfully"
}
```

---

### 5. Delete Consultation Service
**DELETE** `/doctors/services/{doctorId}/{serviceType}`

Removes a consultation service.

**Path Parameters:**
- `doctorId`: Unique doctor identifier
- `serviceType`: Service type

**Response (200):**
```json
{
  "message": "Consultation service deleted successfully"
}
```

---

## Doctor Availability APIs

### 1. Create Doctor Availability
**POST** `/doctors/availability`

Creates availability schedule for a doctor.

**Request Body:**
```json
{
  "doctorId": "doc_123456789",
  "availableDays": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
  "workStartTime": "09:00 AM",
  "workEndTime": "05:00 PM",
  "timezone": "America/New_York",
  "isRecurring": true,
  "timeSlots": []
}
```

**Response (201):**
```json
{
  "availabilityId": "doc_123456789#recurring",
  "message": "Doctor availability created successfully",
  "generatedSlots": 40
}
```

**Validation Rules:**
- `doctorId`: Required, must exist in DoctorBasicInfo table
- `availableDays`: Required, array of valid day names
- `workStartTime`: Required, valid time format
- `workEndTime`: Required, must be after workStartTime
- `timezone`: Optional, defaults to UTC
- `isRecurring`: Optional, defaults to true

---

### 2. Get Doctor Availability
**GET** `/doctors/availability/{doctorId}`

Retrieves doctor's availability schedule.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Query Parameters:**
- `date` (optional): Specific date (YYYY-MM-DD)
- `includeSlots` (optional): Include time slots (true/false, default: false)

**Response (200):**
```json
{
  "availabilityId": "doc_123456789#recurring",
  "doctorId": "doc_123456789",
  "availableDays": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
  "workStartTime": "09:00 AM",
  "workEndTime": "05:00 PM",
  "timezone": "America/New_York",
  "isRecurring": true,
  "timeSlots": [
    {
      "slotId": "slot_001",
      "startTime": "09:00 AM",
      "endTime": "10:00 AM",
      "isAvailable": true,
      "isBooked": false
    },
    {
      "slotId": "slot_002",
      "startTime": "10:00 AM",
      "endTime": "11:00 AM",
      "isAvailable": true,
      "isBooked": true,
      "appointmentId": "apt_123456"
    }
  ],
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-20T14:45:00Z"
}
```

---

### 3. Get Available Time Slots
**GET** `/doctors/availability/{doctorId}/slots`

Retrieves only available (unboked) time slots for a doctor.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Query Parameters:**
- `date` (optional): Specific date (YYYY-MM-DD)
- `startDate` (optional): Date range start
- `endDate` (optional): Date range end

**Response (200):**
```json
{
  "availableSlots": [
    {
      "slotId": "slot_001",
      "date": "2024-01-25",
      "startTime": "09:00 AM",
      "endTime": "10:00 AM",
      "isAvailable": true,
      "isBooked": false
    },
    {
      "slotId": "slot_003",
      "date": "2024-01-25",
      "startTime": "11:00 AM",
      "endTime": "12:00 PM",
      "isAvailable": true,
      "isBooked": false
    }
  ],
  "totalSlots": 2
}
```

---

### 4. Update Doctor Availability
**PUT** `/doctors/availability/{doctorId}`

Updates doctor's availability schedule.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Request Body:**
```json
{
  "availableDays": ["Monday", "Tuesday", "Wednesday", "Thursday"],
  "workStartTime": "08:00 AM",
  "workEndTime": "06:00 PM",
  "timezone": "America/New_York"
}
```

**Response (200):**
```json
{
  "message": "Doctor availability updated successfully",
  "regeneratedSlots": 32
}
```

---

### 5. Generate Time Slots
**POST** `/doctors/availability/{doctorId}/generate-slots`

Regenerates time slots based on current availability settings.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Request Body:**
```json
{
  "slotDuration": 60,
  "bufferTime": 15,
  "startDate": "2024-01-25",
  "endDate": "2024-02-25"
}
```

**Response (200):**
```json
{
  "message": "Time slots generated successfully",
  "generatedSlots": 120,
  "dateRange": {
    "startDate": "2024-01-25",
    "endDate": "2024-02-25"
  }
}
```

---

## Aggregated Doctor APIs

### 1. Get Complete Doctor Profile
**GET** `/doctors/{doctorId}/complete`

Retrieves aggregated doctor data from all tables for backward compatibility.

**Path Parameters:**
- `doctorId`: Unique doctor identifier

**Response (200):**
```json
{
  "doctorId": "doc_123456789",
  "name": "Dr. Arlene McCoy",
  "title": "Clinical Psychologist",
  "location": "New York, NY",
  "rating": 4.7,
  "yearsExperience": 8,
  "imagePath": "public/images/doctor1.png",
  "educationalQualification": "PhD Clinical Psychology, Harvard University",
  "specialties": ["anxiety", "depression", "cognitive therapy"],
  "bio": "Dr. McCoy is a licensed clinical psychologist...",
  "profileImagePath": "public/images/doctor1_profile.png",
  "reviews": [
    {
      "reviewId": "rev_987654321",
      "reviewerName": "Sarah Johnson",
      "rating": 5,
      "comment": "Excellent doctor, very understanding and helpful.",
      "timeAgo": "2 weeks ago",
      "createdAt": "2024-01-05T09:15:00Z"
    }
  ],
  "consultationServices": [
    {
      "type": "video",
      "pricePerHour": 12000,
      "isEnabled": true,
      "displayName": "Video Consultation",
      "iconPath": "public/images/videocam.svg"
    }
  ],
  "availability": {
    "availableDays": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    "workStartTime": "09:00 AM",
    "workEndTime": "05:00 PM",
    "timezone": "America/New_York"
  },
  "isActive": true,
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-20T14:45:00Z"
}
```

---

### 2. Search Doctors
**GET** `/doctors/search`

Advanced search across all doctor data.

**Query Parameters:**
- `specialty` (optional): Filter by specialty
- `location` (optional): Filter by location
- `minRating` (optional): Minimum rating filter
- `maxPrice` (optional): Maximum price per hour filter
- `serviceType` (optional): Required service type
- `availableDate` (optional): Must have availability on date
- `limit` (optional): Number of results (default: 20)

**Response (200):**
```json
{
  "doctors": [
    {
      "doctorId": "doc_123456789",
      "name": "Dr. Arlene McCoy",
      "title": "Clinical Psychologist",
      "location": "New York, NY",
      "rating": 4.7,
      "yearsExperience": 8,
      "specialties": ["anxiety", "depression"],
      "minPrice": 8000,
      "maxPrice": 12000,
      "availableServices": ["video", "chat"],
      "nextAvailableSlot": "2024-01-25T09:00:00Z"
    }
  ],
  "totalResults": 1,
  "searchCriteria": {
    "specialty": "anxiety",
    "location": "New York",
    "minRating": 4.0
  }
}
```

---

## Data Models

### DoctorBasicInfo
```typescript
interface DoctorBasicInfo {
  doctorId: string;           // Primary Key
  name: string;               // Dr. Arlene McCoy
  title: string;              // Clinical Psychologist
  location: string;           // New York, NY
  rating: number;             // 4.7 (0-5)
  yearsExperience: number;    // 8 (0-50)
  imagePath: string;          // public/images/doctor1.png
  isActive: boolean;          // true
  createdAt: string;          // ISO timestamp
  updatedAt?: string;         // ISO timestamp
}
```

### DoctorProfile
```typescript
interface DoctorProfile {
  doctorId: string;                    // Primary Key (Foreign Key)
  educationalQualification: string;    // PhD Clinical Psychology, Harvard
  specialties: string[];               // ['anxiety', 'depression']
  bio: string;                         // Detailed biography
  profileImagePath: string;            // public/images/doctor1_profile.png
  reviews: Review[];                   // Array of review objects
  createdAt: string;                   // ISO timestamp
  updatedAt?: string;                  // ISO timestamp
}

interface Review {
  reviewId: string;           // Unique review identifier
  reviewerName: string;       // Sarah Johnson
  reviewerImagePath: string;  // public/images/patient1.png
  rating: number;             // 5 (1-5)
  comment: string;            // Review text
  timeAgo: string;            // 2 weeks ago
  createdAt: string;          // ISO timestamp
}
```

### ConsultationService
```typescript
interface ConsultationService {
  serviceId: string;           // Primary Key (doctorId#serviceType)
  doctorId: string;            // Foreign Key
  type: 'video' | 'chat' | 'phone' | 'in-person';
  pricePerHour: number;        // Price in cents (12000 = $120.00)
  isEnabled: boolean;          // Service availability
  iconPath: string;            // public/images/videocam.svg
  displayName: string;         // Video Consultation
  description?: string;        // Optional service description
  duration?: number;           // Default duration in minutes
  createdAt: string;           // ISO timestamp
  updatedAt?: string;          // ISO timestamp
}
```

### DoctorAvailability
```typescript
interface DoctorAvailability {
  availabilityId: string;      // Primary Key (doctorId#date or doctorId#recurring)
  doctorId: string;            // Foreign Key
  availableDays: string[];     // ['Monday', 'Tuesday', ...]
  workStartTime: string;       // 09:00 AM
  workEndTime: string;         // 05:00 PM
  timeSlots: TimeSlot[];       // Generated time slots
  timezone?: string;           // America/New_York
  isRecurring: boolean;        // true for weekly patterns
  specificDate?: string;       // For date-specific availability
  createdAt: string;           // ISO timestamp
  updatedAt?: string;          // ISO timestamp
}

interface TimeSlot {
  slotId: string;              // Unique slot identifier
  startTime: string;           // 09:00 AM
  endTime: string;             // 10:00 AM
  isAvailable: boolean;        // Slot availability
  isBooked: boolean;           // Booking status
  appointmentId?: string;      // Associated appointment ID
}
```

### CompleteDoctorProfile (Aggregated)
```typescript
interface CompleteDoctorProfile {
  // Basic Information
  doctorId: string;
  name: string;
  title: string;
  location: string;
  rating: number;
  yearsExperience: number;
  imagePath: string;
  
  // Profile Information
  educationalQualification: string;
  specialties: string[];
  bio: string;
  profileImagePath: string;
  reviews: Review[];
  
  // Consultation Services
  consultationServices: ConsultationService[];
  
  // Availability
  availability: DoctorAvailability;
  
  // Metadata
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}
```

---

## Error Responses

### Standard Error Format
```typescript
interface ApiErrorResponse {
  error: string;              // Error type
  message: string;            // Human-readable message
  details?: any;              // Additional error details
  timestamp: string;          // ISO timestamp
  requestId: string;          // Request identifier
}
```

### Common Error Types

**400 Bad Request - Validation Error**
```json
{
  "error": "VALIDATION_ERROR",
  "message": "Request validation failed",
  "details": {
    "validationErrors": [
      "Rating must be between 0 and 5",
      "Years of experience cannot exceed 50"
    ]
  },
  "timestamp": "2024-01-25T10:30:00Z",
  "requestId": "req_123456789"
}
```

**404 Not Found - Resource Not Found**
```json
{
  "error": "RESOURCE_NOT_FOUND",
  "message": "Doctor with ID doc_123456789 not found",
  "timestamp": "2024-01-25T10:30:00Z",
  "requestId": "req_123456789"
}
```

**409 Conflict - Referential Integrity Error**
```json
{
  "error": "REFERENTIAL_INTEGRITY_ERROR",
  "message": "Cannot create profile: Doctor with ID doc_123456789 does not exist",
  "details": {
    "foreignKey": "doctorId",
    "referencedTable": "DoctorBasicInfo"
  },
  "timestamp": "2024-01-25T10:30:00Z",
  "requestId": "req_123456789"
}
```

**500 Internal Server Error - Transaction Error**
```json
{
  "error": "TRANSACTION_ERROR",
  "message": "Failed to complete multi-table operation",
  "details": {
    "operation": "cascadeDelete",
    "affectedTables": ["DoctorProfile", "ConsultationServices"]
  },
  "timestamp": "2024-01-25T10:30:00Z",
  "requestId": "req_123456789"
}
```

---

## Migration Guide

### From Legacy Single-Table Structure

The new normalized structure replaces the monolithic `DoctorsTable` with four specialized tables. Here's how to migrate:

#### Legacy Structure
```json
{
  "doctorId": "doc_123456789",
  "email": "doctor@example.com",
  "firstName": "Arlene",
  "lastName": "McCoy",
  "specialization": "Clinical Psychology",
  "bio": "Experienced psychologist...",
  "availability": {
    "monday": { "start": "09:00", "end": "17:00" }
  },
  "consultationTypes": ["video", "chat"],
  "pricePerHour": 120
}
```

#### New Normalized Structure

**1. Basic Information** (`/doctors/basic`)
```json
{
  "doctorId": "doc_123456789",
  "name": "Dr. Arlene McCoy",
  "title": "Clinical Psychologist",
  "location": "New York, NY",
  "rating": 4.7,
  "yearsExperience": 8,
  "imagePath": "public/images/doctor1.png"
}
```

**2. Profile Details** (`/doctors/profile`)
```json
{
  "doctorId": "doc_123456789",
  "educationalQualification": "PhD Clinical Psychology",
  "specialties": ["anxiety", "depression"],
  "bio": "Experienced psychologist...",
  "profileImagePath": "public/images/doctor1_profile.png",
  "reviews": []
}
```

**3. Consultation Services** (`/doctors/services`)
```json
[
  {
    "doctorId": "doc_123456789",
    "type": "video",
    "pricePerHour": 12000,
    "isEnabled": true,
    "displayName": "Video Consultation"
  },
  {
    "doctorId": "doc_123456789",
    "type": "chat",
    "pricePerHour": 8000,
    "isEnabled": true,
    "displayName": "Chat Consultation"
  }
]
```

**4. Availability** (`/doctors/availability`)
```json
{
  "doctorId": "doc_123456789",
  "availableDays": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
  "workStartTime": "09:00 AM",
  "workEndTime": "05:00 PM",
  "timeSlots": []
}
```

### Migration Steps

1. **Data Export**: Extract existing doctor data from legacy table
2. **Data Transformation**: Split monolithic records into normalized format
3. **Parallel Write**: Write to both old and new structures during transition
4. **API Update**: Update client applications to use new endpoints
5. **Validation**: Verify data integrity across all tables
6. **Cutover**: Switch to new structure and remove legacy table

### Backward Compatibility

The `/doctors/{doctorId}/complete` endpoint provides backward compatibility by aggregating data from all four tables into the legacy format.

### Client Migration Examples

**Before (Legacy)**
```javascript
// Get complete doctor information
const doctor = await api.get(`/doctors/${doctorId}`);
```

**After (Normalized)**
```javascript
// Option 1: Use backward compatibility endpoint
const doctor = await api.get(`/doctors/${doctorId}/complete`);

// Option 2: Fetch specific data domains
const basicInfo = await api.get(`/doctors/basic/${doctorId}`);
const profile = await api.get(`/doctors/profile/${doctorId}`);
const services = await api.get(`/doctors/services/${doctorId}`);
const availability = await api.get(`/doctors/availability/${doctorId}`);
```

### Performance Considerations

- **Improved**: Individual domain updates no longer require full record rewrites
- **Improved**: Specialized queries can target specific tables with optimized indexes
- **Trade-off**: Complete doctor profiles require multiple table queries (mitigated by aggregation service)
- **Improved**: Parallel processing of independent data domains

### Benefits of New Structure

1. **Granular Updates**: Update specific data domains without affecting others
2. **Better Performance**: Optimized queries with domain-specific indexes
3. **Scalability**: Independent scaling of different data types
4. **Maintainability**: Clear separation of concerns
5. **Flexibility**: Easy to add new data domains or modify existing ones

This normalized structure provides better data organization, improved performance, and enhanced maintainability while maintaining backward compatibility during the migration period.