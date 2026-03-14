# Design: Therapist App Data Models and API Layer

## Architecture Overview

This design follows the Flutter/Dart architecture patterns established in the community app, with a clear separation between data models, API services, and mock data generation.

### Architecture Layers

```
┌─────────────────────────────────────────┐
│         UI Layer (Pages/Widgets)        │
└─────────────────┬───────────────────────┘
                  │
┌─────────────────▼───────────────────────┐
│      Service Layer (API Services)       │
│  - TherapistService                     │
│  - ClientService                        │
│  - AppointmentService                   │
│  - ClinicalNoteService                  │
└─────────────────┬───────────────────────┘
                  │
┌─────────────────▼───────────────────────┐
│         API Client Layer                │
│  - HTTP requests                        │
│  - Error handling                       │
│  - Response parsing                     │
└─────────────────┬───────────────────────┘
                  │
┌─────────────────▼───────────────────────┐
│         Data Model Layer                │
│  - Serialization (fromJson/toJson)      │
│  - Validation                           │
│  - Type safety                          │
└─────────────────────────────────────────┘
```

## Data Models Design

### 1. Therapist Models

#### TherapistProfile
Complete therapist profile with all details.

```dart
class TherapistProfile {
  final String id;
  final String firstName;
  final String lastName;
  final String? title;
  final String? licenseNumber;
  final String? npi;
  final List<String> clinicalSpecialties;
  final List<String> therapeuticModalities;
  final List<String> languagesSpoken;
  final List<int> sessionLengthsOffered;
  final List<String> acceptedInsurances;
  final double? sessionFees;
  final String? bio;
  final int? yearsOfExperience;
  final String? location;
  final double? rating;
  final bool acceptingNewClients;
  final String? profilePhoto;
  final String? backgroundImage;
  final TherapistAvailability? availability;
  final List<Review> reviews;
  
  // fromJson, toJson, copyWith, equality
}
```

#### TherapistListItem
Lightweight model for list views.

```dart
class TherapistListItem {
  final String id;
  final String name;
  final String? title;
  final String? location;
  final double? rating;
  final int? yearsOfExperience;
  final String? profilePhoto;
  final List<String> specialties;
  final double? sessionFees;
  final bool acceptingNewClients;
  
  // fromJson, toJson
}
```

#### TherapistAvailability
Weekly schedule with time slots.

```dart
class TherapistAvailability {
  final Map<String, List<TimeSlot>> weeklySchedule; // day -> slots
  final String timezone;
  
  // fromJson, toJson
}

class TimeSlot {
  final String startTime; // "09:00"
  final String endTime;   // "17:00"
  final bool isAvailable;
  
  // fromJson, toJson
}
```

### 2. Client Models

#### ClientProfile
Complete client profile.

```dart
class ClientProfile {
  final String id;
  final String firstName;
  final String lastName;
  final String? email;
  final String? phone;
  final DateTime? dateOfBirth;
  final String? gender;
  final String? profilePhoto;
  final String? assignedTherapistId;
  final MedicalHistory? medicalHistory;
  final TreatmentPlan? treatmentPlan;
  final SafetyAssessment? safetyAssessment;
  final EmergencyContact? emergencyContact;
  final InsuranceDetails? insurance;
  
  // fromJson, toJson, copyWith
}
```

#### ClientListItem
Lightweight for list views.

```dart
class ClientListItem {
  final String id;
  final String name;
  final String? profilePhoto;
  final String? assignedTherapistId;
  final String? safetyRiskLevel;
  final DateTime? lastAppointment;
  
  // fromJson, toJson
}
```

#### Supporting Client Models

```dart
class MedicalHistory {
  final List<String> conditions;
  final List<String> medications;
  final List<String> allergies;
  final String? notes;
  
  // fromJson, toJson
}

class TreatmentPlan {
  final String goals;
  final String interventions;
  final DateTime? startDate;
  final DateTime? reviewDate;
  
  // fromJson, toJson
}

class SafetyAssessment {
  final String riskLevel; // 'low', 'medium', 'high'
  final String? notes;
  final DateTime assessmentDate;
  
  // fromJson, toJson
}

class EmergencyContact {
  final String name;
  final String phone;
  final String relationship;
  
  // fromJson, toJson
}

class InsuranceDetails {
  final String? provider;
  final String? policyNumber;
  final String? groupNumber;
  
  // fromJson, toJson
}
```

### 3. Appointment Models

#### Appointment
Complete appointment details.

```dart
class Appointment {
  final String id;
  final String therapistId;
  final String? clientId;
  final DateTime startTime;
  final DateTime endTime;
  final String type; // 'individual', 'couples', 'family', 'group'
  final AppointmentStatus status;
  final String? consultingReason;
  final PaymentDetails? payment;
  final VideoSessionDetails? videoSession;
  final CancellationDetails? cancellation;
  final String? notes;
  
  // fromJson, toJson, copyWith
}

enum AppointmentStatus {
  scheduled,
  confirmed,
  completed,
  cancelled,
  noShow
}
```

#### AppointmentListItem
Lightweight for list views.

```dart
class AppointmentListItem {
  final String id;
  final String therapistName;
  final String? clientName;
  final DateTime startTime;
  final int durationMinutes;
  final AppointmentStatus status;
  final String? therapistPhoto;
  
  // fromJson, toJson
}
```

#### AppointmentHistory
Historical view with clinical notes.

```dart
class AppointmentHistory {
  final String appointmentId;
  final String therapistId;
  final String therapistName;
  final String? clientId;
  final String? clientName;
  final DateTime scheduledDateTime;
  final int durationMinutes;
  final String? consultingReason;
  final String? summary;
  final List<String>? diagnoses;
  final List<String>? treatmentNotes;
  final AppointmentStatus status;
  final DateTime? completedAt;
  
  // fromJson, toJson
}
```

#### Supporting Appointment Models

```dart
class PaymentDetails {
  final double sessionFees;
  final double? gst;
  final double? serviceCharge;
  final double totalFees;
  final String? transactionId;
  final String? refundTransactionId;
  
  // fromJson, toJson
}

class VideoSessionDetails {
  final String roomUrl;
  final String roomId;
  
  // fromJson, toJson
}

class CancellationDetails {
  final DateTime cancelledAt;
  final String cancelledBy;
  final String? reason;
  
  // fromJson, toJson
}
```

### 4. Clinical Note Models

#### ClinicalNote
SOAP/DAP note format.

```dart
class ClinicalNote {
  final String id;
  final String? appointmentId;
  final String therapistId;
  final String? clientId;
  final ClinicalNoteType noteType;
  final String? subjective;
  final String? objective;
  final String? assessment;
  final String? plan;
  final List<String> diagnoses; // ICD-10 codes
  final bool isSigned;
  final DateTime? signedAt;
  final String? signedBy;
  final List<Addendum> addendums;
  final DateTime createdAt;
  final DateTime updatedAt;
  
  // fromJson, toJson, copyWith
}

enum ClinicalNoteType {
  soap,
  dap,
  progressNote
}

class Addendum {
  final String content;
  final DateTime addedAt;
  final String addedBy;
  
  // fromJson, toJson
}
```

### 5. Review Models

```dart
class Review {
  final String id;
  final String therapistId;
  final String? clientId;
  final String? appointmentId;
  final String reviewerName;
  final double rating; // 1.0 - 5.0
  final String? comment;
  final bool isAnonymous;
  final DateTime createdAt;
  
  // fromJson, toJson
}
```

### 6. Journal and Mood Models

```dart
class JournalEntry {
  final String id;
  final String userId;
  final String content;
  final String? mood;
  final List<String> tags;
  final DateTime createdAt;
  final DateTime updatedAt;
  
  // fromJson, toJson
}

class DailyMood {
  final String id;
  final String userId;
  final String mood;
  final DateTime createdAt;
  
  // fromJson, toJson
}
```

### 7. UI Action Models

Models to capture user interactions and button clicks for analytics and state management.

#### UserAction
Base model for all user actions.

```dart
class UserAction {
  final String actionId;
  final String userId;
  final UserActionType actionType;
  final String screenName;
  final Map<String, dynamic> metadata;
  final DateTime timestamp;
  
  // fromJson, toJson
}

enum UserActionType {
  buttonClick,
  navigation,
  formSubmit,
  search,
  filter,
  sort,
  swipe,
  longPress,
  doubleTap,
}
```

### 8. Questionnaire Models

Models for intake questionnaires and assessments.

```dart
class Questionnaire {
  final String id;
  final String title;
  final String description;
  final QuestionnaireType type;
  final List<QuestionSection> sections;
  final bool isRequired;
  final int estimatedMinutes;
  
  // fromJson, toJson
}

enum QuestionnaireType {
  intake,
  assessment,
  followUp,
  feedback,
}

class QuestionSection {
  final String id;
  final String title;
  final List<Question> questions;
  final int order;
  
  // fromJson, toJson
}

class Question {
  final String id;
  final String text;
  final QuestionType type;
  final bool isRequired;
  final List<String>? options; // For multiple choice
  final String? placeholder;
  final Map<String, dynamic>? validation;
  
  // fromJson, toJson
}

enum QuestionType {
  text,
  multipleChoice,
  checkbox,
  scale,
  date,
  longText,
}

class QuestionnaireResponse {
  final String id;
  final String questionnaireId;
  final String userId;
  final Map<String, dynamic> answers; // questionId -> answer
  final bool isComplete;
  final DateTime startedAt;
  final DateTime? completedAt;
  
  // fromJson, toJson
}
```

### 9. Notification Models

Models for notification preferences and settings.

```dart
class NotificationPreferences {
  final String userId;
  final bool appointmentReminders;
  final bool messageNotifications;
  final bool journalReminders;
  final bool moodCheckIns;
  final bool marketingEmails;
  final NotificationChannel preferredChannel;
  final String? reminderTime; // "09:00"
  final List<String> mutedDays; // ["Saturday", "Sunday"]
  
  // fromJson, toJson
}

enum NotificationChannel {
  push,
  email,
  sms,
  all,
  none,
}

class NotificationSettings {
  final bool enabled;
  final bool sound;
  final bool vibration;
  final bool badge;
  final String? customSound;
  
  // fromJson, toJson
}
```

### 10. Session Models

Models for therapy sessions and exercises.

```dart
class TherapySession {
  final String id;
  final String appointmentId;
  final String therapistId;
  final String clientId;
  final SessionType type;
  final DateTime scheduledTime;
  final int durationMinutes;
  final SessionStatus status;
  final String? videoRoomUrl;
  final List<SessionActivity> activities;
  final SessionNotes? notes;
  
  // fromJson, toJson
}

enum SessionType {
  individual,
  couples,
  family,
  group,
}

enum SessionStatus {
  scheduled,
  inProgress,
  completed,
  cancelled,
}

class SessionActivity {
  final String id;
  final ActivityType type;
  final String title;
  final String? description;
  final int durationMinutes;
  final bool isCompleted;
  
  // fromJson, toJson
}

enum ActivityType {
  breathingExercise,
  meditation,
  journaling,
  discussion,
  homework,
}

class BreathingExercise {
  final String id;
  final String name;
  final String description;
  final int inhaleSeconds;
  final int holdSeconds;
  final int exhaleSeconds;
  final int cycles;
  final String? audioGuideUrl;
  
  // fromJson, toJson
}

class SessionNotes {
  final String sessionId;
  final String? therapistNotes;
  final String? clientNotes;
  final List<String> keyTopics;
  final String? homework;
  final DateTime? nextSessionDate;
  
  // fromJson, toJson
}
```

### 11. Onboarding Models

Models for user onboarding flow.

```dart
class OnboardingProgress {
  final String userId;
  final int currentStep;
  final int totalSteps;
  final Map<String, bool> completedSteps;
  final DateTime startedAt;
  final DateTime? completedAt;
  
  // fromJson, toJson
}

class OnboardingStep {
  final String id;
  final String title;
  final String description;
  final String? imageUrl;
  final OnboardingStepType type;
  final bool isRequired;
  
  // fromJson, toJson
}

enum OnboardingStepType {
  welcome,
  profileSetup,
  questionnaire,
  preferences,
  tutorial,
  completion,
}
```

### 12. Video Conference Models

Models for video session management.

```dart
class VideoSession {
  final String id;
  final String appointmentId;
  final String roomId;
  final String roomUrl;
  final List<VideoParticipant> participants;
  final VideoSessionStatus status;
  final DateTime startTime;
  final DateTime? endTime;
  final VideoQuality quality;
  final bool isRecording;
  
  // fromJson, toJson
}

enum VideoSessionStatus {
  waiting,
  active,
  ended,
  error,
}

class VideoParticipant {
  final String userId;
  final String name;
  final ParticipantRole role;
  final bool isAudioEnabled;
  final bool isVideoEnabled;
  final DateTime joinedAt;
  final DateTime? leftAt;
  
  // fromJson, toJson
}

enum ParticipantRole {
  therapist,
  client,
  observer,
}

class VideoQuality {
  final String resolution;
  final int bitrate;
  final int frameRate;
  final String codec;
  
  // fromJson, toJson
}
```

### 13. Button Click and Action Models
Specific model for button clicks.

```dart
class ButtonClickAction {
  final String buttonId;
  final String buttonLabel;
  final String screenName;
  final ButtonActionIntent intent;
  final Map<String, dynamic>? context; // Additional context data
  final DateTime timestamp;
  
  // fromJson, toJson
}

enum ButtonActionIntent {
  // Appointment actions
  bookAppointment,
  cancelAppointment,
  rescheduleAppointment,
  confirmAppointment,
  joinVideoSession,
  
  // Profile actions
  viewProfile,
  editProfile,
  saveProfile,
  uploadPhoto,
  
  // Clinical actions
  createNote,
  saveNote,
  signNote,
  addAddendum,
  
  // Review actions
  submitReview,
  viewReviews,
  
  // Journal actions
  createJournalEntry,
  saveJournalEntry,
  deleteJournalEntry,
  
  // Mood actions
  logMood,
  viewMoodHistory,
  
  // Navigation actions
  navigateBack,
  navigateToHome,
  navigateToProfile,
  navigateToAppointments,
  navigateToJournal,
  
  // Search/Filter actions
  applyFilter,
  clearFilter,
  search,
  sort,
  
  // General actions
  refresh,
  share,
  download,
  delete,
  cancel,
  confirm,
}
```

#### FormSubmitAction
Model for form submissions.

```dart
class FormSubmitAction {
  final String formId;
  final String formName;
  final FormType formType;
  final Map<String, dynamic> formData;
  final bool isValid;
  final List<String>? validationErrors;
  final DateTime timestamp;
  
  // fromJson, toJson
}

enum FormType {
  appointmentBooking,
  profileUpdate,
  clinicalNote,
  review,
  journalEntry,
  moodLog,
  search,
  filter,
}
```

#### NavigationAction
Model for navigation events.

```dart
class NavigationAction {
  final String fromScreen;
  final String toScreen;
  final NavigationTrigger trigger;
  final Map<String, dynamic>? parameters;
  final DateTime timestamp;
  
  // fromJson, toJson
}

enum NavigationTrigger {
  buttonClick,
  backButton,
  deepLink,
  notification,
  automaticRedirect,
}
```

#### SearchAction
Model for search interactions.

```dart
class SearchAction {
  final String searchQuery;
  final String searchContext; // 'therapists', 'appointments', etc.
  final Map<String, dynamic>? filters;
  final int? resultsCount;
  final DateTime timestamp;
  
  // fromJson, toJson
}
```

#### FilterAction
Model for filter applications.

```dart
class FilterAction {
  final String filterContext; // 'therapist_search', 'appointment_list', etc.
  final Map<String, dynamic> appliedFilters;
  final int? resultsCount;
  final DateTime timestamp;
  
  // fromJson, toJson
}
```

#### AppointmentAction
Specific model for appointment-related actions.

```dart
class AppointmentAction {
  final String appointmentId;
  final AppointmentActionType actionType;
  final String? therapistId;
  final String? clientId;
  final Map<String, dynamic>? actionData;
  final DateTime timestamp;
  
  // fromJson, toJson
}

enum AppointmentActionType {
  view,
  book,
  cancel,
  reschedule,
  confirm,
  joinVideo,
  addNote,
  submitReview,
}
```

#### ProfileAction
Model for profile-related actions.

```dart
class ProfileAction {
  final String profileId;
  final ProfileActionType actionType;
  final String? fieldChanged;
  final dynamic oldValue;
  final dynamic newValue;
  final DateTime timestamp;
  
  // fromJson, toJson
}

enum ProfileActionType {
  view,
  edit,
  save,
  cancel,
  uploadPhoto,
  updateAvailability,
  updateSpecialties,
}
```

## Service Layer Design

### 1. TherapistService

```dart
class TherapistService {
  final ApiClient _apiClient;
  final Map<String, TherapistProfile> _profileCache = {};
  
  // List therapists with filters
  Future<List<TherapistListItem>> listTherapists({
    int limit = 20,
    int offset = 0,
    String? specialty,
    String? location,
    double? minRating,
  });
  
  // Get complete therapist profile
  Future<TherapistProfile> getTherapistProfile(String id);
  
  // Get aggregated profile (profile + availability + reviews)
  Future<TherapistProfile> getCompleteProfile(String id);
  
  // Advanced search
  Future<List<TherapistListItem>> searchTherapists({
    String? specialty,
    String? location,
    double? minRating,
    String? gender,
    List<String>? languages,
    int? minExperience,
    bool? acceptingNewClients,
  });
  
  // Get availability
  Future<TherapistAvailability> getAvailability(String therapistId);
  
  // Cache management
  void cacheProfile(TherapistProfile profile);
  TherapistProfile? getCachedProfile(String id);
  void clearCache();
}
```

### 2. ClientService

```dart
class ClientService {
  final ApiClient _apiClient;
  
  // List clients
  Future<List<ClientListItem>> listClients({
    int limit = 20,
    int offset = 0,
    String? therapistId,
    String? riskLevel,
  });
  
  // Get client profile
  Future<ClientProfile> getClientProfile(String id);
  
  // Create client
  Future<ClientProfile> createClient(ClientProfile client);
  
  // Update client
  Future<ClientProfile> updateClient(String id, ClientProfile client);
  
  // Get medical history
  Future<MedicalHistory?> getMedicalHistory(String clientId);
  
  // Update treatment plan
  Future<TreatmentPlan> updateTreatmentPlan(String clientId, TreatmentPlan plan);
}
```

### 3. AppointmentService

```dart
class AppointmentService {
  final ApiClient _apiClient;
  
  // List appointments
  Future<List<AppointmentListItem>> listAppointments({
    int limit = 20,
    int offset = 0,
    String? therapistId,
    String? clientId,
    AppointmentStatus? status,
    DateTime? fromDate,
    DateTime? toDate,
  });
  
  // Get appointment details
  Future<Appointment> getAppointment(String id);
  
  // Create appointment
  Future<Appointment> createAppointment(Appointment appointment);
  
  // Update appointment
  Future<Appointment> updateAppointment(String id, Appointment appointment);
  
  // Cancel appointment
  Future<Appointment> cancelAppointment(
    String id,
    String reason,
    String cancelledBy,
  );
  
  // Get appointment history
  Future<List<AppointmentHistory>> getAppointmentHistory({
    String? clientId,
    String? therapistId,
    int limit = 20,
  });
}
```

### 4. ClinicalNoteService

```dart
class ClinicalNoteService {
  final ApiClient _apiClient;
  
  // List clinical notes
  Future<List<ClinicalNote>> listNotes({
    String? therapistId,
    String? clientId,
    String? appointmentId,
    int limit = 20,
  });
  
  // Get note
  Future<ClinicalNote> getNote(String id);
  
  // Create note
  Future<ClinicalNote> createNote(ClinicalNote note);
  
  // Update note
  Future<ClinicalNote> updateNote(String id, ClinicalNote note);
  
  // Sign note
  Future<ClinicalNote> signNote(String id, String signedBy);
  
  // Add addendum
  Future<ClinicalNote> addAddendum(String id, String content, String addedBy);
}
```

### 5. ReviewService

```dart
class ReviewService {
  final ApiClient _apiClient;
  
  // Get therapist reviews
  Future<List<Review>> getTherapistReviews(String therapistId);
  
  // Submit review
  Future<Review> submitReview(Review review);
  
  // Calculate average rating
  double calculateAverageRating(List<Review> reviews);
}
```

### 6. JournalService

```dart
class JournalService {
  final ApiClient _apiClient;
  
  // List journal entries
  Future<List<JournalEntry>> listEntries({
    String? userId,
    String? mood,
    List<String>? tags,
    int limit = 20,
  });
  
  // Create entry
  Future<JournalEntry> createEntry(JournalEntry entry);
  
  // Get entry
  Future<JournalEntry> getEntry(String id);
}
```

### 7. MoodService

```dart
class MoodService {
  final ApiClient _apiClient;
  
  // List mood entries
  Future<List<DailyMood>> listMoods({
    String? userId,
    DateTime? fromDate,
    DateTime? toDate,
    int limit = 30,
  });
  
  // Create mood entry
  Future<DailyMood> createMood(DailyMood mood);
  
  // Get mood trends
  Future<Map<String, int>> getMoodTrends(String userId, int days);
}
```

### 8. ActionTrackingService

Service for tracking and logging user actions.

```dart
class ActionTrackingService {
  final ApiClient _apiClient;
  final List<UserAction> _actionQueue = [];
  
  // Track button click
  Future<void> trackButtonClick(ButtonClickAction action);
  
  // Track form submission
  Future<void> trackFormSubmit(FormSubmitAction action);
  
  // Track navigation
  Future<void> trackNavigation(NavigationAction action);
  
  // Track search
  Future<void> trackSearch(SearchAction action);
  
  // Track filter application
  Future<void> trackFilter(FilterAction action);
  
  // Track appointment action
  Future<void> trackAppointmentAction(AppointmentAction action);
  
  // Track profile action
  Future<void> trackProfileAction(ProfileAction action);
  
  // Batch send actions
  Future<void> flushActionQueue();
  
  // Get user action history
  Future<List<UserAction>> getUserActionHistory({
    String? userId,
    DateTime? fromDate,
    DateTime? toDate,
    UserActionType? actionType,
  });
}
```

## Mock Data Generation

### MockDataGenerator

```dart
class MockDataGenerator {
  // Therapist data
  static TherapistProfile generateTherapist({String? id});
  static List<TherapistProfile> generateTherapists(int count);
  static TherapistAvailability generateAvailability();
  
  // Client data
  static ClientProfile generateClient({String? id, String? therapistId});
  static List<ClientProfile> generateClients(int count);
  
  // Appointment data
  static Appointment generateAppointment({
    String? therapistId,
    String? clientId,
  });
  static List<Appointment> generateAppointments(int count);
  
  // Clinical note data
  static ClinicalNote generateClinicalNote({
    String? appointmentId,
    String? therapistId,
  });
  
  // Review data
  static Review generateReview({String? therapistId});
  static List<Review> generateReviews(int count, String therapistId);
  
  // Journal data
  static JournalEntry generateJournalEntry({String? userId});
  
  // Mood data
  static DailyMood generateDailyMood({String? userId});
  static List<DailyMood> generateMoodHistory(String userId, int days);
  
  // Action data
  static ButtonClickAction generateButtonClick({
    String? buttonId,
    ButtonActionIntent? intent,
  });
  static FormSubmitAction generateFormSubmit({FormType? formType});
  static NavigationAction generateNavigation({
    String? fromScreen,
    String? toScreen,
  });
  static List<UserAction> generateUserActionHistory(String userId, int count);
}
```

## API Response Formats

### Success Response
```json
{
  "success": true,
  "data": { ... },
  "message": "Operation successful"
}
```

### List Response
```json
{
  "success": true,
  "data": {
    "items": [...],
    "total": 100,
    "limit": 20,
    "offset": 0
  }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Error description"
  }
}
```

## File Organization

```
community-app/lib/
├── models/
│   ├── therapist/
│   │   ├── therapist_profile.dart
│   │   ├── therapist_list_item.dart
│   │   └── therapist_availability.dart
│   ├── client/
│   │   ├── client_profile.dart
│   │   ├── client_list_item.dart
│   │   ├── medical_history.dart
│   │   ├── treatment_plan.dart
│   │   └── safety_assessment.dart
│   ├── appointment/
│   │   ├── appointment.dart
│   │   ├── appointment_list_item.dart
│   │   ├── appointment_history.dart
│   │   └── payment_details.dart
│   ├── clinical/
│   │   ├── clinical_note.dart
│   │   └── addendum.dart
│   ├── actions/
│   │   ├── user_action.dart
│   │   ├── button_click_action.dart
│   │   ├── form_submit_action.dart
│   │   ├── navigation_action.dart
│   │   ├── search_action.dart
│   │   ├── filter_action.dart
│   │   ├── appointment_action.dart
│   │   └── profile_action.dart
│   ├── review.dart
│   ├── journal_entry.dart
│   └── daily_mood.dart
├── services/
│   ├── therapist_service.dart
│   ├── client_service.dart
│   ├── appointment_service.dart
│   ├── clinical_note_service.dart
│   ├── review_service.dart
│   ├── journal_service.dart
│   ├── mood_service.dart
│   └── action_tracking_service.dart
└── utils/
    └── mock_data_generator.dart
```

## Error Handling Strategy

1. **Network Errors**: Retry with exponential backoff
2. **Parsing Errors**: Log and return null/empty with error flag
3. **Validation Errors**: Throw specific exceptions
4. **Cache Misses**: Fetch from API
5. **API Errors**: Parse error response and throw typed exceptions

## Performance Considerations

1. **Caching**: Cache frequently accessed profiles
2. **Pagination**: Support offset/limit for all list endpoints
3. **Lazy Loading**: Load nested objects on demand
4. **Debouncing**: Debounce search requests
5. **Batch Operations**: Support bulk operations where possible

## Testing Strategy

1. **Unit Tests**: Test all fromJson/toJson methods
2. **Widget Tests**: Test model usage in widgets
3. **Integration Tests**: Test service layer with mock API
4. **Property Tests**: Verify serialization round-trips
5. **Performance Tests**: Benchmark parsing large datasets
