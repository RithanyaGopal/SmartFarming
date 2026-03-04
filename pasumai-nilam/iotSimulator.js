const cron = require('node-cron');
const path = require('path');
const FarmData = require(path.join(__dirname, 'models', 'FarmData'));
const Alert = require(path.join(__dirname, 'models', 'Alert'));
const User = require(path.join(__dirname, 'models', 'User'));

// Realistic Tamil Nadu seasonal values
const generateRealisticData = (prevData) => {
  const hour = new Date().getHours();
  const isDaytime = hour >= 6 && hour <= 18;

  const fluctuate = (base, range) => parseFloat((base + (Math.random() - 0.5) * range).toFixed(2));

  const soilMoisture = prevData?.soilMoisture
    ? Math.max(20, Math.min(95, fluctuate(prevData.soilMoisture, isDaytime ? -2 : 1)))
    : Math.floor(Math.random() * 30) + 45;

  const temperature = prevData?.temperature
    ? Math.max(22, Math.min(42, fluctuate(prevData.temperature, isDaytime ? 0.8 : -0.5)))
    : isDaytime ? Math.floor(Math.random() * 8) + 28 : Math.floor(Math.random() * 5) + 23;

  const humidity = prevData?.humidity
    ? Math.max(40, Math.min(95, fluctuate(prevData.humidity, 2)))
    : Math.floor(Math.random() * 25) + 60;

  const diseaseRisk = soilMoisture > 80 || humidity > 85
    ? Math.min(90, (prevData?.diseaseRisk || 30) + Math.random() * 5)
    : Math.max(10, (prevData?.diseaseRisk || 30) - Math.random() * 3);

  const cropHealth = 100 - (diseaseRisk * 0.4) - (soilMoisture < 30 ? 20 : 0) - (temperature > 38 ? 15 : 0);

  return {
    soilMoisture: parseFloat(soilMoisture.toFixed(1)),
    temperature: parseFloat(temperature.toFixed(1)),
    humidity: parseFloat(humidity.toFixed(1)),
    ph: parseFloat((fluctuate(prevData?.ph || 6.5, 0.1)).toFixed(2)),
    nitrogen: parseFloat((fluctuate(prevData?.nitrogen || 32, 1)).toFixed(1)),
    phosphorus: parseFloat((fluctuate(prevData?.phosphorus || 24, 0.8)).toFixed(1)),
    potassium: parseFloat((fluctuate(prevData?.potassium || 38, 1)).toFixed(1)),
    cropHealth: parseFloat(Math.max(30, Math.min(100, cropHealth)).toFixed(1)),
    diseaseRisk: parseFloat(Math.max(5, Math.min(90, diseaseRisk)).toFixed(1)),
    yieldPrediction: parseFloat((fluctuate(prevData?.yieldPrediction || 3.5, 0.05)).toFixed(2)),
    irrigationStatus: soilMoisture < 35 ? 'active' : prevData?.irrigationMode === 'manual' ? prevData?.irrigationStatus : 'idle',
    irrigationMode: prevData?.irrigationMode || 'auto',
    lightIntensity: isDaytime ? Math.floor(Math.random() * 30000) + 20000 : Math.floor(Math.random() * 100),
    co2Level: Math.floor(Math.random() * 50) + 380,
    windSpeed: parseFloat((Math.random() * 15 + 2).toFixed(1))
  };
};

const checkAndCreateAlerts = async (userId, data, prevData) => {
  const newAlerts = [];

  if (data.soilMoisture < 30 && (!prevData || prevData.soilMoisture >= 30)) {
    newAlerts.push({
      userId, type: 'irrigation', severity: 'high',
      title: '💧 Critical: Low Soil Moisture',
      message: `Soil moisture dropped to ${data.soilMoisture}%. Immediate irrigation required to prevent crop stress.`
    });
  }

  if (data.diseaseRisk > 70 && (!prevData || prevData.diseaseRisk <= 70)) {
    newAlerts.push({
      userId, type: 'disease', severity: 'critical',
      title: '🦠 High Disease Risk Alert',
      message: `Disease risk at ${data.diseaseRisk.toFixed(0)}%! Apply preventive fungicide spray immediately.`
    });
  }

  if (data.temperature > 38 && (!prevData || prevData.temperature <= 38)) {
    newAlerts.push({
      userId, type: 'weather', severity: 'medium',
      title: '🌡️ Heat Stress Warning',
      message: `Temperature reached ${data.temperature}°C. Increase irrigation frequency and apply shade nets if possible.`
    });
  }

  if (data.cropHealth < 50 && (!prevData || prevData.cropHealth >= 50)) {
    newAlerts.push({
      userId, type: 'yield', severity: 'high',
      title: '🌾 Crop Health Declining',
      message: `Crop health at ${data.cropHealth}%. Check for disease, nutrient deficiency, or pest attack.`
    });
  }

  if (newAlerts.length > 0) {
    await Alert.insertMany(newAlerts);
  }
};

const startIoTSimulator = () => {
  // Run every 30 seconds
  cron.schedule('*/30 * * * * *', async () => {
    try {
      const users = await User.find({});
      
      for (const user of users) {
        const prevData = await FarmData.findOne({ userId: user._id }).sort({ timestamp: -1 });
        const newData = generateRealisticData(prevData);
        
        const farmData = new FarmData({
          userId: user._id,
          ...newData
        });
        await farmData.save();

        await checkAndCreateAlerts(user._id, newData, prevData);

        // Keep only last 200 records per user
        const count = await FarmData.countDocuments({ userId: user._id });
        if (count > 200) {
          const oldest = await FarmData.findOne({ userId: user._id }).sort({ timestamp: 1 });
          await FarmData.deleteOne({ _id: oldest._id });
        }
      }
    } catch (error) {
      console.error('IoT Simulator error:', error.message);
    }
  });

  console.log('✅ IoT Simulator started (updates every 30 seconds)');
};

module.exports = { startIoTSimulator };
