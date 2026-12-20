/**
 * ふりがな記法 {漢字|かんじ} / ｛漢字｜かんじ｝ および
 * 分数記法 {分子/分母} / {整数 分子/分母} の共通パーサーとWeb Speech読み上げ管理
 */

export const UD_FONT_FAMILY =
  '"UD デジタル 教科書体 N-R", "UD Digi Kyokasho N-R", "BIZ UDPGothic", "Hiragino Maru Gothic ProN", "Noto Sans JP", sans-serif';

const TOKEN_REGEX = /[｛{]([^{}｛｝]+)[｝}]/g;

/**
 * 文字列をトークン列に分解する
 * トークン種別:
 * - { type: 'text', text }
 * - { type: 'ruby', base, ruby }
 * - { type: 'frac', whole, num, den }
 */
export function parseRichText(input) {
  const str = String(input ?? '');
  const tokens = [];
  let lastIdx = 0;

  TOKEN_REGEX.lastIndex = 0;
  let match;
  while ((match = TOKEN_REGEX.exec(str)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: 'text', text: str.slice(lastIdx, match.index) });
    }
    const inner = match[1].trim();
    const pipeIdx = inner.search(/[|｜]/);
    if (pipeIdx !== -1) {
      const base = inner.slice(0, pipeIdx).trim();
      const ruby = inner.slice(pipeIdx + 1).trim();
      if (base && ruby) {
        tokens.push({ type: 'ruby', base, ruby });
      } else {
        tokens.push({ type: 'text', text: base || ruby || match[0] });
      }
    } else {
      // 分数チェック: "3/4" または "1 2/5"
      const fracMatch = inner.match(/^(?:(-?\d+)\s+)?(-?\d+)\/(\d+)$/);
      if (fracMatch) {
        tokens.push({
          type: 'frac',
          whole: fracMatch[1] || '',
          num: fracMatch[2],
          den: fracMatch[3]
        });
      } else {
        tokens.push({ type: 'text', text: match[0] });
      }
    }
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < str.length) {
    tokens.push({ type: 'text', text: str.slice(lastIdx) });
  }
  return tokens;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * HTML文字列へ変換する（ルビON/OFF・横線分数対応）
 */
export function formatRichHTML(input, showRuby = true) {
  const tokens = parseRichText(input);
  let html = '';
  for (const t of tokens) {
    if (t.type === 'text') {
      html += escapeHtml(t.text).replace(/\n/g, '<br>');
    } else if (t.type === 'ruby') {
      if (showRuby) {
        html += `<ruby>${escapeHtml(t.base)}<rt>${escapeHtml(t.ruby)}</rt></ruby>`;
      } else {
        html += escapeHtml(t.base);
      }
    } else if (t.type === 'frac') {
      const wholePart = t.whole ? `<span class="m-frac-whole">${escapeHtml(t.whole)}</span>` : '';
      html += `<span class="m-frac">${wholePart}<span class="m-frac-body"><span class="m-frac-num">${escapeHtml(t.num)}</span><span class="m-frac-den">${escapeHtml(t.den)}</span></span></span>`;
    }
  }
  return html;
}

/**
 * 記号を除去した表示用プレーン文字列（文字数カウント等に使用）
 */
export function toPlainText(input) {
  const tokens = parseRichText(input);
  return tokens
    .map((t) => {
      if (t.type === 'text') return t.text;
      if (t.type === 'ruby') return t.base;
      if (t.type === 'frac') return t.whole ? `${t.whole} ${t.num}/${t.den}` : `${t.num}/${t.den}`;
      return '';
    })
    .join('');
}

/**
 * Web Speech API 読み上げ用の自然な日本語テキストへ変換
 * ルビがある語は常にルビの読みで読む
 */
export function toSpeechText(input) {
  const tokens = parseRichText(input);
  return tokens
    .map((t) => {
      if (t.type === 'text') return t.text;
      if (t.type === 'ruby') return t.ruby;
      if (t.type === 'frac') {
        const f = `${t.den}ぶんの${t.num}`;
        return t.whole ? `${t.whole}と${f}` : f;
      }
      return '';
    })
    .join('')
    .replace(/□/g, 'しかく')
    .replace(/×/g, 'かける')
    .replace(/÷/g, 'わる')
    .replace(/cm²/g, '平方センチメートル')
    .replace(/m²/g, '平方メートル')
    .replace(/km²/g, '平方キロメートル')
    .replace(/cm³/g, '立方センチメートル')
    .replace(/m³/g, '立方メートル');
}

/**
 * Web Speech API ラッパー
 */
export class SpeechManager {
  constructor() {
    this.enabled = false;
    this.rate = 1.0;
    this.speaking = false;
    this._timer = null;
  }

  setRate(rate) {
    const n = Number(rate);
    if (Number.isFinite(n)) {
      this.rate = Math.max(0.6, Math.min(2.0, n));
    }
  }

  cancel() {
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
    this.speaking = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {
        // ignore
      }
    }
  }

  /**
   * テキストを読み上げ，完了時に onDone を呼ぶ。
   * 音声合成非対応や無応答時でもハングしないよう安全タイムアウトを設ける。
   */
  speak(rawText, onDone) {
    this.cancel();
    if (!this.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onDone) onDone();
      return;
    }

    const speechText = toSpeechText(rawText).trim();
    if (!speechText) {
      if (onDone) onDone();
      return;
    }

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (this._timer) {
        clearTimeout(this._timer);
        this._timer = null;
      }
      this.speaking = false;
      if (onDone) onDone();
    };

    try {
      const utter = new SpeechSynthesisUtterance(speechText);
      utter.lang = 'ja-JP';
      utter.rate = this.rate;
      utter.pitch = 1.04;
      utter.onend = finish;
      utter.onerror = finish;

      // 安全タイムアウト（読み上げ速度に応じて調整，最大15秒）
      const msPerChar = 235 / Math.max(0.6, this.rate);
      const timeoutMs = Math.min(15000, Math.max(2500, Math.round(speechText.length * msPerChar + 2500)));
      this._timer = setTimeout(finish, timeoutMs);

      this.speaking = true;
      window.speechSynthesis.speak(utter);
    } catch (_) {
      finish();
    }
  }
}
