-- Seed script for creating client 18 and appointments
-- Run this against the RDS database

-- First, create client 18 if it doesn't exist
INSERT INTO "User" (id, email, first_name, last_name, role, gender, is_active, created_at, updated_at)
VALUES (
  18,
  'client18@example.com',
  'Test',
  'Client',
  'client',
  'female',
  true,
  NOW(),
  NOW()
)
ON CONFLICT (id) DO NOTHING;

-- Create client profile for client 18
INSERT INTO "ClientProfile" (user_id, emergency_contact_name, emergency_contact_phone, created_at, updated_at)
VALUES (
  18,
  'Emergency Contact',
  '+1234567890',
  NOW(),
  NOW()
)
ON CONFLICT (user_id) DO NOTHING;

-- Create appointments for client 18 with therapist 1 (Dr. John Smith)
-- Appointment 1: Upcoming confirmed appointment
INSERT INTO "Appointment" (
  client_id,
  therapist_id,
  start_time,
  end_time,
  type,
  status,
  consulting_reason,
  session_fees,
  payment_transaction_id,
  created_at,
  updated_at
)
VALUES (
  18,
  1,
  NOW() + INTERVAL '2 days',
  NOW() + INTERVAL '2 days' + INTERVAL '60 minutes',
  'video',
  'confirmed',
  'Anxiety management session',
  150.00,
  'txn_upcoming_001',
  NOW(),
  NOW()
);

-- Appointment 2: Another upcoming confirmed appointment
INSERT INTO "Appointment" (
  client_id,
  therapist_id,
  start_time,
  end_time,
  type,
  status,
  consulting_reason,
  session_fees,
  payment_transaction_id,
  created_at,
  updated_at
)
VALUES (
  18,
  2,
  NOW() + INTERVAL '5 days',
  NOW() + INTERVAL '5 days' + INTERVAL '45 minutes',
  'video',
  'confirmed',
  'Depression counseling',
  150.00,
  'txn_upcoming_002',
  NOW(),
  NOW()
);

-- Appointment 3: Past completed appointment
INSERT INTO "Appointment" (
  client_id,
  therapist_id,
  start_time,
  end_time,
  type,
  status,
  consulting_reason,
  session_fees,
  payment_transaction_id,
  created_at,
  updated_at
)
VALUES (
  18,
  1,
  NOW() - INTERVAL '7 days',
  NOW() - INTERVAL '7 days' + INTERVAL '60 minutes',
  'video',
  'completed',
  'Initial consultation',
  150.00,
  'txn_past_001',
  NOW() - INTERVAL '7 days',
  NOW() - INTERVAL '7 days'
);

-- Appointment 4: Past completed appointment
INSERT INTO "Appointment" (
  client_id,
  therapist_id,
  start_time,
  end_time,
  type,
  status,
  consulting_reason,
  session_fees,
  payment_transaction_id,
  created_at,
  updated_at
)
VALUES (
  18,
  2,
  NOW() - INTERVAL '14 days',
  NOW() - INTERVAL '14 days' + INTERVAL '60 minutes',
  'video',
  'completed',
  'Follow-up session',
  150.00,
  'txn_past_002',
  NOW() - INTERVAL '14 days',
  NOW() - INTERVAL '14 days'
);

-- Appointment 5: Cancelled appointment
INSERT INTO "Appointment" (
  client_id,
  therapist_id,
  start_time,
  end_time,
  type,
  status,
  consulting_reason,
  cancellation_reason,
  session_fees,
  payment_transaction_id,
  refund_transaction_id,
  created_at,
  updated_at
)
VALUES (
  18,
  1,
  NOW() - INTERVAL '3 days',
  NOW() - INTERVAL '3 days' + INTERVAL '60 minutes',
  'video',
  'cancelled',
  'Stress management',
  'Client requested cancellation',
  150.00,
  'txn_cancelled_001',
  'refund_001',
  NOW() - INTERVAL '4 days',
  NOW() - INTERVAL '3 days'
);

-- Appointment 6: Pending appointment (not yet confirmed)
INSERT INTO "Appointment" (
  client_id,
  therapist_id,
  start_time,
  end_time,
  type,
  status,
  consulting_reason,
  session_fees,
  created_at,
  updated_at
)
VALUES (
  18,
  2,
  NOW() + INTERVAL '10 days',
  NOW() + INTERVAL '10 days' + INTERVAL '60 minutes',
  'video',
  'pending',
  'Therapy session',
  150.00,
  NOW(),
  NOW()
);

-- Display summary
SELECT 
  'Client 18 and appointments created successfully' as message,
  COUNT(*) as appointment_count
FROM "Appointment"
WHERE client_id = 18;
