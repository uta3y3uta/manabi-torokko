import * as THREE from 'three';

/**
 * トロッコ3Dモデル（一人称視点の前のふち・手すり・ランタン ＋ 三人称車体・車輪）
 * および走行姿勢・傾き・継ぎ目振動・放物線回転落下の物理制御
 */
export class MineCart {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.bodyPivot = new THREE.Group(); // サスペンション・選択時の傾き用ピボット
    this.root.add(this.bodyPivot);
    this.scene.add(this.root);

    this.wheels = [];
    this.lanternPivot = null;
    this.headLight = null;

    this._buildModel();
    this.resetPhysics();
  }

  resetPhysics() {
    this.speed = 0;
    this.wheelAngle = 0;
    this.extraRoll = 0;
    this.extraRollVel = 0;
    this.suspY = 0;
    this.suspVel = 0;
    this.lanternSwing = 0;
    this.distanceAccumulator = 0;
    this._nextJointDist = 4.5;

    // 自由落下状態用
    this.isFreeFalling = false;
    this.fallVelocity = new THREE.Vector3();
    this.fallAngularVel = new THREE.Vector3();

    this.bodyPivot.position.set(0, 0, 0);
    this.bodyPivot.rotation.set(0, 0, 0);
  }

  _buildModel() {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x8d5228,
      roughness: 0.78,
      metalness: 0.08,
      flatShading: true
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0x563117,
      roughness: 0.85,
      metalness: 0.06,
      flatShading: true
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      roughness: 0.45,
      metalness: 0.75,
      flatShading: true
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9a441,
      roughness: 0.35,
      metalness: 0.8,
      flatShading: true
    });
    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffe49c,
      emissive: 0xffaa33,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      flatShading: true
    });

    // シャーシ台枠（root直下：車輪と一緒にレールに乗る）
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.14, 1.92), ironMat);
    chassis.position.set(0, 0.34, 0);
    this.root.add(chassis);

    // 4つの鉄車輪
    const wheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.11, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.14, 6);
    hubGeo.rotateZ(Math.PI / 2);

    for (const wz of [-0.62, 0.62]) {
      for (const wx of [-0.58, 0.58]) {
        const wGroup = new THREE.Group();
        wGroup.position.set(wx, 0.36, wz);
        wGroup.add(new THREE.Mesh(wheelGeo, ironMat));
        wGroup.add(new THREE.Mesh(hubGeo, brassMat));
        this.root.add(wGroup);
        this.wheels.push(wGroup);
      }
    }

    // トロッコ木箱ボディ（一人称で視界下部にちょうど前のふちと手すりが入る寸法）
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.09, 1.82), darkWoodMat);
    floor.position.set(0, 0.44, 0);
    this.bodyPivot.add(floor);

    // 前パネル（プレイヤー正面に見える木板＋上ふちトリム＋リベット）
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.58, 0.1), woodMat);
    frontWall.position.set(0, 0.74, -0.88);
    frontWall.rotation.x = 0.08;
    this.bodyPivot.add(frontWall);

    const frontRim = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.09, 0.15), ironMat);
    frontRim.position.set(0, 1.03, -0.9);
    this.bodyPivot.add(frontRim);

    // 前ふちの真鍮リベット（一人称画面でディテール感と傾きの基準になる！）
    const rivetGeo = new THREE.SphereGeometry(0.028, 6, 5);
    for (const rx of [-0.52, -0.26, 0, 0.26, 0.52]) {
      const rivet = new THREE.Mesh(rivetGeo, brassMat);
      rivet.position.set(rx, 1.03, -0.82);
      this.bodyPivot.add(rivet);
    }

    // 後パネルと左右パネル
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.58, 0.1), woodMat);
    backWall.position.set(0, 0.74, 0.88);
    this.bodyPivot.add(backWall);

    for (const sx of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 1.8), woodMat);
      sideWall.position.set(sx * 0.62, 0.73, 0);
      sideWall.rotation.z = -sx * 0.06;
      this.bodyPivot.add(sideWall);

      const sideRim = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 1.86), ironMat);
      sideRim.position.set(sx * 0.65, 1.01, 0);
      this.bodyPivot.add(sideRim);
    }

    // 一人称視点で握る前方の手すりバー（Grab Bar）
    const barGroup = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(0.026, 0.028, 0.18, 7);
    for (const px of [-0.42, 0.42]) {
      const post = new THREE.Mesh(postGeo, ironMat);
      post.position.set(px, 1.11, -0.78);
      post.rotation.x = 0.2;
      barGroup.add(post);
    }
    const handleGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.92, 8);
    handleGeo.rotateZ(Math.PI / 2);
    const handle = new THREE.Mesh(handleGeo, brassMat);
    handle.position.set(0, 1.19, -0.76);
    barGroup.add(handle);
    this.bodyPivot.add(barGroup);

    // 右前コーナーに揺れる小さな鉱山ランタン
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.18), ironMat);
    hook.position.set(0.58, 1.12, -0.95);
    this.bodyPivot.add(hook);

    this.lanternPivot = new THREE.Group();
    this.lanternPivot.position.set(0.58, 1.18, -1.02);
    const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.09, 6), ironMat);
    lCap.position.y = -0.06;
    const lCore = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.14, 6), lanternGlowMat);
    lCore.position.y = -0.15;
    this.lanternPivot.add(lCap, lCore);
    this.bodyPivot.add(this.lanternPivot);

    // トロッコ前方を照らすヘッドライト（暗い洞窟や看板・レールをクリアに照らす）
    this.headLight = new THREE.PointLight(0xffcf87, 32, 36, 1.35);
    this.headLight.position.set(0, 1.55, -1.1);
    this.bodyPivot.add(this.headLight);
  }

  /**
   * 左右を選択した瞬間にその側へグッと車体を傾けるインパルスを与える
   */
  triggerChoiceLean(side) {
    // bodyPivotのローカルZ回転: 左傾きは +Z，右傾きは -Z
    // (ローカル前方が -Z，上が +Y，右が +X のため，+Z回転で +Y が -X=左へ傾く！)
    const dir = side === 'left' ? 1 : -1;
    this.extraRoll = dir * 0.22;
    this.extraRollVel = dir * 0.65;
  }

  /**
   * レールフレームに沿ってトロッコの位置・姿勢・サスペンションを更新
   */
  placeOnFrame(frame, dt, currentSpeed, gentleMode = false, onJoint = null) {
    this.isFreeFalling = false;
    this.speed = currentSpeed;

    const back = frame.tangent.clone().negate();
    const basis = new THREE.Matrix4().makeBasis(frame.right, frame.up, back);
    this.root.position.copy(frame.pos);
    this.root.quaternion.setFromRotationMatrix(basis);

    // 車輪の回転
    const ds = currentSpeed * dt;
    this.wheelAngle -= ds / 0.22;
    for (const w of this.wheels) {
      w.rotation.x = this.wheelAngle;
    }

    // レールの継ぎ目「ガタン」振動
    this.distanceAccumulator += ds;
    if (this.distanceAccumulator >= this._nextJointDist) {
      this.distanceAccumulator -= this._nextJointDist;
      const amp = gentleMode ? 0.012 : 0.032;
      this.suspVel += amp * Math.min(1.4, currentSpeed / 10) * 14;
      if (onJoint) onJoint(currentSpeed);
    }

    // サスペンションバネ減衰
    const safeDt = Math.min(0.05, dt);
    this.suspVel += (-180 * this.suspY - 18 * this.suspVel) * safeDt;
    this.suspY += this.suspVel * safeDt;

    // 選択傾きのバネ減衰
    this.extraRollVel += (-38 * this.extraRoll - 7.5 * this.extraRollVel) * safeDt;
    this.extraRoll += this.extraRollVel * safeDt;

    const rollFactor = gentleMode ? 0.45 : 1.0;
    this.bodyPivot.position.y = this.suspY;
    this.bodyPivot.rotation.set(0, 0, this.extraRoll * rollFactor);

    // ランタンの揺れ
    if (this.lanternPivot) {
      this.lanternSwing += safeDt * (3.5 + currentSpeed * 0.35);
      const swingAmp = gentleMode ? 0.06 : 0.16;
      this.lanternPivot.rotation.z =
        -this.extraRoll * 0.8 + Math.sin(this.lanternSwing) * swingAmp * Math.min(1, currentSpeed / 14);
      this.lanternPivot.rotation.x = Math.cos(this.lanternSwing * 0.8) * swingAmp * 0.5;
    }
  }

  /**
   * 大落下からの下段レール着地時に深いサスペンション沈み込みを与える
   */
  triggerLandingImpact(gentleMode = false) {
    this.suspY = gentleMode ? -0.05 : -0.14;
    this.suspVel = gentleMode ? -0.4 : -1.1;
  }

  /**
   * 最後から2問目の大落下ダイブ中の空中軌道配置
   */
  placeInBigDropAir(dropParams, airTime, dt) {
    const { cliffPos, dir, yaw, horizSpeed, upInit, gravity } = dropParams;
    const distH = horizSpeed * airTime;
    const dy = upInit * airTime - 0.5 * gravity * airTime * airTime;
    const vy = upInit - gravity * airTime;

    this.root.position
      .copy(cliffPos)
      .addScaledVector(dir, distH)
      .add(new THREE.Vector3(0, dy, 0));

    const pitch = Math.max(-0.58, Math.min(0.2, Math.atan2(vy, horizSpeed)));
    const forward = new THREE.Vector3(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch)
    ).normalize();
    const r0 = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const u0 = new THREE.Vector3().crossVectors(r0, forward).normalize();
    const basis = new THREE.Matrix4().makeBasis(r0, u0, forward.clone().negate());
    this.root.quaternion.setFromRotationMatrix(basis);

    this.speed = Math.hypot(horizSpeed, vy);
    for (const w of this.wheels) {
      w.rotation.x -= 16 * Math.min(0.05, dt);
    }
  }

  /**
   * 断絶レール端から奈落への自由落下を開始する
   */
  startFreeFall(exitFrame, exitSpeed) {
    this.isFreeFalling = true;
    // 飛び出しの初速（少しだけ前方にふわっと浮いてから奈落へ放物線落下するとコミカルで気持ちいい！）
    this.fallVelocity
      .copy(exitFrame.tangent)
      .multiplyScalar(Math.max(9, exitSpeed * 0.82))
      .add(new THREE.Vector3(0, 2.6, 0));

    // コミカルな回転（前転＋横スピン）
    this.fallAngularVel.set(-1.85, 0.85, 1.35);
  }

  /**
   * 自由落下中の位置・回転更新
   */
  updateFreeFall(dt) {
    if (!this.isFreeFalling) return;
    const safeDt = Math.min(0.05, dt);
    this.fallVelocity.y -= 21.5 * safeDt;
    this.root.position.addScaledVector(this.fallVelocity, safeDt);

    this.root.rotateX(this.fallAngularVel.x * safeDt);
    this.root.rotateY(this.fallAngularVel.y * safeDt);
    this.root.rotateZ(this.fallAngularVel.z * safeDt);

    for (const w of this.wheels) {
      w.rotation.x -= 14 * safeDt;
    }
  }

  /**
   * 一人称カメラの目のワールド位置と基準クォータニオンを取得
   */
  getFirstPersonPose(outPos, outQuat) {
    this.root.updateMatrixWorld(true);
    // 座席目の位置（画面下部に前の木枠ふち y=1.03, z=-0.9 と手すり y=1.19, z=-0.76 がちょうど映るベスト座標）
    outPos.set(0, 1.56, 0.16);
    this.bodyPivot.localToWorld(outPos);
    this.bodyPivot.getWorldQuaternion(outQuat);
  }
}
