import * as THREE from 'three';

/**
 * カメラコントローラ
 * - 通常走行時：トロッコに乗った一人称視点（画面下に前のふちと手すりが見える）
 * - 落下時・ゴール時：決め所の三人称カメラに切り替え
 * - スピードに応じたFOV拡大，カメラの微細シェイク，縦向き画面補正，「やさしい演出」対応
 */
export class CameraRig {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.12, 190);
    this.mode = 'FIRST_PERSON'; // 'FIRST_PERSON' | 'FALL_THIRD' | 'GOAL_THIRD'

    this.baseFov = 68;
    this.currentFov = 68;
    this.shakeTime = 0;
    this.shakeImpulse = 0;

    this._eyePos = new THREE.Vector3();
    this._eyeQuat = new THREE.Quaternion();
    this._fallAnchor = new THREE.Vector3();
    this._fallLook = new THREE.Vector3();
    this._goalElapsed = 0;
  }

  onResize(width, height) {
    const aspect = Math.max(0.4, width / Math.max(1, height));
    this.camera.aspect = aspect;
    // 縦向き画面（ポートレート）でも左右の看板と手すりが欠けないよう基準FOVを自動補正
    this.baseFov = aspect < 1.0 ? Math.min(88, 68 / Math.pow(aspect, 0.36)) : 68;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  setFirstPerson() {
    this.mode = 'FIRST_PERSON';
  }

  /** 最後から2問目の大落下ダイブ＆下段レール着地を見せる追従三人称カメラ */
  setBigDropThirdPerson() {
    this.mode = 'BIG_DROP_THIRD';
  }

  /** 断絶端から落ちる瞬間を劇的かつコミカルに捉える三人称カメラへ切替 */
  setFallThirdPerson(exitFrame) {
    this.mode = 'FALL_THIRD';
    // 断崖の斜め横・少し上から，溶岩に照らされて奈落へ落ちていくトロッコをしっかり追うアングル
    this._fallAnchor
      .copy(exitFrame.pos)
      .addScaledVector(exitFrame.tangent, -2.5)
      .addScaledVector(exitFrame.right, 6.2)
      .add(new THREE.Vector3(0, 2.8, 0));
    this._fallLook.copy(exitFrame.pos);
  }

  /** 宝の部屋で宝箱とトロッコの両方が映えるゴール三人称カメラへ切替 */
  setGoalThirdPerson() {
    this.mode = 'GOAL_THIRD';
    this._goalElapsed = 0;
  }

  addShake(amount = 0.25) {
    this.shakeImpulse = Math.min(1.0, this.shakeImpulse + amount);
  }

  update(dt, cart, gentleMode = false, classroomMode = false) {
    const safeDt = Math.min(0.05, dt);
    this.shakeTime += safeDt * 26;
    this.shakeImpulse = Math.max(0, this.shakeImpulse - safeDt * 2.4);

    // 速度に応じたFOV広がり（やさしい演出ON時は控えめに）
    const speedRatio = Math.max(0, Math.min(1, (cart.speed - 8) / 20));
    const fovBoost = gentleMode ? speedRatio * 3.5 : speedRatio * 12.5;
    const targetFov = this.mode === 'FIRST_PERSON' ? this.baseFov + fovBoost : this.baseFov;

    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * Math.min(1, safeDt * 7);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (this.mode === 'FIRST_PERSON') {
      cart.getFirstPersonPose(this._eyePos, this._eyeQuat);
      this.camera.position.copy(this._eyePos);
      this.camera.quaternion.copy(this._eyeQuat);

      // 問題カード（図形つき含む）の下に3D看板全体が重ならず収まる視線ピッチ
      this.camera.rotateX(classroomMode ? 0.065 : -0.022);

      if (!gentleMode) {
        const speedShake = Math.max(0, (cart.speed - 11) / 20) * 0.014;
        const amp = speedShake + this.shakeImpulse * 0.035;
        if (amp > 0.0005) {
          this.camera.translateX(Math.sin(this.shakeTime * 1.3) * amp);
          this.camera.translateY(Math.cos(this.shakeTime * 1.7) * amp);
        }
      }
    } else if (this.mode === 'FALL_THIRD') {
      this.camera.position.lerp(this._fallAnchor, Math.min(1, safeDt * 8));
      this._fallLook.lerp(cart.root.position, Math.min(1, safeDt * 12));
      this.camera.lookAt(this._fallLook);
    } else if (this.mode === 'BIG_DROP_THIRD') {
      cart.root.updateMatrixWorld(true);
      // トロッコの斜め後方上から，急降下する車体と眼下の下段レール（または奈落）を同時に映すアングル
      const desiredPos = new THREE.Vector3(3.2, 3.8, 5.2);
      cart.root.localToWorld(desiredPos);
      const lookTarget = new THREE.Vector3(0, -1.6, -6.5);
      cart.root.localToWorld(lookTarget);

      this.camera.position.lerp(desiredPos, Math.min(1, safeDt * 7.5));
      this.camera.lookAt(lookTarget);
    } else if (this.mode === 'GOAL_THIRD') {
      this._goalElapsed += safeDt;
      cart.root.updateMatrixWorld(true);
      // トロッコの斜め横上から前方の大宝箱の中身（金貨・宝石・紙吹雪）までくっきり見渡す祝福アングル
      const desiredPos = new THREE.Vector3(2.8, 3.6, 2.6);
      cart.root.localToWorld(desiredPos);
      const lookTarget = new THREE.Vector3(0, 1.45, -5.6);
      cart.root.localToWorld(lookTarget);

      this.camera.position.lerp(desiredPos, Math.min(1, safeDt * 5.0));
      this.camera.lookAt(lookTarget);
    }
  }
}
