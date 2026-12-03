const messages = {
  directFound: { en: 'These feeds were validated and registration was attempted. See each feed for its status.', ja: 'RSS/Atom として確認し、登録を試みました。各フィードの状態をご確認ください。' },
  directMissing: { en: 'I could not verify an RSS or Atom feed at that site. Try another URL.', ja: 'このサイトから有効な RSS/Atom フィードを確認できませんでした。別の URL を試してください。' },
  searchMissing: { en: 'To find new feeds, ask me to discover sources or send a website URL.', ja: '新しいフィードを探す場合は「新しいフィードを探して」と聞くか、サイト URL を送ってください。' },
  searchFound: { en: 'These newly discovered candidates were validated and registration was attempted.', ja: '新たに見つかった候補を検証し、登録を試みました。' },
  discoverFound: { en: 'These candidates were validated and registration was attempted.', ja: 'RSS/Atom として確認できた候補の登録を試みました。' },
  discoverMissing: { en: 'I could not verify a feed. Try providing a publisher website URL.', ja: '有効なフィードを確認できませんでした。サイト URL を指定してみてください。' },
  askTopic: { en: 'Tell me a topic or website to explore for RSS feeds.', ja: '探したいトピックかウェブサイトのURLを教えてください。' },
  askFeed: { en: 'Tell me a topic or website to explore for RSS feeds.', ja: 'フィードについて、トピックかウェブサイトを教えてください。' },
  articlesFound: { en: 'Here are recent articles from relevant sources. Open the original links to read them.', ja: '関連する情報源の最近の記事です。リンクから元記事を読めます。' },
  articlesMissing: { en: 'I could not verify recent articles for that topic. Try naming a publisher or another topic.', ja: 'このトピックの最近の記事を確認できませんでした。情報源や別のキーワードを指定してみてください。' },
} as const;

export function chatMessage(key: keyof typeof messages, language: 'en' | 'ja'): string {
  return messages[key][language];
}
