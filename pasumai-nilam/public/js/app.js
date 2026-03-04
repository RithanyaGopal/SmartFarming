/* ============================================
   PASUMAI NILAM - Main Application JS
   ============================================ */

// ======== STATE ========
const State = {
  token: localStorage.getItem('pn_token'),
  user: JSON.parse(localStorage.getItem('pn_user') || 'null'),
  farmData: null,
  alerts: [],
  charts: {},
  diseaseHistory: [],
  schedule: [
    { time: '06:00 AM', duration: 45, enabled: true },
    { time: '05:00 PM', duration: 30, enabled: true }
  ],
  irrMode: 'auto',
  pumpStatus: 'idle',
  refreshInterval: null,
  voiceRecognition: null,
  weatherData: null
};

const API = window.location.hostname === 'localhost' ? 'http://localhost:3000/api' : '/api';

// ======== INIT ========
document.addEventListener('DOMContentLoaded', () => {
  initParticles();
  animateCounters();
  updateClock();
  setInterval(updateClock, 1000);

  if (State.token && State.user) {
    showPage('dashboard-page');
    initDashboard();
  } else {
    showPage('landing-page');
  }
});

// ======== PAGE NAVIGATION ========
function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const page = document.getElementById(pageId);
  if (page) {
    page.classList.add('active');
    window.scrollTo(0, 0);
  }
}

function showDemoLogin() {
  showPage('login-page');
  setTimeout(fillDemoCredentials, 300);
}

function fillDemoCredentials() {
  document.getElementById('login-email').value = 'demo@pasumai.farm';
  document.getElementById('login-password').value = 'Demo1234';
}

// ======== AUTH ========
async function handleLogin(e) {
  e.preventDefault();
  const btn = document.getElementById('login-btn');
  const errEl = document.getElementById('login-error');
  errEl.classList.add('hidden');
  btn.innerHTML = '<span>Logging in...</span>';
  btn.disabled = true;

  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;

  try {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'Login failed');

    State.token = data.token;
    State.user = data.user;
    localStorage.setItem('pn_token', data.token);
    localStorage.setItem('pn_user', JSON.stringify(data.user));

    showToast('✅ Welcome back, ' + data.user.name + '!', 'success');
    showPage('dashboard-page');
    initDashboard();
  } catch (err) {
    // Demo mode fallback
    if (email === 'demo@pasumai.farm' && password === 'Demo1234') {
      const demoUser = {
        id: 'demo', name: 'Demo Farmer', email: 'demo@pasumai.farm',
        farmName: 'Murugan Farm', farmSize: 5, location: 'Thanjavur, Tamil Nadu',
        cropTypes: ['Paddy', 'Tomato', 'Cotton']
      };
      State.token = 'demo-token';
      State.user = demoUser;
      localStorage.setItem('pn_token', 'demo-token');
      localStorage.setItem('pn_user', JSON.stringify(demoUser));
      showToast('✅ Demo mode activated!', 'success');
      showPage('dashboard-page');
      initDashboard();
    } else {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  } finally {
    btn.innerHTML = '<span>Login to Farm Dashboard</span>';
    btn.disabled = false;
  }
}

async function handleSignup(e) {
  e.preventDefault();
  const btn = document.getElementById('signup-btn');
  const errEl = document.getElementById('signup-error');
  errEl.classList.add('hidden');

  const password = document.getElementById('reg-password').value;
  const confirm = document.getElementById('reg-confirm').value;

  if (password !== confirm) {
    errEl.textContent = 'Passwords do not match!';
    errEl.classList.remove('hidden');
    return;
  }

  const cropTypes = [...document.querySelectorAll('.crop-check input:checked')].map(c => c.value);

  btn.innerHTML = '<span>Creating account...</span>';
  btn.disabled = true;

  const payload = {
    name: document.getElementById('reg-name').value,
    email: document.getElementById('reg-email').value,
    phone: document.getElementById('reg-phone').value,
    password,
    farmName: document.getElementById('reg-farmname').value,
    farmSize: parseFloat(document.getElementById('reg-farmsize').value),
    location: document.getElementById('reg-location').value,
    cropTypes,
    irrigationType: document.getElementById('reg-irrigation').value,
    soilType: document.getElementById('reg-soil').value
  };

  try {
    const res = await fetch(`${API}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed');

    State.token = data.token;
    State.user = data.user;
    localStorage.setItem('pn_token', data.token);
    localStorage.setItem('pn_user', JSON.stringify(data.user));

    showToast('🌱 Account created! Welcome to Pasumai Nilam!', 'success');
    showPage('dashboard-page');
    initDashboard();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  } finally {
    btn.innerHTML = '<span>🌱 Create My Farm Account</span>';
    btn.disabled = false;
  }
}

function logout() {
  State.token = null;
  State.user = null;
  localStorage.removeItem('pn_token');
  localStorage.removeItem('pn_user');
  if (State.refreshInterval) clearInterval(State.refreshInterval);
  Object.values(State.charts).forEach(c => c && c.destroy());
  State.charts = {};
  showPage('landing-page');
  showToast('👋 Logged out successfully', 'success');
}

function togglePassword(id) {
  const input = document.getElementById(id);
  input.type = input.type === 'password' ? 'text' : 'password';
}

// ======== DASHBOARD INIT ========
function initDashboard() {
  if (!State.user) return;

  document.getElementById('sidebar-user-name').textContent = State.user.name;
  document.getElementById('sidebar-farm-name').textContent = State.user.farmName || 'My Farm';

  refreshData();
  loadAlerts();
  loadWeather();
  initCropsTab();
  initIrrigationTab();
  initAITab();
  initAnalytics();
  initSettings();
  calculateCost();
  populateSchedule();

  // Auto-refresh every 30 seconds
  State.refreshInterval = setInterval(() => {
    refreshData();
    loadAlerts();
  }, 30000);
}

// ======== REFRESH DATA ========
async function refreshData() {
  try {
    const data = await apiFetch('/data');
    if (data) {
      State.farmData = data.current || generateDemoData();
      updateSensorCards(State.farmData);
      updateTrendChart(data.history || []);
      updateMiniYieldChart(data.history || []);
      updateAIFarmStatus();

      const now = new Date();
      document.getElementById('last-update').textContent =
        'Updated: ' + now.toLocaleTimeString('en-IN');
    }
  } catch (err) {
    const demo = generateDemoData();
    State.farmData = demo;
    updateSensorCards(demo);
    updateTrendChart([]);
    updateAIFarmStatus();
  }
}

function generateDemoData() {
  const prev = State.farmData;
  const fluctuate = (base, range) => parseFloat((base + (Math.random() - 0.5) * range).toFixed(1));
  return {
    soilMoisture: fluctuate(prev?.soilMoisture || 58, 4),
    temperature: fluctuate(prev?.temperature || 31, 1.5),
    humidity: fluctuate(prev?.humidity || 68, 3),
    ph: fluctuate(prev?.ph || 6.5, 0.2),
    nitrogen: fluctuate(prev?.nitrogen || 32, 2),
    phosphorus: fluctuate(prev?.phosphorus || 24, 1.5),
    potassium: fluctuate(prev?.potassium || 40, 2),
    cropHealth: fluctuate(prev?.cropHealth || 82, 2),
    diseaseRisk: fluctuate(prev?.diseaseRisk || 22, 3),
    yieldPrediction: fluctuate(prev?.yieldPrediction || 3.8, 0.1),
    irrigationStatus: prev?.irrigationStatus || 'idle',
    irrigationMode: prev?.irrigationMode || 'auto',
    lightIntensity: fluctuate(35000, 5000),
    co2Level: fluctuate(400, 10),
    windSpeed: fluctuate(8, 3)
  };
}

// ======== SENSOR CARDS ========
function updateSensorCards(d) {
  if (!d) return;

  const setCard = (id, val, fillId, fillPct, statusId, statusText, statusClass) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
    const fill = document.getElementById(fillId);
    if (fill) fill.style.width = fillPct + '%';
    const status = document.getElementById(statusId);
    if (status) { status.textContent = statusText; status.className = 'sensor-status ' + statusClass; }
  };

  const moisture = d.soilMoisture || 0;
  setCard('moisture-val', moisture.toFixed(1) + '%', 'moisture-fill', moisture,
    'moisture-status',
    moisture < 30 ? '⚠️ Critically Low' : moisture < 50 ? '📊 Adequate' : '✅ Optimal',
    moisture < 30 ? 'danger' : moisture < 50 ? 'warn' : 'good');

  const temp = d.temperature || 0;
  setCard('temp-val', temp.toFixed(1) + '°C', 'temp-fill', (temp / 50) * 100,
    'temp-status',
    temp > 38 ? '🔥 Heat Stress' : temp > 35 ? '☀️ Warm' : '✅ Optimal',
    temp > 38 ? 'danger' : temp > 35 ? 'warn' : 'good');

  const hum = d.humidity || 0;
  setCard('humidity-val', hum.toFixed(1) + '%', 'humidity-fill', hum,
    'humidity-status',
    hum > 85 ? '🌫️ High – Disease Risk' : hum < 40 ? '📉 Low' : '✅ Good',
    hum > 85 ? 'danger' : hum < 40 ? 'warn' : 'good');

  const health = d.cropHealth || 0;
  setCard('health-val', health.toFixed(1) + '%', 'health-fill', health,
    'health-status',
    health > 80 ? '🌿 Excellent' : health > 60 ? '📊 Good' : health > 40 ? '⚠️ Fair' : '❌ Poor',
    health > 80 ? 'good' : health > 60 ? 'good' : health > 40 ? 'warn' : 'danger');

  const risk = d.diseaseRisk || 0;
  setCard('disease-val', risk.toFixed(1) + '%', 'disease-fill', risk,
    'disease-status',
    risk < 30 ? '✅ Low Risk' : risk < 60 ? '⚠️ Moderate' : '🚨 High Risk!',
    risk < 30 ? 'good' : risk < 60 ? 'warn' : 'danger');

  const ph = d.ph || 7;
  setCard('ph-val', ph.toFixed(2), 'ph-fill', (ph / 14) * 100,
    'ph-status',
    ph >= 6 && ph <= 7.5 ? '✅ Optimal' : ph < 5.5 ? '🔴 Too Acidic' : '🟡 Alkaline',
    ph >= 6 && ph <= 7.5 ? 'good' : 'warn');

  // NPK
  const nPct = Math.min(100, ((d.nitrogen || 0) / 50) * 100);
  const pPct = Math.min(100, ((d.phosphorus || 0) / 40) * 100);
  const kPct = Math.min(100, ((d.potassium || 0) / 60) * 100);

  const nBar = document.getElementById('n-bar');
  const pBar = document.getElementById('p-bar');
  const kBar = document.getElementById('k-bar');
  if (nBar) nBar.style.width = nPct + '%';
  if (pBar) pBar.style.width = pPct + '%';
  if (kBar) kBar.style.width = kPct + '%';
  
  const nVal = document.getElementById('n-val');
  const pVal = document.getElementById('p-val');
  const kVal = document.getElementById('k-val');
  if (nVal) nVal.textContent = (d.nitrogen || 0).toFixed(0);
  if (pVal) pVal.textContent = (d.phosphorus || 0).toFixed(0);
  if (kVal) kVal.textContent = (d.potassium || 0).toFixed(0);

  // Yield
  const yieldEl = document.getElementById('yield-big');
  if (yieldEl) yieldEl.textContent = (d.yieldPrediction || 0).toFixed(2) + ' tons/acre';

  // Irrigation status
  const mode = d.irrigationMode || 'auto';
  const status = d.irrigationStatus || 'idle';
  State.irrMode = mode;
  State.pumpStatus = status;

  const irrMode = document.getElementById('irr-mode-display');
  const irrStatus = document.getElementById('irr-status-display');
  if (irrMode) irrMode.textContent = mode === 'auto' ? '🤖 Auto Mode' : '🖐️ Manual Mode';
  if (irrStatus) irrStatus.textContent = status === 'active' ? '💧 Irrigating...' : '⏸️ Idle';
}

// ======== CHARTS ========
let trendChartData = { labels: [], moisture: [], temp: [], health: [] };

function updateTrendChart(history) {
  if (!document.getElementById('trend-chart')) return;

  // Use history or generate fake points
  if (history && history.length > 0) {
    trendChartData.labels = history.map((_, i) => i === history.length - 1 ? 'Now' : `-${history.length - 1 - i}m`);
    trendChartData.moisture = history.map(h => h.soilMoisture || 0);
    trendChartData.temp = history.map(h => h.temperature || 0);
    trendChartData.health = history.map(h => h.cropHealth || 0);
  } else {
    // Generate 24 demo points
    for (let i = 24; i >= 0; i--) {
      trendChartData.labels.push(i === 0 ? 'Now' : `-${i}m`);
      trendChartData.moisture.push(50 + Math.random() * 20 - 10);
      trendChartData.temp.push(28 + Math.random() * 6);
      trendChartData.health.push(75 + Math.random() * 15);
    }
  }

  if (State.charts.trend) {
    State.charts.trend.data.labels = trendChartData.labels;
    State.charts.trend.data.datasets[0].data = trendChartData.moisture;
    State.charts.trend.data.datasets[1].data = trendChartData.temp;
    State.charts.trend.data.datasets[2].data = trendChartData.health;
    State.charts.trend.update('none');
    return;
  }

  const ctx = document.getElementById('trend-chart').getContext('2d');
  State.charts.trend = new Chart(ctx, {
    type: 'line',
    data: {
      labels: trendChartData.labels,
      datasets: [
        { label: 'Moisture %', data: trendChartData.moisture, borderColor: '#29B6F6', backgroundColor: 'rgba(41,182,246,0.1)', tension: 0.4, fill: true, pointRadius: 0 },
        { label: 'Temperature °C', data: trendChartData.temp, borderColor: '#FF7043', backgroundColor: 'rgba(255,112,67,0.1)', tension: 0.4, fill: true, pointRadius: 0 },
        { label: 'Crop Health %', data: trendChartData.health, borderColor: '#66BB6A', backgroundColor: 'rgba(102,187,106,0.1)', tension: 0.4, fill: true, pointRadius: 0 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#81C784', maxTicksLimit: 8, font: { size: 11 } } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#81C784', font: { size: 11 } } }
      }
    }
  });
}

function updateMiniYieldChart(history) {
  if (!document.getElementById('mini-yield-chart')) return;
  const months = ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
  const data = months.map(() => parseFloat((3 + Math.random() * 1.5).toFixed(2)));

  if (State.charts.miniYield) {
    State.charts.miniYield.data.datasets[0].data = data;
    State.charts.miniYield.update('none');
    return;
  }

  const ctx = document.getElementById('mini-yield-chart').getContext('2d');
  State.charts.miniYield = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: months,
      datasets: [{ label: 'Yield (tons)', data, backgroundColor: 'rgba(45,181,71,0.5)', borderColor: '#2db547', borderWidth: 1, borderRadius: 4 }]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#81C784', font: { size: 10 } } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#81C784', font: { size: 10 } } }
      }
    }
  });
}

// ======== TABS ========
const tabTitles = {
  overview: 'Farm Overview',
  crops: 'Crop Monitoring',
  irrigation: 'Irrigation Control',
  disease: 'Disease Detection',
  yield: 'Yield Optimizer',
  weather: 'Weather Intelligence',
  ai: 'AI Advisory',
  analytics: 'Analytics',
  settings: 'Settings'
};

function showTab(tabName) {
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));

  const pane = document.getElementById('tab-' + tabName);
  if (pane) pane.classList.add('active');

  const navItem = document.querySelector(`[data-tab="${tabName}"]`);
  if (navItem) navItem.classList.add('active');

  document.getElementById('topbar-title').textContent = tabTitles[tabName] || tabName;

  // Close notifications panel
  document.getElementById('notifications-panel').classList.remove('open');

  // Tab-specific actions
  if (tabName === 'analytics') initAnalytics();
  if (tabName === 'weather') loadWeather();
  if (tabName === 'irrigation') initIrrigationChart();
}

// ======== ALERTS ========
async function loadAlerts() {
  try {
    const data = await apiFetch('/alerts');
    if (data) {
      State.alerts = data.alerts || [];
      updateNotificationBadge(data.unreadCount || 0);
      renderNotifications();
    }
  } catch {
    // Demo alerts
    State.alerts = [
      { _id: '1', type: 'irrigation', severity: 'high', title: '💧 Low Soil Moisture', message: 'Soil moisture at 28%. Irrigation recommended!', isRead: false, isResolved: false, createdAt: new Date(Date.now() - 300000) },
      { _id: '2', type: 'weather', severity: 'medium', title: '🌦️ Rain Expected Tomorrow', message: 'Rainfall predicted in next 24 hours. Plan accordingly.', isRead: false, isResolved: false, createdAt: new Date(Date.now() - 900000) },
      { _id: '3', type: 'disease', severity: 'low', title: '✅ Disease Risk Normal', message: 'Current disease risk is within acceptable limits.', isRead: true, isResolved: false, createdAt: new Date(Date.now() - 3600000) }
    ];
    updateNotificationBadge(2);
    renderNotifications();
  }
}

function updateNotificationBadge(count) {
  const badge = document.getElementById('notif-count');
  if (badge) {
    badge.textContent = count;
    badge.style.display = count > 0 ? 'flex' : 'none';
  }
}

function renderNotifications() {
  const list = document.getElementById('notifications-list');
  if (!list) return;
  list.innerHTML = '';

  if (State.alerts.length === 0) {
    list.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-muted)">No alerts</div>';
    return;
  }

  State.alerts.forEach(alert => {
    const timeAgo = getTimeAgo(new Date(alert.createdAt));
    const div = document.createElement('div');
    div.className = `notif-item ${!alert.isRead ? 'unread' : ''} ${alert.severity}`;
    div.innerHTML = `
      <div class="notif-title">${alert.title}</div>
      <div class="notif-msg">${alert.message}</div>
      <div class="notif-time">${timeAgo}</div>
      ${!alert.isResolved ? `<button class="notif-resolve" onclick="resolveAlert('${alert._id}')">✅ Mark Resolved</button>` : ''}
    `;
    list.appendChild(div);
  });
}

async function resolveAlert(id) {
  try {
    await apiFetch(`/alerts/${id}/resolve`, 'PUT', {});
    triggerConfetti();
    showToast('✅ Alert resolved! Great job!', 'success');
  } catch {}
  loadAlerts();
}

function markAllRead() {
  showToast('✅ All alerts marked as read', 'success');
  State.alerts.forEach(a => { a.isRead = true; });
  updateNotificationBadge(0);
  renderNotifications();
}

function toggleNotifications() {
  const panel = document.getElementById('notifications-panel');
  panel.classList.toggle('open');
}

// ======== CROPS TAB ========
const cropData = [
  { name: 'Paddy', emoji: '🌾', area: '2 acres', status: 'excellent', health: 88, moisture: 65, stage: 'Tillering', daysLeft: 45 },
  { name: 'Tomato', emoji: '🍅', area: '1.5 acres', status: 'good', health: 74, moisture: 55, stage: 'Fruiting', daysLeft: 28 },
  { name: 'Cotton', emoji: '🌼', area: '1 acre', status: 'warning', health: 58, moisture: 38, stage: 'Boll Formation', daysLeft: 60 },
  { name: 'Sugarcane', emoji: '🎋', area: '0.5 acres', status: 'good', health: 80, moisture: 70, stage: 'Grand Growth', daysLeft: 90 }
];

function initCropsTab() {
  const grid = document.getElementById('crops-grid');
  if (!grid) return;
  grid.innerHTML = '';

  cropData.forEach((crop, i) => {
    const card = document.createElement('div');
    card.className = 'crop-card';
    card.innerHTML = `
      <div class="crop-card-header" onclick="toggleCropBody(${i})">
        <div class="crop-info">
          <span class="crop-emoji">${crop.emoji}</span>
          <div>
            <div class="crop-name">${crop.name}</div>
            <div class="crop-area">${crop.area}</div>
          </div>
        </div>
        <span class="crop-status-badge badge-${crop.status}">${crop.status.toUpperCase()}</span>
      </div>
      <div class="crop-card-body" id="crop-body-${i}">
        <div class="crop-metrics">
          <div class="crop-metric">
            <div class="cm-label">Health Score</div>
            <div class="cm-value" style="color:var(--ok)">${crop.health}%</div>
          </div>
          <div class="crop-metric">
            <div class="cm-label">Soil Moisture</div>
            <div class="cm-value" style="color:var(--water)">${crop.moisture}%</div>
          </div>
          <div class="crop-metric">
            <div class="cm-label">Growth Stage</div>
            <div class="cm-value" style="font-size:14px">${crop.stage}</div>
          </div>
          <div class="crop-metric">
            <div class="cm-label">Days to Harvest</div>
            <div class="cm-value" style="color:var(--gold)">${crop.daysLeft} days</div>
          </div>
        </div>
        <canvas id="crop-chart-${i}" height="80"></canvas>
      </div>
    `;
    grid.appendChild(card);
  });
}

function toggleCropBody(idx) {
  const body = document.getElementById(`crop-body-${idx}`);
  if (!body) return;
  body.classList.toggle('open');
  if (body.classList.contains('open')) {
    initCropChart(idx);
  }
}

function initCropChart(idx) {
  const canvasId = `crop-chart-${idx}`;
  const canvas = document.getElementById(canvasId);
  if (!canvas || canvas._chart) return;

  const labels = ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Now'];
  const data = labels.map((_, i) => Math.min(100, (cropData[idx].health - 10) + i * 4 + Math.random() * 5));

  canvas._chart = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels,
      datasets: [{ label: 'Health %', data, borderColor: '#66BB6A', backgroundColor: 'rgba(102,187,106,0.1)', tension: 0.4, fill: true }]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#81C784', font: { size: 10 } } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#81C784', font: { size: 10 } } }
      }
    }
  });
}

// ======== IRRIGATION ========
function initIrrigationTab() {
  populateSchedule();
}

function populateSchedule() {
  const list = document.getElementById('schedule-list');
  if (!list) return;
  list.innerHTML = '';

  State.schedule.forEach((item, i) => {
    const div = document.createElement('div');
    div.className = 'schedule-item';
    div.innerHTML = `
      <div>
        <div class="schedule-time">⏰ ${item.time}</div>
        <div class="schedule-duration">${item.duration} minutes</div>
      </div>
      <span class="schedule-toggle" onclick="toggleSchedule(${i})">${item.enabled ? '✅' : '⭕'}</span>
    `;
    list.appendChild(div);
  });
}

function toggleSchedule(i) {
  State.schedule[i].enabled = !State.schedule[i].enabled;
  populateSchedule();
  showToast(`Schedule ${State.schedule[i].enabled ? 'enabled' : 'disabled'}`, 'success');
}

function addSchedule() {
  const time = prompt('Enter time (e.g., 08:00 AM):') || '08:00 AM';
  const duration = parseInt(prompt('Duration (minutes):') || '30');
  State.schedule.push({ time, duration, enabled: true });
  populateSchedule();
  showToast('📅 Schedule added!', 'success');
}

function setIrrMode(mode) {
  State.irrMode = mode;
  document.getElementById('mode-auto').classList.toggle('active', mode === 'auto');
  document.getElementById('mode-manual').classList.toggle('active', mode === 'manual');
  showToast(`💧 Irrigation mode: ${mode.toUpperCase()}`, 'success');
  apiFetch('/irrigation', 'POST', { mode });
}

function updateDuration(val) {
  document.getElementById('duration-val').textContent = val;
}

async function controlPump(status) {
  State.pumpStatus = status;
  const duration = document.getElementById('duration-slider')?.value || 30;

  try {
    await apiFetch('/irrigation', 'POST', { mode: State.irrMode, status, duration });
  } catch {}

  const pumpIcon = document.getElementById('pump-big-icon');
  const pumpText = document.getElementById('pump-status-text');
  const waves = document.getElementById('water-waves-display');

  if (status === 'active') {
    if (pumpIcon) pumpIcon.textContent = '🚿';
    if (pumpText) { pumpText.textContent = '💧 Irrigating...'; pumpText.style.color = '#29B6F6'; }
    if (waves) {
      waves.innerHTML = '<div class="wave-bar"></div>'.repeat(5);
      waves.className = 'water-waves active';
    }
    showToast(`💧 Irrigation started for ${duration} minutes!`, 'success');
  } else {
    if (pumpIcon) pumpIcon.textContent = '🚿';
    if (pumpText) { pumpText.textContent = '⏸️ Irrigation Stopped'; pumpText.style.color = ''; }
    if (waves) waves.className = 'water-waves';
    showToast('⏹️ Irrigation stopped', 'success');
  }
}

function initIrrigationChart() {
  if (!document.getElementById('irr-chart') || State.charts.irrChart) return;
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const ctx = document.getElementById('irr-chart').getContext('2d');
  State.charts.irrChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: days,
      datasets: [
        { label: 'Actual (L)', data: days.map(() => Math.floor(Math.random() * 200) + 200), backgroundColor: 'rgba(41,182,246,0.6)', borderRadius: 4 },
        { label: 'Optimal (L)', data: days.map(() => Math.floor(Math.random() * 100) + 250), backgroundColor: 'rgba(102,187,106,0.4)', borderRadius: 4 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { labels: { color: '#81C784' } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#81C784' } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#81C784' } }
      }
    }
  });
}

// ======== DISEASE DETECTION ========
function handleDragOver(e) { e.preventDefault(); document.getElementById('upload-area').classList.add('drag-over'); }
function handleDragLeave() { document.getElementById('upload-area').classList.remove('drag-over'); }
function handleDrop(e) {
  e.preventDefault();
  document.getElementById('upload-area').classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith('image/')) showImagePreview(file);
}
function handleImageSelect(e) {
  const file = e.target.files[0];
  if (file) showImagePreview(file);
}

function showImagePreview(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const area = document.getElementById('upload-area');
    const existing = document.getElementById('upload-preview');
    if (existing) existing.remove();
    const img = document.createElement('img');
    img.id = 'upload-preview';
    img.src = e.target.result;
    img.style.cssText = 'width:100%;max-height:180px;object-fit:cover;border-radius:10px;margin-bottom:12px;';
    area.insertBefore(img, area.querySelector('.btn-browse'));
    showToast('📸 Image ready for analysis', 'success');
  };
  reader.readAsDataURL(file);
}

async function analyzeDisease() {
  const btn = document.querySelector('.btn-analyze');
  const cropType = document.getElementById('disease-crop').value;
  const symptoms = document.getElementById('symptoms-text').value;

  btn.innerHTML = '🔬 Analyzing...';
  btn.disabled = true;

  try {
    const result = await apiFetch('/disease', 'POST', { cropType, symptoms });
    displayDiseaseResult(result, cropType);
  } catch {
    // Demo result
    const demoResults = [
      { disease: 'Bacterial Blight', confidence: 85, severity: 'high', remedy: 'Apply copper-based bactericide. Drain field. Avoid waterlogging. Monitor for spread.', riskReduction: 65, alternativeDiseases: [{ name: 'Blast Disease', confidence: 42 }, { name: 'Brown Spot', confidence: 28 }] },
      { disease: 'Early Blight', confidence: 78, severity: 'medium', remedy: 'Remove infected leaves immediately. Apply chlorothalonil fungicide every 7 days. Mulch soil surface to prevent splash spread.', riskReduction: 58, alternativeDiseases: [{ name: 'Late Blight', confidence: 35 }, { name: 'Septoria Leaf Spot', confidence: 22 }] }
    ];
    displayDiseaseResult(demoResults[Math.floor(Math.random() * demoResults.length)], cropType);
  } finally {
    btn.innerHTML = '🔬 Analyze Disease';
    btn.disabled = false;
  }
}

function displayDiseaseResult(result, cropType) {
  const container = document.getElementById('disease-results');
  const sevClass = { critical: 'sev-critical', high: 'sev-high', medium: 'sev-medium', low: 'sev-low' };

  container.innerHTML = `
    <div class="disease-result-display">
      <div class="result-disease-name">🦠 ${result.disease || result.disease}</div>
      <div class="result-confidence">
        <div class="confidence-bar-wrap">
          <div class="confidence-bar" id="conf-bar" style="width:0%"></div>
        </div>
        <span class="confidence-pct">${result.confidence}%</span>
      </div>
      <span class="severity-badge ${sevClass[result.severity] || 'sev-medium'}">
        ${(result.severity || 'medium').toUpperCase()} SEVERITY
      </span>
      <div class="remedy-section">
        <div class="remedy-title">💊 Recommended Treatment</div>
        <div class="remedy-text">${result.remedy}</div>
      </div>
      <div style="font-size:14px;color:var(--ok);margin-bottom:12px">
        🎯 Risk reduction after treatment: <strong>${result.riskReduction}%</strong>
      </div>
      ${result.alternativeDiseases ? `
        <div class="alt-diseases">
          <div class="alt-title">Other possibilities:</div>
          ${result.alternativeDiseases.map(d => `
            <div class="alt-item">
              <span>${d.name}</span>
              <span style="color:var(--text-muted)">${d.confidence}%</span>
            </div>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;

  // Animate confidence bar
  setTimeout(() => {
    const bar = document.getElementById('conf-bar');
    if (bar) bar.style.width = result.confidence + '%';
  }, 100);

  // Add to history
  State.diseaseHistory.unshift({ crop: cropType, disease: result.disease, confidence: result.confidence, time: new Date() });
  renderDiseaseHistory();

  showToast(`🔬 Disease detected: ${result.disease}`, result.severity === 'critical' ? 'error' : 'warning');
}

function renderDiseaseHistory() {
  const list = document.getElementById('disease-history');
  if (!list) return;

  if (State.diseaseHistory.length === 0) {
    list.innerHTML = '<div style="color:var(--text-muted);font-size:13px;padding:20px;text-align:center">No detections yet</div>';
    return;
  }

  list.innerHTML = State.diseaseHistory.slice(0, 5).map(item => `
    <div class="history-item">
      <div>
        <div style="font-weight:600">${item.disease}</div>
        <div style="font-size:11px;color:var(--text-muted)">${item.crop} · ${getTimeAgo(item.time)}</div>
      </div>
      <span style="color:var(--warn);font-weight:700">${item.confidence}%</span>
    </div>
  `).join('');
}

// ======== YIELD OPTIMIZER ========
let yieldOptData = null;

async function runOptimizer() {
  const btn = document.querySelector('.btn-optimize');
  btn.innerHTML = '⏳ Optimizing...';
  btn.disabled = true;

  try {
    const result = await apiFetch('/optimize', 'POST', {});
    yieldOptData = result;
  } catch {
    // Demo data
    yieldOptData = {
      currentYield: State.farmData?.yieldPrediction || 3.5,
      optimizedYield: ((State.farmData?.yieldPrediction || 3.5) * 1.28).toFixed(2),
      yieldBoost: 28,
      recommendations: [
        { action: 'Increase irrigation by 25% in morning hours', impact: '+12% yield', priority: 'high' },
        { action: 'Apply urea fertilizer 50kg/acre this week', impact: '+8% yield', priority: 'high' },
        { action: 'Spray micronutrient mix (Zinc + Boron)', impact: '+6% yield', priority: 'medium' },
        { action: 'Implement crop rotation next season', impact: '+15% long-term', priority: 'medium' }
      ],
      monthlyForecast: [
        { month: 'Jan', predicted: 3.2, optimized: 3.8 },
        { month: 'Feb', predicted: 3.5, optimized: 4.1 },
        { month: 'Mar', predicted: 3.8, optimized: 4.5 },
        { month: 'Apr', predicted: 4.0, optimized: 4.8 },
        { month: 'May', predicted: 3.6, optimized: 4.4 },
        { month: 'Jun', predicted: 3.4, optimized: 4.2 }
      ],
      costBenefit: { investmentRequired: 14000, expectedReturn: 56000, roi: '84%' }
    };
  }

  displayYieldResults(yieldOptData);
  btn.innerHTML = '🚀 Run Optimizer';
  btn.disabled = false;
}

function displayYieldResults(data) {
  document.getElementById('yield-current-val').textContent = data.currentYield + ' tons/acre';
  document.getElementById('yield-opt-val').textContent = data.optimizedYield + ' tons/acre';

  // Recommendations
  const recsEl = document.getElementById('yield-recommendations');
  recsEl.innerHTML = data.recommendations.map(rec => `
    <div class="rec-item priority-${rec.priority}">
      <div class="rec-action">💡 ${rec.action}</div>
      <div class="rec-impact">${rec.impact}</div>
    </div>
  `).join('');

  // ROI
  const roi = data.costBenefit;
  document.getElementById('yield-roi').innerHTML = `
    <div class="roi-display">
      <div class="roi-item">
        <div class="roi-label">Investment Required</div>
        <div class="roi-value" style="color:var(--warn)">₹${(roi.investmentRequired).toLocaleString('en-IN')}</div>
      </div>
      <div class="roi-item">
        <div class="roi-label">Expected Returns</div>
        <div class="roi-value" style="color:var(--ok)">₹${(roi.expectedReturn).toLocaleString('en-IN')}</div>
      </div>
      <div class="roi-item">
        <div class="roi-label">ROI</div>
        <div class="roi-value" style="color:var(--gold)">${roi.roi}</div>
      </div>
    </div>
  `;

  // Yield Chart
  const ctx = document.getElementById('yield-chart')?.getContext('2d');
  if (!ctx) return;
  if (State.charts.yieldChart) State.charts.yieldChart.destroy();

  State.charts.yieldChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.monthlyForecast.map(m => m.month),
      datasets: [
        { label: 'Current Predicted', data: data.monthlyForecast.map(m => m.predicted), borderColor: '#FF7043', backgroundColor: 'rgba(255,112,67,0.1)', tension: 0.4, fill: false },
        { label: 'Optimized Yield', data: data.monthlyForecast.map(m => m.optimized), borderColor: '#66BB6A', backgroundColor: 'rgba(102,187,106,0.2)', tension: 0.4, fill: true, borderWidth: 2 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { labels: { color: '#81C784' } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#81C784' } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#81C784' } }
      }
    }
  });

  showToast(`🚀 Yield can increase by ${data.yieldBoost}% with optimizations!`, 'success');
}

// ======== WEATHER ========
async function loadWeather() {
  const content = document.getElementById('weather-content');
  if (!content) return;
  content.innerHTML = '<div class="loading-spinner">Loading weather data...</div>';

  try {
    const data = await apiFetch('/weather');
    State.weatherData = data;
    renderWeather(data);
  } catch {
    // Demo weather
    renderWeather({
      location: 'Thanjavur, Tamil Nadu',
      current: { temp: 32, feelsLike: 35, humidity: 72, description: 'Partly Cloudy', icon: '⛅', windSpeed: 12, visibility: 10, pressure: 1012, uvIndex: 8 },
      forecast: [
        { day: 'Mon', date: '06 Jan', high: 34, low: 24, description: 'Sunny', icon: '☀️', rain: 5, humidity: 65 },
        { day: 'Tue', date: '07 Jan', high: 31, low: 23, description: 'Cloudy', icon: '⛅', rain: 25, humidity: 72 },
        { day: 'Wed', date: '08 Jan', high: 28, low: 22, description: 'Light Rain', icon: '🌧️', rain: 70, humidity: 88 },
        { day: 'Thu', date: '09 Jan', high: 30, low: 23, description: 'Showers', icon: '🌦️', rain: 55, humidity: 82 },
        { day: 'Fri', date: '10 Jan', high: 33, low: 24, description: 'Sunny', icon: '☀️', rain: 10, humidity: 65 },
        { day: 'Sat', date: '11 Jan', high: 35, low: 25, description: 'Hot', icon: '🌤️', rain: 5, humidity: 60 },
        { day: 'Sun', date: '12 Jan', high: 32, low: 23, description: 'Partly Cloudy', icon: '⛅', rain: 20, humidity: 70 }
      ],
      alerts: []
    });
  }
}

function renderWeather(data) {
  const content = document.getElementById('weather-content');
  if (!content) return;

  const cur = data.current;
  content.innerHTML = `
    <div class="weather-current-card">
      <div class="weather-main">
        <div class="weather-icon">${cur.icon}</div>
        <div>
          <div class="weather-temp">${cur.temp}°C</div>
          <div class="weather-desc">${cur.description}</div>
          <div class="weather-location">📍 ${data.location}</div>
        </div>
      </div>
      <div class="weather-details">
        <div class="weather-detail"><div class="wd-label">Feels Like</div><div class="wd-value">${cur.feelsLike}°C</div></div>
        <div class="weather-detail"><div class="wd-label">Humidity</div><div class="wd-value">${cur.humidity}%</div></div>
        <div class="weather-detail"><div class="wd-label">Wind Speed</div><div class="wd-value">${cur.windSpeed} km/h</div></div>
        <div class="weather-detail"><div class="wd-label">UV Index</div><div class="wd-value">${cur.uvIndex}</div></div>
        <div class="weather-detail"><div class="wd-label">Visibility</div><div class="wd-value">${cur.visibility} km</div></div>
        <div class="weather-detail"><div class="wd-label">Pressure</div><div class="wd-value">${cur.pressure} hPa</div></div>
      </div>
    </div>
    ${data.alerts && data.alerts.length > 0 ? `
      <div class="weather-alerts-section">
        <h3 style="margin-bottom:12px">⚠️ Weather Alerts</h3>
        ${data.alerts.map(a => `<div class="weather-alert-item">${a}</div>`).join('')}
      </div>
    ` : ''}
    <div class="weather-forecast">
      ${data.forecast.map(day => `
        <div class="forecast-day">
          <div class="fc-day">${day.day}</div>
          <div class="fc-icon">${day.icon}</div>
          <div class="fc-high">${day.high}°</div>
          <div class="fc-low">${day.low}°</div>
          <div class="fc-rain">💧${day.rain}%</div>
        </div>
      `).join('')}
    </div>
  `;
}

// ======== AI ADVISORY ========
function initAITab() {
  updateAIFarmStatus();
  const tips = [
    '🌱 Water early morning (5-7 AM) to reduce evaporation by 40%',
    '🦠 Inspect crops weekly for early disease signs',
    '🧪 Test soil health every 3 months for optimal nutrients',
    '📊 Keep a daily farm diary for better pattern recognition',
    '💰 Join Farmer Producer Organizations for better market prices'
  ];

  const tipsList = document.getElementById('ai-tips-list');
  if (tipsList) {
    tipsList.innerHTML = tips.map(tip => `<div class="tip-item">${tip}</div>`).join('');
  }
}

function updateAIFarmStatus() {
  const list = document.getElementById('ai-farm-status');
  if (!list || !State.farmData) return;
  const d = State.farmData;

  list.innerHTML = `
    <div class="ai-status-item">
      <span>Soil Moisture</span>
      <span class="ai-status-val" style="color:${d.soilMoisture < 40 ? 'var(--danger)' : 'var(--ok)'}">${d.soilMoisture?.toFixed(1)}%</span>
    </div>
    <div class="ai-status-item">
      <span>Temperature</span>
      <span class="ai-status-val">${d.temperature?.toFixed(1)}°C</span>
    </div>
    <div class="ai-status-item">
      <span>Crop Health</span>
      <span class="ai-status-val" style="color:var(--ok)">${d.cropHealth?.toFixed(1)}%</span>
    </div>
    <div class="ai-status-item">
      <span>Disease Risk</span>
      <span class="ai-status-val" style="color:${d.diseaseRisk > 60 ? 'var(--danger)' : 'var(--ok)'}">${d.diseaseRisk?.toFixed(1)}%</span>
    </div>
    <div class="ai-status-item">
      <span>Yield Forecast</span>
      <span class="ai-status-val" style="color:var(--gold)">${d.yieldPrediction?.toFixed(2)} t/ac</span>
    </div>
  `;
}

async function sendMessage() {
  const input = document.getElementById('chat-input');
  const query = input.value.trim();
  if (!query) return;

  addChatMessage(query, 'user');
  input.value = '';

  // Thinking animation
  const thinkEl = addChatMessage('🌿 Thinking...', 'ai', true);

  try {
    const result = await apiFetch('/ai-advice', 'POST', { query });
    thinkEl.remove();
    addChatMessage(result.response, 'ai', false, result.tip);
  } catch {
    thinkEl.remove();
    // Rule-based fallback
    const response = generateLocalAdvice(query);
    addChatMessage(response, 'ai');
  }
}

function generateLocalAdvice(query) {
  const q = query.toLowerCase();
  const d = State.farmData;

  if (q.includes('water') || q.includes('irrig') || q.includes('moisture') || q.includes('dry')) {
    return `Based on your soil moisture at ${d?.soilMoisture?.toFixed(1) || 55}%, I recommend: ${d?.soilMoisture < 40 ? '⚠️ Immediate irrigation needed! Irrigate for 45 minutes.' : '✅ Moisture is adequate. Next irrigation in 2 days.'} Use drip irrigation for best efficiency — saves 30-40% water.`;
  }
  if (q.includes('disease') || q.includes('leaf') || q.includes('wilt') || q.includes('yellow') || q.includes('spot')) {
    return `For leaf wilt/disease symptoms: 1) Apply neem oil spray (5ml/L) immediately. 2) Remove infected leaves. 3) Improve air circulation. 4) Apply copper-based fungicide after 3 days. Your current disease risk is ${d?.diseaseRisk?.toFixed(0) || 25}% — ${d?.diseaseRisk > 50 ? 'high! Act now!' : 'moderate, monitor closely.'}`;
  }
  if (q.includes('fertiliz') || q.includes('nutrient') || q.includes('npk') || q.includes('nitrogen')) {
    return `Fertilizer recommendation: Apply 50kg Urea + 25kg DAP per acre this week. Current soil NPK: N-${d?.nitrogen?.toFixed(0) || 32}, P-${d?.phosphorus?.toFixed(0) || 24}, K-${d?.potassium?.toFixed(0) || 40}. Consider Jeevamritham for organic boost — reduces chemical fertilizer cost by 40%.`;
  }
  if (q.includes('yield') || q.includes('harvest') || q.includes('produce')) {
    return `Your predicted yield is ${d?.yieldPrediction?.toFixed(2) || 3.5} tons/acre. Run the Yield Optimizer in the Yield tab for personalized recommendations. Current crop health at ${d?.cropHealth?.toFixed(0) || 80}% is ${d?.cropHealth > 70 ? 'good — maintain current practices!' : 'declining — immediate intervention needed!'}`;
  }
  return `Farm Status Update: Soil Moisture ${d?.soilMoisture?.toFixed(1) || 55}%, Temp ${d?.temperature?.toFixed(1) || 31}°C, Crop Health ${d?.cropHealth?.toFixed(1) || 80}%. Your farm is in ${d?.cropHealth > 70 ? 'good condition' : 'need of attention'}. Ask me about specific topics like irrigation, disease, or fertilizers for detailed advice!`;
}

function askQuestion(q) {
  document.getElementById('chat-input').value = q;
  sendMessage();
}

function addChatMessage(text, role, isTemp = false, tip = null) {
  const container = document.getElementById('chat-messages');
  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;
  div.innerHTML = `
    <div class="chat-avatar">${role === 'ai' ? '🤖' : '👨‍🌾'}</div>
    <div class="chat-bubble">
      <p>${text.replace(/\n/g, '<br>')}</p>
      ${tip ? `<div class="chat-tip">${tip}</div>` : ''}
    </div>
  `;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function startVoiceInput() {
  const btn = document.querySelector('.voice-btn');
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
    showToast('🎤 Voice input not supported in this browser', 'warning');
    return;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognition = new SpeechRecognition();
  recognition.lang = 'en-IN';
  recognition.interimResults = false;

  btn.classList.add('listening');
  recognition.start();

  recognition.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    document.getElementById('chat-input').value = transcript;
    btn.classList.remove('listening');
    sendMessage();
  };

  recognition.onerror = () => {
    btn.classList.remove('listening');
    showToast('🎤 Voice recognition failed, please type', 'warning');
  };

  recognition.onend = () => btn.classList.remove('listening');
}

// ======== ANALYTICS ========
function initAnalytics() {
  initHealthPieChart();
  initWeeklyIrrChart();
  initHealthTrendChart();
}

function initHealthPieChart() {
  const canvas = document.getElementById('health-pie-chart');
  if (!canvas || canvas._chartInstance) return;
  const ctx = canvas.getContext('2d');
  canvas._chartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Excellent', 'Good', 'Fair', 'Poor'],
      datasets: [{ data: [35, 40, 18, 7], backgroundColor: ['#66BB6A', '#2db547', '#FFB300', '#ef5350'], borderWidth: 0 }]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: {
        legend: { labels: { color: '#81C784', font: { size: 12 } } }
      }
    }
  });
}

function initWeeklyIrrChart() {
  const canvas = document.getElementById('weekly-irr-chart');
  if (!canvas || canvas._chartInstance) return;
  const ctx = canvas.getContext('2d');
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  canvas._chartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: days,
      datasets: [{ label: 'Liters Used', data: days.map(() => Math.floor(Math.random() * 300) + 150), backgroundColor: 'rgba(41,182,246,0.6)', borderRadius: 6 }]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { labels: { color: '#81C784' } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#81C784' } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#81C784' } }
      }
    }
  });
}

function initHealthTrendChart() {
  const canvas = document.getElementById('health-trend-chart');
  if (!canvas || canvas._chartInstance) return;
  const ctx = canvas.getContext('2d');
  const labels = Array.from({ length: 30 }, (_, i) => i === 29 ? 'Today' : (i % 5 === 0 ? `Day ${i + 1}` : ''));
  canvas._chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Crop Health %', data: labels.map((_, i) => Math.max(50, 70 + Math.sin(i / 3) * 15 + Math.random() * 10), 0.4), borderColor: '#66BB6A', backgroundColor: 'rgba(102,187,106,0.1)', tension: 0.4, fill: true, pointRadius: 0 },
        { label: 'Disease Risk %', data: labels.map((_, i) => Math.max(5, 25 + Math.cos(i / 4) * 20 + Math.random() * 8)), borderColor: '#ef5350', backgroundColor: 'rgba(239,83,80,0.1)', tension: 0.4, fill: true, pointRadius: 0 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { labels: { color: '#81C784' } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#81C784', maxTicksLimit: 8 } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#81C784' } }
      }
    }
  });
}

// ======== SETTINGS ========
function initSettings() {
  const user = State.user;
  const profile = document.getElementById('profile-details');
  if (!profile || !user) return;

  profile.innerHTML = `
    <div class="profile-row"><span class="profile-label">👤 Name</span><span class="profile-value">${user.name}</span></div>
    <div class="profile-row"><span class="profile-label">📧 Email</span><span class="profile-value">${user.email}</span></div>
    <div class="profile-row"><span class="profile-label">🌾 Farm</span><span class="profile-value">${user.farmName || 'My Farm'}</span></div>
    <div class="profile-row"><span class="profile-label">📏 Size</span><span class="profile-value">${user.farmSize || 5} acres</span></div>
    <div class="profile-row"><span class="profile-label">📍 Location</span><span class="profile-value">${user.location || 'Tamil Nadu'}</span></div>
    <div class="profile-row"><span class="profile-label">🌱 Crops</span><span class="profile-value">${(user.cropTypes || ['Paddy']).join(', ')}</span></div>
  `;
}

function calculateCost() {
  const size = parseFloat(document.getElementById('calc-size')?.value || 5);
  const sensors = parseInt(document.getElementById('calc-sensors')?.value || 4);
  const crop = document.getElementById('calc-crop')?.value || 'paddy';

  const yieldPerAcre = { paddy: 3.5, tomato: 15, sugarcane: 40, cotton: 0.4 };
  const pricePerUnit = { paddy: 18000, tomato: 25000, sugarcane: 3500, cotton: 65000 };

  const sensorCost = sensors * 800;
  const setupCost = 5000 + sensorCost;
  const monthlySubscription = 299;
  const annualCost = setupCost + (monthlySubscription * 12);

  const currentYield = yieldPerAcre[crop] * size;
  const optimizedYield = currentYield * 1.28;
  const yieldIncrease = optimizedYield - currentYield;
  const extraIncome = yieldIncrease * pricePerUnit[crop];
  const roi = ((extraIncome - annualCost) / annualCost * 100).toFixed(0);

  const results = document.getElementById('calc-results');
  if (!results) return;

  results.innerHTML = `
    <div class="calc-result-item"><span class="calc-label">Sensor Setup Cost</span><span class="calc-value">₹${sensorCost.toLocaleString('en-IN')}</span></div>
    <div class="calc-result-item"><span class="calc-label">Installation & Config</span><span class="calc-value">₹5,000</span></div>
    <div class="calc-result-item"><span class="calc-label">Monthly Subscription</span><span class="calc-value">₹299/month</span></div>
    <div class="calc-result-item"><span class="calc-label">Total Annual Cost</span><span class="calc-value">₹${annualCost.toLocaleString('en-IN')}</span></div>
    <div class="calc-result-item"><span class="calc-label">Expected Yield Increase</span><span class="calc-value green">+28% (${yieldIncrease.toFixed(1)} units)</span></div>
    <div class="calc-result-item"><span class="calc-label">Extra Annual Income</span><span class="calc-value green">₹${extraIncome.toLocaleString('en-IN')}</span></div>
    <div class="calc-result-item"><span class="calc-label">Net Profit (Year 1)</span><span class="calc-value gold">₹${(extraIncome - annualCost).toLocaleString('en-IN')}</span></div>
    <div class="calc-result-item"><span class="calc-label">ROI</span><span class="calc-value gold">${roi}%</span></div>
  `;
}

// ======== EXPORT CSV ========
function exportCSV() {
  if (!State.farmData) return showToast('No data to export', 'warning');
  const d = State.farmData;
  const csv = `Pasumai Nilam - Farm Data Export\nDate: ${new Date().toLocaleDateString()}\n\nMetric,Value\nSoil Moisture,${d.soilMoisture}%\nTemperature,${d.temperature}°C\nHumidity,${d.humidity}%\nSoil pH,${d.ph}\nNitrogen,${d.nitrogen}\nPhosphorus,${d.phosphorus}\nPotassium,${d.potassium}\nCrop Health,${d.cropHealth}%\nDisease Risk,${d.diseaseRisk}%\nYield Prediction,${d.yieldPrediction} tons/acre`;

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'pasumai-nilam-farm-data.csv';
  a.click();
  showToast('📥 CSV downloaded!', 'success');
}

// ======== UTILITIES ========
async function apiFetch(endpoint, method = 'GET', body = null) {
  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${State.token}`
    }
  };
  if (body) options.body = JSON.stringify(body);
  const res = await fetch(API + endpoint, options);
  if (!res.ok) throw new Error('API error: ' + res.status);
  return res.json();
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const icons = { success: '✅', error: '❌', warning: '⚠️' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || '📢'}</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function showModal(title, body) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = body;
  document.getElementById('modal-overlay').classList.add('open');
}
function closeModal() { document.getElementById('modal-overlay').classList.remove('open'); }

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  sidebar.classList.toggle('open');
}
function toggleMobileNav() {
  document.querySelector('.nav-links').style.display =
    document.querySelector('.nav-links').style.display === 'flex' ? 'none' : 'flex';
}

function updateClock() {
  const el = document.getElementById('topbar-time');
  if (el) {
    el.textContent = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }
}

function getTimeAgo(date) {
  const diff = Math.floor((Date.now() - new Date(date)) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function triggerConfetti() {
  const container = document.getElementById('confetti-container');
  const colors = ['#2db547', '#FFB300', '#29B6F6', '#ef5350', '#E040FB', '#FF6F00'];
  for (let i = 0; i < 80; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.cssText = `
      left: ${Math.random() * 100}%;
      top: ${-10 + Math.random() * -50}px;
      background: ${colors[Math.floor(Math.random() * colors.length)]};
      width: ${Math.random() * 10 + 5}px;
      height: ${Math.random() * 10 + 5}px;
      border-radius: ${Math.random() > 0.5 ? '50%' : '0'};
      animation-delay: ${Math.random() * 0.5}s;
      animation-duration: ${2 + Math.random() * 2}s;
    `;
    container.appendChild(piece);
    setTimeout(() => piece.remove(), 4000);
  }
}

// ======== PARTICLES ========
function initParticles() {
  const canvas = document.getElementById('particles-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  });

  const particles = [];
  const emojis = ['🌿', '🌾', '💧', '🌱', '✨', '🍃'];

  for (let i = 0; i < 25; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      emoji: emojis[Math.floor(Math.random() * emojis.length)],
      size: Math.random() * 14 + 10,
      opacity: Math.random() * 0.3 + 0.1,
      rotation: Math.random() * 360,
      rotSpeed: (Math.random() - 0.5) * 0.5
    });
  }

  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.rotSpeed;

      if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
      if (p.y < 0 || p.y > canvas.height) p.vy *= -1;

      ctx.save();
      ctx.globalAlpha = p.opacity;
      ctx.font = `${p.size}px sans-serif`;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation * Math.PI / 180);
      ctx.fillText(p.emoji, -p.size / 2, p.size / 2);
      ctx.restore();
    });
    requestAnimationFrame(animate);
  }
  animate();
}

// ======== COUNTER ANIMATION ========
function animateCounters() {
  const counters = document.querySelectorAll('.stat-num');
  counters.forEach(counter => {
    const target = parseInt(counter.dataset.target);
    const duration = 2000;
    const step = target / (duration / 16);
    let current = 0;
    const timer = setInterval(() => {
      current = Math.min(current + step, target);
      counter.textContent = Math.floor(current).toLocaleString('en-IN');
      if (current >= target) clearInterval(timer);
    }, 16);
  });
}
