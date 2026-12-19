import * as THREE from 'three';
import { parseRichText, UD_FONT_FAMILY } from './speech.js';

/**
 * 3D木製選択肢看板（CanvasTexture）
 * - 左右まったく同じデザイン（色や装飾で正解を示唆しない）
 * - 長い文は自動改行・自動縮小
 * - ふりがな（ON/OFF）と横線分数に対応
 */
export class SignboardFactory {
  constructor() {
    this.woodMat = new THREE.MeshStandardMaterial({
      color: 0x6d4527,
      roughness: 0.85,
      metalness: 0.05,
      flatShading: true
    });
    this.frameMat = new THREE.MeshStandardMaterial({
      color: 0x3b2313,
      roughness: 0.8,
      metalness: 0.15,
      flatShading: true
    });
    this.ironMat = new THREE.MeshStandardMaterial({
      color: 0x4b5262,
      roughness: 0.55,
      metalness: 0.6,
      flatShading: true
    });

    // 共有ジオメトリ（看板サイズ: 横 5.5m × 縦 2.95m で後方席からもくっきり見える大型看板）
    this.boardBackGeo = new THREE.BoxGeometry(5.5, 2.95, 0.22);
    this.topBarGeo = new THREE.BoxGeometry(5.78, 0.24, 0.34);
    this.sideBarGeo = new THREE.BoxGeometry(0.24, 2.95, 0.34);
    // 背面の取付金具（アーチ門の上部に固定する短いブラケットにしてトンネル通行や視界を邪魔しない）
    this.postGeo = new THREE.CylinderGeometry(0.13, 0.15, 1.2, 7);
    this.faceGeo = new THREE.PlaneGeometry(5.18, 2.58);
  }

  /**
   * 選択肢テキストを描いた看板メッシュグループを生成する
   * @param {string} rawText 選択肢テキスト
   * @param {'left'|'right'} side 方向バッジ（◀ 左 / 右 ▶，左右対称デザイン）
   * @param {boolean} showRuby ふりがな表示
   */
  createSignboard(rawText, side, showRuby = true) {
    const group = new THREE.Group();

    const back = new THREE.Mesh(this.boardBackGeo, this.woodMat);
    group.add(back);

    const topFrame = new THREE.Mesh(this.topBarGeo, this.frameMat);
    topFrame.position.y = 1.44;
    group.add(topFrame);

    const bottomFrame = new THREE.Mesh(this.topBarGeo, this.frameMat);
    bottomFrame.position.y = -1.44;
    group.add(bottomFrame);

    const leftFrame = new THREE.Mesh(this.sideBarGeo, this.frameMat);
    leftFrame.position.x = -2.74;
    group.add(leftFrame);

    const rightFrame = new THREE.Mesh(this.sideBarGeo, this.frameMat);
    rightFrame.position.x = 2.74;
    group.add(rightFrame);

    // 下部の短い取付支柱金具（左右共通デザイン）
    for (const sx of [-2.0, 2.0]) {
      const post = new THREE.Mesh(this.postGeo, this.ironMat);
      post.position.set(sx, -1.75, -0.08);
      group.add(post);
    }

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    this.renderSignCanvas(canvas, rawText, side, showRuby);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    // 暗い洞窟でも後ろの席からくっきり読めるよう，ほんのり自発光＋高コントラストにする
    const faceMat = new THREE.MeshBasicMaterial({
      map: texture
    });
    const face = new THREE.Mesh(this.faceGeo, faceMat);
    face.position.z = 0.125;
    group.add(face);

    group.userData.disposeSign = () => {
      texture.dispose();
      faceMat.dispose();
    };

    return group;
  }

  /**
   * Canvas上に木目調プレートと日本語（ルビ・分数・自動改行・縮小）を描画
   */
  renderSignCanvas(canvas, rawText, side, showRuby = true) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    // 明るい羊皮紙／白木プレート背景（左右完全に同一色！）
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#fff9eb');
    grad.addColorStop(1, '#f3e3c3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 木目風うっすらライン
    ctx.strokeStyle = 'rgba(139, 90, 43, 0.10)';
    ctx.lineWidth = 4;
    for (let y = 36; y < H; y += 44) {
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(W - 16, y);
      ctx.stroke();
    }

    // 内枠ライン（左右同一の濃い茶色＋リベット丸）
    ctx.strokeStyle = '#5c3818';
    ctx.lineWidth = 12;
    ctx.strokeRect(16, 16, W - 32, H - 32);

    ctx.fillStyle = '#5c3818';
    for (const [rx, ry] of [
      [38, 38],
      [W - 38, 38],
      [38, H - 38],
      [W - 38, H - 38]
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // 上部の方向ガイドバー（左右どちらも同じ濃紺バッジで色ヒントを与えない）
    const badgeText = side === 'left' ? '◀ ひだり (←)' : 'みぎ (→) ▶';
    ctx.fillStyle = '#263044';
    this._roundRect(ctx, W / 2 - 170, 28, 340, 58, 29);
    ctx.fill();
    ctx.fillStyle = '#fff9eb';
    ctx.font = `bold 32px ${UD_FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, W / 2, 58);

    // テキストトークンをフラットな描画アトム列に展開
    const tokens = parseRichText(rawText);
    const atoms = [];
    for (const t of tokens) {
      if (t.type === 'text') {
        for (const ch of t.text) {
          atoms.push({ type: 'char', ch });
        }
      } else if (t.type === 'ruby') {
        atoms.push({ type: 'ruby', base: t.base, ruby: showRuby ? t.ruby : '' });
      } else if (t.type === 'frac') {
        atoms.push({ type: 'frac', whole: t.whole, num: t.num, den: t.den });
      }
    }

    // 最大フォントサイズから順に枠内に収まるレイアウトを探索（短い数字・分数は特大サイズで描画）
    const areaTop = 100;
    const areaHeight = H - areaTop - 26;
    const maxLineWidth = W - 110;
    const candidateSizes = [162, 142, 124, 108, 94, 80, 68, 58, 50];

    let chosenSize = 54;
    let lines = [];

    for (const fontSize of candidateSizes) {
      const hasRuby = atoms.some((a) => a.type === 'ruby' && a.ruby);
      const hasFrac = atoms.some((a) => a.type === 'frac');
      const lineHeight = fontSize * (hasFrac ? 1.75 : hasRuby ? 1.48 : 1.24);
      const wrapped = this._wrapAtoms(ctx, atoms, fontSize, maxLineWidth);
      if (wrapped.length * lineHeight <= areaHeight && wrapped.length <= 3) {
        chosenSize = fontSize;
        lines = wrapped;
        break;
      }
      lines = wrapped;
    }

    const hasRuby = atoms.some((a) => a.type === 'ruby' && a.ruby);
    const hasFrac = atoms.some((a) => a.type === 'frac');
    const lineHeight = chosenSize * (hasFrac ? 1.72 : hasRuby ? 1.46 : 1.22);
    const totalH = lines.length * lineHeight;
    let centerY = areaTop + (areaHeight - totalH) / 2 + lineHeight * 0.55;

    ctx.fillStyle = '#1b140e';
    for (const line of lines) {
      this._drawAtomLine(ctx, line.atoms, W / 2, centerY, chosenSize);
      centerY += lineHeight;
    }
  }

  _measureAtom(ctx, atom, fontSize) {
    if (atom.type === 'char') {
      ctx.font = `bold ${fontSize}px ${UD_FONT_FAMILY}`;
      return ctx.measureText(atom.ch).width;
    }
    if (atom.type === 'ruby') {
      ctx.font = `bold ${fontSize}px ${UD_FONT_FAMILY}`;
      const baseW = ctx.measureText(atom.base).width;
      if (!atom.ruby) return baseW;
      ctx.font = `bold ${Math.round(fontSize * 0.38)}px ${UD_FONT_FAMILY}`;
      const rubyW = ctx.measureText(atom.ruby).width;
      return Math.max(baseW, rubyW + 8);
    }
    if (atom.type === 'frac') {
      let w = 0;
      if (atom.whole) {
        ctx.font = `bold ${Math.round(fontSize * 0.85)}px ${UD_FONT_FAMILY}`;
        w += ctx.measureText(atom.whole).width + 8;
      }
      const subSize = Math.round(fontSize * 0.76);
      ctx.font = `bold ${subSize}px ${UD_FONT_FAMILY}`;
      const numW = ctx.measureText(atom.num).width;
      const denW = ctx.measureText(atom.den).width;
      w += Math.max(numW, denW) + 32;
      return w;
    }
    return 0;
  }

  _wrapAtoms(ctx, atoms, fontSize, maxWidth) {
    const lines = [];
    let current = [];
    let currentW = 0;

    for (const atom of atoms) {
      if (atom.type === 'char' && atom.ch === '\n') {
        lines.push({ atoms: current, width: currentW });
        current = [];
        currentW = 0;
        continue;
      }
      const w = this._measureAtom(ctx, atom, fontSize);
      if (current.length > 0 && currentW + w > maxWidth) {
        lines.push({ atoms: current, width: currentW });
        current = [atom];
        currentW = w;
      } else {
        current.push(atom);
        currentW += w;
      }
    }
    if (current.length > 0) {
      lines.push({ atoms: current, width: currentW });
    }
    return lines;
  }

  _drawAtomLine(ctx, atoms, centerX, middleY, fontSize) {
    const widths = atoms.map((a) => this._measureAtom(ctx, a, fontSize));
    const totalW = widths.reduce((acc, v) => acc + v, 0);
    let x = centerX - totalW / 2;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < atoms.length; i++) {
      const atom = atoms[i];
      const w = widths[i];
      const cx = x + w / 2;

      if (atom.type === 'char') {
        ctx.font = `bold ${fontSize}px ${UD_FONT_FAMILY}`;
        ctx.fillStyle = '#1b140e';
        ctx.fillText(atom.ch, cx, middleY);
      } else if (atom.type === 'ruby') {
        ctx.font = `bold ${fontSize}px ${UD_FONT_FAMILY}`;
        ctx.fillStyle = '#1b140e';
        ctx.fillText(atom.base, cx, middleY + (atom.ruby ? fontSize * 0.08 : 0));
        if (atom.ruby) {
          const rSize = Math.round(fontSize * 0.36);
          ctx.font = `bold ${rSize}px ${UD_FONT_FAMILY}`;
          ctx.fillStyle = '#4a2e16';
          ctx.fillText(atom.ruby, cx, middleY - fontSize * 0.56);
        }
      } else if (atom.type === 'frac') {
        let fx = x;
        if (atom.whole) {
          const wSize = Math.round(fontSize * 0.85);
          ctx.font = `bold ${wSize}px ${UD_FONT_FAMILY}`;
          const ww = ctx.measureText(atom.whole).width;
          ctx.fillStyle = '#1b140e';
          ctx.fillText(atom.whole, fx + ww / 2, middleY);
          fx += ww + 8;
        }
        const remW = x + w - fx;
        const fcx = fx + remW / 2;
        const subSize = Math.round(fontSize * 0.75);
        ctx.font = `bold ${subSize}px ${UD_FONT_FAMILY}`;
        ctx.fillStyle = '#1b140e';
        ctx.fillText(atom.num, fcx, middleY - subSize * 0.58);
        ctx.fillText(atom.den, fcx, middleY + subSize * 0.62);

        ctx.strokeStyle = '#1b140e';
        ctx.lineWidth = Math.max(6, Math.round(fontSize * 0.085));
        ctx.beginPath();
        ctx.moveTo(fcx - remW * 0.44, middleY);
        ctx.lineTo(fcx + remW * 0.44, middleY);
        ctx.stroke();
      }
      x += w;
    }
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
