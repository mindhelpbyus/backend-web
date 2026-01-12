import { UserService } from '../../../src/lib/user-service';
import { getPrisma } from '../../../src/lib/prisma';

jest.mock('../../../src/lib/prisma');

describe('UserService', () => {
  let userService: UserService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      user: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    (getPrisma as jest.Mock).mockReturnValue(mockPrisma);
    userService = new UserService();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findTherapistWithProfile', () => {
    it('should find a therapist with profile', async () => {
      const mockTherapist = {
        id: 1,
        email: 'therapist@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
        isActive: true,
        organizationId: 1,
        therapistProfile: {
          id: 1,
          userId: 1,
          clinicalSpecialties: ['anxiety', 'depression'],
          languagesSpoken: ['English', 'Spanish'],
        },
        organization: { id: 1, name: 'Test Org' },
      };

      mockPrisma.user.findUnique.mockResolvedValue(mockTherapist);

      const result = await userService.findTherapistWithProfile(1);

      expect(result).toEqual(mockTherapist);
      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        include: {
          therapistProfile: true,
          organization: true,
        },
      });
    });

    it('should return null if user is not a therapist', async () => {
      const mockClient = {
        id: 1,
        email: 'client@example.com',
        firstName: 'Jane',
        lastName: 'Smith',
        role: 'client',
        isActive: true,
      };

      mockPrisma.user.findUnique.mockResolvedValue(mockClient);

      const result = await userService.findTherapistWithProfile(1);

      expect(result).toBeNull();
    });

    it('should return null if user not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      const result = await userService.findTherapistWithProfile(999);

      expect(result).toBeNull();
    });
  });

  describe('findClientWithProfile', () => {
    it('should find a client with profile', async () => {
      const mockClient = {
        id: 2,
        email: 'client@example.com',
        firstName: 'Jane',
        lastName: 'Smith',
        role: 'client',
        isActive: true,
        organizationId: 1,
        clientProfile: {
          id: 1,
          userId: 2,
          assignedTherapistId: 1,
          safetyRiskLevel: 'low',
          assignedTherapist: { id: 1, userId: 1 },
        },
        organization: { id: 1, name: 'Test Org' },
      };

      mockPrisma.user.findUnique.mockResolvedValue(mockClient);

      const result = await userService.findClientWithProfile(2);

      expect(result).toEqual(mockClient);
      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 2 },
        include: {
          clientProfile: {
            include: {
              assignedTherapist: true,
            },
          },
          organization: true,
        },
      });
    });

    it('should return null if user is not a client', async () => {
      const mockTherapist = {
        id: 1,
        email: 'therapist@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
        isActive: true,
      };

      mockPrisma.user.findUnique.mockResolvedValue(mockTherapist);

      const result = await userService.findClientWithProfile(1);

      expect(result).toBeNull();
    });
  });

  describe('searchTherapists', () => {
    it('should search therapists with specialty filter', async () => {
      const mockTherapists = [
        {
          id: 1,
          email: 'therapist1@example.com',
          firstName: 'John',
          lastName: 'Doe',
          role: 'therapist',
          isActive: true,
          therapistProfile: {
            id: 1,
            userId: 1,
            clinicalSpecialties: ['anxiety', 'depression'],
            languagesSpoken: ['English'],
            sessionLengthsOffered: [30, 60],
            acceptingNewClients: true,
          },
        },
      ];

      mockPrisma.user.findMany.mockResolvedValue(mockTherapists);

      const result = await userService.searchTherapists({
        specialties: ['anxiety'],
      });

      expect(result).toHaveLength(1);
      expect(result[0].therapistProfile?.clinicalSpecialties).toContain('anxiety');
    });

    it('should search therapists with language filter', async () => {
      const mockTherapists = [
        {
          id: 1,
          email: 'therapist1@example.com',
          firstName: 'John',
          lastName: 'Doe',
          role: 'therapist',
          isActive: true,
          therapistProfile: {
            id: 1,
            userId: 1,
            clinicalSpecialties: ['anxiety'],
            languagesSpoken: ['English', 'Spanish'],
            sessionLengthsOffered: [30, 60],
            acceptingNewClients: true,
          },
        },
      ];

      mockPrisma.user.findMany.mockResolvedValue(mockTherapists);

      const result = await userService.searchTherapists({
        languages: ['Spanish'],
      });

      expect(result).toHaveLength(1);
      expect(result[0].therapistProfile?.languagesSpoken).toContain('Spanish');
    });

    it('should search therapists with session length filter', async () => {
      const mockTherapists = [
        {
          id: 1,
          email: 'therapist1@example.com',
          firstName: 'John',
          lastName: 'Doe',
          role: 'therapist',
          isActive: true,
          therapistProfile: {
            id: 1,
            userId: 1,
            clinicalSpecialties: ['anxiety'],
            languagesSpoken: ['English'],
            sessionLengthsOffered: [30, 60],
            acceptingNewClients: true,
          },
        },
      ];

      mockPrisma.user.findMany.mockResolvedValue(mockTherapists);

      const result = await userService.searchTherapists({
        sessionLengths: [60],
      });

      expect(result).toHaveLength(1);
      expect(result[0].therapistProfile?.sessionLengthsOffered).toContain(60);
    });

    it('should filter by accepting new clients', async () => {
      const mockTherapists = [
        {
          id: 1,
          email: 'therapist1@example.com',
          firstName: 'John',
          lastName: 'Doe',
          role: 'therapist',
          isActive: true,
          therapistProfile: {
            id: 1,
            userId: 1,
            clinicalSpecialties: ['anxiety'],
            languagesSpoken: ['English'],
            sessionLengthsOffered: [30, 60],
            acceptingNewClients: true,
          },
        },
      ];

      mockPrisma.user.findMany.mockResolvedValue(mockTherapists);

      const result = await userService.searchTherapists({
        acceptingNewClients: true,
      });

      expect(result).toHaveLength(1);
      expect(result[0].therapistProfile?.acceptingNewClients).toBe(true);
    });
  });

  describe('findClientsByTherapist', () => {
    it('should find all clients assigned to a therapist', async () => {
      const mockClients = [
        {
          id: 2,
          email: 'client1@example.com',
          firstName: 'Jane',
          lastName: 'Smith',
          role: 'client',
          isActive: true,
          clientProfile: {
            id: 1,
            userId: 2,
            assignedTherapistId: 1,
            assignedTherapist: { id: 1, userId: 1 },
          },
        },
        {
          id: 3,
          email: 'client2@example.com',
          firstName: 'Bob',
          lastName: 'Johnson',
          role: 'client',
          isActive: true,
          clientProfile: {
            id: 2,
            userId: 3,
            assignedTherapistId: 1,
            assignedTherapist: { id: 1, userId: 1 },
          },
        },
      ];

      mockPrisma.user.findMany.mockResolvedValue(mockClients);

      const result = await userService.findClientsByTherapist(1);

      expect(result).toHaveLength(2);
      expect(mockPrisma.user.findMany).toHaveBeenCalledWith({
        where: {
          role: 'client',
          clientProfile: {
            assignedTherapistId: 1,
          },
        },
        include: {
          clientProfile: {
            include: {
              assignedTherapist: true,
            },
          },
          organization: true,
        },
      });
    });
  });

  describe('createUser', () => {
    it('should create a new user', async () => {
      const userData = {
        email: 'newuser@example.com',
        firstName: 'New',
        lastName: 'User',
        role: 'therapist',
        organizationId: 1,
      };

      const mockCreatedUser = {
        id: 10,
        ...userData,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        organization: { id: 1, name: 'Test Org' },
      };

      mockPrisma.user.create.mockResolvedValue(mockCreatedUser);

      const result = await userService.createUser(userData);

      expect(result).toEqual(mockCreatedUser);
      expect(mockPrisma.user.create).toHaveBeenCalledWith({
        data: {
          email: userData.email,
          firstName: userData.firstName,
          lastName: userData.lastName,
          role: userData.role,
          organizationId: userData.organizationId,
          isActive: true,
        },
        include: {
          organization: true,
        },
      });
    });
  });

  describe('updateUser', () => {
    it('should update user information', async () => {
      const updateData = { firstName: 'Updated' };
      const mockUpdatedUser = {
        id: 1,
        email: 'user@example.com',
        firstName: 'Updated',
        lastName: 'User',
        role: 'therapist',
        isActive: true,
      };

      mockPrisma.user.update.mockResolvedValue(mockUpdatedUser);

      const result = await userService.updateUser(1, updateData);

      expect(result).toEqual(mockUpdatedUser);
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: updateData,
        include: {
          therapistProfile: true,
          clientProfile: true,
          organization: true,
        },
      });
    });
  });

  describe('findUserByEmail', () => {
    it('should find user by email', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
        isActive: true,
      };

      mockPrisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await userService.findUserByEmail('user@example.com');

      expect(result).toEqual(mockUser);
      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'user@example.com' },
        include: {
          therapistProfile: true,
          clientProfile: true,
          organization: true,
        },
      });
    });
  });

  describe('deactivateUser', () => {
    it('should deactivate a user', async () => {
      const mockDeactivatedUser = {
        id: 1,
        email: 'user@example.com',
        firstName: 'John',
        lastName: 'Doe',
        role: 'therapist',
        isActive: false,
      };

      mockPrisma.user.update.mockResolvedValue(mockDeactivatedUser);

      const result = await userService.deactivateUser(1);

      expect(result).toEqual(mockDeactivatedUser);
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { isActive: false },
      });
    });
  });
});
