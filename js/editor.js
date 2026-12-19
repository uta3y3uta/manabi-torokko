import { toPlainText } from './speech.js';
import { validateRichSyntax } from './rich-validate.js';

const STORAGE_KEY_CUSTOM_SETS = 'manabi_torokko_custom_sets_v1';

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
 * 問題セットを URL の #share=... 用に圧縮エンコードする（サーバー不要）
 */
export async function encodeSetToHash(setObj) {
  const compact = {
    t: String(setObj.title || '先生の問題').trim(),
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
    title: String(parsed.t || '共有された問題セット'),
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
 * 先生用の問題エディタ管理（localStorage保存，TSV一括貼付，JSON入出力，共有URL生成）
 */
export class TeacherEditorManager {
  constructor() {
    this.sets = [];
    this.currentSetId = null;
    this.onPlaySet = null; // (setObj) => void
    this.onClose = null; // () => void

    this._loadSets();
    this._bindDOM();
  }

  _loadSets() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_SETS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) this.sets = parsed;
      }
    } catch (_) {
      this.sets = [];
    }

    if (this.sets.length === 0) {
      this.sets.push({
        id: `set-${Date.now()}`,
        title: 'サンプル先生セット（都道府県クイズ）',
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

  /** 共有リンクから開いたセットを追加または一時保持して返す */
  importSharedSet(sharedSet) {
    const copy = {
      id: `set-${Date.now()}`,
      title: sharedSet.title,
      questions: sharedSet.questions
    };
    this.sets.unshift(copy);
    this.currentSetId = copy.id;
    this._saveSets();
    return copy;
  }

  _bindDOM() {
    this.screen = document.getElementById('screen-editor');
    if (!this.screen) return;

    this.els = {
      setList: document.getElementById('editor-set-select'),
      btnNewSet: document.getElementById('btn-editor-new'),
      btnDupSet: document.getElementById('btn-editor-dup'),
      btnDelSet: document.getElementById('btn-editor-del'),
      titleInput: document.getElementById('editor-title-input'),
      rowsContainer: document.getElementById('editor-rows-container'),
      btnAddRow: document.getElementById('btn-editor-add-row'),
      tsvArea: document.getElementById('editor-tsv-input'),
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

    this.els.setList.addEventListener('change', () => {
      this.currentSetId = this.els.setList.value;
      this.render();
    });

    this.els.btnNewSet.addEventListener('click', () => {
      const next = {
        id: `set-${Date.now()}`,
        title: `あたらしい問題セット ${this.sets.length + 1}`,
        questions: [{ q: '', correct: '', wrong: '', explain: '' }]
      };
      this.sets.unshift(next);
      this.currentSetId = next.id;
      this._saveSets();
      this.render();
      this._flashStatus('あたらしい問題セットを作りました。');
    });

    this.els.btnDupSet.addEventListener('click', () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) return;
      const dup = {
        id: `set-${Date.now()}`,
        title: `${cur.title}（コピー）`,
        questions: cur.questions.map((q) => ({ ...q }))
      };
      this.sets.unshift(dup);
      this.currentSetId = dup.id;
      this._saveSets();
      this.render();
      this._flashStatus('問題セットを複製しました。');
    });

    this.els.btnDelSet.addEventListener('click', () => {
      if (this.sets.length <= 1) {
        this._flashStatus('最後の1セットは削除できません（内容を書きかえて使えます）。', true);
        return;
      }
      this.sets = this.sets.filter((s) => s.id !== this.currentSetId);
      this.currentSetId = this.sets[0].id;
      this._saveSets();
      this.render();
      this._flashStatus('問題セットを削除しました。');
    });

    this.els.titleInput.addEventListener('input', () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) return;
      cur.title = this.els.titleInput.value;
      this._saveSets();
      this._refreshSelectOptions();
    });

    this.els.btnAddRow.addEventListener('click', () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) return;
      cur.questions.push({ q: '', correct: '', wrong: '', explain: '' });
      this._saveSets();
      this._renderRows(cur);
    });

    this.els.btnImportTsv.addEventListener('click', () => {
      this._handleImportTSV();
    });

    this.els.btnExportJson.addEventListener('click', () => {
      const cur = this.getSetById(this.currentSetId);
      if (!cur) return;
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
          importedSet = {
            id: `set-${Date.now()}`,
            title: file.name.replace(/\.json$/i, ''),
            questions: parsed.map((q) => ({
              q: String(q.q || ''),
              correct: String(q.correct || ''),
              wrong: String(q.wrong || ''),
              explain: String(q.explain || '')
            }))
          };
        } else if (parsed && Array.isArray(parsed.questions)) {
          importedSet = {
            id: `set-${Date.now()}`,
            title: String(parsed.title || file.name.replace(/\.json$/i, '')),
            questions: parsed.questions.map((q) => ({
              q: String(q.q || ''),
              correct: String(q.correct || ''),
              wrong: String(q.wrong || ''),
              explain: String(q.explain || '')
            }))
          };
        } else {
          throw new Error('問題配列が見つかりません');
        }
        this.sets.unshift(importedSet);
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
      if (!cur) return;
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
      if (!cur) return;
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

  open() {
    if (!this.screen) return;
    this.screen.classList.remove('hidden');
    this.els.shareOutputWrap.classList.add('hidden');
    this.render();
  }

  close() {
    if (!this.screen) return;
    this.screen.classList.add('hidden');
  }

  _refreshSelectOptions() {
    this.els.setList.innerHTML = '';
    for (const s of this.sets) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.title || '無題'}（${s.questions.length}問）`;
      if (s.id === this.currentSetId) opt.selected = true;
      this.els.setList.appendChild(opt);
    }
  }

  render() {
    if (!this.screen) return;
    const cur = this.getSetById(this.currentSetId) || this.sets[0];
    if (!cur) return;
    this.currentSetId = cur.id;

    this._refreshSelectOptions();
    this.els.titleInput.value = cur.title || '';
    this._renderRows(cur);
  }

  _renderRows(cur) {
    this.els.rowsContainer.innerHTML = '';

    cur.questions.forEach((row, idx) => {
      const card = document.createElement('div');
      card.className = 'ed-row-card';

      card.innerHTML = `
        <div class="ed-row-top">
          <span class="ed-row-num">問 ${idx + 1}</span>
          <div class="ed-row-errors"></div>
          <button type="button" class="btn-ed-del" title="この問題を削除">✕ 削除</button>
        </div>
        <div class="ed-fields-grid">
          <label class="ed-field ed-field-wide">
            <span>問題（ふりがなは {漢字|かんじ}）</span>
            <input type="text" class="ed-inp-q" placeholder="例：日本でいちばん高い山は？">
          </label>
          <label class="ed-field">
            <span>正解（20文字以内）</span>
            <input type="text" class="ed-inp-c" placeholder="例：{富士山|ふじさん}">
          </label>
          <label class="ed-field">
            <span>まちがい（20文字以内）</span>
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
      const errBox = card.querySelector('.ed-row-errors');
      const btnDel = card.querySelector('.btn-ed-del');

      inpQ.value = row.q || '';
      inpC.value = row.correct || '';
      inpW.value = row.wrong || '';
      inpE.value = row.explain || '';

      const updateValidation = () => {
        row.q = inpQ.value;
        row.correct = inpC.value;
        row.wrong = inpW.value;
        row.explain = inpE.value;
        this._saveSets();

        const errs = validateCustomQuestionRow(row);
        card.classList.toggle('has-error', errs.length > 0);
        errBox.textContent = errs.length > 0 ? `⚠️ ${errs.join(' ／ ')}` : '✓ OK';
        errBox.classList.toggle('is-ok', errs.length === 0);
      };

      inpQ.addEventListener('input', updateValidation);
      inpC.addEventListener('input', updateValidation);
      inpW.addEventListener('input', updateValidation);
      inpE.addEventListener('input', updateValidation);

      btnDel.addEventListener('click', () => {
        cur.questions.splice(idx, 1);
        this._saveSets();
        this._refreshSelectOptions();
        this._renderRows(cur);
      });

      updateValidation();
      this.els.rowsContainer.appendChild(card);
    });
  }

  _handleImportTSV() {
    const raw = (this.els.tsvArea.value || '').trim();
    if (!raw) {
      this._flashStatus('スプレッドシートからコピーした表を貼り付けてください。', true);
      return;
    }
    const cur = this.getSetById(this.currentSetId);
    if (!cur) return;

    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    let added = 0;

    for (const line of lines) {
      const cols = line.split('\t').map((c) => c.trim());
      if (cols.length < 3) continue;
      // ヘッダー行スキップ
      if (
        added === 0 &&
        (cols[0] === '問題' || cols[0].toLowerCase() === 'question' || cols[0] === 'q')
      ) {
        continue;
      }
      cur.questions.push({
        q: cols[0] || '',
        correct: cols[1] || '',
        wrong: cols[2] || '',
        explain: cols[3] || ''
      });
      added++;
    }

    if (added === 0) {
      this._flashStatus('取り込める行がありませんでした（タブ区切りで「問題 / 正解 / まちがい / 解説」の順にしてください）。', true);
      return;
    }

    // もし最初の空行1つだけ残っていたら除去
    cur.questions = cur.questions.filter(
      (q, i) => !(i === 0 && !q.q && !q.correct && !q.wrong && cur.questions.length > 1)
    );

    this.els.tsvArea.value = '';
    const detailsBox = this.screen.querySelector('.editor-tsv-box');
    if (detailsBox) detailsBox.open = false;
    this._saveSets();
    this.render();
    this._flashStatus(`${added}問をまとめて取り込みました！`);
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
