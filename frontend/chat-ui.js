let activeChatLanguage = RsspressoI18n.language;
document.addEventListener('rsspresso:language', (event) => { activeChatLanguage = event.detail; });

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
  appendMessage(chat.messages, 'user', message);
  chat.input.value = '';
  chat.input.disabled = true;
  const sendButton = chat.form.querySelector('button[type="submit"]');
  if (sendButton) sendButton.disabled = true;
  const typing = appendTyping(chat.messages);
  const progressId = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  let polling = false;
  const progressTimer = setInterval(async () => {
    if (polling) return;
    polling = true;
    try {
      const response = await fetch(`/v1/chat/progress?id=${progressId}`, { cache: 'no-store' });
      const data = response.ok ? await response.json() : {};
      const keys = { catalog: 'progressCatalog', interpret: 'progressInterpret', discover: 'progressDiscover', validate: 'progressValidate', articles: 'progressArticles' };
      if (keys[data.stage]) typing.querySelector('.typing').textContent = RsspressoI18n.t(keys[data.stage], {}, activeChatLanguage);
    } catch { /* Progress is optional; the chat request continues. */ }
    finally { polling = false; }
  }, 2000);

  try {
    const response = await fetch('/v1/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, language: activeChatLanguage, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', progressId }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(RsspressoI18n.t('unavailable', {}, activeChatLanguage));

    typing.remove();
    appendMessage(chat.messages, 'assistant', data.response || '', data.feeds || [], data.articles || []);
  } catch {
    typing.remove();
    appendMessage(chat.messages, 'assistant', RsspressoI18n.t('unavailable', {}, activeChatLanguage));
  } finally {
    clearInterval(progressTimer);
    chat.input.disabled = false;
    if (sendButton) sendButton.disabled = false;
    chat.input.focus();
  }
}

function appendMessage(container, role, text, feeds = [], articles = []) {
  const message = document.createElement('div');
  message.className = role === 'user' ? 'hero-message user' : 'hero-message assistant';
  if (container.id === 'chat-messages') {
    message.className = role === 'user' ? 'chat-message user' : 'chat-message assistant';
  }

  const avatar = document.createElement('div');
  avatar.className = container.id === 'chat-messages' ? 'chat-avatar' : 'hero-message-avatar';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = role === 'user' ? RsspressoI18n.t('you') : 'R';

  const textBox = document.createElement('div');
  textBox.className = container.id === 'chat-messages' ? 'chat-message-text' : 'hero-message-text';
  textBox.textContent = text;
  message.append(avatar, textBox);

  for (const feed of feeds.slice(0, 6)) {
    const card = createFeedCard(feed);
    if (card) textBox.append(card);
  }

  for (const article of articles.slice(0, 10)) {
    const url = safeHttpUrl(article.url);
    if (!url || typeof article.title !== 'string') continue;
    const card = document.createElement('article');
    card.className = 'hero-feed-card';
    const link = document.createElement('a');
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = article.title;
    card.append(link);
    const source = document.createElement('p');
    source.className = 'feed-description';
    source.textContent = [article.source, article.published ? new Date(article.published).toLocaleDateString(activeChatLanguage) : ''].filter(Boolean).join(' · ');
    card.append(source);
    textBox.append(card);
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

  const status = document.createElement('p');
  status.className = 'feed-description';
  status.textContent = RsspressoI18n.t(feed.saved ? 'added' : 'addFailed', {}, activeChatLanguage);
  card.append(status);
  return card;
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
  bubble.textContent = RsspressoI18n.t('checking', {}, activeChatLanguage);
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
