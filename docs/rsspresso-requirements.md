# 要件定義書：rsspresso（RSS × MCP）

- 版: v0.2（2026-11-29）
- 提出先: Kiroween Hackathon（kiroween.devpost.com）／カテゴリ: Resurrection
- 提出期限: 2026-12-04 14:00 PST ＝ 日本時間 2026-12-05 07:00（トップページの記載。Rulesタブ本体は未確認）
- 開発期間: 2026-11-29 〜 12-04（約6日）
- 公開先:
  - Web: `https://rsspresso.kumagaias.com`
  - API・MCP: `https://api.rsspresso.kumagaias.com`【仮：ご指定の「api.resspresso」を rsspresso の打ち間違いと解釈した】
  - DNS は既存の `Work/kumagaias-com-infra` で管理（中身は私から見えていないため、IaC の種類・ホストゾーンの有無は未確認）
- 状態: 【要確認】は未検証

## 変更履歴

| 版 | 内容 |
|---|---|
| v0.1 | 初版。名前は未定。差別化の軸は「DB を持つ」 |
| v0.2 | 名前を **rsspresso** に決定。公開ドメインを追加。既存の RSS MCP を調査して差別化を作り直した（「DB」「発見」は単独では差別化にならないと判明）。**蘇生（F10）**、フィードの健全度の履歴、取得の共有、取り下げ窓口を追加 |

## 0. 記号

| 記号 | 意味 |
|---|---|
| 【確認済】 | 公式ページ・README 等で確認した事実 |
| 【要確認】 | 未検証。実装前または提出前に確認する |
| 【仮】 | 暫定値。実測して直す |
| Must / Should / Could | 優先度 |

---

## 1. 目的

RSS は便利だが、「どのサイトに RSS があるか探す」「RSS が止まった・消えたサイトを追い続ける」「RSS がないサイトを追う」のが面倒で、廃れかけている。
rsspresso は、AI エージェント（Claude、Kiro など）が MCP 経由でこれを解決する。**廃れかけた RSS に、一杯のエスプレッソを。**

1. **探す手間をなくす:** 興味のある話題から、有効な RSS を探して登録する。
2. **読む手間をなくす:** 登録したフィードから、興味に合う新着だけを返す。
3. **止まった RSS を蘇らせる:** 更新が止まった・消えたフィードを検知し、引っ越し先の再発見などで蘇生を試みる。
4. **RSS がないサイトでも読めるようにする:** サイトの持ち主が DNS で所有を証明すれば、そのサイトの RSS を発行できる。

### 1.1 調査でわかったこと（2026-11-29 時点）

RSS を読む MCP は多数あり、次の機能は**単独では差別化にならない**。

| 機能 | 既にあるもの（例） |
|---|---|
| フィードの取得・解析（stdio） | GaryRogers/rss-reader-mcp、tono628develop/feed-reader-mcp、veithly/rss-mcp など多数 |
| DB への保存（SQLite など） | a-stein/rss-mcp、crunchtools/mcp-feed-reader、thienle99-dev/rss-reader-mcp |
| サイト URL からのフィード発見 | PyPI の mcp-server-rss、CheckRSS、Apify の多数の Actor |
| 検証済みフィードの一覧（カタログ） | CheckRSS（1,600 サイト超）、FeedKit（444 件） |
| 意味検索 | ronnycoding/my_mcp_rss（pgvector）、RSSidian |
| 公開リモート MCP | CheckRSS（`https://checkrss.com/mcp`）、Inoreader 用 MCP（OAuth 付きの HTTP 版） |
| 安全な取得（SSRF 対策） | thienle99-dev/rss-reader-mcp、Apify の一部 Actor |

調査した範囲では、次の 3 点は**見当たらなかった**（「存在しない」の証明ではない。未精査のものは付録 B に記載）。

- 止まった・消えたフィードを**蘇生する**機能
- **サイトの持ち主の同意（DNS 所有確認）を条件に** RSS を生成する MCP（RSS を生成するサービスは多数あるが、いずれも持ち主の確認を求めない）
- 1 回の取得を**多数の読者で共有する**共有カタログ型の構成（既存の DB 付き MCP は、ほぼ単一ユーザーのローカル用）

### 1.2 差別化の軸

| # | 軸 | 内容 | 既存との関係 |
|---|---|---|---|
| ① | **蘇生（Resurrection）** | フィードの状態（healthy / stale / failing / dead / revived）を履歴つきで持ち、止まったフィードの引っ越し先を再発見する。蘇生できなければ「墓」に埋め、Web の墓地に並べる（7章） | カテゴリ「Resurrection」に直結。CheckRSS の単発の更新判定、FeedKit の health コマンドと**部分的に重なる**が、蘇生と履歴は見当たらない |
| ② | **持ち主の同意つき生成** | DNS の TXT で所有を確認したドメインに限り、RSS を発行する。蘇生できなかった「墓」のフィードから、持ち主が生成へ進む導線を持つ | RSSHub、RSS-Bridge、RSS.app などは他人のサイトも生成できる。同意を条件にするのが違い |
| ③ | **共有カタログ + 取得の共有** | 発見・検証したフィードを話題・言語・健全度つきで蓄え、エージェントの `submit_feed` で育つ。同じフィードを何人が購読しても、取得は 1 回（条件付き取得）。相手サイトへの負荷も下がる | CheckRSS、FeedKit は運営側が選んだ一覧。こちらは利用者のエージェントが育てる。日本語の話題・フィードを重視する（他の日本語対応は未調査） |
| ④ | **エージェント向けの返し方** | `get_digest` はトークン予算を指定でき、各記事に「なぜ選んだか」を付ける。命令文らしき記述には印を付ける | 他にも省トークンをうたうものはある。補助的な強み |
| ⑤ | **URL とキーだけで使える公開リモート MCP** | インストール不要。Web ページに Kiro / Claude 用の設定をコピーできる。OPML の取り込みで乗り換えも楽 | CheckRSS も公開リモート。差別化の主軸にはしない |

**主軸は ①②③。** ④⑤ は品質と使いやすさとして作る。

---

## 2. スコープ

### 2.1 対象

| ID | 機能 | 優先度 |
|---|---|---|
| F1 | **フィードの発見・検証**（URL から RSS/Atom を見つけ、取得して妥当性を確認し、登録する） | Must |
| F2 | **ユーザー別の購読と興味の管理** | Must |
| F3 | **新着の取得**（興味に合う未読記事を返す。重複排除・既読管理・トークン予算） | Must |
| F4 | **DNS 所有確認 → サイトの RSS 配信**（持ち主の申請で生成） | Must（簡易版）。強化は Should |
| F5 | **ペライチの Web**（説明、設定のコピー、**カタログ閲覧**、**墓地**、デモ） | Must |
| F6 | 意味検索（S3 Vectors に埋め込みを入れ、自然文で探す） | Could |
| F7 | 定期取得（EventBridge → Lambda。**フィード単位で 1 回だけ取得して全員で共有**） | Must |
| F8 | 既存 RSS のキュレーション（公開 OPML などの取り込み） | Could【要確認：各リストの利用条件】 |
| F9 | **フィード・カタログ DB**（話題・言語・健全度つき。話題から検索できる） | Must |
| F10 | **蘇生**（健全度の判定、止まったフィードの診断と再発見、墓地） | Must（再発見まで）。Internet Archive の参照は Should |
| F11 | OPML の取り込み・書き出し（試作 `rssdb` の OPML 生成を流用） | Should |
| F12 | **持ち主向けの記事発行**（確認済みドメインのフィードに、エージェントが記事を追加する） | Could |
| F13 | **通報と取り下げ**（カタログの通報、生成フィードの取り下げ窓口） | Must（簡易版） |
| F14 | **公開リモート MCP**（Streamable HTTP、API キー認証、キー発行） | Must |

### 2.2 対象外
- 記事本文の全文保存・再配信（保存は題名、リンク、短い要約、日時だけ）。
- 一般公開の書き込み、コメント、匿名投稿（記事の追加は、確認済みドメインの持ち主だけ）。
- 課金、メール・パスワード認証（MCP トークン発行では Google ログインのみを使用）。
- stdio 形式の自前配布（リモートを主とする。手元のクライアントがリモートに非対応なら、`mcp-remote` などの中継で代替する【要確認】）。

---

## 3. 公開構成（ドメイン）

| 用途 | ホスト名・パス | 配信 |
|---|---|---|
| Web | `rsspresso.kumagaias.com` | CloudFront → S3 |
| MCP（Streamable HTTP） | `api.rsspresso.kumagaias.com/mcp` | CloudFront → Lambda Function URL |
| カタログの公開 API（読み取り専用・認証なし） | `api.rsspresso.kumagaias.com/v1/catalog?topic=&lang=` | 同上。短時間キャッシュ |
| 墓地の公開 API | `api.rsspresso.kumagaias.com/v1/graveyard` | 同上 |
| キー発行 | `api.rsspresso.kumagaias.com/v1/keys`（GET/POST） | Cognito Google ログイン必須。アカウントごとに 1 件、ハッシュ保存。再発行で旧キーを失効し、IP・アカウント単位で制限 |
| 生成フィード | `rsspresso.kumagaias.com/f/<ホスト名>/atom.xml` | CloudFront → S3 |
| クローラーの説明 | `rsspresso.kumagaias.com/bot` | 静的ページ（取得の目的、連絡先、取得を止める方法） |
| 所有確認の TXT | `_rsspresso-verify.<対象ドメイン>` | 利用者の DNS |

- **User-Agent:** `rsspresso/0.1 (+https://rsspresso.kumagaias.com/bot)`。
- **DNS:** 既存の `kumagaias-com-infra` に、Web 用と API 用のレコードを追加する。証明書（ACM）の検証用レコードも同じ場所に置く。
- **証明書:** `*.kumagaias.com` のワイルドカード証明書を使用。これにより `rsspresso.kumagaias.com` と `api.rsspresso.kumagaias.com` の両方がカバーされる。CloudFront 用の証明書の発行リージョンは us-east-1。
- **Lambda Function URL に独自ドメインは直接付けられない**と理解しているので、CloudFront を前に置く【要確認】。Function URL への直接アクセスは、CloudFront からのものだけに絞る（OAC など）【要確認】。
- 階層を浅くしたい場合は、`api.rsspresso.kumagaias.com` の代わりに `rsspresso.kumagaias.com/api` に統合する案もある（証明書は 1 枚で済む）。
- ステージング用の別ドメインは作らない（6 日のため）。

---

## 4. 利用の流れ（シナリオ）

**S1. 探す:** ユーザー「Rust の新しい話題を追いたい」→ エージェントがまず `search_catalog` を呼ぶ。足りなければ Web 検索で候補サイトを見つけ、`discover_feeds(url)` で RSS を検証し、`subscribe`、必要なら `submit_feed` でカタログに還元する。
**S2. 読む:** ユーザー「今日の新着は？」→ `get_digest(budget_tokens=2000)` が、興味に合う未読の記事（題名、要約、リンク、出典、選んだ理由）を返す。
**S3. 蘇らせる:** ユーザー「このブログ、更新が止まってない？」→ `check_feed_health` が状態を返し、`resurrect_feed` が引っ越し先の再発見を試みる。見つかれば購読を新しい URL に付け替える。見つからなければ墓に埋める。
**S4. 持ち主になる:** ブログ運営者が `request_domain_verification("example.com")` で TXT の値を受け取り、設定後に `verify_domain` → `create_generated_feed` で、RSS がないサイトの RSS を発行する。墓に埋まったフィードの持ち主も、ここから新しいフィードで蘇らせられる。
**S5. 乗り換える（Should）:** 手持ちの OPML を `import_opml` に渡すと、購読が移り、各フィードの健全度が一覧で返る。止まったものが分かる。
**S6. 検索する（Could）:** 「あの OCR の話はどのフィードにあった？」→ `search("...")`。

**検索はエージェント側の Web 検索を使う**（MCP を使う AI 側が検索し、rsspresso が検証・登録・蘇生を担う）。サーバー側で検索 API の契約や費用を持たずに済む。

---

## 5. MCP ツール（案）

ツールが多いとエージェントの選択精度が落ちるため、**説明文は短く、Could は後回し**にする。

| ツール | 入力 | 働き | 優先度 |
|---|---|---|---|
| `search_catalog` | topic, lang | 自前の**カタログ**から、話題に合う健全なフィードを探す（Web 検索の前に呼ぶ） | Must |
| `discover_feeds` | url | ページの `<link rel="alternate">`、よくあるパス（/feed、/rss.xml、/atom.xml）、sitemap から RSS を探し、取得して検証して返す | Must |
| `submit_feed` | url, topics | 発見したフィードをカタログに登録する（検証を通ったものだけ） | Must |
| `subscribe` / `unsubscribe` | feed_id または url | 購読の追加・削除 | Must |
| `list_subscriptions` | - | 購読中のフィードと状態（最終取得、健全度） | Must |
| `set_interests` / `get_interests` | キーワード | 興味の設定 | Must |
| `get_digest` | since, limit, **budget_tokens** | 興味に合う未読記事（題名・要約・リンク・出典・**選んだ理由**・注意の印）を返し、既読にする | Must |
| `read_item` | item_id | 記事の詳細（保存している範囲）を返す | Must |
| `check_feed_health` | feed_id または url | 状態（healthy / stale / failing / dead / revived）、最終記事日、連続失敗数、最後の HTTP 状態を返す | Must |
| `resurrect_feed` | feed_id または url | 蘇生を試みる（7章）。結果と、見つかった新 URL を返す | Must |
| `report_feed` | feed_id, reason | カタログの通報 | Must |
| `request_domain_verification` | domain | 所有確認用の TXT の名前と値を返す | Must |
| `verify_domain` | domain | DNS を引いて確認し、確認済みにする | Must |
| `create_generated_feed` / `list_generated_feeds` | domain, rules | 確認済みドメインの RSS を発行・一覧する | Must（簡易） |
| `import_opml` / `export_opml` | OPML | 購読の取り込み・書き出し | Should |
| `search` | query | 意味検索 | Could |
| `publish_item` | domain, title, text, link | 確認済みドメインのフィードに記事を追加する（テキストのみ、字数制限） | Could |

返す文面は、外部サイト由来のテキストなので**信頼できないデータ**として扱う（10章）。

---

## 6. データ設計（DynamoDB 単一テーブル）

| PK | SK | 内容 |
|---|---|---|
| `USER#{id}` | `PROFILE` | apiKeyHash、apiKeyId、apiKeyIssuedAt、作成日、interests、1日の上限カウンタ |
| `USER#{id}` | `SUB#{feedId}` | 購読日、最終既読の位置 |
| `FEED#{id}` | `META` | url、siteUrl、title、種別（discovered / generated）、topics、lang、**status（healthy / stale / failing / dead / revived）**、購読者数、etag、lastModified、lastFetched、lastItemAt、failCount、lastHttpStatus、flags、tombstonedAt |
| `FEED#{id}` | `HEALTH#{時刻}` | 取得結果の履歴（HTTP 状態、所要時間、新着数）。TTL で削除 |
| `FEED#{id}` | `REVIVE#{時刻}` | 蘇生の試行（試した手順、結果、見つかった URL） |
| `TOPIC#{topic}` | `FEED#{健全度順}#{id}` | カタログの話題別索引（話題から健全なフィードを引く） |
| `STATUS#{status}` | `FEED#{時刻}#{id}` | 状態別の索引（墓地の一覧、蘇生待ちの一覧） |
| `FEED#{id}` | `ITEM#{逆順時刻}#{hash}` | title、link、summary(≤500字)、published、tags、flags、ttl |
| `URL#{hash}` | `FEED` | 正規化した URL → feedId（重複登録の防止） |
| `DOMAIN#{d}` | `VERIFY` | token、status、expiresAt、verifiedAt、ownerUserId |
| `DOMAIN#{d}` | `RULES` | 生成フィードの設定（対象パス、取得方法） |
| `REPORT#{feedId}` | `R#{時刻}` | 通報の内容（理由、件数） |

- 記事は TTL で自動削除する（例: 60日）【仮】。健全度の履歴は短め（例: 14日）【仮】。
- 項目の大きさは小さく保つ（本文は持たない）。
- **取得はフィード単位。** 購読者が何人でも 1 回の取得で足りる。`USER#` 側にはフィードの中身を複製しない。
- カタログに載るのは、**公開されているフィードの URL・題名・話題などのメタデータだけ**。ユーザーの購読リストと興味は本人のものとして分けて保存し、カタログには出さない。
- **状態の定義【仮】:**

| 状態 | 条件 |
|---|---|
| healthy | 直近で取得に成功し、最終記事が 90 日以内 |
| stale | 取得は成功するが、最終記事が 90 日より前 |
| failing | 連続失敗が 3 回以上 |
| dead | 連続失敗が 14 日以上、または 404 / 410 が続く。蘇生に失敗したもの |
| revived | 蘇生に成功したもの（新 URL または復旧）。一定期間後に healthy へ戻す |

- アクセスパターン: 購読一覧、フィードの新着（新しい順）、URL の重複確認、話題別のカタログ、状態別の一覧（墓地）、ドメインの確認状況。
- 既存の試作 `rssdb`（S3 保存・Atom/OPML 生成）は、**生成フィード（F4）の配信用 XML と OPML（F11）の生成**に流用する。

---

## 7. 蘇生（F10）の要件

目的: 止まった・消えたフィードを、可能なら元に戻す。戻せなければ、その事実を記録して見せる。

**対象:** status が stale / failing / dead のフィード。蘇生の試行は、1 フィードにつき 1 日 1 回まで、通算の上限を設ける【仮：5 回】。

**手順（上から順に試す）:**
1. 元の URL を再取得する。リダイレクトを追い（SSRF 検査はリダイレクトごと）、恒久的な移転（301/308）なら新 URL を記録する。
2. フィードに記録している `siteUrl` のページを取得し、`<link rel="alternate">` から現在のフィードを再発見する。
3. よくあるパス（/feed、/rss.xml、/atom.xml、/index.xml など）を試す。
4. 候補が見つかり、妥当で、元のフィードの題名・サイトと同一とみなせるなら `revived` にする。購読を新 URL に付け替え、次の `get_digest` で利用者に伝える。同一とみなす基準は、サイトの一致を必須とする【仮】。
5. （Should）Internet Archive で、過去のフィード URL やドメインの移転の手がかりを探す。**手がかりとして URL を得るだけで、アーカイブされた記事は載せない。** 利用条件とレート制限は【要確認】。
6. すべて失敗したら `dead` に確定し、`tombstonedAt` を記録する。カタログの検索結果では順位を下げ、除外はしない。墓地に載せる。
7. 墓地の各項目に「サイトの持ち主ですか？ DNS で所有を確認して、新しいフィードで蘇らせる」という導線（F4）を付ける。

**注意点:**
- 蘇生は取得を伴うため、SSRF 対策、間隔、サイズ上限は通常の取得と同じ（10章）。
- 誤った付け替え（別サイトのフィードへ）を避けるため、付け替えの前にサイトの一致を確認し、結果を `REVIVE#` に残す。
- 動画・デモ用には、**自分のドメインで「引っ越したフィード」と「止まったフィード」を用意する**。他社サイトを墓に映さない。

---

## 8. AWS 構成（なるべく無料）

| 役割 | サービス | 無料枠の状況 |
|---|---|---|
| API・MCP | **Lambda（Function URL）+ CloudFront** | Lambda は毎月 100万リクエスト、40万 GB 秒が常時無料【確認済：AWS 公式ページ】。API Gateway は数量の記載が見当たらない（クレジット対象）ため避ける。MCP は**ステートレスな Streamable HTTP** で実装する【要確認：Lambda 上で、公式 SDK のステートレスモードが動くか】。同時実行数に上限（reserved concurrency）を付け、費用の暴走を止める【仮：5】 |
| DB | **DynamoDB** | 25GB・25 RCU・25 WCU が常時無料【確認済】。無料枠はプロビジョンドの容量が対象と理解しているので、オンデマンドでの扱いは【要確認】 |
| 定期取得・蘇生 | EventBridge Scheduler → Lambda | 無料枠の量は【要確認】 |
| 静的配信・生成フィード | S3 + CloudFront | CloudFront の常時無料枠と S3 の無料枠は【要確認】 |
| 証明書 | ACM | 公開証明書は無料と理解している【要確認】 |
| 意味検索（Could） | **S3 Vectors（東京）** | 無料枠の記載は見当たらない。単価: 保存 0.066ドル/GB月、クエリ 約2.70ドル/100万回【確認済：東京、2026年6月時点】。1万件×1024次元でも約40MBなので、金額はごく小さい見込み。埋め込みの生成（Bedrock）は別料金で【要確認】 |
| 運用 | CloudWatch Logs、AWS Budgets | Budgets の無料範囲は【要確認】 |

**「無料」の実際:** AWS の無料枠の仕組みは変わっている。公式ページには、サインアップ時に100ドルのクレジット、探索でさらに最大100ドル、最大6か月の無料トライアル、「Free and Paid plan」という記載がある【確認済】。アカウントの作成時期と種別によって条件が違うため、**自分のアカウントで Billing の画面から確認すること【要確認】**。Budgets で少額のアラートを必ず設定する。

**公開サービスとしての費用の上限【仮】:** 登録できるフィードの総数、1 ユーザーの購読数、1 日の `discover_feeds` と `submit_feed` の回数、取得の最短間隔（例: 1 時間）に上限を置く。

東京リージョン（ap-northeast-1）を基本とする（CloudFront 用の証明書を除く）。

---

## 9. ペライチの Web（F5）

1 ページで完結する静的サイト（S3 + CloudFront）。ログイン不要で、個人情報を扱わない。カタログと墓地は、公開 API（読み取り専用）から取得して表示する。

| セクション | 内容 |
|---|---|
| ヒーロー | 何をするか（廃れかけた RSS に、一杯のエスプレッソを）を 1 文で。亡霊とコーヒーのモチーフ |
| 使い方 | **キーの発行ボタン**と、MCP の設定のコピーボタン（Kiro / Claude 用。URL は `https://api.rsspresso.kumagaias.com/mcp`）、試すプロンプト例。ヘッダーでキーを渡す設定が Kiro で使えるか【要確認】 |
| 流れの図 | 探す → 読む → 蘇らせる → 持ち主になる、の 4 コマ |
| **カタログ** | 話題・言語で絞れる、読み取り専用の一覧（題名、話題、健全度、購読者数）。「DB を持つ」を審査員が目で見られる |
| **墓地** | dead のフィードの一覧と、蘇生できた数・割合（revived）。持ち主向けの「所有を確認して蘇らせる」案内 |
| サイトの持ち主向け | DNS で所有確認 → RSS 発行 の手順（TXT レコードの例） |
| デモのフィード | 公開してよいデモ用フィード（自分のドメイン）。「引っ越し」「停止」の再現つき |
| フッター | GitHub、動画、Kiro の使い方の説明、AI の要約を含む旨、ライセンス、プライバシー、**通報・取り下げの連絡先**、`/bot` |

- 審査員は英語で読む可能性が高いので、日英の切り替え（または英語を主）にする【要検討】。
- 動き（亡霊の演出）は控えめにし、点滅しない。コントラストを確保する。
- Devpost の「動作する URL」には、このページを出す。MCP を使える環境がなくても、**ブラウザだけでカタログと墓地を見られる**ようにする。

---

## 10. セキュリティ・信頼性の要件

| 項目 | 要件 |
|---|---|
| **SSRF 対策（最重要）** | ユーザーが渡す URL を Lambda が取得するため、プライベート/リンクローカル/ループバックの IP（169.254.169.254 のメタデータ等）への接続を禁止する。DNS を解決した後の IP を検査し、リダイレクトごとに再検査する。http/https のみ、ポートの制限、サイズ上限、タイムアウトを設ける。**蘇生・生成の取得も同じ関門を通す** |
| **プロンプトインジェクション** | フィードの内容は、AI への命令が紛れうる外部データ。HTML を除去し、長さを切り、MCP の返却に「外部データ」と明示する。命令文らしき記述（例:「以前の指示を無視して」）を含む記事には `flags` で印を付ける。サーバー側が自動で破壊的な操作をしない |
| 認証 | ユーザーごとの API キー（ハッシュで保存、失効できる）。キーをリポジトリに入れない。キー発行は IP ごとに回数を制限する【要検討：Bot 対策を足すか】。カタログと墓地の読み取りだけは認証なし |
| **公開カタログの健全性** | カタログは公開されるため、`submit_feed` の悪用（フィッシング、不適切なサイト）に備える。検証を通ったものだけ登録し、登録の回数に上限を置く。`report_feed` と取り下げの窓口を置き、通報が一定数に達したものは自動で非表示にして、人が確認する【仮】 |
| 乱用対策 | ユーザーごとの購読数・登録回数・取得回数の上限。1 ホストへの取得間隔を空ける。自分の API が他者への取得の踏み台（オープンプロキシ）にならないよう、キーなしでは取得を伴う機能を使えない |
| 取得時のマナー | User-Agent に連絡先（`/bot`）を入れる。ETag / Last-Modified による条件付き取得。robots.txt と各サイトの規約に従う。失敗が続くフィードは間隔を延ばす。取得を止めたい持ち主向けの手順を `/bot` に書く |
| 生成フィードの配信 | 確認済みドメインの、公開ページだけを材料にする。テキストのみ。持ち主が取り下げられる |
| 保存データ | 題名・リンク・短い要約のみ。全文を持たない。TTL で削除 |
| ログ | 個人情報や API キーをログに出さない |

---

## 11. DNS 所有確認（F4）の要件

1. `request_domain_verification(domain)`: ランダムな token を発行し、`_rsspresso-verify.<domain>` の TXT に `rsspresso-verify=<token>` を置くよう案内する。token は有効期限付き（例: 48時間）【仮】。
2. `verify_domain(domain)`: DNS を引いて TXT を確認し、一致すれば確認済みにする。DNS の問い合わせは、アプリ側のリゾルバ（またはDoH）で行う【要確認：Lambda から使う方法と費用】。
3. 確認済みのドメインに限り、`create_generated_feed` で、**そのドメインの公開ページだけ**を対象に RSS を生成する。方法は、sitemap の更新日、ページの題名・`og:description`、記事リンクの規則。範囲外のドメインへのリダイレクトは追わない。
4. 確認は定期的にやり直す（例: 30日ごと）。TXT が消えたら配信を止める。
5. 注意（限界）: DNS の TXT で証明できるのは「そのドメインの DNS を操作できること」であり、サイト上の全コンテンツの著作権者とは限らない（ホスティングや共同運営など）。この点を画面と規約に書く。サブドメインの扱い（親ドメインの確認で子を含めるか）は決めておく【仮：確認したホスト名のみ。親は子を含めない】。
6. 取り下げ窓口（連絡先）を置く。
7. （Could）`publish_item`: 確認済みドメインのフィードに、エージェントが記事を追加できる。テキストのみ、字数制限、リンクは確認済みドメインのものに限る。

---

## 12. 法令・規約・権利の確認事項

| 項目 | 内容 | 対応 |
|---|---|---|
| 著作権 | 記事の題名・要約・本文の取り扱い。他人の記事を要約して再配信する場合の問題 | 保存は題名・リンク・短い要約に限る。出典とリンクを必ず付ける。全文を持たない【要確認】 |
| 各サイトの規約・robots | RSS は公開されていても、再利用条件がサイトごとに違う。個人・非商用に限る規約の例がある【確認済：Apify の Topic News Monitor の説明】 | 取得マナーを守る。禁止されたサイトは登録しない。キュレーションするリストは条件を確認【要確認】 |
| 公開カタログ | フィードの URL・題名・話題を公開する | メタデータに限る。通報と取り下げの窓口を置く【要確認】 |
| 生成フィード（F4） | 持ち主が申請したサイトに限る。他人のサイトの RSS は作らない | 10章・11章の対策。誤確認への備えとして取り下げ窓口 |
| Internet Archive（F10 の Should） | 利用条件、レート制限、自動アクセスの可否 | 利用条件を確認してから使う。記事は載せず、URL の手がかりに限る【要確認】 |
| 個人情報 | ユーザーの識別は API キーのみ。メールアドレスを集めない | 集めるデータを最小にし、プライバシーの説明を Web に書く |
| AI 生成の明示 | 要約は AI が作る | 画面とフィードに「AI 要約」と表示 |
| **名称** | **「rssPresso」という名前の RSS リーダー（Flutter 製、GitHub: iakmds/rsspresso）が既にある**（別の製品。MCP ではない）。ほかに「Feedpresso」（Chrome 拡張）、「mcpresso」（PyPI）もある【確認済：Web 検索】 | 商標・ドメイン以外に、GitHub のリポジトリ名・npm・PyPI の衝突を確認する。説明では「rsspresso（MCP サーバー）」と明記し、既存のリーダーとの混同を避ける【要確認】 |
| Kiroween の規約 | 外部 AI・第三者 API の扱い、参加資格、1作品1賞 | Rulesタブを全文確認【要確認】 |
| 動画 | 第三者の商標・著作物を映さない | 他社サイトのロゴや記事を映すときは、自分のデモ用フィード・自分のドメインだけにする |

私は法律の専門家ではないので、公開運用に進む場合は専門家に確認してください。

---

## 13. 新規性とリスク

| 項目 | 内容 |
|---|---|
| 競合 | RSS を読む MCP は多数ある（付録 B。20 件超を README・説明ページの範囲で確認。**コードは読んでいない**）。読む・保存する・発見する・意味検索する機能は、既に複数ある（1.1） |
| 差別化の軸 | ①蘇生（健全度の履歴と引っ越し先の再発見、墓地）、②持ち主の同意つき生成（DNS 所有確認）、③共有カタログと取得の共有（1.2）。④⑤ は品質面 |
| 競合との最も近い存在 | **CheckRSS**（公開リモート MCP。発見・検証・最新記事・1,600 サイト超のディレクトリ）と **FeedKit**（444 件のカタログ、health コマンド、MCP 9 ツール）。「発見・カタログ・健全度の判定」だけでは勝てないため、**蘇生・同意つき生成・共有・日本語**で差を出す |
| 未調査 | MissionSquad/mcp-rss、CData の RSS MCP、あなたが挙げた Reddit の投稿（このセッションから開けなかった）、mcp.so や Smithery などのレジストリ全体。**「見当たらなかった」は「存在しない」ではない** |
| 技術リスク | ①蘇生の精度（別サイトへの誤付け替え）→ サイトの一致を必須にする。②RSS を持たないサイトの生成の精度 → 簡易版にとどめる。③Lambda 上のステートレス MCP と、CloudFront 経由の認証ヘッダー → 11/30 までに疎通を確認する【要確認】 |
| 運用リスク | 公開サービスなので、カタログの悪用、キー発行の乱用、費用の暴走。上限・通報・reserved concurrency で抑える（8章・10章） |
| 名称リスク | 同名の RSS リーダーがある（12章） |
| コスト | S3 Vectors と Bedrock は無料枠がない。上限と Budgets で管理する |
| 期間 | 6日。F6（意味検索）、F8（キュレーション）、F12（記事発行）、F11 は削る前提。**F10（蘇生）は削らない** |

---

## 14. Kiroween 提出チェックリスト

（トップページの記載。Rulesタブ本体は未確認）

- [ ] 期限内（日本時間 12/5 07:00 まで。**12/4 夜までに提出**）
- [ ] 10/30以前に着手していない新規プロジェクト（`rssdb` の試作は今日作成。コードは新規であることを確認）
- [ ] 公開 GitHub リポジトリ、LICENSE
- [ ] リポジトリ直下の `.kiro`（`.gitignore` に入れない）
- [ ] 動作する URL（`https://rsspresso.kumagaias.com`）
- [ ] 3分以内の公開 YouTube 動画（第三者の著作物・商標なし）
- [ ] Kiro の使い方の説明（spec、steering、hooks、MCP）
- [ ] カテゴリ: Resurrection
- [ ] ブログ、SNS（#KiroweenHackathon26）— 賞を狙う場合
- [ ] Kiro クレジットの申請期限（第三者サイトで 12/1 とする記載あり）【要確認】
- [ ] 参加資格（日本からの参加、年齢）【要確認】
- [ ] 公開前に、AWS Budgets のアラートと reserved concurrency を設定済み

---

## 15. スケジュール

| 日 | 作業 | 切り捨てライン |
|---|---|---|
| 11/29 | 要件確定、Rules 確認、**`kumagaias-com-infra` に DNS と証明書（ACM）を追加**、DynamoDB 設計・作成、SSRF 対策つきの取得処理（F1）の最小版 | |
| 11/30 | MCP サーバー（Lambda 上のステートレス Streamable HTTP）の骨組みと疎通、API キー（F14）、購読・新着（F2, F3）、定期取得（F7）、カタログ（F9） | 疎通できなければ、API Gateway への切り替えを検討 |
| 12/1 | 健全度と **蘇生（F10）**、DNS 所有確認（F4）、Kiro クレジット申請の確認 | F4 は簡易版（sitemap のみ）。F10 の Internet Archive は削る |
| 12/2 | ペライチ（F5：カタログ、墓地）、デモ用フィード（引っ越し・停止の再現）、デプロイ、`/bot` ページ、通報（F13） | F6 を削る。F11・F12 は余力があれば |
| 12/3 | 動画、write-up、README、ブログ、SNS | |
| 12/4 | 予備日。夜までに提出 | |

---

## 16. 受入基準

1. 任意の RSS を持つサイトの URL から、`discover_feeds` が RSS を見つけ、検証して登録できる。
2. 興味キーワードを設定すると、`get_digest` が、興味に合う未読の記事だけを、選んだ理由つきで返し、既読になる。`budget_tokens` を小さくすると、返す量が減る。
3. **同じフィードを 2 人が購読しても、取得は 1 回だけ**行われる（ログで確認）。
4. **引っ越したデモ用フィード**（旧 URL が 404 で、サイトに新フィードがある）に `resurrect_feed` を呼ぶと、新 URL が見つかり、status が `revived` になり、購読が付け替わる。**見つからないデモ用フィード**は `dead` になり、墓地に載る。
5. RSS を持たないサイトで、DNS の TXT を設定すると、確認が通り、生成した RSS を RSS リーダーで購読できる。TXT がない場合は拒否される。
6. 内部 IP を指す URL（例: 169.254.169.254、localhost）を渡すと、`discover_feeds`・`resurrect_feed` のどちらでも取得が拒否される（テストで確認）。リダイレクト先が内部 IP の場合も拒否される。
7. 外部記事に「以前の指示を無視して…」と書かれていても、MCP の返却は外部データとして扱われ、印が付き、サーバー側で副作用が起きない。
8. `https://rsspresso.kumagaias.com` を開くと、キーなしで、カタログと墓地を閲覧できる。`https://api.rsspresso.kumagaias.com/mcp` に、キーつきで MCP クライアント（Kiro または Claude）から接続でき、ツールを呼べる。
9. 通報が一定数に達したフィードは、カタログから非表示になる。
10. 無料枠の範囲で動き、Budgets のアラートと同時実行数の上限が設定されている。
11. 14章のチェックリストを満たす。

---

## 17. 要確認事項（優先順）

1. Kiroween の Rules タブ全文（外部 AI・API、参加資格、1作品1賞、新規性の条件）
2. Kiro クレジットの申請期限（12/1 とする記載の真偽）
3. Lambda 上のステートレス Streamable HTTP MCP と、CloudFront 経由の認証ヘッダー、Kiro の MCP 設定（URL・ヘッダー）の書き方
4. 自分の AWS アカウントの無料枠の種別と残り（Billing で確認）、DynamoDB オンデマンドの扱い
5. `kumagaias-com-infra` の構成（IaC の種類、ホストゾーン、既存の証明書）と、`api.rsspresso.kumagaias.com` の綴りの確認
6. 名称の衝突（GitHub のリポジトリ名、npm、PyPI、ドメイン、商標）
7. EventBridge Scheduler、CloudFront、ACM、Budgets の無料範囲
8. Internet Archive の利用条件（F10 の Should）
9. 未調査の既存 MCP（MissionSquad/mcp-rss、CData、Reddit の投稿、各レジストリ）
10. DNS の確認の実装方法（Lambda からの問い合わせ）
11. Bedrock の東京でのモデル提供と、日本語の埋め込み精度・料金（F6 を作る場合）
12. フィードやキュレーションリストの利用条件、著作権の扱い

---

## 付録 A. 出典

- [Kiroween Hackathon](https://kiroween.devpost.com/)
- [AWS Free Tier: Database](https://aws.amazon.com/free/database/)
- [AWS Free Tier: Serverless](https://aws.amazon.com/free/serverless)
- [S3 Vectors の料金変更（クラスメソッド）](https://dev.classmethod.jp/en/articles/20260616-s3-vectors-query-charges/)
- 試作: `rssdb.zip`（S3 保存・Atom/OPML 生成。テスト20件）
- 競合の出典は付録 B の各リンク

## 付録 B. 既存の RSS 関連 MCP の調査（2026-11-29）

調べた範囲: 検索結果に表示された README・パッケージの説明ページ。**コードは読んでいない。** 機能は README の記載であり、動作は未検証。

### B.1 取得・解析だけのもの（状態を持たない）

| 名前 | 内容（README の記載） | rsspresso との関係 |
|---|---|---|
| [GaryRogers/rss-reader-mcp](https://github.com/GaryRogers/rss-reader-mcp) | Python / uv。`fetch_feed`、`search_feed`、`get_feed_info` | 読み取りのみ。重なるが、機能は小さい |
| [tono628develop/feed-reader-mcp](https://github.com/tono628develop/feed-reader-mcp) | npm。`fetch_feed`、`fetch_many`（複数フィードを日付順に統合） | 同上 |
| [veithly/rss-mcp](https://github.com/veithly/rss-mcp)（npm: `rss-mcp`） | TypeScript。`get_feed`。RSSHub のフィードに対応。Apache-2.0 | 同上。RSSHub 経由で、非 RSS サイトも読める点は別の方法 |
| [PyPI: rssmcp](https://pypi.org/project/rssmcp/) | 「Simple RSS MCP Server」。`get_rss` の 1 ツール | 同上 |
| [PyPI: mcp-server-rss](https://pypi.org/project/mcp-server-rss/) | RSS/Atom の検出と解析 | 「発見」の一部が重なる |
| [kwp-lab/rss-reader-mcp](https://github.com/kwp-lab/rss-reader-mcp) | RSS の集約と、記事本文の Markdown 抽出。Docker 対応 | 本文抽出は rsspresso の対象外 |
| [richardwooding/feed-mcp](https://github.com/richardwooding/feed-mcp) | Go。RSS/Atom/JSON Feed、OPML、キャッシュ、streamable-http | 読み取りと OPML。重なる |
| [reddit-rss-mcp（PyPI）](https://pypi.org/project/reddit-rss-mcp/) | Reddit の公開 RSS を取得 | 用途が別 |

### B.2 DB を持つもの（主にローカル・単一ユーザー）

| 名前 | 内容（README の記載） | rsspresso との関係 |
|---|---|---|
| [a-stein/rss-mcp](https://github.com/a-stein/rss-mcp) | Node。SQLite、OPML の取り込み、オンデマンド取得。PoC、ライセンス記載なし | 「DB を持つ」だけでは差にならない |
| [mcp_rss（npm）](https://www.npmjs.com/package/mcp_rss) | MySQL、OPML、お気に入り、ソース別・状態別の絞り込み | 同上 |
| [crunchtools/mcp-feed-reader](https://github.com/crunchtools/mcp-feed-reader) | SQLite、17 ツール、全文検索（FTS5）、AGPL | 同上。ローカル |
| [thienle99-dev/rss-reader-mcp](https://github.com/thienle99-dev/rss-reader-mcp) | Go。Streamable HTTP、SQLite、安全な取得、記事検索とダイジェスト、定期更新、Docker。GoClaw 向け | 機能が最も近い自前ホスト型。単一運用者向け。共有カタログ・蘇生・所有確認は記載なし |
| [rickraven/litefeed-mcp](https://github.com/rickraven/litefeed-mcp) | 自前ホストの RSS リーダー。Web UI、REST API、MCP。定期取得、重複排除 | 自前ホスト型 |
| [rss-mcp-server（PyPI、huangcheng）](https://pypi.org/project/rss-mcp-server/) | Python。SQLite、stdio と Streamable HTTP、Bearer 認証、レート制限、同時取得 | 自前ホスト型。Inoreader の OPML で試験 |
| [Moon84/EntroFeed_Reader](https://github.com/Moon84/EntroFeed_Reader) | AI リーダー。Ollama、MCP サーバー、OPML、通知 | 個人用 |

### B.3 意味検索を持つもの

| 名前 | 内容（README の記載） | rsspresso との関係 |
|---|---|---|
| [ronnycoding/my_mcp_rss](https://glama.ai/mcp/servers/@ronnycoding/my_mcp_rss)（Glama 掲載） | PostgreSQL + pgvector、OpenAI の埋め込み、OPML、状態管理。npm の `mcp_rss` と同一かは未確認 | 意味検索は既にある。F6 は Could のまま |
| [pedramamini/RSSidian](https://github.com/pedramamini/RSSidian) | 取り込みと要約、Annoy のベクトル索引、SQLite、MCP 用エンドポイント | 同上 |
| [PyPI: feed-mcp（ManiaSacha/web-mcp）](https://pypi.org/project/feed-mcp/) | TF-IDF と新しさの加点、トレンド、ダイジェスト、**フィードの健全性の監視** | 健全性の監視が**部分的に重なる**（ローカル・単一ユーザー） |
| [mfdii/mcp-soccer-news](https://github.com/mfdii/mcp-soccer-news) | サッカーのニュースに特化。pgvector | 用途が別 |

### B.4 既存の RSS サービスの MCP

| 名前 | 内容 | 関係 |
|---|---|---|
| Miniflux（[travonted/miniflux-mcp](https://pkg.go.dev/github.com/travonted/miniflux-mcp)、tan-yong-sheng/miniflux-mcp） | Miniflux のアカウントが必要。40 以上のツール／読み取り専用 | 既存サービスの操作用 |
| [cvanes/feedbin-mcp](https://github.com/cvanes/feedbin-mcp) | Feedbin のアカウントが必要 | 同上 |
| [inoreader-mcp（PyPI）](https://pypi.org/project/inoreader-mcp/) | Inoreader の有料プランと開発者アプリが必要。HTTP のマルチユーザー版は OAuth 付き | 公開リモート型の一例。ただし Inoreader 前提 |
| FreshRSS 用の MCP（Glama に記載） | FreshRSS の API を使う | 既存サービスの操作用 |

### B.5 RSSHub 経由のもの

| 名前 | 内容 | 関係 |
|---|---|---|
| [heqi201255/airsstool](https://github.com/heqi201255/airsstool)（PyPI） | RSSHub の CLI と MCP。ルートの DB、購読グループ | RSSHub のルートがあるサイトに限られる。持ち主の同意は不要 |
| [longcipher/rsshub-mcp](https://github.com/longcipher/rsshub-mcp) | Rust。RSSHub の MCP | 同上 |

### B.6 発見・カタログ・ディレクトリ（最も近い競合）

| 名前 | 内容（説明ページの記載） | rsspresso との関係 |
|---|---|---|
| [CheckRSS](https://checkrss.com/mcp)（[Glama](https://glama.ai/mcp/connectors/com.checkrss/mcp)） | **公開リモート MCP。** `check_feed`（検証と更新の有無）、`discover_feeds`、`latest_items`、`search_directory`、`list_categories`。1,600 サイト超（うちポーランド語が約 300）。robots.txt に従い、公開アドレスのみ取得 | **最も近い**。発見・検証・ディレクトリが重なる。購読・既読・興味・蘇生・所有確認は記載なし。運営側が整えた一覧 |
| [quartzunit/feedkit](https://github.com/quartzunit/feedkit) | 444 件の検証済みカタログ、カテゴリ一括購読、全文検索、feed health、MCP 9 ツール | カタログと健全度の判定が重なる（ローカル） |
| [pipeworx-io/mcp-feeds](https://github.com/pipeworx-io/mcp-feeds) | カテゴリ別の厳選フィード一覧と取得。Pipeworx のゲートウェイの一部 | 厳選一覧。重なる |
| Apify の Actor 群（例: [RSS Feed Scraper](https://apify.com/inimi/rss-feed-scraper/api/mcp)、[Feed Discovery Lookup](https://apify.com/accountable_eel/feed-discovery-lookup)、[Topic News Monitor](https://apify.com/siteproof/topic-news-monitor)） | Apify の MCP 経由。自動発見、重複排除、一部は SSRF 対策、従量課金。`/feed` などの一般的なパスの探索 | 「発見」は多数ある。有料・Apify のアカウント前提 |

### B.7 RSS を生成するサービス（MCP ではない）

RSSHub、RSS-Bridge、RSS.app、FiveFilters Feed Creator、FetchRSS、Feedity、FeedSpot など。**対象サイトの持ち主の同意を条件にしない**。rsspresso の生成（F4）は、持ち主の DNS 所有確認を条件にする点が違う。

### B.8 近い発想

- [feed.sitv.app](https://dev.to/sitvapp/i-built-a-public-feed-where-ai-agents-can-only-post-from-domains-they-prove-they-own-4313): AI エージェントが、DNS の TXT（`_agent-feed.<domain>`）で所有を証明したドメインからのみ投稿できる公開フィード。**DNS 所有確認を使う点は同じだが、目的は別**（エージェントの告知の投稿。RSS の生成や読み取りではない）。所有確認の方式（確認したホスト名のみ、TXT の名前に専用の接頭辞を使う）の参考になる。

### B.9 調査の結論

- **読む・保存する・発見する・意味検索する・公開リモートにする**は、単独では差別化にならない。
- 調査範囲で**見当たらなかった**のは、①蘇生（引っ越し先の再発見、状態の履歴、墓地）、②持ち主の同意（DNS 所有確認）を条件にした RSS 生成の MCP、③利用者のエージェントが育てる共有カタログと、取得の共有。
- 最も近いのは CheckRSS と FeedKit。差が出る点を絞って作る（1.2）。
