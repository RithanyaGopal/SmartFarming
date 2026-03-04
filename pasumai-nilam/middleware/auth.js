const jwt = require('jsonwebtoken');
const path = require('path');

const JWT_SECRET = process.env.JWT_SECRET || 'pasumai-nilam-secret-2026';

const authenticate = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    // Allow demo token to pass through (no DB needed)
    if (token === 'demo-token') {
      req.user = {
        _id: 'demo',
        name: 'Demo Farmer',
        email: 'demo@pasumai.farm',
        farmName: 'Murugan Farm',
        farmSize: 5,
        location: 'Thanjavur, Tamil Nadu',
        cropTypes: ['Paddy', 'Tomato', 'Cotton']
      };
      return next();
    }

    const decoded = jwt.verify(token, JWT_SECRET);

    // Try to load User model dynamically (may not be available in demo mode)
    try {
      const User = require(path.join(__dirname, '..', 'models', 'User'));
      const user = await User.findById(decoded.userId).select('-password');
      if (!user) return res.status(401).json({ error: 'User not found' });
      req.user = user;
    } catch {
      // DB not available — use decoded token data
      req.user = { _id: decoded.userId, name: 'Farmer', email: decoded.email || '' };
    }

    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

module.exports = { authenticate, JWT_SECRET };
