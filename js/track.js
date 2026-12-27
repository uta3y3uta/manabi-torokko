import * as THREE from 'three';
import { resolveStageThemeId, STAGE_THEMES } from './stages.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * 水平方位角 yaw と勾配 pitch から単位方向ベクトルを生成
 * yaw = 0 のとき (0, 0, -1)，yaw > 0 で左旋回 (-X方向)
 */
export function dirFromAngles(yaw, pitch = 0) {
  const cp = Math.cos(pitch);
  return new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp).normalize();
}

/**
 * 区分3次エルミート曲線＋累積弧長テーブルによるC1連続3Dパス
 * ウェイポイント: { pos: Vector3, dir: Vector3, roll?: number, tangentScale?: number }
 */
export class HermitePath {
  constructor(waypoints, samplesPerSpan = 48) {
    this.waypoints = waypoints;
    this.spans = Math.max(1, waypoints.length - 1);
    this.samplesPerSpan = samplesPerSpan;
    this.totalSamples = this.spans * samplesPerSpan + 1;

    this.uTable = new Float32Array(this.totalSamples);
    this.sTable = new Float32Array(this.totalSamples);
    this._buildArcLengthTable();
  }

  _evalSpanRaw(spanIdx, t, outPos, outTan) {
    const w0 = this.waypoints[spanIdx];
    const w1 = this.waypoints[spanIdx + 1];
    const chord = w0.pos.distanceTo(w1.pos);
    const scale0 = (w0.tangentScale ?? 1.0) * chord;
    const scale1 = (w1.tangentScale ?? 1.0) * chord;

    const t2 = t * t;
    const t3 = t2 * t;

    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    if (outPos) {
      outPos.set(
        h00 * w0.pos.x + h10 * w0.dir.x * scale0 + h01 * w1.pos.x + h11 * w1.dir.x * scale1,
        h00 * w0.pos.y + h10 * w0.dir.y * scale0 + h01 * w1.pos.y + h11 * w1.dir.y * scale1,
        h00 * w0.pos.z + h10 * w0.dir.z * scale0 + h01 * w1.pos.z + h11 * w1.dir.z * scale1
      );
    }

    if (outTan) {
      const dh00 = 6 * t2 - 6 * t;
      const dh10 = 3 * t2 - 4 * t + 1;
      const dh01 = -6 * t2 + 6 * t;
      const dh11 = 3 * t2 - 2 * t;

      outTan.set(
        dh00 * w0.pos.x + dh10 * w0.dir.x * scale0 + dh01 * w1.pos.x + dh11 * w1.dir.x * scale1,
        dh00 * w0.pos.y + dh10 * w0.dir.y * scale0 + dh01 * w1.pos.y + dh11 * w1.dir.y * scale1,
        dh00 * w0.pos.z + dh10 * w0.dir.z * scale0 + dh01 * w1.pos.z + dh11 * w1.dir.z * scale1
      );
      if (outTan.lengthSq() < 1e-10) {
        outTan.copy(w0.dir);
      } else {
        outTan.normalize();
      }
    }

    const r0 = w0.roll ?? 0;
    const r1 = w1.roll ?? 0;
    const smoothT = t * t * (3 - 2 * t);
    return r0 + (r1 - r0) * smoothT;
  }

  _buildArcLengthTable() {
    const prev = new THREE.Vector3();
    const curr = new THREE.Vector3();
    let acc = 0;
    let idx = 0;

    for (let sp = 0; sp < this.spans; sp++) {
      const limit = sp === this.spans - 1 ? this.samplesPerSpan : this.samplesPerSpan - 1;
      for (let i = 0; i <= limit; i++) {
        const t = i / this.samplesPerSpan;
        const u = sp + t;
        this._evalSpanRaw(sp, t, curr, null);
        if (idx > 0) {
          acc += curr.distanceTo(prev);
        }
        this.uTable[idx] = u;
        this.sTable[idx] = acc;
        prev.copy(curr);
        idx++;
      }
    }
    this.totalLength = acc;
  }

  /**
   * 走行距離 s (メートル) における座標・基底フレームを返す
   */
  getFrameAtDistance(s) {
    const clampedS = Math.max(0, Math.min(this.totalLength, s));
    // 二分探索で sTable から u を補間
    let lo = 0;
    let hi = this.totalSamples - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.sTable[mid] <= clampedS) lo = mid;
      else hi = mid;
    }

    const s0 = this.sTable[lo];
    const s1 = this.sTable[hi];
    const frac = s1 > s0 ? (clampedS - s0) / (s1 - s0) : 0;
    const u = this.uTable[lo] + (this.uTable[hi] - this.uTable[lo]) * frac;

    let spanIdx = Math.floor(u);
    let t = u - spanIdx;
    if (spanIdx >= this.spans) {
      spanIdx = this.spans - 1;
      t = 1.0;
    }

    const pos = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const roll = this._evalSpanRaw(spanIdx, t, pos, tangent);

    // 水平右ベクトル R0 = normalize(tangent × WORLD_UP)
    const r0 = new THREE.Vector3().crossVectors(tangent, WORLD_UP);
    if (r0.lengthSq() < 1e-8) {
      r0.set(1, 0, 0);
    } else {
      r0.normalize();
    }
    const u0 = new THREE.Vector3().crossVectors(r0, tangent).normalize();

    // roll > 0 で右傾き
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const right = new THREE.Vector3(
      r0.x * cr - u0.x * sr,
      r0.y * cr - u0.y * sr,
      r0.z * cr - u0.z * sr
    ).normalize();
    const up = new THREE.Vector3(
      u0.x * cr + r0.x * sr,
      u0.y * cr + r0.y * sr,
      u0.z * cr + r0.z * sr
    ).normalize();

    const yaw = Math.atan2(-tangent.x, -tangent.z);

    return {
      s: clampedS,
      pos,
      tangent,
      right,
      up,
      roll,
      yaw,
      slope: tangent.y
    };
  }

  sampleFrames(stepMeters = 2.0) {
    const count = Math.max(2, Math.ceil(this.totalLength / stepMeters) + 1);
    const frames = [];
    for (let i = 0; i < count; i++) {
      const s = (i / (count - 1)) * this.totalLength;
      frames.push(this.getFrameAtDistance(s));
    }
    return frames;
  }
}

/**
 * コース生成・分岐制御・チャンク破棄エンジン
 */
export class TrackManager {
  constructor(scene, stageManager, signboardFactory, rng) {
    this.scene = scene;
    this.stages = stageManager;
    this.signboards = signboardFactory;
    this.rng = rng;

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    // 共有マテリアル・ジオメトリ（線路用）
    this.railMat = new THREE.MeshStandardMaterial({
      color: 0xb9c4d8,
      roughness: 0.35,
      metalness: 0.82,
      flatShading: true
    });
    this.sleeperMat = new THREE.MeshStandardMaterial({
      color: 0x56351d,
      roughness: 0.88,
      metalness: 0.06,
      flatShading: true
    });
    this.leverRedMat = new THREE.MeshStandardMaterial({
      color: 0xe63946,
      emissive: 0x550c12,
      roughness: 0.45,
      flatShading: true
    });

    this.sleeperGeo = new THREE.BoxGeometry(1.82, 0.13, 0.25);
    this.trestleLegGeo = new THREE.CylinderGeometry(0.14, 0.18, 12.0, 6);
    this.trestleCrossGeo = new THREE.BoxGeometry(2.3, 0.22, 0.22);

    this.activeSegments = [];
    this.demoSegments = [];
  }

  /** 全セグメントを破棄してリセット */
  clearAll() {
    for (const seg of this.activeSegments) {
      this._disposeGroup(seg.group);
    }
    for (const seg of this.demoSegments) {
      this._disposeGroup(seg.group);
    }
    this.activeSegments = [];
    this.demoSegments = [];
  }

  _disposeGroup(group) {
    if (!group) return;
    this.rootGroup.remove(group);
    group.traverse((obj) => {
      if (obj.userData && typeof obj.userData.disposeSign === 'function') {
        obj.userData.disposeSign();
      }
      if (obj.isMesh || obj.isInstancedMesh) {
        if (obj.userData && obj.userData.ownGeo && obj.geometry) {
          obj.geometry.dispose();
        }
        if (obj.userData && obj.userData.ownMat && obj.material) {
          obj.material.dispose();
        }
      }
    });
  }

  /** 通過済み後方セグメントを破棄（メモリ・DrawCall節約） */
  pruneBehind(keepFromIndex) {
    for (let i = 0; i < keepFromIndex; i++) {
      const seg = this.activeSegments[i];
      if (seg && !seg.disposed) {
        this._disposeGroup(seg.group);
        seg.group = null;
        seg.disposed = true;
      }
    }
  }

  // =========================================================================
  // タイトル背景用の無限デモコース
  // =========================================================================
  initDemoTrack() {
    this.clearAll();
    this._demoCursor = {
      pos: new THREE.Vector3(0, 0, 0),
      yaw: 0
    };
    this._demoIndex = 0;
    for (let i = 0; i < 4; i++) {
      this._appendDemoChunk();
    }
  }

  _appendDemoChunk() {
    const startPos = this._demoCursor.pos.clone();
    const yaw0 = this._demoCursor.yaw;
    const turn = Math.sin(this._demoIndex * 1.15) * 0.32;
    const yaw1 = yaw0 + turn;
    const dy = Math.cos(this._demoIndex * 0.9) * 1.8;

    const d0 = dirFromAngles(yaw0, 0);
    const d1 = dirFromAngles(yaw1, 0);
    const midDir = dirFromAngles((yaw0 + yaw1) * 0.5, 0);

    const endPos = startPos
      .clone()
      .addScaledVector(midDir, 38)
      .add(new THREE.Vector3(0, dy, 0));

    const path = new HermitePath([
      { pos: startPos, dir: d0, roll: 0 },
      { pos: endPos, dir: d1, roll: -turn * 0.42 }
    ]);

    const group = new THREE.Group();
    this._buildTrackMesh(group, path, { trestle: false });
    const caveFrames = path.sampleFrames(2.6);
    const cave = this.stages.createCaveTube(caveFrames, {
      radiusX: 6.0,
      radiusY: 5.2,
      seedOffset: this._demoIndex * 19
    });
    if (cave) group.add(cave);
    this.stages.populateTorches(group, caveFrames, 4, 4.4);

    this.rootGroup.add(group);
    this.demoSegments.push({ path, group });

    this._demoCursor.pos.copy(endPos);
    this._demoCursor.yaw = yaw1;
    this._demoIndex++;
  }

  advanceDemo(dt, speed = 8.5) {
    if (this.demoSegments.length === 0) this.initDemoTrack();
    this._demoS = (this._demoS || 0) + speed * dt;
    let first = this.demoSegments[0];
    while (first && this._demoS >= first.path.totalLength) {
      this._demoS -= first.path.totalLength;
      const old = this.demoSegments.shift();
      this._disposeGroup(old.group);
      this._appendDemoChunk();
      first = this.demoSegments[0];
    }
    return first.path.getFrameAtDistance(this._demoS);
  }

  // =========================================================================
  // 本編コース生成（スタート下り坂 → 問題分岐 → 結果接続 → ゴール）
  // =========================================================================

  /**
   * スタート下り坂セグメントを生成して先頭に追加
   * 門が開き，選んだステージの絶景の中へ急勾配(-21m)を一気に駆け下りる導入コース
   */
  createStartSegment(themeId = 'lava_cave') {
    this.clearAll();
    const theme = STAGE_THEMES[themeId] || STAGE_THEMES.lava_cave;
    const wallMode = theme.wallMode || 'cave';
    const wallMat = this.stages.getWallMaterialForTheme(theme.id);

    const p0 = new THREE.Vector3(0, 22, 0);
    const pGate = new THREE.Vector3(0, 21.6, -10);
    const pDropMid = new THREE.Vector3(4.5, 9.5, -42);
    const pBottom = new THREE.Vector3(0, 0, -76);

    const path = new HermitePath([
      { pos: p0, dir: dirFromAngles(0, -0.03), roll: 0 },
      { pos: pGate, dir: dirFromAngles(-0.05, -0.18), roll: 0.04 },
      { pos: pDropMid, dir: dirFromAngles(-0.14, -0.44), roll: 0.16 },
      { pos: pBottom, dir: dirFromAngles(0, 0), roll: 0 }
    ]);

    const group = new THREE.Group();
    this._buildTrackMesh(group, path, { trestle: theme.id !== 'space_galaxy' });

    const frames = path.sampleFrames(2.4);
    if (wallMode === 'cave') {
      const upperCave = this.stages.createCaveTube(frames.slice(0, 10), {
        radiusX: 5.8,
        radiusY: 5.0,
        wallMaterial: wallMat,
        seedOffset: 3
      });
      if (upperCave) group.add(upperCave);

      const cavern = this.stages.createCaveTube(frames.slice(9), {
        radiusX: 13.5,
        radiusY: 11.5,
        floorY: -13.0,
        noiseAmp: 1.5,
        wallMaterial: wallMat,
        seedOffset: 27
      });
      if (cavern) group.add(cavern);

      if (theme.id === 'lava_cave') {
        const lava = this.stages.createLavaStream(pDropMid, 32, 68, -11.5, false);
        group.add(lava);
      } else if (theme.id === 'underground_lake') {
        const water = this.stages.createLavaStream(pDropMid, 32, 68, -11.5, true);
        group.add(water);
      }
      this.stages.decorateBiomeSegment(group, frames, theme.id, 4.5);
    } else if (wallMode === 'valley') {
      const valley = this.stages.createCaveTube(frames, {
        radiusX: 14.5,
        radiusY: 11.5,
        floorY: -14.0,
        openTop: true,
        wallMaterial: wallMat,
        seedOffset: 27
      });
      if (valley) group.add(valley);
      this.stages.decorateBiomeSegment(group, frames, theme.id, 4.8);
    } else {
      // 完全屋外（青空・雪山・桜千本鳥居・ジャングル・海上・未来都市・宇宙）
      this.stages.decorateBiomeSegment(group, frames, theme.id, 4.8);
    }

    // スタート門（s = 7.5m 地点）
    const gateFrame = path.getFrameAtDistance(7.5);
    const gate = this.stages.createStartGate(gateFrame);
    group.add(gate);

    this.rootGroup.add(group);

    const endFrame = path.getFrameAtDistance(path.totalLength);
    const seg = {
      type: 'START',
      themeId: theme.id,
      path,
      group,
      gate,
      endPos: endFrame.pos.clone(),
      endYaw: endFrame.yaw,
      disposed: false
    };
    this.activeSegments.push(seg);
    return seg;
  }

  /**
   * 問題分岐セグメントを生成（アプローチ + 完全対称の左右遮蔽トンネル分岐 + 3D看板 + 転てつ機）
   * ※ 結果部分（正解継続 or 断絶落下）はまだ作らず，選択確定後に死角の奥へ接続する！
   */
  createQuizForkSegment(
    fromPos,
    fromYaw,
    questionItem,
    correctSide,
    showRuby = true,
    qIndex = 0,
    totalQuestions = 5,
    selectedStageId = 'lava_cave'
  ) {
    const themeId = resolveStageThemeId(selectedStageId, qIndex, totalQuestions);
    const theme = STAGE_THEMES[themeId] || STAGE_THEMES.lava_cave;
    const wallMode = theme.wallMode || 'cave';
    const isOpenSky = Boolean(theme.openSky);
    const wallMat = this.stages.getWallMaterialForTheme(themeId);

    const group = new THREE.Group();

    // 1. アプローチ直線〜緩やかな整列パス（長さ約 27m）
    const d0 = dirFromAngles(fromYaw, 0);
    const approachEnd = fromPos.clone().addScaledVector(d0, 27);
    const approachPath = new HermitePath([
      { pos: fromPos.clone(), dir: d0, roll: 0 },
      { pos: approachEnd, dir: d0, roll: 0 }
    ]);

    this._buildTrackMesh(group, approachPath, { trestle: Boolean(theme.trestle) });
    const appFrames = approachPath.sampleFrames(2.5);
    if (wallMode !== 'none') {
      const hallEndFrame = {
        ...approachPath.getFrameAtDistance(approachPath.totalLength),
        pos: approachEnd.clone().addScaledVector(d0, 12.5)
      };
      const hallMidFrame = {
        ...approachPath.getFrameAtDistance(approachPath.totalLength),
        pos: approachEnd.clone().addScaledVector(d0, 6.2)
      };
      const cavernFrames = [...appFrames, hallMidFrame, hallEndFrame];
      const appCave = this._createWidenCave(
        cavernFrames,
        isOpenSky ? 11.5 : 6.6,
        isOpenSky ? 9.0 : 5.8,
        16.2,
        10.4,
        qIndex * 41 + 5,
        isOpenSky,
        wallMat
      );
      if (appCave) group.add(appCave);
    }
    this.stages.decorateBiomeSegment(group, appFrames.slice(0, -1), themeId, 4.7);

    // 分岐ホールの看板付近を明るく照らすスポットPointLight
    const hallLight = new THREE.PointLight(0xffb86b, 32, 34, 1.3);
    hallLight.position
      .copy(approachEnd)
      .addScaledVector(d0, 4.5)
      .add(new THREE.Vector3(0, 5.2, 0));
    group.add(hallLight);

    // 転てつ機（ポイント切替レバー＆トングレール）を分岐点に設置
    const forkFrame = approachPath.getFrameAtDistance(approachPath.totalLength);
    const switchObj = this._createPointSwitch(forkFrame);
    group.add(switchObj);

    // 2. 完全鏡像対称の左右ブランチ遮蔽パス（各長さ約 44m）
    // 分岐直後にアーチ門と大型看板をくぐり，その奥から暗い遮蔽トンネル＆急カーブへ入る
    const branches = {};
    for (const side of ['left', 'right']) {
      const sign = side === 'left' ? 1 : -1; // yaw > 0 が左旋回
      const yawMid = fromYaw + sign * 0.25;
      const yawEnd = fromYaw + sign * 0.70;

      const dMid = dirFromAngles(yawMid, 0);
      const dEnd = dirFromAngles(yawEnd, 0);

      const pMid = forkFrame.pos
        .clone()
        .addScaledVector(d0, 14.0)
        .addScaledVector(forkFrame.right, -sign * 3.65);

      const pEnd = pMid
        .clone()
        .addScaledVector(dirFromAngles(fromYaw + sign * 0.48, 0), 29.0);

      // 左カーブ（sign=+1）は左傾き（roll < 0），右カーブ（sign=-1）は右傾き（roll > 0）
      const bPath = new HermitePath([
        { pos: forkFrame.pos.clone(), dir: d0, roll: 0 },
        { pos: pMid, dir: dMid, roll: -sign * 0.14 },
        { pos: pEnd, dir: dEnd, roll: -sign * 0.22 }
      ]);

      this._buildTrackMesh(group, bPath, { trestle: false });

      // 看板(b=9.2m)より奥（b ≈ 12.5m 以降）から暗い遮蔽トンネルを開始し，看板とのポリゴン干渉を完全に防ぐ
      const bFrames = bPath.sampleFrames(2.1);
      const tunnelFrames = bFrames.slice(6);
      const darkTunnel = this.stages.createCaveTube(tunnelFrames, {
        radiusX: 3.35,
        radiusY: 3.65,
        floorY: -1.1,
        noiseAmp: 0.32,
        darkTunnel: true,
        seedOffset: 99 // 左右まったく同じシードで完全対称形状にする！
      });
      if (darkTunnel) group.add(darkTunnel);

      // 木組みアーチ門はトンネル入口(b=11.0m, 高さ3.4m)に設置し，大型3D看板はその手前(b=8.6m, 高さ4.55m)に掲げて手前の遮蔽物をゼロにする！
      const archFrame = bPath.getFrameAtDistance(11.0);
      const arch = this.stages.createTimberArch(archFrame, 4.6, 3.45);
      group.add(arch);

      const signAnchorFrame = bPath.getFrameAtDistance(8.6);
      const optionText =
        side === correctSide ? questionItem.correct : questionItem.wrong;
      const signMesh = this.signboards.createSignboard(optionText, side, showRuby);

      // 看板はアプローチ方向（プレイヤー側）に少し正対させて読みやすくする（左右対称角度）
      const signBack = dirFromAngles(fromYaw + sign * 0.06, 0).negate();
      const signRight = new THREE.Vector3().crossVectors(
        dirFromAngles(fromYaw + sign * 0.06, 0),
        WORLD_UP
      ).normalize();
      const signUp = new THREE.Vector3().crossVectors(signRight, dirFromAngles(fromYaw + sign * 0.06, 0)).normalize();
      const signBasis = new THREE.Matrix4().makeBasis(signRight, signUp, signBack);

      signMesh.position
        .copy(signAnchorFrame.pos)
        .addScaledVector(forkFrame.right, -sign * 1.35)
        .addScaledVector(WORLD_UP, 4.45);
      signMesh.quaternion.setFromRotationMatrix(signBasis);
      group.add(signMesh);

      const branchEnd = bPath.getFrameAtDistance(bPath.totalLength);
      branches[side] = {
        path: bPath,
        endPos: branchEnd.pos.clone(),
        endYaw: branchEnd.yaw,
        signMesh
      };
    }

    // 分岐の中央奥（看板より後ろの左右トンネルの間）を塞ぐスリムな岩柱
    const dividerGeo = new THREE.DodecahedronGeometry(3.2, 1);
    dividerGeo.scale(0.58, 1.7, 1.5);
    const divider = new THREE.Mesh(dividerGeo, wallMat);
    divider.position
      .copy(forkFrame.pos)
      .addScaledVector(d0, 17.5)
      .add(new THREE.Vector3(0, 1.5, 0));
    divider.userData.ownGeo = true;
    group.add(divider);

    this.rootGroup.add(group);

    const seg = {
      type: 'QUIZ_FORK',
      qIndex,
      themeId,
      questionItem,
      correctSide,
      chosenSide: null,
      approachPath,
      branches,
      switchObj,
      outcome: null,
      group,
      disposed: false
    };
    this.activeSegments.push(seg);
    return seg;
  }

  /**
   * プレイヤーが左右を選択した後に呼び出す。
   * まだ遮蔽トンネルの向こう側（完全な死角）にあるブランチ終端へ結果区間を接続する！
   * @param {object} options { feintType: 'dip'|'hop'|null, isPenultimateBigDrop: boolean }
   */
  attachOutcomeSegment(quizSeg, chosenSide, isCorrect, options = {}) {
    if (quizSeg.outcome) return quizSeg.outcome;

    const { feintType = null, isPenultimateBigDrop = false } = options;

    quizSeg.chosenSide = chosenSide;
    if (quizSeg.switchObj && quizSeg.switchObj.userData.setSide) {
      quizSeg.switchObj.userData.setSide(chosenSide);
    }

    const branch = quizSeg.branches[chosenSide];
    const startPos = branch.endPos.clone();
    const startYaw = branch.endYaw;
    const sign = chosenSide === 'left' ? 1 : -1;

    const outcomeGroup = new THREE.Group();

    // -----------------------------------------------------------------------
    // 特別演出：最後から2問目の「大落下（地底湖ダイブ）」
    // 正解なら眼下に下段レールが続いていて着地成功，不正解なら下段レールがなく奈落へ！
    // -----------------------------------------------------------------------
    if (isPenultimateBigDrop) {
      const d0 = dirFromAngles(startYaw, 0);
      const cliffPos = startPos.clone().addScaledVector(d0, 10.5);

      const upperPath = new HermitePath([
        { pos: startPos, dir: d0, roll: -sign * 0.08 },
        { pos: cliffPos, dir: d0, roll: 0 }
      ]);

      this._buildTrackMesh(outcomeGroup, upperPath, {
        trestle: false,
        brokenEnd: true
      });

      const dropDuration = 1.05;
      const horizSpeed = 16.5;
      const upInit = 1.8;
      const gravity = 26.0;

      const landHoriz = horizSpeed * dropDuration; // 17.325m
      const landDy = upInit * dropDuration - 0.5 * gravity * dropDuration * dropDuration; // -12.44m
      const landPos = cliffPos
        .clone()
        .addScaledVector(d0, landHoriz)
        .add(new THREE.Vector3(0, landDy, 0));

      const dropThemeId = quizSeg.themeId || 'lava_cave';
      const dropTheme = STAGE_THEMES[dropThemeId] || STAGE_THEMES.lava_cave;
      const dropWallMode = dropTheme.wallMode || 'cave';

      if (dropWallMode === 'cave') {
        // 洞窟系：巨大な地底湖ドーム空間を生成
        const cavernEndPos = cliffPos
          .clone()
          .addScaledVector(d0, 44)
          .add(new THREE.Vector3(0, -16, 0));
        const domeFrames = [
          upperPath.getFrameAtDistance(0),
          upperPath.getFrameAtDistance(10.5),
          { ...upperPath.getFrameAtDistance(10.5), pos: landPos.clone().add(new THREE.Vector3(0, 6, 0)) },
          { ...upperPath.getFrameAtDistance(10.5), pos: cavernEndPos.clone().add(new THREE.Vector3(0, 4, 0)) }
        ];
        const dropCavern = this.stages.createCaveTube(domeFrames, {
          radiusX: 16.5,
          radiusY: 18.0,
          floorY: isCorrect ? -10.5 : -42.0,
          openBottom: !isCorrect,
          wallMaterial: this.stages.getWallMaterialForTheme(dropThemeId),
          seedOffset: 151
        });
        if (dropCavern) outcomeGroup.add(dropCavern);
      }

      // エメラルドブルーに光る地底湖の水面とライト
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x0e7c9e,
        emissive: 0x0a4f6e,
        emissiveIntensity: 0.9,
        roughness: 0.22,
        metalness: 0.3,
        flatShading: true
      });
      const waterGeo = new THREE.PlaneGeometry(25, 32, 5, 6);
      waterGeo.rotateX(-Math.PI / 2);
      const waterY = isCorrect ? -17.4 : -30.0;
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position
        .copy(cliffPos)
        .addScaledVector(d0, 18)
        .add(new THREE.Vector3(0, waterY, 0));
      waterMesh.rotation.y = startYaw;
      waterMesh.userData.ownGeo = true;
      waterMesh.userData.ownMat = true;
      outcomeGroup.add(waterMesh);

      // 左右の岩壁から地底湖へ豪快に流れ落ちる2本の大滝と滝つぼの水煙リング
      const fallRight = new THREE.Vector3().crossVectors(d0, WORLD_UP).normalize();
      const waterfallMat = new THREE.MeshStandardMaterial({
        color: 0xb8f3ff,
        emissive: 0x3ac6f0,
        emissiveIntensity: 1.0,
        roughness: 0.25,
        transparent: true,
        opacity: 0.82,
        flatShading: true
      });
      for (const side of [-1, 1]) {
        const wfGeo = new THREE.CylinderGeometry(1.4, 2.3, 30, 7);
        const wf = new THREE.Mesh(wfGeo, waterfallMat);
        wf.position
          .copy(cliffPos)
          .addScaledVector(d0, 20)
          .addScaledVector(fallRight, side * 9.5)
          .add(new THREE.Vector3(0, waterY + 14.5, 0));
        wf.userData.ownGeo = true;
        wf.userData.ownMat = side === 1;
        outcomeGroup.add(wf);

        const foamGeo = new THREE.TorusGeometry(2.6, 0.55, 6, 10);
        foamGeo.rotateX(Math.PI / 2);
        const foam = new THREE.Mesh(foamGeo, waterfallMat);
        foam.position
          .copy(cliffPos)
          .addScaledVector(d0, 20)
          .addScaledVector(fallRight, side * 9.5)
          .add(new THREE.Vector3(0, waterY + 0.35, 0));
        foam.userData.ownGeo = true;
        outcomeGroup.add(foam);
      }

      const lakeLight = new THREE.PointLight(0x3be8ff, 70, 56, 1.25);
      lakeLight.position.copy(landPos).add(new THREE.Vector3(0, 3.5, 0));
      outcomeGroup.add(lakeLight);

      let lowerPath = null;
      let endPos = landPos.clone();
      let endYaw = startYaw;

      if (isCorrect) {
        const recoverYaw = startYaw - sign * 0.38;
        const dLand = dirFromAngles(startYaw, -0.34);
        const dEnd = dirFromAngles(recoverYaw, 0);
        const lowerEndPos = landPos
          .clone()
          .addScaledVector(dirFromAngles((startYaw + recoverYaw) * 0.5, 0), 28)
          .add(new THREE.Vector3(0, -3.5, 0));

        lowerPath = new HermitePath([
          { pos: landPos, dir: dLand, roll: 0 },
          { pos: lowerEndPos, dir: dEnd, roll: 0 }
        ]);

        this._buildTrackMesh(outcomeGroup, lowerPath, { trestle: dropThemeId !== 'space_galaxy' });
        const lFrames = lowerPath.sampleFrames(2.5);
        if (dropWallMode === 'cave') {
          this.stages.populateTorches(outcomeGroup, lFrames, 3, 5.4);
        } else {
          this.stages.decorateBiomeSegment(outcomeGroup, lFrames, dropThemeId, 5.2);
        }

        const ef = lowerPath.getFrameAtDistance(lowerPath.totalLength);
        endPos = ef.pos.clone();
        endYaw = ef.yaw;
      }

      this.rootGroup.add(outcomeGroup);

      const outcome = {
        type: 'OUTCOME_BIG_DROP',
        isCorrect,
        isBigDrop: true,
        path: upperPath,
        upperPath,
        lowerPath,
        dropParams: {
          cliffPos: cliffPos.clone(),
          dir: d0.clone(),
          yaw: startYaw,
          dropDuration,
          horizSpeed,
          upInit,
          gravity,
          landPos: landPos.clone()
        },
        group: outcomeGroup,
        endPos,
        endYaw,
        disposed: false
      };
      quizSeg.outcome = outcome;
      this.activeSegments.push(outcome);
      return outcome;
    }

    if (isCorrect) {
      // 通常正解（前半フェイント時は途中でレールがガクッと沈む／跳ね上がる波形を入れる！）
      const recoverYaw = startYaw - sign * 0.45;
      const d0 = dirFromAngles(startYaw, 0);
      const d1 = dirFromAngles(recoverYaw, 0);
      const midYaw = (startYaw + recoverYaw) * 0.5;
      const midD = dirFromAngles(midYaw, -0.04);
      const endPos = startPos.clone().addScaledVector(midD, 38);

      let waypoints;
      if (feintType === 'dip' || feintType === 'hop') {
        const p1 = startPos
          .clone()
          .addScaledVector(d0, 9.5)
          .add(new THREE.Vector3(0, feintType === 'hop' ? 1.15 : -2.05, 0));
        const p2 = startPos
          .clone()
          .addScaledVector(midD, 19.5)
          .add(new THREE.Vector3(0, feintType === 'hop' ? -1.45 : -0.35, 0));
        waypoints = [
          { pos: startPos, dir: d0, roll: -sign * 0.16 },
          {
            pos: p1,
            dir: dirFromAngles(startYaw - sign * 0.12, feintType === 'hop' ? -0.18 : 0.08),
            roll: sign * 0.14
          },
          {
            pos: p2,
            dir: dirFromAngles(midYaw, 0.08),
            roll: -sign * 0.1
          },
          { pos: endPos, dir: d1, roll: 0 }
        ];
      } else {
        waypoints = [
          { pos: startPos, dir: d0, roll: -sign * 0.16 },
          { pos: endPos, dir: d1, roll: 0 }
        ];
      }

      const path = new HermitePath(waypoints);

      const themeId = quizSeg.themeId || 'lava_cave';
      const theme = STAGE_THEMES[themeId] || STAGE_THEMES.lava_cave;
      const wallMode = theme.wallMode || 'cave';
      const isOpenSky = Boolean(theme.openSky);
      const wallMat = this.stages.getWallMaterialForTheme(themeId);

      this._buildTrackMesh(outcomeGroup, path, { trestle: themeId !== 'space_galaxy' });
      const frames = path.sampleFrames(2.4);
      if (wallMode !== 'none') {
        const cave = this.stages.createCaveTube(frames, {
          radiusX: isOpenSky ? 13.5 : 7.4,
          radiusY: isOpenSky ? 11.0 : 6.4,
          floorY: -9.5,
          openTop: isOpenSky,
          wallMaterial: wallMat,
          seedOffset: quizSeg.qIndex * 31 + 11
        });
        if (cave) outcomeGroup.add(cave);
      }
      this.stages.decorateBiomeSegment(outcomeGroup, frames, themeId, 5.2);

      if (themeId === 'underground_lake') {
        const lake = this.stages.createLavaStream(
          frames[Math.floor(frames.length / 2)].pos,
          28,
          44,
          -8.8,
          true
        );
        outcomeGroup.add(lake);
      } else if (themeId === 'lava_cave') {
        const lava = this.stages.createLavaStream(
          frames[Math.floor(frames.length / 2)].pos,
          28,
          44,
          -8.8,
          false
        );
        outcomeGroup.add(lava);
      }

      this.rootGroup.add(outcomeGroup);
      const endFrame = path.getFrameAtDistance(path.totalLength);

      const outcome = {
        type: 'OUTCOME_CORRECT',
        isCorrect: true,
        feintType,
        path,
        group: outcomeGroup,
        endPos: endFrame.pos.clone(),
        endYaw: endFrame.yaw,
        disposed: false
      };
      quizSeg.outcome = outcome;
      this.activeSegments.push(outcome);
      return outcome;
    } else {
      // 不正解：トンネルを抜けた直後（13.5m先）でレールと枕木がボロボロに折れて断絶し，眼下は深い奈落！
      const d0 = dirFromAngles(startYaw, 0);
      const endPos = startPos.clone().addScaledVector(d0, 13.5);

      const path = new HermitePath([
        { pos: startPos, dir: d0, roll: -sign * 0.08 },
        { pos: endPos, dir: d0, roll: 0 }
      ]);

      this._buildTrackMesh(outcomeGroup, path, {
        trestle: false,
        brokenEnd: true
      });

      const fallThemeId = quizSeg.themeId || 'lava_cave';
      const fallTheme = STAGE_THEMES[fallThemeId] || STAGE_THEMES.lava_cave;
      const fallWallMode = fallTheme.wallMode || 'cave';

      // 断崖の大空間（洞窟系は奈落ドーム＋溶岩，屋外系は壁なしの開放空間から落下！）
      const abyssPos = endPos.clone().addScaledVector(d0, 12);
      if (fallWallMode === 'cave') {
        const abyssFrames = [
          path.getFrameAtDistance(0),
          path.getFrameAtDistance(6.5),
          path.getFrameAtDistance(13.5),
          {
            ...path.getFrameAtDistance(13.5),
            pos: abyssPos
          },
          {
            ...path.getFrameAtDistance(13.5),
            pos: abyssPos.clone().addScaledVector(d0, 16)
          }
        ];
        const abyssCave = this.stages.createCaveTube(abyssFrames, {
          radiusX: 13.0,
          radiusY: 14.0,
          floorY: -45.0,
          openBottom: true,
          wallMaterial: this.stages.getWallMaterialForTheme(fallThemeId),
          seedOffset: 77
        });
        if (abyssCave) outcomeGroup.add(abyssCave);

        const deepLava = this.stages.createLavaStream(abyssPos, 32, 40, -28);
        outcomeGroup.add(deepLava);
      } else {
        const dropDecorFrames = path.sampleFrames(2.5);
        this.stages.decorateBiomeSegment(outcomeGroup, dropDecorFrames, fallThemeId, 5.2);
      }

      const abyssGlow = new THREE.PointLight(
        fallWallMode === 'cave' ? 0xff5a1f : fallTheme.rimColor,
        70,
        55,
        1.25
      );
      abyssGlow.position.copy(abyssPos).add(new THREE.Vector3(0, -10, 0));
      outcomeGroup.add(abyssGlow);

      this.rootGroup.add(outcomeGroup);
      const endFrame = path.getFrameAtDistance(path.totalLength);

      const outcome = {
        type: 'OUTCOME_FALL',
        isCorrect: false,
        path,
        group: outcomeGroup,
        endPos: endFrame.pos.clone(),
        endYaw: endFrame.yaw,
        disposed: false
      };
      quizSeg.outcome = outcome;
      this.activeSegments.push(outcome);
      return outcome;
    }
  }

  /**
   * 全問正解後の「宝の部屋」ゴールセグメントを生成
   */
  createGoalSegment(fromPos, fromYaw, themeId = 'ancient_temple') {
    const group = new THREE.Group();
    const d0 = dirFromAngles(fromYaw, 0);
    const endPos = fromPos.clone().addScaledVector(d0, 36);

    const path = new HermitePath([
      { pos: fromPos.clone(), dir: d0, roll: 0 },
      { pos: endPos, dir: d0, roll: 0 }
    ]);

    const theme = STAGE_THEMES[themeId] || STAGE_THEMES.ancient_temple;
    const wallMode = theme.wallMode || 'cave';

    this._buildTrackMesh(group, path, { trestle: Boolean(theme.trestle) });
    const appFrames = path.sampleFrames(2.4);
    if (wallMode !== 'none') {
      const tunnel = this.stages.createCaveTube(appFrames.slice(0, -4), {
        radiusX: wallMode === 'valley' ? 12.0 : 6.6,
        radiusY: wallMode === 'valley' ? 9.5 : 6.0,
        openTop: wallMode === 'valley',
        wallMaterial: this.stages.getWallMaterialForTheme(theme.id),
        seedOffset: 108
      });
      if (tunnel) group.add(tunnel);
    }
    this.stages.decorateBiomeSegment(group, appFrames.slice(0, -4), theme.id, 4.8);

    const endFrame = path.getFrameAtDistance(path.totalLength);
    const treasureRoom = this.stages.createTreasureRoom(endFrame);
    group.add(treasureRoom);

    this.rootGroup.add(group);

    const seg = {
      type: 'GOAL_ROOM',
      path,
      group,
      treasureRoom,
      endPos: endFrame.pos.clone(),
      endYaw: endFrame.yaw,
      disposed: false
    };
    this.activeSegments.push(seg);
    return seg;
  }

  // =========================================================================
  // 内部ジオメトリビルダー（レール結合メッシュ・枕木InstancedMesh・支柱・転てつ機）
  // =========================================================================

  _buildTrackMesh(group, path, options = {}) {
    const { trestle = false, brokenEnd = false } = options;

    // 1. 左右2本の鉄レールを1つのBufferGeometryとして押出生成（1 Draw Call）
    const railStep = 1.1;
    const frames = path.sampleFrames(railStep);
    const railGeo = this._extrudeDualRails(frames, brokenEnd);
    const railMesh = new THREE.Mesh(railGeo, this.railMat);
    railMesh.userData.ownGeo = true;
    group.add(railMesh);

    // 2. 木製枕木（InstancedMesh: 1 Draw Call）
    const sleeperSpacing = 0.78;
    const sleeperCount = Math.max(2, Math.floor(path.totalLength / sleeperSpacing));
    const sleepers = new THREE.InstancedMesh(this.sleeperGeo, this.sleeperMat, sleeperCount);
    const dummy = new THREE.Object3D();
    const basis = new THREE.Matrix4();
    const back = new THREE.Vector3();

    for (let i = 0; i < sleeperCount; i++) {
      const s = i * sleeperSpacing + 0.2;
      const f = path.getFrameAtDistance(s);
      back.copy(f.tangent).negate();
      basis.makeBasis(f.right, f.up, back);

      dummy.position.copy(f.pos).addScaledVector(f.up, 0.05);
      dummy.rotation.setFromRotationMatrix(basis);

      // 断絶レールの終端3本はガタガタに傾けて破損感を演出！
      if (brokenEnd && i >= sleeperCount - 4) {
        const k = i - (sleeperCount - 4) + 1;
        dummy.rotateY((k % 2 === 0 ? 1 : -1) * 0.22 * k);
        dummy.rotateZ((k % 2 === 0 ? -1 : 1) * 0.14 * k);
        dummy.position.addScaledVector(f.up, -0.06 * k);
      }

      dummy.updateMatrix();
      sleepers.setMatrixAt(i, dummy.matrix);
    }
    sleepers.instanceMatrix.needsUpdate = true;
    group.add(sleepers);

    // 3. 高架区間の木製支柱（InstancedMesh: 2 Draw Calls）
    if (trestle && path.totalLength >= 10) {
      const supportPositions = [];
      for (let s = 4.5; s < path.totalLength - 3.0; s += 5.5) {
        supportPositions.push(path.getFrameAtDistance(s));
      }
      if (supportPositions.length > 0) {
        const legs = new THREE.InstancedMesh(
          this.trestleLegGeo,
          this.stages.materials.woodTimber,
          supportPositions.length * 2
        );
        const beams = new THREE.InstancedMesh(
          this.trestleCrossGeo,
          this.stages.materials.woodTimber,
          supportPositions.length
        );

        supportPositions.forEach((f, idx) => {
          back.copy(f.tangent).negate();
          basis.makeBasis(f.right, f.up, back);

          for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
            const side = sideIdx === 0 ? -1 : 1;
            dummy.position
              .copy(f.pos)
              .addScaledVector(f.right, side * 0.88)
              .addScaledVector(WORLD_UP, -6.05);
            dummy.rotation.set(0, f.yaw, side * 0.08);
            dummy.updateMatrix();
            legs.setMatrixAt(idx * 2 + sideIdx, dummy.matrix);
          }

          dummy.position.copy(f.pos).addScaledVector(WORLD_UP, -2.4);
          dummy.rotation.setFromRotationMatrix(basis);
          dummy.updateMatrix();
          beams.setMatrixAt(idx, dummy.matrix);
        });

        legs.instanceMatrix.needsUpdate = true;
        beams.instanceMatrix.needsUpdate = true;
        group.add(legs, beams);
      }
    }
  }

  _extrudeDualRails(frames, brokenEnd = false) {
    const positions = [];
    const indices = [];
    const gaugeHalf = 0.58;
    const hw = 0.055; // レール半幅
    const yBot = 0.11;
    const yTop = 0.24;

    // 1本のレールあたり断面4頂点: 左下(0), 左上(1), 右上(2), 右下(3)
    const profile = [
      [-hw, yBot],
      [-hw, yTop],
      [hw, yTop],
      [hw, yBot]
    ];

    for (const railSign of [-1, 1]) {
      const baseVertexOffset = positions.length / 3;
      const ringCount = frames.length;

      for (let i = 0; i < ringCount; i++) {
        const f = frames[i];
        // brokenEnd時は左右レールの端がわずかに曲がって折れている演出
        let bendX = 0;
        let bendY = 0;
        if (brokenEnd && i === ringCount - 1) {
          bendX = railSign * 0.18;
          bendY = -0.22;
        }
        const cx = railSign * gaugeHalf + bendX;

        for (let p = 0; p < 4; p++) {
          const lx = cx + profile[p][0];
          const ly = profile[p][1] + bendY;
          positions.push(
            f.pos.x + f.right.x * lx + f.up.x * ly,
            f.pos.y + f.right.y * lx + f.up.y * ly,
            f.pos.z + f.right.z * lx + f.up.z * ly
          );
        }
      }

      for (let i = 0; i < ringCount - 1; i++) {
        const r0 = baseVertexOffset + i * 4;
        const r1 = baseVertexOffset + (i + 1) * 4;
        // 左側面 (0-1), 上面 (1-2), 右側面 (2-3) の3面を張る
        for (const [p0, p1] of [
          [0, 1],
          [1, 2],
          [2, 3]
        ]) {
          const a = r0 + p0;
          const b = r1 + p0;
          const c = r1 + p1;
          const d = r0 + p1;
          indices.push(a, b, c);
          indices.push(a, c, d);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  _createWidenCave(
    frames,
    rx0,
    ry0,
    rx1,
    ry1,
    seedOffset,
    openTop = false,
    wallMaterial = null
  ) {
    const ringCount = frames.length;
    if (ringCount < 2) return null;
    const radialSegments = 10;
    const ptsPerRing = radialSegments + 1;
    const positions = [];
    const indices = [];

    for (let i = 0; i < ringCount; i++) {
      const f = frames[i];
      const alpha = i / (ringCount - 1);
      const rx = rx0 + (rx1 - rx0) * alpha;
      const ry = ry0 + (ry1 - ry0) * alpha;

      for (let j = 0; j < ptsPerRing; j++) {
        const t = openTop
          ? 0.82 * Math.PI + (j / radialSegments) * (1.36 * Math.PI)
          : (j / radialSegments) * Math.PI * 2;
        const hash = Math.sin((i + seedOffset) * 12.9898 + j * 78.233) * 43758.5453;
        const n = (hash - Math.floor(hash)) * 2 - 1;
        const lx = Math.cos(t) * (rx + n * 0.7);
        let ly = Math.sin(t) * (ry + n * 0.6) + (openTop ? 4.5 : 1.5);
        if (!openTop && ly < -1.5) ly = -1.5 + n * 0.15;

        positions.push(
          f.pos.x + f.right.x * lx + f.up.x * ly,
          f.pos.y + f.right.y * lx + f.up.y * ly,
          f.pos.z + f.right.z * lx + f.up.z * ly
        );
      }
    }

    for (let i = 0; i < ringCount - 1; i++) {
      const r0 = i * ptsPerRing;
      const r1 = (i + 1) * ptsPerRing;
      for (let j = 0; j < radialSegments; j++) {
        const a = r0 + j;
        const b = r1 + j;
        const c = r1 + j + 1;
        const d = r0 + j + 1;
        indices.push(a, d, c);
        indices.push(a, c, b);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, wallMaterial || this.stages.materials.caveWall);
    mesh.userData.ownGeo = true;
    return mesh;
  }

  /**
   * 転てつ機（可動トングレール＋脇のポイント切替レバー）
   */
  _createPointSwitch(forkFrame) {
    const sw = new THREE.Group();
    const back = forkFrame.tangent.clone().negate();
    const basis = new THREE.Matrix4().makeBasis(forkFrame.right, forkFrame.up, back);
    sw.position.copy(forkFrame.pos);
    sw.quaternion.setFromRotationMatrix(basis);

    // 可動トングレール2本（ピボットで左右にスッと動く）
    const tonguePivot = new THREE.Group();
    const tongueGeo = new THREE.BoxGeometry(0.08, 0.13, 4.2);
    const tLeft = new THREE.Mesh(tongueGeo, this.railMat);
    tLeft.position.set(-0.46, 0.18, -2.1);
    tLeft.userData.ownGeo = true;
    const tRight = new THREE.Mesh(tongueGeo, this.railMat);
    tRight.position.set(0.46, 0.18, -2.1);
    tonguePivot.add(tLeft, tRight);
    sw.add(tonguePivot);

    // 線路右脇のポイント転換機レバー
    const boxGeo = new THREE.BoxGeometry(0.48, 0.3, 0.48);
    const baseBox = new THREE.Mesh(boxGeo, this.stages.materials.ironDark);
    baseBox.position.set(1.55, 0.15, 0.4);
    baseBox.userData.ownGeo = true;
    sw.add(baseBox);

    const leverPivot = new THREE.Group();
    leverPivot.position.set(1.55, 0.28, 0.4);
    const stickGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.15, 6);
    const stick = new THREE.Mesh(stickGeo, this.railMat);
    stick.position.y = 0.55;
    stick.userData.ownGeo = true;
    const weightGeo = new THREE.SphereGeometry(0.18, 7, 6);
    const weight = new THREE.Mesh(weightGeo, this.leverRedMat);
    weight.position.y = 1.12;
    weight.userData.ownGeo = true;
    leverPivot.add(stick, weight);
    sw.add(leverPivot);

    sw.userData.setSide = (side) => {
      // 左選択時はトングレール先端が右寄せになって左分岐へ導き，レバーが左へ倒れる
      const dir = side === 'left' ? 1 : -1;
      tonguePivot.rotation.y = dir * 0.095;
      leverPivot.rotation.z = dir * 0.52;
    };

    return sw;
  }
}
