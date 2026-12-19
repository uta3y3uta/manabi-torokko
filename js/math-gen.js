/**
 * 算数・数学プロシージャル問題自動生成エンジン（1年〜6年＋大人 × レベル1〜10）
 * - 平成29年告示の学習指導要領に基づく学年別単元
 * - 計算で答えの正しさを保証し，よくある誤答アルゴリズムで wrong を生成（correct !== wrong 厳密保証）
 * - 分数は {分子/分母} / {整数 分子/分母} 記法で看板・HTML双方に横線分数表示
 * - 時計・角度・図形の問題には2D Canvas描画用の diagram 仕様オブジェクトを添付
 */

import { toPlainText } from './speech.js';

export function gcd(a, b) {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function lcm(a, b) {
  return Math.abs(Math.trunc(a * b)) / gcd(a, b);
}

/** 誤差ゼロの既約分数クラス */
export class Frac {
  constructor(num, den = 1) {
    if (den === 0) throw new Error('Division by zero in Frac');
    const sign = den < 0 ? -1 : 1;
    const g = gcd(num, den);
    this.num = (sign * Math.trunc(num)) / g;
    this.den = (sign * Math.trunc(den)) / g;
  }

  add(other) {
    return new Frac(this.num * other.den + other.num * this.den, this.den * other.den);
  }

  sub(other) {
    return new Frac(this.num * other.den - other.num * this.den, this.den * other.den);
  }

  mul(other) {
    return new Frac(this.num * other.num, this.den * other.den);
  }

  div(other) {
    return new Frac(this.num * other.den, this.den * other.num);
  }

  equals(other) {
    return this.num === other.num && this.den === other.den;
  }

  /** 横線分数トークン文字列へ変換 */
  toToken(preferMixed = false) {
    if (this.den === 1) return String(this.num);
    if (preferMixed && Math.abs(this.num) > this.den) {
      const sign = this.num < 0 ? '-' : '';
      const absN = Math.abs(this.num);
      const whole = Math.floor(absN / this.den);
      const rem = absN % this.den;
      if (rem === 0) return `${sign}${whole}`;
      return `{${sign}${whole} ${rem}/${this.den}}`;
    }
    return `{${this.num}/${this.den}}`;
  }
}

/** 誤答候補リストから正解と確実に異なる1つを選ぶ安全ヘルパー */
function pickSafeWrong(correctStr, candidates, rng, fallbackFn) {
  const cPlain = toPlainText(correctStr).trim();
  for (const cand of candidates) {
    if (cand == null) continue;
    const s = String(cand).trim();
    if (!s) continue;
    if (s !== correctStr && toPlainText(s).trim() !== cPlain && toPlainText(s).length <= 20) {
      return s;
    }
  }
  if (fallbackFn) {
    for (let k = 1; k <= 12; k++) {
      const fb = String(fallbackFn(k)).trim();
      if (fb && fb !== correctStr && toPlainText(fb).trim() !== cPlain) {
        return fb;
      }
    }
  }
  return `${correctStr}0`;
}

function fmtDec(n, digits = 3) {
  return Number(n.toFixed(digits)).toString();
}

// ============================================================================
// 学年別問題ジェネレータ群
// ============================================================================

function genGrade1(level, rng) {
  const pools = [];

  // 1. たし算・ひき算（レベルに応じて数を大きく，くり上がり・くり下がり・3口・文章題へ）
  pools.push(() => {
    if (level <= 2) {
      const a = rng.int(1, 5);
      const b = rng.int(1, 4);
      const ans = a + b;
      const wrong = pickSafeWrong(String(ans), [ans + 1, ans - 1, ans + 2], rng, (k) => ans + k);
      return {
        unit: 'たしざん',
        q: `${a} ＋ ${b} ＝ ？`,
        correct: String(ans),
        wrong,
        explain: `${a}に ${b}を あわせると ${ans} に なります。`
      };
    }
    if (level <= 4) {
      const ans = rng.int(2, 6);
      const b = rng.int(1, 4);
      const a = ans + b;
      const wrong = pickSafeWrong(String(ans), [ans + 1, Math.max(1, ans - 1), a + b], rng, (k) => ans + k);
      return {
        unit: 'ひきざん',
        q: `${a} － ${b} ＝ ？`,
        correct: String(ans),
        wrong,
        explain: `${a}から ${b}を ひくと のこりは ${ans} です。`
      };
    }
    if (level <= 6) {
      // くり上がりのあるたし算
      const a = rng.int(6, 9);
      const b = rng.int(11 - a, 9);
      const ans = a + b;
      // よくある誤答: 10のくり上がりを忘れる(ans-10)，1つずれる
      const wrong = pickSafeWrong(
        String(ans),
        [ans - 10, ans + 1, ans - 1],
        rng,
        (k) => ans + k
      );
      return {
        unit: 'くりあがりのたしざん',
        q: `${a} ＋ ${b} ＝ ？`,
        correct: String(ans),
        wrong,
        explain: `${a}に ${10 - a}を たして 10，のこりの ${b - (10 - a)}と あわせて ${ans} です。`
      };
    }
    if (level <= 8) {
      // くり下がりのあるひき算
      const a = rng.int(11, 17);
      const ones = a - 10;
      const b = rng.int(ones + 1, 9);
      const ans = a - b;
      // よくある誤答: 逆引きしてしまう 10 + (b - ones) など
      const revErr = 10 + (b - ones);
      const wrong = pickSafeWrong(
        String(ans),
        [ans + 1, Math.max(1, ans - 1), revErr],
        rng,
        (k) => ans + k
      );
      return {
        unit: 'くりさがりのひきざん',
        q: `${a} － ${b} ＝ ？`,
        correct: String(ans),
        wrong,
        explain: `10から ${b}を ひいて ${10 - b}，${ones}と あわせて ${ans} です。`
      };
    }
    // Lv 9-10: 3口の計算と文章題
    if (rng.chance(0.5)) {
      const a = rng.int(7, 12);
      const b = rng.int(3, 6);
      const c = rng.int(4, 8);
      const ans = a - b + c;
      const wrong = pickSafeWrong(
        String(ans),
        [a - (b + c), ans + 2, ans - 1],
        rng,
        (k) => ans + k
      );
      return {
        unit: '3つのかずのけいさん',
        q: `${a} － ${b} ＋ ${c} ＝ ？`,
        correct: String(ans),
        wrong,
        explain: `まず ${a}－${b}＝${a - b}，そこに ${c}を たして ${ans} です。`
      };
    } else {
      const a = rng.int(7, 9);
      const b = rng.int(5, 8);
      const ans = a + b;
      const wrong = pickSafeWrong(
        `${ans}こ`,
        [`${ans - 1}こ`, `${Math.abs(a - b)}こ`, `${ans + 1}こ`],
        rng,
        (k) => `${ans + k}こ`
      );
      return {
        unit: 'ぶんしょうだい',
        q: `りんごが ${a}こ あります。${b}こ もらうと，ぜんぶで なんこに なりますか？`,
        correct: `${ans}こ`,
        wrong,
        explain: `${a}＋${b}＝${ans} なので，ぜんぶで ${ans}こ です。`
      };
    }
  });

  // 2. 100までの数・大きさくらべ
  pools.push(() => {
    if (level <= 4) {
      const tens = rng.int(2, 8);
      const ones = rng.int(1, 9);
      const ans = tens * 10 + ones;
      const wrong = pickSafeWrong(
        String(ans),
        [ones * 10 + tens, tens + ones, ans + 10],
        rng,
        (k) => ans + k
      );
      return {
        unit: '100までのかず',
        q: `10が ${tens}こと，1が ${ones}こで いくつ？`,
        correct: String(ans),
        wrong,
        explain: `10が ${tens}こで ${tens * 10}，1が ${ones}こで あわせて ${ans} です。`
      };
    } else {
      const a = rng.int(4, 9) * 10 + rng.int(1, 8);
      const b = (a % 10) * 10 + Math.floor(a / 10);
      const pair = a === b ? [a, a + 9] : [a, b];
      const big = Math.max(pair[0], pair[1]);
      const small = Math.min(pair[0], pair[1]);
      return {
        unit: 'おおきさくらべ',
        q: `${pair[0]} と ${pair[1]}，おおきい かずは どっち？`,
        correct: String(big),
        wrong: String(small),
        explain: `10のくらいの かずを くらべると，${big}の ほうが おおきいですね。`
      };
    }
  });

  // 3. 時計の読み方（Canvas図版つき！）
  pools.push(() => {
    const hour = rng.int(1, 11);
    let minute;
    if (level <= 3) {
      minute = rng.chance(0.5) ? 0 : 30;
    } else if (level <= 7) {
      minute = rng.int(1, 11) * 5;
    } else {
      minute = rng.int(1, 58);
      if (minute % 5 === 0) minute = (minute + 2) % 60 || 1;
    }
    const label =
      minute === 0
        ? `${hour}じ`
        : minute === 30 && level <= 3
          ? `${hour}じはん`
          : `${hour}じ${minute}ふん`;

    // よくある誤答: 1時間読み違え，長針の数字をそのまま分で読む（例: 4=20分を4分と読む），5分ずれ
    const numOnDial = Math.max(1, Math.round(minute / 5));
    const wrongCands = [
      minute === 0 ? `${(hour % 12) + 1}じ` : `${(hour % 12) + 1}じ${minute}ふん`,
      minute % 5 === 0 && minute !== numOnDial ? `${hour}じ${numOnDial}ふん` : null,
      `${hour}じ${((minute + 5) % 60) || 5}ふん`
    ];
    const wrong = pickSafeWrong(label, wrongCands, rng, (k) => `${hour}じ${(minute + k) % 59 + 1}ふん`);

    return {
      unit: 'とけいのよみかた',
      q: 'とけいは なんじ なんふんを さして いますか？',
      correct: label,
      wrong,
      explain: `みじかい はりと ながい はりの めもりを よむと，${label} です。`,
      diagram: { type: 'clock', hour, minute }
    };
  });

  return rng.pick(pools)();
}

function genGrade2(level, rng) {
  const pools = [];

  // 1. かけ算九九
  pools.push(() => {
    const a = level <= 4 ? rng.int(2, 5) : rng.int(4, 9);
    const b = level <= 3 ? rng.int(2, 6) : rng.int(3, 9);
    if (level >= 8) {
      // 九九＋たし算の文章題
      const extra = rng.int(2, 7);
      const ans = a * b + extra;
      const wrong = pickSafeWrong(
        `${ans}こ`,
        [`${a * (b + 1) + extra}こ`, `${(a + b) + extra}こ`, `${a * b}こ`],
        rng,
        (k) => `${ans + k}こ`
      );
      return {
        unit: 'かけ算の文章題',
        q: `1ふくろに ${a}こずつ 入った あめが ${b}ふくろと，ばらで ${extra}こ あります。ぜんぶで なんこ？`,
        correct: `${ans}こ`,
        wrong,
        explain: `${a}×${b}＝${a * b} に ${extra}を たして，ぜんぶで ${ans}こ です。`
      };
    }
    const ans = a * b;
    const wrong = pickSafeWrong(
      String(ans),
      [a * (b - 1), a * (b + 1), (a - 1) * b, a + b],
      rng,
      (k) => ans + k
    );
    return {
      unit: 'かけ算九九',
      q: `${a} × ${b} ＝ ？`,
      correct: String(ans),
      wrong,
      explain: `${a}の だんの 九九で，${a}×${b}＝${ans} です。`
    };
  });

  // 2. 2〜3けたのたし算・ひき算
  pools.push(() => {
    if (level <= 5) {
      const a = rng.int(24, 68);
      const b = rng.int(15, 49);
      const ans = a + b;
      // くり上がり忘れ誤答
      const noCarry = Math.floor(a / 10 + b / 10) * 10 + ((a % 10) + (b % 10)) % 10;
      const wrong = pickSafeWrong(String(ans), [noCarry, ans - 10, ans + 10], rng, (k) => ans + k);
      return {
        unit: '2けたのたし算',
        q: `${a} ＋ ${b} ＝ ？`,
        correct: String(ans),
        wrong,
        explain: `一のくらいの くり上がりに 気をつけて 計算すると ${ans} です。`
      };
    } else {
      const a = rng.int(120, 450);
      const b = rng.int(45, 118);
      const ans = a - b;
      const wrong = pickSafeWrong(String(ans), [ans + 10, ans - 10, ans + 100], rng, (k) => ans + k);
      return {
        unit: '3けたのひき算',
        q: `${a} － ${b} ＝ ？`,
        correct: String(ans),
        wrong,
        explain: `くらいを そろえて くり下がりを 計算すると ${ans} です。`
      };
    }
  });

  // 3. 長さ（mm・cm・m）とかさ（mL・dL・L）の単位換算
  pools.push(() => {
    const mode = rng.int(0, 2);
    if (mode === 0) {
      const cm = rng.int(2, 9);
      const mm = level <= 4 ? 0 : rng.int(1, 8);
      const ans = cm * 10 + mm;
      const qStr = mm === 0 ? `${cm}cm は 何mm？` : `${cm}cm ${mm}mm は 何mm？`;
      // よくある誤答: 1cm=100mm と勘違い
      const wrong = pickSafeWrong(
        `${ans}mm`,
        [`${cm * 100 + mm}mm`, `${cm + mm}mm`, `${ans + 10}mm`],
        rng,
        (k) => `${ans + k * 10}mm`
      );
      return {
        unit: '長さの単位',
        q: qStr,
        correct: `${ans}mm`,
        wrong,
        explain: `1cm＝10mm なので，${ans}mm になります。`
      };
    }
    if (mode === 1) {
      const l = rng.int(1, 5);
      const dl = level <= 4 ? 0 : rng.int(1, 9);
      const ans = l * 10 + dl;
      const qStr = dl === 0 ? `${l}L は 何dL？` : `${l}L ${dl}dL は 何dL？`;
      const wrong = pickSafeWrong(
        `${ans}dL`,
        [`${l * 100 + dl}dL`, `${l * 1000 + dl}dL`, `${ans + 10}dL`],
        rng,
        (k) => `${ans + k * 10}dL`
      );
      return {
        unit: 'かさの単位',
        q: qStr,
        correct: `${ans}dL`,
        wrong,
        explain: `1L＝10dL なので，${ans}dL です。`
      };
    }
    // 1L = 1000mL
    const l = rng.int(1, 4);
    const ans = l * 1000;
    return {
      unit: 'かさの単位',
      q: `${l}L は 何mL ですか？`,
      correct: `${ans}mL`,
      wrong: `${l * 100}mL`,
      explain: `1L＝1000mL なので，${l}Lは ${ans}mL です。`
    };
  });

  // 4. 時刻と時間 / 10000までの数 / かんたんな分数
  pools.push(() => {
    const sub = rng.int(0, 2);
    if (sub === 0) {
      const th = rng.int(2, 9);
      const ten = rng.int(1, 8);
      const ans = th * 1000 + ten * 10;
      const wrong = th * 100 + ten * 10;
      return {
        unit: '10000までの数',
        q: `1000を ${th}こと，10を ${ten}こ あわせた 数は？`,
        correct: String(ans),
        wrong: String(wrong),
        explain: `百のくらいと 一のくらいが 0 になるので，${ans} です。`
      };
    }
    if (sub === 1) {
      const n = rng.pick([2, 3, 4, 8]);
      const ans = `{1/${n}}`;
      const wrong = `{1/${n === 2 ? 4 : 2}}`;
      return {
        unit: 'かんたんな分数',
        q: `1つの ピザを 同じ 大きさに ${n}つに 分けた 1つ分を 何と あらわす？`,
        correct: ans,
        wrong,
        explain: `${n}つに 等しく 分けた 1つ分は ${ans} です。`
      };
    }
    const hour = rng.int(1, 10);
    const startMin = rng.pick([10, 15, 20, 30]);
    const addMin = level <= 5 ? 20 : 35;
    const totalMin = hour * 60 + startMin + addMin;
    const eh = Math.floor(totalMin / 60);
    const em = totalMin % 60;
    const correct = em === 0 ? `${eh}時ちょうど` : `${eh}時${em}分`;
    const wrong = `${hour}時${startMin + addMin}分` === correct
      ? `${eh + 1}時${em}分`
      : em === 0 ? `${hour}時50分` : `${eh - 1}時${em + 10}分`;
    return {
      unit: '時刻と時間',
      q: `とけいの 時こくから ${addMin}分たったら，何時何分に なりますか？`,
      correct,
      wrong: pickSafeWrong(correct, [wrong, `${eh}時${(em + 10) % 60}分`], rng, (k) => `${eh}時${(em + k * 5) % 55 + 1}分`),
      explain: `${hour}時${startMin}分から ${addMin}分 すすむと，${correct} です。`,
      diagram: { type: 'clock', hour, minute: startMin }
    };
  });

  return rng.pick(pools)();
}

function genGrade3(level, rng) {
  const pools = [];

  // 1. わり算（あまりなし・あまりあり）
  pools.push(() => {
    const divisor = rng.int(3, 9);
    const quot = rng.int(3, 9);
    if (level <= 3) {
      const dividend = divisor * quot;
      const wrong = pickSafeWrong(
        String(quot),
        [quot + 1, quot - 1, divisor],
        rng,
        (k) => quot + k
      );
      return {
        unit: 'わり算',
        q: `${dividend} ÷ ${divisor} ＝ ？`,
        correct: String(quot),
        wrong,
        explain: `${divisor}×${quot}＝${dividend} なので，答えは ${quot} です。`
      };
    }
    const rem = rng.int(1, divisor - 1);
    const dividend = divisor * quot + rem;
    const correct = `${quot} あまり ${rem}`;
    // よくある誤答: 商を1小さくしてあまりが割る数以上，またはあまり計算ずれ
    const wrongCands = [
      `${quot - 1} あまり ${rem + divisor}`,
      `${quot} あまり ${rem === 1 ? 2 : rem - 1}`,
      `${quot + 1} あまり ${rem}`
    ];
    return {
      unit: 'あまりのあるわり算',
      q: `${dividend} ÷ ${divisor} の 商と あまりは？`,
      correct,
      wrong: pickSafeWrong(correct, wrongCands, rng, (k) => `${quot + k} あまり ${rem}`),
      explain: `${divisor}×${quot}＝${divisor * quot} で，${dividend}－${divisor * quot}＝${rem} あまります。あまりは わる数より 小さくします。`
    };
  });

  // 2. かけ算の筆算（2〜3けた×1〜2けた）
  pools.push(() => {
    const a = level <= 5 ? rng.int(14, 48) : rng.int(23, 86);
    const b = level <= 6 ? rng.int(3, 8) : rng.int(12, 26);
    const ans = a * b;
    const carryMiss = ans - (Math.floor(((a % 10) * (b % 10)) / 10) * 10 || 10);
    const wrong = pickSafeWrong(
      String(ans),
      [carryMiss, ans + 10, ans - b],
      rng,
      (k) => ans + k * 10
    );
    return {
      unit: 'かけ算の筆算',
      q: `${a} × ${b} ＝ ？`,
      correct: String(ans),
      wrong,
      explain: `くり上がりを わすれずに 計算すると，${a}×${b}＝${ans} です。`
    };
  });

  // 3. 小数（10分の1の位）と分数のたし算・ひき算（同分母）
  pools.push(() => {
    if (rng.chance(0.5)) {
      const a10 = rng.int(14, 58);
      const b10 = rng.int(13, 39);
      const isAdd = rng.chance(0.6);
      const ans10 = isAdd ? a10 + b10 : a10 - b10;
      const correct = fmtDec(ans10 / 10, 1);
      // よくある誤答: 小数点を無視したり，1.0を0.1ずらす
      const wrong = pickSafeWrong(
        correct,
        [fmtDec((ans10 + (isAdd ? -10 : 10)) / 10, 1), String(ans10), fmtDec((ans10 + 1) / 10, 1)],
        rng,
        (k) => fmtDec((ans10 + k) / 10, 1)
      );
      return {
        unit: '小数の計算',
        q: `${fmtDec(a10 / 10, 1)} ${isAdd ? '＋' : '－'} ${fmtDec(b10 / 10, 1)} ＝ ？`,
        correct,
        wrong,
        explain: `0.1が いくつ分かを 考えて 計算すると，${correct} になります。`
      };
    } else {
      const den = rng.pick([5, 6, 7, 8, 9]);
      const n1 = rng.int(1, den - 2);
      const n2 = rng.int(1, den - n1 - 1);
      const correct = `{${n1 + n2}/${den}}`;
      // 超定番の誤答: 分母どうしも足してしまう！
      const wrong = `{${n1 + n2}/${den * 2}}`;
      return {
        unit: '分数のたし算',
        q: `{${n1}/${den}} ＋ {${n2}/${den}} ＝ ？`,
        correct,
        wrong: pickSafeWrong(correct, [wrong, `{${Math.max(1, n1 + n2 - 1)}/${den}}`], rng, (k) => `{${n1 + n2 + k}/${den}}`),
        explain: `分母は そのままにして 分子だけ たすので，${correct} です。`
      };
    }
  });

  // 4. 長さ(km)・重さ(kg/g)・□を使った式
  pools.push(() => {
    if (rng.chance(0.5)) {
      const km = rng.int(1, 6);
      const m = rng.pick([50, 80, 250, 400]);
      const ans = km * 1000 + m;
      const isWeight = rng.chance(0.5);
      const uBig = isWeight ? 'kg' : 'km';
      const uSmall = isWeight ? 'g' : 'm';
      // よくある誤答: 空位の0を抜かして 2km 50m = 250m とするミス！
      const wrong = `${km * 100 + m}${uSmall}`;
      return {
        unit: isWeight ? '重さの単位' : '長さの単位',
        q: `${km}${uBig} ${m}${uSmall} は 何${uSmall} ですか？`,
        correct: `${ans}${uSmall}`,
        wrong: pickSafeWrong(`${ans}${uSmall}`, [wrong, `${ans + 100}${uSmall}`], rng, (k) => `${ans + k * 100}${uSmall}`),
        explain: `1${uBig}＝1000${uSmall} なので，${km * 1000}＋${m}＝${ans}${uSmall} です。`
      };
    } else {
      const x = rng.int(12, 48);
      const b = rng.int(14, 39);
      const sum = x + b;
      // よくある誤答: 逆算で足してしまう sum + b
      return {
        unit: '□を使った式',
        q: `□ ＋ ${b} ＝ ${sum} のとき，□に あてはまる 数は？`,
        correct: String(x),
        wrong: String(sum + b),
        explain: `□＝${sum}－${b} を計算して，□は ${x} です。`
      };
    }
  });

  return rng.pick(pools)();
}

function genGrade4(level, rng) {
  const pools = [];

  // 1. 計算のきまり（四則混合・カッコ）
  pools.push(() => {
    const a = rng.int(8, 25);
    const b = rng.int(3, 8);
    const c = rng.int(3, 7);
    const ans = a + b * c;
    // 超定番の誤答: 左から順番に (a + b) * c を計算してしまう！
    const leftToRight = (a + b) * c;
    const wrong = pickSafeWrong(
      String(ans),
      [leftToRight, ans + b, ans - c],
      rng,
      (k) => ans + k
    );
    return {
      unit: '計算のきまり',
      q: `${a} ＋ ${b} × ${c} ＝ ？`,
      correct: String(ans),
      wrong,
      explain: `たし算より かけ算を 先に 計算するので，${a}＋${b * c}＝${ans} です。`
    };
  });

  // 2. 小数の加減乗除（桁数ちがいの罠）・がい数・億兆
  pools.push(() => {
    const mode = rng.int(0, 2);
    if (mode === 0) {
      // 3.4 + 1.25 のような桁数ちがい
      const a = rng.int(12, 58) / 10;
      const bHun = rng.int(11, 89);
      const b = (bHun % 10 === 0 ? bHun + 3 : bHun) / 100;
      const ans = fmtDec(a + b, 2);
      // よくある誤答: 右端をそろえて 3.4 + 1.25 = 1.59 のように足すミス
      const alignErr = fmtDec((Math.round(a * 10) + Math.round(b * 100)) / 100, 2);
      return {
        unit: '小数のたし算',
        q: `${fmtDec(a, 1)} ＋ ${fmtDec(b, 2)} ＝ ？`,
        correct: ans,
        wrong: pickSafeWrong(ans, [alignErr, fmtDec(a + b + 0.1, 2)], rng, (k) => fmtDec(a + b + k * 0.1, 2)),
        explain: `小数点の 位置を そろえて 計算すると，${ans} になります。`
      };
    }
    if (mode === 1) {
      const thousands = rng.int(2, 8);
      const hundreds = rng.pick([4, 5]); // 4か5の境界が四捨五入の良問！
      const rest = rng.int(12, 98);
      const num = thousands * 1000 + hundreds * 100 + rest;
      const ans = (hundreds >= 5 ? thousands + 1 : thousands) * 1000;
      const other = (hundreds >= 5 ? thousands : thousands + 1) * 1000;
      return {
        unit: 'がい数（四捨五入）',
        q: `${num} を 四捨五入して，千の位までの がい数に すると？`,
        correct: String(ans),
        wrong: String(other),
        explain: `ひとつ下の 百の位が ${hundreds} なので，${hundreds >= 5 ? '切り上げて' : '切り捨てて'} ${ans} に なります。`
      };
    }
    // 仮分数と帯分数
    const den = rng.pick([3, 4, 5, 7]);
    const whole = rng.int(1, 4);
    const rem = rng.int(1, den - 1);
    const impNum = whole * den + rem;
    const correct = `{${whole} ${rem}/${den}}`;
    const wrong = `{${whole} ${den - rem === rem ? 1 : den - rem}/${den}}`;
    return {
      unit: '帯分数と仮分数',
      q: `仮分数 {${impNum}/${den}} を 帯分数に なおすと？`,
      correct,
      wrong: pickSafeWrong(correct, [`{${whole + 1} ${rem}/${den}}`, wrong], rng, (k) => `{${whole + k} ${rem}/${den}}`),
      explain: `${impNum}÷${den}＝${whole} あまり ${rem} なので，${correct} です。`
    };
  });

  // 3. 角度（Canvas図版つき！）
  pools.push(() => {
    const known = rng.int(3, 14) * 10 + (level >= 6 ? 5 : 0);
    const ans = 180 - known;
    // よくある誤答: 90度から引いたり，計算が10度ずれる
    const wrongCands = [
      known < 90 ? `${90 - known}度` : null,
      `${ans + 10}度`,
      `${ans - 10}度`
    ];
    return {
      unit: '角の大きさ',
      q: `一直線（180度）から ${known}度を ひいた，のこりの 角 ア の大きさは？`,
      correct: `${ans}度`,
      wrong: pickSafeWrong(`${ans}度`, wrongCands, rng, (k) => `${ans + k * 10}度`),
      explain: `一直線の 角は 180度 なので，180－${known}＝${ans}度 です。`,
      diagram: { type: 'supplementary_angle', knownDeg: known }
    };
  });

  // 4. 面積（Canvas図形つき！＆単位換算 1m² = 10000cm²）
  pools.push(() => {
    if (level >= 7 && rng.chance(0.45)) {
      const m2 = rng.int(2, 7);
      const ans = m2 * 10000;
      return {
        unit: '面積の単位',
        q: `${m2}m² は 何cm² ですか？`,
        correct: `${ans}cm²`,
        wrong: `${m2 * 100}cm²`,
        explain: `1m＝100cm なので，1m²＝100×100＝10000cm² です。よって ${ans}cm² です。`
      };
    }
    const w = rng.int(4, 14);
    const h = rng.int(3, 12);
    const area = w * h;
    // よくある誤答: まわりの長さ (w + h) * 2 と混同！
    const perim = (w + h) * 2;
    const wrong = pickSafeWrong(
      `${area}cm²`,
      [`${perim}cm²`, `${(w + h)}cm²`, `${area + w}cm²`],
      rng,
      (k) => `${area + k * 2}cm²`
    );
    return {
      unit: '長方形の面積',
      q: `たて ${h}cm，横 ${w}cm の 長方形の 面積は？`,
      correct: `${area}cm²`,
      wrong,
      explain: `長方形の 面積＝たて×横 なので，${h}×${w}＝${area}cm² です。`,
      diagram: { type: 'shape_rect', w, h }
    };
  });

  return rng.pick(pools)();
}

function genGrade5(level, rng) {
  const pools = [];

  // 1. 異分母分数のたし算・ひき算（通分・約分）
  pools.push(() => {
    const pairs = [
      [2, 3],
      [3, 4],
      [2, 5],
      [3, 5],
      [4, 6],
      [6, 8]
    ];
    const [d1, d2] = rng.pick(pairs);
    const f1 = new Frac(1, d1);
    const f2 = new Frac(1, d2);
    const isAdd = level <= 6 || rng.chance(0.55);
    const res = isAdd ? f1.add(f2) : (f1.num * f2.den > f2.num * f1.den ? f1.sub(f2) : f2.sub(f1));
    const leftF = isAdd || f1.num * f2.den > f2.num * f1.den ? `{1/${d1}}` : `{1/${d2}}`;
    const rightF = isAdd || f1.num * f2.den > f2.num * f1.den ? `{1/${d2}}` : `{1/${d1}}`;
    const correct = res.toToken(false);
    // 超定番誤答: 分母どうし・分子どうしをそのまま足し引きする！
    const naiveWrong = isAdd
      ? `{2/${d1 + d2}}`
      : `{1/${Math.max(2, Math.abs(d1 - d2))}}`;
    return {
      unit: '分数の通分と計算',
      q: `${leftF} ${isAdd ? '＋' : '－'} ${rightF} ＝ ？`,
      correct,
      wrong: pickSafeWrong(correct, [naiveWrong, `{${res.num + 1}/${res.den}}`], rng, (k) => `{${res.num + k}/${res.den + 1}}`),
      explain: `分母の 最小公倍数 ${lcm(d1, d2)} で 通分して 計算すると，${correct} です。`
    };
  });

  // 2. 小数のかけ算・わり算（小数点の位置ミス，1より小さい数をかける/わる大小判断）
  pools.push(() => {
    if (level >= 7 && rng.chance(0.45)) {
      const base = rng.int(12, 48);
      const dec = rng.pick([0.4, 0.5, 0.8]);
      const ans = fmtDec(base / dec, 1);
      // よくある誤答: わり算だから小さくなると思って base * dec にする！
      const mulErr = fmtDec(base * dec, 1);
      return {
        unit: '小数のわり算',
        q: `${base} ÷ ${dec} ＝ ？`,
        correct: ans,
        wrong: pickSafeWrong(ans, [mulErr, fmtDec(base / (dec * 10), 2)], rng, (k) => String(Number(ans) + k)),
        explain: `1より 小さい 数で わると，商は もとの ${base} より 大きく なり，${ans} です。`
      };
    }
    const a = rng.int(2, 9) / 10;
    const b = rng.int(3, 9) / 10;
    const ans = fmtDec(a * b, 2);
    // よくある誤答: 0.4 * 0.6 = 2.4 の小数点位置ミス！
    const shiftErr = fmtDec(a * b * 10, 1);
    return {
      unit: '小数のかけ算',
      q: `${fmtDec(a, 1)} × ${fmtDec(b, 1)} ＝ ？`,
      correct: ans,
      wrong: pickSafeWrong(ans, [shiftErr, fmtDec(a + b, 1)], rng, (k) => fmtDec(a * b + k * 0.05, 2)),
      explain: `小数点以下の けた数を あわせて 2けた とるので，答えは ${ans} です。`
    };
  });

  // 3. 割合・百分率・速さ・倍数約数
  pools.push(() => {
    const sub = rng.int(0, 2);
    if (sub === 0) {
      const price = rng.pick([500, 800, 1000, 1200, 1500, 2000]);
      const pct = rng.pick([10, 20, 30, 25]);
      if (level <= 6) {
        const ans = Math.round((price * pct) / 100);
        return {
          unit: '割合と百分率',
          q: `${price}円の ${pct}% は 何円ですか？`,
          correct: `${ans}円`,
          wrong: `${price - ans}円`,
          explain: `${pct}%は 割合 ${fmtDec(pct / 100, 2)} なので，${price}×${fmtDec(pct / 100, 2)}＝${ans}円 です。`
        };
      } else {
        // 〇%引きの代金（値引き額そのものと間違えやすい良問！）
        const disc = Math.round((price * pct) / 100);
        const ans = price - disc;
        return {
          unit: '百分率の文章題',
          q: `${price}円の 品物を ${pct}%引きで 買うと，代金は 何円ですか？`,
          correct: `${ans}円`,
          wrong: `${disc}円`,
          explain: `${pct}%引きは ${disc}円 安く なるので，${price}－${disc}＝${ans}円 です。`
        };
      }
    }
    if (sub === 1) {
      const speed = rng.pick([40, 50, 60, 80]);
      const hours = rng.pick([2, 3, 2.5, 1.5]);
      const dist = Math.round(speed * hours);
      const wrong = Math.round(speed / hours) || speed + 20;
      return {
        unit: '速さ',
        q: `時速 ${speed}km で ${hours}時間 走ると，何km 進みますか？`,
        correct: `${dist}km`,
        wrong: pickSafeWrong(`${dist}km`, [`${wrong}km`, `${dist + speed / 2}km`], rng, (k) => `${dist + k * 10}km`),
        explain: `道のり＝速さ×時間 なので，${speed}×${hours}＝${dist}km です。`
      };
    }
    // 最大公約数・最小公倍数
    const pairs = [
      [6, 8],
      [8, 12],
      [12, 18],
      [9, 15],
      [14, 21]
    ];
    const [x, y] = rng.pick(pairs);
    const askLcm = rng.chance(0.5);
    const ans = askLcm ? lcm(x, y) : gcd(x, y);
    const other = askLcm ? x * y : lcm(x, y);
    return {
      unit: '倍数と約数',
      q: `${x} と ${y} の ${askLcm ? '最小公倍数' : '最大公約数'} は？`,
      correct: String(ans),
      wrong: pickSafeWrong(String(ans), [other, askLcm ? gcd(x, y) : 1], rng, (k) => ans + k * 2),
      explain: `${x}と${y}に 共通する ${askLcm ? '倍数のうち もっとも小さい数' : '約数のうち もっとも大きい数'}は ${ans} です。`
    };
  });

  // 4. 三角形の面積（Canvas図形つき！÷2忘れの定番誤答）＆円周
  pools.push(() => {
    if (rng.chance(0.6)) {
      const base = rng.int(4, 14) * 2;
      const height = rng.int(3, 11);
      const ans = (base * height) / 2;
      // 超定番の誤答: ÷2 を忘れる！
      const forgotHalf = base * height;
      return {
        unit: '三角形の面積',
        q: `底辺 ${base}cm，高さ ${height}cm の 三角形の 面積は？`,
        correct: `${ans}cm²`,
        wrong: `${forgotHalf}cm²`,
        explain: `三角形の 面積＝底辺×高さ÷2 なので，${base}×${height}÷2＝${ans}cm² です。`,
        diagram: { type: 'shape_triangle', w: base, h: height }
      };
    } else {
      const r = rng.pick([5, 10]);
      const d = r * 2;
      const ans = fmtDec(d * 3.14, 2);
      // よくある誤答: 半径×3.14 にしてしまう
      const radErr = fmtDec(r * 3.14, 2);
      return {
        unit: '円周の長さ',
        q: `半径 ${r}cm の 円の 円周の 長さは？（円周率は 3.14）`,
        correct: `${ans}cm`,
        wrong: `${radErr}cm`,
        explain: `直径は ${d}cm なので，円周＝直径×3.14＝${d}×3.14＝${ans}cm です。`,
        diagram: { type: 'shape_circle', r }
      };
    }
  });

  return rng.pick(pools)();
}

function genGrade6(level, rng) {
  const pools = [];

  // 1. 分数のかけ算・わり算
  pools.push(() => {
    const f1 = new Frac(rng.int(2, 4), rng.pick([3, 5, 7]));
    const f2 = new Frac(rng.int(2, 3), rng.pick([4, 5]));
    if (level <= 4) {
      const res = f1.mul(f2);
      const correct = res.toToken(false);
      const wrong = new Frac(res.num + 1, res.den).toToken(false);
      return {
        unit: '分数のかけ算',
        q: `${f1.toToken()} × ${f2.toToken()} ＝ ？`,
        correct,
        wrong: pickSafeWrong(correct, [wrong, f1.div(f2).toToken(false)], rng, (k) => `{${res.num + k}/${res.den}}`),
        explain: `分母どうし・分子どうしを かけて 約分すると，${correct} です。`
      };
    } else {
      // 分数のわり算：逆数をかけ忘れる定番誤答！
      const res = f1.div(f2);
      const correct = res.toToken(false);
      const forgotRecip = f1.mul(f2).toToken(false);
      return {
        unit: '分数のわり算',
        q: `${f1.toToken()} ÷ ${f2.toToken()} ＝ ？`,
        correct,
        wrong: pickSafeWrong(correct, [forgotRecip, `{${res.den}/${Math.max(1, res.num)}}`], rng, (k) => `{${res.num + k}/${res.den + 1}}`),
        explain: `わる数の 逆数 {${f2.den}/${f2.num}} を かけて 計算すると，${correct} です。`
      };
    }
  });

  // 2. 円の面積（Canvas図形つき！）と角柱・円柱の体積
  pools.push(() => {
    if (rng.chance(0.55)) {
      const r = rng.pick([2, 3, 4, 5, 10]);
      const area = fmtDec(r * r * 3.14, 2);
      // 超定番誤答: 円周 2*r*3.14 と混同！
      const circum = fmtDec(2 * r * 3.14, 2);
      return {
        unit: '円の面積',
        q: `半径 ${r}cm の 円の 面積は？（円周率は 3.14）`,
        correct: `${area}cm²`,
        wrong: pickSafeWrong(`${area}cm²`, [`${circum}cm²`, `${fmtDec(r * 3.14, 2)}cm²`], rng, (k) => `${fmtDec((r + k) * r * 3.14, 2)}cm²`),
        explain: `円の面積＝半径×半径×3.14 なので，${r}×${r}×3.14＝${area}cm² です。`,
        diagram: { type: 'shape_circle', r }
      };
    } else {
      const baseArea = rng.int(12, 30);
      const height = rng.int(4, 10);
      const vol = baseArea * height;
      return {
        unit: '角柱・円柱の体積',
        q: `底面積が ${baseArea}cm²，高さが ${height}cm の 角柱の 体積は？`,
        correct: `${vol}cm³`,
        wrong: `${vol / 2}cm³`,
        explain: `角柱の 体積＝底面積×高さ なので，${baseArea}×${height}＝${vol}cm³ です。`
      };
    }
  });

  // 3. 比・文字と式・比例反比例
  pools.push(() => {
    if (rng.chance(0.55)) {
      const a = rng.int(2, 5);
      const b = rng.int(a + 1, 7);
      const g = gcd(a, b);
      const p = a / g;
      const q = b / g;
      const mult = rng.int(3, 6);
      if (level <= 6) {
        return {
          unit: '比を簡単にする',
          q: `${p * mult} ： ${q * mult} を もっとも 簡単な 整数の 比に すると？`,
          correct: `${p} ： ${q}`,
          wrong: `${q} ： ${p}`,
          explain: `両方の 数を ${mult} で わると，${p}：${q} になります。`
        };
      } else {
        // 比例配分
        const total = (p + q) * mult;
        const ans = p * mult;
        const other = q * mult;
        return {
          unit: '比の利用',
          q: `${total}cm の リボンを ${p}：${q} の 長さに 分けると，みじかい ほうは 何cm？`,
          correct: `${ans}cm`,
          wrong: `${other}cm`,
          explain: `全体を ${p}＋${q}＝${p + q} と みた うちの ${p}つ分なので，${total}÷${p + q}×${p}＝${ans}cm です。`
        };
      }
    } else {
      const xVal = rng.int(3, 9);
      const coef = rng.int(2, 5);
      const add = rng.int(3, 12);
      const ans = coef * xVal + add;
      return {
        unit: '文字と式',
        q: `x ＝ ${xVal} のとき，${coef} × x ＋ ${add} の 値は？`,
        correct: String(ans),
        wrong: String(coef * (xVal + add)),
        explain: `x に ${xVal} を あてはめると，${coef}×${xVal}＋${add}＝${ans} です。`
      };
    }
  });

  // 4. 並べ方と組み合わせ・データの代表値（中央値・最頻値）
  pools.push(() => {
    if (rng.chance(0.5)) {
      const n = rng.pick([4, 5, 6]);
      const isComb = level >= 5;
      const perm = n * (n - 1);
      const comb = perm / 2;
      if (isComb) {
        return {
          unit: '並べ方と組み合わせ',
          q: `${n}チームが 総あたり（どの 2チームも 1回ずつ）で 試合を するとき，全部で 何試合？`,
          correct: `${comb}試合`,
          wrong: `${perm}試合`,
          explain: `順番を 区別しない 組み合わせなので，${n}×${n - 1}÷2＝${comb}試合 です。`
        };
      } else {
        return {
          unit: '並べ方と組み合わせ',
          q: `${n}人の 中から リレーの 第1走者と 第2走者を えらぶ 並べ方は 何通り？`,
          correct: `${perm}通り`,
          wrong: `${comb}通り`,
          explain: `第1走者が ${n}通り，それぞれ 第2走者が ${n - 1}通り あるので，${n}×${n - 1}＝${perm}通り です。`
        };
      }
    } else {
      // 中央値（並べ替えずに真ん中を選んでしまう誤答！）
      const base = rng.int(3, 9);
      const sorted = [base, base + 2, base + 5, base + 8, base + 11];
      // わざと真ん中に別の数が来る順で提示
      const display = [sorted[0], sorted[3], sorted[4], sorted[1], sorted[2]];
      const median = sorted[2];
      const unsortedMiddle = display[2];
      return {
        unit: 'データの代表値',
        q: `データ「${display.join('，')}」の 中央値（メジアン）は？`,
        correct: String(median),
        wrong: String(unsortedMiddle),
        explain: `小さい順に「${sorted.join('，')}」と 並べかえた ときの 真ん中の 値は ${median} です。`
      };
    }
  });

  return rng.pick(pools)();
}

function genAdult(level, rng) {
  const pools = [];

  // 1. 正の数・負の数（符号ミス・累乗のカッコひっかけ）
  pools.push(() => {
    if (level >= 6 && rng.chance(0.5)) {
      const a = rng.int(2, 6);
      const withParen = rng.chance(0.5);
      if (withParen) {
        return {
          unit: '正の数・負の数',
          q: `(－${a})² を 計算すると？`,
          correct: String(a * a),
          wrong: String(-a * a),
          explain: `(－${a})×(－${a}) なので 負×負で 正の数 ${a * a} に なります。`
        };
      } else {
        return {
          unit: '正の数・負の数',
          q: `－${a}² を 計算すると？`,
          correct: String(-a * a),
          wrong: String(a * a),
          explain: `カッコが ないので ${a}だけ 2乗してから マイナスがつき，－${a * a} に なります。`
        };
      }
    }
    const a = rng.int(2, 12);
    const b = rng.int(3, 14);
    const ans = -a - -b; // -a + b
    const signErr = -a - b;
    return {
      unit: '正の数・負の数',
      q: `(－${a}) － (－${b}) ＝ ？`,
      correct: String(ans),
      wrong: String(signErr),
      explain: `負の数を ひくのは 正の数を たすのと 同じなので，－${a}＋${b}＝${ans} です。`
    };
  });

  // 2. 1次方程式（移項の符号ミス）
  pools.push(() => {
    const a = rng.int(2, 5);
    const x = rng.int(3, 9);
    const b = a * rng.int(1, 3);
    const c = a * x - b;
    // ax - b = c => ax = c + b => x
    // 移項符号ミス: ax = c - b => xErr = (c - b)/a = x - 2*(b/a)
    const xErr = x - (2 * b) / a;
    return {
      unit: '方程式',
      q: `方程式 ${a}x － ${b} ＝ ${c} の 解 x は？`,
      correct: `x ＝ ${x}`,
      wrong: pickSafeWrong(`x ＝ ${x}`, [`x ＝ ${xErr}`, `x ＝ ${-x}`], rng, (k) => `x ＝ ${x + k}`),
      explain: `－${b} を 右辺へ 移項すると ${a}x＝${c}＋${b}＝${a * x} となり，x＝${x} です。`
    };
  });

  // 3. 確率・単位換算・計算のくふう・損益濃度
  pools.push(() => {
    const sub = rng.int(0, 3);
    if (sub === 0) {
      // 秒速 ⇔ 時速 (×3.6)
      const ms = rng.pick([5, 10, 15, 20, 25]);
      const kmh = Math.round(ms * 3.6);
      const wrong = ms * 60; // 1分あたりと混同したり3.6倍を忘れる
      return {
        unit: '単位の換算',
        q: `秒速 ${ms}m は，時速に なおすと 何km？`,
        correct: `時速 ${kmh}km`,
        wrong: pickSafeWrong(`時速 ${kmh}km`, [`時速 ${Math.round(ms * 6)}km`, `時速 ${wrong}km`], rng, (k) => `時速 ${kmh + k * 10}km`),
        explain: `1時間は 3600秒 なので ${ms}×3600＝${ms * 3600}m＝${kmh}km。秒速に 3.6 を かけると 時速になります。`
      };
    }
    if (sub === 1) {
      // 確率（コイン2枚またはサイコロ）
      const targetSum = rng.pick([5, 6, 7, 8, 9]);
      let ways = 0;
      for (let d1 = 1; d1 <= 6; d1++) {
        for (let d2 = 1; d2 <= 6; d2++) {
          if (d1 + d2 === targetSum) ways++;
        }
      }
      const prob = new Frac(ways, 36);
      const correct = prob.toToken(false);
      // よくある誤答: (1,2)と(2,1)を区別せず数え漏らす等
      const wrongFrac = new Frac(Math.max(1, Math.ceil(ways / 2)), 36);
      return {
        unit: '確率',
        q: `大小 2つの さいころを 同時に 投げるとき，出た 目の 和が ${targetSum} に なる 確率は？`,
        correct,
        wrong: pickSafeWrong(correct, [wrongFrac.toToken(false), new Frac(ways + 1, 36).toToken(false)], rng, (k) => `{${prob.num + k}/${prob.den + 1}}`),
        explain: `目の 出方は 全部で 36通り，和が ${targetSum} に なるのは ${ways}通り なので ${correct} です。`
      };
    }
    if (sub === 2) {
      // 計算のくふう (99 × n または 25 × 4k)
      const n = rng.int(14, 46);
      const ans = 99 * n;
      const wrong = 100 * n - 1; // 分配法則の片方かけ忘れ 100*n - 1！
      return {
        unit: '計算のくふう',
        q: `99 × ${n} を 暗算で 計算すると？`,
        correct: String(ans),
        wrong: String(wrong),
        explain: `(100－1)×${n}＝${100 * n}－${n}＝${ans} と くふうすると すばやく 計算できます。`
      };
    }
    // 連続割合（2割増しの2割引き＝0.96倍で元の値段にならない定番ひっかけ！）
    const base = rng.pick([1000, 2000, 3000, 5000]);
    const pct = rng.pick([10, 20]);
    const afterUp = Math.round(base * (1 + pct / 100));
    const finalPrice = Math.round(afterUp * (1 - pct / 100));
    return {
      unit: '割合の応用',
      q: `${base}円の 商品を ${pct}% 値上げした あと，その 値段から ${pct}% 値下げすると いくら？`,
      correct: `${finalPrice}円`,
      wrong: `${base}円`,
      explain: `${base}×${fmtDec(1 + pct / 100, 2)}＝${afterUp}円 の ${100 - pct}% に なるため，元の ${base}円 ではなく ${finalPrice}円 に なります。`
    };
  });

  return rng.pick(pools)();
}

/**
 * 指定の学年・レベルで算数問題を1問生成する
 */
export function generateSingleMathQuestion(grade, level, rng, seqIndex = 0) {
  const g = String(grade);
  const lv = Math.max(1, Math.min(10, Number(level) || 1));
  let item;

  if (g === '1') item = genGrade1(lv, rng);
  else if (g === '2') item = genGrade2(lv, rng);
  else if (g === '3') item = genGrade3(lv, rng);
  else if (g === '4') item = genGrade4(lv, rng);
  else if (g === '5') item = genGrade5(lv, rng);
  else if (g === '6') item = genGrade6(lv, rng);
  else item = genAdult(lv, rng);

  // 最終安全検査: correct と wrong が万一にも一致しないことを保証
  if (item.correct === item.wrong || toPlainText(item.correct) === toPlainText(item.wrong)) {
    item.wrong = `${item.correct}（別）`;
  }

  return {
    id: `math-${g}-lv${lv}-${seqIndex}-${rng.int(1000, 9999)}`,
    grade: g,
    subject: 'sansu',
    level: lv,
    unit: item.unit,
    q: item.q,
    correct: String(item.correct),
    wrong: String(item.wrong),
    explain: item.explain || '',
    diagram: item.diagram || null,
    status: 'ok'
  };
}

/**
 * 指定の学年・レベルで互いに重複せず単元もバランスよく分散した count 問の算数問題セットを生成する
 */
export function generateMathQuestions({ grade, level, count = 5, rng }) {
  const results = [];
  const seenQuestions = new Set();
  const unitCounts = new Map();
  let lastUnit = '';
  let guard = 0;

  while (results.length < count && guard < count * 40) {
    guard++;
    const qObj = generateSingleMathQuestion(grade, level, rng, results.length + 1);
    if (seenQuestions.has(qObj.q) && guard < count * 25) {
      continue;
    }
    const uCount = unitCounts.get(qObj.unit) || 0;
    // 同じ単元の連続や偏りを避ける（十分な試行回数がある間）
    if ((qObj.unit === lastUnit || uCount >= Math.ceil(count / 3)) && guard < count * 20) {
      continue;
    }
    seenQuestions.add(qObj.q);
    unitCounts.set(qObj.unit, uCount + 1);
    lastUnit = qObj.unit;
    results.push(qObj);
  }
  return results;
}

/**
 * 時計・角度・図形の2D Canvas描画レンダラ（UI問題パネルに添える）
 */
export function renderMathDiagram(canvas, diagram) {
  if (!canvas || !diagram) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = '#fffdf7';
  ctx.strokeStyle = '#3b2b1a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(4, 4, W - 8, H - 8, 16);
  ctx.fill();
  ctx.stroke();

  if (diagram.type === 'clock') {
    const cx = W / 2;
    const cy = H / 2;
    const r = Math.min(W, H) * 0.43;

    ctx.strokeStyle = '#263044';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // 60分目盛りと1〜12の数字
    for (let m = 0; m < 60; m++) {
      const ang = (m / 60) * Math.PI * 2 - Math.PI / 2;
      const isHourTick = m % 5 === 0;
      const rIn = isHourTick ? r * 0.86 : r * 0.92;
      ctx.strokeStyle = isHourTick ? '#1d2536' : '#8a96ad';
      ctx.lineWidth = isHourTick ? 3.2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
      ctx.lineTo(cx + Math.cos(ang) * (r * 0.97), cy + Math.sin(ang) * (r * 0.97));
      ctx.stroke();
    }

    ctx.fillStyle = '#1b140e';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let n = 1; n <= 12; n++) {
      const ang = (n / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.fillText(String(n), cx + Math.cos(ang) * (r * 0.72), cy + Math.sin(ang) * (r * 0.72));
    }

    // 短針・長針（数字に被らない見やすい長さ）
    const hAng = (((diagram.hour % 12) + diagram.minute / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    const mAng = (diagram.minute / 60) * Math.PI * 2 - Math.PI / 2;

    ctx.lineCap = 'round';
    ctx.strokeStyle = '#d9480f';
    ctx.lineWidth = 6.0;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(hAng) * (r * 0.42), cy + Math.sin(hAng) * (r * 0.42));
    ctx.stroke();

    ctx.strokeStyle = '#1d3557';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(mAng) * (r * 0.6), cy + Math.sin(mAng) * (r * 0.6));
    ctx.stroke();

    ctx.fillStyle = '#1d3557';
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (diagram.type === 'supplementary_angle') {
    const cx = W * 0.5;
    const cy = H * 0.74;
    const len = W * 0.38;

    // 水平基準線
    ctx.strokeStyle = '#1d3557';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - len, cy);
    ctx.lineTo(cx + len, cy);
    ctx.stroke();

    // 斜線（右側から knownDeg 度）
    const rad = (diagram.knownDeg * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(rad) * len * 0.92, cy - Math.sin(rad) * len * 0.92);
    ctx.stroke();

    // 既知角弧
    ctx.strokeStyle = '#2a9d8f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 28, -rad, 0);
    ctx.stroke();

    // 求める角 ア の弧
    ctx.strokeStyle = '#e63946';
    ctx.beginPath();
    ctx.arc(cx, cy, 34, -Math.PI, -rad);
    ctx.stroke();

    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#1f7a6e';
    ctx.textAlign = 'center';
    ctx.fillText(`${diagram.knownDeg}°`, cx + Math.cos(rad * 0.5) * 48, cy - Math.sin(rad * 0.5) * 44);

    ctx.fillStyle = '#d62828';
    const midLeft = (Math.PI + rad) * 0.5;
    ctx.fillText('ア', cx + Math.cos(midLeft) * 50, cy - Math.sin(midLeft) * 48);
    return;
  }

  if (diagram.type === 'shape_rect') {
    const pad = 34;
    const maxW = W - pad * 2;
    const maxH = H - pad * 2;
    const ratio = diagram.w / diagram.h;
    let rw = maxW;
    let rh = rw / ratio;
    if (rh > maxH) {
      rh = maxH;
      rw = rh * ratio;
    }
    rw = Math.max(44, rw);
    rh = Math.max(36, rh);
    const x0 = (W - rw) / 2 + 8;
    const y0 = (H - rh) / 2 + 6;

    ctx.fillStyle = 'rgba(76, 201, 240, 0.25)';
    ctx.strokeStyle = '#1d3557';
    ctx.lineWidth = 3.5;
    ctx.fillRect(x0, y0, rw, rh);
    ctx.strokeRect(x0, y0, rw, rh);

    ctx.fillStyle = '#1b140e';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${diagram.w}cm`, x0 + rw / 2, y0 - 8);
    ctx.textAlign = 'right';
    ctx.fillText(`${diagram.h}cm`, x0 - 6, y0 + rh / 2 + 5);
    return;
  }

  if (diagram.type === 'shape_triangle') {
    const x0 = 28;
    const x1 = W - 24;
    const yBase = H - 28;
    const yTop = 26;
    const xApex = W * 0.42;

    ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
    ctx.strokeStyle = '#1d3557';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x0, yBase);
    ctx.lineTo(x1, yBase);
    ctx.lineTo(xApex, yTop);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 高さ点線
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#e63946';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(xApex, yTop);
    ctx.lineTo(xApex, yBase);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#1b140e';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${diagram.w}cm`, (x0 + x1) / 2, H - 8);
    ctx.fillStyle = '#d62828';
    ctx.textAlign = 'left';
    ctx.fillText(`${diagram.h}cm`, xApex + 6, (yTop + yBase) / 2);
    return;
  }

  if (diagram.type === 'shape_circle') {
    const cx = W / 2;
    const cy = H / 2 + 4;
    const r = Math.min(W, H) * 0.34;

    ctx.fillStyle = 'rgba(6, 214, 160, 0.22)';
    ctx.strokeStyle = '#1d3557';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#e63946';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + r, cy);
    ctx.stroke();

    ctx.fillStyle = '#1d3557';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#d62828';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${diagram.r}cm`, cx + r / 2, cy - 8);
  }
}
