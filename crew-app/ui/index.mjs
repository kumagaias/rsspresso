import React, { useState } from 'react';
import { useChatLauncher } from '@kirocrew/app-sdk';
import { agents, draftFor } from './agents.mjs';

const h = React.createElement;

/** Start an owner-controlled investigation in a Crew chat. */
export default function RssRescue() {
  const [value, setValue] = useState('');
  const [agent, setAgent] = useState('rss-rescue');
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const { openChat } = useChatLauncher();

  async function investigate(event) {
    event.preventDefault();
    const draft = draftFor(agent, value);
    if (!draft || working) return;
    if (typeof openChat !== 'function') {
      setError('This app needs a Kiro Crew version that supports app-created chats.');
      return;
    }
    setWorking(true); setError('');
    try {
      await openChat(draft);
    } catch {
      setError('Could not open the investigation. Check the app permissions and try again.');
    } finally { setWorking(false); }
  }

  return h('main', { style: { maxWidth: '48rem', padding: '2rem', lineHeight: 1.6 } },
    h('p', null, 'RSSPRESSO CREW'),
    h('h1', null, 'Explore your sources.'),
    h('p', null, 'Choose a specialist and review the draft before starting a conversation.'),
    h('form', { onSubmit: investigate },
      h('label', { htmlFor: 'crew-agent' }, 'Specialist'),
      h('select', { id: 'crew-agent', value: agent, onChange: event => setAgent(event.target.value), style: { display: 'block', width: '100%', padding: '0.75rem', margin: '0.5rem 0 1rem' } },
        agents.map(item => h('option', { key: item.id, value: item.id }, item.label))),
      h('label', { htmlFor: 'rescue-subject' }, 'Feed URL, catalog ID, or topic'),
      h('input', { id: 'rescue-subject', value, onChange: event => setValue(event.target.value), maxLength: 2048, required: true, style: { display: 'block', width: '100%', padding: '0.75rem', margin: '0.5rem 0 1rem' } }),
      h('button', { type: 'submit', disabled: working }, working ? 'Opening…' : 'Open draft in Crew')),
    error && h('p', { role: 'alert' }, error),
    h('p', null, 'Connect rsspresso in Crew’s MCP integrations before starting. Your investigation opens as a draft for you to review.'));
}
