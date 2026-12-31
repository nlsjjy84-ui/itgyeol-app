// 받침에 따라 조사 고르기 — 한국어 문장에만 쓴다(다른 언어는 조사 없이 번역문 그대로). (2026-12-31)

/** 낱말의 마지막 글자에 받침이 있나. 한글로 끝나지 않으면 알 수 없으므로 null */
export function hasBatchim(word) {
  const c = String(word || '').slice(-1).charCodeAt(0);
  if (!(c >= 0xac00 && c <= 0xd7a3)) return null;
  return (c - 0xac00) % 28 !== 0;
}

/** 이/가: 징이 · 장구가. 한글로 끝나지 않으면 「이(가)」로 둔다 */
export function iGa(word) {
  const b = hasBatchim(word);
  if (b === null) return `${word}이(가)`;
  return b ? `${word}이` : `${word}가`;
}
