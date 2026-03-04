const mongoose = require('mongoose');

const weatherSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  location: { type: String },
  current: {
    temp: Number,
    feelsLike: Number,
    humidity: Number,
    description: String,
    icon: String,
    windSpeed: Number,
    visibility: Number,
    pressure: Number,
    uvIndex: Number
  },
  forecast: [{
    date: String,
    day: String,
    high: Number,
    low: Number,
    description: String,
    icon: String,
    rain: Number,
    humidity: Number
  }],
  alerts: [{ type: String }],
  timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Weather', weatherSchema);
