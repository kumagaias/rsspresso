(() => {
  const messages = {
    en: {
      discover: 'Discover', mcp: 'MCP', catalog: 'Catalog', language: 'Language',
      heroTitle: 'Follow the sources worth keeping.', heroSubtitle: 'Find real RSS feeds, verify them, and add them to your reading index.',
      discoverFeeds: 'Discover feeds', browseCatalog: 'Browse the catalog', stillCaption: 'Independent publishing, one feed at a time.',
      findFeed: 'Find a feed', findFeedHint: 'Describe a topic or paste a website.', openChat: 'Open chat',
      greeting: 'Ask for a topic or share a website URL. I’ll check it for real feeds.',
      heroPlaceholder: 'Try “Japanese climate research”', send: 'Send', autoAddHint: 'Feeds are validated before being added to the index.',
      flowTitle: 'From discovery to a living index', verify: 'Verify', add: 'Add', keep: 'Keep',
      flowDiscover: 'Search existing feeds or ask for new publishers.', flowVerify: 'Check that each result is a working RSS or Atom feed.',
      flowAdd: 'Verified feeds are added to the shared catalog.', flowKeep: 'Track feed health and find sources that have moved.',
      connectTitle: 'Connect your MCP client', tokenPending: 'Email-based token issuance is being prepared. Existing tokens are currently unavailable.',
      connectHint: 'Use the endpoint and Bearer token with any MCP client that supports remote HTTP connections.', configTitle: 'Example MCP configuration', copy: 'Copy config', copied: 'Copied',
      catalogTitle: 'Feed catalog', catalogHint: 'A community-grown index of verified sources.', anyTopic: 'Any topic', allLanguages: 'All languages', english: 'English', japanese: 'Japanese',
      activeFeeds: 'Active feeds', inactiveFeeds: 'Inactive feeds', allStatuses: 'All statuses', active: 'Active', inactive: 'Inactive',
      previous: 'Previous', next: 'Next', page: 'Page {page}', pageTotal: 'Page {page} of about {pages} · {count} feeds', loadingCatalog: 'Loading catalog…', noFeeds: 'No feeds found on this page.',
      catalogError: 'Could not load the catalog. Please try again.', topics: 'Topics', feedLanguage: 'Language', status: 'Status', subscribers: 'Subscribers', viewFeed: 'View feed',
      botInfo: 'Bot information', reportAbuse: 'Report abuse', chatTitle: 'What do you want to read?',
      chatIntro: 'Describe a topic or paste a publisher’s website. rsspresso checks real RSS and Atom feeds before adding them to the index.',
      assistant: 'rsspresso assistant', powered: 'Powered by Amazon Bedrock', browseExisting: 'Browse existing feeds',
      chatPlaceholder: 'A topic, publisher, or website URL', chatFootnote: '10 AI requests per hour. Validated feeds are added to the index automatically.',
      checking: 'Finding and validating feeds…', unavailable: 'The assistant is unavailable. Please try again.',
      added: 'Added to index', addFailed: 'Could not add to index', you: 'You',
      filterTopic: 'Filter by topic', filterLanguage: 'Filter by language', filterStatus: 'Filter by status',
      sendMessage: 'Send message', describeFeeds: 'Describe the feeds you want to find', describeTopic: 'Describe a topic or website',
      stillAlt: 'Open printed newsletters beside a cup of espresso on a sunlit desk',
      exampleClimate: 'Japan climate', exampleGames: 'Indie game development', exampleWebsite: 'Check a website',
      promptClimate: 'Find new Japanese climate research feeds', promptGames: 'Find new independent game development feeds', promptWebsite: 'Discover feeds from https://www.nasa.gov/',
      tokenEmailLabel: 'Email address', tokenSendCode: 'Send verification code', tokenCodeLabel: 'Verification code', tokenVerify: 'Verify and issue token',
      tokenChangeEmail: 'Use another email', tokenAlready: 'A token has already been issued for this address. You can replace it; the previous token will stop working.', tokenReplace: 'Replace token',
      tokenCheckEmail: 'Check your email for an eight-digit code. It expires in 10 minutes.', tokenIssued: 'Save this token now. It is shown only once.', tokenCopy: 'Copy token', tokenClear: 'Hide token',
      tokenInvalid: 'The code is invalid or expired. Check it or request another code.', tokenError: 'The request could not be completed. Please try again.', tokenRate: 'Too many requests. Please try again later.',
    },
    ja: {
      discover: 'フィードを探す', mcp: 'MCP', catalog: 'カタログ', language: '言語',
      heroTitle: '読み続けたい情報源を、見つけよう。', heroSubtitle: 'RSS フィードを探して検証し、あなたの読書リストへ。',
      discoverFeeds: 'フィードを探す', browseCatalog: 'カタログを見る', stillCaption: '一つひとつのフィードから、独立した発信を。',
      findFeed: 'フィードを探す', findFeedHint: 'トピックかウェブサイトを入力してください。', openChat: 'チャットを開く',
      greeting: '探したいトピックかサイトの URL を送ってください。RSS/Atom フィードを確認します。',
      heroPlaceholder: '例：日本の気候研究', send: '送信', autoAddHint: 'フィードは検証後、自動でカタログに追加されます。',
      flowTitle: '見つけて、確かめ、読み続ける', verify: '検証', add: '追加', keep: '見守る',
      flowDiscover: '登録済みのフィードを検索し、新しい情報源も探せます。', flowVerify: 'RSS または Atom として取得できるか確認します。',
      flowAdd: '検証済みフィードを共有カタログに追加します。', flowKeep: 'フィードの状態を追跡し、移転先を探します。',
      connectTitle: 'MCP クライアントを接続', tokenPending: 'メールによるトークン発行を準備しています。現在、既存のトークンは利用できません。',
      connectHint: 'リモート HTTP に対応した MCP クライアントで、エンドポイントと Bearer トークンを設定してください。', configTitle: 'MCP 設定例', copy: '設定をコピー', copied: 'コピーしました',
      catalogTitle: 'フィードカタログ', catalogHint: '検証済みの情報源を集めた共有カタログ。', anyTopic: 'すべてのトピック', allLanguages: 'すべての言語', english: '英語', japanese: '日本語',
      activeFeeds: '稼働中', inactiveFeeds: '停止・不調', allStatuses: 'すべての状態', active: '稼働中', inactive: '停止・不調',
      previous: '前へ', next: '次へ', page: '{page} ページ', pageTotal: '約 {pages} ページ中 {page} ページ · 全 {count} 件', loadingCatalog: 'カタログを読み込んでいます…', noFeeds: 'このページにフィードはありません。',
      catalogError: 'カタログを読み込めませんでした。再度お試しください。', topics: 'トピック', feedLanguage: '言語', status: '状態', subscribers: '購読者', viewFeed: 'フィードを見る',
      botInfo: 'ボットについて', reportAbuse: '問題を報告', chatTitle: '何を読みたいですか？',
      chatIntro: 'トピックかサイトの URL を入力してください。RSS や Atom を確認してからカタログに追加します。',
      assistant: 'rsspresso アシスタント', powered: 'Amazon Bedrock を使用', browseExisting: '登録済みフィードを見る',
      chatPlaceholder: 'トピック、発信者、ウェブサイトの URL', chatFootnote: 'AI へのリクエストは 1 時間に 10 回まで。検証済みフィードは自動で追加されます。',
      checking: '読み込んでいます…', unavailable: 'アシスタントを利用できません。時間をおいて再度お試しください。',
      added: 'カタログに登録済み', addFailed: '登録できませんでした', you: 'あなた',
      filterTopic: 'トピックで絞り込む', filterLanguage: '言語で絞り込む', filterStatus: '状態で絞り込む',
      sendMessage: 'メッセージを送信', describeFeeds: '探したいフィードを入力', describeTopic: 'トピックかウェブサイトを入力',
      stillAlt: '陽の差す机に置かれたニュースレターとエスプレッソ',
      exampleClimate: '日本の気候', exampleGames: 'インディーゲーム開発', exampleWebsite: 'サイトを確認',
      promptClimate: '日本の気候研究のフィードを探して', promptGames: 'インディーゲーム開発のフィードを探して', promptWebsite: 'https://www.nasa.gov/ のフィードを探して',
      tokenEmailLabel: 'メールアドレス', tokenSendCode: '確認コードを送る', tokenCodeLabel: '確認コード', tokenVerify: '確認してトークンを発行',
      tokenChangeEmail: '別のメールを使う', tokenAlready: 'このメールアドレスには既にトークンが発行されています。再発行すると以前のトークンは使えなくなります。', tokenReplace: 'トークンを再発行',
      tokenCheckEmail: 'メールに届いた 8 桁のコードを入力してください。有効期限は 10 分です。', tokenIssued: 'トークンは一度だけ表示されます。今すぐ保存してください。', tokenCopy: 'トークンをコピー', tokenClear: 'トークンを隠す',
      tokenInvalid: '確認コードが正しくないか、有効期限が切れています。確認するか、コードを再送してください。', tokenError: '処理を完了できませんでした。時間をおいて再度お試しください。', tokenRate: 'リクエストが多すぎます。時間をおいて再度お試しください。',
    },
  };
  let language;
  try { language = localStorage.getItem('rsspresso-language'); } catch { /* storage is optional */ }
  if (!['en', 'ja'].includes(language)) language = (navigator.language || 'en').toLowerCase().startsWith('ja') ? 'ja' : 'en';
  function t(key, values = {}, locale = language) {
    return (messages[locale]?.[key] || messages.en[key] || key).replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
  }
  function apply() {
    document.documentElement.lang = language;
    document.querySelectorAll('[data-i18n]').forEach(node => { node.textContent = t(node.dataset.i18n); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(node => { node.placeholder = t(node.dataset.i18nPlaceholder); });
    document.querySelectorAll('[data-i18n-aria]').forEach(node => { node.setAttribute('aria-label', t(node.dataset.i18nAria)); });
    document.querySelectorAll('[data-i18n-alt]').forEach(node => { node.alt = t(node.dataset.i18nAlt); });
    document.querySelectorAll('[data-i18n-prompt]').forEach(node => { node.dataset.prompt = t(node.dataset.i18nPrompt); });
    document.querySelectorAll('[data-language-select]').forEach(node => { node.value = language; node.setAttribute('aria-label', t('language')); });
  }
  function setLanguage(value) {
    if (!['en', 'ja'].includes(value)) return;
    language = value;
    try { localStorage.setItem('rsspresso-language', value); } catch { /* storage is optional */ }
    apply();
    document.dispatchEvent(new CustomEvent('rsspresso:language', { detail: value }));
  }
  window.RsspressoI18n = { t, apply, setLanguage, get language() { return language; } };
  document.addEventListener('DOMContentLoaded', () => {
    apply();
    document.querySelectorAll('[data-language-select]').forEach(node => node.addEventListener('change', () => setLanguage(node.value)));
  });
})();
