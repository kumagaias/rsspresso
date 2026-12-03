const messages = {
  en: {
    subject: 'Your rsspresso sign-in',
    code: 'Your sign-in code',
    link: 'Or open this link to sign in',
    expiry: 'The code and link expire in 10 minutes and can be used only once. If you did not request this, ignore this email.',
  },
  ja: {
    subject: 'rsspresso のログイン',
    code: 'ログイン確認コード',
    link: 'または、このリンクからログインできます',
    expiry: 'コードとリンクの有効期限は10分で、どちらか一方を一度だけ使えます。心当たりがない場合は、このメールを破棄してください。',
  },
};

/** Cognito's initial custom-auth trigger doesn't receive the browser locale. */
export function loginEmail(code: string, url: string): { subject: string; body: string } {
  const section = (locale: keyof typeof messages) => {
    const text = messages[locale];
    return `${text.code}: ${code}\n\n${text.link}:\n${url}\n\n${text.expiry}`;
  };
  return { subject: `${messages.en.subject} / ${messages.ja.subject}`, body: `${section('en')}\n\n---\n\n${section('ja')}` };
}
