import { generateMathQuestions } from './math-gen.js';
import { GRADES_ORDER, getSubjectsForGrade } from './state.js';

/**
 * 問題データの動的読み込み・算数自動生成ルーティング・?debug=questions集計エンジン
 */
export class QuestionRepository {
  constructor() {
    this.cache = new Map();
    this.manifestFiles = new Set(['5-shakai']);
    this.manifestLoaded = false;
  }

  async loadManifest() {
    if (this.manifestLoaded) return this.manifestFiles;
    try {
      const res = await fetch('./questions/manifest.json');
      if (res.ok) {
        const json = await res.json();
        if (json && Array.isArray(json.files)) {
          this.manifestFiles = new Set(json.files);
        }
      }
    } catch (_) {
      // フォールバックとして初期値を維持
    }
    this.manifestLoaded = true;
    return this.manifestFiles;
  }

  /** 指定の「学年×教科」が現在プレイ可能か（算数は全学年自動生成のため常に true） */
  isAvailable(grade, subject) {
    if (subject === 'sansu' || subject === 'custom') return true;
    return this.manifestFiles.has(`${grade}-${subject}`);
  }

  async loadQuestionFile(grade, subject) {
    const key = `${grade}-${subject}`;
    if (this.cache.has(key)) {
      return this.cache.get(key);
    }
    const res = await fetch(`./questions/${key}.json`);
    if (!res.ok) {
      throw new Error(`問題ファイル ${key}.json はまだ準備中です (${res.status})`);
    }
    const list = await res.json();
    this.cache.set(key, Array.isArray(list) ? list : []);
    return this.cache.get(key);
  }

  /**
   * 指定の学年・教科・レベル（または先生の問題リスト）から count 問を選出する
   */
  async pickQuestions({
    grade,
    subject,
    level,
    count,
    rng,
    recentIds = [],
    hiddenIds = [],
    customQuestions = null
  }) {
    // 1. 算数は自動生成エンジンで生成
    if (subject === 'sansu') {
      return generateMathQuestions({ grade, level, count, rng });
    }

    // 2. 先生の問題セット
    if (subject === 'custom' && Array.isArray(customQuestions)) {
      const validCustom = customQuestions.filter(
        (q) => q && q.q && q.correct && q.wrong && q.correct !== q.wrong
      );
      if (validCustom.length === 0) {
        throw new Error('この問題セットには出題できる問題がありません。');
      }
      const shuffled = rng.shuffle(validCustom);
      const out = [];
      while (out.length < count) {
        for (const item of shuffled) {
          if (out.length >= count) break;
          out.push({
            id: item.id || `custom-${out.length + 1}`,
            grade: 'custom',
            subject: 'custom',
            level: 1,
            unit: item.unit || 'オリジナル問題',
            q: item.q,
            correct: item.correct,
            wrong: item.wrong,
            explain: item.explain || '',
            status: 'ok'
          });
        }
      }
      return out;
    }

    // 3. 内蔵JSON問題（国語・理科・社会）
    const all = await this.loadQuestionFile(grade, subject);
    const hiddenSet = new Set(hiddenIds);
    const recentSet = new Set(recentIds);

    const usable = all.filter(
      (q) =>
        q &&
        q.status === 'ok' &&
        !hiddenSet.has(q.id) &&
        q.q &&
        q.correct &&
        q.wrong &&
        q.correct !== q.wrong
    );

    if (usable.length === 0) {
      throw new Error('出題できる問題がありません（すべて非表示または確認中です）。');
    }

    const selected = [];
    const usedIds = new Set();

    // 指定レベルから始め，不足分は ±1, ±2, ... の順で近いレベルから補完
    for (let diff = 0; diff <= 9 && selected.length < count; diff++) {
      const targetLevels =
        diff === 0
          ? [level]
          : [level - diff, level + diff].filter((lv) => lv >= 1 && lv <= 10);
      if (targetLevels.length === 0) continue;

      const bucket = usable.filter(
        (q) => targetLevels.includes(Number(q.level)) && !usedIds.has(q.id)
      );
      if (bucket.length === 0) continue;

      const fresh = rng.shuffle(bucket.filter((q) => !recentSet.has(q.id)));
      const seen = rng.shuffle(bucket.filter((q) => recentSet.has(q.id)));
      const candidates = [...fresh, ...seen];

      for (const item of candidates) {
        if (selected.length >= count) break;
        selected.push(item);
        usedIds.add(item.id);
      }
    }

    while (selected.length < count) {
      selected.push(rng.pick(usable));
    }

    return rng.shuffle(selected);
  }

  /**
   * ?debug=questions 用：学年×教科×レベルごとの問題数（ok / check）を集計する
   */
  async buildDebugQuestionStats() {
    await this.loadManifest();
    const rows = [];

    for (const grade of GRADES_ORDER) {
      const subjects = getSubjectsForGrade(grade);
      for (const subject of subjects) {
        if (subject === 'sansu') {
          rows.push({
            grade,
            subject,
            isAuto: true,
            available: true,
            levels: Array.from({ length: 10 }, () => ({ ok: '自動', check: 0 })),
            totalOk: '自動生成',
            totalCheck: 0
          });
          continue;
        }

        const key = `${grade}-${subject}`;
        if (!this.manifestFiles.has(key)) {
          rows.push({
            grade,
            subject,
            isAuto: false,
            available: false,
            levels: Array.from({ length: 10 }, () => ({ ok: 0, check: 0 })),
            totalOk: 0,
            totalCheck: 0
          });
          continue;
        }

        let list = [];
        try {
          list = await this.loadQuestionFile(grade, subject);
        } catch (_) {
          list = [];
        }

        const levels = Array.from({ length: 10 }, () => ({ ok: 0, check: 0 }));
        let totalOk = 0;
        let totalCheck = 0;
        for (const q of list) {
          const lv = Number(q.level);
          if (lv >= 1 && lv <= 10) {
            if (q.status === 'ok') {
              levels[lv - 1].ok++;
              totalOk++;
            } else if (q.status === 'check') {
              levels[lv - 1].check++;
              totalCheck++;
            }
          }
        }

        rows.push({
          grade,
          subject,
          isAuto: false,
          available: totalOk > 0,
          levels,
          totalOk,
          totalCheck
        });
      }
    }

    return rows;
  }
}
