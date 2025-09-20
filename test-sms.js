import fetch from 'node-fetch';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

async function testSMS() {
  console.log('🧪 Testing SMS Service...\n');

  // Check if Twilio is configured
  const hasTwilio = process.env.TWILIO_ACCOUNT_SID && 
                   process.env.TWILIO_AUTH_TOKEN && 
                   process.env.TWILIO_PHONE_NUMBER;

  if (!hasTwilio) {
    console.log('⚠️  Twilio not configured - will test in mock mode');
    console.log('   Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER in .env\n');
  } else {
    console.log('✅ Twilio credentials found');
    console.log(`📞 From: ${process.env.TWILIO_PHONE_NUMBER}\n`);
  }

  // Test phone number (replace with your number for real testing)
  const testPhoneNumber = process.env.ADMIN_PHONE_NUMBER || '+917517406615';
  
  const testMessage = `🚨 Test\n${process.env.TEST_SMS_LINK || 'http://localhost:5173'}`;

  try {
    console.log('📱 Sending test SMS...');
    console.log(`   To: ${testPhoneNumber}`);
    console.log(`   Message: ${testMessage}\n`);

    const response = await fetch('http://localhost:3001/api/send-sms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: testPhoneNumber,
        message: testMessage,
      }),
    });

    const result = await response.json();

    if (response.ok) {
      console.log('✅ SMS sent successfully!');
      console.log(`   Message ID: ${result.messageSid}`);
      console.log(`   Status: ${result.status || 'sent'}`);
      
      if (result.status === 'mock-sent') {
        console.log('\n📝 Note: This was sent in mock mode. Configure Twilio for real SMS.');
      } else {
        console.log(`\n📞 Check your phone (${testPhoneNumber}) for the test message!`);
      }
    } else {
      console.log('❌ SMS failed:');
      console.log(`   Error: ${result.error}`);
      console.log(`   Details: ${result.details || 'No additional details'}`);
    }

  } catch (error) {
    console.log('❌ Connection error:');
    console.log(`   ${error.message}`);
    console.log('\n💡 Make sure the SMS service is running: npm run dev:sms');
  }
}

// Test health endpoint
async function testHealth() {
  try {
    const response = await fetch('http://localhost:3001/api/health');
    const health = await response.json();
    
    console.log('\n🏥 Service Health Check:');
    console.log(`   Status: ${health.status}`);
    console.log(`   Twilio Mode: ${health.twilio}`);
    console.log(`   Timestamp: ${health.timestamp}`);
  } catch (error) {
    console.log('\n❌ Health check failed - SMS service may not be running');
  }
}

// Run tests
async function runTests() {
  console.log('='.repeat(60));
  console.log('  GOA POLICE PORTAL - SMS FUNCTIONALITY TEST');
  console.log('='.repeat(60));
  
  await testHealth();
  await testSMS();
  
  console.log('\n' + '='.repeat(60));
  console.log('📋 Next Steps:');
  console.log('1. If SMS failed, check that SMS service is running: npm run dev:sms');
  console.log('2. Configure real Twilio credentials in .env for production SMS');
  console.log('3. Test geofencing by deploying officers and moving outside areas');
  console.log('4. Monitor console logs for real-time GPS and SMS activity');
  console.log('='.repeat(60));
}

runTests().catch(console.error);