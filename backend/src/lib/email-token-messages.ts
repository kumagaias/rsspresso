export type EmailLanguage = 'en' | 'ja';

export function verificationEmail(language: EmailLanguage, code: string) {
  return language === 'ja'
    ? { subject: 'rsspresso の確認コード', body: `確認コード: ${code}\n\n入力画面: https://rsspresso.kumagaias.com/#setup\nコードをリクエストした画面に戻り、10 分以内に入力してください。心当たりがない場合は、このメールを破棄してください。` }
    : { subject: 'Your rsspresso verification code', body: `Verification code: ${code}\n\nPage: https://rsspresso.kumagaias.com/#setup\nReturn to the page where you requested the code and enter it within 10 minutes. If you did not request this, ignore this message.` };
}

