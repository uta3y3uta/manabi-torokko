/**
 * ゲーム状態遷移（ステートマシン）と設定・メダル・履歴・非表示問題のlocalStorage管理
 */

export const STATES = {
  TITLE: 'TITLE',
  SELECT: 'SELECT',
  EDITOR: 'EDITOR',
  DEBUG_QUESTIONS: 'DEBUG_QUESTIONS',
  INTRO_DROP: 'INTRO_DROP',
  APPROACH_QUIZ: 'APPROACH_QUIZ',
  CHOICE_WAIT: 'CHOICE_WAIT',
  TIMEUP_WAIT: 'TIMEUP_WAIT',
  JUDGE_RUN: 'JUDGE_RUN',
  RESULT_CORRECT: 'RESULT_CORRECT',
  RESULT_FALL: 'RESULT_FALL',
  EXPLAIN_CARD: 'EXPLAIN_CARD',
  PRACTICE_REVIVE: 'PRACTICE_REVIVE',
  GOAL_ROOM: 'GOAL_ROOM',
  GAME_OVER: 'GAME_OVER',
  SUMMARY: 'SUMMARY'
};

const STORAGE_KEY_SETTINGS = 'manabi_torokko_settings_v1';
const STORAGE_KEY_RECENT = 'manabi_torokko_recent_q_v1';
const STORAGE_KEY_MEDALS = 'manabi_torokko_medals_v1';
const STORAGE_KEY_HIDDEN = 'manabi_torokko_hidden_q_v1';

export const GRADES_ORDER = ['1', '2', '3', '4', '5', '6', 'adult'];

export const GRADE_LABELS = {
  '1': '1年',
  '2': '2年',
  '3': '3年',
  '4': '4年',
  '5': '5年',
  '6': '6年',
  adult: '大人'
};

export const SUBJECT_LABELS = {
  kokugo: '国語',
  sansu: '算数',
  rika: '理科',
  shakai: '社会',
  other: 'その他',
  custom: 'オリジナル問題'
};

/** 学年ごとの選択可能な教科リスト（1・2年は国語・算数の2つ，3〜6年と大人は4つ） */
export function getSubjectsForGrade(grade) {
  if (grade === '1' || grade === '2') {
    return ['kokugo', 'sansu'];
  }
  return ['kokugo', 'sansu', 'rika', 'shakai'];
}

/** 難易度レベル1〜10の目安テキスト */
export function getLevelGuideText(level) {
  const lv = Number(level) || 1;
  if (lv <= 2) return 'レベル1〜2：その学年の基本。まちがいの選択肢ははっきりちがう';
  if (lv <= 4) return 'レベル3〜4：基本。少し考えればわかる';
  if (lv <= 6) return 'レベル5〜6：教科書の練習問題レベル。まちがいの選択肢がまぎらわしい';
  if (lv <= 8) return 'レベル7〜8：テストの応用問題レベル。よくあるまちがいを選択肢にする';
  return 'レベル9〜10：発展。知識の組み合わせやひっかけがあり，その学年ではかなり手ごわい';
}

export const SPEECH_RATES = [
  { value: 0.75, label: '0.75倍（ゆっくり）', short: '0.75x' },
  { value: 0.9, label: '0.9倍（ややゆっくり）', short: '0.9x' },
  { value: 1.0, label: '1.0倍（ふつう）', short: '1.0x' },
  { value: 1.2, label: '1.2倍（ややはやい）', short: '1.2x' },
  { value: 1.4, label: '1.4倍（はやい）', short: '1.4x' },
  { value: 1.6, label: '1.6倍（とてもはやい）', short: '1.6x' }
];

export const BGM_TRACKS = [
  { id: 'adventure', name: '1. 黄金の秘境オーケストラ', short: '曲1 秘境' },
  { id: 'brass_show', name: '2. ゴージャス・クイズショー', short: '曲2 ショー' },
  { id: 'cyber_rush', name: '3. ネオン・ハイスピード', short: '曲3 ネオン' },
  { id: 'temple_drum', name: '4. 古代遺跡の太鼓と笛', short: '曲4 遺跡' },
  { id: 'hero_rock', name: '5. 激走！ブラスロック', short: '曲5 ロック' },
  { id: 'pirate_voyage', name: '6. 海賊船の宝さがし', short: '曲6 海賊' },
  { id: 'retro_arcade', name: '7. レトロ大冒険チップチューン', short: '曲7 レトロ' },
  { id: 'samba_carnival', name: '8. サンバ！お祭りトロッコ', short: '曲8 サンバ' },
  { id: 'magic_crystal', name: '9. 神秘の水晶ファンタジー', short: '曲9 水晶' },
  { id: 'spy_mission', name: '10. スパイ大作戦・スリル特急', short: '曲10 スパイ' }
];

export function getBgmTrackInfo(id) {
  return BGM_TRACKS.find((t) => t.id === id) || BGM_TRACKS[0];
}

export function defaultTimeLimitForGrade(grade) {
  if (grade === '1' || grade === '2') return 15;
  if (grade === '3' || grade === '4') return 12;
  return 10;
}

export class GameStateManager {
  constructor() {
    this.phase = STATES.TITLE;
    this.paused = false;

    this.settings = {
      appTitle: 'まなびトロッコ',
      questionCount: 5, // 3〜10問
      timeLimitMode: 'auto', // 'auto' | 'none' | 数値(5..30)
      ruleMode: 'challenge', // 'challenge' | 'practice'
      displayMode: 'normal', // 'normal' | 'classroom'
      showRuby: true,
      rubyOverridden: false,
      speechEnabled: false,
      speechOverridden: false,
      speechRate: 1.0,
      bgmTrack: 'adventure',
      tiltEnabled: false,
      gentleMode: false,
      quality: 'auto', // 'auto' | 'high' | 'medium' | 'low'
      volume: 0.8,
      muted: false
    };

    this.selection = {
      grade: '5',
      subject: 'shakai',
      level: 3,
      stageId: 'lava_cave',
      customSetId: null,
      customTitle: ''
    };

    this.hasSavedSelection = false;
    this.medals = {};
    this.hiddenQuestionIds = [];

    // 1プレイ分の進行セッション情報
    this.session = {
      questions: [],
      sideSequence: [],
      currentIndex: 0,
      results: [],
      timeLimitSec: 10,
      timeRemaining: 10
    };

    this._loadAll();
  }

  _loadAll() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.settings) Object.assign(this.settings, parsed.settings);
        if (parsed.selection) {
          Object.assign(this.selection, parsed.selection);
          this.hasSavedSelection = true;
        }
      }
      const rawMedals = localStorage.getItem(STORAGE_KEY_MEDALS);
      if (rawMedals) {
        const m = JSON.parse(rawMedals);
        if (m && typeof m === 'object') this.medals = m;
      }
      const rawHidden = localStorage.getItem(STORAGE_KEY_HIDDEN);
      if (rawHidden) {
        const h = JSON.parse(rawHidden);
        if (Array.isArray(h)) this.hiddenQuestionIds = h;
      }
    } catch (_) {
      // localStorage無効時はメモリのみで動作
    }
  }

  saveSettings() {
    try {
      this.hasSavedSelection = true;
      localStorage.setItem(
        STORAGE_KEY_SETTINGS,
        JSON.stringify({
          settings: this.settings,
          selection: this.selection
        })
      );
    } catch (_) {
      // ignore
    }
  }

  /** 学年を選んだとき，1・2年は読み上げとふりがなを初期ONにする */
  applyGradeDefaults(grade) {
    const isLower = grade === '1' || grade === '2';
    if (!this.settings.rubyOverridden) {
      this.settings.showRuby = true;
    }
    if (!this.settings.speechOverridden) {
      this.settings.speechEnabled = isLower;
    }
  }

  getEffectiveTimeLimit() {
    if (this.settings.timeLimitMode === 'none') return Infinity;
    if (this.settings.timeLimitMode === 'auto') {
      return defaultTimeLimitForGrade(this.selection.grade);
    }
    const n = Number(this.settings.timeLimitMode);
    return Number.isFinite(n) && n >= 5 ? Math.min(30, n) : 10;
  }

  getSelectionLabel() {
    if (this.selection.subject === 'custom') {
      return this.selection.customTitle
        ? `オリジナル問題・${this.selection.customTitle}`
        : 'オリジナル問題';
    }
    const g = GRADE_LABELS[this.selection.grade] || this.selection.grade;
    const s = SUBJECT_LABELS[this.selection.subject] || this.selection.subject;
    return `${g}・${s}・レベル${this.selection.level}`;
  }

  // =========================================================================
  // クリアメダル管理
  // =========================================================================
  _medalKey(grade, subject, level) {
    return `${grade}-${subject}-${level}`;
  }

  hasMedal(grade, subject, level) {
    return Boolean(this.medals[this._medalKey(grade, subject, level)]);
  }

  awardMedal(grade, subject, level) {
    if (subject === 'custom') return;
    this.medals[this._medalKey(grade, subject, level)] = true;
    try {
      localStorage.setItem(STORAGE_KEY_MEDALS, JSON.stringify(this.medals));
    } catch (_) {
      // ignore
    }
  }

  clearAllMedals() {
    this.medals = {};
    try {
      localStorage.removeItem(STORAGE_KEY_MEDALS);
    } catch (_) {
      // ignore
    }
  }

  // =========================================================================
  // 非表示問題管理（誤りに気づいた問題を端末ごとに除外・一覧書き出し対応）
  // =========================================================================
  hideQuestion(id) {
    if (!id || this.hiddenQuestionIds.includes(id)) return;
    this.hiddenQuestionIds.push(id);
    try {
      localStorage.setItem(STORAGE_KEY_HIDDEN, JSON.stringify(this.hiddenQuestionIds));
    } catch (_) {
      // ignore
    }
  }

  unhideAllQuestions() {
    this.hiddenQuestionIds = [];
    try {
      localStorage.removeItem(STORAGE_KEY_HIDDEN);
    } catch (_) {
      // ignore
    }
  }

  // =========================================================================
  // 直近50問履歴管理
  // =========================================================================
  getRecentQuestionIds() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_RECENT);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  recordUsedQuestionIds(ids) {
    const valid = ids.filter((id) => id && !String(id).startsWith('math-'));
    if (valid.length === 0) return;
    try {
      const prev = this.getRecentQuestionIds();
      const merged = [...valid, ...prev.filter((id) => !valid.includes(id))].slice(0, 50);
      localStorage.setItem(STORAGE_KEY_RECENT, JSON.stringify(merged));
    } catch (_) {
      // ignore
    }
  }

  setPhase(nextPhase) {
    this.phase = nextPhase;
  }
}
