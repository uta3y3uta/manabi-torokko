/**
 * 算数自動生成エンジンの自動検証テスト
 * 全学年（1〜6年・大人 = 7区分）× 全レベル（1〜10）× 各100問 ＝ 計7,000問を生成し，
 * 必須項目，NaN/undefined混入なし，正解と誤答の非同一性，文字数上限，分数・ルビ記法の整合性を検証する。
 */
import { RNG } from '../js/rng.js';
import { generateSingleMathQuestion } from '../js/math-gen.js';
import { toPlainText } from '../js/speech.js';

const GRADES = ['1', '2', '3', '4', '5', '6', 'adult'];
const PER_LEVEL = 100;

const rng = new RNG(20261219);
let totalGenerated = 0;
const errors = [];

function checkBalancedBraces(str) {
  let depth = 0;
  for (const ch of str) {
    if (ch === '{' || ch === '｛') {
      depth++;
      if (depth > 1) return false;
    } else if (ch === '}' || ch === '｝') {
      depth--;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

for (const grade of GRADES) {
  for (let level = 1; level <= 10; level++) {
    for (let i = 0; i < PER_LEVEL; i++) {
      const q = generateSingleMathQuestion(grade, level, rng, i);
      totalGenerated++;

      const ctx = `[grade=${grade} lv=${level} #${i}]`;

      for (const field of ['id', 'grade', 'subject', 'unit', 'q', 'correct', 'wrong', 'explain']) {
        const val = q[field];
        if (typeof val !== 'string' || val.trim().length === 0) {
          errors.push(`${ctx} ${field} が空または文字列ではありません: ${JSON.stringify(val)}`);
        } else if (
          val.includes('NaN') ||
          val.includes('undefined') ||
          val.includes('Infinity') ||
          val.includes('null')
        ) {
          errors.push(`${ctx} ${field} に不正な数値文字列が含まれています: "${val}"`);
        } else if (!checkBalancedBraces(val)) {
          errors.push(`${ctx} ${field} の波括弧記法が不正です: "${val}"`);
        }
      }

      if (q.correct.trim() === q.wrong.trim()) {
        errors.push(`${ctx} 正解と誤答が同一です: "${q.correct}"`);
      }

      const cPlain = toPlainText(q.correct).trim();
      const wPlain = toPlainText(q.wrong).trim();
      if (cPlain === wPlain) {
        errors.push(`${ctx} 表示テキスト上で正解と誤答が同一です: "${cPlain}"`);
      }

      if (cPlain.length > 20 || wPlain.length > 20) {
        errors.push(
          `${ctx} 選択肢が20文字を超えています: correct="${cPlain}" (${cPlain.length}), wrong="${wPlain}" (${wPlain.length})`
        );
      }
    }
  }
}

if (errors.length > 0) {
  console.error(`❌ 算数自動生成テスト失敗: ${errors.length} 件のエラー`);
  for (const e of errors.slice(0, 30)) {
    console.error('  -', e);
  }
  process.exit(1);
} else {
  console.log(
    `✅ 算数自動生成テスト合格: 全 ${GRADES.length} 学年区分 × 10 レベル × ${PER_LEVEL} 問 ＝ 計 ${totalGenerated} 問すべて矛盾なし！`
  );
}
