/**
 * 内蔵問題データ（questions/*.json）の形式チェックスクリプト
 * 検査項目:
 * - ファイル名規則 ({grade}-{subject}.json) と中身の一致
 * - 必須項目 (id, grade, subject, level, unit, q, correct, wrong, explain, status)
 * - id の重複（ファイル内および全ファイル横断）
 * - 正解とまちがいが同じでないこと（ルビ除去後の表示文字列比較も含む）
 * - 文字数上限（選択肢は表示20文字以内，問題文は120文字以内，解説は200文字以内）
 * - ふりがな記法 {漢字|かんじ} / ｛漢字｜かんじ｝ の括弧対応・パイプ区切り・空要素なし
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUESTIONS_DIR = path.resolve(__dirname, '..', 'questions');

const VALID_GRADES = new Set(['1', '2', '3', '4', '5', '6', 'adult']);
const VALID_SUBJECTS = new Set(['kokugo', 'sansu', 'rika', 'shakai']);
const VALID_STATUS = new Set(['ok', 'check']);

/** ふりがな・分数記法構文を検証しつつ表示プレーン文字を返す */
function validateAndStripRichText(text) {
  const s = String(text);
  let depth = 0;
  let tokenStart = -1;
  let plain = '';

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '{' || ch === '｛') {
      if (depth > 0) {
        return { ok: false, reason: 'ふりがな括弧が入れ子になっています', plain: '' };
      }
      depth = 1;
      tokenStart = i + 1;
    } else if (ch === '}' || ch === '｝') {
      if (depth === 0) {
        return { ok: false, reason: '閉じ括弧に対応する開き括弧がありません', plain: '' };
      }
      const inner = s.slice(tokenStart, i).trim();
      if (!inner) {
        return { ok: false, reason: '空の波括弧 {} があります', plain: '' };
      }
      const pipeParts = inner.split(/[|｜]/);
      if (pipeParts.length === 2) {
        const base = pipeParts[0].trim();
        const ruby = pipeParts[1].trim();
        if (!base || !ruby) {
          return { ok: false, reason: `ふりがな記法の親字またはルビが空です: {${inner}}`, plain: '' };
        }
        plain += base;
      } else if (pipeParts.length > 2) {
        return { ok: false, reason: `ふりがな記法に区切り線が2つ以上あります: {${inner}}`, plain: '' };
      } else if (/^(?:(-?\d+)\s+)?(-?\d+)\/(\d+)$/.test(inner)) {
        plain += inner;
      } else {
        return {
          ok: false,
          reason: `波括弧内が {漢字|よみ} または {分子/分母} の形式ではありません: {${inner}}`,
          plain: ''
        };
      }
      depth = 0;
    } else if (depth === 0) {
      plain += ch;
    }
  }

  if (depth !== 0) {
    return { ok: false, reason: '開き括弧 { が閉じられていません', plain: '' };
  }
  return { ok: true, reason: '', plain };
}

const targetArgs = process.argv.slice(2).filter((a) => a !== '--update-manifest');
const shouldUpdateManifest = process.argv.includes('--update-manifest');
let files;
if (targetArgs.length > 0) {
  files = targetArgs.map((p) => path.resolve(p));
} else {
  files = fs
    .readdirSync(QUESTIONS_DIR)
    .filter((f) => f.endsWith('.json') && f !== 'manifest.json')
    .sort()
    .map((f) => path.join(QUESTIONS_DIR, f));
}

const globalIds = new Map();
const errors = [];
const warnings = [];
let totalOk = 0;
let totalCheck = 0;

for (const filePath of files) {
  const baseName = path.basename(filePath, '.json');
  const nameMatch = baseName.match(/^(1|2|3|4|5|6|adult)-(kokugo|sansu|rika|shakai)$/);
  if (!nameMatch) {
    errors.push(`[${baseName}.json] ファイル名が {grade}-{subject}.json の決まりに合っていません`);
  }
  const expectedGrade = nameMatch ? nameMatch[1] : null;
  const expectedSubject = nameMatch ? nameMatch[2] : null;

  let data;
  try {
    data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    errors.push(`[${baseName}.json] JSONの構文エラー: ${err.message}`);
    continue;
  }

  if (!Array.isArray(data)) {
    errors.push(`[${baseName}.json] ルート要素が配列ではありません`);
    continue;
  }

  data.forEach((item, idx) => {
    const label = `[${baseName}.json #${idx + 1} (${item && item.id ? item.id : 'no-id'})]`;
    if (!item || typeof item !== 'object') {
      errors.push(`${label} 問題オブジェクトが不正です`);
      return;
    }

    const reqStrings = ['id', 'subject', 'unit', 'q', 'correct', 'wrong', 'explain', 'status'];
    for (const key of reqStrings) {
      if (typeof item[key] !== 'string' || item[key].trim().length === 0) {
        errors.push(`${label} 必須項目 "${key}" が空または文字列ではありません`);
      }
    }

    const gradeStr = String(item.grade ?? '');
    if (!VALID_GRADES.has(gradeStr)) {
      errors.push(`${label} grade "${item.grade}" が不正です（1〜6 または adult）`);
    } else if (expectedGrade && gradeStr !== expectedGrade) {
      errors.push(`${label} grade "${gradeStr}" がファイル名の学年 "${expectedGrade}" と一致しません`);
    }

    if (typeof item.subject === 'string') {
      if (!VALID_SUBJECTS.has(item.subject)) {
        errors.push(`${label} subject "${item.subject}" が不正です`);
      } else if (expectedSubject && item.subject !== expectedSubject) {
        errors.push(
          `${label} subject "${item.subject}" がファイル名の教科 "${expectedSubject}" と一致しません`
        );
      }
    }

    if (!Number.isInteger(item.level) || item.level < 1 || item.level > 10) {
      errors.push(`${label} level "${item.level}" は 1〜10 の整数である必要があります`);
    }

    if (typeof item.status === 'string') {
      if (!VALID_STATUS.has(item.status)) {
        errors.push(`${label} status "${item.status}" は "ok" または "check" である必要があります`);
      } else if (item.status === 'ok') {
        totalOk++;
      } else {
        totalCheck++;
      }
    }

    if (typeof item.id === 'string' && item.id.trim()) {
      if (globalIds.has(item.id)) {
        errors.push(`${label} id "${item.id}" が ${globalIds.get(item.id)} と重複しています`);
      } else {
        globalIds.set(item.id, `${baseName}.json #${idx + 1}`);
      }
    }

    // ふりがな記法と文字数チェック
    const parsedFields = {};
    for (const field of ['q', 'correct', 'wrong', 'explain']) {
      if (typeof item[field] !== 'string') continue;
      const res = validateAndStripRichText(item[field]);
      if (!res.ok) {
        errors.push(`${label} ${field} の記法エラー: ${res.reason}`);
      }
      parsedFields[field] = res.plain.trim();
    }

    if (parsedFields.correct && parsedFields.wrong) {
      if (item.correct.trim() === item.wrong.trim() || parsedFields.correct === parsedFields.wrong) {
        errors.push(`${label} 正解とまちがいが同じです ("${parsedFields.correct}")`);
      }
    }

    for (const optKey of ['correct', 'wrong']) {
      const p = parsedFields[optKey] || '';
      if (p.length > 20) {
        errors.push(`${label} ${optKey} が20文字を超えています (${p.length}文字: "${p}")`);
      } else if (p.length > 14) {
        warnings.push(`${label} ${optKey} がやや長めです (${p.length}文字: "${p}")`);
      }
    }

    if ((parsedFields.q || '').length > 120) {
      errors.push(`${label} 問題文 q が120文字を超えています (${parsedFields.q.length}文字)`);
    }
    if ((parsedFields.explain || '').length > 220) {
      warnings.push(`${label} 解説 explain がやや長めです (${parsedFields.explain.length}文字)`);
    }
  });
}

if (warnings.length > 0) {
  console.log(`⚠️ 注意 (${warnings.length}件):`);
  for (const w of warnings.slice(0, 15)) console.log('  -', w);
}

if (errors.length > 0) {
  console.error(`❌ 形式チェック失敗: ${errors.length} 件のエラーが見つかりました。`);
  for (const e of errors) console.error('  -', e);
  process.exit(1);
} else {
  if (shouldUpdateManifest) {
    const allJsonNames = fs
      .readdirSync(QUESTIONS_DIR)
      .filter((f) => f.endsWith('.json') && f !== 'manifest.json')
      .map((f) => path.basename(f, '.json'))
      .sort();
    fs.writeFileSync(
      path.join(QUESTIONS_DIR, 'manifest.json'),
      JSON.stringify({ files: allJsonNames }, null, 2) + '\n',
      'utf8'
    );
    console.log(`📦 manifest.json を更新しました (${allJsonNames.join(', ')})`);
  }
  console.log(
    `✅ 形式チェック合格: ${files.length} ファイル / 計 ${totalOk + totalCheck} 問 (ok: ${totalOk}, check: ${totalCheck}) すべて正常です！`
  );
}
