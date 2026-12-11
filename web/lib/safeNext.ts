// Only same-site paths are allowed as a post-sign-in destination (no open redirects).
export function safeNext(v: unknown, fallback = '/app'): string {
  const s = typeof v === 'string' ? v : '';
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\') ? s : fallback;
}
