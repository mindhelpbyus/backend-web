import { 
  setupTestEnvironment, 
  createMockAPIGatewayEvent, 
  generateTestClient,
  generateAuthToken,
  cleanupTestData,
  getTestDynamoDBClient
} from "../test-helpers";
import { GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

// Set up environment before importing handler
process.env.DYNAMODB_ENDPOINT = "http://localhost:8000";
process.env.AWS_REGION = "us-east-1";
process.env.CLIENTS_TABLE = "ClientsTable";
process.env.JWT_SECRET = "test-secret";
process.env.AWS_ACCESS_KEY_ID = "dummy";
process.env.AWS_SECRET_ACCESS_KEY = "dummy";

// Import handler after environment setup
import { handler } from "../../src/handler";

describe("Client API POST Operations", () => {
  let doc: any;
  let createdClientIds: string[] = [];

  beforeAll(() => {
    setupTestEnvironment();
    doc = getTestDynamoDBClient();
  });

  afterAll(async () => {
    // Clean up test data
    await cleanupTestData(doc, createdClientIds);
  });

  describe("POST /auth/signup", () => {
    test("should create a new client successfully", async () => {
      const testClient = generateTestClient();
      const event = createMockAPIGatewayEvent("/auth/signup", "POST", testClient);

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(201);
      expect(body.clientId).toBeDefined();
      expect(body.token).toBeDefined();

      // Store for cleanup
      createdClientIds.push(body.clientId);

      // Verify client was created in database
      const dbResult = await doc.send(new GetCommand({
        TableName: "ClientsTable",
        Key: { clientId: body.clientId }
      }));

      expect(dbResult.Item).toBeDefined();
      expect(dbResult.Item.email).toBe(testClient.email);
      expect(dbResult.Item.firstName).toBe(testClient.firstName);
      expect(dbResult.Item.lastName).toBe(testClient.lastName);
      expect(dbResult.Item.password).not.toBe(testClient.password); // Should be hashed
      expect(dbResult.Item.role).toBe("client");
      expect(dbResult.Item.createdAt).toBeDefined();
    });

    test("should reject signup with missing email", async () => {
      const testClient = generateTestClient();
      delete testClient.email;
      const event = createMockAPIGatewayEvent("/auth/signup", "POST", testClient);

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(400);
      expect(body.message).toBe("email and password required");
    });

    test("should reject signup with missing password", async () => {
      const testClient = generateTestClient();
      delete testClient.password;
      const event = createMockAPIGatewayEvent("/auth/signup", "POST", testClient);

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(400);
      expect(body.message).toBe("email and password required");
    });

    test("should reject duplicate email registration", async () => {
      const testClient = generateTestClient();
      
      // First signup
      const event1 = createMockAPIGatewayEvent("/auth/signup", "POST", testClient);
      const response1 = await handler(event1);
      const result1 = response1 as any;
      const body1 = JSON.parse(result1.body);
      
      expect(result1.statusCode).toBe(201);
      createdClientIds.push(body1.clientId);

      // Second signup with same email
      const event2 = createMockAPIGatewayEvent("/auth/signup", "POST", testClient);
      const response2 = await handler(event2);
      const result2 = response2 as any;
      const body2 = JSON.parse(result2.body);

      expect(result2.statusCode).toBe(409);
      expect(body2.message).toBe("email already registered");
    });

    test("should create client with minimal data (only email and password)", async () => {
      const testClient = {
        email: `minimal${Date.now()}@example.com`,
        password: "testpassword123"
      };
      const event = createMockAPIGatewayEvent("/auth/signup", "POST", testClient);

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(201);
      expect(body.clientId).toBeDefined();
      expect(body.token).toBeDefined();

      createdClientIds.push(body.clientId);

      // Verify in database
      const dbResult = await doc.send(new GetCommand({
        TableName: "ClientsTable",
        Key: { clientId: body.clientId }
      }));

      expect(dbResult.Item.email).toBe(testClient.email);
      expect(dbResult.Item.firstName).toBe("");
      expect(dbResult.Item.lastName).toBe("");
    });
  });

  describe("POST /auth/login", () => {
    let testClient: any;
    let clientId: string;

    beforeAll(async () => {
      // Create a test client for login tests
      testClient = generateTestClient();
      const signupEvent = createMockAPIGatewayEvent("/auth/signup", "POST", testClient);
      const signupResponse = await handler(signupEvent);
      const signupResult = signupResponse as any;
      const signupBody = JSON.parse(signupResult.body);
      clientId = signupBody.clientId;
      createdClientIds.push(clientId);
    });

    test("should login successfully with correct credentials", async () => {
      const loginData = {
        email: testClient.email,
        password: testClient.password
      };
      const event = createMockAPIGatewayEvent("/auth/login", "POST", loginData);

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(200);
      expect(body.token).toBeDefined();
      expect(body.clientId).toBe(clientId);
    });

    test("should reject login with incorrect password", async () => {
      const loginData = {
        email: testClient.email,
        password: "wrongpassword"
      };
      const event = createMockAPIGatewayEvent("/auth/login", "POST", loginData);

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(401);
      expect(body.message).toBe("invalid credentials");
    });

    test("should reject login with non-existent email", async () => {
      const loginData = {
        email: "nonexistent@example.com",
        password: "anypassword"
      };
      const event = createMockAPIGatewayEvent("/auth/login", "POST", loginData);

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(401);
      expect(body.message).toBe("invalid credentials");
    });

    test("should reject login with missing email", async () => {
      const loginData = {
        password: testClient.password
      };
      const event = createMockAPIGatewayEvent("/auth/login", "POST", loginData);

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(400);
      expect(body.message).toBe("email and password required");
    });

    test("should reject login with missing password", async () => {
      const loginData = {
        email: testClient.email
      };
      const event = createMockAPIGatewayEvent("/auth/login", "POST", loginData);

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(400);
      expect(body.message).toBe("email and password required");
    });
  });

  describe("POST /clients", () => {
    let adminToken: string;

    beforeAll(() => {
      // Generate admin token for testing
      adminToken = generateAuthToken({
        clientId: "admin-id",
        email: "admin@example.com",
        role: "admin"
      });
    });

    test("should create client as admin successfully", async () => {
      const clientData = generateTestClient();
      const event = createMockAPIGatewayEvent(
        "/clients", 
        "POST", 
        clientData,
        { Authorization: `Bearer ${adminToken}` }
      );

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(201);
      expect(body.clientId).toBeDefined();

      createdClientIds.push(body.clientId);

      // Verify in database
      const dbResult = await doc.send(new GetCommand({
        TableName: "ClientsTable",
        Key: { clientId: body.clientId }
      }));

      expect(dbResult.Item).toBeDefined();
      expect(dbResult.Item.email).toBe(clientData.email);
    });

    test("should reject client creation without admin role", async () => {
      const clientToken = generateAuthToken({
        clientId: "client-id",
        email: "client@example.com",
        role: "client"
      });

      const clientData = generateTestClient();
      const event = createMockAPIGatewayEvent(
        "/clients", 
        "POST", 
        clientData,
        { Authorization: `Bearer ${clientToken}` }
      );

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(403);
      expect(body.message).toBe("admin required");
    });

    test("should reject client creation without authentication", async () => {
      const clientData = generateTestClient();
      const event = createMockAPIGatewayEvent("/clients", "POST", clientData);

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(403);
      expect(body.message).toBe("admin required");
    });
  });

  describe("POST /clients/{clientId}/reviews", () => {
    let testClientId: string;
    let clientToken: string;

    beforeAll(async () => {
      // Create a test client for review tests
      const testClient = generateTestClient();
      const signupEvent = createMockAPIGatewayEvent("/auth/signup", "POST", testClient);
      const signupResponse = await handler(signupEvent);
      const signupResult = signupResponse as any;
      const signupBody = JSON.parse(signupResult.body);
      testClientId = signupBody.clientId;
      clientToken = signupBody.token;
      createdClientIds.push(testClientId);
    });

    test("should add review to client successfully", async () => {
      const reviewData = {
        rating: 5,
        comment: "Great service!",
        therapistId: "therapist-123"
      };

      const event = createMockAPIGatewayEvent(
        `/clients/${testClientId}/reviews`,
        "POST",
        reviewData,
        { Authorization: `Bearer ${clientToken}` }
      );

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(201);
      expect(body.review).toBeDefined();
      expect(body.review.id).toBeDefined();
      expect(body.review.rating).toBe(5);
      expect(body.review.comment).toBe("Great service!");
      expect(body.review.therapistId).toBe("therapist-123");
      expect(body.review.createdAt).toBeDefined();

      // Verify review was added to client in database
      const dbResult = await doc.send(new GetCommand({
        TableName: "ClientsTable",
        Key: { clientId: testClientId }
      }));

      expect(dbResult.Item.reviews).toBeDefined();
      expect(dbResult.Item.reviews.length).toBe(1);
      expect(dbResult.Item.reviews[0].rating).toBe(5);
    });

    test("should reject review creation without authentication", async () => {
      const reviewData = {
        rating: 4,
        comment: "Good service"
      };

      const event = createMockAPIGatewayEvent(
        `/clients/${testClientId}/reviews`,
        "POST",
        reviewData
      );

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(403);
      expect(body.message).toBe("auth required");
    });
  });
});
