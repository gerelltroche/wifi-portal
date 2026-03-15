require('dotenv').config();
const express = require('express');
const axios = require('axios');
const https = require('https');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORTAL_PORT || 8880;

// Read face.jpg and base64-encode it at startup
let faceBase64 = '';
const facePath = path.join(__dirname, 'face.jpg');
if (fs.existsSync(facePath)) {
  const faceBuffer = fs.readFileSync(facePath);
  faceBase64 = faceBuffer.toString('base64');
  console.log(`[+] face.jpg loaded (${(faceBuffer.length / 1024).toFixed(1)} KB)`);
} else {
  console.warn('[!] face.jpg not found — portal will show placeholder');
}

// Axios instance that ignores self-signed certs
const unifiApi = axios.create({
  baseURL: `https://${process.env.UNIFI_HOST}`,
  httpsAgent: new https.Agent({ rejectUnauthorized: false }),
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

// Store the session cookie across requests
let unifiCookie = null;

async function unifiLogin() {
  try {
    const res = await unifiApi.post('/api/auth/login', {
      username: process.env.UNIFI_USERNAME,
      password: process.env.UNIFI_PASSWORD,
    });
    const setCookie = res.headers['set-cookie'];
    if (setCookie) {
      unifiCookie = setCookie.map(c => c.split(';')[0]).join('; ');
    }
    console.log('[+] UniFi controller login successful');
    return true;
  } catch (err) {
    console.error('[-] UniFi login failed:', err.message);
    return false;
  }
}

async function authorizeGuest(mac, minutes = 480) {
  // Re-login if we don't have a session
  if (!unifiCookie) {
    const ok = await unifiLogin();
    if (!ok) throw new Error('Failed to authenticate with UniFi controller');
  }

  try {
    const res = await unifiApi.post(
      '/proxy/network/api/s/default/cmd/stamgr',
      { cmd: 'authorize-guest', mac, minutes },
      { headers: { Cookie: unifiCookie } }
    );
    return res.data;
  } catch (err) {
    // Session may have expired — retry once
    if (err.response && err.response.status === 401) {
      console.log('[*] Session expired, re-authenticating...');
      unifiCookie = null;
      const ok = await unifiLogin();
      if (!ok) throw new Error('Re-authentication failed');
      const res = await unifiApi.post(
        '/proxy/network/api/s/default/cmd/stamgr',
        { cmd: 'authorize-guest', mac, minutes },
        { headers: { Cookie: unifiCookie } }
      );
      return res.data;
    }
    throw err;
  }
}

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// Endpoint to serve the base64 face image
app.get('/api/face', (req, res) => {
  res.json({ image: faceBase64 });
});

// Guest authorization endpoint
app.post('/api/authorize', async (req, res) => {
  const { mac } = req.body;

  if (!mac) {
    return res.status(400).json({ success: false, error: 'Missing MAC address' });
  }

  // Basic MAC address format validation
  if (!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(mac)) {
    return res.status(400).json({ success: false, error: 'Invalid MAC address format' });
  }

  try {
    console.log(`[+] Authorizing guest: ${mac}`);
    const result = await authorizeGuest(mac);
    console.log(`[+] Guest authorized: ${mac}`);
    res.json({ success: true, data: result });
  } catch (err) {
    console.error(`[-] Authorization failed for ${mac}:`, err.message);
    res.status(500).json({ success: false, error: 'Authorization failed' });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n=== WiFi Portal Server ===`);
  console.log(`[+] Listening on http://0.0.0.0:${PORT}`);
  console.log(`[+] UniFi Host: ${process.env.UNIFI_HOST || 'NOT SET'}`);
  console.log(`[+] Face image: ${faceBase64 ? 'loaded' : 'missing'}\n`);
});
