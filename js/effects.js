import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { STAGE_THEMES } from './stages.js';

/**
 * 演出エフェクト＆画質自動調整（Quality Manager）
 * - 車輪の火花（カーブ・選択・フェイント・着地）
 * - 走行砂ぼこり／水しぶき
 * - ステージ別環境浮遊パーティクル（火の粉・水晶の光粒・夕焼けの風塵・地底湖の蛍・神殿の金粉）
 * - 最終問題の崩れ落ちる岩（崩落演出）
 * - スピード集中線（2D Canvasオーバーレイ，「やさしい演出」時は抑制）
 * - Bloomポストプロセス（高画質のときだけ有効）
 * - FPS計測による画質自動調整（自動／高／中／低）
 */
export class EffectsManager {
  constructor(scene, renderer, camera) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;

    // Bloomポストプロセス（高画質時のみ使用）
    this.composer = null;
    this.bloomPass = null;
    this._initPostProcessing();

    // 火花パーティクルプール（InstancedMesh: 1 Draw Call）
    this.maxSparks = 80;
    const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.24);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc43d });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, this.maxSparks);
    this.sparkMesh.frustumCulled = false;
    this.scene.add(this.sparkMesh);
    this.sparks = Array.from({ length: this.maxSparks }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.4
    }));
    this._sparkCursor = 0;

    // 砂ぼこり・水しぶきプール（InstancedMesh: 1 Draw Call）
    this.maxDust = 48;
    const dustGeo = new THREE.DodecahedronGeometry(0.16, 0);
    this.dustMat = new THREE.MeshBasicMaterial({
      color: 0xcbb69d,
      transparent: true,
      opacity: 0.42
    });
    this.dustMesh = new THREE.InstancedMesh(dustGeo, this.dustMat, this.maxDust);
    this.dustMesh.frustumCulled = false;
    this.scene.add(this.dustMesh);
    this.dusts = Array.from({ length: this.maxDust }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.65,
      scale: 1
    }));
    this._dustCursor = 0;
    this._dustEmitAccum = 0;

    // ステージ別環境浮遊パーティクル（InstancedMesh: 1 Draw Call）
    this.ambientCount = 42;
    const ambGeo = new THREE.OctahedronGeometry(0.09, 0);
    this.ambientMat = new THREE.MeshBasicMaterial({
      color: 0xff8c2b,
      transparent: true,
      opacity: 0.78
    });
    this.ambientMesh = new THREE.InstancedMesh(ambGeo, this.ambientMat, this.ambientCount);
    this.ambientMesh.frustumCulled = false;
    this.scene.add(this.ambientMesh);
    this.ambientSeeds = Array.from({ length: this.ambientCount }, (_, i) => ({
      ox: ((i * 7.3) % 14) - 7.0,
      oy: ((i * 3.7) % 7) - 1.0,
      oz: -((i * 5.9) % 26) - 2.0,
      phase: i * 1.13,
      speed: 0.6 + (i % 5) * 0.25
    }));
    this._ambientTime = 0;

    // 最終問題の崩れ落ちる岩プール（InstancedMesh: 1 Draw Call）
    this.maxRocks = 20;
    const rockGeo = new THREE.DodecahedronGeometry(0.72, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x7c684c,
      roughness: 0.88,
      flatShading: true
    });
    this.rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, this.maxRocks);
    this.rockMesh.frustumCulled = false;
    this.scene.add(this.rockMesh);
    this.rocks = Array.from({ length: this.maxRocks }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Vector3(),
      scale: 1,
      life: 0
    }));
    this._rockCursor = 0;
    this._rockSpawnTimer = 0;

    this._dummy = new THREE.Object3D();
    this._hideAllInstances();

    // スピード集中線2Dキャンバス
    this.speedCanvas = document.getElementById('speedline-canvas');
    this.speedCtx = this.speedCanvas ? this.speedCanvas.getContext('2d') : null;
    this._speedLineSeed = 0;

    // 画質管理
    this.qualitySetting = 'auto'; // 'auto' | 'high' | 'medium' | 'low'
    this.effectiveTier = 'high';
    this._autoWarmup = 0;
    this._autoSampleTime = 0;
    this._autoSampleFrames = 0;
    this._autoDecided = false;
  }

  _initPostProcessing() {
    if (!this.camera) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    // 発光マテリアル（溶岩・水晶・たいまつ・宝の輝き）だけを上品にふんわり光らせる閾値設定
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.55, 0.86);
    this.composer.addPass(this.bloomPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);
  }

  _hideAllInstances() {
    this._dummy.position.set(0, -9999, 0);
    this._dummy.scale.set(0.001, 0.001, 0.001);
    this._dummy.updateMatrix();
    for (let i = 0; i < this.maxSparks; i++) this.sparkMesh.setMatrixAt(i, this._dummy.matrix);
    for (let i = 0; i < this.maxDust; i++) this.dustMesh.setMatrixAt(i, this._dummy.matrix);
    for (let i = 0; i < this.maxRocks; i++) this.rockMesh.setMatrixAt(i, this._dummy.matrix);
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.dustMesh.instanceMatrix.needsUpdate = true;
    this.rockMesh.instanceMatrix.needsUpdate = true;
  }

  onResize(width, height) {
    if (this.speedCanvas) {
      this.speedCanvas.width = Math.floor(width * 0.65);
      this.speedCanvas.height = Math.floor(height * 0.65);
    }
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(width, height);
    }
  }

  setThemeParticles(themeId) {
    const t = STAGE_THEMES[themeId] || STAGE_THEMES.lava_cave;
    this.ambientMat.color.setHex(t.particleHex);
  }

  setQualitySetting(setting) {
    this.qualitySetting = setting;
    if (setting === 'auto') {
      this._autoWarmup = 0;
      this._autoSampleTime = 0;
      this._autoSampleFrames = 0;
      this._autoDecided = false;
      this.applyQualityTier('high');
    } else {
      this._autoDecided = true;
      this.applyQualityTier(setting);
    }
  }

  applyQualityTier(tier) {
    this.effectiveTier = tier;
    const dpr = window.devicePixelRatio || 1;
    let targetPR = 1.0;
    if (tier === 'high') {
      targetPR = Math.min(dpr, 1.75);
      if (this.camera) this.camera.far = 195;
    } else if (tier === 'medium') {
      targetPR = Math.min(dpr, 1.35);
      if (this.camera) this.camera.far = 165;
    } else {
      targetPR = 1.0;
      if (this.camera) this.camera.far = 135;
    }
    if (this.camera) this.camera.updateProjectionMatrix();

    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(targetPR);
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(targetPR);
      this.composer.setSize(w, h);
    }
    this.ambientMesh.visible = tier !== 'low';
  }

  /**
   * 高画質（かつやさしい演出OFF）のときのみ Bloom 付きの composer で描画する
   */
  renderScene(gentleMode = false) {
    if (this.composer && this.effectiveTier === 'high' && !gentleMode) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  emitWheelSparks(cart, count = 12, burst = 1.0) {
    if (this.effectiveTier === 'low') count = Math.ceil(count * 0.5);
    cart.root.updateMatrixWorld(true);
    const localWheelOffsets = [
      new THREE.Vector3(-0.72, 0.56, -0.96),
      new THREE.Vector3(0.72, 0.56, -0.96)
    ];

    for (let i = 0; i < count; i++) {
      const sp = this.sparks[this._sparkCursor];
      this._sparkCursor = (this._sparkCursor + 1) % this.maxSparks;

      const sideSign = i % 2 === 0 ? -1 : 1;
      const base = localWheelOffsets[i % 2].clone();
      cart.root.localToWorld(base);
      sp.pos.copy(base);

      const spreadX = (sideSign * (1.2 + Math.random() * 2.4) + (Math.random() - 0.5)) * burst;
      const upY = (2.2 + Math.random() * 3.8) * burst;
      const backZ = 1.2 + Math.random() * 3.8;
      const localVel = new THREE.Vector3(spreadX, upY, backZ);
      localVel.applyQuaternion(cart.root.quaternion);

      sp.vel.copy(localVel);
      sp.life = 0;
      sp.maxLife = 0.25 + Math.random() * 0.26;
      sp.active = true;
    }
  }

  emitSplashBurst(worldPos, isWater = false, count = 20) {
    this.dustMat.color.setHex(isWater ? 0x7be8ff : 0xcbb69d);
    for (let i = 0; i < count; i++) {
      const d = this.dusts[this._dustCursor];
      this._dustCursor = (this._dustCursor + 1) % this.maxDust;
      d.pos
        .copy(worldPos)
        .add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.2, (Math.random() - 0.5) * 1.4));
      d.vel.set(
        (Math.random() - 0.5) * 6.5,
        2.5 + Math.random() * 5.0,
        (Math.random() - 0.5) * 6.5
      );
      d.life = 0;
      d.maxLife = 0.45 + Math.random() * 0.35;
      d.scale = 1.1 + Math.random() * 1.1;
      d.active = true;
    }
  }

  spawnFallingRockNear(cart) {
    for (let k = 0; k < 2; k++) {
      const r = this.rocks[this._rockCursor];
      this._rockCursor = (this._rockCursor + 1) % this.maxRocks;

      cart.root.updateMatrixWorld(true);
      const side = k === 0 ? -1 : 1;
      const offset = new THREE.Vector3(
        side * (1.85 + Math.random() * 2.1),
        6.8 + Math.random() * 3.2,
        -(9 + Math.random() * 14)
      );
      cart.root.localToWorld(offset);

      r.pos.copy(offset);
      r.vel.set(
        (Math.random() - 0.5) * 1.8,
        -5.5 - Math.random() * 4.0,
        (Math.random() - 0.5) * 1.8
      );
      r.rot.set(2 + Math.random() * 4, 2 + Math.random() * 4, 2 + Math.random() * 4);
      r.scale = 0.95 + Math.random() * 0.95;
      r.life = 0;
      r.active = true;
    }
  }

  update(
    dt,
    cart,
    { gentleMode = false, isFinalClimax = false, inBigDrop = false, onRockFall = null } = {}
  ) {
    const safeDt = Math.min(0.05, dt);

    // 1. 画質自動調整（1.5秒ウォームアップ後，3秒ウィンドウのヒステリシス制御で1段階ずつ最適ティアに調整）
    if (this.qualitySetting === 'auto') {
      this._autoWarmup = (this._autoWarmup || 0) + safeDt;
      if (this._autoWarmup >= 1.5 && dt < 0.049) {
        this._autoSampleTime += safeDt;
        this._autoSampleFrames++;
        if (this._autoSampleTime >= 3.0) {
          const avgFps = this._autoSampleFrames / this._autoSampleTime;
          this._autoSampleTime = 0;
          this._autoSampleFrames = 0;

          if (avgFps < 28) {
            if (this.effectiveTier === 'high') this.applyQualityTier('medium');
            else if (this.effectiveTier === 'medium') this.applyQualityTier('low');
          } else if (avgFps < 42 && this.effectiveTier === 'high') {
            this.applyQualityTier('medium');
          } else if (avgFps >= 55) {
            if (this.effectiveTier === 'low') this.applyQualityTier('medium');
            else if (this.effectiveTier === 'medium') this.applyQualityTier('high');
          }
        }
      }
    }

    // 2. 環境浮遊パーティクル更新（カメラ周辺を優しく漂う）
    if (this.ambientMesh.visible && this.camera) {
      this._ambientTime += safeDt;
      for (let i = 0; i < this.ambientCount; i++) {
        const s = this.ambientSeeds[i];
        const t = this._ambientTime * s.speed + s.phase;
        const localP = new THREE.Vector3(
          s.ox + Math.sin(t) * 1.2,
          s.oy + ((t * 0.85) % 4.5) - 1.5,
          s.oz + Math.cos(t * 0.7) * 1.2
        );
        localP.applyMatrix4(this.camera.matrixWorld);
        this._dummy.position.copy(localP);
        this._dummy.rotation.set(t, t * 0.7, 0);
        this._dummy.scale.setScalar(0.75 + Math.sin(t * 1.5) * 0.25);
        this._dummy.updateMatrix();
        this.ambientMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this.ambientMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. 走行中の連続火花と砂ぼこり
    if (!cart.isFreeFalling && cart.speed > 10) {
      if (Math.abs(cart.extraRoll) > 0.06 || cart.speed > 19.5) {
        if (Math.random() < (gentleMode ? 0.25 : 0.65)) {
          this.emitWheelSparks(cart, 2, 0.75);
        }
      }

      this._dustEmitAccum += safeDt * cart.speed;
      if (this._dustEmitAccum > 1.8 && this.effectiveTier !== 'low') {
        this._dustEmitAccum = 0;
        this.dustMat.color.setHex(0xcbb69d);
        const d = this.dusts[this._dustCursor];
        this._dustCursor = (this._dustCursor + 1) % this.maxDust;
        const p = new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.18, 0.9);
        cart.root.localToWorld(p);
        d.pos.copy(p);
        d.vel.set((Math.random() - 0.5) * 1.2, 0.7 + Math.random() * 0.9, 0);
        d.life = 0;
        d.maxLife = 0.5;
        d.scale = 0.8 + Math.random() * 0.6;
        d.active = true;
      }
    }

    // 4. 最終問題の崩れ落ちる岩スポーン
    if (isFinalClimax && !gentleMode) {
      this._rockSpawnTimer += safeDt;
      if (this._rockSpawnTimer >= 0.48) {
        this._rockSpawnTimer = 0;
        this.spawnFallingRockNear(cart);
        if (onRockFall) onRockFall();
      }
    }

    // 5. 火花インスタンス行列更新
    let sparkDirty = false;
    for (let i = 0; i < this.maxSparks; i++) {
      const sp = this.sparks[i];
      if (!sp.active) continue;
      sparkDirty = true;
      sp.life += safeDt;
      if (sp.life >= sp.maxLife) {
        sp.active = false;
        this._dummy.position.set(0, -9999, 0);
        this._dummy.scale.setScalar(0.001);
        this._dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      sp.vel.y -= 16 * safeDt;
      sp.pos.addScaledVector(sp.vel, safeDt);
      const s = 1 - sp.life / sp.maxLife;
      this._dummy.position.copy(sp.pos);
      this._dummy.lookAt(sp.pos.clone().add(sp.vel));
      this._dummy.scale.set(s, s, s * 1.4);
      this._dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (sparkDirty) this.sparkMesh.instanceMatrix.needsUpdate = true;

    // 6. 砂ぼこり更新
    let dustDirty = false;
    for (let i = 0; i < this.maxDust; i++) {
      const d = this.dusts[i];
      if (!d.active) continue;
      dustDirty = true;
      d.life += safeDt;
      if (d.life >= d.maxLife) {
        d.active = false;
        this._dummy.position.set(0, -9999, 0);
        this._dummy.scale.setScalar(0.001);
        this._dummy.updateMatrix();
        this.dustMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      d.pos.addScaledVector(d.vel, safeDt);
      const ratio = d.life / d.maxLife;
      const sc = d.scale * (0.5 + ratio * 1.3) * (1 - ratio * 0.65);
      this._dummy.position.copy(d.pos);
      this._dummy.rotation.set(ratio * 2, ratio * 3, 0);
      this._dummy.scale.setScalar(Math.max(0.01, sc));
      this._dummy.updateMatrix();
      this.dustMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (dustDirty) this.dustMesh.instanceMatrix.needsUpdate = true;

    // 7. 落石更新
    let rockDirty = false;
    for (let i = 0; i < this.maxRocks; i++) {
      const r = this.rocks[i];
      if (!r.active) continue;
      rockDirty = true;
      r.life += safeDt;
      if (r.life >= 2.4) {
        r.active = false;
        this._dummy.position.set(0, -9999, 0);
        this._dummy.scale.setScalar(0.001);
        this._dummy.updateMatrix();
        this.rockMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      r.vel.y -= 18.5 * safeDt;
      r.pos.addScaledVector(r.vel, safeDt);
      this._dummy.position.copy(r.pos);
      this._dummy.rotation.set(r.rot.x * r.life, r.rot.y * r.life, r.rot.z * r.life);
      this._dummy.scale.setScalar(r.scale);
      this._dummy.updateMatrix();
      this.rockMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (rockDirty) this.rockMesh.instanceMatrix.needsUpdate = true;

    // 8. スピード集中線描画
    this._renderSpeedLines(safeDt, cart.speed, gentleMode, inBigDrop || cart.isFreeFalling);
  }

  _renderSpeedLines(dt, speed, gentleMode, falling) {
    if (!this.speedCtx || !this.speedCanvas) return;
    const ctx = this.speedCtx;
    const W = this.speedCanvas.width;
    const H = this.speedCanvas.height;
    ctx.clearRect(0, 0, W, H);

    if (gentleMode) return;
    const intensity = falling ? 0.85 : Math.max(0, Math.min(1, (speed - 17.0) / 8.5));
    if (intensity <= 0.04) return;

    this._speedLineSeed += dt * 30;
    const cx = W * 0.5;
    const cy = H * 0.48;
    const maxR = Math.hypot(cx, cy);
    const lineCount = Math.floor(18 + intensity * 26);

    ctx.save();
    ctx.strokeStyle = `rgba(255, 248, 220, ${(intensity * 0.34).toFixed(3)})`;
    ctx.lineWidth = 2.2;

    for (let i = 0; i < lineCount; i++) {
      const angle = ((i * 137.5 + Math.floor(this._speedLineSeed) * 29) % 360) * (Math.PI / 180);
      const innerR = maxR * (0.48 + ((i * 19) % 17) * 0.016);
      const outerR = maxR * 1.05;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
      ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
      ctx.stroke();
    }
    ctx.restore();
  }
}
