const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const path = require('path');
const User = require(path.join(__dirname, '..', 'models', 'User'));
const { JWT_SECRET } = require(path.join(__dirname, '..', 'middleware', 'auth'));

// Register
router.post('/register', async (req, res) => {
  try {
    const { name, email, phone, password, farmName, farmSize, location, cropTypes, irrigationType, soilType } = req.body;
    
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ error: 'Email already registered' });

    const user = new User({ name, email, phone, password, farmName, farmSize, location, cropTypes, irrigationType, soilType });
    await user.save();

    const token = jwt.sign({ userId: user._id }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({
      token,
      user: { id: user._id, name: user.name, email: user.email, farmName: user.farmName }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const isMatch = await user.comparePassword(password);
    if (!isMatch) return res.status(401).json({ error: 'Invalid credentials' });

    const token = jwt.sign({ userId: user._id }, JWT_SECRET, { expiresIn: '7d' });
    res.json({
      token,
      user: { id: user._id, name: user.name, email: user.email, farmName: user.farmName, farmSize: user.farmSize, location: user.location, cropTypes: user.cropTypes }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
