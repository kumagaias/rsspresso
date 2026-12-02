/**
 * rsspresso Frontend JavaScript
 */

const API_BASE = '';

// Copy Kiro config to clipboard
document.getElementById('copy-kiro')?.addEventListener('click', async () => {
  const config = document.getElementById('kiro-config').textContent;
  
  try {
    await navigator.clipboard.writeText(config);
    const button = document.getElementById('copy-kiro');
    const originalText = button.textContent;
    button.textContent = 'Copied';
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
      <div class="feed-card ${escapeHtml(feed.status || 'unknown')}">
        <h3>${escapeHtml(feed.title)}</h3>
        <p class="feed-description">${escapeHtml(feed.description || '')}</p>
        <div class="feed-meta">
          <span><strong>Topics:</strong> ${escapeHtml(Array.isArray(feed.topics) ? feed.topics.join(', ') : '')}</span>
          <span><strong>Language:</strong> ${escapeHtml(feed.lang || 'Unknown')}</span>
          <span><strong>Status:</strong> <span class="status-badge">${escapeHtml(feed.status || 'unknown')}</span></span>
          <span><strong>Subscribers:</strong> ${escapeHtml(feed.subscribers ?? 0)}</span>
        </div>
        <a href="${safeCatalogUrl(feed.url)}" target="_blank" rel="noopener noreferrer">View Feed</a>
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
        <h3>${escapeHtml(feed.title)}</h3>
        <div class="feed-meta">
          <span><strong>Site:</strong> <a href="${safeCatalogUrl(feed.siteUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(feed.siteUrl || '')}</a></span>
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

// Utility functions
function escapeHtml(unsafe) {
  return String(unsafe ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function safeCatalogUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      ? escapeHtml(url.href)
      : '#';
  } catch {
    return '#';
  }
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
