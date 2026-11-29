// Chat functionality
const API_BASE_URL = 'https://axeb226voy5hl6oy3uclwurrxm0cnboz.lambda-url.ap-northeast-1.on.aws';
const API_KEY_STORAGE = 'rsspresso_api_key';

// Elements
const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const apiKeyStatus = document.getElementById('api-key-status');
const setApiKeyBtn = document.getElementById('set-api-key');
const apiKeyModal = document.getElementById('api-key-modal');
const apiKeyInput = document.getElementById('api-key-input');
const saveApiKeyBtn = document.getElementById('save-api-key');
const cancelApiKeyBtn = document.getElementById('cancel-api-key');

// Action buttons
const actionBtns = document.querySelectorAll('.action-btn');

// Initialize
let apiKey = localStorage.getItem(API_KEY_STORAGE);
updateApiKeyStatus();

// Event Listeners
chatForm.addEventListener('submit', handleSendMessage);
setApiKeyBtn.addEventListener('click', () => openApiKeyModal());
saveApiKeyBtn.addEventListener('click', saveApiKey);
cancelApiKeyBtn.addEventListener('click', closeApiKeyModal);
apiKeyModal.addEventListener('click', (e) => {
  if (e.target === apiKeyModal) closeApiKeyModal();
});

actionBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const prompt = btn.getAttribute('data-prompt');
    chatInput.value = prompt;
    chatInput.focus();
  });
});

// Update API key status
function updateApiKeyStatus() {
  if (apiKey) {
    apiKeyStatus.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style="display: inline-block; margin-right: 8px;">
        <circle cx="8" cy="8" r="7" fill="#4CAF50" stroke="#2E7D32" stroke-width="1"/>
        <path d="M5 8l2 2 4-4" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <span>Configured</span>
    `;
    apiKeyStatus.classList.add('active');
  } else {
    apiKeyStatus.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style="display: inline-block; margin-right: 8px;">
        <circle cx="8" cy="8" r="7" fill="#FF9800" stroke="#F57C00" stroke-width="1"/>
        <path d="M8 4v5M8 11v1" stroke="white" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
      <span>Not configured</span>
    `;
    apiKeyStatus.classList.remove('active');
  }
}

// Modal functions
function openApiKeyModal() {
  apiKeyModal.classList.remove('hidden');
  apiKeyInput.value = apiKey || '';
  apiKeyInput.focus();
}

function closeApiKeyModal() {
  apiKeyModal.classList.add('hidden');
}

function saveApiKey() {
  const key = apiKeyInput.value.trim();
  if (key) {
    apiKey = key;
    localStorage.setItem(API_KEY_STORAGE, key);
    updateApiKeyStatus();
    closeApiKeyModal();
    addMessage('assistant', `
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" style="display: inline-block; margin-right: 8px; vertical-align: middle;">
        <circle cx="10" cy="10" r="9" fill="#4CAF50"/>
        <path d="M6 10l3 3 5-6" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      API key saved! You can now use all chat features.
    `);
  }
}

// Handle send message
async function handleSendMessage(e) {
  e.preventDefault();
  const message = chatInput.value.trim();
  if (!message) return;

  if (!apiKey) {
    addMessage('assistant', `
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" style="display: inline-block; margin-right: 8px; vertical-align: middle;">
        <circle cx="10" cy="10" r="9" fill="#FF9800"/>
        <path d="M10 6v6M10 14v1" stroke="white" stroke-width="2" stroke-linecap="round"/>
      </svg>
      Please set your API key first to use chat features.
    `);
    openApiKeyModal();
    return;
  }

  // Add user message
  addMessage('user', message);
  chatInput.value = '';
  
  // Show typing indicator
  const typingId = addTypingIndicator();
  
  try {
    // Determine intent and call appropriate API
    const response = await processMessage(message);
    removeTypingIndicator(typingId);
    
    if (response.type === 'feeds') {
      addMessage('assistant', response.text, response.feeds);
    } else if (response.type === 'articles') {
      addMessage('assistant', response.text, null, response.articles);
    } else {
      addMessage('assistant', response.text);
    }
  } catch (error) {
    removeTypingIndicator(typingId);
    const errorMsg = `
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" style="display: inline-block; margin-right: 8px; vertical-align: middle;">
        <circle cx="10" cy="10" r="9" fill="#F44336"/>
        <path d="M7 7l6 6M13 7l-6 6" stroke="white" stroke-width="2" stroke-linecap="round"/>
      </svg>
      Error: ${error.message}
    `;
    addMessage('assistant', errorMsg, null, null, true);
  }
}

// Process message and determine intent
async function processMessage(message) {
  const lowerMessage = message.toLowerCase();
  
  // Search catalog
  if (lowerMessage.includes('find') || lowerMessage.includes('search') || 
      lowerMessage.includes('feeds about') || lowerMessage.includes('feeds on')) {
    return await searchCatalog(message);
  }
  
  // Discover from URL
  if (lowerMessage.includes('discover') || lowerMessage.includes('http')) {
    const urlMatch = message.match(/(https?:\/\/[^\s]+)/);
    if (urlMatch) {
      return await discoverFeeds(urlMatch[1]);
    }
  }
  
  // Show articles
  if (lowerMessage.includes('article') || lowerMessage.includes('digest') || 
      lowerMessage.includes('recent') || lowerMessage.includes('new')) {
    return await getDigest();
  }
  
  // Health check
  if (lowerMessage.includes('health') || lowerMessage.includes('dead') || 
      lowerMessage.includes('failing')) {
    return await checkHealth();
  }
  
  // List subscriptions
  if (lowerMessage.includes('subscription') || lowerMessage.includes('my feeds')) {
    return await listSubscriptions();
  }
  
  // Default: search catalog
  return await searchCatalog(message);
}

// API Functions
async function searchCatalog(query) {
  // Extract topic from query
  const topics = ['rust', 'javascript', 'python', 'ai', 'typescript', 'web', 'programming'];
  let topic = '';
  for (const t of topics) {
    if (query.toLowerCase().includes(t)) {
      topic = t;
      break;
    }
  }
  
  const response = await callMCP('search_catalog', { 
    topic: topic || query,
    limit: 5 
  });
  
  const content = JSON.parse(response.content[0].text);
  
  if (content.feeds && content.feeds.length > 0) {
    return {
      type: 'feeds',
      text: `Found ${content.feeds.length} feeds${topic ? ` about "${topic}"` : ''}:`,
      feeds: content.feeds
    };
  } else {
    return {
      type: 'text',
      text: `No feeds found${topic ? ` for "${topic}"` : ''}. Try a different topic or use "discover" to find feeds from a website.`
    };
  }
}

async function discoverFeeds(url) {
  const response = await callMCP('discover_feeds', { url });
  const content = JSON.parse(response.content[0].text);
  
  if (content.feeds && content.feeds.length > 0) {
    return {
      type: 'feeds',
      text: `Discovered ${content.feeds.length} feeds from ${url}:`,
      feeds: content.feeds
    };
  } else {
    return {
      type: 'text',
      text: `No feeds found at ${url}. The site might not have an RSS feed.`
    };
  }
}

async function getDigest() {
  const response = await callMCP('get_digest', { limit: 5 });
  const content = JSON.parse(response.content[0].text);
  
  if (content.articles && content.articles.length > 0) {
    return {
      type: 'articles',
      text: `Here are your recent articles (${content.articles.length}):`,
      articles: content.articles
    };
  } else {
    return {
      type: 'text',
      text: 'No articles found. Try subscribing to some feeds first!'
    };
  }
}

async function checkHealth() {
  const response = await callMCP('list_subscriptions', {});
  const content = JSON.parse(response.content[0].text);
  
  if (content.feeds && content.feeds.length > 0) {
    const failing = content.feeds.filter(f => f.health !== 'healthy');
    if (failing.length > 0) {
      return {
        type: 'feeds',
        text: `Found ${failing.length} feeds with issues:`,
        feeds: failing
      };
    } else {
      return {
        type: 'text',
        text: '✅ All your subscribed feeds are healthy!'
      };
    }
  } else {
    return {
      type: 'text',
      text: 'You have no subscriptions yet. Try searching for feeds to subscribe!'
    };
  }
}

async function listSubscriptions() {
  const response = await callMCP('list_subscriptions', {});
  const content = JSON.parse(response.content[0].text);
  
  if (content.feeds && content.feeds.length > 0) {
    return {
      type: 'feeds',
      text: `Your subscriptions (${content.feeds.length}):`,
      feeds: content.feeds
    };
  } else {
    return {
      type: 'text',
      text: 'You have no subscriptions yet. Try searching for feeds to subscribe!'
    };
  }
}

// Call MCP API
async function callMCP(tool, args) {
  const response = await fetch(`${API_BASE_URL}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: {
        name: tool,
        arguments: args
      }
    })
  });
  
  if (!response.ok) {
    throw new Error(`API error: ${response.statusText}`);
  }
  
  const data = await response.json();
  
  if (data.error) {
    throw new Error(data.error.message);
  }
  
  return data.result;
}

// UI Functions
function addMessage(role, text, feeds = null, articles = null, isError = false) {
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${role}`;
  
  const avatarDiv = document.createElement('div');
  avatarDiv.className = 'message-avatar';
  
  if (role === 'assistant') {
    // Custom SVG icon for assistant
    avatarDiv.innerHTML = `
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="12" cy="12" r="10" stroke="#D4A373" stroke-width="1.5" fill="#FEFAE0"/>
        <path d="M8 12h8M12 8v8" stroke="#FF6B35" stroke-width="1.5"/>
        <circle cx="10" cy="14" r="1" fill="#D4A373"/>
      </svg>
    `;
  } else {
    // Custom SVG icon for user
    avatarDiv.innerHTML = `
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="12" cy="8" r="4" fill="white"/>
        <path d="M4 20c0-4 3.5-7 8-7s8 3 8 7" stroke="white" stroke-width="2" fill="white"/>
      </svg>
    `;
  }
  
  const contentDiv = document.createElement('div');
  contentDiv.className = 'message-content';
  
  const textDiv = document.createElement('div');
  textDiv.className = `message-text ${isError ? 'error' : ''}`;
  
  // Add text
  const textP = document.createElement('p');
  textP.innerHTML = text; // Allow HTML for custom icons
  textDiv.appendChild(textP);
  
  // Add feeds if present
  if (feeds && feeds.length > 0) {
    feeds.forEach(feed => {
      const feedCard = createFeedCard(feed);
      textDiv.appendChild(feedCard);
    });
  }
  
  // Add articles if present
  if (articles && articles.length > 0) {
    articles.forEach(article => {
      const articleCard = createArticleCard(article);
      textDiv.appendChild(articleCard);
    });
  }
  
  contentDiv.appendChild(textDiv);
  messageDiv.appendChild(avatarDiv);
  messageDiv.appendChild(contentDiv);
  chatMessages.appendChild(messageDiv);
  
  // Scroll to bottom
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function createFeedCard(feed) {
  const card = document.createElement('div');
  card.className = 'feed-card-chat';
  
  const title = document.createElement('h4');
  title.textContent = feed.title || feed.url;
  card.appendChild(title);
  
  if (feed.url) {
    const url = document.createElement('div');
    url.className = 'feed-url';
    url.textContent = feed.url;
    card.appendChild(url);
  }
  
  if (feed.description) {
    const desc = document.createElement('p');
    desc.textContent = feed.description;
    desc.style.fontSize = '0.85rem';
    desc.style.color = '#606C38';
    desc.style.marginTop = '0.5rem';
    card.appendChild(desc);
  }
  
  if (feed.topics && feed.topics.length > 0) {
    const topicsDiv = document.createElement('div');
    topicsDiv.className = 'feed-topics';
    feed.topics.forEach(topic => {
      const tag = document.createElement('span');
      tag.className = 'topic-tag';
      tag.textContent = topic;
      topicsDiv.appendChild(tag);
    });
    card.appendChild(topicsDiv);
  }
  
  if (feed.health) {
    const health = document.createElement('div');
    health.style.marginTop = '0.5rem';
    health.style.fontSize = '0.85rem';
    health.style.display = 'flex';
    health.style.alignItems = 'center';
    health.style.gap = '0.5rem';
    
    let icon = '';
    if (feed.health === 'healthy') {
      icon = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="7" fill="#4CAF50"/><path d="M5 8l2 2 4-4" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    } else if (feed.health === 'stale') {
      icon = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="7" fill="#FF9800"/><path d="M8 4v5M8 11v1" stroke="white" stroke-width="1.5" stroke-linecap="round"/></svg>`;
    } else {
      icon = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="7" fill="#F44336"/><path d="M5 5l6 6M11 5l-6 6" stroke="white" stroke-width="1.5" stroke-linecap="round"/></svg>`;
    }
    
    health.innerHTML = `${icon}<span>${feed.health}</span>`;
    card.appendChild(health);
  }
  
  return card;
}

function createArticleCard(article) {
  const card = document.createElement('div');
  card.className = 'article-card-chat';
  
  const title = document.createElement('h4');
  title.textContent = article.title;
  card.appendChild(title);
  
  if (article.published_at || article.feed_title) {
    const meta = document.createElement('div');
    meta.className = 'article-meta';
    const parts = [];
    if (article.feed_title) parts.push(article.feed_title);
    if (article.published_at) {
      const date = new Date(article.published_at);
      parts.push(date.toLocaleDateString());
    }
    meta.textContent = parts.join(' • ');
    card.appendChild(meta);
  }
  
  if (article.summary) {
    const summary = document.createElement('div');
    summary.className = 'article-summary';
    summary.textContent = article.summary;
    card.appendChild(summary);
  }
  
  if (article.url) {
    const link = document.createElement('a');
    link.className = 'article-link';
    link.href = article.url;
    link.target = '_blank';
    link.textContent = 'Read more →';
    card.appendChild(link);
  }
  
  return card;
}

function addTypingIndicator() {
  const id = `typing-${Date.now()}`;
  const messageDiv = document.createElement('div');
  messageDiv.id = id;
  messageDiv.className = 'message assistant';
  
  const avatarDiv = document.createElement('div');
  avatarDiv.className = 'message-avatar';
  avatarDiv.innerHTML = `
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="#D4A373" stroke-width="1.5" fill="#FEFAE0"/>
      <path d="M8 12h8M12 8v8" stroke="#FF6B35" stroke-width="1.5"/>
      <circle cx="10" cy="14" r="1" fill="#D4A373"/>
    </svg>
  `;
  
  const contentDiv = document.createElement('div');
  contentDiv.className = 'message-content';
  
  const textDiv = document.createElement('div');
  textDiv.className = 'message-text';
  
  const typingDiv = document.createElement('div');
  typingDiv.className = 'typing-indicator';
  typingDiv.innerHTML = '<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>';
  
  textDiv.appendChild(typingDiv);
  contentDiv.appendChild(textDiv);
  messageDiv.appendChild(avatarDiv);
  messageDiv.appendChild(contentDiv);
  chatMessages.appendChild(messageDiv);
  
  chatMessages.scrollTop = chatMessages.scrollHeight;
  
  return id;
}

function removeTypingIndicator(id) {
  const element = document.getElementById(id);
  if (element) {
    element.remove();
  }
}
