const express = require('express');
const fetch = require('node-fetch');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Google Sheets CSV export URL
const SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1Ig9gbSVxcmAun_sUJdao--ri-96_83RIDBWsw6lfGmc/export?format=csv&gid=0';

// Simple CSV parser that handles quoted fields with commas
function parseCSV(text) {
  const lines = text.trim().split('\n');
  if (lines.length < 2) return [];

  // Parse a single CSV line respecting quoted fields
  function parseLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  }

  const headers = parseLine(lines[0]).map((h) => h.replace(/\r/g, '').trim());

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].replace(/\r/g, '').trim();
    if (!line) continue;
    const values = parseLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (values[idx] || '').trim();
    });
    // Only include rows that have at least a title and articleUrl
    if (obj.title && obj.articleUrl) {
      if (obj.image) {
        // Upgrade low-res CDN thumbnails (e.g. SQUARE_80) to high-res images (FREE_960)
        obj.image = obj.image.replace(/\/alternates\/(SQUARE_\d+|FREE_\d+|LANDSCAPE_\d+)\//i, '/alternates/FREE_960/');
      }
      rows.push(obj);
    }
  }
  return rows;
}

// Cache articles in memory to avoid repeated fetches
let cachedArticles = null;
let cacheTime = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

async function getArticles() {
  const now = Date.now();
  if (cachedArticles && now - cacheTime < CACHE_TTL) {
    return cachedArticles;
  }
  try {
    const res = await fetch(SHEET_CSV_URL, { timeout: 10000 });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    cachedArticles = parseCSV(text);
    cacheTime = now;
    console.log(`[NEWS] Loaded ${cachedArticles.length} articles from Google Sheets`);
    return cachedArticles;
  } catch (err) {
    console.error('[NEWS] Failed to fetch articles:', err.message);
    if (cachedArticles) return cachedArticles; // return stale cache on error
    return [];
  }
}

app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

// API endpoint — returns articles as JSON
app.get('/api/news', async (req, res) => {
  const articles = await getArticles();
  res.json({ count: articles.length, articles });
});

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Pre-warm cache on startup
getArticles().then(() => {
  app.listen(PORT, () => {
    console.log(`[NEWS] Server running on http://localhost:${PORT}`);
  });
});
