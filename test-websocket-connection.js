#!/usr/bin/env node

const WebSocket = require('ws');

// WebSocket endpoint
const WS_URL = 'wss://h6njdvq0q8.execute-api.us-east-1.amazonaws.com/prod';

console.log('🔌 Testing WebSocket connection to:', WS_URL);
console.log('⏳ Connecting...');

const ws = new WebSocket(WS_URL);

let connectionEstablished = false;
let testTimeout;

// Set a timeout for the test
testTimeout = setTimeout(() => {
    if (!connectionEstablished) {
        console.log('❌ Connection timeout after 10 seconds');
        process.exit(1);
    }
}, 10000);

ws.on('open', function open() {
    connectionEstablished = true;
    console.log('✅ WebSocket connection established successfully!');
    
    // Test startChat route
    console.log('📤 Sending startChat message...');
    ws.send(JSON.stringify({
        action: 'startChat'
    }));
});

ws.on('message', function message(data) {
    try {
        const response = JSON.parse(data.toString());
        console.log('📥 Received message:', JSON.stringify(response, null, 2));
        
        if (response.type === 'chatStarted') {
            console.log('🎉 Chat session started successfully!');
            console.log('📝 Session ID:', response.sessionId);
            
            // Test sending a message
            console.log('📤 Sending test message...');
            ws.send(JSON.stringify({
                action: 'sendMessage',
                sessionId: response.sessionId,
                message: 'Hello, I am feeling anxious today.'
            }));
        } else if (response.type === 'message') {
            console.log('🤖 Bot response:', response.message.message);
            console.log('✅ WebSocket chatbot is working correctly!');
            
            // Close connection after successful test
            setTimeout(() => {
                ws.close();
            }, 1000);
        } else if (response.type === 'error') {
            console.log('❌ Error from server:', response.message);
        }
    } catch (error) {
        console.log('📥 Raw message:', data.toString());
    }
});

ws.on('error', function error(err) {
    console.log('❌ WebSocket error:', err.message);
    if (err.code === 'ENOTFOUND') {
        console.log('🔍 DNS resolution failed - check the WebSocket URL');
    } else if (err.code === 'ECONNREFUSED') {
        console.log('🔍 Connection refused - WebSocket server may be down');
    } else if (err.code === 'ETIMEDOUT') {
        console.log('🔍 Connection timeout - network or server issues');
    }
    process.exit(1);
});

ws.on('close', function close(code, reason) {
    clearTimeout(testTimeout);
    console.log('🔌 WebSocket connection closed');
    console.log('📊 Close code:', code);
    if (reason) {
        console.log('📝 Close reason:', reason.toString());
    }
    
    if (connectionEstablished) {
        console.log('✅ WebSocket test completed successfully!');
        process.exit(0);
    } else {
        console.log('❌ Connection was closed before being established');
        process.exit(1);
    }
});

// Handle process termination
process.on('SIGINT', () => {
    console.log('\n🛑 Test interrupted by user');
    if (ws.readyState === WebSocket.OPEN) {
        ws.close();
    }
    process.exit(0);
});
