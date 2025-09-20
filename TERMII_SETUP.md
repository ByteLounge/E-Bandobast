# 📱 Termii SMS Setup Guide for Goa Police Portal

## 🚀 Why Termii?

- **Better for African/Asian markets** - More reliable delivery
- **Competitive pricing** - Lower cost than Twilio
- **No trial limitations** - No segment restrictions
- **Easy integration** - Simple REST API

## 🔧 Step 1: Create Termii Account

1. Go to [Termii Console](https://accounts.termii.com/)
2. Click **"Sign Up"** and create your account
3. Verify your email address
4. Complete account verification

## 💳 Step 2: Fund Your Account

1. Log into your Termii dashboard
2. Go to **"Wallet"** section
3. Add funds to your account
   - Minimum: ₦1,000 (about $2.50)
   - Recommended: ₦5,000+ for testing
4. Choose payment method (Card/Bank Transfer)

## 🔑 Step 3: Get Your API Credentials

1. In Termii dashboard, go to **"API"** section
2. Copy your **API Key** (looks like: `TLxxxxxxxxxxxxxxxxxxxxxxx`)
3. Note your **Sender ID options**:
   - Use `GoaPolice` (default)
   - Or register custom sender ID

## ⚙️ Step 4: Configure Your Application

Update your `.env` file:

```bash
# Termii Configuration
TERMII_API_KEY=TLxxxxxxxxxxxxxxxxxxxxxxx  # Your actual API key
TERMII_SENDER_ID=GoaPolice                # Your sender ID

# Your admin phone number for testing
ADMIN_PHONE_NUMBER=+917517406615
```

## 🧪 Step 5: Test the Integration

```bash
# Start SMS service
npm run dev:sms

# Test SMS functionality
npm run test:sms
```

## 📊 Termii Pricing (Approximate)

- **SMS to India**: ₦15-25 per SMS (~$0.04-0.06)
- **SMS credits**: Purchase in bulk for better rates
- **Balance check**: Available via API

## 🔧 Troubleshooting

### Common Issues:

1. **Invalid API Key**
   - Double-check your API key from Termii dashboard
   - Ensure no extra spaces in .env file

2. **Insufficient Balance**
   - Check wallet balance in Termii dashboard
   - Add more funds if needed

3. **SMS Not Delivered**
   - Verify phone number format (91xxxxxxxxxx)
   - Check if number is active
   - Some networks have delays

4. **Sender ID Issues**
   - Use `GoaPolice` (pre-approved)
   - Custom sender IDs need approval (2-3 days)

## 📱 Phone Number Format

Termii expects phone numbers in this format:

- **India**: `917517406615` (91 + 10 digits, no +)
- **Nigeria**: `2348123456789` (234 + phone number)

## 🚀 Ready to Deploy

Once configured:

1. **Start application**: `npm run dev:all`
2. **Deploy officers** via admin panel
3. **Officers login** on phones
4. **GPS geofencing** triggers real SMS alerts!

## 💡 Pro Tips

- **Test in mock mode first** (without API key)
- **Monitor balance** regularly
- **Use short messages** for cost efficiency
- **Set up webhooks** for delivery reports (optional)

## 🌐 Production Deployment

For production, consider:

- Environment-specific API keys
- Rate limiting for SMS
- Delivery status tracking
- Error handling and retries

---

**Support**: If you face issues, contact Termii support or check their [documentation](https://developers.termii.com/)
