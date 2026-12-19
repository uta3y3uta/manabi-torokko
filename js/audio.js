/**
 * Web Audio API リアルタイム音源合成エンジン（外部音源ファイル一切不使用）
 * - iPad Safari 対応（初回ユーザー操作で AudioContext 作成・resume）
 * - 走行音，継ぎ目ガタンゴトン，風切り音，ポイント切替，カウントダウン（残り3秒強調），
 *   ドラムロール，フェイント衝撃，大落下＆着地，正解チャイム，コミカル落下音，
 *   ゴールファンファーレ，問題進行でテンポアップするオリジナル冒険BGM
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.bgmGain = null;

    this.volume = 0.8;
    this.muted = false;
    this.unlocked = false;

    // 連続音ノード（走行音・風音・ドラムロール）
    this.noiseBuffer = null;
    this.rollSource = null;
    this.rollFilter = null;
    this.rollGain = null;
    this.windFilter = null;
    this.windGain = null;

    this._drumRollTimer = null;

    // BGMシーケンサー状態
    this.bgmPlaying = false;
    this.bgmBpm = 118;
    this._bgmStep = 0;
    this._bgmNextNoteTime = 0;
    this._bgmTimer = null;
  }

  /** ユーザー操作イベント内で呼び出して AudioContext を有効化する */
  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();

      this.sfxGain.gain.value = 0.9;
      this.bgmGain.gain.value = 0.34;

      this.sfxGain.connect(this.masterGain);
      this.bgmGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this._applyVolume();
      this._createNoiseBuffer();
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

  _createNoiseBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.14));
    }
    this.noiseBuffer = buffer;
  }

  _setupContinuousLoops() {
    if (!this.ctx || !this.noiseBuffer) return;

    // 走行ゴロゴロ音
    const rollSrc = this.ctx.createBufferSource();
    rollSrc.buffer = this.noiseBuffer;
    rollSrc.loop = true;

    this.rollFilter = this.ctx.createBiquadFilter();
    this.rollFilter.type = 'lowpass';
    this.rollFilter.frequency.value = 120;
    this.rollFilter.Q.value = 2.2;

    this.rollGain = this.ctx.createGain();
    this.rollGain.gain.value = 0;

    rollSrc.connect(this.rollFilter);
    this.rollFilter.connect(this.rollGain);
    this.rollGain.connect(this.sfxGain);
    rollSrc.start();
    this.rollSource = rollSrc;

    // 風切り音（急降下・高速・落下時）
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 600;
    this.windFilter.Q.value = 1.4;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    windSrc.start();
  }

  /**
   * 毎フレームの走行音・風切り音の更新
   * @param {number} speed トロッコ速度 (m/s)
   * @param {boolean} onRail レール接地中か
   * @param {boolean} inAir 空中落下中か
   */
  updateContinuous(speed, onRail = true, inAir = false) {
    if (!this.ctx || !this.rollGain || !this.windGain) return;
    const now = this.ctx.currentTime;

    const railRatio = onRail ? Math.max(0, Math.min(1, speed / 24)) : 0;
    this.rollGain.gain.setTargetAtTime(railRatio * 0.28, now, 0.06);
    this.rollFilter.frequency.setTargetAtTime(95 + railRatio * 340, now, 0.06);

    const windSpeed = inAir ? Math.max(speed, 22) : Math.max(0, speed - 11);
    const windRatio = Math.max(0, Math.min(1, windSpeed / 16));
    this.windGain.gain.setTargetAtTime(windRatio * (inAir ? 0.36 : 0.22), now, 0.07);
    this.windFilter.frequency.setTargetAtTime(420 + windRatio * 950, now, 0.07);
  }

  silenceContinuous() {
    if (!this.ctx || !this.rollGain || !this.windGain) return;
    const now = this.ctx.currentTime;
    this.rollGain.gain.setTargetAtTime(0, now, 0.04);
    this.windGain.gain.setTargetAtTime(0, now, 0.04);
    this.stopDrumRoll();
  }

  /** レール継ぎ目の「ガタン・ゴトン」2連音 */
  playRailJoint(speed = 14) {
    if (!this.ctx || this.muted) return;
    const vol = Math.min(0.28, Math.max(0.06, (speed / 22) * 0.24));
    const gap = Math.max(0.055, Math.min(0.14, 1.15 / Math.max(4, speed)));
    this._clackHit(this.ctx.currentTime, 165, vol);
    this._clackHit(this.ctx.currentTime + gap, 138, vol * 0.85);
  }

  _clackHit(t, freq, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.4, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.055);

    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  /** スタート門が開く重厚な音 */
  playGateOpen() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._metalClang(t, 190, 0.28);
    this._metalClang(t + 0.14, 260, 0.24);
  }

  /** ポイント（転てつ機）切替音「ガシャン！」 */
  playSwitch() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._metalClang(t, 420, 0.32);
    this._metalClang(t + 0.06, 620, 0.26);
  }

  _metalClang(t, baseFreq, vol) {
    for (const ratio of [1, 1.47, 2.13]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(baseFreq * ratio, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * ratio * 0.72, t + 0.14);
      g.gain.setValueAtTime(vol / ratio, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    }
  }

  /** カウントダウン音（残り3秒以下は強調トーン） */
  playCountdownTick(secRemaining) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const urgent = secRemaining <= 3;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = urgent ? 'sawtooth' : 'sine';
    const freq = urgent ? (secRemaining === 1 ? 987.77 : 880) : 587.33;
    osc.frequency.setValueAtTime(freq, t);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = urgent ? 2400 : 1400;

    const dur = urgent ? 0.16 : 0.085;
    g.gain.setValueAtTime(urgent ? 0.26 : 0.13, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  /** 判定待ちトンネル内のドラムロール開始 */
  startDrumRoll() {
    this.stopDrumRoll();
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    let count = 0;
    this._drumRollTimer = setInterval(() => {
      if (!this.ctx || this.muted) return;
      count++;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100 + (count % 2) * 260;
      bp.Q.value = 1.8;

      const g = this.ctx.createGain();
      const crescendo = Math.min(0.24, 0.07 + count * 0.006);
      g.gain.setValueAtTime(crescendo, t);
      g.gain.exponentialRampToValueAtTime(0.002, t + 0.055);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(t, (count * 0.13) % 1.5, 0.06);
    }, 58);
  }

  stopDrumRoll() {
    if (this._drumRollTimer) {
      clearInterval(this._drumRollTimer);
      this._drumRollTimer = null;
    }
  }

  /** 最終問題の落石ゴロゴロ地響き音 */
  playRockRumble() {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(190, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.002, t + 0.36);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.8, 0.38);
  }

  /** 前半フェイント時の「ガクン！」サスペンションきしみ音 */
  playFeintJolt() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._clackHit(t, 110, 0.36);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.linearRampToValueAtTime(160, t + 0.28);
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  /** 最後から2問目の大落下ダイブ開始音 */
  playBigDropDive() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(175, t + 0.95);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 1.02);
  }

  /** 大落下からの下段レール着地成功音「ガシャーン！」 */
  playRailLanding() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._metalClang(t, 240, 0.38);
    this._clackHit(t + 0.04, 130, 0.4);
    this.playCorrectChime(0.14);
  }

  /** 正解チャイム */
  playCorrectChime(delay = 0) {
    if (!this.ctx || this.muted) return;
    const baseT = this.ctx.currentTime + delay;
    // C5 -> E5 -> G5 -> C6 の明るく爽快なメジャーアルペジオ
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = baseT + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const dur = idx === notes.length - 1 ? 0.48 : 0.22;
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  /** 時間切れブザー */
  playTimeUp() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const st = t + i * 0.19;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(185, st);
      g.gain.setValueAtTime(0.24, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + 0.17);
    }
  }

  /** 奈落落下音（ヒューッと落ちてポヨンと跳ねる，怖すぎずコミカルな音） */
  playComicalFall() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;

    // 下降スライドホイッスル
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, t);
    osc.frequency.exponentialRampToValueAtTime(115, t + 1.25);
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 1.32);

    // コミカルなタム＆バウンド音
    for (const [dt, f0, f1] of [
      [1.22, 110, 185],
      [1.45, 140, 95]
    ]) {
      const boing = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      boing.type = 'triangle';
      boing.frequency.setValueAtTime(f0, t + dt);
      boing.frequency.linearRampToValueAtTime(f1, t + dt + 0.18);
      bg.gain.setValueAtTime(0.28, t + dt);
      bg.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.22);
      boing.connect(bg);
      bg.connect(this.sfxGain);
      boing.start(t + dt);
      boing.stop(t + dt + 0.24);
    }
  }

  /** ゴールのファンファーレ（宝の部屋到着＆宝箱オープン） */
  playGoalFanfare() {
    if (!this.ctx || this.muted) return;
    const baseT = this.ctx.currentTime;
    // 華やかなブラス風勝利ファンファーレ（オリジナルフレーズ）
    const phrase = [
      { time: 0.0, freqs: [523.25, 392.0], dur: 0.16 },
      { time: 0.17, freqs: [523.25, 392.0], dur: 0.16 },
      { time: 0.34, freqs: [523.25, 392.0], dur: 0.16 },
      { time: 0.52, freqs: [659.25, 493.88], dur: 0.42 },
      { time: 0.96, freqs: [587.33, 440.0], dur: 0.36 },
      { time: 1.34, freqs: [659.25, 493.88], dur: 0.34 },
      { time: 1.72, freqs: [783.99, 523.25, 392.0], dur: 0.95 }
    ];

    for (const note of phrase) {
      const t = baseT + note.time;
      for (const f of note.freqs) {
        const osc = this.ctx.createOscillator();
        const flt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(2200, t);

        g.gain.setValueAtTime(0.16, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + note.dur);

        osc.connect(flt);
        flt.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + note.dur + 0.03);
      }
    }
  }

  // =========================================================================
  // オリジナル可変テンポBGM（問題が進むごとにテンポアップ！）
  // =========================================================================

  startBGM(bpm = 118) {
    this.bgmBpm = bpm;
    if (!this.ctx) return;
    if (this.bgmPlaying) return;
    this.bgmPlaying = true;
    this._bgmStep = 0;
    this._bgmNextNoteTime = this.ctx.currentTime + 0.05;

    this._bgmTimer = setInterval(() => this._scheduleBGM(), 40);
  }

  setBGMBpm(bpm) {
    this.bgmBpm = Math.max(85, Math.min(176, bpm));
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
    const eighthSec = 60 / this.bgmBpm / 2;

    // 16ステップ（2小節ループ）の軽快なトロッコ冒険リフ（Aマイナー〜Cメジャー系オリジナル）
    const bassLine = [
      110, 0, 110, 164.81, 130.81, 0, 130.81, 196.0,
      146.83, 0, 146.83, 220.0, 164.81, 0, 196.0, 164.81
    ];
    const leadLine = [
      440, 0, 523.25, 587.33, 659.25, 0, 587.33, 523.25,
      587.33, 659.25, 587.33, 440, 493.88, 0, 392.0, 0
    ];

    while (this._bgmNextNoteTime < this.ctx.currentTime + lookahead) {
      const step = this._bgmStep % 16;
      const t = this._bgmNextNoteTime;

      if (!this.muted) {
        const bf = bassLine[step];
        if (bf > 0) {
          this._playBgmTone(t, bf, 'triangle', eighthSec * 0.85, 0.24);
        }
        const lf = leadLine[step];
        if (lf > 0) {
          this._playBgmTone(t, lf, 'square', eighthSec * 0.65, 0.085);
        }
        // 裏拍のハイハット風リズム刻み
        if (step % 2 === 1 && this.noiseBuffer) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 4200;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.055, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
          src.connect(hp);
          hp.connect(g);
          g.connect(this.bgmGain);
          src.start(t, 0.2, 0.04);
        }
      }

      this._bgmNextNoteTime += eighthSec;
      this._bgmStep++;
    }
  }

  _playBgmTone(t, freq, type, dur, vol) {
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    flt.type = 'lowpass';
    flt.frequency.value = 1500;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.bgmGain);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }
}
