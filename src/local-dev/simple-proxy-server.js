"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const axios_1 = __importDefault(require("axios"));
const app = (0, express_1.default)();
const port = process.env.PROXY_PORT || 3001;
// Set environment variables for local development
process.env.NODE_ENV = 'local';
process.env.DYNAMODB_ENDPOINT = process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000';
process.env.AWS_REGION = 'us-east-1';
process.env.AWS_ACCESS_KEY_ID = 'local';
process.env.AWS_SECRET_ACCESS_KEY = 'local';
process.env.DOCTOR_BASIC_INFO_TABLE = 'DoctorBasicInfoTable';
process.env.DOCTOR_PROFILE_TABLE = 'DoctorProfileTable';
process.env.CONSULTATION_SERVICES_TABLE = 'ConsultationServicesTable';
process.env.DOCTOR_AVAILABILITY_TABLE = 'DoctorAvailabilityTable';
// Middleware
app.use((0, cors_1.default)({
    origin: ['http://localhost:8080', 'http://localhost:3001'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));
app.use(express_1.default.json());
// Handle preflight requests
app.options('*', (req, res) => {
    res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
    res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With');
    res.header('Access-Control-Allow-Credentials', 'true');
    res.sendStatus(200);
});
// Health check endpoint
app.get('/health', async (req, res) => {
    let dynamoStatus = 'unknown';
    try {
        const dynamoEndpoint = process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000';
        await axios_1.default.get(dynamoEndpoint, { timeout: 2000 });
        dynamoStatus = 'available';
    }
    catch (error) {
        dynamoStatus = 'unavailable';
    }
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        services: {
            proxy: 'healthy',
            dynamodb: dynamoStatus,
            lambdas: 'direct-invoke'
        }
    });
});
// Import Lambda handlers directly
const importLambdaHandler = async (lambdaName) => {
    try {
        const handlerPath = `../lambdas/${lambdaName}/dist/handler.js`;
        const module = await Promise.resolve(`${handlerPath}`).then(s => __importStar(require(s)));
        return module.handler;
    }
    catch (error) {
        console.error(`Failed to import Lambda handler for ${lambdaName}:`, error);
        return null;
    }
};
// Route mapping for different API paths to Lambda functions
const getRouteMapping = (path) => {
    if (path.startsWith('/therapists'))
        return 'therapists';
    if (path.startsWith('/clients'))
        return 'clients';
    if (path.startsWith('/appointments'))
        return 'appointments';
    if (path.startsWith('/chat'))
        return 'chatbot';
    return null;
};
// Proxy all API requests to Lambda handlers
app.all('*', async (req, res) => {
    try {
        const path = req.path;
        const lambdaName = getRouteMapping(path);
        if (!lambdaName) {
            res.status(404).json({
                error: 'Route not found',
                path: path,
                timestamp: new Date().toISOString()
            });
            return;
        }
        console.log(`[${new Date().toISOString()}] ${req.method} ${path} -> ${lambdaName}`);
        console.log(`Headers:`, JSON.stringify(req.headers, null, 2));
        if (req.body)
            console.log(`Body:`, JSON.stringify(req.body, null, 2));
        // Import the Lambda handler
        const handler = await importLambdaHandler(lambdaName);
        if (!handler) {
            res.status(500).json({
                error: 'Lambda handler not found',
                lambdaName: lambdaName,
                timestamp: new Date().toISOString()
            });
            return;
        }
        // Extract path parameters - not needed as Lambda will parse the path itself
        const extractPathParameters = (path, lambdaName) => {
            return null; // Let Lambda handle path parsing
        };
        const pathParameters = extractPathParameters(path, lambdaName);
        // Create Lambda event payload
        const lambdaEvent = {
            requestContext: {
                requestId: `proxy-${Date.now()}`,
                http: {
                    method: req.method,
                    path: path,
                    sourceIp: req.ip
                }
            },
            rawPath: path,
            pathParameters,
            queryStringParameters: Object.keys(req.query).length > 0 ? req.query : null,
            headers: req.headers,
            body: req.method !== 'GET' && req.body ? JSON.stringify(req.body) : null
        };
        // Create Lambda context
        const lambdaContext = {
            callbackWaitsForEmptyEventLoop: false,
            functionName: lambdaName,
            functionVersion: '$LATEST',
            invokedFunctionArn: `arn:aws:lambda:us-east-1:123456789012:function:${lambdaName}`,
            memoryLimitInMB: '512',
            awsRequestId: `proxy-${Date.now()}`,
            logGroupName: `/aws/lambda/${lambdaName}`,
            logStreamName: `2025/10/28/[$LATEST]${Date.now()}`,
            getRemainingTimeInMillis: () => 30000,
            done: () => { },
            fail: () => { },
            succeed: () => { }
        };
        // Set environment variables for Lambda execution
        const originalDynamoEndpoint = process.env.DYNAMODB_ENDPOINT;
        process.env.DYNAMODB_ENDPOINT = process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000';
        // Invoke the Lambda handler directly
        const result = await handler(lambdaEvent, lambdaContext);
        // Restore original environment
        if (originalDynamoEndpoint) {
            process.env.DYNAMODB_ENDPOINT = originalDynamoEndpoint;
        }
        // Send response
        res.status(result.statusCode || 200);
        // Set response headers
        if (result.headers) {
            Object.entries(result.headers).forEach(([key, value]) => {
                if (typeof value === 'string') {
                    res.set(key, value);
                }
            });
        }
        if (result.body) {
            try {
                const parsedBody = JSON.parse(result.body);
                res.json(parsedBody);
            }
            catch (parseError) {
                res.send(result.body);
            }
        }
        else {
            res.end();
        }
    }
    catch (error) {
        console.error('Lambda invocation error:', error);
        res.status(500).json({
            error: 'Lambda invocation failed',
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
});
// Start server
app.listen(port, () => {
    console.log(`🚀 API Proxy Server running on port ${port}`);
    console.log(`🔍 Health check: http://localhost:${port}/health`);
    console.log(`🔗 Direct Lambda invocation enabled`);
    console.log(`📊 DynamoDB endpoint: ${process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000'}`);
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoic2ltcGxlLXByb3h5LXNlcnZlci5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInNpbXBsZS1wcm94eS1zZXJ2ZXIudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQSxzREFBOEI7QUFDOUIsZ0RBQXdCO0FBQ3hCLGtEQUEwQjtBQUUxQixNQUFNLEdBQUcsR0FBRyxJQUFBLGlCQUFPLEdBQUUsQ0FBQztBQUN0QixNQUFNLElBQUksR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLFVBQVUsSUFBSSxJQUFJLENBQUM7QUFFNUMsa0RBQWtEO0FBQ2xELE9BQU8sQ0FBQyxHQUFHLENBQUMsUUFBUSxHQUFHLE9BQU8sQ0FBQztBQUMvQixPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixHQUFHLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLElBQUksdUJBQXVCLENBQUM7QUFDekYsT0FBTyxDQUFDLEdBQUcsQ0FBQyxVQUFVLEdBQUcsV0FBVyxDQUFDO0FBQ3JDLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLEdBQUcsT0FBTyxDQUFDO0FBQ3hDLE9BQU8sQ0FBQyxHQUFHLENBQUMscUJBQXFCLEdBQUcsT0FBTyxDQUFDO0FBQzVDLE9BQU8sQ0FBQyxHQUFHLENBQUMsdUJBQXVCLEdBQUcsc0JBQXNCLENBQUM7QUFDN0QsT0FBTyxDQUFDLEdBQUcsQ0FBQyxvQkFBb0IsR0FBRyxvQkFBb0IsQ0FBQztBQUN4RCxPQUFPLENBQUMsR0FBRyxDQUFDLDJCQUEyQixHQUFHLDJCQUEyQixDQUFDO0FBQ3RFLE9BQU8sQ0FBQyxHQUFHLENBQUMseUJBQXlCLEdBQUcseUJBQXlCLENBQUM7QUFFbEUsYUFBYTtBQUNiLEdBQUcsQ0FBQyxHQUFHLENBQUMsSUFBQSxjQUFJLEVBQUM7SUFDWCxNQUFNLEVBQUUsQ0FBQyx1QkFBdUIsRUFBRSx1QkFBdUIsQ0FBQztJQUMxRCxXQUFXLEVBQUUsSUFBSTtJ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QUM7SUFDM0QsT0FBTyxDQUFDLEdBQUcsQ0FBQyxxQ0FBcUMsSUFBSSxTQUFTLENBQUMsQ0FBQztJQUNoRSxPQUFPLENBQUMsR0FBRyxDQUFDLHFDQUFxQyxDQUFDLENBQUM7SUFDbkQsT0FBTyxDQUFDLEdBQUcsQ0FBQyx5QkFBeUIsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsSUFBSSx1QkFBdUIsRUFBRSxDQUFDLENBQUM7QUFDbkcsQ0FBQyxDQUFDLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgZXhwcmVzcyBmcm9tICdleHByZXNzJztcbmltcG9ydCBjb3JzIGZyb20gJ2NvcnMnO1xuaW1wb3J0IGF4aW9zIGZyb20gJ2F4aW9zJztcblxuY29uc3QgYXBwID0gZXhwcmVzcygpO1xuY29uc3QgcG9ydCA9IHByb2Nlc3MuZW52LlBST1hZX1BPUlQgfHwgMzAwMTtcblxuLy8gU2V0IGVudmlyb25tZW50IHZhcmlhYmxlcyBmb3IgbG9jYWwgZGV2ZWxvcG1lbnRcbnByb2Nlc3MuZW52Lk5PREVfRU5WID0gJ2xvY2FsJztcbnByb2Nlc3MuZW52LkRZTkFNT0RCX0VORFBPSU5UID0gcHJvY2Vzcy5lbnYuRFlOQU1PREJfRU5EUE9JTlQgfHwgJ2h0dHA6Ly9sb2NhbGhvc3Q6ODAwMCc7XG5wcm9jZXNzLmVudi5BV1NfUkVHSU9OID0gJ3VzLWVhc3QtMSc7XG5wcm9jZXNzLmVudi5BV1NfQUNDRVNTX0tFWV9JRCA9ICdsb2NhbCc7XG5wcm9jZXNzLmVudi5BV1NfU0VDUkVUX0FDQ0VTU19LRVkgPSAnbG9jYWwnO1xucHJvY2Vzcy5lbnYuRE9DVE9SX0JBU0lDX0lORk9fVEFCTEUgPSAnRG9jdG9yQmFzaWNJbmZvVGFibGUnO1xucHJvY2Vzcy5lbnYuRE9DVE9SX1BST0ZJTEVfVEFCTEUgPSAnRG9jdG9yUHJvZmlsZVRhYmxlJztcbnByb2Nlc3MuZW52LkNPTlNVTFRBVElPTl9TRVJWSUNFU19UQUJMRSA9ICdDb25zdWx0YXRpb25TZXJ2aWNlc1RhYmxlJztcbnByb2Nlc3MuZW52LkRPQ1RPUl9BVkFJTEFCSUxJVFlfVEFCTEUgPSAnRG9jdG9yQXZhaWxhYmlsaXR5VGFibGUnO1xuXG4vLyBNaWRkbGV3YXJlXG5hcHAudXNlKGNvcnMoe1xuICBvcmlnaW46IFsnaHR0cDovL2xvY2FsaG9zdDo4MDgwJywgJ2h0dHA6Ly9sb2NhbGhvc3Q6MzAwMSddLFxuICBjcmVkZW50aWFsczogdHJ1ZSxcbiAgbWV0aG9kczogWydHRVQnLCAnUE9TVCcsICdQVVQnLCAnREVMRVRFJywgJ09QVElPTlMnXSxcbiAgYWxsb3dlZEhlYWRlcnM6IFsnQ29udGVudC1UeXBlJywgJ0F1dGhvcml6YXRpb24nLCAnWC1SZXF1ZXN0ZWQtV2l0aCddXG59KSk7XG5hcHAudXNlKGV4cHJlc3MuanNvbigpKTtcblxuLy8gSGFuZGxlIHByZWZsaWdodCByZXF1ZXN0c1xuYXBwLm9wdGlvbnMoJyonLCAocmVxLCByZXMpID0+IHtcbiAgcmVzLmhlYWRlcignQWNjZXNzLUNvbnRyb2wtQWxsb3ctT3JpZ2luJywgcmVxLmhlYWRlcnMub3JpZ2luIHx8ICcqJyk7XG4gIHJlcy5oZWFkZXIoJ0FjY2Vzcy1Db250cm9sLUFsbG93LU1ldGhvZHMnLCAnR0VULFBPU1QsUFVULERFTEVURSxPUFRJT05TJyk7XG4gIHJlcy5oZWFkZXIoJ0FjY2Vzcy1Db250cm9sLUFsbG93LUhlYWRlcnMnLCAnQ29udGVudC1UeXBlLEF1dGhvcml6YXRpb24sWC1SZXF1ZXN0ZWQtV2l0aCcpO1xuICByZXMuaGVhZGVyKCdBY2Nlc3MtQ29udHJvbC1BbGxvdy1DcmVkZW50aWFscycsICd0cnVlJyk7XG4gIHJlcy5zZW5kU3RhdHVzKDIwMCk7XG59KTtcblxuLy8gSGVhbHRoIGNoZWNrIGVuZHBvaW50XG5hcHAuZ2V0KCcvaGVhbHRoJywgYXN5bmMgKHJlcSwgcmVzKSA9PiB7XG4gIGxldCBkeW5hbW9TdGF0dXMgPSAndW5rbm93bic7XG4gIHRyeSB7XG4gICAgY29uc3QgZHluYW1vRW5kcG9pbnQgPSBwcm9jZXNzLmVudi5EWU5BTU9EQl9FTkRQT0lOVCB8fCAnaHR0cDovL2xvY2FsaG9zdDo4MDAwJztcbiAgICBhd2FpdCBheGlvcy5nZXQoZHluYW1vRW5kcG9pbnQsIHsgdGltZW91dDogMjAwMCB9KTtcbiAgICBkeW5hbW9TdGF0dXMgPSAnYXZhaWxhYmxlJztcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBkeW5hbW9TdGF0dXMgPSAndW5hdmFpbGFibGUnO1xuICB9XG5cbiAgcmVzLmpzb24oe1xuICAgIHN0YXR1czogJ2hlYWx0aHknLFxuICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgIHNlcnZpY2VzOiB7XG4gICAgICBwcm94eTogJ2hlYWx0aHknLFxuICAgICAgZHluYW1vZGI6IGR5bmFtb1N0YXR1cyxcbiAgICAgIGxhbWJkYXM6ICdkaXJlY3QtaW52b2tlJ1xuICAgIH1cbiAgfSk7XG59KTtcblxuLy8gSW1wb3J0IExhbWJkYSBoYW5kbGVycyBkaXJlY3RseVxuY29uc3QgaW1wb3J0TGFtYmRhSGFuZGxlciA9IGFzeW5jIChsYW1iZGFOYW1lOiBzdHJpbmcpID0+IHtcbiAgdHJ5IHtcbiAgICBjb25zdCBoYW5kbGVyUGF0aCA9IGAuLi9sYW1iZGFzLyR7bGFtYmRhTmFtZX0vZGlzdC9oYW5kbGVyLmpzYDtcbiAgICBjb25zdCBtb2R1bGUgPSBhd2FpdCBpbXBvcnQoaGFuZGxlclBhdGgpO1xuICAgIHJldHVybiBtb2R1bGUuaGFuZGxlcjtcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb25zb2xlLmVycm9yKGBGYWlsZWQgdG8gaW1wb3J0IExhbWJkYSBoYW5kbGVyIGZvciAke2xhbWJkYU5hbWV9OmAsIGVycm9yKTtcbiAgICByZXR1cm4gbnVsbDtcbiAgfVxufTtcblxuLy8gUm91dGUgbWFwcGluZyBmb3IgZGlmZmVyZW50IEFQSSBwYXRocyB0byBMYW1iZGEgZnVuY3Rpb25zXG5jb25zdCBnZXRSb3V0ZU1hcHBpbmcgPSAocGF0aDogc3RyaW5nKSA9PiB7XG4gIGlmIChwYXRoLnN0YXJ0c1dpdGgoJy90aGVyYXBpc3RzJykpIHJldHVybiAndGhlcmFwaXN0cyc7XG4gIGlmIChwYXRoLnN0YXJ0c1dpdGgoJy9jbGllbnRzJykpIHJldHVybiAnY2xpZW50cyc7XG4gIGlmIChwYXRoLnN0YXJ0c1dpdGgoJy9hcHBvaW50bWVudHMnKSkgcmV0dXJuICdhcHBvaW50bWVudHMnO1xuICBpZiAocGF0aC5zdGFydHNXaXRoKCcvY2hhdCcpKSByZXR1cm4gJ2NoYXRib3QnO1xuICByZXR1cm4gbnVsbDtcbn07XG5cbi8vIFByb3h5IGFsbCBBUEkgcmVxdWVzdHMgdG8gTGFtYmRhIGhhbmRsZXJzXG5hcHAuYWxsKCcqJywgYXN5bmMgKHJlcSwgcmVzKSA9PiB7XG4gIHRyeSB7XG4gICAgY29uc3QgcGF0aCA9IHJlcS5wYXRoO1xuICAgIGNvbnN0IGxhbWJkYU5hbWUgPSBnZXRSb3V0ZU1hcHBpbmcocGF0aCk7XG4gICAgXG4gICAgaWYgKCFsYW1iZGFOYW1lKSB7XG4gICAgICByZXMuc3RhdHVzKDQwNCkuanNvbih7XG4gICAgICAgIGVycm9yOiAnUm91dGUgbm90IGZvdW5kJyxcbiAgICAgICAgcGF0aDogcGF0aCxcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgICAgIH0pO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnNvbGUubG9nKGBbJHtuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCl9XSAke3JlcS5tZXRob2R9ICR7cGF0aH0gLT4gJHtsYW1iZGFOYW1lfWApO1xuICAgIGNvbnNvbGUubG9nKGBIZWFkZXJzOmAsIEpTT04uc3RyaW5naWZ5KHJlcS5oZWFkZXJzLCBudWxsLCAyKSk7XG4gICAgaWYgKHJlcS5ib2R5KSBjb25zb2xlLmxvZyhgQm9keTpgLCBKU09OLnN0cmluZ2lmeShyZXEuYm9keSwgbnVsbCwgMikpO1xuXG4gICAgLy8gSW1wb3J0IHRoZSBMYW1iZGEgaGFuZGxlclxuICAgIGNvbnN0IGhhbmRsZXIgPSBhd2FpdCBpbXBvcnRMYW1iZGFIYW5kbGVyKGxhbWJkYU5hbWUpO1xuICAgIGlmICghaGFuZGxlcikge1xuICAgICAgcmVzLnN0YXR1cyg1MDApLmpzb24oe1xuICAgICAgICBlcnJvcjogJ0xhbWJkYSBoYW5kbGVyIG5vdCBmb3VuZCcsXG4gICAgICAgIGxhbWJkYU5hbWU6IGxhbWJkYU5hbWUsXG4gICAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgICB9KTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBFeHRyYWN0IHBhdGggcGFyYW1ldGVycyAtIG5vdCBuZWVkZWQgYXMgTGFtYmRhIHdpbGwgcGFyc2UgdGhlIHBhdGggaXRzZWxmXG4gICAgY29uc3QgZXh0cmFjdFBhdGhQYXJhbWV0ZXJzID0gKHBhdGg6IHN0cmluZywgbGFtYmRhTmFtZTogc3RyaW5nKSA9PiB7XG4gICAgICByZXR1cm4gbnVsbDsgLy8gTGV0IExhbWJkYSBoYW5kbGUgcGF0aCBwYXJzaW5nXG4gICAgfTtcblxuICAgIGNvbnN0IHBhdGhQYXJhbWV0ZXJzID0gZXh0cmFjdFBhdGhQYXJhbWV0ZXJzKHBhdGgsIGxhbWJkYU5hbWUpO1xuXG4gICAgLy8gQ3JlYXRlIExhbWJkYSBldmVudCBwYXlsb2FkXG4gICAgY29uc3QgbGFtYmRhRXZlbnQgPSB7XG4gICAgICByZXF1ZXN0Q29udGV4dDoge1xuICAgICAgICByZXF1ZXN0SWQ6IGBwcm94eS0ke0RhdGUubm93KCl9YCxcbiAgICAgICAgaHR0cDoge1xuICAgICAgICAgIG1ldGhvZDogcmVxLm1ldGhvZCxcbiAgICAgICAgICBwYXRoOiBwYXRoLFxuICAgICAgICAgIHNvdXJjZUlwOiByZXEuaXBcbiAgICAgICAgfVxuICAgICAgfSxcbiAgICAgIHJhd1BhdGg6IHBhdGgsXG4gICAgICBwYXRoUGFyYW1ldGVycyxcbiAgICAgIHF1ZXJ5U3RyaW5nUGFyYW1ldGVyczogT2JqZWN0LmtleXMocmVxLnF1ZXJ5KS5sZW5ndGggPiAwID8gcmVxLnF1ZXJ5IDogbnVsbCxcbiAgICAgIGhlYWRlcnM6IHJlcS5oZWFkZXJzLFxuICAgICAgYm9keTogcmVxLm1ldGhvZCAhPT0gJ0dFVCcgJiYgcmVxLmJvZHkgPyBKU09OLnN0cmluZ2lmeShyZXEuYm9keSkgOiBudWxsXG4gICAgfTtcblxuICAgIC8vIENyZWF0ZSBMYW1iZGEgY29udGV4dFxuICAgIGNvbnN0IGxhbWJkYUNvbnRleHQgPSB7XG4gICAgICBjYWxsYmFja1dhaXRzRm9yRW1wdHlFdmVudExvb3A6IGZhbHNlLFxuICAgICAgZnVuY3Rpb25OYW1lOiBsYW1iZGFOYW1lLFxuICAgICAgZnVuY3Rpb25WZXJzaW9uOiAnJExBVEVTVCcsXG4gICAgICBpbnZva2VkRnVuY3Rpb25Bcm46IGBhcm46YXdzOmxhbWJkYTp1cy1lYXN0LTE6MTIzNDU2Nzg5MDEyOmZ1bmN0aW9uOiR7bGFtYmRhTmFtZX1gLFxuICAgICAgbWVtb3J5TGltaXRJbk1COiAnNTEyJyxcbiAgICAgIGF3c1JlcXVlc3RJZDogYHByb3h5LSR7RGF0ZS5ub3coKX1gLFxuICAgICAgbG9nR3JvdXBOYW1lOiBgL2F3cy9sYW1iZGEvJHtsYW1iZGFOYW1lfWAsXG4gICAgICBsb2dTdHJlYW1OYW1lOiBgMjAyNS8xMC8yOC9bJExBVEVTVF0ke0RhdGUubm93KCl9YCxcbiAgICAgIGdldFJlbWFpbmluZ1RpbWVJbk1pbGxpczogKCkgPT4gMzAwMDAsXG4gICAgICBkb25lOiAoKSA9PiB7fSxcbiAgICAgIGZhaWw6ICgpID0+IHt9LFxuICAgICAgc3VjY2VlZDogKCkgPT4ge31cbiAgICB9O1xuXG4gICAgLy8gU2V0IGVudmlyb25tZW50IHZhcmlhYmxlcyBmb3IgTGFtYmRhIGV4ZWN1dGlvblxuICAgIGNvbnN0IG9yaWdpbmFsRHluYW1vRW5kcG9pbnQgPSBwcm9jZXNzLmVudi5EWU5BTU9EQl9FTkRQT0lOVDtcbiAgICBwcm9jZXNzLmVudi5EWU5BTU9EQl9FTkRQT0lOVCA9IHByb2Nlc3MuZW52LkRZTkFNT0RCX0VORFBPSU5UIHx8ICdodHRwOi8vbG9jYWxob3N0OjgwMDAnO1xuICAgIFxuICAgIC8vIEludm9rZSB0aGUgTGFtYmRhIGhhbmRsZXIgZGlyZWN0bHlcbiAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBoYW5kbGVyKGxhbWJkYUV2ZW50LCBsYW1iZGFDb250ZXh0KTtcbiAgICBcbiAgICAvLyBSZXN0b3JlIG9yaWdpbmFsIGVudmlyb25tZW50XG4gICAgaWYgKG9yaWdpbmFsRHluYW1vRW5kcG9pbnQpIHtcbiAgICAgIHByb2Nlc3MuZW52LkRZTkFNT0RCX0VORFBPSU5UID0gb3JpZ2luYWxEeW5hbW9FbmRwb2ludDtcbiAgICB9XG5cbiAgICAvLyBTZW5kIHJlc3BvbnNlXG4gICAgcmVzLnN0YXR1cyhyZXN1bHQuc3RhdHVzQ29kZSB8fCAyMDApO1xuICAgIFxuICAgIC8vIFNldCByZXNwb25zZSBoZWFkZXJzXG4gICAgaWYgKHJlc3VsdC5oZWFkZXJzKSB7XG4gICAgICBPYmplY3QuZW50cmllcyhyZXN1bHQuaGVhZGVycykuZm9yRWFjaCgoW2tleSwgdmFsdWVdKSA9PiB7XG4gICAgICAgIGlmICh0eXBlb2YgdmFsdWUgPT09ICdzdHJpbmcnKSB7XG4gICAgICAgICAgcmVzLnNldChrZXksIHZhbHVlKTtcbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgaWYgKHJlc3VsdC5ib2R5KSB7XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBwYXJzZWRCb2R5ID0gSlNPTi5wYXJzZShyZXN1bHQuYm9keSk7XG4gICAgICAgIHJlcy5qc29uKHBhcnNlZEJvZHkpO1xuICAgICAgfSBjYXRjaCAocGFyc2VFcnJvcikge1xuICAgICAgICByZXMuc2VuZChyZXN1bHQuYm9keSk7XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIHJlcy5lbmQoKTtcbiAgICB9XG5cbiAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgIGNvbnNvbGUuZXJyb3IoJ0xhbWJkYSBpbnZvY2F0aW9uIGVycm9yOicsIGVycm9yKTtcbiAgICBcbiAgICByZXMuc3RhdHVzKDUwMCkuanNvbih7XG4gICAgICBlcnJvcjogJ0xhbWJkYSBpbnZvY2F0aW9uIGZhaWxlZCcsXG4gICAgICBtZXNzYWdlOiBlcnJvci5tZXNzYWdlLFxuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKClcbiAgICB9KTtcbiAgfVxufSk7XG5cbi8vIFN0YXJ0IHNlcnZlclxuYXBwLmxpc3Rlbihwb3J0LCAoKSA9PiB7XG4gIGNvbnNvbGUubG9nKGDwn5qAIEFQSSBQcm94eSBTZXJ2ZXIgcnVubmluZyBvbiBwb3J0ICR7cG9ydH1gKTtcbiAgY29uc29sZS5sb2coYPCflI0gSGVhbHRoIGNoZWNrOiBodHRwOi8vbG9jYWxob3N0OiR7cG9ydH0vaGVhbHRoYCk7XG4gIGNvbnNvbGUubG9nKGDwn5SXIERpcmVjdCBMYW1iZGEgaW52b2NhdGlvbiBlbmFibGVkYCk7XG4gIGNvbnNvbGUubG9nKGDwn5OKIER5bmFtb0RCIGVuZHBvaW50OiAke3Byb2Nlc3MuZW52LkRZTkFNT0RCX0VORFBPSU5UIHx8ICdodHRwOi8vbG9jYWxob3N0OjgwMDAnfWApO1xufSk7Il19