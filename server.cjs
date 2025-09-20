require('dotenv').config(); // Load environment variables from .env file
const express = require('express');
const cors = require('cors');
const twilio = require('twilio'); // npm install twilio

const app = express();

app.use(cors());
app.use(express.json());

// Twilio configuration (optional - set these environment variables)
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_PHONE_NUMBER = process.env.TWILIO_PHONE_NUMBER; // Get the 'from' number
const USE_REAL_SMS = TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN && TWILIO_PHONE_NUMBER;

let twilioClient;
if (USE_REAL_SMS) {
  twilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
}

app.post('/api/send-sms', async (req, res) => {
  const { to, message } = req.body;
  
  // Validate inputs
  if (!to || !message) {
    return res.status(400).json({ 
      success: false, 
      error: 'Phone number and message are required' 
    });
  }

  // Clean and format phone number for India
  const cleanPhone = to.replace(/\D/g, '');
  let formattedPhone;
  
  if (cleanPhone.startsWith('91') && cleanPhone.length === 12) {
    formattedPhone = '+' + cleanPhone;
  } else if (cleanPhone.length === 10) {
    formattedPhone = '+91' + cleanPhone;
  } else {
    return res.status(400).json({ 
      success: false, 
      error: 'Invalid phone number format. Expected 10 digits (e.g., 7517406615) or 12 digits with country code (e.g., 917517406615)' 
    });
  }
  
  console.log('📱 SMS Request:');
  console.log('To (original):', to);
  console.log('To (formatted):', formattedPhone);
  console.log('Message:', message);
  console.log('---');
  
  if (USE_REAL_SMS) {
    try {
      // Send real SMS using Twilio
      const smsMessage = await twilioClient.messages.create({
        body: message,
        from: TWILIO_PHONE_NUMBER,
        to: formattedPhone, // Use formatted phone number
      });
      
      console.log('✅ Real SMS sent. SID:', smsMessage.sid);
      res.json({
        success: true,
        messageId: smsMessage.sid,
        to: formattedPhone,
        status: 'sent'
      });
    } catch (error) {
      console.error('❌ Twilio SMS Error:', error);
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  } else {
    // Mock SMS service for development
    console.log('🧪 Mock SMS sent successfully');
    res.json({
      success: true,
      messageId: 'mock_' + Date.now(),
      to: formattedPhone,
      status: 'sent'
    });
  }
});

// Add a new endpoint to test failed SMS sending
app.post('/api/send-sms-fail', (req, res) => {
  const { to, message } = req.body;
  console.log('🔴 Mock SMS Failure Request:');
  console.log('To:', to);
  console.log('Message:', message);
  console.log('---');
  
  // Simulate a server error
  res.status(500).json({
    success: false,
    error: 'Mock SMS service failed as requested for testing.'
  });
});

const PORT = 3001;
app.listen(PORT, () => {
  console.log(`🚀 SMS API Server running on http://localhost:${PORT}`);
  if (USE_REAL_SMS) {
    console.log('📱 Using Twilio for real SMS sending');
  } else {
    console.log('🧪 Using mock SMS service. For real SMS, set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER in your .env file.');
  }
});