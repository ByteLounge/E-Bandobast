# Goa Police Hackathon - SMS & GPS Setup Guide

## 🚀 Real Twilio SMS Setup

### Step 1: Get Twilio Credentials

1. Sign up at [Twilio Console](https://console.twilio.com/)
2. Create a new project
3. Get your credentials:
   - Account SID
   - Auth Token
   - Phone Number (you'll need to purchase one)

### Step 2: Configure Environment Variables

Update your `.env` file with your real Twilio credentials:

```bash
# Replace these with your actual Twilio credentials
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1234567890  # Your Twilio phone number

# Optional: Your admin phone number for alerts
ADMIN_PHONE_NUMBER=+919876543210  # Your phone number for testing
```

### Step 3: Test SMS Functionality

Run the test script to verify SMS is working:

```bash
npm run test:sms
```

### Step 4: Start the Application

```bash
# Start both frontend and SMS service
npm run dev:all

# Or start them separately:
npm run dev        # Frontend
npm run dev:sms    # SMS service
```

## 📱 GPS Geofencing Features

### Real-time GPS Tracking

- Continuous location monitoring with high accuracy
- Automatic geofence violation detection
- Real-time position updates in Firebase

### SMS Alerts

- Immediate SMS to supervisor when officer leaves geofence
- Alert includes precise GPS coordinates, accuracy, and timestamp
- Fallback to admin phone if supervisor not available

### Enhanced Features

- GPS status indicator (Active/Searching/Inactive)
- Location accuracy display
- Geofence history tracking
- Automatic retry on GPS timeout

## 🔧 Troubleshooting

### SMS Issues

- Check Twilio credentials in `.env`
- Verify phone numbers are in correct format (+91xxxxxxxxxx)
- Check console logs for detailed error messages

### GPS Issues

- Ensure location permissions are granted
- Use HTTPS for production (required for GPS)
- Fallback to manual location if GPS fails

### Testing

- Use manual location mode for initial testing
- Test geofence alerts by moving outside the designated area
- Monitor console logs for debugging information

## 📋 Required Environment Variables

```bash
# Firebase (already configured)
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_MEASUREMENT_ID=...

# Google Maps (already configured)
VITE_GOOGLE_MAPS_API_KEY=...

# Twilio (configure these)
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1234567890

# Optional
ADMIN_PHONE_NUMBER=+919876543210
NODE_ENV=production
```
