import { 
  setupTestEnvironment, 
  createMockAPIGatewayEvent, 
  generateTestClient,
  generateAuthToken,
  cleanupTestData,
  getTestDynamoDBClient
} from "../test-helpers";
import { PutCommand } from "@aws-sdk/lib-dynamodb";

// Set up environment before importing handler
process.env.DYNAMODB_ENDPOINT = "http://localhost:8000";
process.env.AWS_REGION = "us-east-1";
process.env.CLIENTS_TABLE = "ClientsTable";
process.env.JWT_SECRET = "test-secret";
process.env.AWS_ACCESS_KEY_ID = "dummy";
process.env.AWS_SECRET_ACCESS_KEY = "dummy";

// Import handler after environment setup
import { handler } from "../../src/handler";

describe("Client API GET Operations", () => {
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

  describe("GET /clients", () => {
    let adminToken: string;
    let testClients: any[] = [];

    beforeAll(async () => {
      // Generate admin token for testing
      adminToken = generateAuthToken({
        clientId: "admin-id",
        email: "admin@example.com",
        role: "admin"
      });

      // Create some test clients directly in the database
      for (let i = 0; i < 3; i++) {
        const testClient = generateTestClient({
          email: `gettest${i}@example.com`
        });
        const clientId = `test-client-${i}-${Date.now()}`;
        
        await doc.send(new PutCommand({
          TableName: "ClientsTable",
          Item: {
            clientId,
            email: testClient.email,
            firstName: testClient.firstName,
            lastName: testClient.lastName,
            password: "hashed-password",
            role: "client",
            createdAt: new Date().toISOString(),
            reviews: [],
            appointments: []
          }
        }));

        testClients.push({ clientId, ...testClient });
        createdClientIds.push(clientId);
      }
    });

    test("should get all clients as admin", async () => {
      const event = createMockAPIGatewayEvent(
        "/clients",
        "GET",
        undefined,
        { Authorization: `Bearer ${adminToken}` }
      );

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(200);
      expect(body.items).toBeDefined();
      expect(Array.isArray(body.items)).toBe(true);
      expect(body.items.length).toBeGreaterThanOrEqual(3);

      // Check that our test clients are included
      const emails = body.items.map((item: any) => item.email);
      expect(emails).toContain("gettest0@example.com");
      expect(emails).toContain("gettest1@example.com");
      expect(emails).toContain("gettest2@example.com");
    });

    test("should reject get all clients without admin role", async () => {
      const clientToken = generateAuthToken({
        clientId: "client-id",
        email: "client@example.com",
        role: "client"
      });

      const event = createMockAPIGatewayEvent(
        "/clients",
        "GET",
        undefined,
        { Authorization: `Bearer ${clientToken}` }
      );

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(403);
      expect(body.message).toBe("admin required");
    });

    test("should reject get all clients without authentication", async () => {
      const event = createMockAPIGatewayEvent("/clients", "GET");

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(403);
      expect(body.message).toBe("admin required");
    });
  });

  describe("GET /clients/{clientId}", () => {
    let testClientId: string;
    let testClientData: any;

    beforeAll(async () => {
      // Create a test client directly in the database
      testClientData = generateTestClient({
        email: "singleclient@example.com"
      });
      testClientId = `single-client-${Date.now()}`;
      
      await doc.send(new PutCommand({
        TableName: "ClientsTable",
        Item: {
          clientId: testClientId,
          email: testClientData.email,
          firstName: testClientData.firstName,
          lastName: testClientData.lastName,
          password: "hashed-password",
          role: "client",
          createdAt: new Date().toISOString(),
          reviews: [
            {
              id: "review-1",
              rating: 5,
              comment: "Great service!",
              createdAt: new Date().toISOString()
            }
          ],
          appointments: [
            {
              id: "appointment-1",
              date: new Date().toISOString(),
              therapistId: "therapist-123"
            }
          ]
        }
      }));

      createdClientIds.push(testClientId);
    });

    test("should get client by ID successfully", async () => {
      const event = createMockAPIGatewayEvent(`/clients/${testClientId}`, "GET");

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(200);
      expect(body.clientId).toBe(testClientId);
      expect(body.email).toBe(testClientData.email);
      expect(body.firstName).toBe(testClientData.firstName);
      expect(body.lastName).toBe(testClientData.lastName);
      expect(body.password).toBeUndefined(); // Password should be removed
      expect(body.reviews).toBeDefined();
      expect(body.appointments).toBeDefined();
      expect(body.createdAt).toBeDefined();
    });

    test("should return 404 for non-existent client", async () => {
      const event = createMockAPIGatewayEvent("/clients/non-existent-id", "GET");

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(404);
      expect(body.message).toBe("not found");
    });

    test("should handle URL encoded client ID", async () => {
      const encodedId = encodeURIComponent(testClientId);
      const event = createMockAPIGatewayEvent(`/clients/${encodedId}`, "GET");

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(200);
      expect(body.clientId).toBe(testClientId);
    });
  });

  describe("GET /clients/by-email", () => {
    let testClientData: any;
    let testClientId: string;

    beforeAll(async () => {
      // Create a test client for email search
      testClientData = generateTestClient({
        email: `emailsearch${Date.now()}@example.com`
      });
      testClientId = `email-search-${Date.now()}`;
      
      await doc.send(new PutCommand({
        TableName: "ClientsTable",
        Item: {
          clientId: testClientId,
          email: testClientData.email,
          firstName: testClientData.firstName,
          lastName: testClientData.lastName,
          password: "hashed-password",
          role: "client",
          createdAt: new Date().toISOString(),
          reviews: [],
          appointments: []
        }
      }));

      createdClientIds.push(testClientId);
    });

    test("should find client by email", async () => {
      const event = createMockAPIGatewayEvent(
        "/clients/by-email",
        "GET",
        undefined,
        {},
        { email: testClientData.email }
      );

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(200);
      expect(body.items).toBeDefined();
      expect(Array.isArray(body.items)).toBe(true);
      expect(body.items.length).toBe(1);
      expect(body.items[0].email).toBe(testClientData.email);
      expect(body.items[0].clientId).toBe(testClientId);
    });

    test("should return empty array for non-existent email", async () => {
      const event = createMockAPIGatewayEvent(
        "/clients/by-email",
        "GET",
        undefined,
        {},
        { email: "nonexistent@example.com" }
      );

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(200);
      expect(body.items).toBeDefined();
      expect(Array.isArray(body.items)).toBe(true);
      expect(body.items.length).toBe(0);
    });

    test("should reject request without email parameter", async () => {
      const event = createMockAPIGatewayEvent("/clients/by-email", "GET");

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(400);
      expect(body.message).toBe("email query param required");
    });
  });

  describe("GET /clients/{clientId}/appointments", () => {
    let testClientId: string;
    let testAppointments: any[];

    beforeAll(async () => {
      // Create a test client with appointments
      testClientId = `appointments-client-${Date.now()}`;
      testAppointments = [
        {
          id: "appointment-1",
          date: "2023-01-01T10:00:00Z",
          therapistId: "therapist-123",
          type: "consultation"
        },
        {
          id: "appointment-2",
          date: "2023-01-15T14:00:00Z",
          therapistId: "therapist-456",
          type: "follow-up"
        }
      ];
      
      await doc.send(new PutCommand({
        TableName: "ClientsTable",
        Item: {
          clientId: testClientId,
          email: "appointmentsclient@example.com",
          firstName: "Appointments",
          lastName: "Client",
          password: "hashed-password",
          role: "client",
          createdAt: new Date().toISOString(),
          reviews: [],
          appointments: testAppointments
        }
      }));

      createdClientIds.push(testClientId);
    });

    test("should get client appointments successfully", async () => {
      const event = createMockAPIGatewayEvent(`/clients/${testClientId}/appointments`, "GET");

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(200);
      expect(body.appointments).toBeDefined();
      expect(Array.isArray(body.appointments)).toBe(true);
      expect(body.appointments.length).toBe(2);
      expect(body.appointments[0].id).toBe("appointment-1");
      expect(body.appointments[1].id).toBe("appointment-2");
    });

    test("should return empty appointments array for client with no appointments", async () => {
      // Create a client with no appointments
      const noAppointmentsClientId = `no-appointments-${Date.now()}`;
      await doc.send(new PutCommand({
        TableName: "ClientsTable",
        Item: {
          clientId: noAppointmentsClientId,
          email: "noappointments@example.com",
          firstName: "No",
          lastName: "Appointments",
          password: "hashed-password",
          role: "client",
          createdAt: new Date().toISOString(),
          reviews: [],
          appointments: []
        }
      }));

      createdClientIds.push(noAppointmentsClientId);

      const event = createMockAPIGatewayEvent(`/clients/${noAppointmentsClientId}/appointments`, "GET");

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(200);
      expect(body.appointments).toBeDefined();
      expect(Array.isArray(body.appointments)).toBe(true);
      expect(body.appointments.length).toBe(0);
    });

    test("should return 404 for non-existent client appointments", async () => {
      const event = createMockAPIGatewayEvent("/clients/non-existent-id/appointments", "GET");

      const response = await handler(event);
      const result = response as any;
      const body = JSON.parse(result.body);

      expect(result.statusCode).toBe(404);
      expect(body.message).toBe("not found");
    });
  });
});
