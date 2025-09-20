# 📱 Mobile Access Setup Guide

## 🌐 Access from Your Phone

Your Mac's local IP address is: **10.0.0.5**

### Step 1: Start the Application

```bash
npm run dev:all
```

### Step 2: Access from Your Phone

Open your phone's browser and go to:

- **Frontend**: `http://10.0.0.5:5173`
- **Admin Dashboard**: `http://10.0.0.5:5173` (then login as admin)
- **Officer Login**: `http://10.0.0.5:5173/officer-login`

### Step 3: Test GPS Geofencing

1. **Admin Panel**: Deploy officers with geofenced areas
2. **Officer Phone**: Login and enable GPS location
3. **Move outside area**: Real SMS alerts will be sent!

## 🔧 Troubleshooting

### If Phone Can't Connect:

1. Make sure both devices are on the same WiFi network
2. Check if Mac's firewall is blocking connections:
   - System Preferences > Security & Privacy > Firewall
   - Allow connections for Node.js/Terminal
3. Try accessing: `http://10.0.0.5:5173/api/health` to test API

### For GPS Testing:

- GPS works best outdoors with clear sky view
- Indoor testing: Use manual location mode
- Chrome/Safari required for GPS permissions

## 🚀 Cloud Hosting Options

### Option 1: Vercel (Recommended)

```bash
npm install -g vercel
vercel --prod
```

### Option 2: Netlify

1. Build the project: `npm run build`
2. Deploy the `dist` folder to Netlify
3. Set environment variables in Netlify dashboard

### Option 3: Firebase Hosting

```bash
npm install -g firebase-tools
firebase login
firebase init hosting
firebase deploy
```

## ⚡ Quick Test Commands

```bash
# Test SMS service locally
npm run test:sms

# Check if services are running
curl http://10.0.0.5:3001/api/health
curl http://10.0.0.5:5173
```
