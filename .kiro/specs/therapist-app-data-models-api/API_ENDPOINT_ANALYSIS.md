# API Endpoint Analysis and Gap Assessment

## Existing API Endpoints (from CDK)

### ✅ Clients API
**Base:** `/clients`
- GET /clients - List clients
- POST /clients - Create client
- GET /clients/{clientId} - Get client by ID
- PUT /clients/{clientId} - Update client
- DELETE /clients/{clientId} - Delete client
- GET /clients/by-cognito-id/{cognitoId} - Get client by Cognito ID

**Status:** ✅ COMPLETE - All CRUD operations supported

---

### ✅ Therapists API
**Base:** `/therapists`
- GET /therapists - List therapists
- POST /therapists - Create therapist
- GET /therapists/{therapistId} - Get therapist by ID
- PUT /therapists/{therapistId} - Update therapist
- DELETE /therapists/{therapistId} - Delete therapist

**Status:** ✅ COMPLETE - All CRUD operations supported

---

### ✅ Therapist Profile API
**Base:** `/therapists/{therapistId}/profile`
- GET /therapists/{therapistId}/profile - Get profile
- POST /therapists/{therapistId}/profile - Create profile
- PUT /therapists/{therapistId}/profile - Update profile

**Status:** ✅ COMPLETE - Profile management supported

---

### ✅ Therapist Availability API
**Base:** `/therapists/availability`
- POST /therapists/availability - Create availability
- GET /therapists/availability/{therapistId} - Get availability
- PUT /therapists/availability/{therapistId} - Update availability
- GET /therapists/availability/{therapistId}/slots - Get time slots
- POST /therapists/availability/{therapistId}/generate-slots - Generate slots

**Status:** ✅ COMPLETE - Full availability management

---

### ✅ Therapist Search API
**Base:** `/therapists/search`
- GET /therapists/search - Basic search with filters

**Status:** ✅ COMPLETE - Search functionality available

---

### ✅ Therapist Aggregation API
**Base:** `/therapists/{therapistId}/complete`
- GET /therapists/{therapistId}/complete - Get aggregated profile (profile + availability + reviews)
- GET /therapists/search/advanced - Advanced search

**Status:** ✅ COMPLETE - Aggregated data available

---

### ✅ Reviews API
**Base:** `/doctors/profile/{doctorId}/reviews` (handled by therapist-profile lambda)
- GET /doctors/profile/{doctorId}/reviews - Get therapist reviews
- POST /doctors/profile/{doctorId}/reviews - Submit review

**Status:** ✅ COMPLETE - Review endpoints available in proxy-server.ts

---

### ✅ Consultation Services API
**Base:** `/therapists/{therapistId}/services`
- GET /therapists/{therapistId}/services - List services
- POST /therapists/{therapistId}/services - Create service
- PUT /therapists/{therapistId}/services/{serviceId} - Update service
- DELETE /therapists/{therapistId}/services/{serviceId} - Delete service

**Status:** ✅ COMPLETE - Service management supported

---

### ✅ Appointments API
**Base:** `/appointments`
- GET /appointments - List appointments
- POST /appointments - Create appointment
- GET /appointments/{appointmentId} - Get appointment by ID
- PUT /appointments/{appointmentId} - Update appointment
- DELETE /appointments/{appointmentId} - Cancel appointment
- GET /appointments/therapist - Get therapist appointments (query param)
- GET /appointments/therapist/{therapistId} - Get therapist appointments (path param)
- GET /appointments/client - Get client appointments (query param)
- GET /appointments/client/{clientId} - Get client appointments (path param)
- POST /appointments/order - Create payment order
- POST /appointments/payment/confirm - Confirm payment

**Status:** ✅ COMPLETE - Full appointment lifecycle with payment

---

### ✅ Clinical Notes API
**Base:** `/clinical-notes`
- GET /clinical-notes - List clinical notes
- POST /clinical-notes - Create clinical note
- GET /clinical-notes/{noteId} - Get note by ID
- PUT /clinical-notes/{noteId} - Update note
- DELETE /clinical-notes/{noteId} - Delete note
- POST /clinical-notes/{noteId}/sign - Sign note
- POST /clinical-notes/{noteId}/addendum - Add addendum
- GET /clinical-notes/therapist - Get notes by therapist
- GET /clinical-notes/client - Get notes by client
- GET /clinical-notes/appointment - Get notes by appointment
- GET /clinical-notes/signed - Get signed notes
- GET /clinical-notes/type - Get notes by type
- GET /clinical-notes/diagnosis - Get notes by diagnosis

**Status:** ✅ COMPLETE - Comprehensive clinical note management

---

### ✅ Journal API
**Base:** `/journal`
- GET /journal/entries - List journal entries
- POST /journal/entries - Create journal entry
- GET /journal/entries/{entryId} - Get entry by ID
- PUT /journal/entries/{entryId} - Update entry
- DELETE /journal/entries/{entryId} - Delete entry
- GET /journal/tags - Get all tags

**Status:** ✅ COMPLETE - Full journal management

---

### ✅ Daily Mood API
**Base:** `/moods`
- GET /moods - List mood entries
- POST /moods - Create mood entry
- PUT /moods/{moodId} - Update mood entry
- DELETE /moods/{moodId} - Delete mood entry

**Status:** ✅ COMPLETE - Mood tracking supported

---

### ✅ Notifications API
**Base:** `/notifications`
- POST /notifications/send - Send single notification
- POST /notifications/send-multi - Send multi-channel notification
- GET /notifications/templates - List templates
- POST /notifications/templates - Create template
- PUT /notifications/templates/{templateId} - Update template
- DELETE /notifications/templates/{templateId} - Delete template
- GET /notifications/logs - Get notification logs
- GET /notifications/logs/{logId} - Get log by ID

**Status:** ✅ COMPLETE - Notification system with templates

---

## ❌ Missing API Endpoints

### 1. Questionnaire API
**Required Endpoints:**
- GET /questionnaires - List questionnaires
- GET /questionnaires/{questionnaireId} - Get questionnaire
- POST /questionnaires - Create questionnaire
- PUT /questionnaires/{questionnaireId} - Update questionnaire
- GET /questionnaires/responses - List responses
- POST /questionnaires/responses - Submit response
- GET /questionnaires/responses/{responseId} - Get response
- PUT /questionnaires/responses/{responseId} - Update response (save progress)

**Models Affected:**
- Questionnaire
- QuestionSection
- Question
- QuestionnaireResponse
- QuestionnairePage
- QuestionnaireSummaryPage
- QuestionnaireSupportPage
- QuestionnaireLanguagePage

**Priority:** HIGH - Required for client onboarding

---

### 2. Notification Preferences API
**Required Endpoints:**
- GET /users/{userId}/notification-preferences - Get preferences
- PUT /users/{userId}/notification-preferences - Update preferences
- GET /users/{userId}/notification-settings - Get device settings
- PUT /users/{userId}/notification-settings - Update device settings

**Models Affected:**
- NotificationPreferences
- NotificationSettings
- NotificationSettingsPage

**Priority:** MEDIUM - User preferences management

---

### 3. Onboarding API
**Required Endpoints:**
- GET /onboarding/steps - Get onboarding steps
- GET /users/{userId}/onboarding/progress - Get user progress
- PUT /users/{userId}/onboarding/progress - Update progress
- POST /users/{userId}/onboarding/complete - Mark onboarding complete

**Models Affected:**
- OnboardingProgress
- OnboardingStep
- OnboardingPage

**Priority:** MEDIUM - User onboarding flow

---

### 4. Video Conference API
**Required Endpoints:**
- POST /video/sessions - Create video session
- GET /video/sessions/{sessionId} - Get session details
- PUT /video/sessions/{sessionId} - Update session
- POST /video/sessions/{sessionId}/join - Join session
- POST /video/sessions/{sessionId}/leave - Leave session
- PUT /video/sessions/{sessionId}/participants/{participantId} - Update participant (audio/video)
- GET /video/sessions/{sessionId}/quality - Get quality metrics
- PUT /video/sessions/{sessionId}/quality - Update quality settings

**Models Affected:**
- VideoSession
- VideoParticipant
- VideoQuality
- VideoConferencePage

**Priority:** HIGH - Core therapy delivery mechanism

---

### 5. User Action Tracking API
**Required Endpoints:**
- POST /analytics/actions - Log user action
- POST /analytics/actions/batch - Batch log actions
- GET /analytics/actions - Get action history
- GET /analytics/actions/user/{userId} - Get user action history
- GET /analytics/actions/summary - Get action summary/stats

**Models Affected:**
- UserAction
- ButtonClickAction
- FormSubmitAction
- NavigationAction
- SearchAction
- FilterAction
- AppointmentAction
- ProfileAction

**Priority:** MEDIUM - Analytics and debugging

---

### 6. Appointment History API (Enhanced)
**Required Endpoints:**
- GET /appointments/history - Get appointment history with clinical notes
- GET /appointments/history/client/{clientId} - Get client appointment history
- GET /appointments/history/therapist/{therapistId} - Get therapist appointment history

**Models Affected:**
- AppointmentHistory
- AppointmentHistoryPage

**Priority:** MEDIUM - Enhanced with clinical notes (current appointment API may be sufficient)

---

## Summary

### ✅ APIs with Complete Coverage (13):
1. Clients
2. Therapists
3. Therapist Profile
4. Therapist Availability
5. Therapist Search
6. Therapist Aggregation
7. Consultation Services
8. Appointments (also covers therapy sessions)
9. Clinical Notes
10. Journal
11. Daily Mood
12. Notifications
13. Reviews

### ❌ APIs Missing (5):
1. **Questionnaires** - HIGH priority
2. **Notification Preferences** - MEDIUM priority
3. **Onboarding** - MEDIUM priority
4. **Video Conference** - HIGH priority
5. **User Action Tracking** - MEDIUM priority

### Priority Breakdown:
- **HIGH Priority Missing APIs:** 2 (Questionnaires, Video Conference)
- **MEDIUM Priority Missing APIs:** 3 (Notification Preferences, Onboarding, User Action Tracking)

## Recommendations

### Immediate Action Required:
1. **Questionnaires API** - Required for client intake and assessments
2. **Video Conference API** - Essential for remote therapy sessions

### Can Be Deferred:
1. **Notification Preferences API** - Can use local storage temporarily
2. **Onboarding API** - Can use local state management
3. **User Action Tracking API** - Can implement client-side only initially

### Notes:
- **Reviews API**: Already exists in proxy-server.ts under therapist-profile lambda routes
- **Therapy Sessions**: Use existing Appointments API for session management
