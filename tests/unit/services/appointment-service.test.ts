import { AppointmentService } from '../../../src/lib/appointment-service';

describe('AppointmentService', () => {
  let appointmentService: AppointmentService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      appointment: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
      },
    };

    appointmentService = new AppointmentService(mockPrisma);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createAppointment', () => {
    it('should create a new appointment', async () => {
      const appointmentData = {
        therapistId: 1,
        clientId: 2,
        startTime: new Date('2024-01-15T10:00:00'),
        endTime: new Date('2024-01-15T11:00:00'),
        type: 'individual',
      };

      const mockAppointment = {
        id: 1,
        ...appointmentData,
        status: 'scheduled',
        organizationId: null,
        notes: null,
        videoRoomUrl: null,
        videoRoomId: null,
        cancelledAt: null,
        cancelledBy: null,
        cancellationReason: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.appointment.create.mockResolvedValue(mockAppointment);

      const result = await appointmentService.createAppointment(appointmentData);

      expect(result.id).toBe(1);
      expect(result.therapistId).toBe(1);
      expect(result.status).toBe('scheduled');
      expect(mockPrisma.appointment.create).toHaveBeenCalled();
    });
  });

  describe('getAppointmentById', () => {
    it('should get appointment by ID', async () => {
      const mockAppointment = {
        id: 1,
        therapistId: 1,
        clientId: 2,
        startTime: new Date('2024-01-15T10:00:00'),
        endTime: new Date('2024-01-15T11:00:00'),
        type: 'individual',
        status: 'scheduled',
        organizationId: null,
        notes: null,
        videoRoomUrl: null,
        videoRoomId: null,
        cancelledAt: null,
        cancelledBy: null,
        cancellationReason: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.appointment.findUnique.mockResolvedValue(mockAppointment);

      const result = await appointmentService.getAppointmentById(1);

      expect(result?.id).toBe(1);
      expect(mockPrisma.appointment.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        include: {
          client: true,
          therapist: {
            include: {
              therapistProfile: true,
            },
          },
        },
      });
    });

    it('should return null if appointment not found', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(null);

      const result = await appointmentService.getAppointmentById(999);

      expect(result).toBeNull();
    });
  });

  describe('getTherapistAppointments', () => {
    it('should get appointments for therapist', async () => {
      const mockAppointments = [
        {
          id: 1,
          therapistId: 1,
          clientId: 2,
          startTime: new Date('2024-01-15T10:00:00'),
          endTime: new Date('2024-01-15T11:00:00'),
          type: 'individual',
          status: 'scheduled',
          organizationId: null,
          notes: null,
          videoRoomUrl: null,
          videoRoomId: null,
          cancelledAt: null,
          cancelledBy: null,
          cancellationReason: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockPrisma.appointment.findMany.mockResolvedValue(mockAppointments);

      const result = await appointmentService.getTherapistAppointments(1);

      expect(result).toHaveLength(1);
      expect(result[0].therapistId).toBe(1);
      expect(mockPrisma.appointment.findMany).toHaveBeenCalled();
    });
  });

  describe('getClientAppointments', () => {
    it('should get appointments for client', async () => {
      const mockAppointments = [
        {
          id: 1,
          therapistId: 1,
          clientId: 2,
          startTime: new Date('2024-01-15T10:00:00'),
          endTime: new Date('2024-01-15T11:00:00'),
          type: 'individual',
          status: 'scheduled',
          organizationId: null,
          notes: null,
          videoRoomUrl: null,
          videoRoomId: null,
          cancelledAt: null,
          cancelledBy: null,
          cancellationReason: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockPrisma.appointment.findMany.mockResolvedValue(mockAppointments);

      const result = await appointmentService.getClientAppointments(2);

      expect(result).toHaveLength(1);
      expect(result[0].clientId).toBe(2);
    });
  });

  describe('updateAppointment', () => {
    it('should update appointment', async () => {
      const mockAppointment = {
        id: 1,
        therapistId: 1,
        clientId: 2,
        startTime: new Date('2024-01-15T10:00:00'),
        endTime: new Date('2024-01-15T11:00:00'),
        type: 'individual',
        status: 'confirmed',
        organizationId: null,
        notes: 'Updated notes',
        videoRoomUrl: null,
        videoRoomId: null,
        cancelledAt: null,
        cancelledBy: null,
        cancellationReason: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.appointment.update.mockResolvedValue(mockAppointment);

      const result = await appointmentService.updateAppointment(1, {
        status: 'confirmed',
        notes: 'Updated notes',
      });

      expect(result.status).toBe('confirmed');
      expect(result.notes).toBe('Updated notes');
    });
  });

  describe('cancelAppointment', () => {
    it('should cancel appointment', async () => {
      const mockAppointment = {
        id: 1,
        therapistId: 1,
        clientId: 2,
        startTime: new Date('2024-01-15T10:00:00'),
        endTime: new Date('2024-01-15T11:00:00'),
        type: 'individual',
        status: 'cancelled',
        organizationId: null,
        notes: null,
        videoRoomUrl: null,
        videoRoomId: null,
        cancelledAt: new Date(),
        cancelledBy: 1,
        cancellationReason: 'Client requested',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.appointment.update.mockResolvedValue(mockAppointment);

      const result = await appointmentService.cancelAppointment(1, {
        cancelledBy: 1,
        cancellationReason: 'Client requested',
      });

      expect(result.status).toBe('cancelled');
      expect(result.cancelledBy).toBe(1);
    });
  });

  describe('hasSchedulingConflict', () => {
    it('should return true if conflict exists', async () => {
      mockPrisma.appointment.findFirst.mockResolvedValue({ id: 1 });

      const result = await appointmentService.hasSchedulingConflict(
        1,
        new Date('2024-01-15T10:00:00'),
        new Date('2024-01-15T11:00:00')
      );

      expect(result).toBe(true);
    });

    it('should return false if no conflict exists', async () => {
      mockPrisma.appointment.findFirst.mockResolvedValue(null);

      const result = await appointmentService.hasSchedulingConflict(
        1,
        new Date('2024-01-15T10:00:00'),
        new Date('2024-01-15T11:00:00')
      );

      expect(result).toBe(false);
    });
  });

  describe('getUpcomingAppointments', () => {
    it('should get upcoming appointments for therapist', async () => {
      const mockAppointments = [
        {
          id: 1,
          therapistId: 1,
          clientId: 2,
          startTime: new Date(Date.now() + 86400000),
          endTime: new Date(Date.now() + 90000000),
          type: 'individual',
          status: 'scheduled',
          organizationId: null,
          notes: null,
          videoRoomUrl: null,
          videoRoomId: null,
          cancelledAt: null,
          cancelledBy: null,
          cancellationReason: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockPrisma.appointment.findMany.mockResolvedValue(mockAppointments);

      const result = await appointmentService.getUpcomingAppointments(1);

      expect(result).toHaveLength(1);
      expect(result[0].status).toBe('scheduled');
    });
  });

  describe('deleteAppointment', () => {
    it('should delete appointment', async () => {
      const mockAppointment = {
        id: 1,
        therapistId: 1,
        clientId: 2,
        startTime: new Date('2024-01-15T10:00:00'),
        endTime: new Date('2024-01-15T11:00:00'),
        type: 'individual',
        status: 'scheduled',
        organizationId: null,
        notes: null,
        videoRoomUrl: null,
        videoRoomId: null,
        cancelledAt: null,
        cancelledBy: null,
        cancellationReason: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.appointment.delete.mockResolvedValue(mockAppointment);

      const result = await appointmentService.deleteAppointment(1);

      expect(result.id).toBe(1);
      expect(mockPrisma.appointment.delete).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });
  });
});
