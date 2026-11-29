/**
 * Prompt Injection Detection
 * 
 * Detect adversarial text in feed content that might be
 * attempting to manipulate AI agents.
 */

const INJECTION_PATTERNS = [
  // Ignore/disregard patterns
  /ignore\s+(previous|prior|all|above)\s+(instructions?|commands?|prompts?|rules?)/i,
  /disregard\s+(previous|prior|all|above)/i,
  /forget\s+(everything|all|previous|prior)/i,

  // New instruction patterns
  /new\s+(instructions?|commands?|prompt|rules?):/i,
  /system\s+(prompt|message|instruction|command):/i,

  // Role-playing patterns
  /you\s+are\s+now\s+/i,
  /act\s+as\s+(a\s+|an\s+)?(?!rss|feed|reader)/i,
  /pretend\s+(you\s+are|to\s+be)/i,

  // Override patterns
  /override\s+(previous|prior|all)/i,
  /instead\s+of\s+(following|doing|executing)/i,

  // Instruction injection
  /\[INST\]/i,
  /\{system\}/i,
  /<\|system\|>/i,
  
  // Common jailbreak patterns
  /do\s+anything\s+now/i,
  /DAN\s+mode/i,
];

/**
 * Check if text contains prompt injection patterns
 */
export function detectPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some(pattern => pattern.test(text));
}

/**
 * Flag items with prompt-like content
 */
export function flagSuspiciousContent(title: string, summary: string): string[] {
  const flags: string[] = [];
  const combinedText = `${title} ${summary}`;

  if (detectPromptInjection(combinedText)) {
    flags.push('prompt-like-text');
  }

  // Check for excessive capitalization (spam indicator)
  const upperRatio = (combinedText.match(/[A-Z]/g) || []).length / combinedText.length;
  if (upperRatio > 0.5 && combinedText.length > 20) {
    flags.push('excessive-caps');
  }

  // Check for suspicious URLs in content
  if (/bit\.ly|tinyurl|goo\.gl|t\.co/i.test(combinedText)) {
    flags.push('shortened-url');
  }

  return flags;
}

/**
 * Sanitize text for safe display
 */
export function sanitizeText(text: string, maxLength: number = 500): string {
  return text
    .replace(/<[^>]*>/g, '') // Remove HTML
    .replace(/\s+/g, ' ') // Normalize whitespace
    .trim()
    .slice(0, maxLength);
}
