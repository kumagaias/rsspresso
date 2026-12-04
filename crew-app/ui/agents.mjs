export const agents = Object.freeze([
  { id: 'rss-rescue', label: 'Feed Rescue', prompt: 'Investigate feed health and possible recovery steps' },
  { id: 'feed-curator', label: 'Feed Curator', prompt: 'Find and evaluate relevant RSS feeds' },
  { id: 'feed-monitor', label: 'Feed Monitor', prompt: 'Review feed health and available update history' },
  { id: 'trend-analyst', label: 'Trend Analyst', prompt: 'Analyze available article metadata for patterns' },
  { id: 'digest-writer', label: 'Digest Writer', prompt: 'Prepare a sourced digest from available articles' },
]);

export function draftFor(agentId, input) {
  const agent = agents.find(item => item.id === agentId);
  const subject = typeof input === 'string' ? input.trim() : '';
  if (!agent || !subject || subject.length > 2048) return null;
  return {
    agent: agent.id,
    message: `${agent.prompt}: ${subject}. Show evidence and distinguish unknowns from facts. Ask before making changes.`,
    autoSend: false,
  };
}
