/**
 * ブラウザ上の問題エディタと共通で使うふりがな・分数記法シンタックス検証
 */
export function validateRichSyntax(text) {
  const s = String(text ?? '');
  let depth = 0;
  let tokenStart = -1;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '{' || ch === '｛') {
      if (depth > 0) return { ok: false, reason: '括弧が入れ子です' };
      depth = 1;
      tokenStart = i + 1;
    } else if (ch === '}' || ch === '｝') {
      if (depth === 0) return { ok: false, reason: '開き括弧がありません' };
      const inner = s.slice(tokenStart, i).trim();
      if (!inner) return { ok: false, reason: '括弧内が空です' };
      const parts = inner.split(/[|｜]/);
      if (parts.length === 2) {
        if (!parts[0].trim() || !parts[1].trim()) {
          return { ok: false, reason: '漢字またはよみが空です' };
        }
      } else if (parts.length > 2) {
        return { ok: false, reason: '区切り線が多すぎます' };
      } else if (!/^(?:(-?\d+)\s+)?(-?\d+)\/(\d+)$/.test(inner)) {
        return { ok: false, reason: '{漢字|よみ} の形にしてください' };
      }
      depth = 0;
    }
  }
  if (depth !== 0) return { ok: false, reason: '閉じ括弧がありません' };
  return { ok: true, reason: '' };
}
