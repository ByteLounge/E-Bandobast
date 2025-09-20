import express from 'express';
import twilio from 'twilio';
import cors from 'cors';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const app = express();
app.use(express.json());
app.use(cors({
  origin: true, // Allow all origins for development
  credentials: true
}));

// Twilio configuration
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const from = process.env.TWILIO_PHONE_NUMBER;

// Validate Twilio configuration
if (!accountSid || !authToken || !from) {
  console.error('⚠️  Missing Twilio configuration. Please set:');
  console.error('   TWILIO_ACCOUNT_SID');
  console.error('   TWILIO_AUTH_TOKEN');
  console.error('   TWILIO_PHONE_NUMBER');
  console.error('🚨 Exiting: Twilio environment variables are not set.');
  // Exit if Twilio is not configured, as we are not supporting mock mode anymore.
  process.exit(1);
}

const client = twilio(accountSid, authToken);

app.post('/api/send-sms', async (req, res) => {
  try {
    const { to, message } = req.body;
    
    // Validate inputs
    if (!to || !message) {
      return res.status(400).json({ error: 'Phone number and message are required' });
    }

    // Clean and format phone number for India
    const cleanPhone = to.replace(/\D/g, '');
    let formattedPhone;
    
    if (cleanPhone.startsWith('91') && cleanPhone.length === 12) {
      formattedPhone = '+' + cleanPhone;
    } else if (cleanPhone.length === 10) {
      formattedPhone = '+91' + cleanPhone;
    } else {
      return res.status(400).json({ error: 'Invalid phone number format' });
    }

    // Send real SMS via Twilio
    console.log('📱 Sending SMS to:', formattedPhone);
    const messageResponse = await client.messages.create({
      body: message,
      from,
      to: formattedPhone,
    });

    console.log('✅ SMS sent successfully:', messageResponse.sid);
    res.json({ 
      success: true, 
      messageSid: messageResponse.sid,
      to: formattedPhone,
      status: messageResponse.status
    });

  } catch (error) {
    console.error('❌ Error sending SMS:', error);
    res.status(500).json({ 
      error: 'Failed to send SMS', 
      details: error.message 
    });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok',
    twilio: 'configured', // Hardcoded to 'configured' as we exit if not.
    timestamp: new Date().toISOString()
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 SMS service running on port ${PORT}`);
  console.log('📱 Twilio SMS service is ACTIVE');
});

export default app;