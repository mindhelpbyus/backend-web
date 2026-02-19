
const { PrismaClient } = require('@prisma/client');
const axios = require('axios');

const prisma = new PrismaClient();
const API_URL = 'http://localhost:3000/appointments';

async function main() {
    try {
        console.log('Finding a therapist and a client...');
        const therapist = await prisma.user.findFirst({ where: { role: 'therapist' } });
        const client = await prisma.user.findFirst({ where: { role: 'client' } });

        if (!therapist || !client) {
            console.error('Error: Could not find both a therapist and a client. Please ensure users exist in the database.');
            return;
        }

        console.log(`Using Therapist ID: ${therapist.id}, Client ID: ${client.id}`);

        // Generate random hour to avoid conflicts
        const startTime = new Date();
        startTime.setDate(startTime.getDate() + 1); // Tomorrow
        const randomHour = Math.floor(Math.random() * (17 - 9 + 1) + 9);
        startTime.setHours(randomHour, 0, 0, 0);

        const endTime = new Date(startTime);
        endTime.setHours(randomHour + 1, 0, 0, 0);

        // 1. Create Appointment
        console.log('\n--- 1. Testing Create Appointment ---');
        const createPayload = {
            therapistId: therapist.id.toString(),
            clientId: client.id.toString(),
            startTime: startTime.toISOString(),
            endTime: endTime.toISOString(),
            type: 'individual',
            notes: 'Initial consultation',
        };

        console.log('Sending Create Request:', JSON.stringify(createPayload, null, 2));
        const createRes = await axios.post(API_URL, createPayload);
        console.log('Create Response:', createRes.status, createRes.data);

        // Correctly accessing appointmentId from response structure
        const appointmentId = createRes.data.data.appointmentId;
        if (!appointmentId) throw new Error('Failed to create appointment');

        // 2. Get All Appointments
        console.log('\n--- 2. Testing Get All Appointments ---');
        const getAllRes = await axios.get(API_URL);
        console.log('Get All Response Status:', getAllRes.status);
        console.log('Number of appointments:', getAllRes.data.data.appointments ? getAllRes.data.data.appointments.length : 0);

        // 3. Get Appointment Detail
        console.log(`\n--- 3. Testing Get Appointment Detail (${appointmentId}) ---`);
        const getDetailRes = await axios.get(`${API_URL}/${appointmentId}`);
        console.log('Get Detail Response:', getDetailRes.status, getDetailRes.data);

        // 4. Update Appointment
        console.log(`\n--- 4. Testing Update Appointment (${appointmentId}) ---`);
        const updatePayload = {
            notes: 'Updated notes for consultation',
            status: 'confirmed'
        };
        console.log('Sending Update Request:', updatePayload);
        const updateRes = await axios.put(`${API_URL}/${appointmentId}`, updatePayload);
        console.log('Update Response:', updateRes.status, updateRes.data);

        // 5. Delete Appointment (Cancel by Therapist) - NEW TEST CASE
        console.log(`\n--- 5. Testing Delete/Cancel Appointment (${appointmentId}) by Therapist ---`);
        try {
            const deleteRes = await axios.delete(`${API_URL}/${appointmentId}?therapistId=${therapist.id}`, {
                data: { cancellationReason: 'Therapist requested cancellation' }
            });
            console.log('Delete Response:', deleteRes.status, deleteRes.data);
        } catch (error) {
            console.error('Delete Failed:', error.response ? error.response.data : error.message);
        }

    } catch (error) {
        if (error.response) {
            console.error('API Error:', error.response.status, JSON.stringify(error.response.data, null, 2));
        } else {
            console.error('Error:', error.message);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main();
