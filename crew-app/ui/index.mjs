import React, { useState } from 'react';
import { useChatLauncher } from '@kirocrew/app-sdk';

const h = React.createElement;

/** Start an owner-controlled investigation in a Crew chat. */
export default function RssRescue() {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const { createChat, openChat } = useChatLauncher();

  async function investigate(event) {
    event.preventDefault();
    const subject = value.trim();
    if (!subject || subject.length > 2048 || working) return;
    if (typeof createChat !== 'function') {
      setError('This app needs a Kiro Crew version that supports app-created chats.');
      return;
    }
    setWorking(true); setError('');
    try {
      const slotKey = `rss-rescue-crew-${crypto.randomUUID()}`;
      const chat = await createChat({ slotKey, agent: 'rss-rescue', title: 'Feed investigation' });
      openChat({ slotKey: chat, message: `Investigate this feed or topic: ${subject}. Show evidence and suggest next steps. Do not modify anything without asking.`, autoSend: false });
    } catch {
      setError('Could not open the investigation. Check the app permissions and try again.');
    } finally { setWorking(false); }
  }

  return h('main', { style: { maxWidth: '48rem', padding: '2rem', lineHeight: 1.6 } },
    h('p', null, 'RSS RESCUE CREW'),
    h('h1', null, 'Keep your sources alive.'),
    h('p', null, 'Check a feed, find potential replacements, and review the evidence before changing your catalog.'),
    h('form', { onSubmit: investigate },
      h('label', { htmlFor: 'rescue-subject' }, 'Feed URL, catalog ID, or topic'),
      h('input', { id: 'rescue-subject', value, onChange: event => setValue(event.target.value), maxLength: 2048, required: true, style: { display: 'block', width: '100%', padding: '0.75rem', margin: '0.5rem 0 1rem' } }),
      h('button', { type: 'submit', disabled: working }, working ? 'Opening…' : 'Investigate in Crew')),
    error && h('p', { role: 'alert' }, error),
    h('p', null, 'Connect rsspresso in Crew’s MCP integrations before starting. Your investigation opens as a draft for you to review.'));
}
