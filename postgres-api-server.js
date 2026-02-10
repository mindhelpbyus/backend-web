#!/usr/bin/env node

/**
 * Postgres-based Doctor API Server
 * Provides REST API endpoints for doctor management using Postgres and Prisma
 */

const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const app = express();
const prisma = new PrismaClient();
const PORT = process.env.API_PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// Health check endpoint
app.get('/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'healthy',
      database: 'postgres',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      error: error.message
    });
  }
});

// Create doctor (therapist)
app.post('/doctors/basic', async (req, res) => {
  try {
    const { firstName, lastName, email, role = 'therapist' } = req.body;

    if (!firstName || !lastName || !email) {
      return res.status(400).json({
        error: 'Missing required fields: firstName, lastName, email'
      });
    }

    const doctor = await prisma.user.create({
      data: {
        firstName,
        lastName,
        email,
        role
      }
    });

    res.status(201).json({
      success: true,
      data: doctor,
      message: 'Doctor created successfully'
    });
  } catch (error) {
    console.error('Error creating doctor:', error);
    res.status(500).json({
      error: error.message || 'Failed to create doctor'
    });
  }
});

// Get all doctors
app.get('/doctors/basic', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = parseInt(req.query.offset) || 0;

    const doctors = await prisma.user.findMany({
      where: { role: 'therapist' },
      take: limit,
      skip: offset,
      orderBy: { createdAt: 'desc' }
    });

    const total = await prisma.user.count({
      where: { role: 'therapist' }
    });

    res.json({
      success: true,
      data: doctors,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + limit < total
      }
    });
  } catch (error) {
    console.error('Error fetching doctors:', error);
    res.status(500).json({
      error: error.message || 'Failed to fetch doctors'
    });
  }
});

// Get doctor by ID
app.get('/doctors/basic/:doctorId', async (req, res) => {
  try {
    const { doctorId } = req.params;

    const doctor = await prisma.user.findUnique({
      where: { id: parseInt(doctorId) }
    });

    if (!doctor) {
      return res.status(404).json({
        error: 'Doctor not found'
      });
    }

    res.json({
      success: true,
      data: doctor
    });
  } catch (error) {
    console.error('Error fetching doctor:', error);
    res.status(500).json({
      error: error.message || 'Failed to fetch doctor'
    });
  }
});

// Update doctor
app.put('/doctors/basic/:doctorId', async (req, res) => {
  try {
    const { doctorId } = req.params;
    const { firstName, lastName, email } = req.body;

    const doctor = await prisma.user.update({
      where: { id: parseInt(doctorId) },
      data: {
        ...(firstName && { firstName }),
        ...(lastName && { lastName }),
        ...(email && { email })
      }
    });

    res.json({
      success: true,
      data: doctor,
      message: 'Doctor updated successfully'
    });
  } catch (error) {
    console.error('Error updating doctor:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({
        error: 'Doctor not found'
      });
    }
    res.status(500).json({
      error: error.message || 'Failed to update doctor'
    });
  }
});

// Delete doctor
app.delete('/doctors/basic/:doctorId', async (req, res) => {
  try {
    const { doctorId } = req.params;

    await prisma.user.delete({
      where: { id: parseInt(doctorId) }
    });

    res.json({
      success: true,
      message: 'Doctor deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting doctor:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({
        error: 'Doctor not found'
      });
    }
    res.status(500).json({
      error: error.message || 'Failed to delete doctor'
    });
  }
});

// Get doctor profile (with therapist profile details)
app.get('/doctors/basic/:doctorId/profile', async (req, res) => {
  try {
    const { doctorId } = req.params;

    const doctor = await prisma.user.findUnique({
      where: { id: parseInt(doctorId) },
      include: {
        therapistProfile: true
      }
    });

    if (!doctor) {
      return res.status(404).json({
        error: 'Doctor not found'
      });
    }

    res.json({
      success: true,
      data: doctor
    });
  } catch (error) {
    console.error('Error fetching doctor profile:', error);
    res.status(500).json({
      error: error.message || 'Failed to fetch doctor profile'
    });
  }
});

// Create doctor profile
app.post('/doctors/:doctorId/profile', async (req, res) => {
  try {
    const { doctorId } = req.params;
    const { bio, specialties } = req.body;

    const doctor = await prisma.user.findUnique({
      where: { id: parseInt(doctorId) }
    });

    if (!doctor) {
      return res.status(404).json({
        error: 'Doctor not found'
      });
    }

    const profile = await prisma.therapistProfile.create({
      data: {
        userId: parseInt(doctorId),
        bio: bio || '',
        specialties: specialties || []
      }
    });

    res.status(201).json({
      success: true,
      data: profile,
      message: 'Profile created successfully'
    });
  } catch (error) {
    console.error('Error creating profile:', error);
    res.status(500).json({
      error: error.message || 'Failed to create profile'
    });
  }
});

// Get doctor profile
app.get('/doctors/:doctorId/profile', async (req, res) => {
  try {
    const { doctorId } = req.params;

    const doctor = await prisma.user.findUnique({
      where: { id: parseInt(doctorId) },
      include: {
        therapistProfile: true
      }
    });

    if (!doctor) {
      return res.status(404).json({
        error: 'Doctor not found'
      });
    }

    res.json({
      success: true,
      data: doctor
    });
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({
      error: error.message || 'Failed to fetch profile'
    });
  }
});

// Update doctor profile
app.put('/doctors/:doctorId/profile', async (req, res) => {
  try {
    const { doctorId } = req.params;
    const { bio, specialties } = req.body;

    const profile = await prisma.therapistProfile.update({
      where: { userId: parseInt(doctorId) },
      data: {
        ...(bio !== undefined && { bio }),
        ...(specialties && { specialties })
      }
    });

    res.json({
      success: true,
      data: profile,
      message: 'Profile updated successfully'
    });
  } catch (error) {
    console.error('Error updating profile:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({
        error: 'Profile not found'
      });
    }
    res.status(500).json({
      error: error.message || 'Failed to update profile'
    });
  }
});

// Get doctor reviews
app.get('/doctors/:doctorId/profile/reviews', async (req, res) => {
  try {
    const { doctorId } = req.params;

    // Get clinical notes for this therapist as a proxy for reviews
    const notes = await prisma.clinicalNote.findMany({
      where: { therapistId: parseInt(doctorId) },
      orderBy: { createdAt: 'desc' },
      take: 20
    });

    res.json({
      success: true,
      data: notes,
      count: notes.length,
      message: 'Clinical notes retrieved (used as reviews)'
    });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    res.status(500).json({
      error: error.message || 'Failed to fetch reviews'
    });
  }
});

// Add doctor review
app.post('/doctors/:doctorId/profile/reviews', async (req, res) => {
  try {
    const { doctorId } = req.params;
    const { rating, comment, patientId } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({
        error: 'Rating must be between 1 and 5'
      });
    }

    // Create a clinical note as a review
    const note = await prisma.clinicalNote.create({
      data: {
        therapistId: parseInt(doctorId),
        clientId: patientId ? parseInt(patientId) : null,
        noteType: 'progress_note',
        subjective: comment || '',
        isSigned: false
      }
    });

    res.status(201).json({
      success: true,
      data: note,
      message: 'Review added successfully'
    });
  } catch (error) {
    console.error('Error adding review:', error);
    res.status(500).json({
      error: error.message || 'Failed to add review'
    });
  }
});

// ============================================
// THERAPIST ENDPOINTS (Aliases for /doctors)
// ============================================

// Create therapist
app.post('/therapists', async (req, res) => {
  try {
    const { firstName, lastName, email, role = 'therapist' } = req.body;

    if (!firstName || !lastName || !email) {
      return res.status(400).json({
        error: 'Missing required fields: firstName, lastName, email'
      });
    }

    const therapist = await prisma.user.create({
      data: {
        firstName,
        lastName,
        email,
        role
      }
    });

    res.status(201).json({
      success: true,
      data: therapist,
      message: 'Therapist created successfully'
    });
  } catch (error) {
    console.error('Error creating therapist:', error);
    res.status(500).json({
      error: error.message || 'Failed to create therapist'
    });
  }
});

// Get all therapists
app.get('/therapists', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = parseInt(req.query.offset) || 0;

    const therapists = await prisma.user.findMany({
      where: { role: 'therapist' },
      take: limit,
      skip: offset,
      orderBy: { createdAt: 'desc' }
    });

    const total = await prisma.user.count({
      where: { role: 'therapist' }
    });

    res.json({
      success: true,
      data: therapists,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + limit < total
      }
    });
  } catch (error) {
    console.error('Error fetching therapists:', error);
    res.status(500).json({
      error: error.message || 'Failed to fetch therapists'
    });
  }
});

// Get therapist by ID
app.get('/therapists/:therapistId', async (req, res) => {
  try {
    const { therapistId } = req.params;

    const therapist = await prisma.user.findUnique({
      where: { id: parseInt(therapistId) }
    });

    if (!therapist) {
      return res.status(404).json({
        error: 'Therapist not found'
      });
    }

    res.json({
      success: true,
      data: therapist
    });
  } catch (error) {
    console.error('Error fetching therapist:', error);
    res.status(500).json({
      error: error.message || 'Failed to fetch therapist'
    });
  }
});

// Update therapist
app.put('/therapists/:therapistId', async (req, res) => {
  try {
    const { therapistId } = req.params;
    const { firstName, lastName, email } = req.body;

    const therapist = await prisma.user.update({
      where: { id: parseInt(therapistId) },
      data: {
        ...(firstName && { firstName }),
        ...(lastName && { lastName }),
        ...(email && { email })
      }
    });

    res.json({
      success: true,
      data: therapist,
      message: 'Therapist updated successfully'
    });
  } catch (error) {
    console.error('Error updating therapist:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({
        error: 'Therapist not found'
      });
    }
    res.status(500).json({
      error: error.message || 'Failed to update therapist'
    });
  }
});

// Delete therapist
app.delete('/therapists/:therapistId', async (req, res) => {
  try {
    const { therapistId } = req.params;

    await prisma.user.delete({
      where: { id: parseInt(therapistId) }
    });

    res.json({
      success: true,
      message: 'Therapist deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting therapist:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({
        error: 'Therapist not found'
      });
    }
    res.status(500).json({
      error: error.message || 'Failed to delete therapist'
    });
  }
});

// Get therapist profile
app.get('/therapists/:therapistId/profile', async (req, res) => {
  try {
    const { therapistId } = req.params;

    const therapist = await prisma.user.findUnique({
      where: { id: parseInt(therapistId) },
      include: {
        therapistProfile: true
      }
    });

    if (!therapist) {
      return res.status(404).json({
        error: 'Therapist not found'
      });
    }

    res.json({
      success: true,
      data: therapist
    });
  } catch (error) {
    console.error('Error fetching therapist profile:', error);
    res.status(500).json({
      error: error.message || 'Failed to fetch therapist profile'
    });
  }
});

// Create therapist profile
app.post('/therapists/:therapistId/profile', async (req, res) => {
  try {
    const { therapistId } = req.params;
    const { bio, specialties } = req.body;

    const therapist = await prisma.user.findUnique({
      where: { id: parseInt(therapistId) }
    });

    if (!therapist) {
      return res.status(404).json({
        error: 'Therapist not found'
      });
    }

    const profile = await prisma.therapistProfile.create({
      data: {
        userId: parseInt(therapistId),
        bio: bio || '',
        specialties: specialties || []
      }
    });

    res.status(201).json({
      success: true,
      data: profile,
      message: 'Profile created successfully'
    });
  } catch (error) {
    console.error('Error creating profile:', error);
    res.status(500).json({
      error: error.message || 'Failed to create profile'
    });
  }
});

// Update therapist profile
app.put('/therapists/:therapistId/profile', async (req, res) => {
  try {
    const { therapistId } = req.params;
    const { bio, specialties } = req.body;

    const profile = await prisma.therapistProfile.update({
      where: { userId: parseInt(therapistId) },
      data: {
        ...(bio !== undefined && { bio }),
        ...(specialties && { specialties })
      }
    });

    res.json({
      success: true,
      data: profile,
      message: 'Profile updated successfully'
    });
  } catch (error) {
    console.error('Error updating profile:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({
        error: 'Profile not found'
      });
    }
    res.status(500).json({
      error: error.message || 'Failed to update profile'
    });
  }
});

// Search doctors
app.get('/doctors/search', async (req, res) => {
  try {
    const { name, specialty, location, minRating, limit = 20 } = req.query;
    const take = Math.min(parseInt(limit) || 20, 100);

    const where = {
      role: 'therapist'
    };

    if (name) {
      where.OR = [
        { firstName: { contains: name, mode: 'insensitive' } },
        { lastName: { contains: name, mode: 'insensitive' } }
      ];
    }

    const doctors = await prisma.user.findMany({
      where,
      take,
      include: {
        therapistProfile: true,
        appointmentsAsTherapist: true
      },
      orderBy: { createdAt: 'desc' }
    });

    // Filter by specialty if provided
    let filtered = doctors;
    if (specialty) {
      filtered = filtered.filter(d => 
        d.therapistProfile?.clinicalSpecialties?.some(s => 
          s.toLowerCase().includes(specialty.toLowerCase())
        )
      );
    }

    res.json({
      success: true,
      data: filtered,
      count: filtered.length
    });
  } catch (error) {
    console.error('Error searching doctors:', error);
    res.status(500).json({
      error: error.message || 'Failed to search doctors'
    });
  }
});

// Get aggregated doctor profile
app.get('/doctors/aggregated/:doctorId', async (req, res) => {
  try {
    const { doctorId } = req.params;

    const doctor = await prisma.user.findUnique({
      where: { id: parseInt(doctorId) },
      include: {
        therapistProfile: true,
        appointmentsAsTherapist: true,
        clinicalNotes: true
      }
    });

    if (!doctor) {
      return res.status(404).json({
        error: 'Doctor not found'
      });
    }

    res.json({
      success: true,
      data: {
        ...doctor,
        aggregated: {
          totalAppointments: doctor.appointmentsAsTherapist.length,
          totalClinicalNotes: doctor.clinicalNotes.length,
          acceptingNewClients: doctor.therapistProfile?.acceptingNewClients || false
        }
      }
    });
  } catch (error) {
    console.error('Error fetching aggregated profile:', error);
    res.status(500).json({
      error: error.message || 'Failed to fetch aggregated profile'
    });
  }
});

// Batch aggregation
app.post('/doctors/aggregated/batch', async (req, res) => {
  try {
    const { doctorIds } = req.body;

    if (!Array.isArray(doctorIds) || doctorIds.length === 0) {
      return res.status(400).json({
        error: 'doctorIds must be a non-empty array'
      });
    }

    const doctors = await prisma.user.findMany({
      where: {
        id: { in: doctorIds.map(id => parseInt(id)) }
      },
      include: {
        therapistProfile: true,
        appointmentsAsTherapist: true,
        clinicalNotes: true
      }
    });

    const aggregated = doctors.map(doctor => ({
      ...doctor,
      aggregated: {
        totalAppointments: doctor.appointmentsAsTherapist.length,
        totalClinicalNotes: doctor.clinicalNotes.length,
        acceptingNewClients: doctor.therapistProfile?.acceptingNewClients || false
      }
    }));

    res.json({
      success: true,
      data: aggregated,
      count: aggregated.length
    });
  } catch (error) {
    console.error('Error batch aggregation:', error);
    res.status(500).json({
      error: error.message || 'Failed to batch aggregate'
    });
  }
});

// Create appointment
app.post('/appointments', async (req, res) => {
  try {
    const { doctorId, patientId, startTime, endTime, type = 'individual', notes } = req.body;

    if (!doctorId || !startTime || !endTime) {
      return res.status(400).json({
        error: 'Missing required fields: doctorId, startTime, endTime'
      });
    }

    const appointment = await prisma.appointment.create({
      data: {
        therapistId: parseInt(doctorId),
        clientId: patientId ? parseInt(patientId) : null,
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        type,
        status: 'scheduled',
        notes: notes || ''
      }
    });

    res.status(201).json({
      success: true,
      data: appointment,
      message: 'Appointment created successfully'
    });
  } catch (error) {
    console.error('Error creating appointment:', error);
    res.status(500).json({
      error: error.message || 'Failed to create appointment'
    });
  }
});

// Get appointments
app.get('/appointments', async (req, res) => {
  try {
    const { status, doctorId, patientId, limit = 20 } = req.query;
    const take = Math.min(parseInt(limit) || 20, 100);

    const where = {};
    if (status) where.status = status;
    if (doctorId) where.therapistId = parseInt(doctorId);
    if (patientId) where.clientId = parseInt(patientId);

    const appointments = await prisma.appointment.findMany({
      where,
      take,
      orderBy: { startTime: 'desc' }
    });

    res.json({
      success: true,
      data: appointments,
      count: appointments.length
    });
  } catch (error) {
    console.error('Error fetching appointments:', error);
    res.status(500).json({
      error: error.message || 'Failed to fetch appointments'
    });
  }
});

// Get appointment by ID
app.get('/appointments/:appointmentId', async (req, res) => {
  try {
    const { appointmentId } = req.params;

    const appointment = await prisma.appointment.findUnique({
      where: { id: parseInt(appointmentId) }
    });

    if (!appointment) {
      return res.status(404).json({
        error: 'Appointment not found'
      });
    }

    res.json({
      success: true,
      data: appointment
    });
  } catch (error) {
    console.error('Error fetching appointment:', error);
    res.status(500).json({
      error: error.message || 'Failed to fetch appointment'
    });
  }
});

// Update appointment
app.put('/appointments/:appointmentId', async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { status, notes } = req.body;

    const updateData = {};
    if (status) updateData.status = status;
    if (notes !== undefined) updateData.notes = notes;

    const appointment = await prisma.appointment.update({
      where: { id: parseInt(appointmentId) },
      data: updateData
    });

    res.json({
      success: true,
      data: appointment,
      message: 'Appointment updated successfully'
    });
  } catch (error) {
    console.error('Error updating appointment:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({
        error: 'Appointment not found'
      });
    }
    res.status(500).json({
      error: error.message || 'Failed to update appointment'
    });
  }
});

// Delete/Cancel appointment
app.delete('/appointments/:appointmentId', async (req, res) => {
  try {
    const { appointmentId } = req.params;

    await prisma.appointment.delete({
      where: { id: parseInt(appointmentId) }
    });

    res.json({
      success: true,
      message: 'Appointment cancelled successfully'
    });
  } catch (error) {
    console.error('Error cancelling appointment:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({
        error: 'Appointment not found'
      });
    }
    res.status(500).json({
      error: error.message || 'Failed to cancel appointment'
    });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: err.message
  });
});

// Start server
async function startServer() {
  try {
    // Test database connection
    await prisma.$queryRaw`SELECT 1`;
    console.log('✓ Database connection successful');

    app.listen(PORT, () => {
      console.log(`\n${'='.repeat(60)}`);
      console.log(`  Postgres-based Doctor API Server`);
      console.log(`${'='.repeat(60)}`);
      console.log(`\n  Server running on: http://localhost:${PORT}`);
      console.log(`  Database: PostgreSQL`);
      console.log(`  ORM: Prisma`);
      console.log(`\n  Available endpoints:`);
      console.log(`    POST   /doctors/basic              - Create doctor`);
      console.log(`    GET    /doctors/basic              - Get all doctors`);
      console.log(`    GET    /doctors/basic/:id          - Get doctor by ID`);
      console.log(`    PUT    /doctors/basic/:id          - Update doctor`);
      console.log(`    DELETE /doctors/basic/:id          - Delete doctor`);
      console.log(`    GET    /doctors/basic/:id/profile  - Get doctor profile`);
      console.log(`\n  Doctor Profile Endpoints:`);
      console.log(`    POST   /doctors/:id/profile        - Create profile`);
      console.log(`    GET    /doctors/:id/profile        - Get profile`);
      console.log(`    PUT    /doctors/:id/profile        - Update profile`);
      console.log(`    GET    /doctors/:id/profile/reviews - Get reviews`);
      console.log(`    POST   /doctors/:id/profile/reviews - Add review`);
      console.log(`\n  Search & Aggregation Endpoints:`);
      console.log(`    GET    /doctors/search             - Search doctors`);
      console.log(`    GET    /doctors/aggregated/:id     - Get aggregated profile`);
      console.log(`    POST   /doctors/aggregated/batch   - Batch aggregation`);
      console.log(`\n  Appointment Endpoints:`);
      console.log(`    POST   /appointments               - Create appointment`);
      console.log(`    GET    /appointments               - Get appointments`);
      console.log(`    GET    /appointments/:id           - Get appointment`);
      console.log(`    PUT    /appointments/:id           - Update appointment`);
      console.log(`    DELETE /appointments/:id           - Cancel appointment`);
      console.log(`\n  Health Endpoint:`);
      console.log(`    GET    /health                     - Health check`);
      console.log(`\n${'='.repeat(60)}\n`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nShutting down...');
  await prisma.$disconnect();
  process.exit(0);
});

startServer();
