import express from 'express';
import cors from 'cors';
import axios from 'axios';

const app = express();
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
app.use(cors({
  origin: ['http://localhost:8080', 'http://localhost:3001'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));
app.use(express.json());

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
    await axios.get(dynamoEndpoint, { timeout: 2000 });
    dynamoStatus = 'available';
  } catch (error) {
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
const importLambdaHandler = async (lambdaName: string) => {
  try {
    const handlerPath = `../lambdas/${lambdaName}/dist/handler.js`;
    const module = await import(handlerPath);
    return module.handler;
  } catch (error) {
    console.error(`Failed to import Lambda handler for ${lambdaName}:`, error);
    return null;
  }
};

// Route mapping for different API paths to Lambda functions
const getRouteMapping = (path: string) => {
  if (path.startsWith('/doctors/basic')) return 'therapist-basic-info';
  if (path.startsWith('/doctors/profile')) return 'therapist-profile';
  if (path.startsWith('/doctors/services')) return 'consultation-services';
  if (path.startsWith('/doctors/availability')) return 'therapist-availability';
  if (path.startsWith('/doctors/aggregated')) return 'therapist-aggregation';
  if (path.startsWith('/doctors')) return 'doctors';
  if (path.startsWith('/patients')) return 'patients';
  if (path.startsWith('/appointments')) return 'appointments';
  if (path.startsWith('/chatbot')) return 'chatbot';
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
    if (req.body) console.log(`Body:`, JSON.stringify(req.body, null, 2));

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

    // Extract path parameters
    const extractPathParameters = (path: string, lambdaName: string) => {
      const pathParams: Record<string, string> = {};
      
      // Extract doctorId from various patterns
      if (lambdaName === 'therapist-basic-info') {
        const match = path.match(/\/doctors\/basic\/([^\/]+)$/);
        if (match) pathParams.doctorId = match[1];
      } else if (lambdaName === 'therapist-profile') {
        const match = path.match(/\/doctors\/profile\/([^\/]+)$/);
        if (match) pathParams.doctorId = match[1];
      } else if (lambdaName === 'consultation-services') {
        const match = path.match(/\/doctors\/services\/([^\/]+)$/);
        if (match) pathParams.doctorId = match[1];
      } else if (lambdaName === 'therapist-availability') {
        const match = path.match(/\/doctors\/availability\/([^\/]+)$/);
        if (match) pathParams.doctorId = match[1];
      } else if (lambdaName === 'therapist-aggregation') {
        const match = path.match(/\/doctors\/aggregated\/([^\/]+)$/);
        if (match) pathParams.doctorId = match[1];
      } else if (lambdaName === 'doctors') {
        const match = path.match(/\/doctors\/([^\/]+)$/);
        if (match) pathParams.doctorId = match[1];
      } else if (lambdaName === 'patients') {
        const match = path.match(/\/patients\/([^\/]+)$/);
        if (match) pathParams.patientId = match[1];
      } else if (lambdaName === 'appointments') {
        const match = path.match(/\/appointments\/([^\/]+)$/);
        if (match) pathParams.appointmentId = match[1];
      }
      
      return Object.keys(pathParams).length > 0 ? pathParams : null;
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
      done: () => {},
      fail: () => {},
      succeed: () => {}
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
      } catch (parseError) {
        res.send(result.body);
      }
    } else {
      res.end();
    }

  } catch (error: any) {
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