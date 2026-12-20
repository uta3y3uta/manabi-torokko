import { toPlainText } from './speech.js';
import { validateRichSyntax } from './rich-validate.js';
import {
  GRADES_ORDER,
  GRADE_LABELS,
  SUBJECT_LABELS,
  getSubjectsForGrade
} from './state.js';

const STORAGE_KEY_CUSTOM_SETS = 'manabi_torokko_custom_sets_v1';
const CUSTOM_SUBJECTS_ALL = ['kokugo', 'sansu', 'rika', 'shakai', 'other'];

function bytesToBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url) {
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/**
 * CSV セルエスケープ（RFC 4180）
 */
function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * RFC 4180 準拠の CSV/TSV パーサー（セル内改行・クォート・BOM対応）
 */
export function parseDelimitedRows(rawText, delimiter) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

/**
 * スプレッドシートの貼り付け／CSV・TSVファイルから問題配列を抽出する
 * - 4列形式（問題, 正解, まちがい, 解説）
 * - review/*.tsv の8列形式（id, レベル, 単元, 問題, 正解, まちがい, 解説, ...）にも自動対応
 */
export function parseSpreadsheetQuestions(rawText) {
  const clean = String(rawText || '').replace(/^\uFEFF/, '').trim();
  if (!clean) return [];

  const firstLine = clean.split(/\r?\n/)[0] || '';
  const delimiter = firstLine.includes('\t') ? '\t' : ',';
  const rows = parseDelimitedRows(clean, delimiter);
  if (rows.length === 0) return [];

  // 列位置の自動判別
  let idxQ = 0;
  let idxC = 1;
  let idxW = 2;
  let idxE = 3;
  let startRow = 0;

  const head = rows[0].map((c) => c.toLowerCase().replace(/\s+/g, ''));
  const isHeaderLike =
    head.some((h) => h === '問題' || h === '問題文' || h === 'question' || h === 'q') &&
    head.some((h) => h === '正解' || h.startsWith('正解') || h === 'correct');

  if (isHeaderLike) {
    startRow = 1;
    const foundQ = head.findIndex((h) => h === '問題' || h === '問題文' || h === 'question' || h === 'q');
    const foundC = head.findIndex((h) => h === '正解' || h.startsWith('正解') || h === 'correct');
    const foundW = head.findIndex(
      (h) => h === 'まちがい' || h.startsWith('まちがい') || h === '不正解' || h === 'wrong'
    );
    const foundE = head.findIndex(
      (h) => h === '解説' || h.startsWith('解説') || h === 'explain' || h === 'explanation'
    );
    if (foundQ >= 0) idxQ = foundQ;
    if (foundC >= 0) idxC = foundC;
    if (foundW >= 0) idxW = foundW;
    if (foundE >= 0) idxE = foundE;
  }

  const out = [];
  for (let i = startRow; i < rows.length; i++) {
    const cols = rows[i];
    const q = (cols[idxQ] || '').trim();
    const correct = (cols[idxC] || '').trim();
    const wrong = (cols[idxW] || '').trim();
    const explain = idxE >= 0 ? (cols[idxE] || '').trim() : '';

    if (!q && !correct && !wrong) continue;
    // ひな型の記入ガイド行をスキップ
    if (q.startsWith('（ここに問題') || q.startsWith('(ここに問題')) continue;
    if (cols.length < 3) continue;

    out.push({ q, correct, wrong, explain });
  }
  return out;
}

/**
 * 問題セットを URL の #share=... 用に圧縮エンコードする（サーバー不要）
 */
export async function encodeSetToHash(setObj) {
  const compact = {
    t: String(setObj.title || 'オリジナル問題').trim(),
    g: setObj.grade || 'all',
    s: setObj.subject || 'other',
    q: (setObj.questions || []).map((item) => [
      String(item.q || '').trim(),
      String(item.correct || '').trim(),
      String(item.wrong || '').trim(),
      String(item.explain || '').trim()
    ])
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(compact));

  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      writer.write(jsonBytes);
      writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return `share=z.${bytesToBase64Url(new Uint8Array(buf))}`;
    } catch (_) {
      // フォールバックへ
    }
  }
  return `share=u.${bytesToBase64Url(jsonBytes)}`;
}

/**
 * URL の location.hash から共有問題セットを復元する
 */
export async function decodeSetFromHash(hashStr) {
  if (!hashStr) return null;
  const raw = hashStr.startsWith('#') ? hashStr.slice(1) : hashStr;
  const params = new URLSearchParams(raw);
  const token = params.get('share');
  if (!token) return null;

  let jsonBytes;
  if (token.startsWith('z.') && typeof DecompressionStream !== 'undefined') {
    const compressed = base64UrlToBytes(token.slice(2));
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressed);
    writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    jsonBytes = new Uint8Array(buf);
  } else if (token.startsWith('u.')) {
    jsonBytes = base64UrlToBytes(token.slice(2));
  } else {
    return null;
  }

  const parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
  if (!parsed || !Array.isArray(parsed.q)) return null;

  return {
    id: `shared-${Date.now()}`,
    title: String(parsed.t || '共有されたオリジナル問題'),
    grade: parsed.g || 'all',
    subject: parsed.s || 'other',
    questions: parsed.q.map((arr, idx) => ({
      id: `shared-q-${idx + 1}`,
      q: String(arr[0] || ''),
      correct: String(arr[1] || ''),
      wrong: String(arr[2] || ''),
      explain: String(arr[3] || '')
    }))
  };
}

/**
 * 1問の入力バリデーション（エラー配列を返す。空配列ならOK）
 */
export function validateCustomQuestionRow(row) {
  const errs = [];
  const q = String(row.q ?? '').trim();
  const c = String(row.correct ?? '').trim();
  const w = String(row.wrong ?? '').trim();
  const exp = String(row.explain ?? '').trim();

  if (!q) errs.push('問題文が空欄です');
  if (!c) errs.push('正解が空欄です');
  if (!w) errs.push('まちがいが空欄です');

  for (const [label, val] of [
    ['問題文', q],
    ['正解', c],
    ['まちがい', w],
    ['解説', exp]
  ]) {
    if (!val) continue;
    const syn = validateRichSyntax(val);
    if (!syn.ok) errs.push(`${label}のふりがな記法エラー（${syn.reason}）`);
  }

  const cPlain = toPlainText(c).trim();
  const wPlain = toPlainText(w).trim();

  if (c && w && (c === w || (cPlain && cPlain === wPlain))) {
    errs.push('正解とまちがいが同じです');
  }
  if (cPlain.length > 20) {
    errs.push(`正解が長すぎます（${cPlain.length}文字／20文字以内）`);
  }
  if (wPlain.length > 20) {
    errs.push(`まちがいが長すぎます（${wPlain.length}文字／20文字以内）`);
  }
  return errs;
}

/**
 * オリジナル問題エディタ管理
 * - 学年×教科ごとの整理・絞り込み・加除修正
 * - 内蔵問題からの取り込み（レベル・単元指定）
 * - Google スプレッドシート連携（UTF-8 BOM付き CSVひな型ダウンロード／CSV書き出し／CSV・TSVファイル読込／貼付取込）
 * - JSON入出力・URL共有リンク生成
 */
export class TeacherEditorManager {
  constructor(questionRepo = null) {
    this.repo = questionRepo;
    this.sets = [];
    this.currentSetId = null;
    this.filterGrade = 'all';
    this.filterSubject = 'all';
    this.searchQuery = '';
    this._builtinCacheList = [];
    this._builtinScope = { grade: null, subject: null };

    this.onPlaySet = null; // (setObj) => void
    this.onClose = null; // () => void

    this._loadSets();
    this._bindDOM();
  }

  _normalizeSet(raw) {
    const validGrades = ['all', ...GRADES_ORDER];
    const grade = validGrades.includes(raw.grade) ? raw.grade : 'all';
    const subject = CUSTOM_SUBJECTS_ALL.includes(raw.subject) ? raw.subject : 'other';
    return {
      id: raw.id || `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: String(raw.title || ''),
      grade,
      subject,
      questions: Array.isArray(raw.questions)
        ? raw.questions.map((q) => ({
            q: String(q.q || ''),
            correct: String(q.correct || ''),
            wrong: String(q.wrong || ''),
            explain: String(q.explain || '')
          }))
        : []
    };
  }

  _loadSets() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_SETS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.sets = parsed.map((s) => this._normalizeSet(s));
        }
      }
    } catch (_) {
      this.sets = [];
    }

    if (this.sets.length === 0) {
      this.sets.push({
        id: `set-${Date.now()}`,
        title: 'サンプル：都道府県クイズ',
        grade: '4',
        subject: 'shakai',
        questions: [
          {
            q: '日本でいちばん面積が大きい都道府県は？',
            correct: '北海道',
            wrong: '岩手県',
            explain: '北海道は日本の面積のおよそ5分の1をしめています。'
          },
          {
            q: 'りんごの生産がいちばんさかんな県は？',
            correct: '青森県',
            wrong: '山梨県',
            explain: '山梨県はぶどうやももの生産がさかんです。'
          },
          {
            q: '日本でいちばん大きい湖は？',
            correct: '{琵琶湖|びわこ}',
            wrong: '{霞ヶ浦|かすみがうら}',
            explain: '滋賀県にある琵琶湖が日本一大きい湖です。'
          }
        ]
      });
      this._saveSets();
    }
    this.currentSetId = this.sets[0].id;
  }

  _saveSets() {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_SETS, JSON.stringify(this.sets));
    } catch (_) {
      // ignore
    }
  }

  getAllSets() {
    return this.sets;
  }

  getSetById(id) {
    return this.sets.find((s) => s.id === id) || null;
  }

  /** 指定の学年・教科に一致するオリジナル問題セットを返す（選択画面の連携用） */
  getSetsByScope(grade, subject) {
    return this.sets.filter((s) => s.grade === grade && s.subject === subject);
  }

  /** 学年・教科のラベル表記（例：5年・社会） */
  formatSetScopeLabel(setObj) {
    if (!setObj) return '';
    const g = setObj.grade && setObj.grade !== 'all' ? GRADE_LABELS[setObj.grade] || setObj.grade : '全学年';
    const s = SUBJECT_LABELS[setObj.subject] || 'その他';
    return `${g}・${s}`;
  }

  /** 共有リンクから開いたセットを追加して返す */
  importSharedSet(sharedSet) {
    const copy = this._normalizeSet({
      id: `set-${Date.now()}`,
      title: sharedSet.title,
      grade: sharedSet.grade || 'all',
      subject: sharedSet.subject || 'other',
      questions: sharedSet.questions
    });
    this.sets.unshift(copy);
    this.currentSetId = copy.id;
    this._saveSets();
    return copy;
  }

  _getFilteredSets() {
    return this.sets.filter((s) => {
      if (this.filterGrade !== 'all' && s.grade !== this.filterGrade) return false;
      if (this.filterSubject !== 'all' && s.subject !== this.filterSubject) return false;
      return true;
    });
  }

  _defaultTitleForScope(grade, subject) {
    const gLabel = grade && grade !== 'all' ? GRADE_LABELS[grade] : '';
    const sLabel = subject && subject !== 'all' ? SUBJECT_LABELS[subject] : '';
    if (gLabel && sLabel) return `${gLabel}・${sLabel} オリジナル問題`;
    if (gLabel) return `${gLabel} オリジナル問題`;
    if (sLabel) return `${sLabel} オリジナル問題`;
    return `オリジナル問題 ${this.sets.length + 1}`;
  }

  _createNewSetForCurrentScope(initialQuestions = null, customTitle = null) {
    const grade = this.filterGrade !== 'all' ? this.filterGrade : 'all';
    const subject = this.filterSubject !== 'all' ? this.filterSubject : 'other';
    const next = this._normalizeSet({
      id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: customTitle || this._defaultTitleForScope(grade, subject),
      grade,
      subject,
      questions:
        Array.isArray(initialQuestions) && initialQuestions.length > 0
          ? initialQuestions
          : [{ q: '', correct: '', wrong: '', explain: '' }]
    });
    this.sets.unshift(next);
    this.currentSetId = next.id;
    this._saveSets();
    return next;
  }

  _bindDOM() {
    this.screen = document.getElementById('screen-editor');
    if (!this.screen) return;

    this.els = {
      gradePills: document.getElementById('editor-grade-pills'),
      subjectPills: document.getElementById('editor-subject-pills'),
      setList: document.getElementById('editor-set-select'),
      btnNewSet: document.getElementById('btn-editor-new'),
      btnDupSet: document.getElementById('btn-editor-dup'),
      btnDelSet: document.getElementById('btn-editor-del'),
      btnLoadBuiltin: document.getElementById('btn-editor-load-builtin'),
      builtinWrap: document.getElementById('editor-builtin-wrap'),
      builtinTitle: document.getElementById('editor-builtin-title'),
      builtinLevel: document.getElementById('editor-builtin-level'),
      builtinUnit: document.getElementById('editor-builtin-unit'),
      builtinCount: document.getElementById('editor-builtin-count'),
      btnBuiltinAppend: document.getElementById('btn-editor-builtin-append'),
      btnBuiltinNewSet: document.getElementById('btn-editor-builtin-newset'),
      btnBuiltinClose: document.getElementById('btn-editor-builtin-close'),

      titleInput: document.getElementById('editor-title-input'),
      metaGrade: document.getElementById('editor-meta-grade'),
      metaSubject: document.getElementById('editor-meta-subject'),
      rowsSummary: document.getElementById('editor-rows-summary'),
      searchInput: document.getElementById('editor-search-input'),
      btnAddRowTop: document.getElementById('btn-editor-add-row-top'),
      rowsContainer: document.getElementById('editor-rows-container'),
      btnAddRow: document.getElementById('btn-editor-add-row'),

      btnDownloadTemplate: document.getElementById('btn-editor-download-template'),
      fileImportSheet: document.getElementById('file-editor-import-sheet'),
      btnExportCsv: document.getElementById('btn-editor-export-csv'),
      tsvDetails: document.getElementById('editor-tsv-details'),
      tsvArea: document.getElementById('editor-tsv-input'),
      importMode: document.getElementById('editor-import-mode'),
      btnImportTsv: document.getElementById('btn-editor-import-tsv'),

      btnExportJson: document.getElementById('btn-editor-export-json'),
      fileImportJson: document.getElementById('file-editor-import-json'),
      btnShareUrl: document.getElementById('btn-editor-share-url'),
      shareOutputWrap: document.getElementById('editor-share-wrap'),
      shareUrlInput: document.getElementById('editor-share-input'),
      btnCopyShare: document.getElementById('btn-editor-copy-share'),
      statusMsg: document.getElementById('editor-status-msg'),
      btnPlayThis: document.getElementById('btn-editor-play'),
      btnClose: document.getElementById('btn-editor-close')
    };

    // メタ情報セレクトの選択肢初期化
    this._populateMetaSelects();

    this.els.setList.addEventListener('change', () => {
      this.currentSetId = this.els.setList.value || null;
      this.searchQuery = '';
      if (this.els.searchInput) this.els.searchInput.value = '';
      this.render();
    });

    this.els.btnNewSet.addEventListener('click', () => {
      const next = this._createNewSetForCurrentScope();
      this.searchQuery = '';
      if (this.els.searchInput) this.els.searchInput.value = '';
      this.render();
      this._flashStatus(`「${next.title}」を作成しました。問題を入力してください。`);
      this._focusLastRowQuestion();
    });

    this.els.btnDupSet.addEventListener('click', () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) return;
      const dup = this._normalizeSet({
        id: `set-${Date.now()}`,
        title: `${cur.title}（コピー）`,
        grade: cur.grade,
        subject: cur.subject,
        questions: cur.questions.map((q) => ({ ...q }))
      });
      this.sets.unshift(dup);
      this.currentSetId = dup.id;
      this._saveSets();
      this.render();
      this._flashStatus('問題セットを複製しました。');
    });

    this.els.btnDelSet.addEventListener('click', () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) return;
      if (this.sets.length <= 1) {
        this._flashStatus('最後の1セットは削除できません（内容を書きかえて使えます）。', true);
        return;
      }
      this.sets = this.sets.filter((s) => s.id !== cur.id);
      const filtered = this._getFilteredSets();
      this.currentSetId = filtered[0] ? filtered[0].id : null;
      this._saveSets();
      this.render();
      this._flashStatus(`「${cur.title || '無題'}」を削除しました。`);
    });

    // 内蔵問題から取り込むパネル
    this.els.btnLoadBuiltin.addEventListener('click', () => {
      this._openBuiltinImporter();
    });
    this.els.btnBuiltinClose.addEventListener('click', () => {
      this.els.builtinWrap.classList.add('hidden');
    });
    this.els.builtinLevel.addEventListener('change', () => {
      this._updateBuiltinCountPreview();
    });
    this.els.builtinUnit.addEventListener('change', () => {
      this._updateBuiltinCountPreview();
    });
    this.els.btnBuiltinAppend.addEventListener('click', () => {
      this._applyBuiltinImport(false);
    });
    this.els.btnBuiltinNewSet.addEventListener('click', () => {
      this._applyBuiltinImport(true);
    });

    this.els.titleInput.addEventListener('input', () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) return;
      cur.title = this.els.titleInput.value;
      this._saveSets();
      this._refreshSelectOptions();
    });

    this.els.metaGrade.addEventListener('change', () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) return;
      cur.grade = this.els.metaGrade.value;
      // フィルターが別学年になっていると消えて見えるので，フィルターを合わせる
      if (this.filterGrade !== 'all' && this.filterGrade !== cur.grade) {
        this.filterGrade = cur.grade;
      }
      this._saveSets();
      this.render();
    });

    this.els.metaSubject.addEventListener('change', () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) return;
      cur.subject = this.els.metaSubject.value;
      if (this.filterSubject !== 'all' && this.filterSubject !== cur.subject) {
        this.filterSubject = cur.subject;
      }
      this._saveSets();
      this.render();
    });

    this.els.searchInput.addEventListener('input', () => {
      this.searchQuery = this.els.searchInput.value.trim();
      const cur = this.getSetById(this.currentSetId);
      if (cur) this._renderRows(cur);
    });

    const addRowHandler = () => {
      let cur = this.getSetById(this.currentSetId);
      if (!cur) {
        cur = this._createNewSetForCurrentScope();
      } else {
        cur.questions.push({ q: '', correct: '', wrong: '', explain: '' });
        this._saveSets();
      }
      this.searchQuery = '';
      if (this.els.searchInput) this.els.searchInput.value = '';
      this.render();
      this._focusLastRowQuestion();
    };
    this.els.btnAddRowTop.addEventListener('click', addRowHandler);
    this.els.btnAddRow.addEventListener('click', addRowHandler);

    // スプレッドシート連携：ひな型ダウンロード
    this.els.btnDownloadTemplate.addEventListener('click', () => {
      this._downloadSpreadsheetTemplate();
    });

    // 現在のセットをCSV書き出し
    this.els.btnExportCsv.addEventListener('click', () => {
      this._exportCurrentSetCSV();
    });

    // CSV / TSV ファイル読み込み
    this.els.fileImportSheet.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const items = parseSpreadsheetQuestions(text);
        if (items.length === 0) {
          this._flashStatus(
            '取り込める問題が見つかりませんでした。1行目を「問題,正解,まちがい,解説」の順にしてください。',
            true
          );
        } else {
          const mode = this.els.importMode ? this.els.importMode.value : 'append';
          this._ingestImportedQuestions(items, mode, file.name.replace(/\.(csv|tsv|txt)$/i, ''));
        }
      } catch (err) {
        this._flashStatus(`ファイル読み込みエラー: ${err.message}`, true);
      }
      e.target.value = '';
    });

    // コピー＆ペースト取り込み
    this.els.btnImportTsv.addEventListener('click', () => {
      this._handleImportPastedTable();
    });

    this.els.btnExportJson.addEventListener('click', () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) {
        this._flashStatus('書き出す問題セットを選んでください。', true);
        return;
      }
      const blob = new Blob([JSON.stringify(cur, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(cur.title || 'torokko-questions').replace(/[\\/:*?"<>|]/g, '_')}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this._flashStatus('JSONファイルを書き出しました。');
    });

    this.els.fileImportJson.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        let importedSet;
        if (Array.isArray(parsed)) {
          importedSet = this._normalizeSet({
            id: `set-${Date.now()}`,
            title: file.name.replace(/\.json$/i, ''),
            grade: this.filterGrade !== 'all' ? this.filterGrade : 'all',
            subject: this.filterSubject !== 'all' ? this.filterSubject : 'other',
            questions: parsed
          });
        } else if (parsed && Array.isArray(parsed.questions)) {
          importedSet = this._normalizeSet({
            id: `set-${Date.now()}`,
            title: String(parsed.title || file.name.replace(/\.json$/i, '')),
            grade: parsed.grade || (this.filterGrade !== 'all' ? this.filterGrade : 'all'),
            subject: parsed.subject || (this.filterSubject !== 'all' ? this.filterSubject : 'other'),
            questions: parsed.questions
          });
        } else {
          throw new Error('問題配列が見つかりません');
        }
        this.sets.unshift(importedSet);
        this.filterGrade = 'all';
        this.filterSubject = 'all';
        this.currentSetId = importedSet.id;
        this._saveSets();
        this.render();
        this._flashStatus(`「${importedSet.title}」（${importedSet.questions.length}問）を読み込みました！`);
      } catch (err) {
        this._flashStatus(`JSON読み込みエラー: ${err.message}`, true);
      }
      e.target.value = '';
    });

    this.els.btnShareUrl.addEventListener('click', async () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) {
        this._flashStatus('共有する問題セットを選んでください。', true);
        return;
      }
      const errCount = this._countAllErrors(cur);
      if (errCount > 0 || cur.questions.length === 0) {
        this._flashStatus('入力エラーのある問題があります。赤枠の項目を直してから共有リンクを作ってください。', true);
        return;
      }
      const hash = await encodeSetToHash(cur);
      const baseUrl = `${window.location.origin}${window.location.pathname}`;
      const fullUrl = `${baseUrl}#${hash}`;
      this.els.shareUrlInput.value = fullUrl;
      this.els.shareOutputWrap.classList.remove('hidden');
      this._flashStatus('共有リンクを作成しました！コピーして配れます（サーバー不要）。');
    });

    this.els.btnCopyShare.addEventListener('click', async () => {
      const val = this.els.shareUrlInput.value;
      if (!val) return;
      try {
        await navigator.clipboard.writeText(val);
        this._flashStatus('共有リンクをクリップボードにコピーしました！');
      } catch (_) {
        this.els.shareUrlInput.select();
        this._flashStatus('URLを選択しました。Ctrl+C でコピーしてください。');
      }
    });

    this.els.btnPlayThis.addEventListener('click', () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) {
        this._flashStatus('遊ぶ問題セットを選択するか，「＋ 新しいセット」で作成してください。', true);
        return;
      }
      const errCount = this._countAllErrors(cur);
      if (cur.questions.length === 0 || errCount > 0) {
        this._flashStatus('入力エラーがあるためまだ遊べません。赤色の注意メッセージを確認してください。', true);
        return;
      }
      if (this.onPlaySet) this.onPlaySet(cur);
    });

    this.els.btnClose.addEventListener('click', () => {
      if (this.onClose) this.onClose();
    });
  }

  _populateMetaSelects() {
    this.els.metaGrade.innerHTML = '';
    const optAllG = document.createElement('option');
    optAllG.value = 'all';
    optAllG.textContent = '全学年・指定なし';
    this.els.metaGrade.appendChild(optAllG);
    for (const g of GRADES_ORDER) {
      const opt = document.createElement('option');
      opt.value = g;
      opt.textContent = GRADE_LABELS[g];
      this.els.metaGrade.appendChild(opt);
    }

    this.els.metaSubject.innerHTML = '';
    for (const s of CUSTOM_SUBJECTS_ALL) {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = SUBJECT_LABELS[s] || s;
      this.els.metaSubject.appendChild(opt);
    }
  }

  open(prefillGrade = null, prefillSubject = null) {
    if (!this.screen) return;
    if (prefillGrade) {
      this.filterGrade = prefillGrade;
    }
    if (prefillSubject) {
      this.filterSubject = prefillSubject;
    }
    this.searchQuery = '';
    if (this.els.searchInput) this.els.searchInput.value = '';
    this.els.shareOutputWrap.classList.add('hidden');
    this.els.builtinWrap.classList.add('hidden');
    this.els.statusMsg.textContent = '';

    // フィルターに一致するセットがあれば先頭を選択
    const filtered = this._getFilteredSets();
    if (filtered.length > 0 && !filtered.some((s) => s.id === this.currentSetId)) {
      this.currentSetId = filtered[0].id;
    } else if (filtered.length === 0) {
      this.currentSetId = null;
    }

    this.screen.classList.remove('hidden');
    this.render();
  }

  close() {
    if (!this.screen) return;
    this.screen.classList.add('hidden');
  }

  _renderScopePills() {
    // ① 学年ピル
    this.els.gradePills.innerHTML = '';
    const gradeItems = [{ id: 'all', label: 'すべて' }, ...GRADES_ORDER.map((g) => ({ id: g, label: GRADE_LABELS[g] }))];

    for (const item of gradeItems) {
      const count =
        item.id === 'all'
          ? this.sets.length
          : this.sets.filter((s) => s.grade === item.id).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'editor-pill';
      if (this.filterGrade === item.id) btn.classList.add('is-active');
      btn.textContent = count > 0 ? `${item.label} (${count})` : item.label;
      btn.addEventListener('click', () => {
        this.filterGrade = item.id;
        // 1・2年で理科/社会を選んでいた場合は「すべて」に戻す
        if (
          (item.id === '1' || item.id === '2') &&
          (this.filterSubject === 'rika' || this.filterSubject === 'shakai')
        ) {
          this.filterSubject = 'all';
        }
        this.els.builtinWrap.classList.add('hidden');
        this._syncCurrentSetToFilter();
        this.render();
      });
      this.els.gradePills.appendChild(btn);
    }

    // ② 教科ピル
    this.els.subjectPills.innerHTML = '';
    const allowedSubjs =
      this.filterGrade !== 'all'
        ? [...getSubjectsForGrade(this.filterGrade), 'other']
        : CUSTOM_SUBJECTS_ALL;

    const subjectItems = [
      { id: 'all', label: 'すべて' },
      ...allowedSubjs.map((s) => ({ id: s, label: SUBJECT_LABELS[s] || s }))
    ];

    for (const item of subjectItems) {
      const count = this.sets.filter((s) => {
        if (this.filterGrade !== 'all' && s.grade !== this.filterGrade) return false;
        if (item.id !== 'all' && s.subject !== item.id) return false;
        return true;
      }).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'editor-pill';
      if (this.filterSubject === item.id) btn.classList.add('is-active');
      btn.textContent = count > 0 ? `${item.label} (${count})` : item.label;
      btn.addEventListener('click', () => {
        this.filterSubject = item.id;
        this.els.builtinWrap.classList.add('hidden');
        this._syncCurrentSetToFilter();
        this.render();
      });
      this.els.subjectPills.appendChild(btn);
    }
  }

  _syncCurrentSetToFilter() {
    const filtered = this._getFilteredSets();
    if (filtered.length === 0) {
      this.currentSetId = null;
    } else if (!filtered.some((s) => s.id === this.currentSetId)) {
      this.currentSetId = filtered[0].id;
    }
  }

  /** 内蔵問題を取り込める対象（学年・教科）を解決する */
  _resolveBuiltinTarget() {
    const cur = this.getSetById(this.currentSetId);
    const g = this.filterGrade !== 'all' ? this.filterGrade : cur ? cur.grade : 'all';
    const s = this.filterSubject !== 'all' ? this.filterSubject : cur ? cur.subject : 'all';
    if (!g || g === 'all' || !s || s === 'all' || s === 'sansu' || s === 'other') {
      return null;
    }
    if (this.repo && !this.repo.isAvailable(g, s)) return null;
    return { grade: g, subject: s };
  }

  async _openBuiltinImporter() {
    if (!this.repo) return;
    const target = this._resolveBuiltinTarget();
    if (!target) {
      this._flashStatus(
        '内蔵問題を取り込むには，上の「① 学年」と「② 教科（国語・理科・社会）」をえらんでください。',
        true
      );
      return;
    }

    const gLabel = GRADE_LABELS[target.grade] || target.grade;
    const sLabel = SUBJECT_LABELS[target.subject] || target.subject;
    this.els.builtinTitle.textContent = `📚 ${gLabel}・${sLabel} の内蔵問題から取り込んで加除修正`;
    this.els.builtinCount.textContent = '読み込み中…';
    this.els.builtinWrap.classList.remove('hidden');

    try {
      const list = await this.repo.loadQuestionFile(target.grade, target.subject);
      const okList = list.filter((q) => q && q.status === 'ok' && q.q && q.correct && q.wrong);
      this._builtinCacheList = okList;
      this._builtinScope = target;

      // 単元リスト生成
      const units = Array.from(new Set(okList.map((q) => q.unit).filter(Boolean)));
      this.els.builtinUnit.innerHTML = '<option value="all">すべての単元</option>';
      for (const u of units) {
        const opt = document.createElement('option');
        opt.value = u;
        opt.textContent = u;
        this.els.builtinUnit.appendChild(opt);
      }
      this.els.builtinLevel.value = 'all';
      this._updateBuiltinCountPreview();
    } catch (err) {
      this.els.builtinWrap.classList.add('hidden');
      this._flashStatus(`内蔵問題の読み込みに失敗しました: ${err.message}`, true);
    }
  }

  _getFilteredBuiltinQuestions() {
    const lv = this.els.builtinLevel.value;
    const unit = this.els.builtinUnit.value;
    return this._builtinCacheList.filter((q) => {
      if (lv !== 'all' && Number(q.level) !== Number(lv)) return false;
      if (unit !== 'all' && q.unit !== unit) return false;
      return true;
    });
  }

  _updateBuiltinCountPreview() {
    const matched = this._getFilteredBuiltinQuestions();
    this.els.builtinCount.textContent = `対象：${matched.length}問`;
    this.els.btnBuiltinAppend.disabled = matched.length === 0;
    this.els.btnBuiltinNewSet.disabled = matched.length === 0;
  }

  _applyBuiltinImport(asNewSet) {
    const matched = this._getFilteredBuiltinQuestions();
    if (matched.length === 0) return;

    const imported = matched.map((q) => ({
      q: String(q.q || ''),
      correct: String(q.correct || ''),
      wrong: String(q.wrong || ''),
      explain: String(q.explain || '')
    }));

    const { grade, subject } = this._builtinScope;
    const gLabel = GRADE_LABELS[grade] || grade;
    const sLabel = SUBJECT_LABELS[subject] || subject;
    const lv = this.els.builtinLevel.value;
    const unit = this.els.builtinUnit.value;
    const suffix = [lv !== 'all' ? `Lv${lv}` : '', unit !== 'all' ? unit : ''].filter(Boolean).join('・');

    let targetSet = this.getSetById(this.currentSetId);
    if (asNewSet || !targetSet) {
      const title = suffix
        ? `${gLabel}・${sLabel}（${suffix} 編集版）`
        : `${gLabel}・${sLabel}（内蔵問題 編集版）`;
      const prevG = this.filterGrade;
      const prevS = this.filterSubject;
      this.filterGrade = grade;
      this.filterSubject = subject;
      targetSet = this._createNewSetForCurrentScope(imported, title);
      this.filterGrade = prevG === 'all' ? 'all' : grade;
      this.filterSubject = prevS === 'all' ? 'all' : subject;
    } else {
      // 初期の空行1つだけなら除去
      targetSet.questions = targetSet.questions.filter(
        (r) => r.q.trim() || r.correct.trim() || r.wrong.trim()
      );
      targetSet.questions.push(...imported);
      this._saveSets();
    }

    this.els.builtinWrap.classList.add('hidden');
    this.render();
    this._flashStatus(
      `${gLabel}・${sLabel} の内蔵問題から ${imported.length} 問を取り込みました！自由に修正・削除・追加できます。`
    );
  }

  _refreshSelectOptions() {
    const filtered = this._getFilteredSets();
    this.els.setList.innerHTML = '';

    if (filtered.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '（この学年・教科のオリジナル問題はまだありません）';
      this.els.setList.appendChild(opt);
      return;
    }

    for (const s of filtered) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `[${this.formatSetScopeLabel(s)}] ${s.title || '無題'}（${s.questions.length}問）`;
      if (s.id === this.currentSetId) opt.selected = true;
      this.els.setList.appendChild(opt);
    }
  }

  render() {
    if (!this.screen) return;

    this._renderScopePills();
    this._syncCurrentSetToFilter();
    this._refreshSelectOptions();

    const cur = this.getSetById(this.currentSetId);
    const hasSet = Boolean(cur);

    // 内蔵問題ボタンのラベルを今の選択に合わせてわかりやすく
    const builtinTarget = this._resolveBuiltinTarget();
    if (builtinTarget) {
      const gL = GRADE_LABELS[builtinTarget.grade];
      const sL = SUBJECT_LABELS[builtinTarget.subject];
      this.els.btnLoadBuiltin.textContent = `📚 ${gL}・${sL}の内蔵問題を取り込む`;
    } else {
      this.els.btnLoadBuiltin.textContent = '📚 内蔵問題から取り込む';
    }

    this.els.btnDupSet.disabled = !hasSet;
    this.els.btnDelSet.disabled = !hasSet;
    this.els.btnExportCsv.disabled = !hasSet;
    this.els.btnExportJson.disabled = !hasSet;
    this.els.btnShareUrl.disabled = !hasSet;
    this.els.btnPlayThis.disabled = !hasSet;
    this.els.titleInput.disabled = !hasSet;
    this.els.metaGrade.disabled = !hasSet;
    this.els.metaSubject.disabled = !hasSet;

    if (!cur) {
      this.els.titleInput.value = '';
      this.els.metaGrade.value = this.filterGrade !== 'all' ? this.filterGrade : 'all';
      this.els.metaSubject.value = this.filterSubject !== 'all' ? this.filterSubject : 'other';
      this.els.rowsSummary.textContent = 'セット未作成';
      this._renderEmptyScopeState();
      return;
    }

    this.els.titleInput.value = cur.title || '';
    this.els.metaGrade.value = cur.grade || 'all';
    this.els.metaSubject.value = cur.subject || 'other';
    this._renderRows(cur);
  }

  _renderEmptyScopeState() {
    this.els.rowsContainer.innerHTML = '';
    const gL = this.filterGrade !== 'all' ? GRADE_LABELS[this.filterGrade] : '全学年';
    const sL = this.filterSubject !== 'all' ? SUBJECT_LABELS[this.filterSubject] : '全教科';
    const scopeName = `${gL}・${sL}`;
    const builtinTarget = this._resolveBuiltinTarget();

    const box = document.createElement('div');
    box.className = 'ed-empty-box';
    box.innerHTML = `
      <div class="ed-empty-title">「${scopeName}」のオリジナル問題はまだありません</div>
      <p class="ed-empty-desc">新しく作るか，内蔵問題・Google スプレッドシート（CSV）からすぐ追加できます。</p>
      <div class="ed-empty-actions"></div>
    `;

    const actions = box.querySelector('.ed-empty-actions');

    const btnCreate = document.createElement('button');
    btnCreate.type = 'button';
    btnCreate.className = 'btn-primary btn-sm';
    btnCreate.textContent = `＋ 「${scopeName}」の新しいセットをつくる`;
    btnCreate.addEventListener('click', () => {
      const next = this._createNewSetForCurrentScope();
      this.render();
      this._flashStatus(`「${next.title}」を作成しました。`);
      this._focusLastRowQuestion();
    });
    actions.appendChild(btnCreate);

    if (builtinTarget) {
      const btnBuiltin = document.createElement('button');
      btnBuiltin.type = 'button';
      btnBuiltin.className = 'btn-secondary btn-sm';
      btnBuiltin.textContent = `📚 ${GRADE_LABELS[builtinTarget.grade]}・${SUBJECT_LABELS[builtinTarget.subject]}の内蔵問題を取り込んで修正する`;
      btnBuiltin.addEventListener('click', () => {
        this._openBuiltinImporter();
      });
      actions.appendChild(btnBuiltin);
    }

    const btnTemplate = document.createElement('button');
    btnTemplate.type = 'button';
    btnTemplate.className = 'btn-template btn-sm';
    btnTemplate.textContent = '⬇ スプレッドシート用ひな型 (CSV) をダウンロード';
    btnTemplate.addEventListener('click', () => {
      this._downloadSpreadsheetTemplate();
    });
    actions.appendChild(btnTemplate);

    this.els.rowsContainer.appendChild(box);
  }

  _updateRowsSummary(cur, shownCount) {
    const total = cur.questions.length;
    const errCount = this._countAllErrors(cur);
    const okCount = total - errCount;
    const filterNote = this.searchQuery ? `（表示 ${shownCount} 問）` : '';
    const errText = errCount > 0 ? ` ／ ⚠️ 要修正 ${errCount}` : ' ／ ✓ すべてOK';
    this.els.rowsSummary.textContent = `全 ${total} 問${filterNote} ｜ OK ${okCount}${errText}`;
    this.els.rowsSummary.dataset.hasError = errCount > 0 ? '1' : '0';
  }

  _renderRows(cur) {
    this.els.rowsContainer.innerHTML = '';
    const qLower = this.searchQuery.toLowerCase();

    const matchedEntries = [];
    cur.questions.forEach((row, idx) => {
      if (qLower) {
        const hay = `${row.q} ${row.correct} ${row.wrong} ${row.explain}`.toLowerCase();
        if (!hay.includes(qLower)) return;
      }
      matchedEntries.push({ row, idx });
    });

    this._updateRowsSummary(cur, matchedEntries.length);

    if (matchedEntries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ed-empty-box';
      empty.textContent = this.searchQuery
        ? `「${this.searchQuery}」に一致する問題が見つかりません。`
        : 'まだ問題がありません。「＋ 1問追加」またはスプレッドシート取り込みで追加してください。';
      this.els.rowsContainer.appendChild(empty);
      return;
    }

    for (const { row, idx } of matchedEntries) {
      const card = document.createElement('div');
      card.className = 'ed-row-card';

      card.innerHTML = `
        <div class="ed-row-top">
          <span class="ed-row-num">問 ${idx + 1}</span>
          <div class="ed-row-errors"></div>
          <div class="ed-row-controls">
            <button type="button" class="btn-ed-mini btn-ed-up" title="1つ上へ">↑</button>
            <button type="button" class="btn-ed-mini btn-ed-down" title="1つ下へ">↓</button>
            <button type="button" class="btn-ed-mini btn-ed-dup" title="この問題を複製">複製</button>
            <button type="button" class="btn-ed-del" title="この問題を削除">✕ 削除</button>
          </div>
        </div>
        <div class="ed-fields-grid">
          <label class="ed-field ed-field-wide">
            <span>問題（ふりがなは {漢字|かんじ}）</span>
            <input type="text" class="ed-inp-q" placeholder="例：日本でいちばん高い山は？">
          </label>
          <label class="ed-field">
            <span>正解 <small class="ed-char-count ed-cnt-c"></small></span>
            <input type="text" class="ed-inp-c" placeholder="例：{富士山|ふじさん}">
          </label>
          <label class="ed-field">
            <span>まちがい <small class="ed-char-count ed-cnt-w"></small></span>
            <input type="text" class="ed-inp-w" placeholder="例：{北岳|きただけ}">
          </label>
          <label class="ed-field ed-field-wide">
            <span>解説（任意・1〜2文）</span>
            <input type="text" class="ed-inp-e" placeholder="例：富士山は高さ3776mで日本一高い山です。">
          </label>
        </div>
      `;

      const inpQ = card.querySelector('.ed-inp-q');
      const inpC = card.querySelector('.ed-inp-c');
      const inpW = card.querySelector('.ed-inp-w');
      const inpE = card.querySelector('.ed-inp-e');
      const cntC = card.querySelector('.ed-cnt-c');
      const cntW = card.querySelector('.ed-cnt-w');
      const errBox = card.querySelector('.ed-row-errors');
      const btnUp = card.querySelector('.btn-ed-up');
      const btnDown = card.querySelector('.btn-ed-down');
      const btnDup = card.querySelector('.btn-ed-dup');
      const btnDel = card.querySelector('.btn-ed-del');

      inpQ.value = row.q || '';
      inpC.value = row.correct || '';
      inpW.value = row.wrong || '';
      inpE.value = row.explain || '';

      btnUp.disabled = idx === 0;
      btnDown.disabled = idx === cur.questions.length - 1;

      const updateValidation = (fromInput = false) => {
        row.q = inpQ.value;
        row.correct = inpC.value;
        row.wrong = inpW.value;
        row.explain = inpE.value;

        const cLen = toPlainText(row.correct.trim()).trim().length;
        const wLen = toPlainText(row.wrong.trim()).trim().length;
        cntC.textContent = `(${cLen}/20文字)`;
        cntC.classList.toggle('is-over', cLen > 20);
        cntW.textContent = `(${wLen}/20文字)`;
        cntW.classList.toggle('is-over', wLen > 20);

        const errs = validateCustomQuestionRow(row);
        card.classList.toggle('has-error', errs.length > 0);
        errBox.textContent = errs.length > 0 ? `⚠️ ${errs.join(' ／ ')}` : '✓ OK';
        errBox.classList.toggle('is-ok', errs.length === 0);

        if (fromInput) {
          this._saveSets();
          this._updateRowsSummary(cur, matchedEntries.length);
        }
      };

      inpQ.addEventListener('input', () => updateValidation(true));
      inpC.addEventListener('input', () => updateValidation(true));
      inpW.addEventListener('input', () => updateValidation(true));
      inpE.addEventListener('input', () => updateValidation(true));

      btnUp.addEventListener('click', () => {
        if (idx <= 0) return;
        const tmp = cur.questions[idx - 1];
        cur.questions[idx - 1] = cur.questions[idx];
        cur.questions[idx] = tmp;
        this._saveSets();
        this._renderRows(cur);
      });

      btnDown.addEventListener('click', () => {
        if (idx >= cur.questions.length - 1) return;
        const tmp = cur.questions[idx + 1];
        cur.questions[idx + 1] = cur.questions[idx];
        cur.questions[idx] = tmp;
        this._saveSets();
        this._renderRows(cur);
      });

      btnDup.addEventListener('click', () => {
        cur.questions.splice(idx + 1, 0, { ...row });
        this._saveSets();
        this._refreshSelectOptions();
        this._renderRows(cur);
        this._flashStatus(`問 ${idx + 1} を複製しました。`);
      });

      btnDel.addEventListener('click', () => {
        cur.questions.splice(idx, 1);
        this._saveSets();
        this._refreshSelectOptions();
        this._renderRows(cur);
        this._flashStatus(`問 ${idx + 1} を削除しました。`);
      });

      updateValidation(false);
      this.els.rowsContainer.appendChild(card);
    }
  }

  _focusLastRowQuestion() {
    requestAnimationFrame(() => {
      const inputs = this.els.rowsContainer.querySelectorAll('.ed-inp-q');
      const last = inputs[inputs.length - 1];
      if (last) {
        last.scrollIntoView({ behavior: 'smooth', block: 'center' });
        last.focus();
      }
    });
  }

  /**
   * Google スプレッドシート・Excel 用ひな型 CSV をダウンロード（UTF-8 BOM付き）
   */
  _downloadSpreadsheetTemplate() {
    const gLabel = this.filterGrade !== 'all' ? GRADE_LABELS[this.filterGrade] : '';
    const sLabel = this.filterSubject !== 'all' ? SUBJECT_LABELS[this.filterSubject] : '';
    const scopeTag = [gLabel, sLabel].filter(Boolean).join('-');
    const filename = scopeTag
      ? `manabi-torokko-${scopeTag}-ひな型.csv`
      : 'manabi-torokko-ひな型.csv';

    const rows = [
      ['問題', '正解', 'まちがい', '解説'],
      [
        '日本でいちばん面積が大きい都道府県は？',
        '北海道',
        '岩手県',
        '北海道は日本の面積のおよそ5分の1をしめています。'
      ],
      [
        '日本でいちばん長い川は？',
        '{信濃川|しなのがわ}',
        '{利根川|とねがわ}',
        '信濃川は長さ約367km。ふりがなは {漢字|かんじ} と書けます。'
      ],
      [
        '（ここに問題文を入力してください・この見本行は自動でスキップされます）',
        '正解（20文字以内）',
        'まちがい（20文字以内）',
        '解説（1〜2文・空欄でもOK）'
      ]
    ];

    const csvText = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n';
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);

    this._flashStatus(
      `ひな型「${filename}」をダウンロードしました！Google スプレッドシートの「ファイル → インポート」からそのまま開けます。`
    );
  }

  /**
   * 現在の問題セットを UTF-8 BOM付き CSV として書き出す（スプレッドシートで編集→再読込が可能）
   */
  _exportCurrentSetCSV() {
    const cur = this.getSetById(this.currentSetId);
    if (!cur) return;

    const rows = [
      ['問題', '正解', 'まちがい', '解説'],
      ...cur.questions.map((item) => [
        item.q || '',
        item.correct || '',
        item.wrong || '',
        item.explain || ''
      ])
    ];

    const csvText = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n';
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(cur.title || 'original-questions').replace(/[\\/:*?"<>|]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    this._flashStatus(`「${cur.title || '無題'}」（${cur.questions.length}問）をCSVで書き出しました。`);
  }

  _ingestImportedQuestions(items, mode, fallbackTitle = null) {
    let cur = this.getSetById(this.currentSetId);
    if (!cur) {
      cur = this._createNewSetForCurrentScope(items, fallbackTitle || null);
      this.render();
      this._flashStatus(`新しいセット「${cur.title}」を作成し，${items.length}問を取り込みました！`);
      return;
    }

    if (mode === 'replace') {
      cur.questions = items.map((x) => ({ ...x }));
    } else {
      // 最初の空行だけ残っていたら除去
      cur.questions = cur.questions.filter(
        (r) => r.q.trim() || r.correct.trim() || r.wrong.trim()
      );
      cur.questions.push(...items.map((x) => ({ ...x })));
    }

    this._saveSets();
    this.render();
    this._flashStatus(
      mode === 'replace'
        ? `${items.length}問に入れ替えました！`
        : `${items.length}問をまとめて追加しました！`
    );
  }

  _handleImportPastedTable() {
    const raw = (this.els.tsvArea.value || '').trim();
    if (!raw) {
      this._flashStatus('スプレッドシートからコピーした表を貼り付けてください。', true);
      return;
    }

    const items = parseSpreadsheetQuestions(raw);
    if (items.length === 0) {
      this._flashStatus(
        '取り込める行がありませんでした（タブ区切りまたはカンマ区切りで「問題 / 正解 / まちがい / 解説」の順にしてください）。',
        true
      );
      return;
    }

    const mode = this.els.importMode ? this.els.importMode.value : 'append';
    this._ingestImportedQuestions(items, mode);
    this.els.tsvArea.value = '';
    if (this.els.tsvDetails) this.els.tsvDetails.open = false;
  }

  _countAllErrors(cur) {
    let count = 0;
    for (const r of cur.questions) {
      if (validateCustomQuestionRow(r).length > 0) count++;
    }
    return count;
  }

  _flashStatus(msg, isError = false) {
    if (!this.els.statusMsg) return;
    this.els.statusMsg.textContent = msg;
    this.els.statusMsg.dataset.error = isError ? '1' : '0';
  }
}
