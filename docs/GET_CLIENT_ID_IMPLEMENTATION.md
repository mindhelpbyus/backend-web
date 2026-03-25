# Get Client ID by Cognito ID Implementation

## Deployment Status

✅ **DEPLOYED TO AWS**

- **API Gateway URL**: `https://dvlt9jkpv6.execute-api.us-east-1.amazonaws.com`
- **Lambda Function**: `dev-clients`
- **Deployment Date**: March 8, 2026
- **Routes Configured**:
  - `GET /clients/by-cognito-id/{cognitoId}` ✅
  - `POST /clients` ✅
  - `GET /clients/{clientId}` ✅

### Verified Endpoints:
- ✅ GET `/clients/by-cognito-id/b4a83418-40d1-7061-6bc2-dbfc3a9e6cab` → Returns client ID: 21
- ✅ POST `/clients` - Creates or returns existing client (idempotent)

## Flutter App Changes - REQUIRES APP RESTART

⚠️ **IMPORTANT**: The Flutter app code changes require a **full app restart** (not just sign out/sign in) to take effect.

### Changes Made:
1. **AuthService** - Fetches backend client ID in 3 places:
   - During sign-in (after password authentication)
   - During Hub SIGNED_IN event (after MFA confirmation)
   - During session restoration (app startup with existing session)

2. **ClientService** - Added `getClientIdByCognitoId()` method

3. **HomePage** - Fetches backend client ID if not stored during initialization

### To Apply Changes:
1. **Stop the Flutter app completely**
2. **Run `flutter run` or hot restart (R in terminal)**
3. Sign in with credentials
4. Backend client ID will be fetched and stored automatically

## Overview
Implemented a new backend endpoint and updated the Flutter sign-in flow to fetch the backend client ID using the Cognito ID instead of creating a new client record on every sign-in.

## Backend Changes

### New Lambda Handler: `/clients`
Created `backend-initial/src/lambdas/clients/src/handler.ts` with the following endpoints:

#### 1. GET `/clients/by-cognito-id/{cognitoId}`
- Accepts Cognito ID as a path parameter
- Queries the User table to find the user by `cognitoId`
- Returns the backend integer `id` (client ID) along with user details
- Returns 404 if no user is found with that Cognito ID

**Response Format:**
```json
{
  "success": true,
  "data": {
    "clientId": 123,
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "role": "client",
    "cognitoId": "abc-123-def-456"
  }
}
```

#### 2. POST `/clients` (Enhanced)
- Creates a new client user in the backend
- Checks if user already exists by `cognitoId` before creating
- Returns existing user if found (idempotent operation)
- Required fields: `cognitoId`, `email`
- Optional fields: `firstName`, `lastName`, `role`

#### 3. GET `/clients/{clientId}`
- Fetches client details by backend integer ID
- Returns user information

### Configuration Files
- `tsconfig.json`: TypeScript configuration for the lambda
- `webpack.config.js`: Webpack bundling configuration

## Flutter App Changes

### 1. API Configuration (`lib/config/api_config.dart`)
Added new endpoint constants:
```dart
static const String clientsEndpoint = '/clients';
static const String getClientByCognitoIdEndpoint = '/clients/by-cognito-id';
```

### 2. Client Service (`lib/services/client_service.dart`)
Added new method `getClientIdByCognitoId()`:
- Accepts `cognitoId` as parameter
- Calls the backend endpoint `GET /clients/by-cognito-id/{cognitoId}`
- Automatically stores the returned backend client ID in secure storage
- Returns `ApiResponse<int>` with the backend client ID

### 3. Auth Service (`lib/services/auth_service.dart`)
Updated the sign-in flow:
- After successful Cognito authentication, checks if `backendClientId` is stored locally
- If not stored, calls `getClientIdByCognitoId()` to fetch from backend
- Falls back to creating a new client if the fetch fails (for backward compatibility)
- Stores the backend client ID for future use

## Sign-In Flow

### New Flow:
1. User signs in with Cognito credentials
2. Cognito returns access token and user details (including Cognito ID)
3. Token is stored securely
4. Check if `backendClientId` exists in local storage
5. If not, call `GET /clients/by-cognito-id/{cognitoId}` to fetch backend client ID
6. Store the backend client ID locally
7. If fetch fails, fallback to creating a new client (POST /clients)

### Benefits:
- Avoids duplicate client creation attempts
- Fetches existing backend client ID on first sign-in
- Idempotent operation - safe to call multiple times
- Backward compatible with existing client creation flow

## Database Schema
The implementation relies on the existing User table structure:
- `id`: Integer primary key (backend client ID)
- `cognitoId`: String, unique identifier from AWS Cognito
- `email`: String, unique
- `firstName`: String
- `lastName`: String
- `role`: String (e.g., "client", "therapist")
- `isActive`: Boolean

## Testing Recommendations

### Backend Testing:
1. Test GET `/clients/by-cognito-id/{cognitoId}` with valid Cognito ID
2. Test with invalid/non-existent Cognito ID (should return 404)
3. Test POST `/clients` with new user data
4. Test POST `/clients` with existing user (should return existing user)

### Flutter Testing:
1. Sign in with a new user (should fetch backend client ID)
2. Sign out and sign in again (should use cached backend client ID)
3. Clear app data and sign in (should fetch backend client ID again)
4. Test with a user that doesn't exist in backend (should fallback to creation)

## Deployment Notes

### Backend:
1. Build the lambda: `npm run build` in `backend-initial/src/lambdas/clients`
2. Deploy the lambda function to AWS
3. Configure API Gateway routes:
   - `GET /clients/by-cognito-id/{cognitoId}`
   - `POST /clients`
   - `GET /clients/{clientId}`
4. Ensure the lambda has proper IAM permissions to access the database

### Flutter:
1. Update the API base URL in `api_config.dart` if needed
2. Test the sign-in flow in development environment
3. Deploy the updated app to production

## Error Handling
- Backend returns appropriate HTTP status codes (200, 201, 400, 404, 500)
- Flutter app handles API errors gracefully with fallback to client creation
- All errors are logged for debugging purposes
- User experience is not disrupted even if backend client ID fetch fails
