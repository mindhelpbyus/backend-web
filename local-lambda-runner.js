const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(__dirname)); // Serve static files (HTML explorer)

// Set environment variables for Lambda handlers
process.env.DATABASE_URL = "postgresql://postgres:password@localhost:5432/telehealth_db";
process.env.AWS_REGION = "us-east-1";
process.env.TABLE_NAME_PREFIX = "local"; // Adjust based on your table naming convention

// Community services environment variables (DynamoDB Local on port 8000)
process.env.ENVIRONMENT = "local";
process.env.MESSAGES_TABLE = "local-chat-messages";
process.env.CONVERSATIONS_TABLE = "local-conversations";
process.env.DEVICE_TOKENS_TABLE = "local-device-tokens";
process.env.USER_ENDPOINTS_TABLE = "local-user-endpoints";
process.env.NOTIFICATION_DELIVERIES_TABLE = "local-notification-deliveries";
process.env.DYNAMODB_ENDPOINT = "http://localhost:8000";
process.env.APPSYNC_API_ID = process.env.APPSYNC_API_ID || "local-mock";
process.env.APPSYNC_EVENT_ENDPOINT = process.env.APPSYNC_EVENT_ENDPOINT || "";
process.env.END_USER_MESSAGING_APP_ID = process.env.END_USER_MESSAGING_APP_ID || "local-mock";

// Helper to create API Gateway event structure (v2 format)
const createEvent = (req, customPath) => {
    return {
        version: '2.0',
        routeKey: `${req.method} ${customPath || req.path}`,
        rawPath: customPath || req.path,
        rawQueryString: new URLSearchParams(req.query).toString(),
        headers: req.headers,
        queryStringParameters: Object.keys(req.query).length > 0 ? req.query : null,
        pathParameters: Object.keys(req.params).length > 0 ? req.params : null,
        requestContext: {
            accountId: '123456789012',
            apiId: 'local-api',
            domainName: 'localhost',
            domainPrefix: 'local',
            http: {
                method: req.method,
                path: customPath || req.path,
                protocol: 'HTTP/1.1',
                sourceIp: req.ip || '127.0.0.1',
                userAgent: req.headers['user-agent'] || 'local-runner'
            },
            requestId: 'local-' + Date.now(),
            routeKey: `${req.method} ${customPath || req.path}`,
            stage: 'local',
            time: new Date().toISOString(),
            timeEpoch: Date.now()
        },
        body: req.method !== 'GET' && req.body ? JSON.stringify(req.body) : null,
        isBase64Encoded: false
    };
};

// Helper to handle Lambda response
const handleResponse = (res, result) => {
    try {
        console.log('Lambda Result:', JSON.stringify(result, null, 2)); // Debug log

        // Parse body if it's stringified
        let body = result.body;
        try {
            if (typeof body === 'string') {
                body = JSON.parse(body);
            }
        } catch (e) {
            // Keep as string if parsing fails
        }

        // Set headers
        if (result.headers) {
            Object.keys(result.headers).forEach(key => {
                res.setHeader(key, result.headers[key]);
            });
        }

        res.status(result.statusCode || 200).json(body);
    } catch (error) {
        console.error('Error handling response:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

// --- Route Handlers ---

// Map function names to actual Lambda directories
const lambdaFunctionMap = {
    'TherapistsFunction': 'therapists',
    'ClientsFunction': 'clients',
    'AppointmentsFunction': 'appointments',
    'ClinicalNotesFunction': 'clinical-notes',
    'TherapistSearchFunction': 'therapist-search',
    'TherapistAggregationFunction': 'therapist-aggregation',
    'TherapistAvailabilityFunction': 'therapist-availability',
    'TherapistProfileFunction': 'therapist-profile',
    'ConsultationServicesFunction': 'consultation-services',
    'JournalFunction': 'journal',
    'DailyMoodFunction': 'daily-mood',
    // Community services (plain JS, no TypeScript build — run `npm run build` in each dir first)
    'ChatHandlerFunction': 'chat-handler',
    'NotificationHandlerFunction': 'notification-handler',
    'TokenManagerFunction': 'token-manager',
    'DeviceTokenStorageFunction': 'device-token-storage',
};

// Wrapper for invoking Lambda handlers
const invokeLambda = async (req, res, lambdaPath, handlerName = 'handler', customPath = null) => {
    try {
        // Map the function name to the actual directory
        const lambdaDir = lambdaFunctionMap[lambdaPath] || lambdaPath.toLowerCase();

        // Try the new location first (src/lambdas/*/dist/)
        let fullPath = path.resolve(__dirname, 'src/lambdas', lambdaDir, 'dist', 'handler.js');

        // Fallback: nested dist structure (when tsc includes shared modules)
        if (!require('fs').existsSync(fullPath)) {
            fullPath = path.resolve(__dirname, 'src/lambdas', lambdaDir, 'dist', 'lambdas', lambdaDir, 'src', 'handler.js');
        }

        // Fallback to .aws-sam/build if neither exists
        if (!require('fs').existsSync(fullPath)) {
            fullPath = path.resolve(__dirname, '.aws-sam/build', lambdaPath, 'handler.js');
        }

        console.log(`Invoking Lambda: ${fullPath}`);

        // Clear the require cache for this module to ensure fresh code
        if (require.cache[fullPath]) {
            delete require.cache[fullPath];
        }

        // Dynamic import to support both CJS and ESM if needed (assuming CJS for now)
        const lambdaModule = require(fullPath);
        const handler = lambdaModule[handlerName];

        if (!handler) {
            throw new Error(`Handler ${handlerName} not found in ${fullPath}`);
        }

        const event = createEvent(req, customPath);

        const context = {
            functionName: lambdaPath,
            awsRequestId: 'local-request-' + Date.now(),
            getRemainingTimeInMillis: () => 30000
        };

        const result = await handler(event, context);
        handleResponse(res, result);
    } catch (error) {
        console.error('Lambda Invocation Error:', error);
        res.status(500).json({ error: error.message });
    }
};

// Define Routes matching API Gateway

// Health Check
app.get('/health', (req, res) => {
    res.json({ status: 'healthy', mode: 'local-lambda-runner' });
});

// --- Therapist Search & Aggregation (MUST BE BEFORE :therapistId) ---

// Therapist Search
app.get('/therapists/search', (req, res) => invokeLambda(req, res, 'TherapistSearchFunction'));
app.get('/therapists/search/advanced', (req, res) => invokeLambda(req, res, 'TherapistAggregationFunction'));

// Therapist Aggregation
app.get('/therapists/:therapistId/complete', (req, res) => invokeLambda(req, res, 'TherapistAggregationFunction'));
app.get('/therapists/aggregated/cache/stats', (req, res) => invokeLambda(req, res, 'TherapistAggregationFunction'));
app.post('/therapists/aggregated/cache/cleanup', (req, res) => invokeLambda(req, res, 'TherapistAggregationFunction'));
app.delete('/therapists/aggregated/cache/:therapistId', (req, res) => invokeLambda(req, res, 'TherapistAggregationFunction'));

// --- Therapist Profile Routes ---

// Therapists (Basic Info)
app.get('/therapists', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));
app.post('/therapists', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));

// Therapist Profile (Extended)
app.get('/therapists/:therapistId/profile', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));
app.post('/therapists/:therapistId/profile', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));
app.put('/therapists/:therapistId/profile', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));
app.delete('/therapists/:therapistId/profile', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));

// Therapist Reviews
app.get('/therapists/:therapistId/profile/reviews', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));
app.post('/therapists/:therapistId/profile/reviews', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));
app.put('/therapists/:therapistId/profile/reviews/:reviewId', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));
app.delete('/therapists/:therapistId/profile/reviews/:reviewId', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));

// Generic Therapist ID routes (MUST BE LAST)
app.get('/therapists/:therapistId', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));
app.put('/therapists/:therapistId', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));
app.delete('/therapists/:therapistId', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));

// --- Clients ---
app.get('/clients', (req, res) => invokeLambda(req, res, 'ClientsFunction'));
app.post('/clients', (req, res) => invokeLambda(req, res, 'ClientsFunction'));

// Specific routes (must be before :clientId to avoid being swallowed)
app.get('/clients/by-cognito-id/:cognitoId', (req, res) => invokeLambda(req, res, 'ClientsFunction'));

// New: therapist list for a client and client list for a therapist (must be before :clientId)
app.get('/therapist/:therapistId/clients', (req, res) => invokeLambda(req, res, 'ClientsFunction'));
app.get('/clients/:clientId/therapist', (req, res) => invokeLambda(req, res, 'ClientsFunction'));

app.get('/clients/:clientId', (req, res) => invokeLambda(req, res, 'ClientsFunction'));
app.put('/clients/:clientId', (req, res) => invokeLambda(req, res, 'ClientsFunction'));
app.delete('/clients/:clientId', (req, res) => invokeLambda(req, res, 'ClientsFunction'));

// --- Appointments ---
app.get('/appointments', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));
app.post('/appointments', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));
app.post('/appointments/order', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));
app.post('/appointments/payment/confirm', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));

// Therapist and Client appointment routes (MUST BE BEFORE :appointmentId)
app.get('/appointments/therapist/:therapistId', (req, res) => {
    // Convert path parameter to query parameter for Lambda handler
    req.query.therapistId = req.params.therapistId;
    invokeLambda(req, res, 'AppointmentsFunction', 'handler', '/appointments/therapist');
});

app.get('/appointments/client/:clientId', (req, res) => {
    // Convert path parameter to query parameter for Lambda handler
    req.query.clientId = req.params.clientId;
    invokeLambda(req, res, 'AppointmentsFunction', 'handler', '/appointments/client');
});

app.get('/appointments/:appointmentId', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));
app.put('/appointments/:appointmentId', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));
app.delete('/appointments/:appointmentId', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));

// --- Clinical Notes ---

// Query routes (MUST BE BEFORE :noteId routes)
app.get('/clinical-notes/therapist', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));
app.get('/clinical-notes/client', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));
app.get('/clinical-notes/appointment', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));
app.get('/clinical-notes/signed', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));
app.get('/clinical-notes/type', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));
app.get('/clinical-notes/diagnosis', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));

// CRUD routes
app.post('/clinical-notes', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));
app.get('/clinical-notes/:noteId', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));
app.put('/clinical-notes/:noteId', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));
app.delete('/clinical-notes/:noteId', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));

// Note actions
app.post('/clinical-notes/:noteId/sign', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));
app.post('/clinical-notes/:noteId/addendum', (req, res) => invokeLambda(req, res, 'ClinicalNotesFunction'));

// --- Journal ---

// Tag route (MUST BE BEFORE :entryId routes)
app.get('/journal/tags', (req, res) => invokeLambda(req, res, 'JournalFunction'));

// Journal Entry CRUD routes
app.post('/journal/entries', (req, res) => invokeLambda(req, res, 'JournalFunction'));
app.get('/journal/entries', (req, res) => invokeLambda(req, res, 'JournalFunction'));
app.get('/journal/entries/:entryId', (req, res) => invokeLambda(req, res, 'JournalFunction'));
app.put('/journal/entries/:entryId', (req, res) => invokeLambda(req, res, 'JournalFunction'));
app.delete('/journal/entries/:entryId', (req, res) => invokeLambda(req, res, 'JournalFunction'));

// --- Daily Mood ---

// Daily Mood CRUD routes
app.post('/moods', (req, res) => invokeLambda(req, res, 'DailyMoodFunction'));
app.get('/moods', (req, res) => invokeLambda(req, res, 'DailyMoodFunction'));
app.put('/moods/:moodId', (req, res) => invokeLambda(req, res, 'DailyMoodFunction'));
app.delete('/moods/:moodId', (req, res) => invokeLambda(req, res, 'DailyMoodFunction'));

// --- Device Token Storage (HTTP API routes) ---
// chat-handler, notification-handler, token-manager are AppSync/SNS event-driven — no HTTP routes

app.post('/device-tokens', (req, res) =>
    invokeLambda(req, res, 'DeviceTokenStorageFunction'));

app.get('/device-tokens/:userId', (req, res) => {
    req.query.userId = req.params.userId;
    invokeLambda(req, res, 'DeviceTokenStorageFunction', 'handler', '/device-tokens/:userId');
});

app.delete('/device-tokens/:deviceId', (req, res) => {
    req.query.deviceId = req.params.deviceId;
    invokeLambda(req, res, 'DeviceTokenStorageFunction', 'handler', '/device-tokens/:deviceId');
});

// Start Server
app.listen(PORT, () => {
    console.log(`🚀 Local Lambda Runner running at http://localhost:${PORT}`);
    console.log(`   Simulating API Gateway -> Lambda -> PostgreSQL`);
});
