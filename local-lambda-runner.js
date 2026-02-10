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
const createEvent = (req) => {
    return {
        body: JSON.stringify(req.body),
        headers: req.headers,
        httpMethod: req.method,
        path: req.path,
        pathParameters: req.params || {},
        queryStringParameters: req.query || {},
        requestContext: {
            http: {
                method: req.method,
                path: req.path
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
const invokeLambda = async (req, res, lambdaPath, handlerName = 'handler') => {
    try {
        const fullPath = path.resolve(__dirname, '.aws-sam/build', lambdaPath, 'handler.js');
        console.log(`Invoking Lambda: ${fullPath}`);

        // Dynamic import to support both CJS and ESM if needed (assuming CJS for now)
        const lambdaModule = require(fullPath);
        const handler = lambdaModule[handlerName];

        if (!handler) {
            throw new Error(`Handler ${handlerName} not found in ${fullPath}`);
        }

        const event = createEvent(req);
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

// Therapists
app.get('/therapists', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));
app.post('/therapists', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));
app.get('/therapists/:therapistId', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));
app.put('/therapists/:therapistId', (req, res) => invokeLambda(req, res, 'TherapistProfileFunction'));

// Appointments
app.get('/appointments', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));
app.post('/appointments', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));
app.get('/appointments/:appointmentId', (req, res) => invokeLambda(req, res, 'AppointmentsFunction'));

// Start Server
app.listen(PORT, () => {
    console.log(`🚀 Local Lambda Runner running at http://localhost:${PORT}`);
    console.log(`   Simulating API Gateway -> Lambda -> PostgreSQL`);
});
