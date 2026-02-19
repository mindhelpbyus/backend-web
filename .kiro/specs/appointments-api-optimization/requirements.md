# Requirements Document: Appointments API Optimization

## Introduction

This feature optimizes the Appointments API to align with the Therapist App's frontend data model requirements. The current API responses use camelCase naming conventions and return minimal appointment data without enriched client/therapist profile information. The frontend Session.fromJson() method expects snake_case field names, computed values (like duration), and nested client/therapist objects with complete profile data. This optimization will transform the API response structure to match frontend expectations, eliminating the need for additional API calls and client-side data manipulation.

The feature consolidates terminology around three core entities:
- **Appointment**: Represents a scheduled therapy session
- **Client**: Represents a therapy patient
- **Therapist**: Represents a therapy provider

## Glossary

- **Appointments_API**: The backend REST API service that manages appointment data through endpoints under /appointments/*
- **Appointment**: A scheduled therapy session between a client and therapist (database model: Appointment)
- **Client**: A therapy patient who receives services (database model: User with role='client')
- **Therapist**: A therapy provider who delivers services (database model: User with role='therapist')
- **Session_Model**: The frontend Dart/Flutter data model class that deserializes appointment JSON responses via fromJson()
- **Appointment_Record**: A Prisma database record representing a scheduled appointment
- **Data_Transformation_Service**: The backend TypeScript service (src/lib/data-transformation-service.ts) responsible for converting Prisma query results to API response format
- **Appointment_Service**: The backend TypeScript service (src/lib/appointment-service.ts) that executes Prisma database queries for appointments
- **User_Record**: A Prisma database record containing basic user information (firstName, lastName, profilePhoto, etc.)
- **Therapist_Profile**: Extended profile data for therapists including title, location, specialties, and credentials
- **Client_Profile**: Extended profile data for clients including medical history, assigned therapist, and preferences

## Requirements

### Requirement 1: Field Name Transformation to Snake Case

**User Story:** As a frontend developer, I want all appointment API responses to use snake_case field names, so that the Session.fromJson() method can deserialize responses without manual field mapping or transformation logic.

#### Acceptance Criteria

1. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL rename appointmentId to appointment_id
2. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL rename therapistId to therapist_id
3. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL rename clientId to client_id
4. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL rename startTime to session_time
5. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL rename videoRoomId to video_session_name
6. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL rename createdAt to created_at
7. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL preserve status and notes fields with snake_case naming

### Requirement 2: Duration Calculation

**User Story:** As a frontend developer, I want the API to return a pre-calculated duration field in minutes, so that I don't need to compute the session length from startTime and endTime on the client side.

#### Acceptance Criteria

1. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL calculate duration as the difference between endTime and startTime in minutes
2. WHEN the Data_Transformation_Service calculates duration, THE Data_Transformation_Service SHALL return the value as an integer representing minutes
3. WHEN endTime is before startTime, THE Data_Transformation_Service SHALL return a duration of zero
4. WHEN either startTime or endTime is null, THE Data_Transformation_Service SHALL return a duration of zero

### Requirement 3: Session Topic Field Mapping

**User Story:** As a frontend developer, I want the API to return a session_topic field mapped from consultingReason, so that the frontend can display the appointment purpose using the expected field name.

#### Acceptance Criteria

1. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL map the consultingReason field to session_topic
2. WHEN consultingReason is null or empty, THE Data_Transformation_Service SHALL return null as session_topic
3. WHEN consultingReason contains a value, THE Data_Transformation_Service SHALL preserve the exact string value in session_topic

### Requirement 4: Client Name Aggregation

**User Story:** As a frontend developer, I want the API to return a pre-aggregated client_name field at the root level, so that I don't need to concatenate firstName and lastName or navigate nested objects on the frontend.

#### Acceptance Criteria

1. WHEN the Data_Transformation_Service transforms an appointment response with a client relation, THE Data_Transformation_Service SHALL aggregate client_name from the client's firstName and lastName with a single space separator
2. WHEN the client's firstName is empty or null, THE Data_Transformation_Service SHALL return only the lastName as client_name
3. WHEN the client's lastName is empty or null, THE Data_Transformation_Service SHALL return only the firstName as client_name
4. WHEN both firstName and lastName are empty or null, THE Data_Transformation_Service SHALL return an empty string as client_name
5. WHEN the client relation is null, THE Data_Transformation_Service SHALL return null as client_name

### Requirement 5: Client Image Path Extraction

**User Story:** As a frontend developer, I want the API to return a client_image_path field at the root level, so that I can display client profile photos without navigating nested objects.

#### Acceptance Criteria

1. WHEN the Data_Transformation_Service transforms an appointment response with a client relation, THE Data_Transformation_Service SHALL extract client_image_path from the client's profilePhoto field
2. WHEN the client's profilePhoto is null or empty, THE Data_Transformation_Service SHALL return null as client_image_path
3. WHEN the client relation is null, THE Data_Transformation_Service SHALL return null as client_image_path

### Requirement 6: Nested Client Object Enrichment

**User Story:** As a frontend developer, I want the API to return a nested client object with complete profile information, so that I can display comprehensive client details without making additional API calls.

#### Acceptance Criteria

1. WHEN the Data_Transformation_Service transforms an appointment response with a client relation, THE Data_Transformation_Service SHALL include a nested client object
2. WHEN the Data_Transformation_Service includes a client object, THE Data_Transformation_Service SHALL populate the client.id field from the client's user ID as a string
3. WHEN the Data_Transformation_Service includes a client object, THE Data_Transformation_Service SHALL populate the client.name field from firstName and lastName concatenation with a space separator
4. WHEN the Data_Transformation_Service includes a client object, THE Data_Transformation_Service SHALL populate the client.gender field from the User_Record gender field
5. WHEN the Data_Transformation_Service includes a client object, THE Data_Transformation_Service SHALL populate the client.dateOfBirth field from the User_Record dateOfBirth field as an ISO string
6. WHEN the Data_Transformation_Service includes a client object, THE Data_Transformation_Service SHALL populate the client.profilePhoto field from the User_Record profilePhoto field
7. WHEN the client relation is null, THE Data_Transformation_Service SHALL return null for the entire client object

### Requirement 7: Nested Therapist Object Enrichment

**User Story:** As a frontend developer, I want the API to return a nested therapist object with complete profile information, so that I can display comprehensive therapist details without making additional API calls.

#### Acceptance Criteria

1. WHEN the Data_Transformation_Service transforms an appointment response with a therapist relation, THE Data_Transformation_Service SHALL include a nested therapist object
2. WHEN the Data_Transformation_Service includes a therapist object, THE Data_Transformation_Service SHALL populate the therapist.id field from the therapist's user ID as a string
3. WHEN the Data_Transformation_Service includes a therapist object, THE Data_Transformation_Service SHALL populate the therapist.name field from firstName and lastName concatenation with a space separator
4. WHEN the Data_Transformation_Service includes a therapist object and therapistProfile exists, THE Data_Transformation_Service SHALL populate the therapist.title field from the Therapist_Profile title field
5. WHEN the Data_Transformation_Service includes a therapist object and therapistProfile exists, THE Data_Transformation_Service SHALL populate the therapist.location field from the Therapist_Profile location field
6. WHEN the Data_Transformation_Service includes a therapist object, THE Data_Transformation_Service SHALL populate the therapist.profilePhoto field from the User_Record profilePhoto field
7. WHEN therapistProfile is null, THE Data_Transformation_Service SHALL return null for therapist.title and therapist.location

### Requirement 8: Database Query Enhancement for Relations

**User Story:** As a backend developer, I want the Appointment_Service to include client and therapist relations in database queries, so that the Data_Transformation_Service has access to all required profile data for response enrichment.

#### Acceptance Criteria

1. WHEN the Appointment_Service queries appointments via getAppointmentById, THE Appointment_Service SHALL include the client relation in the Prisma query
2. WHEN the Appointment_Service queries appointments via getAppointmentById, THE Appointment_Service SHALL include the therapist relation with therapistProfile in the Prisma query
3. WHEN the Appointment_Service queries appointments via getTherapistAppointments, THE Appointment_Service SHALL include the client relation in the Prisma query
4. WHEN the Appointment_Service queries appointments via getTherapistAppointments, THE Appointment_Service SHALL include the therapist relation with therapistProfile in the Prisma query
5. WHEN the Appointment_Service queries appointments via getClientAppointments, THE Appointment_Service SHALL include the client relation in the Prisma query
6. WHEN the Appointment_Service queries appointments via getClientAppointments, THE Appointment_Service SHALL include the therapist relation with therapistProfile in the Prisma query
7. WHEN the Appointment_Service queries appointments via getAppointments, THE Appointment_Service SHALL include both client and therapist relations with therapistProfile in the Prisma query

### Requirement 9: Consistent Endpoint Response Format

**User Story:** As a frontend developer, I want all appointment endpoints to return the enriched response format consistently, so that I can use the same Session.fromJson() deserialization logic throughout the application.

#### Acceptance Criteria

1. WHEN GET /appointments is called, THE Appointments_API SHALL return all appointments in the enriched snake_case format with nested objects
2. WHEN GET /appointments/{id} is called, THE Appointments_API SHALL return the single appointment in the enriched snake_case format with nested objects
3. WHEN GET /appointments/therapist/{therapistId} is called, THE Appointments_API SHALL return all therapist appointments in the enriched snake_case format with nested objects
4. WHEN GET /appointments/client/{clientId} is called, THE Appointments_API SHALL return all client appointments in the enriched snake_case format with nested objects
5. WHEN POST /appointments is called, THE Appointments_API SHALL return the created appointment in the enriched snake_case format with nested objects
6. WHEN PUT /appointments/{id} is called, THE Appointments_API SHALL return the updated appointment in the enriched snake_case format with nested objects
7. WHEN DELETE /appointments/{id}/cancel is called, THE Appointments_API SHALL return the cancelled appointment in the enriched snake_case format with nested objects

### Requirement 10: Data Integrity and Field Preservation

**User Story:** As a backend developer, I want the API optimization to preserve all existing data fields and values, so that no information is lost during the transformation and existing functionality remains intact.

#### Acceptance Criteria

1. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL preserve the status field value
2. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL preserve the notes field value
3. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL preserve the type field value
4. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL preserve cancellation-related fields (cancelledAt, cancelledBy, cancellationReason)
5. WHEN the Data_Transformation_Service transforms an appointment response, THE Data_Transformation_Service SHALL preserve fee-related fields (sessionFees, totalFees) in snake_case format

### Requirement 11: Complete Response Structure Validation

**User Story:** As a frontend developer, I want the API response structure to exactly match the Session.fromJson() expectations, so that deserialization works without errors or missing data.

#### Acceptance Criteria

1. WHEN the Appointments_API returns an appointment response, THE Appointments_API SHALL include all required root-level fields: appointment_id, therapist_id, client_id, session_time, duration, status, session_topic, client_name, client_image_path, notes, video_session_name, created_at
2. WHEN the Appointments_API returns an appointment response with a client, THE Appointments_API SHALL include a client object with fields: id, name, gender, dateOfBirth, profilePhoto
3. WHEN the Appointments_API returns an appointment response with a therapist, THE Appointments_API SHALL include a therapist object with fields: id, name, title, location, profilePhoto
4. WHEN the Appointments_API serializes the response to JSON, THE Appointments_API SHALL produce valid JSON that matches the specified structure
5. WHEN the Appointments_API returns an appointment response, THE Appointments_API SHALL use snake_case naming for all field names at all nesting levels
