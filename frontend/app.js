/**
 * rsspresso Frontend JavaScript
 */

const API_BASE = '';

const mcpTabs = [...document.querySelectorAll('[data-mcp-client]')];
const mcpExamples = {
  kiro: { path: '~/.kiro/settings/mcp.json', value: document.getElementById('kiro-config')?.textContent },
  codex: { path: '~/.codex/config.toml', value: '[mcp_servers.rsspresso]\nurl = "https://api.rsspresso.kumagaias.com/mcp"\nbearer_token_env_var = "RSSPRESSO_API_TOKEN"' },
  claude: { path: '.mcp.json', value: JSON.stringify({ mcpServers: { rsspresso: { type: 'http', url: 'https://api.rsspresso.kumagaias.com/mcp', headers: { Authorization: 'Bearer ${RSSPRESSO_API_TOKEN}' } } } }, null, 2) },
};
function selectMcpTab(tab) {
  const example = mcpExamples[tab.dataset.mcpClient];
  mcpTabs.forEach(item => { const selected = item === tab; item.setAttribute('aria-selected', String(selected)); item.tabIndex = selected ? 0 : -1; });
  document.getElementById('kiro-config').textContent = example.value;
  document.querySelector('#mcp-config-path code').textContent = example.path;
}
mcpTabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectMcpTab(tab));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const next = mcpTabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + mcpTabs.length) % mcpTabs.length];
    selectMcpTab(next); next.focus();
  });
});

// Copy Kiro config to clipboard
document.getElementById('copy-kiro')?.addEventListener('click', async () => {
  const config = document.getElementById('kiro-config').textContent;
  
  try {
    await navigator.clipboard.writeText(config);
    const button = document.getElementById('copy-kiro');
    const originalText = button.textContent;
    button.textContent = RsspressoI18n.t('copied');
    setTimeout(() => {
      button.textContent = originalText;
    }, 2000);
  } catch (error) {
    alert('Failed to copy: ' + error.message);
  }
});

// Load catalog
let catalogFilters = {};
let catalogOffsets = [undefined];
let catalogPage = 0;
let catalogNext;
let catalogRequest = 0;
let catalogCount;
let catalogActiveTotal;

function showCatalogReady() {
  const label = document.getElementById('catalog-ready');
  if (!Number.isInteger(catalogActiveTotal)) return;
  label.textContent = RsspressoI18n.t('catalogReady', { count: new Intl.NumberFormat(RsspressoI18n.language).format(catalogActiveTotal) });
  label.hidden = false;
}
fetch(`${API_BASE}/v1/catalog/count?status=active`).then(response => response.ok ? response.json() : null).then(data => {
  if (Number.isInteger(data?.count)) { catalogActiveTotal = data.count; showCatalogReady(); }
}).catch(() => {});
document.addEventListener('rsspresso:language', showCatalogReady);

function showCatalogPage() {
  document.getElementById('catalog-page').textContent = Number.isInteger(catalogCount)
    ? RsspressoI18n.t('pageTotal', { page: catalogPage + 1, pages: Math.max(1, Math.ceil(catalogCount / 12)), count: catalogCount })
    : RsspressoI18n.t('page', { page: catalogPage + 1 });
}

async function loadCatalog(filters = {}, offset) {
  const request = ++catalogRequest;
  const container = document.getElementById('catalog-list');
  container.innerHTML = `<div class="loading">${escapeHtml(RsspressoI18n.t('loadingCatalog'))}</div>`;
  document.getElementById('catalog-prev').disabled = true;
  document.getElementById('catalog-next').disabled = true;

  const params = new URLSearchParams();
  if (filters.topic) params.append('topic', filters.topic);
  if (filters.lang) params.append('lang', filters.lang);
  params.append('status', filters.status || 'active');
  params.append('limit', '12');
  if (offset) params.append('offset', offset);

  try {
    const response = await fetch(`${API_BASE}/v1/catalog?${params}`);
    
    if (!response.ok) {
      throw new Error('Failed to load catalog');
    }

    const data = await response.json();
    if (request !== catalogRequest) return;
    const feeds = data.items || [];
    catalogNext = data.nextOffset;
    document.getElementById('catalog-prev').disabled = catalogPage === 0;
    document.getElementById('catalog-next').disabled = !catalogNext;
    showCatalogPage();

    if (feeds.length === 0) {
      container.innerHTML = `<div class="loading">${escapeHtml(RsspressoI18n.t('noFeeds'))}</div>`;
      return;
    }

    container.innerHTML = feeds
      .map(
        (feed) => `
      <div class="feed-card ${escapeHtml(feed.status || 'unknown')}">
        <h3>${escapeHtml(feed.title)}</h3>
        <p class="feed-description">${escapeHtml(feed.description || '')}</p>
        <div class="feed-meta">
          <span><strong>${escapeHtml(RsspressoI18n.t('topics'))}:</strong> ${escapeHtml(Array.isArray(feed.topics) ? feed.topics.join(', ') : '')}</span>
          <span><strong>${escapeHtml(RsspressoI18n.t('feedLanguage'))}:</strong> ${escapeHtml(feed.lang || '')}</span>
          <span><strong>${escapeHtml(RsspressoI18n.t('status'))}:</strong> <span class="status-badge">${escapeHtml(RsspressoI18n.t(feed.status === 'active' ? 'active' : 'inactive'))}</span></span>
          <span><strong>${escapeHtml(RsspressoI18n.t('subscribers'))}:</strong> ${escapeHtml(feed.subscribers ?? 0)}</span>
        </div>
        <a href="${safeCatalogUrl(feed.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(RsspressoI18n.t('viewFeed'))}</a>
      </div>
    `
      )
      .join('');
  } catch (error) {
    if (request !== catalogRequest) return;
    container.innerHTML = `<div class="loading">${escapeHtml(RsspressoI18n.t('catalogError'))}</div>`;
    document.getElementById('catalog-prev').disabled = catalogPage === 0;
  }
}

function resetCatalog(filters) {
  catalogFilters = filters;
  catalogOffsets = [undefined];
  catalogPage = 0;
  catalogNext = undefined;
  catalogCount = undefined;
  loadCatalogCount(filters);
  loadCatalog(catalogFilters);
}

async function loadCatalogCount(filters) {
  const params = new URLSearchParams();
  if (filters.topic) params.set('topic', filters.topic);
  if (filters.lang) params.set('lang', filters.lang);
  params.set('status', filters.status || 'active');
  const expected = JSON.stringify(filters);
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/count?${params}`);
    const data = await response.json();
    if (response.ok && expected === JSON.stringify(catalogFilters) && Number.isInteger(data.count)) {
      catalogCount = data.count;
      showCatalogPage();
    }
  } catch { /* Keep the current page usable if the count is unavailable. */ }
}

document.getElementById('catalog-prev').addEventListener('click', () => {
  if (catalogPage === 0) return;
  catalogPage--;
  loadCatalog(catalogFilters, catalogOffsets[catalogPage]);
});
document.getElementById('catalog-next').addEventListener('click', () => {
  if (!catalogNext) return;
  catalogOffsets = catalogOffsets.slice(0, catalogPage + 1);
  catalogOffsets.push(catalogNext);
  catalogPage++;
  loadCatalog(catalogFilters, catalogNext);
});

// Reset paging whenever a filter changes.
function updateCatalogFilters() {
  resetCatalog({
    topic: document.getElementById('topic-filter').value,
    lang: document.getElementById('lang-filter').value,
    status: document.getElementById('status-filter').value,
  });
}
for (const id of ['topic-filter', 'lang-filter', 'status-filter']) {
  document.getElementById(id).addEventListener('change', updateCatalogFilters);
}
document.addEventListener('rsspresso:language', () => loadCatalog(catalogFilters, catalogOffsets[catalogPage]));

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
  loadCatalog();
  loadCatalogCount(catalogFilters);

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
