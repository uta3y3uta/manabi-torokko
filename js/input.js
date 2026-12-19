/**
 * マルチ入力コントローラ
 * - キーボード: ←/→, A/D, PageUp/PageDown (プレゼン用リモコン対応), Enter/Space, Esc
 * - タッチ/クリック: 画面下の大きな左右ボタン
 */
export class InputController {
  constructor() {
    this.handlers = {
      onChoose: null, // ('left' | 'right') => void
      onNavArrow: null, // ('left' | 'right' | 'up' | 'down') => boolean (trueなら消費済)
      onBack: null, // () => boolean
      onConfirm: null, // () => void
      onPauseToggle: null, // () => void
      onDebugFreezeToggle: null, // () => void
      onUserGesture: null // () => void (Web Audio unlock用)
    };

    this._onKeyDown = this._onKeyDown.bind(this);
    window.addEventListener('keydown', this._onKeyDown);

    const fireGesture = () => {
      if (this.handlers.onUserGesture) this.handlers.onUserGesture();
    };
    window.addEventListener('pointerdown', fireGesture, { passive: true });
    window.addEventListener('touchstart', fireGesture, { passive: true });

    this.tiltEnabled = false;
    this._tiltHoldSide = null;
    this._tiltHoldStart = 0;
    this._tiltRearmed = true;
    this._onDeviceOrientation = this._onDeviceOrientation.bind(this);
    window.addEventListener('deviceorientation', this._onDeviceOrientation);

    // iPad Safari ダブルタップ拡大の抑止
    let lastTouchEnd = 0;
    document.addEventListener(
      'touchend',
      (e) => {
        const now = performance.now();
        if (now - lastTouchEnd <= 300) {
          if (e.cancelable) e.preventDefault();
        }
        lastTouchEnd = now;
      },
      { passive: false }
    );
  }

  /**
   * タブレット傾き操作の有効化（iPad Safari ではユーザーボタン操作内で requestPermission を要求）
   */
  async setTiltEnabled(enabled) {
    if (!enabled) {
      this.tiltEnabled = false;
      return { ok: true, enabled: false };
    }
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'
    ) {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') {
          this.tiltEnabled = false;
          return { ok: false, enabled: false, reason: '傾きセンサーの許可が得られませんでした。' };
        }
      } catch (err) {
        this.tiltEnabled = false;
        return { ok: false, enabled: false, reason: String(err.message || err) };
      }
    }
    this.tiltEnabled = true;
    this._tiltRearmed = true;
    this._tiltHoldSide = null;
    return { ok: true, enabled: true };
  }

  _onDeviceOrientation(e) {
    if (!this.tiltEnabled || e.gamma == null || e.beta == null) return;

    // 画面回転角に応じて左右の傾き角(deg: 左が負, 右が正)を取得
    const angle =
      (window.screen && window.screen.orientation && window.screen.orientation.angle) ||
      window.orientation ||
      0;
    let rollDeg = e.gamma;
    if (angle === 90) rollDeg = e.beta;
    else if (angle === -90 || angle === 270) rollDeg = -e.beta;
    else if (angle === 180) rollDeg = -e.gamma;

    const threshold = 18;
    const neutral = 9;

    if (Math.abs(rollDeg) < neutral) {
      this._tiltRearmed = true;
      this._tiltHoldSide = null;
      return;
    }

    if (!this._tiltRearmed) return;

    const side = rollDeg < -threshold ? 'left' : rollDeg > threshold ? 'right' : null;
    if (!side) {
      this._tiltHoldSide = null;
      return;
    }

    const now = performance.now();
    if (this._tiltHoldSide !== side) {
      this._tiltHoldSide = side;
      this._tiltHoldStart = now;
      return;
    }

    // 260ms以上継続して傾けたら選択発動（誤爆防止）
    if (now - this._tiltHoldStart >= 260) {
      this._tiltRearmed = false;
      this._tiltHoldSide = null;
      if (this.handlers.onChoose) this.handlers.onChoose(side);
    }
  }

  _onKeyDown(e) {
    if (this.handlers.onUserGesture) this.handlers.onUserGesture();

    // フォーム入力中はゲームショートカットを無効化
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'F9') {
      e.preventDefault();
      if (this.handlers.onDebugFreezeToggle) this.handlers.onDebugFreezeToggle();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.handlers.onBack && this.handlers.onBack()) return;
      if (this.handlers.onPauseToggle) this.handlers.onPauseToggle();
      return;
    }

    if (e.key === 'Backspace') {
      if (this.handlers.onBack && this.handlers.onBack()) {
        e.preventDefault();
        return;
      }
    }

    if (e.repeat) return;

    if (
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown'
    ) {
      const dirMap = {
        ArrowLeft: 'left',
        ArrowRight: 'right',
        ArrowUp: 'up',
        ArrowDown: 'down'
      };
      if (this.handlers.onNavArrow && this.handlers.onNavArrow(dirMap[e.key])) {
        e.preventDefault();
        return;
      }
    }

    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'PageUp') {
      e.preventDefault();
      if (this.handlers.onChoose) this.handlers.onChoose('left');
      return;
    }

    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === 'PageDown') {
      e.preventDefault();
      if (this.handlers.onChoose) this.handlers.onChoose('right');
      return;
    }

    if (e.key === 'Enter' || e.key === ' ') {
      // ボタンにフォーカスがある場合はブラウザ標準のclickに任せる
      if (tag === 'BUTTON') return;
      e.preventDefault();
      if (this.handlers.onConfirm) this.handlers.onConfirm();
    }
  }
}
