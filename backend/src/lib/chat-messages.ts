const messages = {
  directFound: { en: 'These feeds were validated and registration was attempted. See each feed for its status.', ja: 'RSS/Atom として確認し、登録を試みました。各フィードの状態をご確認ください。' },
  directMissing: { en: 'I could not verify an RSS or Atom feed at that site. Try another URL.', ja: 'このサイトから有効な RSS/Atom フィードを確認できませんでした。別の URL を試してください。' },
  searchMissing: { en: 'To find new feeds, ask me to discover sources or send a website URL.', ja: '新しいフィードを探す場合は「新しいフィードを探して」と聞くか、サイト URL を送ってください。' },
  searchFound: { en: 'These newly discovered candidates were validated and registration was attempted.', ja: '新たに見つかった候補を検証し、登録を試みました。' },
  discoverFound: { en: 'These candidates were validated and registration was attempted.', ja: 'RSS/Atom として確認できた候補の登録を試みました。' },
  discoverMissing: { en: 'I could not verify a feed. Try providing a publisher website URL.', ja: '有効なフィードを確認できませんでした。サイト URL を指定してみてください。' },
  askTopic: { en: 'Tell me a topic or website to explore for RSS feeds.', ja: '探したいトピックかウェブサイトのURLを教えてください。' },
  askFeed: { en: 'Tell me a topic or website to explore for RSS feeds.', ja: 'フィードについて、トピックかウェブサイトを教えてください。' },
} as const;

export function chatMessage(key: keyof typeof messages, language: 'en' | 'ja'): string {
  return messages[key][language];
}
