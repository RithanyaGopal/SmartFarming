const express = require('express');
const router = express.Router();
const path = require('path');
const FarmData = require(path.join(__dirname, '..', 'models', 'FarmData'));
const Alert = require(path.join(__dirname, '..', 'models', 'Alert'));
const { authenticate } = require(path.join(__dirname, '..', 'middleware', 'auth'));

// Demo data generator for when DB is unavailable
function generateDemoSensorData(prev) {
  const f = (base, range) => parseFloat((base + (Math.random() - 0.5) * range).toFixed(1));
  const soilMoisture = f(prev?.soilMoisture || 58, 4);
  const humidity = f(prev?.humidity || 68, 3);
  const diseaseRisk = soilMoisture > 80 || humidity > 85
    ? Math.min(85, f(prev?.diseaseRisk || 22, 5))
    : Math.max(8, f(prev?.diseaseRisk || 22, 3));
  const cropHealth = Math.max(40, Math.min(100, 100 - diseaseRisk * 0.4));
  return {
    soilMoisture, temperature: f(prev?.temperature || 31, 1.5),
    humidity, ph: f(prev?.ph || 6.5, 0.2),
    nitrogen: f(prev?.nitrogen || 32, 2), phosphorus: f(prev?.phosphorus || 24, 1.5),
    potassium: f(prev?.potassium || 40, 2), cropHealth, diseaseRisk,
    yieldPrediction: f(prev?.yieldPrediction || 3.8, 0.1),
    irrigationStatus: soilMoisture < 35 ? 'active' : 'idle', irrigationMode: 'auto',
    lightIntensity: f(35000, 5000), co2Level: f(400, 10), windSpeed: f(8, 3),
    timestamp: new Date()
  };
}

// In-memory demo store
const demoStore = { data: null };

// GET live IoT data
router.get('/data', authenticate, async (req, res) => {
  try {
    const latest = await FarmData.findOne({ userId: req.user._id }).sort({ timestamp: -1 });
    const history = await FarmData.find({ userId: req.user._id }).sort({ timestamp: -1 }).limit(24);
    res.json({ current: latest, history: history.reverse() });
  } catch (error) {
    // Demo fallback
    demoStore.data = generateDemoSensorData(demoStore.data);
    const demoHistory = Array.from({ length: 12 }, (_, i) => generateDemoSensorData(null));
    res.json({ current: demoStore.data, history: demoHistory });
  }
});

// POST irrigation control
router.post('/irrigation', authenticate, async (req, res) => {
  try {
    const { mode, status, duration } = req.body;
    const latest = await FarmData.findOne({ userId: req.user._id }).sort({ timestamp: -1 });
    
    if (latest) {
      latest.irrigationMode = mode || latest.irrigationMode;
      latest.irrigationStatus = status || latest.irrigationStatus;
      await latest.save();
    }

    // Create alert if irrigation turned on manually
    if (status === 'active' && mode === 'manual') {
      await Alert.create({
        userId: req.user._id,
        type: 'irrigation',
        severity: 'low',
        title: 'Manual Irrigation Started',
        message: `Manual irrigation activated for ${duration || 30} minutes.`
      });
    }

    res.json({ success: true, mode, status, duration });
  } catch (error) {
    // Demo mode: just acknowledge
    res.json({ success: true, mode: req.body.mode, status: req.body.status, duration: req.body.duration });
  }
});

// POST disease detection (mock ML)
router.post('/disease', authenticate, async (req, res) => {
  try {
    const { cropType, symptoms, imageData } = req.body;

    const diseases = {
      paddy: [
        { name: 'Bacterial Blight', confidence: 85, remedy: 'Apply copper-based bactericide. Drain field. Avoid waterlogging. Use resistant varieties next season.', severity: 'high' },
        { name: 'Blast Disease', confidence: 78, remedy: 'Apply tricyclazole fungicide. Maintain proper spacing. Avoid excess nitrogen.', severity: 'medium' },
        { name: 'Brown Spot', confidence: 72, remedy: 'Apply mancozeb. Ensure proper nutrition especially potassium.', severity: 'low' }
      ],
      tomato: [
        { name: 'Early Blight', confidence: 88, remedy: 'Remove infected leaves. Apply chlorothalonil fungicide. Mulch soil surface.', severity: 'medium' },
        { name: 'Late Blight', confidence: 91, remedy: 'Apply metalaxyl immediately. Remove infected plants. Improve air circulation.', severity: 'critical' },
        { name: 'Leaf Curl Virus', confidence: 76, remedy: 'Control whitefly vectors. Remove infected plants. Use virus-free seeds next cycle.', severity: 'high' }
      ],
      cotton: [
        { name: 'Boll Weevil', confidence: 82, remedy: 'Apply pyrethroid insecticide. Set pheromone traps. Early harvest if severe.', severity: 'high' },
        { name: 'Fusarium Wilt', confidence: 79, remedy: 'Improve drainage. Apply biocontrol agents. Use resistant varieties.', severity: 'medium' }
      ],
      sugarcane: [
        { name: 'Red Rot', confidence: 86, remedy: 'Use disease-free setts. Apply Bordeaux mixture. Remove infected clumps.', severity: 'high' },
        { name: 'Smut', confidence: 74, remedy: 'Use resistant varieties. Treat setts with hot water. Remove smut whips.', severity: 'medium' }
      ]
    };

    const cropDiseases = diseases[cropType?.toLowerCase()] || diseases.paddy;
    const selectedDisease = cropDiseases[Math.floor(Math.random() * cropDiseases.length)];
    
    // Try to create alert (non-critical if DB unavailable)
    try {
      if (selectedDisease.severity === 'high' || selectedDisease.severity === 'critical') {
        await Alert.create({
          userId: req.user._id,
          type: 'disease',
          severity: selectedDisease.severity,
          title: `Disease Detected: ${selectedDisease.name}`,
          message: `${selectedDisease.name} detected with ${selectedDisease.confidence}% confidence. Immediate action required.`
        });
      }
    } catch {}

    res.json({
      disease: selectedDisease.name,
      confidence: selectedDisease.confidence,
      severity: selectedDisease.severity,
      remedy: selectedDisease.remedy,
      riskReduction: Math.floor(Math.random() * 30) + 50,
      alternativeDiseases: cropDiseases.filter(d => d.name !== selectedDisease.name).slice(0, 2).map(d => ({
        name: d.name,
        confidence: Math.floor(d.confidence * 0.6)
      }))
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST yield optimization
router.post('/optimize', authenticate, async (req, res) => {
  try {
    let latest = null;
    try { latest = await FarmData.findOne({ userId: req.user._id }).sort({ timestamp: -1 }); } catch {}
    if (!latest) latest = demoStore.data;

    const recommendations = [];
    let yieldBoost = 0;

    if (latest) {
      if (latest.soilMoisture < 40) {
        recommendations.push({ action: 'Increase irrigation by 25%', impact: '+12% yield', priority: 'high' });
        yieldBoost += 12;
      }
      if (latest.nitrogen < 30) {
        recommendations.push({ action: 'Apply urea fertilizer (50kg/acre)', impact: '+8% yield', priority: 'high' });
        yieldBoost += 8;
      }
      if (latest.ph < 6 || latest.ph > 7.5) {
        recommendations.push({ action: 'Adjust soil pH with lime/sulfur', impact: '+6% yield', priority: 'medium' });
        yieldBoost += 6;
      }
      if (latest.cropHealth < 70) {
        recommendations.push({ action: 'Apply micronutrient spray (Zinc + Boron)', impact: '+10% yield', priority: 'high' });
        yieldBoost += 10;
      }
    }

    if (recommendations.length === 0) yieldBoost = 28;
    recommendations.push({ action: 'Implement crop rotation next season', impact: '+15% long-term yield', priority: 'medium' });
    recommendations.push({ action: 'Use precision irrigation scheduling', impact: '-30% water usage', priority: 'low' });

    const monthlyForecast = [];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
    const baseYield = latest?.yieldPrediction || 3.5;
    months.forEach((month, i) => {
      monthlyForecast.push({
        month,
        predicted: parseFloat((baseYield + (i * 0.2) + (Math.random() * 0.3)).toFixed(2)),
        optimized: parseFloat((baseYield * (1 + yieldBoost / 100) + (i * 0.2) + (Math.random() * 0.2)).toFixed(2))
      });
    });

    res.json({
      currentYield: latest?.yieldPrediction || 3.2,
      optimizedYield: parseFloat(((latest?.yieldPrediction || 3.2) * (1 + yieldBoost / 100)).toFixed(2)),
      yieldBoost,
      recommendations,
      monthlyForecast,
      costBenefit: {
        investmentRequired: Math.floor(yieldBoost * 500),
        expectedReturn: Math.floor(yieldBoost * 2000),
        roi: `${Math.floor(yieldBoost * 3)}%`
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// In-memory demo alerts
const demoAlerts = [
  { _id: 'a1', type: 'irrigation', severity: 'high', title: '💧 Low Soil Moisture Detected', message: 'Soil moisture dropped to 28%. Irrigation recommended immediately.', isRead: false, isResolved: false, createdAt: new Date(Date.now() - 300000) },
  { _id: 'a2', type: 'weather', severity: 'medium', title: '🌦️ Rain Expected Tomorrow', message: 'Rainfall predicted in next 24 hours. Delay fertilizer application.', isRead: false, isResolved: false, createdAt: new Date(Date.now() - 900000) },
  { _id: 'a3', type: 'disease', severity: 'low', title: '✅ Crop Health Normal', message: 'All crop health indicators within safe range. Continue monitoring.', isRead: true, isResolved: false, createdAt: new Date(Date.now() - 3600000) }
];

// GET alerts
router.get('/alerts', authenticate, async (req, res) => {
  try {
    const alerts = await Alert.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(20);
    const unreadCount = await Alert.countDocuments({ userId: req.user._id, isRead: false });
    res.json({ alerts, unreadCount });
  } catch {
    res.json({ alerts: demoAlerts, unreadCount: demoAlerts.filter(a => !a.isRead).length });
  }
});

// PUT resolve alert
router.put('/alerts/:id/resolve', authenticate, async (req, res) => {
  try {
    await Alert.findByIdAndUpdate(req.params.id, { isRead: true, isResolved: true });
    res.json({ success: true });
  } catch {
    res.json({ success: true }); // Demo mode: always succeed
  }
});

// GET weather (simulated)
router.get('/weather', authenticate, async (req, res) => {
  try {
    const icons = ['☀️', '⛅', '🌧️', '🌦️', '🌩️', '🌤️'];
    const descriptions = ['Sunny', 'Partly Cloudy', 'Rainy', 'Light Showers', 'Thunderstorm', 'Mostly Clear'];
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const today = new Date();

    const currentIdx = Math.floor(Math.random() * descriptions.length);
    const weather = {
      location: req.user.location || 'Tamil Nadu, India',
      current: {
        temp: Math.floor(Math.random() * 10) + 28,
        feelsLike: Math.floor(Math.random() * 10) + 30,
        humidity: Math.floor(Math.random() * 30) + 60,
        description: descriptions[currentIdx],
        icon: icons[currentIdx],
        windSpeed: Math.floor(Math.random() * 20) + 5,
        visibility: Math.floor(Math.random() * 5) + 8,
        pressure: Math.floor(Math.random() * 20) + 1010,
        uvIndex: Math.floor(Math.random() * 5) + 6
      },
      forecast: days.slice(0, 7).map((day, i) => {
        const idx = Math.floor(Math.random() * descriptions.length);
        return {
          day,
          date: new Date(today.getTime() + i * 86400000).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
          high: Math.floor(Math.random() * 8) + 30,
          low: Math.floor(Math.random() * 5) + 22,
          description: descriptions[idx],
          icon: icons[idx],
          rain: Math.floor(Math.random() * 80),
          humidity: Math.floor(Math.random() * 30) + 55
        };
      }),
      alerts: currentIdx === 4 ? ['⚠️ Thunderstorm warning - delay outdoor activities', '🌧️ Heavy rain expected - check drainage'] : []
    };

    res.json(weather);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;