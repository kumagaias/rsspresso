(() => {
  const messages = {
    en: {
      accountInvalidProof: 'The sign-in code or link is invalid or expired. Check it or request a new one.',
      cliCopy: 'Copy', cliCopied: 'Copied', cliCopyFailed: 'Copy failed',
      manualConfigTitle: 'Edit settings manually', cliSetupTitle: 'Add from the CLI', cliTokenHint: 'Set RSSPRESSO_API_TOKEN in the environment where the client runs. Keep your token out of shell history and shared project files.', cliKiroHint: 'Kiro: import the configuration directly (macOS/Linux). Approve the environment variable if Kiro asks:', cliClaudeHint: 'Claude Code: the command stores the expanded token in your user configuration.',
      mcpTutorialKicker: 'MCP quick start', mcpTutorialTitle: 'Connect RSSpresso to your AI client', mcpTutorialDescription: 'A short walkthrough for Kiro, Claude Code, and Codex. The video uses placeholders; it never shows a token.', mcpTutorialVideoLabel: 'MCP setup tutorial video', mcpTutorialStepsLink: 'Choose your client and follow the steps', accountTutorialLink: 'See the Kiro, Claude Code, and Codex setup steps',
      mcpChooseClient: 'Choose your MCP client', mcpTokenEnvNote: 'Set RSSPRESSO_API_TOKEN in the environment where the client runs. Examples use the variable name only.', mcpKiroInstructions: 'Import the remote server from macOS or Linux. If Kiro asks, approve RSSPRESSO_API_TOKEN for MCP.', mcpClaudeInstructions: 'Add the server at user scope. Claude Code stores the expanded token in your user configuration; keep that file private.', mcpCodexInstructions: 'Register the server with Codex. Its user configuration refers to the environment variable, not the token value.', mcpManualTitle: 'Manual configuration', mcpConfigFile: 'Configuration file', mcpCopyConfig: 'Copy config', mcpVerifyWith: 'Verify with',
      home: 'Home', discover: 'Discover', mcp: 'MCP', catalog: 'Catalog', language: 'Language', account: 'My page',
      accountTitle: 'Your rsspresso access', accountDescription: 'Sign in with an email code to manage your MCP token.', accountLoading: 'Checking sign-in…',
      accountCliKiroHint: 'Kiro: import directly (macOS/Linux):', accountCliClaudeHint: 'Claude Code: add the server to your user settings:',
      accountCliTokenHint: 'Copy includes your token. Kiro and Claude save it in their settings; Codex sets it for this terminal session. Keep the command and shell history private.',
      accountSignInHeading: 'Sign in to continue', accountSignInDescription: 'We will email you a one-time code.', accountEmail: 'Email address', accountSignIn: 'Send sign-in code', accountRegister: 'Create account', accountCode: 'Verification code', accountVerify: 'Verify code', accountResend: 'Resend code', accountBack: 'Use another email',
      accountTokenHeading: 'MCP API token', accountManage: 'Manage your token', accountSignOut: 'Sign out', accountTokenWarning: 'Anyone holding this token can use your account. Keep it private.', accountIssueToken: 'Issue token', accountRotate: 'Replace token', accountNewTokenHeading: 'Your token', accountCopyTokenPrompt: 'You can view this token again after signing in.', accountCopyToken: 'Copy token', accountKiroHeading: 'Kiro MCP settings', accountCopyConfig: 'Copy Kiro config', accountKiroPath: 'Kiro: add this configuration to ~/.kiro/settings/mcp.json (all projects) or .kiro/settings/mcp.json (this project).', accountOtherClients: 'Codex uses ~/.codex/config.toml. Claude Code project settings use .mcp.json in the project root. See the examples in the MCP section for each client.', accountOtherClientsLink: 'View Codex and Claude Code instructions',
      accountCodeSent: 'Check your email for the verification code.', accountSignupVerified: 'Account verified. A separate sign-in code has been sent.', accountConnected: 'Signed in.', accountNoToken: 'No token has been issued yet.', accountUnavailable: 'Could not complete the request. Please try again.', accountPending: 'Email sign-in is not available yet.', accountRotateConfirm: 'Replacing your token immediately revokes the previous one. Continue?', accountCopied: 'Copied.',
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
      configTokenHint: 'Replace YOUR_API_TOKEN with your token. For Codex and Claude Code, set RSSPRESSO_API_TOKEN in the environment where the client starts.',
      catalogTitle: 'Feed catalog', catalogReady: '{count} active feeds', catalogHint: 'A community-grown index of verified sources.', anyTopic: 'Any topic', allLanguages: 'All languages', english: 'English', japanese: 'Japanese',
      activeFeeds: 'Active feeds', inactiveFeeds: 'Inactive feeds', allStatuses: 'All statuses', active: 'Active', inactive: 'Inactive',
      previous: 'Previous', next: 'Next', page: 'Page {page}', pageTotal: 'Page {page} of about {pages} · {count} feeds', loadingCatalog: 'Loading catalog…', noFeeds: 'No feeds found on this page.',
      catalogError: 'Could not load the catalog. Please try again.', topics: 'Topics', feedLanguage: 'Language', status: 'Status', subscribers: 'Subscribers', viewFeed: 'View feed',
      botInfo: 'Bot information', reportAbuse: 'Report abuse', chatTitle: 'What do you want to read?',
      chatIntro: 'Describe a topic or paste a publisher’s website. rsspresso checks real RSS and Atom feeds before adding them to the index.',
      assistant: 'rsspresso assistant', powered: 'Powered by Amazon Bedrock', browseExisting: 'Browse existing feeds',
      chatPlaceholder: 'A topic, publisher, or website URL', chatFootnote: '10 AI requests per hour. Validated feeds are added to the index automatically.',
      progressCatalog: 'Searching the catalog…', progressInterpret: 'Understanding your request…', progressDiscover: 'Looking for sources…', progressValidate: 'Checking and registering feeds…', progressArticles: 'Checking recent articles…',
      checking: 'Searching for feeds and articles and checking sources…', unavailable: 'The assistant is unavailable. Please try again.',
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
      accountInvalidProof: 'ログインコードまたはリンクが無効か、有効期限切れです。確認するか、新しいものをリクエストしてください。',
      cliCopy: 'コピー', cliCopied: 'コピー済み', cliCopyFailed: '失敗しました',
      manualConfigTitle: '設定ファイルを手動で編集する場合', cliSetupTitle: 'CLI から追加', cliTokenHint: 'クライアントを起動する環境に RSSPRESSO_API_TOKEN を設定してください。トークンをシェル履歴や共有ファイルに残さないでください。', cliKiroHint: 'Kiro: 設定を直接取り込みます（macOS / Linux）。環境変数の承認を求められたら許可してください。', cliClaudeHint: 'Claude Code: コマンドは展開したトークンをユーザー設定に保存します。',
      mcpTutorialKicker: 'MCP クイックスタート', mcpTutorialTitle: 'RSSpresso を AI クライアントにつなぐ', mcpTutorialDescription: 'Kiro、Claude Code、Codex の設定方法を短く紹介します。動画内ではプレースホルダーのみを使い、トークンは表示しません。', mcpTutorialVideoLabel: 'MCP 設定チュートリアル動画', mcpTutorialStepsLink: 'クライアントを選んで設定手順を見る', accountTutorialLink: 'Kiro・Claude Code・Codex の設定手順を見る',
      mcpChooseClient: 'MCP クライアントを選択', mcpTokenEnvNote: 'クライアントを起動する環境に RSSPRESSO_API_TOKEN を設定してください。例には変数名だけを記載しています。', mcpKiroInstructions: 'macOS または Linux でリモートサーバーを取り込みます。Kiro が求めたら MCP 用に RSSPRESSO_API_TOKEN を承認してください。', mcpClaudeInstructions: 'ユーザースコープでサーバーを追加します。Claude Code は展開後のトークンをユーザー設定に保存するため、そのファイルを非公開にしてください。', mcpCodexInstructions: 'Codex にサーバーを登録します。ユーザー設定にはトークン値ではなく環境変数名を指定します。', mcpManualTitle: '設定ファイルに手動で追加', mcpConfigFile: '設定ファイル', mcpCopyConfig: '設定をコピー', mcpVerifyWith: '確認コマンド',
      home: 'ホーム', discover: 'フィードを探す', mcp: 'MCP', catalog: 'カタログ', language: '言語', account: 'マイページ',
      accountTitle: 'rsspresso アカウント', accountDescription: 'メールの確認コードでログインし、MCP トークンを管理します。', accountLoading: 'ログイン状態を確認しています…',
      accountCliKiroHint: 'Kiro: 設定を直接取り込みます（macOS / Linux）。', accountCliClaudeHint: 'Claude Code: ユーザー設定に追加します。',
      accountCliTokenHint: 'コピーするコマンドにはトークンが含まれます。Kiro と Claude は設定に保存し、Codex は現在のターミナルに設定します。コマンドとシェル履歴を非公開にしてください。',
      accountSignInHeading: 'ログインして続ける', accountSignInDescription: '確認コードをメールで送ります。', accountEmail: 'メールアドレス', accountSignIn: 'ログインコードを送る', accountRegister: 'アカウントを作成', accountCode: '確認コード', accountVerify: 'コードを確認', accountResend: 'コードを再送', accountBack: '別のメールを使う',
      accountTokenHeading: 'MCP API トークン', accountManage: 'トークンを管理', accountSignOut: 'ログアウト', accountTokenWarning: 'このトークンを持つ人はあなたのアカウントを利用できます。大切に管理してください。', accountIssueToken: 'トークンを発行', accountRotate: 'トークンを再発行', accountNewTokenHeading: 'あなたのトークン', accountCopyTokenPrompt: 'ログインすればトークンを再表示できます。', accountCopyToken: 'トークンをコピー', accountKiroHeading: 'Kiro MCP 設定', accountCopyConfig: 'Kiro 設定をコピー', accountKiroPath: 'Kiro: この設定を ~/.kiro/settings/mcp.json（すべてのプロジェクト）または .kiro/settings/mcp.json（このプロジェクト）に追加してください。', accountOtherClients: 'Codex の設定ファイルは ~/.codex/config.toml、Claude Code のプロジェクト設定はプロジェクト直下の .mcp.json です。設定例は MCP セクションをご覧ください。', accountOtherClientsLink: 'Codex と Claude Code の設定を見る',
      accountCodeSent: 'メールに届いた確認コードを入力してください。', accountSignupVerified: 'アカウントを確認しました。ログイン用の別のコードを送信しました。', accountConnected: 'ログインしています。', accountNoToken: 'トークンはまだ発行されていません。', accountUnavailable: '処理を完了できませんでした。時間をおいて再度お試しください。', accountPending: 'メールログインはまだ利用できません。', accountRotateConfirm: '再発行すると現在のトークンは無効になります。続けますか？', accountCopied: 'コピーしました。',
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
      configTokenHint: 'YOUR_API_TOKEN を発行したトークンに置き換えてください。Codex と Claude Code では、起動環境に RSSPRESSO_API_TOKEN を設定してください。',
      catalogTitle: 'フィードカタログ', catalogReady: '稼働中のフィード {count} 件', catalogHint: '検証済みの情報源を集めた共有カタログ。', anyTopic: 'すべてのトピック', allLanguages: 'すべての言語', english: '英語', japanese: '日本語',
      activeFeeds: '稼働中', inactiveFeeds: '停止・不調', allStatuses: 'すべての状態', active: '稼働中', inactive: '停止・不調',
      previous: '前へ', next: '次へ', page: '{page} ページ', pageTotal: '約 {pages} ページ中 {page} ページ · 全 {count} 件', loadingCatalog: 'カタログを読み込んでいます…', noFeeds: 'このページにフィードはありません。',
      catalogError: 'カタログを読み込めませんでした。再度お試しください。', topics: 'トピック', feedLanguage: '言語', status: '状態', subscribers: '購読者', viewFeed: 'フィードを見る',
      botInfo: 'ボットについて', reportAbuse: '問題を報告', chatTitle: '何を読みたいですか？',
      chatIntro: 'トピックかサイトの URL を入力してください。RSS や Atom を確認してからカタログに追加します。',
      assistant: 'rsspresso アシスタント', powered: 'Amazon Bedrock を使用', browseExisting: '登録済みフィードを見る',
      chatPlaceholder: 'トピック、発信者、ウェブサイトの URL', chatFootnote: 'AI へのリクエストは 1 時間に 10 回まで。検証済みフィードは自動で追加されます。',
      progressCatalog: 'カタログを検索しています…', progressInterpret: 'リクエストを解釈しています…', progressDiscover: '情報源を探しています…', progressValidate: 'フィードを検証・登録しています…', progressArticles: '最近の記事を確認しています…',
      checking: 'フィードや記事を探し、情報源を確認しています…', unavailable: 'アシスタントを利用できません。時間をおいて再度お試しください。',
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
