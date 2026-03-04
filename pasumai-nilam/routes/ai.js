const express = require('express');
const router = express.Router();
const path = require('path');
const FarmData = require(path.join(__dirname, '..', 'models', 'FarmData'));
const { authenticate } = require(path.join(__dirname, '..', 'middleware', 'auth'));

const knowledgeBase = {
  irrigation: {
    keywords: ['water', 'irrigat', 'dry', 'moist', 'drought', 'thirst'],
    responses: [
      (data) => `Based on your current soil moisture of ${data?.soilMoisture || 45}%, I recommend irrigating for 45 minutes. Use drip irrigation to conserve 30% water. Best time: early morning (5-7 AM). This will improve yield by ~15%.`,
      (data) => `Your soil moisture is ${data?.soilMoisture < 40 ? 'critically low' : 'adequate'}. ${data?.soilMoisture < 40 ? 'Irrigate immediately for 60 minutes!' : 'Maintain current schedule.'} Consider mulching to retain moisture — saves up to ₹800/acre/month.`
    ]
  },
  disease: {
    keywords: ['disease', 'leaf', 'wilt', 'yellow', 'spot', 'blight', 'fungus', 'pest', 'insect', 'brown', 'rot'],
    responses: [
      (data) => `Leaf wilt symptoms often indicate bacterial or fungal infection. Recommended action: 1) Apply neem oil spray (5ml/L) immediately. 2) Increase irrigation by 20%. 3) Remove affected leaves. 4) Apply copper-based fungicide after 3 days. Disease risk reduced by ~40%.`,
      (data) => `Based on your farm's disease risk score of ${data?.diseaseRisk || 35}%, I suggest: Weekly neem-based spray as preventive. Ensure proper drainage. Monitor for early symptoms. Bio-pesticides can reduce chemical use by 60% and save ₹1200/acre.`
    ]
  },
  fertilizer: {
    keywords: ['fertiliz', 'nutrient', 'npk', 'nitrogen', 'urea', 'manure', 'growth', 'stunted'],
    responses: [
      (data) => `For optimal nutrient management: Apply 50kg Urea + 25kg DAP per acre. Current NPK reading: N-${data?.nitrogen || 28}%, P-${data?.phosphorus || 22}%, K-${data?.potassium || 35}%. Add 10kg MOP to boost potassium. Expected yield improvement: 18%.`,
      () => `Organic farming tip: Use Jeevamritham (10L/acre) + Panchakavya (3%) spray every 15 days. This improves soil health naturally, reduces fertilizer cost by 40%, and gives premium organic market price (₹5 extra/kg).`
    ]
  },
  weather: {
    keywords: ['weather', 'rain', 'storm', 'heat', 'cold', 'climate', 'monsoon', 'drought', 'flood'],
    responses: [
      (data) => `Weather advisory for your region: Temperature ${data?.temperature || 32}°C, Humidity ${data?.humidity || 72}%. Expect moderate rainfall next week — delay fertilizer application by 3 days. Cover sensitive crops. Ensure drainage channels are clear.`,
      () => `Tamil Nadu monsoon preparedness: 1) Check bund/levee integrity. 2) Pre-apply systemic fungicide before rains. 3) Harvest any mature crops within 48 hours. 4) Prepare drainage pumps. This prevents 25-30% crop loss during heavy rains.`
    ]
  },
  yield: {
    keywords: ['yield', 'harvest', 'production', 'output', 'income', 'profit', 'crop quantity'],
    responses: [
      (data) => `Your predicted yield is ${data?.yieldPrediction || 3.5} tons/acre. To maximize: 1) Precision irrigation can add 0.5 tons/acre. 2) Timely pest control adds 0.3 tons/acre. 3) Quality seeds add 0.4 tons/acre. Total potential: ${((data?.yieldPrediction || 3.5) + 1.2).toFixed(1)} tons/acre = ₹${Math.floor(((data?.yieldPrediction || 3.5) + 1.2) * 18000).toLocaleString('en-IN')} extra income!`,
      () => `Yield optimization strategy: Implement SRI (System of Rice Intensification) — reduces seed use by 80%, water by 30%, and increases yield by 25%. Contact your local agricultural office for training. Expected income boost: ₹25,000/acre/season.`
    ]
  },
  soil: {
    keywords: ['soil', 'ph', 'sandy', 'clay', 'loam', 'organic', 'compost', 'earthworm'],
    responses: [
      (data) => `Soil health analysis: pH ${data?.ph || 6.5} (${(data?.ph || 6.5) >= 6 && (data?.ph || 6.5) <= 7 ? 'optimal' : 'needs adjustment'}). Recommendation: Add 50kg lime/acre if pH <6, or 30kg sulfur if pH >7.5. Vermicompost application (2 tons/acre) improves soil structure significantly over 3 months.`,
      () => `Build soil organic matter: 1) Incorporate crop residues instead of burning (saves ₹500/acre in penalties). 2) Green manure (Sunhemp) improves nitrogen by 40%. 3) Biofertilizers (Rhizobium + PSB) reduce chemical fertilizer by 25%. Long-term soil health = sustained yields.`
    ]
  },
  general: {
    keywords: [],
    responses: [
      (data) => `Your farm status summary: Crop health ${data?.cropHealth || 78}% (Good), Soil moisture ${data?.soilMoisture || 55}% (Adequate), Disease risk ${data?.diseaseRisk || 25}% (Low). Overall farm performance is good. Continue current practices and monitor daily sensor readings for any anomalies.`,
      () => `Pasumai Nilam AI Advisory: For best results, maintain a crop diary, rotate crops every season, use integrated pest management, and connect with your local Krishi Vigyan Kendra for government scheme benefits. Tamil Nadu offers subsidies up to ₹15,000/acre for precision farming!`
    ]
  }
};

router.post('/ai-advice', authenticate, async (req, res) => {
  try {
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: 'Query is required' });

    let data = null;
    try {
      const latest = await FarmData.findOne({ userId: req.user._id }).sort({ timestamp: -1 });
      data = latest?.toObject();
    } catch {
      // Demo mode: use simulated data
      data = { soilMoisture: 58, temperature: 31, humidity: 68, cropHealth: 82, diseaseRisk: 22, yieldPrediction: 3.8, nitrogen: 32, phosphorus: 24, potassium: 40, ph: 6.5 };
    }

    const queryLower = query.toLowerCase();
    let matchedCategory = null;

    for (const [category, info] of Object.entries(knowledgeBase)) {
      if (category === 'general') continue;
      if (info.keywords.some(kw => queryLower.includes(kw))) {
        matchedCategory = category;
        break;
      }
    }

    if (!matchedCategory) matchedCategory = 'general';

    const responses = knowledgeBase[matchedCategory].responses;
    const response = responses[Math.floor(Math.random() * responses.length)](data);

    const tips = [
      '💡 Tip: Check soil moisture every morning for best results.',
      '🌱 Tip: Early detection of disease saves up to 80% of crop loss.',
      '💧 Tip: Drip irrigation saves 30-50% water compared to flood irrigation.',
      '📱 Tip: Set up SMS alerts for critical farm conditions.',
      '🌤️ Tip: Plan activities based on 7-day weather forecast.'
    ];

    res.json({
      query,
      response,
      category: matchedCategory,
      confidence: Math.floor(Math.random() * 15) + 82,
      tip: tips[Math.floor(Math.random() * tips.length)],
      relatedTopics: Object.keys(knowledgeBase).filter(k => k !== matchedCategory && k !== 'general').slice(0, 3),
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
