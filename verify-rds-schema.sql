-- Verification script to check RDS schema matches local PostgreSQL
-- This script will show which columns exist in each table

-- Check Organization table
SELECT 'Organization' as table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'Organization' 
ORDER BY ordinal_position;

-- Check User table
SELECT 'User' as table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'User' 
ORDER BY ordinal_position;

-- Check TherapistProfile table
SELECT 'TherapistProfile' as table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'TherapistProfile' 
ORDER BY ordinal_position;

-- Check ClientProfile table
SELECT 'ClientProfile' as table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'ClientProfile' 
ORDER BY ordinal_position;

-- Check Appointment table
SELECT 'Appointment' as table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'Appointment' 
ORDER BY ordinal_position;

-- Check ClinicalNote table
SELECT 'ClinicalNote' as table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'ClinicalNote' 
ORDER BY ordinal_position;

-- Check Review table
SELECT 'Review' as table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'Review' 
ORDER BY ordinal_position;
