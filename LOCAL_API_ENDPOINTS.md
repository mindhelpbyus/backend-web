# Local API Server - Endpoint Verification

## Server Information

**Status:** ✅ Running  
**Local URL:** `http://localhost:3001`  
**Mobile App URL:** `http://192.168.4.94:3001`  
**Health Check:** `http://192.168.4.94:3001/health`

## Available Endpoints

### 1. Therapists API

#### List All Therapists
```
GET /therapists
```
**Response:** Returns list of all active therapists with profiles
**Status:** ✅ Working
**Sample Response:**
```json
{
  "success": true,
  "data": {
    "items": [...],
    "count": 6,
    "totalCount": 0
  }
}
```

#### Get Single Therapist
```
GET /therapists/{id}
```
**Response:** Returns detailed therapist information
**Status:** ✅ Working
**Example:** `GET /therapists/1`

#### Get Therapist Profile
```
GET /therapists/{id}/profile
```
**Response:** Returns therapist profile with specialties, modalities, bio
**Status:** ✅ Working
**Example:** `GET /therapists/1/profile`

#### Create Therapist
```
POST /therapists
Content-Type: application/json

{
  "name": "John Doe",
  "email": "john@example.com",
  "title": "Clinical Psychologist",
  "location": "New York",
  "gender": "male",
  "language": ["English", "Spanish"],
  "rating": 4.5,
  "yearsExperience": 10
}
```
**Status:** ✅ Available

#### Update Therapist
```
PUT /therapists/{id}
Content-Type: application/json

{
  "name": "Updated Name",
  "location": "Boston",
  "rating": 4.8
}
```
**Status:** ✅ Available

#### Delete Therapist
```
DELETE /therapists/{id}
```
**Status:** ✅ Available

#### Create Therapist Profile
```
POST /therapists/{id}/profile
Content-Type: application/json

{
  "specialties": ["anxiety", "depression"],
  "bio": "Experienced therapist..."
}
```
**Status:** ✅ Available

#### Update Therapist Profile
```
PUT /therapists/{id}/profile
Content-Type: application/json

{
  "specialties": ["anxiety", "depression", "trauma"],
  "bio": "Updated bio..."
}
```
**Status:** ✅ Available

---

### 2. Clients API

#### List All Clients
```
GET /clients
```
**Response:** Returns list of all clients with profiles
**Status:** ✅ Working
**Sample Data:** 9 clients available

#### Get Single Client
```
GET /clients/{id}
```
**Status:** ✅ Available

#### Create Client
```
POST /clients
Content-Type: application/json

{
  "email": "client@example.com",
  "firstName": "Jane",
  "lastName": "Doe"
}
```
**Status:** ✅ Available

#### Update Client
```
PUT /clients/{id}
```
**Status:** ✅ Available

#### Delete Client
```
DELETE /clients/{id}
```
**Status:** ✅ Available

---

### 3. Appointments API

#### List All Appointments
```
GET /appointments
```
**Response:** Returns list of appointments with client and therapist details
**Status:** ✅ Working
**Sample Data:** 22 appointments available

#### Get Single Appointment
```
GET /appointments/{id}
```
**Status:** ✅ Available

#### Create Appointment
```
POST /appointments
Content-Type: application/json

{
  "therapistId": "1",
  "clientId": "6",
  "sessionTime": "2026-02-20T10:00:00Z",
  "duration": 60,
  "type": "individual",
  "sessionTopic": "Anxiety"
}
```
**Status:** ✅ Available

#### Update Appointment
```
PUT /appointments/{id}
Content-Type: application/json

{
  "status": "confirmed",
  "notes": "Updated notes"
}
```
**Status:** ✅ Available

#### Cancel Appointment
```
DELETE /appointments/{id}
```
**Status:** ✅ Available

#### Create Razorpay Order
```
POST /appointments/order
Content-Type: application/json

{
  "amount": 1000,
  "currency": "INR"
}
```
**Response:** Returns a Razorpay order ID
**Status:** ✅ Available

---

### 4. Chat API

#### Start Chat Session
```
POST /chat/start
Content-Type: application/json

{
  "clientId": "6",
  "therapistId": "1"
}
```
**Status:** ✅ Available (Lambda exists)

#### Send Message
```
POST /chat/message
Content-Type: application/json

{
  "sessionId": "session-123",
  "message": "Hello"
}
```
**Status:** ✅ Available (Lambda exists)

#### Get Chat Session
```
GET /chat/sessions/{sessionId}
```
**Status:** ✅ Available (Lambda exists)

---

## Testing from Mobile App

### Configuration Example (React Native)

```javascript
// config.js
const API_BASE_URL = 'http://192.168.4.94:3001';

export const api = {
  // Therapists
  getTherapists: () => fetch(`${API_BASE_URL}/therapists`),
  getTherapist: (id) => fetch(`${API_BASE_URL}/therapists/${id}`),
  getTherapistProfile: (id) => fetch(`${API_BASE_URL}/therapists/${id}/profile`),
  
  // Clients
  getClients: () => fetch(`${API_BASE_URL}/clients`),
  getClient: (id) => fetch(`${API_BASE_URL}/clients/${id}`),
  
  // Appointments
  getAppointments: () => fetch(`${API_BASE_URL}/appointments`),
  createAppointment: (data) => fetch(`${API_BASE_URL}/appointments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }),
  
  // Chat
  startChat: (data) => fetch(`${API_BASE_URL}/chat/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  })
};
```

### Quick Test Commands

```bash
# From your mobile device's browser or terminal
curl http://192.168.4.94:3001/health
curl http://192.168.4.94:3001/therapists
curl http://192.168.4.94:3001/therapists/1
curl http://192.168.4.94:3001/appointments
```

---

## Important Notes

1. **Network Requirement:** Your mobile device must be on the same WiFi network as your development machine (192.168.4.94)

2. **CORS:** Already configured to allow all origins in development mode

3. **Database:** Currently using PostgreSQL (not DynamoDB). All data is persisted.

4. **Authentication:** JWT authentication is available but not enforced in local development

5. **Data Format:** All responses use snake_case for field names (e.g., `first_name`, `therapist_id`)

---

## Available Lambda Functions

The following Lambda functions are built and available:
- ✅ `therapists` - Main therapist CRUD operations
- ✅ `clients` - Client management
- ✅ `appointments` - Appointment scheduling
- ✅ `chatbot` - Chat functionality
- ✅ `chatbot-websocket` - Real-time chat (WebSocket)
- ✅ `clinical-notes` - Clinical notes management
- ✅ `consultation-services` - Service offerings
- ✅ `therapist-aggregation` - Aggregated therapist data
- ✅ `therapist-availability` - Availability management
- ✅ `therapist-profile` - Profile management
- ✅ `therapist-search` - Search functionality

---

## Server Management

### Start Server
```bash
npx ts-node src/local-dev/simple-proxy-server.ts
```

### Stop Server
Press `Ctrl+C` in the terminal where the server is running

### Check Server Status
```bash
curl http://localhost:3001/health
```

### View Server Logs
Server logs are displayed in the terminal where it's running

---

## Troubleshooting

### Cannot Connect from Mobile
1. Verify both devices are on same WiFi
2. Check firewall settings on development machine
3. Verify IP address: `ipconfig getifaddr en0`
4. Test from browser first: `http://192.168.4.94:3001/health`

### 404 Route Not Found
- Verify the endpoint path matches exactly
- Check that the Lambda function is built: `ls src/lambdas/*/dist/`

### 500 Internal Server Error
- Check server logs in terminal
- Verify database connection
- Ensure Lambda handler is properly built

---

## Next Steps

1. Test endpoints from your mobile app
2. Implement authentication if needed
3. Add error handling in mobile app
4. Consider rate limiting for production
5. Set up proper environment variables for production deployment
