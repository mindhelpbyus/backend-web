# Comprehensive Implementation Plan: Integrate New Backend Endpoints into Community App

> **Backend**: `backend-initial` — deployed to new AWS account (`ap-south-1`, domain `bedrockhealthsolutions.com`)
> **Frontend**: `community-app` — Flutter app (Dart)
> **Date**: March 21, 2026

---

## Executive Summary

The backend stack has been deployed to a new AWS account with 16 Lambda functions behind an HTTP API Gateway with a Cognito JWT authorizer. The community-app currently points to the **old** account's API (`us-east-1`, endpoint `xjddh43ksh.execute-api.us-east-1.amazonaws.com`). This plan covers:

1. **Configuration re-pointing** — switch all AWS endpoints (API Gateway, Cognito, AppSync, S3) to the new account
2. **Endpoint gap coverage** — ensure every backend route has a corresponding Flutter service
3. **Feature completion** — wire up orphaned UI to live API calls
4. **Auth migration** — switch Cognito pool IDs

---

## Phase 0: Configuration & Auth Migration (CRITICAL — Do First)

> [!CAUTION]
> All subsequent phases depend on Phase 0. Without re-pointing to the new account, no API calls will reach the correct backend.

### Task 0.1: Update `amplifyconfiguration.dart`

**File**: [amplifyconfiguration.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/amplifyconfiguration.dart)

Update **all** AWS resource IDs to the new account's values. These come from the CDK stack outputs after deployment.

| Field | Current (Old Account) | New Account Value (from CDK outputs) |
|-------|----------------------|--------------------------------------|
| Cognito User Pool ID | `us-east-1_fai1G34xU` | `ap-south-1_XXXXXX` ← from `AuthStack.UserPoolId` |
| Cognito App Client ID | `5v8jp8fmhskic62q7laggs86sl` | from `AuthStack.AppClientId` |
| Cognito Identity Pool ID | `us-east-1:7ef353d2-6fed-48f0-8e2b-c7f5f405be16` | from `AuthStack.IdentityPoolId` |
| Region | `us-east-1` | `ap-south-1` |
| AppSync Endpoint | `https://e5v5xpri...appsync-api.us-east-1.amazonaws.com/graphql` | from `CommunityStack.AppSyncEndpoint` |
| S3 Bucket | `mental-health-chat-attachments` | `telehealth-dev-attachments` (from env config) |
| DeviceTokenAPI endpoint | `https://f6879pv6vf.execute-api.us-east-1.amazonaws.com` | from `CommunityStack.DeviceTokenApiUrl` |
| Pinpoint App ID | `f38b6ec6c53048a5b927ce32c5612ffc` | from new Pinpoint project (if created) |

**Action items**:
1. Run `cdk deploy --all` in the backend-initial project and capture all stack outputs
2. Update every value in `amplifyconfiguration.dart` to match new outputs
3. Update region from `us-east-1` to `ap-south-1` globally

---

### Task 0.2: Update `app_config.dart` API Base URLs

**File**: [app_config.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/config/app_config.dart#L366-L428)

```diff
-'api_base_url_prod': '',
+'api_base_url_prod': 'https://api.bedrockhealthsolutions.com',
-'api_base_url_staging': '',
+'api_base_url_staging': 'https://api-dev.bedrockhealthsolutions.com',
```

The CDK stack configures a custom domain: `api.bedrockhealthsolutions.com` (prod) / `api-dev.bedrockhealthsolutions.com` (dev). If the custom domain hasn't propagated yet, use the raw execute-api URL from `ApiStack.HttpApiUrl` output instead.

---

### Task 0.3: Update `CURRENT_API_ENDPOINT.md`

**File**: [CURRENT_API_ENDPOINT.md](file:///Users/prabuv/MentalHealthProject/community-app/CURRENT_API_ENDPOINT.md)

Replace all references to `xjddh43ksh.execute-api.us-east-1.amazonaws.com` with the new endpoint.

---

### Task 0.4: Update `amplify_config.dart`

**File**: [amplify_config.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/config/amplify_config.dart)

This file likely has additional Cognito/Amplify fallback configurations. Update all pool IDs, regions, and endpoints to match the new account.

---

### Task 0.5: Validate Cognito Token Manager

**File**: [cognito_token_manager.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/services/cognito_token_manager.dart)

Ensure the token manager works with the new Cognito pool. The JWT authorizer on the new API Gateway validates tokens against the new User Pool at:
```
https://cognito-idp.ap-south-1.amazonaws.com/{NEW_USER_POOL_ID}
```

**Validation steps**:
1. Sign up a test user in the new Cognito pool
2. Verify sign-in produces valid tokens
3. Confirm API calls with the token return 200 (not 401)

---

## Phase 1: API Endpoint Registry Audit

> [!IMPORTANT]
> The backend registers **80+ routes** across 15 service Lambdas. The community-app's `api_config.dart` only covers a subset. This phase fills the gaps.

### Task 1.1: Add Missing Endpoint Constants to `api_config.dart`

**File**: [api_config.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/config/api_config.dart)

Add the following missing endpoint constants:

```dart
// --- Therapist Availability ---
static const String therapistAvailabilityEndpoint = '/therapists/availability';
static String therapistAvailabilityPath(String therapistId) =>
    '/therapists/availability/$therapistId';
static String therapistAvailabilitySlotsPath(String therapistId) =>
    '/therapists/availability/$therapistId/slots';
static String therapistGenerateSlotsPath(String therapistId) =>
    '/therapists/availability/$therapistId/generate-slots';

// --- Therapist Aggregation ---
static String therapistCompletePath(String therapistId) =>
    '/therapists/$therapistId/complete';
static const String therapistAdvancedSearchEndpoint = '/therapists/search/advanced';

// --- Consultation Services ---
static String therapistServicesPath(String therapistId) =>
    '/therapists/$therapistId/services';
static String therapistServicePath(String therapistId, String serviceId) =>
    '/therapists/$therapistId/services/$serviceId';

// --- Clinical Notes --- (SKIPPED — therapist-only, not needed in client app)

// --- Journal ---
static const String journalEntriesEndpoint = '/journal/entries';
static String journalEntryPath(String entryId) => '/journal/entries/$entryId';
static const String journalTagsEndpoint = '/journal/tags';

// --- Daily Mood ---
static const String moodsEndpoint = '/moods';
static String moodPath(String moodId) => '/moods/$moodId';

// --- Notifications ---
static const String notificationsSendEndpoint = '/notifications/send';
static const String notificationsSendMultiEndpoint = '/notifications/send-multi';
static const String notificationsTemplatesEndpoint = '/notifications/templates';
static String notificationsTemplatePath(String templateId) =>
    '/notifications/templates/$templateId';
static const String notificationsLogsEndpoint = '/notifications/logs';
static String notificationsLogPath(String logId) => '/notifications/logs/$logId';

// --- Homework ---
static const String homeworkEndpoint = '/homework';
static String homeworkPath(String id) => '/homework/$id';

// --- Intake Forms ---
static const String intakeFormsEndpoint = '/intake-forms';
static String intakeFormPath(String id) => '/intake-forms/$id';

// --- File Upload ---
static const String filesEndpoint = '/files';
static String filePath(String id) => '/files/$id';
```

---

## Phase 2: Service Layer — Fix Existing Services

### Task 2.1: Fix `journal_service.dart` — Use `ApiClient` instead of raw `http.Client`

**File**: [journal_service.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/services/journal_service.dart)

**Problem**: `JournalService` uses raw `http.Client` and builds URLs manually from `AppConfig.instance.apiBaseUrl`. It does NOT use the shared `ApiClient` singleton, which means:
- ❌ No Cognito auth token attached
- ❌ No retry logic
- ❌ No centralized error handling

**Fix**: Refactor to use `ApiClient()` like `HomeworkService` does. Replace all `_client.get/post/put/delete` calls with `_apiClient.get/post/put/delete`. Remove manual URL building and header management.

```dart
// Before:
final response = await _client.post(url, headers: _headers, body: jsonEncode(body));

// After:
final response = await _apiClient.post('/journal/entries', body);
```

**Scope**: All 9 methods in the service need updating:
- `createEntry()`, `getEntries()`, `getEntryById()`, `updateEntry()`, `deleteEntry()`
- `createTag()`, `getUserTags()`, `deleteTag()`
- `createDailyMood()`, `getTodaysMood()`, `getDailyMoods()`, `updateDailyMood()`

---

### Task 2.2: Fix `homework_service.dart` — Use `PATCH` correctly

**File**: [homework_service.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/services/homework_service.dart#L83)

**Problem**: The service calls `_apiClient.put('/homework/$homeworkId', body)` but the CDK route registers `PATCH /homework/{id}`. `ApiClient` doesn't have a `patch()` method.

**Fix**: Two options:
1. **Add `patch()` method** to `ApiClient` (recommended — mirrors the HTTP verb exactly)
2. Or change backend route to accept PUT (less correct)

```dart
// Add to ApiClient:
Future<ApiResponse> patch(String endpoint, Map<String, dynamic> data, {Map<String, String>? headers}) async {
  return _executeWithRetry(
    () => _makePatchRequest(endpoint, data, headers),
    'PATCH',
    endpoint,
  );
}
```

---

### Task 2.3: Fix `file_upload_service.dart` — Add API-backed upload path

**File**: [file_upload_service.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/services/file_upload_service.dart)

**Current**: Uses Amplify Storage SDK directly (S3 `uploadFile`/`downloadFile`).

**Problem**: The backend has a `POST /files` and `GET /files` endpoint that manages pre-signed URLs and tracks file metadata in the database. The current service bypasses this entirely.

**Fix**: Add methods that use the backend's file upload API for tracked uploads:
```dart
/// Request a pre-signed upload URL from the backend
Future<Map<String, dynamic>> requestUploadUrl({
  required String fileName,
  required String contentType,
  required int fileSize,
}) async {
  final response = await _apiClient.post('/files', {
    'fileName': fileName,
    'contentType': contentType,
    'fileSize': fileSize,
  });
  return response.json;
}

/// Get file metadata from backend
Future<List<Map<String, dynamic>>> getFiles({String? entityType, String? entityId}) async {
  String endpoint = '/files';
  final params = <String>[];
  if (entityType != null) params.add('entityType=$entityType');
  if (entityId != null) params.add('entityId=$entityId');
  if (params.isNotEmpty) endpoint += '?${params.join('&')}';
  
  final response = await _apiClient.get(endpoint);
  return List<Map<String, dynamic>>.from(response.json['data'] ?? []);
}
```

---

### Task 2.4: Add `patch()` method to `ApiClient`

**File**: [api_client.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/services/api_client.dart)

The backend uses `PATCH` for partial updates (homework status, intake form fields). `ApiClient` currently only supports `GET`, `POST`, `PUT`, `DELETE`.

Add a `patch()` method following the same pattern as `put()`:

```dart
/// Make PATCH request with retry logic
Future<ApiResponse> patch(String endpoint, Map<String, dynamic> data,
    {Map<String, String>? headers}) async {
  return _executeWithRetry(
    () => _makePatchRequest(endpoint, data, headers),
    'PATCH',
    endpoint,
  );
}

/// Internal PATCH request method
Future<ApiResponse> _makePatchRequest(String endpoint,
    Map<String, dynamic> data, Map<String, String>? headers) async {
  _ensureClientAvailable();
  final url = ApiConfig.getFullUrl(endpoint);
  final requestHeaders = await _getHeaders(additionalHeaders: headers);
  final body = jsonEncode(data);

  _logRequest('PATCH', url, requestHeaders, body);

  try {
    final request = http.Request('PATCH', Uri.parse(url));
    request.headers.addAll(requestHeaders);
    request.body = body;

    final streamedResponse = await _client.send(request).timeout(
      Duration(seconds: ApiConfig.getRequestTimeout()),
      onTimeout: () {
        throw ApiException(
          message: 'Request timeout after ${ApiConfig.getRequestTimeout()} seconds',
          type: ApiErrorType.timeout,
        );
      },
    );

    final response = await http.Response.fromStream(streamedResponse);
    _logResponse('PATCH', url, response.statusCode, response.body);

    if (!_isSuccessStatusCode(response.statusCode)) {
      throw _createHttpException(response);
    }

    return ApiResponse(
      statusCode: response.statusCode,
      body: response.body,
      headers: response.headers,
    );
  } on SocketException {
    throw ApiException(message: 'No internet connection', type: ApiErrorType.networkError);
  } on ApiException {
    rethrow;
  } catch (e) {
    if (e.toString().contains('Client is already closed')) _isDisposed = true;
    throw ApiException(message: 'Request failed: ${e.toString()}', type: ApiErrorType.unknown);
  }
}
```

---

## Phase 3: New Service Implementations

### Task 3.1: Create `intake_form_service.dart` (NEW)

**File**: `lib/services/intake_form_service.dart` (create new)

**Backend routes**:
- `GET /intake-forms` — list forms (filter by `?clientId=`)
- `POST /intake-forms` — create a new intake form
- `GET /intake-forms/{id}` — get form by ID
- `PUT /intake-forms/{id}` — update a form
- `DELETE /intake-forms/{id}` — delete a form

**Implementation pattern**: Follow `HomeworkService` singleton pattern with `ApiClient`.

```dart
class IntakeFormService {
  static final IntakeFormService _instance = IntakeFormService._internal();
  factory IntakeFormService() => _instance;
  IntakeFormService._internal();

  final ApiClient _apiClient = ApiClient();
  final SecureStorageService _storage = SecureStorageService();

  Future<Map<String, dynamic>?> getIntakeFormForClient() async {
    final clientId = await _storage.getValue('backendClientId');
    if (clientId == null) return null;
    final response = await _apiClient.get('/intake-forms?clientId=$clientId');
    if (response.isSuccess) {
      final data = response.json;
      final list = data['data'] as List? ?? [];
      return list.isNotEmpty ? list.first as Map<String, dynamic> : null;
    }
    return null;
  }

  Future<bool> submitIntakeForm(Map<String, dynamic> formData) async {
    final clientId = await _storage.getValue('backendClientId');
    if (clientId == null) return false;
    formData['clientId'] = int.tryParse(clientId) ?? clientId;
    final response = await _apiClient.post('/intake-forms', formData);
    return response.isSuccess;
  }

  Future<bool> updateIntakeForm(String formId, Map<String, dynamic> updates) async {
    final response = await _apiClient.put('/intake-forms/$formId', updates);
    return response.isSuccess;
  }
}
```

---

### Task 3.2: Create `notification_api_service.dart` (NEW)

**File**: `lib/services/notification_api_service.dart` (create new)

Provides backend-powered email/SMS notifications (distinct from `NotificationSender` which uses AppSync Events for real-time push).

**Backend routes**:
- `POST /notifications/send` — send a single notification
- `POST /notifications/send-multi` — send to multiple recipients
- `GET /notifications/logs` — notification history
- `GET /notifications/templates` — available templates

```dart
class NotificationApiService {
  static final NotificationApiService _instance = NotificationApiService._internal();
  factory NotificationApiService() => _instance;
  NotificationApiService._internal();

  final ApiClient _apiClient = ApiClient();

  Future<bool> sendNotification({
    required String recipientEmail,
    required String templateId,
    Map<String, dynamic>? templateData,
  }) async {
    final response = await _apiClient.post('/notifications/send', {
      'recipientEmail': recipientEmail,
      'templateId': templateId,
      'templateData': templateData ?? {},
    });
    return response.isSuccess;
  }

  Future<List<Map<String, dynamic>>> getNotificationLogs() async {
    final response = await _apiClient.get('/notifications/logs');
    if (response.isSuccess) {
      return List<Map<String, dynamic>>.from(response.json['data'] ?? []);
    }
    return [];
  }
}
```

---

## Phase 4: Wire Orphaned UI to Live APIs

### Task 4.1: Wire Questionnaire Summary → `PUT /clients/{clientId}`

**File**: [questionnaire_summary_page.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/pages/questionnaire_summary_page.dart)

**Problem**: The 3-step intake questionnaire collects user preferences but never sends them to the backend.

**Fix**: On the summary page's "Continue" action, call:
```dart
final clientService = ClientService();
final clientId = await SecureStorageService().getValue('backendClientId');
if (clientId != null) {
  await clientService.updateProfile(UserProfile(
    userId: clientId,
    email: '', // keep existing
    fullName: '', // keep existing
    // Map questionnaire answers to profile fields:
    // preferredTherapyType, preferredLanguages, etc.
  ));
}
```

Also submit the full questionnaire as an intake form:
```dart
final intakeService = IntakeFormService();
await intakeService.submitIntakeForm({
  'feelings': selectedFeelings,
  'languages': selectedLanguages,
  'stressSources': selectedStressSources,
  'formType': 'onboarding_questionnaire',
});
```

---

### Task 4.2: Wire Chat Homework Card → `PATCH /homework/{id}`

**File**: [chat_page.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/pages/chat_page.dart) — `_buildHomeworkCard()` method

**Problem**: "Update progress" button is a dead placeholder.

**Fix**:
```dart
GestureDetector(
  onTap: () {
    Navigator.push(context, MaterialPageRoute(
      builder: (_) => HomeworkPage(),
    ));
  },
  child: Text('Update progress →'),
)
```

---

### Task 4.3: Wire Post-Session Review CTA

**File**: [appointment_detail_page.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/pages/appointment_detail_page.dart)

**Problem**: `AddReviewPage` exists but is never navigated to.

**Fix**: Add a "Rate this session" card for completed appointments:
```dart
if (appointment.status == 'completed' && !appointment.hasReview) {
  _buildRateSessionCard(context, appointment);
}

Widget _buildRateSessionCard(BuildContext context, Visit appointment) {
  return Card(
    child: ListTile(
      title: Text('How was your session?'),
      subtitle: Row(children: List.generate(5, (i) => Icon(Icons.star_border))),
      onTap: () => Navigator.push(context, MaterialPageRoute(
        builder: (_) => AddReviewPage(
          doctorId: appointment.therapistId,
          appointmentId: appointment.id,
        ),
      )),
    ),
  );
}
```

---

### Task 4.4: Wire My Therapist Homework Section to Live Data

**File**: [my_therapist_detail_screen.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/pages/my_therapist_detail_screen.dart#L552)

**Problem**: Homework rows use hardcoded demo data.

**Fix**: Replace with real `HomeworkService` calls:
```dart
// Replace hardcoded:
// _homeworkRow(context, 'Daily Mood Log', '5/7 days', 0.7),
// _homeworkRow(context, '4-7-8 Breathing', '2 entries', 0.2),

// With:
FutureBuilder<List<Homework>>(
  future: HomeworkService().getHomework(statuses: ['assigned', 'in_progress']),
  builder: (context, snapshot) {
    if (snapshot.connectionState == ConnectionState.waiting) {
      return SkeletonCard(); // loading state
    }
    final homework = snapshot.data ?? [];
    if (homework.isEmpty) return Text('No active homework');
    return Column(
      children: homework.map((hw) => _homeworkRow(
        context,
        hw.title,
        hw.status == 'in_progress' ? 'In Progress' : 'Assigned',
        hw.status == 'in_progress' ? 0.5 : 0.0,
      )).toList(),
    );
  },
)
```

---

### Task 4.6: Wire Client Sign-Up → `POST /clients`

**File**: [sign_up_page.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/pages/sign_up_page.dart)

**Problem**: After Cognito sign-up, the app doesn't call `POST /clients` to create a `ClientProfile` in the backend database.

**Fix**: After Cognito confirmation succeeds, call:
```dart
final clientService = ClientService();
final result = await clientService.createClient(
  cognitoId: cognitoUserId,
  email: email,
  firstName: firstName,
  lastName: lastName,
);
if (result.isSuccess) {
  await SecureStorageService().storeValue('backendClientId', result.data.toString());
}
```

---

### Task 4.7: Wire Profile Edits → `PUT /clients/{clientId}`

**File**: [profile_provider.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/providers/profile_provider.dart)

**Problem**: Profile edits save to SharedPreferences only — never synced to backend.

**Fix**: After saving locally, also sync to backend:
```dart
final clientService = ClientService();
final result = await clientService.updateProfile(updatedProfile);
if (!result.isSuccess) {
  debugPrint('⚠️ Failed to sync profile to backend: ${result.error}');
}
```

---

## Phase 5: Model Updates

### Task 5.1: Add `IntakeForm` Dart Model

**File**: `lib/models/intake_form.dart` (create new)

```dart
class IntakeForm {
  final String id;
  final String clientId;
  final String formType;
  final Map<String, dynamic> responses;
  final String status; // 'draft', 'submitted', 'reviewed'
  final DateTime createdAt;
  final DateTime? updatedAt;

  IntakeForm({
    required this.id,
    required this.clientId,
    required this.formType,
    required this.responses,
    required this.status,
    required this.createdAt,
    this.updatedAt,
  });

  factory IntakeForm.fromJson(Map<String, dynamic> json) {
    return IntakeForm(
      id: json['id'].toString(),
      clientId: json['clientId'].toString(),
      formType: json['formType'] as String? ?? '',
      responses: json['responses'] as Map<String, dynamic>? ?? {},
      status: json['status'] as String? ?? 'draft',
      createdAt: DateTime.tryParse(json['createdAt'] ?? '') ?? DateTime.now(),
      updatedAt: json['updatedAt'] != null
          ? DateTime.tryParse(json['updatedAt'])
          : null,
    );
  }
}
```

---

### Task 5.2: Add `TherapistPackage` Dart Model (for future marketplace)

**File**: `lib/models/therapist_package.dart` (create new)

```dart
class TherapistPackage {
  final String id;
  final String therapistId;
  final String name;
  final int sessionsCount;
  final double totalPrice;
  final double pricePerSession;
  final bool isDiscoveryCall;
  final String? modality;
  final int durationMinutes;

  TherapistPackage({
    required this.id,
    required this.therapistId,
    required this.name,
    required this.sessionsCount,
    required this.totalPrice,
    required this.pricePerSession,
    this.isDiscoveryCall = false,
    this.modality,
    required this.durationMinutes,
  });

  factory TherapistPackage.fromJson(Map<String, dynamic> json) {
    final total = (json['totalPrice'] as num?)?.toDouble() ?? 0;
    final sessions = json['sessionsCount'] as int? ?? 1;
    return TherapistPackage(
      id: json['id'].toString(),
      therapistId: json['therapistId'].toString(),
      name: json['name'] as String? ?? '',
      sessionsCount: sessions,
      totalPrice: total,
      pricePerSession: sessions > 0 ? total / sessions : total,
      isDiscoveryCall: json['isDiscoveryCall'] as bool? ?? false,
      modality: json['modality'] as String?,
      durationMinutes: json['durationMinutes'] as int? ?? 50,
    );
  }
}
```

---

### Task 5.3: Extend `Visit` model with `summary` field population

**File**: [visit.dart](file:///Users/prabuv/MentalHealthProject/community-app/lib/models/visit.dart)

Ensure the `summary` field in the Visit model is included in `fromJson()` if returned by the API response. The session summary fetching (Task 4.4) will populate this.

---

## Phase 6: UI Polish & Skeleton Loaders

### Task 6.1: Fix Shimmer Colors

**File**: `lib/widgets/loading/skeleton_loader.dart`

```diff
-baseColor: baseColor ?? Colors.grey[300]!,
-highlightColor: highlightColor ?? Colors.grey[100]!,
+baseColor: baseColor ?? ManamColors.muted,      // #E8E2DC
+highlightColor: highlightColor ?? ManamColors.surface,  // #FDFAF7
```

### Task 6.2: Add `SkeletonHomeworkCard` variant

Add a skeleton specifically shaped for homework items (title line + instruction lines + status chip placeholder).

### Task 6.3: Add `SkeletonSessionCard` variant

Add a skeleton for session summary cards (date line + summary paragraph + action-items list).

---

## Phase 7: Consultation Services & Marketplace (Future)

> [!NOTE]
> These tasks depend on a new backend endpoint (`GET /therapists/{id}/packages`) that doesn't exist yet in the CDK. These should be implemented after the package model is added to the backend.

### Task 7.1: Create `consultation_service.dart` (client-facing)

Calls `GET /therapists/{therapistId}/services` to fetch available packages.

### Task 7.2: Update `doctor_profile_page.dart` — Add Packages Section

Display therapist's consultation packages with pricing.

### Task 7.3: Update `booking_summary_page.dart` — Support Package Booking

Allow selecting a package instead of single-session booking.

---

## Implementation Order & Priority

```mermaid
gantt
    title Implementation Timeline
    dateFormat  YYYY-MM-DD
    section Phase 0 - Config
    Update amplifyconfiguration.dart     :crit, p0a, 2026-03-22, 1d
    Update app_config.dart URLs          :crit, p0b, 2026-03-22, 1d
    Update amplify_config.dart           :p0c, after p0a, 1d
    Validate Cognito tokens              :p0d, after p0c, 1d
    
    section Phase 1 - Endpoints
    Add missing endpoint constants       :p1, after p0d, 1d
    
    section Phase 2 - Fix Services
    Add PATCH to ApiClient               :crit, p2a, after p1, 1d
    Fix journal_service.dart             :p2b, after p2a, 1d
    Fix homework_service.dart PATCH      :p2c, after p2a, 1d
    Add file upload API path             :p2d, after p2a, 1d
    
    section Phase 3 - New Services
    intake_form_service.dart             :p3a, after p2c, 1d
    notification_api_service.dart        :p3b, after p2c, 1d
    
    section Phase 4 - Wire UI
    Wire questionnaire submit            :p4a, after p3a, 1d
    Wire chat homework card              :p4b, after p2c, 1d
    Wire post-session review             :p4c, after p3b, 1d
    Wire my-therapist homework           :p4d, after p2c, 1d
    Wire sign-up POST /clients           :p4e, after p2a, 1d
    Wire profile sync                    :p4f, after p2a, 1d
    
    section Phase 5 - Models
    IntakeForm model                     :p5a, after p1, 1d
    TherapistPackage model               :p5b, after p1, 1d
    
    section Phase 6 - Polish
    Fix shimmer colors                   :p6a, after p4e, 1d
    Skeleton variants                    :p6b, after p6a, 1d
```

---

## Summary: Complete Endpoint Coverage Matrix

| Backend Lambda | API Routes | Community-App Service | Status |
|---|---|---|---|
| **clients** | `GET/POST /clients`, `GET /clients/by-cognito-id/{id}`, `GET/PUT/DELETE /clients/{id}`, `GET /therapist/{id}/clients`, `GET /clients/{id}/therapist` | `client_service.dart` | ✅ Exists |
| **therapists** | `GET/POST /therapists`, `GET /therapists/me`, `GET/PUT/DELETE /therapists/{id}`, `GET/POST/PUT /therapists/{id}/profile` | `doctor_service.dart` | ✅ Exists |
| **therapist-availability** | `POST /therapists/availability`, `GET/PUT /therapists/availability/{id}`, `GET /therapists/availability/{id}/slots`, `POST /therapists/availability/{id}/generate-slots` | `doctor_service.dart` (partial) | ⚠️ Needs endpoint constants |
| **therapist-search** | `GET /therapists/search` | `api_client.dart` (`searchDoctors`) | ✅ Exists |
| **therapist-aggregation** | `GET /therapists/{id}/complete`, `GET /therapists/search/advanced` | N/A | 🔴 Needs service |
| **consultation-services** | `GET/POST /therapists/{id}/services`, `PUT/DELETE /therapists/{id}/services/{sid}` | N/A | 🟡 Phase 7 (depends on backend packages) |
| **appointments** | `GET/POST /appointments`, `GET/PUT/DELETE /appointments/{id}`, `GET /appointments/therapist/{id}`, `GET /appointments/client/{id}`, `POST /appointments/order`, `POST /appointments/payment/confirm` | `appointment_service.dart` | ✅ Exists |
| **clinical-notes** | `GET/POST /clinical-notes`, `GET/PUT/DELETE /clinical-notes/{id}`, etc. | N/A | ⏭️ Skipped — therapist-only, not needed in client app |
| **journal** | `GET/POST /journal/entries`, `GET/PUT/DELETE /journal/entries/{id}`, `GET /journal/tags` | `journal_service.dart` | ⚠️ **Task 2.1** — needs ApiClient migration |
| **daily-mood** | `GET/POST /moods`, `GET/PUT/DELETE /moods/{id}` | `journal_service.dart` (combined) | ⚠️ **Task 2.1** — needs ApiClient migration |
| **notifications** | `POST /send`, `POST /send-multi`, `GET/POST /templates`, `PUT/DELETE /templates/{id}`, `GET /logs`, `GET /logs/{id}` | `notification_sender.dart` (AppSync only) | 🔴 **Task 3.3** — new API service |
| **homework** | `GET/POST /homework`, `GET/PATCH/DELETE /homework/{id}` | `homework_service.dart` | ⚠️ **Task 2.2** — needs PATCH fix |
| **intake-forms** | `GET/POST /intake-forms`, `GET/PUT/DELETE /intake-forms/{id}` | N/A | 🔴 **Task 3.1** — new service |
| **file-upload** | `POST/GET /files`, `GET/DELETE /files/{id}` | `file_upload_service.dart` (S3 only) | ⚠️ **Task 2.3** — needs API path |

---

## Testing Checklist

- [ ] **Auth flow**: Sign up → confirm → sign in → token attached to requests → 200 responses
- [ ] **Client creation**: `POST /clients` creates backend record after Cognito sign-up
- [ ] **Therapist search**: `GET /therapists/search` returns results from new database
- [ ] **Appointments**: Full booking flow works with new Razorpay keys
- [ ] **Journal**: Create/read/update/delete entries with auth tokens
- [ ] **Daily Mood**: Log and retrieve mood entries
- [ ] **Homework**: View assigned homework, mark as complete via PATCH
- [ ] **Intake Forms**: Submit onboarding questionnaire
- [ ] **Post-Session Review**: Submit review via `POST /therapists/{id}/profile/reviews`
- [ ] **Profile Sync**: Profile edits persist to backend
- [ ] **Chat**: AppSync Events connection works with new endpoint
- [ ] **File Upload**: Chat attachments upload to correct S3 bucket
- [ ] **Notifications**: Backend email notifications fire correctly

---

> [!TIP]
> **Quick Start**: Begin with **Phase 0** (config re-pointing). Once the app can authenticate and make API calls to the new backend, all subsequent phases become unblocked. Phase 0 can be completed in under an hour if you have the CDK stack outputs ready.
