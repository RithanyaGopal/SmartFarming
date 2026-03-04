const mongoose = require('mongoose');

const farmDataSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  timestamp: { type: Date, default: Date.now },
  soilMoisture: { type: Number, min: 0, max: 100 },
  temperature: { type: Number },
  humidity: { type: Number, min: 0, max: 100 },
  ph: { type: Number, min: 0, max: 14 },
  nitrogen: { type: Number },
  phosphorus: { type: Number },
  potassium: { type: Number },
  cropHealth: { type: Number, min: 0, max: 100 },
  diseaseRisk: { type: Number, min: 0, max: 100 },
  yieldPrediction: { type: Number },
  irrigationStatus: { type: String, enum: ['active', 'idle', 'scheduled'], default: 'idle' },
  irrigationMode: { type: String, enum: ['auto', 'manual'], default: 'auto' },
  lightIntensity: { type: Number },
  co2Level: { type: Number },
  windSpeed: { type: Number }
});

module.exports = mongoose.model('FarmData', farmDataSchema);
