# Requirements: Therapist App Data Models and API Layer

## Overview
Build optimized data models and an API layer for the therapist app, following the community app architecture patterns. The system should provide comprehensive data models for all therapist app pages with a mock API layer for dummy data generation.

## Business Requirements

### BR-1: Therapist Profile Management
**Priority:** High  
**Description:** Support complete therapist profile data including professional credentials, specialties, availability, and ratings.

**Acceptance Criteria:**
- Therapist profile includes: name, title, credentials, specialties, bio, experience, location, rating
- Support for profile photos and background images
- Professional information: license number, NPI, certifications
- Availability schedule management (weekly schedule with time slots)
- Session fees and accepted insurances

### BR-2: Client Management
**Priority:** High  
**Description:** Manage client profiles with medical history, treatment plans, and safety assessments.

**Acceptance Criteria:**
- Client profile includes: personal info, assigned therapist, medical history
- Treatment plan tracking
- Safety risk assessment (low/medium/high)
- Emergency contact information
- Insurance details

### BR-3: Appointment Management
**Priority:** High  
**Description:** Handle appointment scheduling, status tracking, and session details.

**Acceptance Criteria:**
- Appointment data: therapist, client, date/time, duration, type
- Status tracking: scheduled, confirmed, completed, cancelled, no-show
- Payment integration: session fees, GST, service charges, transaction IDs
- Video session details: room URL, room ID
- Cancellation tracking with reason and refund details

### BR-4: Clinical Notes
**Priority:** High  
**Description:** Support clinical documentation with SOAP/DAP note formats. **Note: Backend API already exists at `/clinical-notes` - only Flutter data models and service layer needed.**

**Acceptance Criteria:**
- Note types: SOAP, DAP, progress notes
- SOAP components: Subjective, Objective, Assessment, Plan
- Diagnosis tracking (ICD-10 codes)
- Digital signature support
- Addendum capability
- Integration with existing Clinical Notes API endpoints

### BR-5: Reviews and Ratings
**Priority:** Medium  
**Description:** Manage therapist reviews from clients. **Note: Backend API already exists at `/doctors/profile/{doctorId}/reviews` - only Flutter data models and service layer needed.**

**Acceptance Criteria:**
- Review data: rating (1-5), comment, reviewer name
- Anonymous review option
- Link to specific appointments
- Aggregate rating calculation
- Integration with existing Reviews API endpoints

### BR-6: Journal Entries
**Priority:** Medium  
**Description:** Support client journaling with mood tracking and tags. **Note: Backend API already exists at `/journal` - only Flutter data models and service layer needed.**

**Acceptance Criteria:**
- Journal entry: content, mood, tags, timestamp
- Tag-based organization
- Mood tracking over time
- Integration with existing Journal API endpoints

### BR-7: Daily Mood Tracking
**Priority:** Medium  
**Description:** Track client daily mood entries. **Note: Backend API already exists at `/moods` - only Flutter data models and service layer needed.**

**Acceptance Criteria:**
- Daily mood entry with timestamp
- Mood history visualization support
- Trend analysis capability
- Integration with existing Daily Mood API endpoints

### BR-8: User Action Tracking
**Priority:** Medium  
**Description:** Track and log user interactions including button clicks, form submissions, and navigation for analytics and debugging.

**Acceptance Criteria:**
- Track button clicks with intent and context
- Track form submissions with validation status
- Track navigation events with source and destination
- Track search and filter actions
- Track appointment-specific actions (book, cancel, join)
- Track profile actions (view, edit, save)
- Support batch action logging
- Query action history by user, date range, and action type

### BR-9: Questionnaire Management
**Priority:** High  
**Description:** Support intake questionnaires and assessments for client onboarding and ongoing evaluation.

**Acceptance Criteria:**
- Multiple questionnaire types (intake, assessment, follow-up, feedback)
- Sectioned questions with ordering
- Multiple question types (text, multiple choice, checkbox, scale, date, long text)
- Required/optional questions
- Answer validation
- Progress tracking
- Save and resume capability

### BR-10: Notification Preferences
**Priority:** Medium  
**Description:** Manage user notification preferences and settings.

**Acceptance Criteria:**
- Toggle notifications by type (appointments, messages, journal, mood, marketing)
- Choose notification channels (push, email, SMS)
- Set reminder times
- Mute specific days
- Device-level settings (sound, vibration, badge)

### BR-11: Therapy Sessions
**Priority:** High  
**Description:** Manage therapy sessions including activities and exercises.

**Acceptance Criteria:**
- Session scheduling and status tracking
- In-session activities (breathing, meditation, journaling, discussion, homework)
- Breathing exercise guidance with customizable timing
- Session notes for therapist and client
- Homework assignment tracking
- Next session scheduling

### BR-12: Onboarding Flow
**Priority:** Medium  
**Description:** Guide new users through onboarding process.

**Acceptance Criteria:**
- Multi-step onboarding flow
- Progress tracking
- Step completion validation
- Skip optional steps
- Resume incomplete onboarding

### BR-13: Video Conference
**Priority:** High  
**Description:** Support video therapy sessions with quality management.

**Acceptance Criteria:**
- Video room creation and joining
- Participant management (therapist, client, observer)
- Audio/video controls
- Quality settings (resolution, bitrate, frame rate)
- Session recording capability
- Connection status monitoring

## Technical Requirements

### TR-1: Data Model Architecture
**Priority:** High  
**Description:** Follow Flutter/Dart data model patterns from community app.

**Acceptance Criteria:**
- Dart classes with immutable properties
- fromJson/toJson serialization methods
- Equatable implementation for value comparison
- Null safety support
- Clear property naming conventions

### TR-2: API Service Layer
**Priority:** High  
**Description:** Create service classes following community app patterns.

**Acceptance Criteria:**
- Service classes for each domain (TherapistService, ClientService, AppointmentService, etc.)
- ApiClient integration for HTTP requests
- Error handling and fallback mechanisms
- Caching strategy for frequently accessed data
- Async/await patterns

### TR-3: Mock Data Generation
**Priority:** High  
**Description:** Provide dummy data generators for testing and development.

**Acceptance Criteria:**
- Factory methods for generating realistic test data
- Configurable data generation (quantity, variety)
- Consistent data relationships (therapist-client-appointment links)
- Seed data for common scenarios

### TR-4: Type Safety
**Priority:** High  
**Description:** Ensure type-safe data handling throughout.

**Acceptance Criteria:**
- Strong typing for all properties
- Enum types for status fields
- DateTime handling for timestamps
- Proper null handling

### TR-5: Performance Optimization
**Priority:** Medium  
**Description:** Optimize data models for performance.

**Acceptance Criteria:**
- Lazy loading for nested objects
- Pagination support for lists
- Efficient JSON parsing
- Memory-efficient data structures

## Data Model Requirements

### DM-1: Therapist Models
- TherapistProfile (complete profile with all details)
- TherapistListItem (lightweight for list views)
- TherapistAvailability (weekly schedule)

### DM-2: Client Models
- ClientProfile (complete profile)
- ClientListItem (lightweight for list views)
- MedicalHistory
- TreatmentPlan
- SafetyAssessment

### DM-3: Appointment Models
- Appointment (complete appointment details)
- AppointmentListItem (lightweight for list views)
- AppointmentHistory (historical view with clinical notes)
- AppointmentConfirmation (booking confirmation)

### DM-4: Clinical Models
- ClinicalNote (SOAP/DAP notes)
- Diagnosis
- TreatmentNote

### DM-5: Supporting Models
- Review
- JournalEntry
- DailyMood
- ConsultationService
- PaymentDetails

### DM-6: Action Tracking Models
- UserAction (base action model)
- ButtonClickAction (button interactions)
- FormSubmitAction (form submissions)
- NavigationAction (screen navigation)
- SearchAction (search queries)
- FilterAction (filter applications)
- AppointmentAction (appointment-specific actions)
- ProfileAction (profile-specific actions)

### DM-7: Questionnaire Models
- Questionnaire (intake/assessment questionnaires)
- QuestionSection (grouped questions)
- Question (individual questions with validation)
- QuestionnaireResponse (user answers)

### DM-8: Notification Models
- NotificationPreferences (user notification settings)
- NotificationSettings (device-level settings)

### DM-9: Session Models
- TherapySession (therapy session details)
- SessionActivity (in-session activities)
- BreathingExercise (guided breathing exercises)
- SessionNotes (session documentation)

### DM-10: Onboarding Models
- OnboardingProgress (user onboarding state)
- OnboardingStep (individual onboarding steps)

### DM-11: Video Conference Models
- VideoSession (video call session)
- VideoParticipant (call participants)
- VideoQuality (video quality settings)

## API Endpoints to Support

### Therapist Endpoints (✅ API EXISTS - Use existing backend)
- GET /therapists - List therapists with filters
- GET /therapists/:id - Get therapist profile
- GET /therapists/:id/complete - Get aggregated profile with availability and reviews
- GET /therapists/search - Advanced search with multiple filters
- POST /therapists - Create therapist profile
- PUT /therapists/:id - Update therapist profile

### Client Endpoints (✅ API EXISTS - Use existing backend)
- GET /clients - List clients
- GET /clients/:id - Get client profile
- POST /clients - Create client profile
- PUT /clients/:id - Update client profile
- GET /clients/by-cognito-id/:cognitoId - Get client by Cognito ID

### Appointment Endpoints (✅ API EXISTS - Use existing backend)
- GET /appointments - List appointments with filters
- GET /appointments/:id - Get appointment details
- POST /appointments - Create appointment
- PUT /appointments/:id - Update appointment
- DELETE /appointments/:id - Cancel appointment
- GET /appointments/therapist/:therapistId - Get therapist appointments
- GET /appointments/client/:clientId - Get client appointments
- POST /appointments/order - Create payment order
- POST /appointments/payment/confirm - Confirm payment

### Clinical Note Endpoints (✅ API EXISTS - Use existing backend)
- GET /clinical-notes - List notes with filters
- POST /clinical-notes - Create clinical note (SOAP/DAP/progress)
- GET /clinical-notes/{noteId} - Get note details
- PUT /clinical-notes/{noteId} - Update note
- DELETE /clinical-notes/{noteId} - Delete note
- POST /clinical-notes/{noteId}/sign - Digitally sign note
- POST /clinical-notes/{noteId}/addendum - Add addendum to note
- GET /clinical-notes/therapist - Get notes by therapist (query param)
- GET /clinical-notes/client - Get notes by client (query param)
- GET /clinical-notes/appointment - Get notes by appointment (query param)
- GET /clinical-notes/signed - Get signed notes only
- GET /clinical-notes/type - Get notes by type (SOAP/DAP/progress)
- GET /clinical-notes/diagnosis - Get notes by diagnosis code

### Review Endpoints (✅ API EXISTS - Use existing backend)
- GET /doctors/profile/{doctorId}/reviews - Get therapist reviews
- POST /doctors/profile/{doctorId}/reviews - Submit review

### Journal Endpoints (✅ API EXISTS - Use existing backend)
- GET /journal/entries - List entries
- POST /journal/entries - Create entry
- GET /journal/entries/:id - Get entry
- PUT /journal/entries/:id - Update entry
- DELETE /journal/entries/:id - Delete entry
- GET /journal/tags - Get all tags

### Mood Endpoints (✅ API EXISTS - Use existing backend)
- GET /moods - List mood entries
- POST /moods - Create mood entry
- PUT /moods/:id - Update mood entry
- DELETE /moods/:id - Delete mood entry

## Correctness Properties

### CP-1: Data Integrity
**Property:** All required fields must be present and valid in serialized data.
**Test:** Verify fromJson/toJson round-trip preserves all data.

### CP-2: Type Safety
**Property:** No runtime type errors when parsing API responses.
**Test:** Parse various API response formats without exceptions.

### CP-3: Null Safety
**Property:** Nullable fields handle null values correctly.
**Test:** Parse responses with missing optional fields.

### CP-4: Relationship Consistency
**Property:** Related entities maintain referential integrity.
**Test:** Therapist ID in appointment matches actual therapist.

### CP-5: Date Handling
**Property:** DateTime fields parse and serialize correctly across timezones.
**Test:** Verify timezone-aware date handling.

## Success Criteria

1. All data models implemented following community app patterns
2. Complete API service layer with mock data support
3. 100% test coverage for data model serialization
4. Documentation for all models and services
5. Example usage code for each service
6. Performance benchmarks meet targets (< 100ms for model parsing)

## Out of Scope

- Actual backend API implementation (only mock/dummy data)
- Database schema design
- Authentication/authorization logic
- Real-time data synchronization
- File upload handling
- Push notification integration
