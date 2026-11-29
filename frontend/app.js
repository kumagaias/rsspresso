/**
 * rsspresso Frontend JavaScript
 */

const API_BASE = 'https://api.rsspresso.kumagaias.com';

// Key generation
document.getElementById('generate-key').addEventListener('click', async () => {
  const button = document.getElementById('generate-key');
  button.disabled = true;
  button.textContent = 'Generating...';

  try {
    const response = await fetch(`${API_BASE}/v1/keys`, {
      method: 'POST',
    });

    if (!response.ok) {
      throw new Error('Failed to generate key');
    }

    const data = await response.json();
    const key = data.key;

    document.getElementById('api-key').textContent = key;
    document.getElementById('key-display').classList.remove('hidden');

    localStorage.setItem('rsspresso_key', key);
    updateKiroConfig(key);

    button.textContent = 'Key Generated!';
  } catch (error) {
    alert('Error generating key: ' + error.message);
    button.disabled = false;
    button.textContent = 'Generate Key';
  }
});

// Update Kiro config with API key
function updateKiroConfig(key) {
  const config = {
    mcpServers: {
      rsspresso: {
        url: `${API_BASE}/mcp`,
        headers: {
          Authorization: `Bearer ${key}`,
        },
      },
    },
  };

  document.getElementById('kiro-config').textContent = JSON.stringify(config, null, 2);
}

// Copy key to clipboard
document.getElementById('copy-key').addEventListener('click', async () => {
  const key = document.getElementById('api-key').textContent;
  
  try {
    await navigator.clipboard.writeText(key);
    const button = document.getElementById('copy-key');
    const originalText = button.textContent;
    button.textContent = '✅ Copied!';
    setTimeout(() => {
      button.textContent = originalText;
    }, 2000);
  } catch (error) {
    alert('Failed to copy: ' + error.message);
  }
});

// Copy Kiro config to clipboard
document.getElementById('copy-kiro').addEventListener('click', async () => {
  const config = document.getElementById('kiro-config').textContent;
  
  try {
    await navigator.clipboard.writeText(config);
    const button = document.getElementById('copy-kiro');
    const originalText = button.textContent;
    button.textContent = '✅ Copied!';
    setTimeout(() => {
      button.textContent = originalText;
    }, 2000);
  } catch (error) {
    alert('Failed to copy: ' + error.message);
  }
});

// Load catalog
async function loadCatalog(filters = {}) {
  const container = document.getElementById('catalog-list');
  container.innerHTML = '<div class="loading">Loading catalog...</div>';

  const params = new URLSearchParams();
  if (filters.topic) params.append('topic', filters.topic);
  if (filters.lang) params.append('lang', filters.lang);

  try {
    const response = await fetch(`${API_BASE}/v1/catalog?${params}`);
    
    if (!response.ok) {
      throw new Error('Failed to load catalog');
    }

    const data = await response.json();
    const feeds = data.items || [];

    if (feeds.length === 0) {
      container.innerHTML = '<div class="loading">No feeds found. Try different filters or contribute by using the submit_feed tool!</div>';
      return;
    }

    container.innerHTML = feeds
      .map(
        (feed) => `
      <div class="feed-card ${feed.status}">
        <h3>${escapeHtml(feed.title)}</h3>
        <div class="feed-meta">
          <span><strong>Topics:</strong> ${feed.topics.join(', ')}</span>
          <span><strong>Language:</strong> ${feed.lang}</span>
          <span><strong>Status:</strong> <span class="status-badge">${feed.status}</span></span>
          <span><strong>Subscribers:</strong> ${feed.subscribers}</span>
        </div>
        <a href="${escapeHtml(feed.url)}" target="_blank" rel="noopener noreferrer">View Feed</a>
      </div>
    `
      )
      .join('');
  } catch (error) {
    container.innerHTML = `<div class="loading">Error loading catalog: ${escapeHtml(error.message)}</div>`;
  }
}

// Load graveyard
async function loadGraveyard() {
  const container = document.getElementById('graveyard-list');
  container.innerHTML = '<div class="loading">Loading graveyard...</div>';

  try {
    const response = await fetch(`${API_BASE}/v1/graveyard`);
    
    if (!response.ok) {
      throw new Error('Failed to load graveyard');
    }

    const data = await response.json();
    const feeds = data.items || [];
    const stats = data.stats || {};

    // Update stats
    document.getElementById('dead-count').textContent = stats.totalDead || 0;
    document.getElementById('revived-count').textContent = stats.totalRevived || 0;
    document.getElementById('resurrection-rate').textContent = `${stats.resurrectionRate || 0}%`;

    if (feeds.length === 0) {
      container.innerHTML = '<div class="loading">No dead feeds yet. The resurrection system is working!</div>';
      return;
    }

    container.innerHTML = feeds
      .map(
        (feed) => `
      <div class="feed-card dead">
        <h3>🪦 ${escapeHtml(feed.title)}</h3>
        <div class="feed-meta">
          <span><strong>Site:</strong> <a href="${escapeHtml(feed.siteUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(feed.siteUrl)}</a></span>
          <span><strong>Last Post:</strong> ${formatDate(feed.lastItemAt)}</span>
          <span><strong>Tombstoned:</strong> ${formatDate(feed.tombstonedAt)}</span>
        </div>
      </div>
    `
      )
      .join('');
  } catch (error) {
    container.innerHTML = `<div class="loading">Error loading graveyard: ${escapeHtml(error.message)}</div>`;
  }
}

// Filter handlers
document.getElementById('topic-filter').addEventListener('change', (e) => {
  loadCatalog({
    topic: e.target.value,
    lang: document.getElementById('lang-filter').value,
  });
});

document.getElementById('lang-filter').addEventListener('change', (e) => {
  loadCatalog({
    topic: document.getElementById('topic-filter').value,
    lang: e.target.value,
  });
});

// Language toggle (simplified - just changes button text)
document.getElementById('lang-toggle').addEventListener('click', (e) => {
  const button = e.target;
  if (button.textContent === 'EN') {
    button.textContent = 'JP';
    // Would implement full i18n here
  } else {
    button.textContent = 'EN';
  }
});

// Utility functions
function escapeHtml(unsafe) {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatDate(timestamp) {
  if (!timestamp) return 'Unknown';
  const date = new Date(timestamp);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
  // Check for existing key
  const savedKey = localStorage.getItem('rsspresso_key');
  if (savedKey) {
    document.getElementById('api-key').textContent = savedKey;
    document.getElementById('key-display').classList.remove('hidden');
    document.getElementById('generate-key').textContent = 'Key Already Generated';
    document.getElementById('generate-key').disabled = true;
    updateKiroConfig(savedKey);
  }

  // Load catalog and graveyard
  loadCatalog();
  loadGraveyard();

  // Smooth scrolling for anchor links
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', function (e) {
      e.preventDefault();
      const target = document.querySelector(this.getAttribute('href'));
      if (target) {
        target.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }
    });
  });
});
