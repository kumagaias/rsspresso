// Hero Chat functionality (embedded in homepage)
// Uses server-side Bedrock endpoint - no API key required
const CHAT_API_URL = 'https://axeb226voy5hl6oy3uclwurrxm0cnboz.lambda-url.ap-northeast-1.on.aws/v1/chat';

// Elements
const heroForm = document.getElementById('hero-chat-form');
const heroInput = document.getElementById('hero-chat-input');
const heroMessages = document.getElementById('hero-chat-messages');

let conversationId = null;

// Event Listeners
if (heroForm) {
  heroForm.addEventListener('submit', handleHeroChat);
}

async function handleHeroChat(e) {
  e.preventDefault();
  const message = heroInput.value.trim();
  if (!message) return;

  // Add user message
  addHeroMessage('user', message);
  heroInput.value = '';

  // Show typing
  const typingId = addHeroTyping();

  try {
    const response = await fetch(CHAT_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message,
        conversation_id: conversationId,
      }),
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to get response');
    }
    
    const data = await response.json();
    removeHeroTyping(typingId);
    
    // Update conversation ID
    conversationId = data.conversation_id;
    
    // Display response
    let html = `<p>${data.response}</p>`;
    
    // Add feeds if present
    if (data.feeds && data.feeds.length > 0) {
      data.feeds.slice(0, 3).forEach(feed => {
        html += createHeroFeedCard(feed);
      });
      if (data.feeds.length > 3) {
        html += `<p style="margin-top: 0.75rem; font-size: 0.85rem; opacity: 0.8;">...and ${data.feeds.length - 3} more. <a href="chat.html" style="color: #BC6C25; font-weight: 600;">View all in Chat →</a></p>`;
      }
    }
    
    addHeroMessage('assistant', html);
  } catch (error) {
    removeHeroTyping(typingId);
    const errorMsg = error.message.includes('Rate limit') 
      ? 'Rate limit exceeded. Please try again in an hour.'
      : `Error: ${error.message}`;
    addHeroMessage('assistant', `<p style="color: #C62828;">${errorMsg}</p>`);
  }
}


function addHeroMessage(role, html) {
  const messageDiv = document.createElement('div');
  messageDiv.className = `hero-message ${role}`;
  
  const avatarDiv = document.createElement('div');
  avatarDiv.className = 'hero-message-avatar';
  
  if (role === 'assistant') {
    avatarDiv.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M4 7h12v8c0 1.5-1.2 2.5-2.5 2.5h-7C5.2 17.5 4 16.5 4 15V7z" fill="#FEFAE0" stroke="#D4A373" stroke-width="1.2"/>
        <path d="M16 9h1c.8 0 1.5.7 1.5 1.5s-.7 1.5-1.5 1.5h-1" stroke="#D4A373" stroke-width="1.2" stroke-linecap="round"/>
        <ellipse cx="9" cy="12" rx="1" ry="1.5" fill="#D4A373"/>
      </svg>
    `;
  } else {
    avatarDiv.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="10" cy="7" r="3" fill="white"/>
        <path d="M3 17c0-3 2.5-5 7-5s7 2 7 5" stroke="white" stroke-width="2" fill="white"/>
      </svg>
    `;
  }
  
  const textDiv = document.createElement('div');
  textDiv.className = 'hero-message-text';
  textDiv.innerHTML = html;
  
  messageDiv.appendChild(avatarDiv);
  messageDiv.appendChild(textDiv);
  heroMessages.appendChild(messageDiv);
  
  heroMessages.scrollTop = heroMessages.scrollHeight;
}

function createHeroFeedCard(feed) {
  return `
    <div class="hero-feed-card">
      <h4>${feed.title || feed.url}</h4>
      <div class="feed-url">${feed.url}</div>
    </div>
  `;
}

function addHeroTyping() {
  const id = `hero-typing-${Date.now()}`;
  const html = `
    <div id="${id}" class="hero-message assistant">
      <div class="hero-message-avatar">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M4 7h12v8c0 1.5-1.2 2.5-2.5 2.5h-7C5.2 17.5 4 16.5 4 15V7z" fill="#FEFAE0" stroke="#D4A373" stroke-width="1.2"/>
          <ellipse cx="9" cy="12" rx="1" ry="1.5" fill="#D4A373"/>
        </svg>
      </div>
      <div class="hero-message-text">
        <div style="display: flex; gap: 0.25rem;">
          <div style="width: 6px; height: 6px; border-radius: 50%; background: #D4A373; animation: typing 1.4s infinite;"></div>
          <div style="width: 6px; height: 6px; border-radius: 50%; background: #D4A373; animation: typing 1.4s infinite 0.2s;"></div>
          <div style="width: 6px; height: 6px; border-radius: 50%; background: #D4A373; animation: typing 1.4s infinite 0.4s;"></div>
        </div>
      </div>
    </div>
  `;
  heroMessages.insertAdjacentHTML('beforeend', html);
  heroMessages.scrollTop = heroMessages.scrollHeight;
  return id;
}

function removeHeroTyping(id) {
  const element = document.getElementById(id);
  if (element) element.remove();
}
