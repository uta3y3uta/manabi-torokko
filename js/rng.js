/**
 * シード付き疑似乱数生成器（Mulberry32）とゲーム用抽選ユーティリティ
 * ?seed=数値 指定時にコース形状・正解左右・問題順を完全再現可能にする
 */
export class RNG {
  constructor(seed = Date.now()) {
    this.setSeed(seed);
  }

  setSeed(seed) {
    let s = Number(seed);
    if (!Number.isFinite(s)) {
      s = 0;
      const str = String(seed);
      for (let i = 0; i < str.length; i++) {
        s = Math.imul(31, s) + str.charCodeAt(i) | 0;
      }
    }
    this.state = (s >>> 0) || 0x6d2b79f5;
  }

  /** [0, 1) の一様乱数 */
  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** [min, max) の実数乱数 */
  range(min, max) {
    return min + (max - min) * this.next();
  }

  /** [min, max] の整数乱数（両端含む） */
  int(min, max) {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  /** 確率 p (0..1) で true */
  chance(p = 0.5) {
    return this.next() < p;
  }

  /** 配列からランダムに1要素取得 */
  pick(arr) {
    if (!arr || arr.length === 0) return undefined;
    return arr[Math.floor(this.next() * arr.length)];
  }

  /** Fisher-Yates シャッフル（新しい配列を返す） */
  shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  /**
   * 正解の左右（'left' | 'right'）を count 問分生成する。
   * 同じ側が3回以上連続しないことを保証する。
   */
  generateSideSequence(count) {
    const seq = [];
    for (let i = 0; i < count; i++) {
      if (i >= 2 && seq[i - 1] === seq[i - 2]) {
        seq.push(seq[i - 1] === 'left' ? 'right' : 'left');
      } else {
        seq.push(this.chance(0.5) ? 'left' : 'right');
      }
    }
    return seq;
  }
}
