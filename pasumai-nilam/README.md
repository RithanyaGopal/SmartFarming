# 🌿 Pasumai Nilam — Precision Agriculture Farm Automation System

> **TNWISE 2026 Hackathon** | Theme: Precision Agriculture & Farm Automation | Sub-theme: Decision-Support Software

## Features

| Feature | Description |
|---------|-------------|
| 📡 IoT Simulation | Real-time soil moisture, temp, humidity, pH, NPK every 30 seconds |
| 🌾 Crop Monitoring | Multi-crop tracking with health scores and trends |
| 💧 Smart Irrigation | Auto/manual modes, schedules, pump animation |
| 🦠 Disease Detection | Image upload + AI prediction with remedy |
| 📈 Yield Optimization | Forecast charts + personalized recommendations |
| 🤖 AI Advisory | Rule-based chatbot with voice input support |
| 🌤️ Weather | 7-day forecast + climate alerts |
| 🔔 Real-time Alerts | Critical notifications with confetti on resolve |
| 📊 Analytics | Pie/bar/line charts + CSV export |
| 💰 Cost Calculator | ROI estimator + govt. scheme info |

## Quick Start

### 1. Install dependencies
```bash
cd pasumai-nilam
npm install
```

### 2. MongoDB Setup
```bash
# Option A: Local MongoDB
mongod --dbpath ./data

# Option B: MongoDB Atlas (cloud)
# Set MONGODB_URI in .env
```

### 3. Configure environment (optional)
```bash
cp .env.example .env
# Edit MONGODB_URI and JWT_SECRET if needed
```

### 4. Start the server
```bash
npm start
# or for development:
npm run dev
```

### 5. Open in browser
```
http://localhost:3000
```

## Demo Mode (No MongoDB Required)
The app runs in **demo mode** automatically if MongoDB isn't connected.
Use the demo account to explore all features:
- **Email:** `demo@pasumai.farm`
- **Password:** `Demo1234`

## Architecture

```
pasumai-nilam/
├── server.js           # Express server + MongoDB connection
├── iotSimulator.js     # Cron job for IoT data generation
├── models/
│   ├── User.js         # Farmer profile schema
│   ├── FarmData.js     # IoT sensor data schema
│   ├── Alert.js        # Alert notifications schema
│   └── Weather.js      # Weather data schema
├── routes/
│   ├── auth.js         # /register, /login
│   ├── farm.js         # /data, /irrigation, /disease, /alerts, /weather, /optimize
│   └── ai.js           # /ai-advice
├── middleware/
│   └── auth.js         # JWT authentication
└── public/
    ├── index.html      # SPA — Landing, Auth, Dashboard
    ├── css/style.css   # Full responsive stylesheet
    └── js/app.js       # Frontend logic, charts, AI
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/auth/register | Farmer registration |
| POST | /api/auth/login | JWT login |
| GET | /api/data | Live IoT sensor data |
| POST | /api/irrigation | Control irrigation |
| POST | /api/disease | Disease detection |
| POST | /api/optimize | Yield optimization |
| GET | /api/alerts | Farm alerts |
| GET | /api/weather | Weather forecast |
| POST | /api/ai-advice | AI advisory |

## Cost Model
- Sensor Setup: ₹5,000/farm (4 sensors)
- Monthly Subscription: ₹299/month
- Expected ROI: 3x in first season
- Tamil Nadu Subsidy: Up to ₹15,000/acre

## Tech Stack
- **Frontend:** HTML5, CSS3 (animations), Vanilla JS, Chart.js
- **Backend:** Node.js, Express.js
- **Database:** MongoDB (Mongoose)
- **Auth:** JWT
- **IoT Simulation:** node-cron (30-second intervals)
