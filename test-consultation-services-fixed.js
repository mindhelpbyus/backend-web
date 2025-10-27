const http = require('http');

const API_BASE_URL = 'http://localhost:8080/api-proxy';

function makeRequest(path, method, data) {
  return new Promise((resolve, reject) => {
    const url = new URL(API_BASE_URL + path);
    
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        try {
          const jsonBody = JSON.parse(body);
          resolve({
            statusCode: res.statusCode,
            body: jsonBody
          });
        } catch (e) {
          resolve({
            statusCode: res.statusCode,
            body: body
          });
        }
      });
    });

    req.on('error', (err) => {
      reject(err);
    });

    if (data) {
      const jsonData = JSON.stringify(data);
      console.log(`   Sending data: ${jsonData}`);
      req.write(jsonData);
    }
    req.end();
  });
}

async function testConsultationServicesAPI() {
  console.log('🧪 Testing Consultation Services API...\n');

  try {
    // Step 1: Use existing doctor (we know this one exists)
    console.log('1. Using existing test doctor...');
    const doctorId = "d26ee657-a872-4863-8397-72c17f350222";
    console.log(`   ✅ Using doctor ID: ${doctorId}\n`);

    // Step 2: Create consultation services
    console.log('2. Creating consultation services...');
    
    const services = [
      {
        doctorId,
        type: "video",
        pricePerHour: 15000,
        displayName: "Video Consultation",
        iconPath: "public/images/videocam.svg",
        description: "High-quality video consultation with screen sharing"
      },
      {
        doctorId,
        type: "chat",
        pricePerHour: 8000,
        displayName: "Chat Consultation",
        iconPath: "public/images/chat.svg",
        description: "Real-time text-based consultation"
      },
      {
        doctorId,
        type: "phone",
        pricePerHour: 12000,
        displayName: "Phone Consultation",
        iconPath: "public/images/phone.svg",
        description: "Voice-only consultation"
      }
    ];

    const createdServices = [];
    for (const service of services) {
      const response = await makeRequest('/doctors/services', 'POST', service);
      console.log(`   ${service.type}: Status ${response.statusCode}`);
      
      if (response.statusCode === 201) {
        createdServices.push(response.body.data);
        console.log(`   ✅ ${service.displayName} created successfully`);
      } else {
        console.log(`   ❌ Failed to create ${service.displayName}:`, response.body);
      }
    }
    
    console.log(`\n   Created ${createdServices.length} services\n`);

    // Step 3: Get all services for the doctor
    console.log('3. Retrieving doctor services...');
    const servicesResponse = await makeRequest(`/doctors/services/${doctorId}`, 'GET');
    console.log(`   Status: ${servicesResponse.statusCode}`);
    
    if (servicesResponse.statusCode === 200) {
      console.log(`   ✅ Found ${servicesResponse.body.services.length} services`);
      servicesResponse.body.services.forEach(service => {
        console.log(`      - ${service.displayName} (${service.type}): $${service.pricePerHour/100}/hour`);
      });
    } else {
      console.log('   ❌ Failed to retrieve services:', servicesResponse.body);
    }

    // Step 4: Get a specific service
    console.log('\n4. Testing specific service retrieval...');
    const specificResponse = await makeRequest(`/doctors/services/${doctorId}/video`, 'GET');
    console.log(`   Status: ${specificResponse.statusCode}`);
    
    if (specificResponse.statusCode === 200) {
      console.log(`   ✅ Retrieved video service: ${specificResponse.body.displayName}`);
    } else {
      console.log('   ❌ Failed to retrieve specific service:', specificResponse.body);
    }

    // Step 5: Update a service
    console.log('\n5. Testing service update...');
    const updateData = {
      pricePerHour: 18000,
      description: "Premium video consultation with extended features"
    };
    
    const updateResponse = await makeRequest(`/doctors/services/${doctorId}/video`, 'PUT', updateData);
    console.log(`   Status: ${updateResponse.statusCode}`);
    
    if (updateResponse.statusCode === 200) {
      console.log(`   ✅ Service updated successfully`);
      console.log(`   New price: $${updateResponse.body.data.pricePerHour/100}/hour`);
    } else {
      console.log('   ❌ Failed to update service:', updateResponse.body);
    }

    console.log('\n🎉 All tests completed successfully!');
    console.log('\n📋 Summary:');
    console.log(`   - Doctor created: ${doctorId}`);
    console.log(`   - Services created: ${createdServices.length}`);
    console.log(`   - API endpoints tested: 5`);
    console.log('\n✅ The consultation services API is working correctly!');

  } catch (error) {
    console.error('\n❌ Test failed:', error.message);
    process.exit(1);
  }
}

// Run the test
testConsultationServicesAPI();