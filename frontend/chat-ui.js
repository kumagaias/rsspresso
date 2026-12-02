const browserLanguage = (navigator.language || 'en').toLowerCase().startsWith('ja') ? 'ja' : 'en';
let activeChatLanguage = browserLanguage;

document.documentElement.lang = activeChatLanguage;
document.querySelectorAll('.hero-message.assistant .hero-message-text, .chat-message.assistant .chat-message-text')
  .forEach((greeting) => {
    greeting.textContent = activeChatLanguage === 'ja'
      ? '探したいトピックかサイトのURLを送ってください。RSS/Atomフィードを確認します。'
      : 'Ask for new sources, or share a website URL and I’ll check it for feeds.';
  });

document.querySelectorAll('[data-prompt]').forEach((button) => {
  button.addEventListener('click', () => {
    const input = document.getElementById('chat-input');
    if (!input) return;
    input.value = button.dataset.prompt || '';
    input.focus();
  });
});

const chatForms = [
  {
    form: document.getElementById('hero-chat-form'),
    input: document.getElementById('hero-chat-input'),
    messages: document.getElementById('hero-chat-messages'),
  },
  {
    form: document.getElementById('chat-form'),
    input: document.getElementById('chat-input'),
    messages: document.getElementById('chat-messages'),
  },
].filter((chat) => chat.form && chat.input && chat.messages);

chatForms.forEach((chat) => {
  chat.form.addEventListener('submit', (event) => submitChat(event, chat));
});

async function submitChat(event, chat) {
  event.preventDefault();
  const message = chat.input.value.trim();
  if (!message || message.length > 1000) return;

  activeChatLanguage = inferMessageLanguage(message, activeChatLanguage);
  document.documentElement.lang = activeChatLanguage;
  appendMessage(chat.messages, 'user', message);
  chat.input.value = '';
  chat.input.disabled = true;
  const sendButton = chat.form.querySelector('button[type="submit"]');
  if (sendButton) sendButton.disabled = true;
  const typing = appendTyping(chat.messages);

  try {
    const response = await fetch('/v1/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, language: activeChatLanguage }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(userMessage('The request could not be completed.'));

    typing.remove();
    appendMessage(chat.messages, 'assistant', data.response || '', data.feeds || []);
  } catch {
    typing.remove();
    appendMessage(chat.messages, 'assistant', userMessage('The assistant is unavailable. Please try again.'));
  } finally {
    chat.input.disabled = false;
    if (sendButton) sendButton.disabled = false;
    chat.input.focus();
  }
}

function appendMessage(container, role, text, feeds = []) {
  const message = document.createElement('div');
  message.className = role === 'user' ? 'hero-message user' : 'hero-message assistant';
  if (container.id === 'chat-messages') {
    message.className = role === 'user' ? 'chat-message user' : 'chat-message assistant';
  }

  const avatar = document.createElement('div');
  avatar.className = container.id === 'chat-messages' ? 'chat-avatar' : 'hero-message-avatar';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = role === 'user' ? (activeChatLanguage === 'ja' ? 'あなた' : 'You') : 'R';

  const textBox = document.createElement('div');
  textBox.className = container.id === 'chat-messages' ? 'chat-message-text' : 'hero-message-text';
  textBox.textContent = text;
  message.append(avatar, textBox);

  for (const feed of feeds.slice(0, 6)) {
    const card = createFeedCard(feed);
    if (card) textBox.append(card);
  }

  container.append(message);
  container.scrollTop = container.scrollHeight;
  return message;
}

function createFeedCard(feed) {
  const url = safeHttpUrl(feed.url);
  if (!url || feed.verified !== true) return null;

  const card = document.createElement('article');
  card.className = 'hero-feed-card';

  const title = document.createElement('h4');
  title.textContent = typeof feed.title === 'string' ? feed.title : 'Untitled Feed';
  card.append(title);

  if (typeof feed.description === 'string' && feed.description.trim()) {
    const description = document.createElement('p');
    description.className = 'feed-description';
    description.textContent = feed.description;
    card.append(description);
  }

  const link = document.createElement('a');
  link.className = 'feed-url';
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = url.href;
  card.append(link);

  if (Array.isArray(feed.topics) && feed.topics.length) {
    const topics = document.createElement('div');
    topics.className = 'feed-topics';
    feed.topics.slice(0, 5).forEach((topic) => {
      if (typeof topic !== 'string' || !topic.trim()) return;
      const tag = document.createElement('span');
      tag.className = 'feed-topic';
      tag.textContent = topic;
      topics.append(tag);
    });
    card.append(topics);
  }

  const actions = document.createElement('div');
  actions.className = 'feed-card-actions';
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'feed-save-button';
  save.textContent = activeChatLanguage === 'ja' ? 'カタログに追加' : 'Add to index';
  save.addEventListener('click', () => saveFeed(save, url.href, feed.topics));
  actions.append(save);
  card.append(actions);
  return card;
}

async function saveFeed(button, url, topics) {
  button.disabled = true;
  button.textContent = activeChatLanguage === 'ja' ? '確認中…' : 'Checking…';
  try {
    const response = await fetch('/v1/feeds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, topics: Array.isArray(topics) ? topics.slice(0, 5) : [] }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(userMessage('Could not add this feed.'));
    button.textContent = data.existing
      ? (activeChatLanguage === 'ja' ? '登録済み' : 'Already added')
      : (activeChatLanguage === 'ja' ? '追加しました' : 'Added to index');
  } catch {
    button.disabled = false;
    button.textContent = userMessage('Could not add this feed.');
  }
}

function appendTyping(container) {
  const row = document.createElement('div');
  row.className = container.id === 'chat-messages' ? 'chat-message assistant' : 'hero-message assistant';
  row.setAttribute('role', 'status');

  const avatar = document.createElement('div');
  avatar.className = container.id === 'chat-messages' ? 'chat-avatar' : 'hero-message-avatar';
  avatar.textContent = 'R';
  avatar.setAttribute('aria-hidden', 'true');

  const bubble = document.createElement('div');
  bubble.className = container.id === 'chat-messages' ? 'chat-message-text typing' : 'hero-message-text typing';
  bubble.textContent = activeChatLanguage === 'ja' ? 'フィードを確認しています…' : 'Checking feed sources…';
  row.append(avatar, bubble);
  container.append(row);
  container.scrollTop = container.scrollHeight;
  return row;
}

function safeHttpUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function inferMessageLanguage(message, fallback) {
  const withoutUrls = message.replace(/https?:\/\/[^\s]+/gi, ' ');
  if (/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(withoutUrls)) return 'ja';
  if (/[A-Za-z]{2,}/.test(withoutUrls)) return 'en';
  return fallback;
}

function userMessage(english) {
  return activeChatLanguage === 'ja' ? 'リクエストを完了できませんでした。時間をおいて再度お試しください。' : english;
}
