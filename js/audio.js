/**
 * Web Audio API シネマティック・オーケストラ音源合成エンジン（外部音源ファイル一切不使用）
 * - ステレオ・ホールリバーブ（生成インパルス応答 ConvolverNode）＋ マスタリングコンプレッサー
 * - 6パート編成のフル・アドベンチャーBGM（シンフォニックブラス・疾走ストリングス・重厚ベース・
 *   ティンパニ＆タム・マーチスネア＆シンバル・グロッケン）＋ 局面連動（通常／出題緊張／判定待ち／最終問題クライマックス）
 * - テレビの大型冒険クイズ番組級の迫力ある効果音一式（門開放・転てつ機・心臓鼓動カウントダウン・
 *   3層クレッシェンドドラムロール・豪華正解チャイム＆オーケストラヒット・大落下＆着地・
 *   コミカル落下・大勝利オーケストラファンファーレ）
 * - iPad Safari 対応（初回ユーザー操作で AudioContext 作成・resume）
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.lowShelf = null;
    this.highShelf = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.reverbSend = null;
    this.reverbNode = null;
    this.reverbReturn = null;

    this.volume = 0.85;
    this.muted = false;
    this.unlocked = false;

    // 共有バッファ（ピンクノイズ／ホワイトノイズ）
    this.pinkNoiseBuffer = null;
    this.whiteNoiseBuffer = null;

    // 連続音ノード（走行音・金属共鳴・風切り音）
    this.rollSource = null;
    this.rollFilter = null;
    this.rollGain = null;
    this.railRingFilter = null;
    this.railRingGain = null;
    this.windFilter = null;
    this.windGain = null;

    // ドラムロール＋緊張ライザー
    this._drumRollTimer = null;
    this._riserNodes = null;

    // BGMシーケンサー状態（16分音符解像度・64ステップ＝4小節展開）
    this.bgmPlaying = false;
    this.bgmBpm = 122;
    this.bgmMode = 'normal'; // 'normal' | 'quiz' | 'judge' | 'climax'
    this._bgmStep = 0;
    this._bgmBarCount = 0;
    this._bgmNextNoteTime = 0;
    this._bgmTimer = null;
  }

  /** ユーザー操作イベント内で呼び出して AudioContext を有効化する */
  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // マスタリング段：温かみのある低音＆きらびやかな高音 ＋ 音割れ防止コンプレッサー
      this.lowShelf = this.ctx.createBiquadFilter();
      this.lowShelf.type = 'lowshelf';
      this.lowShelf.frequency.value = 110;
      this.lowShelf.gain.value = 3.5;

      this.highShelf = this.ctx.createBiquadFilter();
      this.highShelf.type = 'highshelf';
      this.highShelf.frequency.value = 4800;
      this.highShelf.gain.value = 2.5;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 16;
      this.compressor.ratio.value = 4.5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();

      this.sfxGain.gain.value = 0.96;
      this.bgmGain.gain.value = 0.56;

      // ステレオ・コンサートホール／洞窟リバーブ（豪華さと奥行きの要）
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.34;
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this._createHallImpulseResponse(1.65, 2.8);
      this.reverbReturn = this.ctx.createGain();
      this.reverbReturn.gain.value = 0.52;

      const reverbFilter = this.ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 4200;

      // ドライ経路
      this.sfxGain.connect(this.lowShelf);
      this.bgmGain.connect(this.lowShelf);

      // リバーブセンド経路
      this.sfxGain.connect(this.reverbSend);
      this.bgmGain.connect(this.reverbSend);
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(reverbFilter);
      reverbFilter.connect(this.reverbReturn);
      this.reverbReturn.connect(this.lowShelf);

      // マスター出力
      this.lowShelf.connect(this.highShelf);
      this.highShelf.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this._applyVolume();
      this._createNoiseBuffers();
      this._setupContinuousLoops();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
    this._applyVolume();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._applyVolume();
  }

  _applyVolume() {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  /** 華やかなステレオ・ホールリバーブ用インパルス応答をリアルタイム生成 */
  _createHallImpulseResponse(durationSec, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = this.ctx.createBuffer(2, length, rate);
    const preDelay = Math.floor(rate * 0.018);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        if (i < preDelay) {
          data[i] = 0;
          continue;
        }
        const t = (i - preDelay) / (length - preDelay);
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // 初期反射（最初の60ms）をやや強調し，後半は柔らかく減衰
        lp = lp * 0.62 + white * 0.38;
        const earlyBoost = i < preDelay + rate * 0.055 ? 1.35 : 1.0;
        data[i] = lp * env * earlyBoost * 0.65;
      }
    }
    return impulse;
  }

  _createNoiseBuffers() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;

    // ピンクノイズ（走行音・風音・地響き向け）
    const pink = this.ctx.createBuffer(1, length, sampleRate);
    const pData = pink.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      pData[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.15));
    }
    this.pinkNoiseBuffer = pink;

    // ホワイトノイズ（シンバル・スネア・火花向け）
    const whiteBuf = this.ctx.createBuffer(1, length, sampleRate);
    const wData = whiteBuf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = whiteBuf;
  }

  _setupContinuousLoops() {
    if (!this.ctx || !this.pinkNoiseBuffer) return;

    // 1. トロッコ走行の重低音ゴロゴロ
    const rollSrc = this.ctx.createBufferSource();
    rollSrc.buffer = this.pinkNoiseBuffer;
    rollSrc.loop = true;

    this.rollFilter = this.ctx.createBiquadFilter();
    this.rollFilter.type = 'lowpass';
    this.rollFilter.frequency.value = 140;
    this.rollFilter.Q.value = 2.4;

    this.rollGain = this.ctx.createGain();
    this.rollGain.gain.value = 0;

    rollSrc.connect(this.rollFilter);
    this.rollFilter.connect(this.rollGain);
    this.rollGain.connect(this.sfxGain);
    rollSrc.start();
    this.rollSource = rollSrc;

    // 2. 鉄車輪×レールの金属転がり共鳴（リアルなトロッコ感）
    const railSrc = this.ctx.createBufferSource();
    railSrc.buffer = this.pinkNoiseBuffer;
    railSrc.loop = true;

    this.railRingFilter = this.ctx.createBiquadFilter();
    this.railRingFilter.type = 'bandpass';
    this.railRingFilter.frequency.value = 780;
    this.railRingFilter.Q.value = 5.0;

    this.railRingGain = this.ctx.createGain();
    this.railRingGain.gain.value = 0;

    railSrc.connect(this.railRingFilter);
    this.railRingFilter.connect(this.railRingGain);
    this.railRingGain.connect(this.sfxGain);
    railSrc.start();

    // 3. 風切り音（急降下・高速・落下時）
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.pinkNoiseBuffer;
    windSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 650;
    this.windFilter.Q.value = 1.6;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    windSrc.start();
  }

  /** ステレオパンナー安全生成（古い環境でもフォールバック） */
  _connectWithPan(node, target, pan = 0) {
    if (typeof this.ctx.createStereoPanner === 'function' && pan !== 0) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      panner.connect(target);
      return panner;
    }
    node.connect(target);
    return null;
  }

  /** 重要な効果音が鳴るとき一瞬BGMをわずかにダッキングして迫力を際立たせる */
  _duckBGM(depth = 0.42, holdSec = 0.25, releaseSec = 0.55) {
    if (!this.ctx || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    const base = this._getBgmTargetGain();
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now);
    this.bgmGain.gain.linearRampToValueAtTime(base * depth, now + 0.03);
    this.bgmGain.gain.setValueAtTime(base * depth, now + 0.03 + holdSec);
    this.bgmGain.gain.linearRampToValueAtTime(base, now + 0.03 + holdSec + releaseSec);
  }

  _getBgmTargetGain() {
    if (this.bgmMode === 'judge') return 0.24;
    if (this.bgmMode === 'quiz') return 0.46;
    if (this.bgmMode === 'climax') return 0.64;
    return 0.56;
  }

  // =========================================================================
  // 豪華オーケストラ楽器プリセット（合成シンセ）
  // =========================================================================

  /**
   * シンフォニック・ブラス（ホルン／トランペットセクション）
   * 複数デチューンSawtooth＋アタックでフィルターが開く金管エンベロープ
   */
  _playBrassNote(t, freq, dur, vol, dest, { brightness = 2800, pan = 0, attack = 0.028 } = {}) {
    const detunes = [-9, 0, 9];
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(Math.max(420, freq * 1.4), t);
    filter.frequency.exponentialRampToValueAtTime(Math.min(6200, brightness), t + attack + 0.06);
    filter.frequency.exponentialRampToValueAtTime(Math.max(680, brightness * 0.52), t + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + attack);
    env.gain.setValueAtTime(vol * 0.86, t + Math.max(attack + 0.02, dur * 0.72));
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.08);

    filter.connect(env);
    this._connectWithPan(env, dest, pan);

    for (const d of detunes) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.detune.setValueAtTime(d, t);
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + dur + 0.1);
    }
  }

  /**
   * 疾走ストリングス（弦楽アンサンブルの刻み／ロングトーン）
   */
  _playStringNote(t, freq, dur, vol, dest, { pan = 0, staccato = true } = {}) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(Math.min(3600, freq * 2.6), t);
    filter.Q.value = 0.85;

    const env = this.ctx.createGain();
    const atk = staccato ? 0.012 : 0.08;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + atk);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.05);

    filter.connect(env);
    this._connectWithPan(env, dest, pan);

    for (const d of [-12, 11]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.detune.setValueAtTime(d, t);
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + dur + 0.07);
    }
  }

  /**
   * 重厚オーケストラベース＆チューバ（サブSine＋低音Sawの2層）
   */
  _playBassNote(t, freq, dur, vol, dest) {
    // サブベース
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, t);
    subG.gain.setValueAtTime(0.0001, t);
    subG.gain.linearRampToValueAtTime(vol * 0.85, t + 0.015);
    subG.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.04);
    sub.connect(subG);
    subG.connect(dest);
    sub.start(t);
    sub.stop(t + dur + 0.06);

    // チューバ／コントラバス倍音
    const saw = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const sawG = this.ctx.createGain();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(freq, t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(720, freq * 5.2), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(180, freq * 2.2), t + dur);
    sawG.gain.setValueAtTime(0.0001, t);
    sawG.gain.linearRampToValueAtTime(vol * 0.45, t + 0.02);
    sawG.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.04);
    saw.connect(lp);
    lp.connect(sawG);
    sawG.connect(dest);
    saw.start(t);
    saw.stop(t + dur + 0.06);
  }

  /**
   * オーケストラ・ティンパニ（重厚な音程つき打撃）
   */
  _playTimpani(t, freq, vol, dest, dur = 0.55) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.42, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.055);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t + dur);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);

    // マレット打撃のパンチ音
    if (this.pinkNoiseBuffer) {
      const hit = this.ctx.createBufferSource();
      hit.buffer = this.pinkNoiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, t);
      const hg = this.ctx.createGain();
      hg.gain.setValueAtTime(vol * 0.55, t);
      hg.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      hit.connect(lp);
      lp.connect(hg);
      hg.connect(dest);
      hit.start(t, Math.random() * 0.8, 0.09);
    }
  }

  /**
   * マーチング・オーケストラスネア
   */
  _playSnare(t, vol, dest, accent = false) {
    if (!this.whiteNoiseBuffer) return;
    // スナッピー（響き線）
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(accent ? 2300 : 1850, t);
    bp.Q.value = 1.1;

    const g = this.ctx.createGain();
    const dur = accent ? 0.16 : 0.095;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 0.9, dur + 0.02);

    // 胴鳴り
    const body = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(accent ? 230 : 205, t);
    body.frequency.exponentialRampToValueAtTime(115, t + 0.06);
    bg.gain.setValueAtTime(vol * 0.6, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    body.connect(bg);
    bg.connect(dest);
    body.start(t);
    body.stop(t + 0.08);
  }

  /**
   * 豪華オーケストラ・クラッシュシンバル
   */
  _playCrashCymbal(t, vol, dest, dur = 1.35) {
    if (!this.whiteNoiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3400, t);

    const peak = this.ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.value = 7200;
    peak.gain.value = 5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(vol * 0.28, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    src.connect(hp);
    hp.connect(peak);
    peak.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 0.5, dur + 0.04);
  }

  /**
   * きらびやかなベル／グロッケン（正解・宝箱・ハープきらめき）
   */
  _playBellNote(t, freq, dur, vol, dest, pan = 0) {
    // 基音＋倍音（2.0倍＆3.0倍で透明感あるベル響き）
    for (const [mult, amp, dMult] of [
      [1, 1.0, 1.0],
      [2.0, 0.38, 0.58],
      [3.01, 0.16, 0.35]
    ]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * mult, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol * amp, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0006, t + dur * dMult);
      osc.connect(g);
      this._connectWithPan(g, dest, pan);
      osc.start(t);
      osc.stop(t + dur * dMult + 0.02);
    }
  }

  /**
   * 映画的オーケストラ・ヒット（ブラス和音＋ティンパニ＋シンバル）
   */
  _playOrchestraHit(t, chordFreqs, dur, vol, dest, { withCrash = true, bassFreq = null } = {}) {
    chordFreqs.forEach((f, idx) => {
      const pan = chordFreqs.length > 1 ? ((idx / (chordFreqs.length - 1)) * 2 - 1) * 0.55 : 0;
      this._playBrassNote(t, f, dur, vol / Math.sqrt(chordFreqs.length), dest, {
        brightness: 4200,
        pan,
        attack: 0.018
      });
    });
    const lowF = bassFreq || chordFreqs[0] / 2;
    this._playBassNote(t, lowF, dur, vol * 0.85, dest);
    this._playTimpani(t, lowF, vol * 0.9, dest, Math.min(0.75, dur + 0.2));
    if (withCrash) {
      this._playCrashCymbal(t, vol * 0.38, dest, Math.max(0.7, dur + 0.5));
    }
  }

  // =========================================================================
  // 走行音・環境音
  // =========================================================================

  updateContinuous(speed, onRail = true, inAir = false) {
    if (!this.ctx || !this.rollGain || !this.windGain) return;
    const now = this.ctx.currentTime;

    const railRatio = onRail ? Math.max(0, Math.min(1, speed / 24)) : 0;
    this.rollGain.gain.setTargetAtTime(railRatio * 0.34, now, 0.06);
    this.rollFilter.frequency.setTargetAtTime(105 + railRatio * 380, now, 0.06);

    if (this.railRingGain && this.railRingFilter) {
      this.railRingGain.gain.setTargetAtTime(railRatio * 0.11, now, 0.06);
      this.railRingFilter.frequency.setTargetAtTime(640 + railRatio * 680, now, 0.06);
    }

    const windSpeed = inAir ? Math.max(speed, 24) : Math.max(0, speed - 10);
    const windRatio = Math.max(0, Math.min(1, windSpeed / 16));
    this.windGain.gain.setTargetAtTime(windRatio * (inAir ? 0.44 : 0.26), now, 0.07);
    this.windFilter.frequency.setTargetAtTime(380 + windRatio * 1150, now, 0.07);
  }

  silenceContinuous() {
    if (!this.ctx || !this.rollGain || !this.windGain) return;
    const now = this.ctx.currentTime;
    this.rollGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.railRingGain) this.railRingGain.gain.setTargetAtTime(0, now, 0.04);
    this.windGain.gain.setTargetAtTime(0, now, 0.04);
    this.stopDrumRoll();
  }

  /** レール継ぎ目の重厚な「ガタン・ゴトン」2連音 */
  playRailJoint(speed = 14) {
    if (!this.ctx || this.muted) return;
    const vol = Math.min(0.32, Math.max(0.07, (speed / 22) * 0.26));
    const gap = Math.max(0.055, Math.min(0.14, 1.15 / Math.max(4, speed)));
    this._clackHit(this.ctx.currentTime, 155, vol);
    this._clackHit(this.ctx.currentTime + gap, 128, vol * 0.86);
  }

  _clackHit(t, freq, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.6, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.065);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.08);

    // 鉄の打撃クリック
    if (this.whiteNoiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.whiteNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 2.5;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.45, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      n.start(t, Math.random() * 0.5, 0.04);
    }
  }

  // =========================================================================
  // 豪華テレビクイズ番組風 効果音一式
  // =========================================================================

  /** UI操作音（学年・教科・レベル選択の気持ちいいクリック） */
  playSelectClick(pitchIndex = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const freqs = [587.33, 659.25, 783.99, 880.0];
    const f = freqs[Math.abs(pitchIndex) % freqs.length];
    this._playBellNote(t, f, 0.16, 0.18, this.sfxGain);
  }

  /** スタート門が開く重厚な音＋冒険スタートのオーケストラヒット！ */
  playGateOpen() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // 重い鉄門の轟音＆金属開放音
    this._metalClang(t, 165, 0.34);
    this._metalClang(t + 0.13, 240, 0.28);
    this._playTimpani(t, 73.42, 0.45, this.sfxGain, 0.7);

    // 「さあ出発だ！」の壮大なオーケストラ・スタートヒット（Dm→A7→Dmの勢い）
    this._playOrchestraHit(t + 0.18, [293.66, 440.0, 587.33], 0.55, 0.42, this.sfxGain, {
      withCrash: true,
      bassFreq: 73.42
    });
  }

  /** ポイント（転てつ機）切替音「ガシャン！ジャッ！」（キレと爽快感） */
  playSwitch() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._metalClang(t, 380, 0.36);
    this._metalClang(t + 0.055, 640, 0.3);
    this._playTimpani(t, 110, 0.32, this.sfxGain, 0.22);
    // 選択ロックの鋭い確認アクセント
    this._playBellNote(t + 0.04, 880, 0.24, 0.24, this.sfxGain, 0.2);
    this._playBellNote(t + 0.08, 1174.66, 0.28, 0.22, this.sfxGain, -0.2);
  }

  _metalClang(t, baseFreq, vol) {
    for (const ratio of [1, 1.47, 2.13, 2.91]) {
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq * ratio, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * ratio * 0.78, t + 0.18);
      flt.type = 'bandpass';
      flt.frequency.value = baseFreq * ratio * 1.4;
      flt.Q.value = 3.0;
      g.gain.setValueAtTime(vol / (ratio * 1.15), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.22);
    }
  }

  /** カウントダウン音（通常は緊迫のクロック，残り3秒以下は心臓に響くティンパニ＋鋭い警告ブラス！） */
  playCountdownTick(secRemaining) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const urgent = secRemaining <= 3;

    if (!urgent) {
      // 通常カウント：緊張感のある深いクロック＋軽いサブ鼓動
      this._playBellNote(t, 659.25, 0.09, 0.14, this.sfxGain);
      this._playTimpani(t, 98, 0.14, this.sfxGain, 0.14);
      return;
    }

    // 残り3秒以下：迫力満点の「ドォンッ！キーン！」
    const pitch = secRemaining === 1 ? 1046.5 : secRemaining === 2 ? 932.33 : 880.0;
    const timpF = secRemaining === 1 ? 110 : 87.31;
    this._playTimpani(t, timpF, 0.44, this.sfxGain, 0.34);
    this._playBrassNote(t, pitch * 0.5, 0.2, 0.24, this.sfxGain, {
      brightness: 3800,
      attack: 0.01
    });
    this._playBellNote(t, pitch, 0.24, 0.28, this.sfxGain);
  }

  /** 判定待ちトンネル内の3層クレッシェンド・ドラムロール（スネア＋ティンパニ＋緊張ライザー） */
  startDrumRoll() {
    this.stopDrumRoll();
    if (!this.ctx || this.muted || !this.whiteNoiseBuffer) return;

    this.setBGMMode('judge');

    // 緊張感を引き上げるシンセ・ストリングス・ライザー
    const t0 = this.ctx.currentTime;
    const riserOsc1 = this.ctx.createOscillator();
    const riserOsc2 = this.ctx.createOscillator();
    const riserFlt = this.ctx.createBiquadFilter();
    const riserGain = this.ctx.createGain();

    riserOsc1.type = 'sawtooth';
    riserOsc2.type = 'sawtooth';
    riserOsc1.frequency.setValueAtTime(146.83, t0);
    riserOsc1.frequency.exponentialRampToValueAtTime(293.66, t0 + 2.4);
    riserOsc2.frequency.setValueAtTime(220.0, t0);
    riserOsc2.frequency.exponentialRampToValueAtTime(440.0, t0 + 2.4);

    riserFlt.type = 'lowpass';
    riserFlt.frequency.setValueAtTime(380, t0);
    riserFlt.frequency.exponentialRampToValueAtTime(2800, t0 + 2.4);

    riserGain.gain.setValueAtTime(0.001, t0);
    riserGain.gain.linearRampToValueAtTime(0.18, t0 + 2.2);

    riserOsc1.connect(riserFlt);
    riserOsc2.connect(riserFlt);
    riserFlt.connect(riserGain);
    riserGain.connect(this.sfxGain);
    riserOsc1.start(t0);
    riserOsc2.start(t0);
    this._riserNodes = { oscs: [riserOsc1, riserOsc2], gain: riserGain };

    let count = 0;
    this._drumRollTimer = setInterval(() => {
      if (!this.ctx || this.muted) return;
      count++;
      const t = this.ctx.currentTime;
      const crescendo = Math.min(0.34, 0.1 + count * 0.01);
      // 交互の手で叩く迫力スネアロール
      this._playSnare(t, crescendo, this.sfxGain, count % 4 === 0);
      // 2打ごとに低音ティンパニを重ねて重厚に！
      if (count % 2 === 0) {
        this._playTimpani(t, 110 + Math.min(40, count * 1.4), crescendo * 0.85, this.sfxGain, 0.14);
      }
    }, 52);
  }

  stopDrumRoll() {
    if (this._drumRollTimer) {
      clearInterval(this._drumRollTimer);
      this._drumRollTimer = null;
    }
    if (this._riserNodes && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        this._riserNodes.gain.gain.cancelScheduledValues(now);
        this._riserNodes.gain.gain.setTargetAtTime(0.0001, now, 0.03);
        for (const o of this._riserNodes.oscs) {
          o.stop(now + 0.12);
        }
      } catch (_) {
        // ignore
      }
      this._riserNodes = null;
    }
  }

  /** 最終問題の落石ゴロゴロ地響き音（サブベース＋岩石クラック） */
  playRockRumble() {
    if (!this.ctx || this.muted || !this.pinkNoiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, t);
    lp.frequency.exponentialRampToValueAtTime(85, t + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.36, t);
    g.gain.exponentialRampToValueAtTime(0.002, t + 0.48);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.7, 0.5);

    this._playTimpani(t, 58, 0.36, this.sfxGain, 0.42);
  }

  /** 前半フェイント時の「ガクン！ギィッ！」スリル衝撃音 */
  playFeintJolt() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._clackHit(t, 95, 0.48);
    this._playTimpani(t, 65, 0.5, this.sfxGain, 0.4);
    this._metalClang(t + 0.02, 220, 0.34);

    // 不協和なスリル・ストリングス「ギィッ！」
    for (const f of [370, 392, 554.37]) {
      this._playStringNote(t, f, 0.32, 0.15, this.sfxGain, { staccato: true });
    }
  }

  /** 最後から2問目の大落下ダイブ開始音（迫力の急降下ブラス＋サブドロップ） */
  playBigDropDive() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._duckBGM(0.3, 0.7, 0.6);

    // 衝撃の開幕ティンパニ＆シンバル
    this._playTimpani(t, 82.41, 0.52, this.sfxGain, 0.65);
    this._playCrashCymbal(t, 0.32, this.sfxGain, 1.1);

    // 2本のブラス・フォール（ジェットコースター急降下の高揚＆スリル！）
    for (const [f0, f1, pan] of [
      [587.33, 146.83, -0.45],
      [440.0, 110.0, 0.45]
    ]) {
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + 1.05);

      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(2600, t);
      flt.frequency.exponentialRampToValueAtTime(520, t + 1.05);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);

      osc.connect(flt);
      flt.connect(g);
      this._connectWithPan(g, this.sfxGain, pan);
      osc.start(t);
      osc.stop(t + 1.15);
    }
  }

  /** 大落下からの下段レール着地成功音「ガシャーン！ジャジャーン！」 */
  playRailLanding() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._metalClang(t, 240, 0.44);
    this._clackHit(t + 0.03, 120, 0.46);
    this._playTimpani(t, 73.42, 0.56, this.sfxGain, 0.5);
    this.playCorrectChime(0.12);
  }

  /** 豪華正解チャイム（王道ピンポーンベル＋華やかメジャー・オーケストラヒット！） */
  playCorrectChime(delay = 0) {
    if (!this.ctx || this.muted) return;
    const baseT = this.ctx.currentTime + delay;
    this._duckBGM(0.38, 0.5, 0.6);

    // 1. クイズ番組王道のクリアで華やかな「ピン・ポーン！」（E5 -> C6 ベル）
    this._playBellNote(baseT, 659.25, 0.28, 0.36, this.sfxGain, -0.25);
    this._playBellNote(baseT + 0.11, 1046.5, 0.72, 0.42, this.sfxGain, 0.25);

    // 2. 同時にきらめく上昇アルペジオ（G5 -> C6 -> E6 -> G6）
    const sparkle = [783.99, 1046.5, 1318.51, 1567.98];
    sparkle.forEach((f, i) => {
      this._playBellNote(baseT + 0.14 + i * 0.055, f, 0.42, 0.22, this.sfxGain, (i - 1.5) * 0.3);
    });

    // 3. 華やかなメジャー・オーケストラヒット「ジャーン！」
    this._playOrchestraHit(baseT + 0.12, [523.25, 659.25, 783.99, 1046.5], 0.55, 0.38, this.sfxGain, {
      withCrash: true,
      bassFreq: 130.81
    });
  }

  /** 時間切れの重厚ブザー（テレビ番組風「ブッ・ブーー！」） */
  playTimeUp() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._duckBGM(0.2, 0.65, 0.5);

    for (const [dt, dur] of [
      [0.0, 0.17],
      [0.21, 0.42]
    ]) {
      const st = t + dt;
      this._playTimpani(st, 73.42, 0.42, this.sfxGain, dur + 0.1);
      for (const f of [138.59, 146.83, 207.65]) {
        const osc = this.ctx.createOscillator();
        const flt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, st);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(1150, st);
        g.gain.setValueAtTime(0.18, st);
        g.gain.exponentialRampToValueAtTime(0.001, st + dur);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.sfxGain);
        osc.start(st);
        osc.stop(st + dur + 0.03);
      }
    }
  }

  /** 奈落落下音（迫力のショック音＋下降トロンボーン＆スライド＋コミカルな底着地！） */
  playComicalFall() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;

    // 1. 「あっ！レールがない！」ショック和音（減七和音＋シンバル）
    this._playOrchestraHit(t, [277.18, 329.63, 392.0, 466.16], 0.34, 0.42, this.sfxGain, {
      withCrash: true,
      bassFreq: 92.5
    });

    // 2. 落下スライドホイッスル＋下降ブラス
    const whistle = this.ctx.createOscillator();
    const wg = this.ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(880, t + 0.12);
    whistle.frequency.exponentialRampToValueAtTime(110, t + 1.38);
    wg.gain.setValueAtTime(0.24, t + 0.12);
    wg.gain.exponentialRampToValueAtTime(0.001, t + 1.42);
    whistle.connect(wg);
    wg.connect(this.sfxGain);
    whistle.start(t + 0.12);
    whistle.stop(t + 1.45);

    // 残念トロンボーンの「ワァ〜ワァ〜ワァ〜…」下降3連
    const sadNotes = [
      { dt: 0.25, f0: 311.13, f1: 293.66, dur: 0.28 },
      { dt: 0.58, f0: 277.18, f1: 261.63, dur: 0.28 },
      { dt: 0.91, f0: 246.94, f1: 185.0, dur: 0.48 }
    ];
    for (const n of sadNotes) {
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f0, t + n.dt);
      osc.frequency.linearRampToValueAtTime(n.f1, t + n.dt + n.dur);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1200, t + n.dt);
      flt.frequency.linearRampToValueAtTime(520, t + n.dt + n.dur);
      g.gain.setValueAtTime(0.2, t + n.dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + n.dt + n.dur + 0.04);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + n.dt);
      osc.stop(t + n.dt + n.dur + 0.06);
    }

    // 3. 底に落ちたコミカルな「ドスン！ボヨヨン！」
    this._playTimpani(t + 1.38, 65, 0.56, this.sfxGain, 0.45);
    for (const [dt, f0, f1] of [
      [1.4, 115, 205],
      [1.62, 155, 92]
    ]) {
      const boing = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      boing.type = 'triangle';
      boing.frequency.setValueAtTime(f0, t + dt);
      boing.frequency.linearRampToValueAtTime(f1, t + dt + 0.19);
      bg.gain.setValueAtTime(0.28, t + dt);
      bg.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.22);
      boing.connect(bg);
      bg.connect(this.sfxGain);
      boing.start(t + dt);
      boing.stop(t + dt + 0.25);
    }
  }

  /**
   * ゴールの大勝利オーケストラ・ファンファーレ（宝の部屋到着＆宝箱オープン！）
   * ティンパニ＋フルブラス4声＋ハープグリッサンド＋大シンバル＋キラキラ残響（オリジナル壮大フレーズ）
   */
  playGoalFanfare() {
    if (!this.ctx || this.muted) return;
    const baseT = this.ctx.currentTime;

    // 0. 開幕ティンパニ＆スネアロール導入（0.0〜0.26s）
    for (let i = 0; i < 4; i++) {
      this._playSnare(baseT + i * 0.06, 0.18 + i * 0.05, this.sfxGain, i === 3);
    }
    this._playTimpani(baseT, 98.0, 0.42, this.sfxGain, 0.35);

    // 1. 壮大なオリジナル・フルオーケストラ・ブラスファンファーレ（Cメジャー）
    const phrase = [
      { time: 0.24, freqs: [523.25, 392.0, 261.63], bass: 130.81, dur: 0.17, crash: true },
      { time: 0.42, freqs: [523.25, 392.0, 261.63], bass: 130.81, dur: 0.17, crash: false },
      { time: 0.6, freqs: [523.25, 392.0, 261.63], bass: 130.81, dur: 0.18, crash: false },
      { time: 0.8, freqs: [659.25, 523.25, 392.0], bass: 130.81, dur: 0.44, crash: true },
      { time: 1.26, freqs: [587.33, 440.0, 349.23], bass: 116.54, dur: 0.34, crash: false },
      { time: 1.62, freqs: [659.25, 493.88, 392.0], bass: 123.47, dur: 0.36, crash: false },
      { time: 2.0, freqs: [783.99, 587.33, 493.88, 392.0], bass: 98.0, dur: 0.45, crash: true },
      // フィナーレ：堂々たる Cメジャー9 フルオーケストラ和音！
      { time: 2.48, freqs: [1046.5, 783.99, 659.25, 587.33, 523.25], bass: 130.81, dur: 1.45, crash: true }
    ];

    for (const p of phrase) {
      const t = baseT + p.time;
      this._playOrchestraHit(t, p.freqs, p.dur, p.time >= 2.4 ? 0.56 : 0.44, this.sfxGain, {
        withCrash: p.crash,
        bassFreq: p.bass
      });
    }

    // 2. 宝箱が開く瞬間のハープ＆グロッケン上昇グリッサンド（1.95s〜2.95s）
    const harpScale = [
      523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 2093.0
    ];
    harpScale.forEach((f, i) => {
      const t = baseT + 2.05 + i * 0.075;
      const pan = ((i / (harpScale.length - 1)) * 2 - 1) * 0.75;
      this._playBellNote(t, f, 0.85, 0.24, this.sfxGain, pan);
    });

    // 3. ラストの締めの重厚ティンパニ3連打
    this._playTimpani(baseT + 2.34, 98.0, 0.42, this.sfxGain, 0.22);
    this._playTimpani(baseT + 2.41, 110.0, 0.46, this.sfxGain, 0.22);
    this._playTimpani(baseT + 2.48, 130.81, 0.62, this.sfxGain, 1.1);
  }

  // =========================================================================
  // 豪華フル・アドベンチャー・オーケストラBGM（16分音符64ステップ・局面連動）
  // =========================================================================

  startBGM(bpm = 122, mode = 'normal') {
    this.bgmBpm = bpm;
    this.setBGMMode(mode);
    if (!this.ctx) return;
    if (this.bgmPlaying) return;
    this.bgmPlaying = true;
    this._bgmStep = 0;
    this._bgmBarCount = 0;
    this._bgmNextNoteTime = this.ctx.currentTime + 0.06;

    this._bgmTimer = setInterval(() => this._scheduleBGM(), 30);
  }

  setBGMBpm(bpm) {
    this.bgmBpm = Math.max(92, Math.min(176, bpm));
  }

  setBGMMode(mode) {
    this.bgmMode = mode || 'normal';
    if (this.ctx && this.bgmGain) {
      this.bgmGain.gain.setTargetAtTime(this._getBgmTargetGain(), this.ctx.currentTime, 0.12);
    }
  }

  stopBGM() {
    this.bgmPlaying = false;
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  _scheduleBGM() {
    if (!this.bgmPlaying || !this.ctx) return;
    const lookahead = 0.14;
    const sixteenth = 60 / this.bgmBpm / 4; // 16分音符

    // 4小節×2パターン（計8小節＝128ステップの壮大な短調アドベンチャー進行）
    // コード進行（Dマイナー・ヒロイック）：
    // Bar0: Dm | Bar1: Bb | Bar2: C  | Bar3: A7
    // Bar4: Dm | Bar5: Gm | Bar6: Bb | Bar7: A7 (ブレイク＆フィルイン！)
    const barChords = [
      { root: 73.42, triad: [293.66, 349.23, 440.0], ost: [293.66, 440.0, 349.23, 440.0] }, // Dm
      { root: 58.27, triad: [233.08, 293.66, 349.23], ost: [233.08, 349.23, 293.66, 349.23] }, // Bb
      { root: 65.41, triad: [261.63, 329.63, 392.0], ost: [261.63, 392.0, 329.63, 392.0] }, // C
      { root: 55.0, triad: [220.0, 277.18, 329.63], ost: [220.0, 329.63, 277.18, 329.63] }, // A7
      { root: 73.42, triad: [293.66, 349.23, 440.0], ost: [293.66, 440.0, 587.33, 440.0] }, // Dm
      { root: 98.0, triad: [293.66, 392.0, 466.16], ost: [392.0, 466.16, 587.33, 466.16] }, // Gm
      { root: 58.27, triad: [233.08, 349.23, 466.16], ost: [349.23, 466.16, 587.33, 466.16] }, // Bb
      { root: 55.0, triad: [220.0, 277.18, 392.0], ost: [329.63, 440.0, 554.37, 440.0] } // A7
    ];

    // 勇壮なオリジナル・シンフォニックブラス主旋律（各小節16ステップ，0=休符）
    const brassMelody = [
      // Bar 0 (Dm): ダ・ダ・ダーン！タタ・ターン
      [587.33, 0, 0, 587.33, 659.25, 0, 698.46, 0, 880.0, 0, 0, 0, 698.46, 0, 659.25, 0],
      // Bar 1 (Bb)
      [587.33, 0, 0, 466.16, 587.33, 0, 698.46, 0, 783.99, 0, 0, 0, 698.46, 0, 587.33, 0],
      // Bar 2 (C)
      [659.25, 0, 0, 523.25, 659.25, 0, 783.99, 0, 880.0, 0, 783.99, 0, 659.25, 0, 587.33, 0],
      // Bar 3 (A7)
      [554.37, 0, 0, 0, 659.25, 0, 880.0, 0, 783.99, 0, 659.25, 0, 554.37, 0, 0, 0],
      // Bar 4 (Dm)
      [587.33, 0, 659.25, 698.46, 880.0, 0, 0, 0, 1046.5, 0, 880.0, 0, 698.46, 0, 587.33, 0],
      // Bar 5 (Gm)
      [783.99, 0, 0, 698.46, 783.99, 0, 932.33, 0, 880.0, 0, 783.99, 0, 698.46, 0, 0, 0],
      // Bar 6 (Bb)
      [932.33, 0, 0, 880.0, 783.99, 0, 698.46, 0, 783.99, 0, 880.0, 0, 932.33, 0, 0, 0],
      // Bar 7 (A7 クライマックス駆け上がり！)
      [880.0, 0, 0, 0, 830.61, 0, 880.0, 0, 1108.73, 0, 0, 0, 0, 0, 0, 0]
    ];

    while (this._bgmNextNoteTime < this.ctx.currentTime + lookahead) {
      const stepInLoop = this._bgmStep % 128;
      const bar = Math.floor(stepInLoop / 16);
      const step = stepInLoop % 16;
      const t = this._bgmNextNoteTime;

      if (!this.muted) {
        const chord = barChords[bar];
        const isClimax = this.bgmMode === 'climax';
        const isJudge = this.bgmMode === 'judge';
        const isQuiz = this.bgmMode === 'quiz';

        // 1. 疾走ストリングス16分音符オスティナート（映画的冒険感の心臓部！）
        const ostFreq = chord.ost[step % 4];
        const ostVol = isJudge ? 0.04 : isClimax ? 0.13 : isQuiz ? 0.105 : 0.095;
        const pan = step % 2 === 0 ? -0.52 : 0.52;
        this._playStringNote(t, ostFreq, sixteenth * 0.82, ostVol, this.bgmGain, {
          pan,
          staccato: true
        });
        // クライマックス時は高音オクターブのストリングスを重ねて迫力倍増！
        if (isClimax && step % 2 === 0) {
          this._playStringNote(t, ostFreq * 2, sixteenth * 0.9, 0.065, this.bgmGain, {
            pan: -pan,
            staccato: true
          });
        }

        // 2. 重厚オーケストラベース＆チューバ（8分／シンコペーション刻み）
        if (step === 0 || step === 4 || step === 6 || step === 8 || step === 12 || step === 14) {
          const bassMult = step === 6 || step === 14 ? 1.5 : 1.0; // 5度跳躍で推進力！
          const bDur = step === 0 || step === 8 ? sixteenth * 3.2 : sixteenth * 1.6;
          this._playBassNote(t, chord.root * bassMult, bDur, isJudge ? 0.18 : 0.3, this.bgmGain);
        }

        // 3. オーケストラ・ティンパニ（1拍目・3拍目・フィルイン）
        if (step === 0 || step === 8 || (bar === 7 && step >= 12)) {
          const timpVol = step === 0 ? 0.34 : bar === 7 && step >= 12 ? 0.28 : 0.22;
          this._playTimpani(t, chord.root * 2, timpVol, this.bgmGain, 0.36);
        } else if (isClimax && (step === 6 || step === 14)) {
          this._playTimpani(t, chord.root * 2, 0.2, this.bgmGain, 0.24);
        }

        // 4. マーチングスネア＆シンバル（テレビ冒険番組の推進力！）
        if (!isJudge) {
          if (step === 4 || step === 12) {
            this._playSnare(t, isClimax ? 0.22 : 0.15, this.bgmGain, true);
          } else if (step === 10 || step === 15 || (isClimax && step % 2 === 1)) {
            this._playSnare(t, 0.08, this.bgmGain, false);
          }
          // 4小節ごとの頭（Bar0 / Bar4）で華やかなオーケストラ・クラッシュシンバル！
          if (step === 0 && (bar === 0 || bar === 4 || (isClimax && bar % 2 === 0))) {
            this._playCrashCymbal(t, isClimax ? 0.24 : 0.16, this.bgmGain, 1.15);
          }
        }

        // 5. シンフォニック・ブラス主旋律（判定待ち中は控えてドラムロールを立てる）
        if (!isJudge) {
          const mel = brassMelody[bar][step];
          if (mel > 0) {
            // 次の音までの長さを簡易算出して豊かなサスティンに
            let holdSteps = 1;
            for (let k = step + 1; k < 16; k++) {
              if (brassMelody[bar][k] > 0) break;
              holdSteps++;
              if (holdSteps >= 4) break;
            }
            const mDur = sixteenth * Math.max(1.3, holdSteps * 0.92);
            const melVol = isQuiz ? 0.14 : isClimax ? 0.22 : 0.19;
            // 主旋律（トランペット）
            this._playBrassNote(t, mel, mDur, melVol, this.bgmGain, {
              brightness: isClimax ? 4400 : 3200,
              pan: 0.18,
              attack: 0.022
            });
            // 下オクターブのフレンチホルンで厚み倍増！
            this._playBrassNote(t, mel * 0.5, mDur, melVol * 0.72, this.bgmGain, {
              brightness: 1700,
              pan: -0.22,
              attack: 0.032
            });
          }

          // 小節頭での和音ブラスパッド（豪華な響き）
          if (step === 0 && (bar === 0 || bar === 4 || isClimax)) {
            for (const f of chord.triad) {
              this._playBrassNote(t, f, sixteenth * 5.5, 0.075, this.bgmGain, {
                brightness: 1900,
                attack: 0.05
              });
            }
          }

          // 要所のグロッケンきらめき（ゴージャス感アップ）
          if ((bar === 4 || bar === 6) && (step === 0 || step === 8)) {
            this._playBellNote(t, chord.triad[2] * 2, 0.45, 0.09, this.bgmGain, -0.35);
          }
        }
      }

      this._bgmNextNoteTime += sixteenth;
      this._bgmStep++;
    }
  }
}
