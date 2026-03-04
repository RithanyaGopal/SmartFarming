require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/pasumai-nilam';

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/farm'));
app.use('/api', require('./routes/ai'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', app: 'Pasumai Nilam', version: '1.0.0', timestamp: new Date() });
});

// Serve frontend SPA
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
});

function startServer(port) {
  const server = app.listen(port, () => {
    console.log(`\n🌿 ================================`);
    console.log(`🌱 Pasumai Nilam is running!`);
    console.log(`🌐 Open: http://localhost:${port}`);
    console.log(`🌿 ================================\n`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`⚠️  Port ${port} is busy. Trying port ${port + 1}...`);
      startServer(port + 1);
    } else {
      console.error('Server error:', err.message);
    }
  });
}

// Connect to MongoDB and start server
mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('✅ MongoDB connected');
    try {
      const { startIoTSimulator } = require(path.join(__dirname, 'iotSimulator'));
      startIoTSimulator();
    } catch (simErr) {
      console.warn('⚠️  IoT Simulator skipped:', simErr.message);
    }
    startServer(PORT);
  })
  .catch(err => {
    console.log(`⚠️  MongoDB not available (${err.message.split('\n')[0]})`);
    console.log('🚀 Starting in Demo Mode — all features work without database!\n');
    startServer(PORT);
  });

module.exports = app;
