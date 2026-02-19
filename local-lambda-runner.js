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

// Helper to create API Gateway event structure
const createEvent = (req, customPath) => {
    return {
        body: JSON.stringify(req.body),
        headers: req.headers,
        httpMethod: req.method,
        path: customPath || req.path,
        pathParameters: req.params || {},
        queryStringParameters: req.query || {},
        requestContext: {
            http: {
                method: req.method,
                path: customPath || req.path
            },
            stage: 'local'
        }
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

// Wrapper for invoking Lambda handlers
const invokeLambda = async (req, res, lambdaPath, handlerName = 'handler', customPath = null) => {
    try {
        const fullPath = path.resolve(__dirname, '.aws-sam/build', lambdaPath, 'handler.js');
        console.log(`Invoking Lambda: ${fullPath}`);

        // Clear the require cache for this module to ensure fresh code
        delete require.cache[require.resolve(fullPath)];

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
app.get('/therapists/:therapistId/profile', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));
app.post('/therapists/:therapistId/profile', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));
app.put('/therapists/:therapistId/profile', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));
app.delete('/therapists/:therapistId/profile', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));

// Therapist Reviews
app.get('/therapists/:therapistId/profile/reviews', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));
app.post('/therapists/:therapistId/profile/reviews', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));

// Generic Therapist ID routes (MUST BE LAST)
app.get('/therapists/:therapistId', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));
app.put('/therapists/:therapistId', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));
app.delete('/therapists/:therapistId', (req, res) => invokeLambda(req, res, 'TherapistsFunction'));

// --- Clients ---
app.get('/clients', (req, res) => invokeLambda(req, res, 'ClientsFunction'));
app.post('/clients', (req, res) => invokeLambda(req, res, 'ClientsFunction'));
app.get('/clients/:clientId', (req, res) => invokeLambda(req, res, 'ClientsFunction'));
app.put('/clients/:clientId', (req, res) => invokeLambda(req, res, 'ClientsFunction'));
app.delete('/clients/:clientId', (req, res) => invokeLambda(req, res, 'ClientsFunction'));

// --- Appointments ---
app.get('/appointments', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));
app.post('/appointments', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));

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

// Start Server
app.listen(PORT, () => {
    console.log(`🚀 Local Lambda Runner running at http://localhost:${PORT}`);
    console.log(`   Simulating API Gateway -> Lambda -> PostgreSQL`);
});
