import * as THREE from 'three';

/**
 * 問題インデックスと総問題数(3〜10問)から5つのステージテーマを決定する
 * 5問時: 0=溶岩, 1=水晶, 2=夕焼け渓谷, 3=地底湖(大落下), 4=古代神殿 → 宝の部屋
 */
export function getStageThemeId(qIndex, totalQuestions) {
  if (totalQuestions <= 1) return 'ancient_temple';
  if (qIndex >= totalQuestions - 1) return 'ancient_temple';
  if (qIndex === totalQuestions - 2) return 'underground_lake';
  if (qIndex === 0) return 'lava_cave';

  // 中間問題 (1 .. totalQuestions - 3) を 水晶の洞窟 と 夕焼けの渓谷 に均等割り当て
  const midCount = Math.max(1, totalQuestions - 3);
  const midProgress = (qIndex - 1) / midCount;
  return midProgress < 0.5 ? 'crystal_cave' : 'sunset_canyon';
}

export const STAGE_THEMES = {
  lava_cave: {
    id: 'lava_cave',
    name: '溶岩の洞窟',
    bgHex: 0x161426,
    fogHex: 0x191324,
    fogDensity: 0.0155,
    hemiSky: 0x6f86d6,
    hemiGround: 0xe85d1a,
    dirColor: 0xffdfb0,
    rimColor: 0xff6b2b,
    particleHex: 0xff8c2b,
    openSky: false
  },
  crystal_cave: {
    id: 'crystal_cave',
    name: '光る水晶の洞窟',
    bgHex: 0x0f1b38,
    fogHex: 0x112042,
    fogDensity: 0.0145,
    hemiSky: 0x64dfdf,
    hemiGround: 0x7209b7,
    dirColor: 0xd8f3ff,
    rimColor: 0x4cc9f0,
    particleHex: 0x72efdd,
    openSky: false
  },
  sunset_canyon: {
    id: 'sunset_canyon',
    name: '夕焼けの渓谷にかかる木の橋',
    bgHex: 0xd96b38,
    fogHex: 0x8f3f49,
    fogDensity: 0.0095,
    hemiSky: 0xffb563,
    hemiGround: 0x3b2854,
    dirColor: 0xffe0a3,
    rimColor: 0xff758f,
    particleHex: 0xffe599,
    openSky: true
  },
  underground_lake: {
    id: 'underground_lake',
    name: '地底湖',
    bgHex: 0x0b2536,
    fogHex: 0x0c293d,
    fogDensity: 0.0135,
    hemiSky: 0x48cae4,
    hemiGround: 0x184e77,
    dirColor: 0xcaf0f8,
    rimColor: 0x00b4d8,
    particleHex: 0x80ffdb,
    openSky: false
  },
  ancient_temple: {
    id: 'ancient_temple',
    name: '古代遺跡の神殿',
    bgHex: 0x221b15,
    fogHex: 0x261e16,
    fogDensity: 0.0145,
    hemiSky: 0xffd166,
    hemiGround: 0x5c3d1e,
    dirColor: 0xffe8b3,
    rimColor: 0x4ea8de,
    particleHex: 0xffd166,
    openSky: false
  }
};

/**
 * 5つのステージ景観・洞窟/渓谷/神殿ジオメトリ・スタート門・宝の部屋・ライティング管理
 */
export class StageManager {
  constructor(scene) {
    this.scene = scene;
    this.currentThemeId = 'lava_cave';

    this.bgColor = new THREE.Color(STAGE_THEMES.lava_cave.bgHex);
    this._targetBg = new THREE.Color(STAGE_THEMES.lava_cave.bgHex);
    this._targetFog = new THREE.Color(STAGE_THEMES.lava_cave.fogHex);
    this._targetFogDensity = STAGE_THEMES.lava_cave.fogDensity;

    this.scene.background = this.bgColor;
    this.scene.fog = new THREE.FogExp2(STAGE_THEMES.lava_cave.fogHex, this._targetFogDensity);

    // ライティング: Hemisphere + 暖色キーライト + 寒色リムライト
    this.hemiLight = new THREE.HemisphereLight(0x7896e8, 0xd9652b, 1.38);
    this.scene.add(this.hemiLight);
    this._targetHemiSky = new THREE.Color(STAGE_THEMES.lava_cave.hemiSky);
    this._targetHemiGround = new THREE.Color(STAGE_THEMES.lava_cave.hemiGround);

    this.dirLight = new THREE.DirectionalLight(0xffe4bd, 1.38);
    this.dirLight.position.set(14, 28, 18);
    this.scene.add(this.dirLight);
    this._targetDir = new THREE.Color(STAGE_THEMES.lava_cave.dirColor);

    this.rimLight = new THREE.DirectionalLight(0x5b8cff, 0.8);
    this.rimLight.position.set(-18, 14, -20);
    this.scene.add(this.rimLight);
    this._targetRim = new THREE.Color(STAGE_THEMES.lava_cave.rimColor);

    // 共有マテリアル（すべてフラットシェーディングのローポリ調）
    this.materials = {
      caveWall: new THREE.MeshStandardMaterial({
        color: 0x39456b,
        roughness: 0.86,
        metalness: 0.08,
        flatShading: true
      }),
      crystalWall: new THREE.MeshStandardMaterial({
        color: 0x283566,
        roughness: 0.78,
        metalness: 0.14,
        flatShading: true
      }),
      canyonRock: new THREE.MeshStandardMaterial({
        color: 0xa44a2f,
        roughness: 0.9,
        metalness: 0.04,
        flatShading: true
      }),
      lakeWall: new THREE.MeshStandardMaterial({
        color: 0x1e4d5c,
        roughness: 0.82,
        metalness: 0.08,
        flatShading: true
      }),
      templeStone: new THREE.MeshStandardMaterial({
        color: 0x8c6d46,
        roughness: 0.84,
        metalness: 0.1,
        flatShading: true
      }),
      tunnelDarkWall: new THREE.MeshStandardMaterial({
        color: 0x1c2238,
        roughness: 0.92,
        metalness: 0.05,
        flatShading: true
      }),
      lava: new THREE.MeshStandardMaterial({
        color: 0xff4500,
        emissive: 0xff5208,
        emissiveIntensity: 1.35,
        roughness: 0.4,
        flatShading: true
      }),
      water: new THREE.MeshStandardMaterial({
        color: 0x0e87ab,
        emissive: 0x0b5878,
        emissiveIntensity: 0.85,
        roughness: 0.22,
        metalness: 0.25,
        flatShading: true
      }),
      crystalCyan: new THREE.MeshStandardMaterial({
        color: 0x56f0ff,
        emissive: 0x1cb5e0,
        emissiveIntensity: 1.3,
        roughness: 0.18,
        metalness: 0.2,
        flatShading: true
      }),
      crystalMagenta: new THREE.MeshStandardMaterial({
        color: 0xf756cf,
        emissive: 0xb5179e,
        emissiveIntensity: 1.2,
        roughness: 0.2,
        metalness: 0.2,
        flatShading: true
      }),
      glowMushroom: new THREE.MeshStandardMaterial({
        color: 0x64dfdf,
        emissive: 0x2ec4b6,
        emissiveIntensity: 1.3,
        roughness: 0.3,
        flatShading: true
      }),
      sunsetSun: new THREE.MeshBasicMaterial({
        color: 0xffd166
      }),
      woodTimber: new THREE.MeshStandardMaterial({
        color: 0x5c3a21,
        roughness: 0.88,
        metalness: 0.05,
        flatShading: true
      }),
      ironDark: new THREE.MeshStandardMaterial({
        color: 0x3a404f,
        roughness: 0.55,
        metalness: 0.65,
        flatShading: true
      }),
      torchFlame: new THREE.MeshStandardMaterial({
        color: 0xffc857,
        emissive: 0xff7b1c,
        emissiveIntensity: 1.8,
        roughness: 0.3,
        flatShading: true
      }),
      templeFlame: new THREE.MeshStandardMaterial({
        color: 0x72efdd,
        emissive: 0x00b4d8,
        emissiveIntensity: 1.8,
        roughness: 0.25,
        flatShading: true
      }),
      gold: new THREE.MeshStandardMaterial({
        color: 0xffcf40,
        emissive: 0x996500,
        emissiveIntensity: 0.42,
        roughness: 0.32,
        metalness: 0.75,
        flatShading: true
      }),
      treasureChestWood: new THREE.MeshStandardMaterial({
        color: 0x7c3f18,
        roughness: 0.75,
        metalness: 0.1,
        flatShading: true
      }),
      gemCyan: new THREE.MeshStandardMaterial({
        color: 0x45f0ff,
        emissive: 0x12a8cc,
        emissiveIntensity: 1.15,
        roughness: 0.2,
        flatShading: true
      })
    };

    // 共有インスタンス用ジオメトリ
    this.torchStickGeo = new THREE.CylinderGeometry(0.06, 0.04, 0.75, 5);
    this.torchFlameGeo = new THREE.OctahedronGeometry(0.2, 0);
    this.archPillarGeo = new THREE.BoxGeometry(0.55, 5.2, 0.55);
    this.archBeamGeo = new THREE.BoxGeometry(6.2, 0.55, 0.62);

    this.crystalGeo = new THREE.ConeGeometry(0.45, 2.5, 6);
    this.stalactiteGeo = new THREE.ConeGeometry(0.55, 3.2, 6);
    this.stalactiteGeo.rotateX(Math.PI); // 下向き鍾乳石
    this.mushroomCapGeo = new THREE.ConeGeometry(0.52, 0.44, 7);
    this.templeColumnGeo = new THREE.BoxGeometry(0.92, 6.4, 0.92);
    this.canyonPillarGeo = new THREE.DodecahedronGeometry(4.2, 0);
  }

  /** 目標ステージテーマを切り替え（毎フレーム updateLighting で滑らかに補間） */
  setTheme(themeId, immediate = false) {
    const t = STAGE_THEMES[themeId] || STAGE_THEMES.lava_cave;
    this.currentThemeId = t.id;
    this._targetBg.setHex(t.bgHex);
    this._targetFog.setHex(t.fogHex);
    this._targetFogDensity = t.fogDensity;
    this._targetHemiSky.setHex(t.hemiSky);
    this._targetHemiGround.setHex(t.hemiGround);
    this._targetDir.setHex(t.dirColor);
    this._targetRim.setHex(t.rimColor);

    if (immediate) {
      this.bgColor.copy(this._targetBg);
      this.scene.fog.color.copy(this._targetFog);
      this.scene.fog.density = this._targetFogDensity;
      this.hemiLight.color.copy(this._targetHemiSky);
      this.hemiLight.groundColor.copy(this._targetHemiGround);
      this.dirLight.color.copy(this._targetDir);
      this.rimLight.color.copy(this._targetRim);
    }
  }

  updateLighting(dt, qualityTier = 'high') {
    const k = Math.min(1, dt * 2.4);
    this.bgColor.lerp(this._targetBg, k);
    this.scene.fog.color.lerp(this._targetFog, k);
    // 低画質時は少しフォグを濃くして遠景負荷を抑える
    const densityBoost = qualityTier === 'low' ? 1.18 : 1.0;
    this.scene.fog.density += (this._targetFogDensity * densityBoost - this.scene.fog.density) * k;
    this.hemiLight.color.lerp(this._targetHemiSky, k);
    this.hemiLight.groundColor.lerp(this._targetHemiGround, k);
    this.dirLight.color.lerp(this._targetDir, k);
    this.rimLight.color.lerp(this._targetRim, k);
  }

  getWallMaterialForTheme(themeId) {
    if (themeId === 'crystal_cave') return this.materials.crystalWall;
    if (themeId === 'sunset_canyon') return this.materials.canyonRock;
    if (themeId === 'underground_lake') return this.materials.lakeWall;
    if (themeId === 'ancient_temple') return this.materials.templeStone;
    return this.materials.caveWall;
  }

  /**
   * 曲線サンプル列に沿ってローポリ洞窟／渓谷メッシュ（内向き法線・1 Draw Call）を生成
   */
  createCaveTube(frames, options = {}) {
    const {
      radiusX = 6.2,
      radiusY = 5.4,
      floorY = -1.6,
      radialSegments = 9,
      noiseAmp = 0.85,
      darkTunnel = false,
      seedOffset = 1,
      openBottom = false,
      openTop = false,
      wallMaterial = null
    } = options;

    const ringCount = frames.length;
    if (ringCount < 2) return null;

    const positions = [];
    const indices = [];
    const ptsPerRing = radialSegments + 1;

    for (let i = 0; i < ringCount; i++) {
      const f = frames[i];
      for (let j = 0; j < ptsPerRing; j++) {
        let t;
        if (openTop) {
          // 夕焼けの渓谷：上が大きく開けたU字型の渓谷断崖（0.82π 〜 2.18π）
          t = 0.82 * Math.PI + (j / radialSegments) * (1.36 * Math.PI);
        } else if (openBottom) {
          t = -0.22 * Math.PI + (j / radialSegments) * (1.44 * Math.PI);
        } else {
          t = (j / radialSegments) * Math.PI * 2;
        }

        const hash = Math.sin((i + seedOffset) * 12.9898 + j * 78.233) * 43758.5453;
        const n = (hash - Math.floor(hash)) * 2 - 1;
        const endFade = i === 0 || i === ringCount - 1 ? 0.25 : 1.0;

        const lx = Math.cos(t) * (radiusX + n * noiseAmp * endFade);
        let ly = Math.sin(t) * (radiusY + n * noiseAmp * 0.8 * endFade) + (openTop ? 4.5 : 1.4);

        if (!openBottom && !openTop && ly < floorY) {
          ly = floorY + n * 0.22 * endFade;
        }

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

    const mat = darkTunnel
      ? this.materials.tunnelDarkWall
      : wallMaterial || this.materials.caveWall;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.ownGeo = true;
    return mesh;
  }

  /**
   * テーマに応じたステージ固有の装飾メッシュ群（InstancedMesh中心）を区間グループに配置する
   */
  decorateBiomeSegment(group, frames, themeId = 'lava_cave', wallOffset = 4.6) {
    if (!frames || frames.length < 3) return;

    if (themeId === 'crystal_cave') {
      this._populateCrystals(group, frames, wallOffset);
      return;
    }
    if (themeId === 'sunset_canyon') {
      this._populateCanyonScenery(group, frames);
      return;
    }
    if (themeId === 'underground_lake') {
      this._populateLakeCavern(group, frames, wallOffset);
      return;
    }
    if (themeId === 'ancient_temple') {
      this._populateTempleColumns(group, frames, wallOffset);
      return;
    }
    // デフォルト: ①溶岩の洞窟（たいまつ ＋ 線路から少し離れた左右の溝に波打つ赤い溶岩流を配置！）
    this.populateTorches(group, frames, 3, wallOffset);
    const mid = frames[Math.floor(frames.length / 2)];
    if (mid) {
      for (const side of [-1, 1]) {
        const streamGeo = new THREE.PlaneGeometry(2.2, frames.length * 2.2, 4, 10);
        streamGeo.rotateX(-Math.PI / 2);
        const posAttr = streamGeo.attributes.position;
        for (let vi = 0; vi < posAttr.count; vi++) {
          const vx = posAttr.getX(vi);
          const vz = posAttr.getZ(vi);
          posAttr.setY(vi, Math.sin(vx * 1.8 + vz * 0.55) * 0.22);
        }
        streamGeo.computeVertexNormals();
        const stream = new THREE.Mesh(streamGeo, this.materials.lava);
        stream.position
          .copy(mid.pos)
          .addScaledVector(mid.right, side * (wallOffset - 0.85))
          .add(new THREE.Vector3(0, -1.32, 0));
        stream.rotation.y = mid.yaw;
        stream.userData.ownGeo = true;
        group.add(stream);
      }
    }
  }

  /** ② 光る水晶の洞窟：シアン＆マゼンタの発光クリスタル群 */
  _populateCrystals(group, frames, wallOffset) {
    const cyanList = [];
    const magList = [];
    for (let i = 1; i < frames.length - 1; i += 2) {
      const f = frames[i];
      for (const side of [-1, 1]) {
        const item = { f, side, idx: i };
        if ((i + (side > 0 ? 1 : 0)) % 3 === 0) magList.push(item);
        else cyanList.push(item);
      }
    }

    const dummy = new THREE.Object3D();
    const placeList = (list, mat) => {
      if (list.length === 0) return;
      const inst = new THREE.InstancedMesh(this.crystalGeo, mat, list.length * 2);
      list.forEach(({ f, side, idx }, k) => {
        for (let sub = 0; sub < 2; sub++) {
          dummy.position
            .copy(f.pos)
            .addScaledVector(f.right, side * (wallOffset - 0.3 + sub * 0.35))
            .addScaledVector(f.up, -0.4 + sub * 1.1);
          dummy.rotation.set(
            (sub - 0.5) * 0.35,
            idx * 0.8 + sub,
            -side * (0.42 + sub * 0.22)
          );
          const sc = 0.75 + ((idx + sub) % 3) * 0.32;
          dummy.scale.set(sc, sc * (1.0 + sub * 0.25), sc);
          dummy.updateMatrix();
          inst.setMatrixAt(k * 2 + sub, dummy.matrix);
        }
      });
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    };

    placeList(cyanList, this.materials.crystalCyan);
    placeList(magList, this.materials.crystalMagenta);

    const mid = frames[Math.floor(frames.length / 2)];
    if (mid) {
      const light = new THREE.PointLight(0x4cc9f0, 26, 30, 1.4);
      light.position.copy(mid.pos).addScaledVector(mid.up, 2.8);
      group.add(light);
    }
  }

  /** ③ 夕焼けの渓谷にかかる木の橋：切り立つメサ岩山と大きな夕陽 */
  _populateCanyonScenery(group, frames) {
    const peaks = [];
    for (let i = 1; i < frames.length - 1; i += 3) {
      for (const side of [-1, 1]) {
        peaks.push({ f: frames[i], side, i });
      }
    }
    if (peaks.length > 0) {
      const inst = new THREE.InstancedMesh(
        this.canyonPillarGeo,
        this.materials.canyonRock,
        peaks.length
      );
      const dummy = new THREE.Object3D();
      peaks.forEach(({ f, side, i }, idx) => {
        dummy.position
          .copy(f.pos)
          .addScaledVector(f.right, side * (9.5 + (i % 3) * 2.4))
          .add(new THREE.Vector3(0, -3.5 + (i % 4) * 1.1, 0));
        dummy.rotation.set(0, i * 0.6, 0);
        dummy.scale.set(1.1, 2.6 + (i % 3) * 0.7, 1.1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    }

    // 渓谷の正面遥か奥に輝く大きな夕陽ディスク
    const last = frames[frames.length - 1];
    if (last) {
      const sunGeo = new THREE.CircleGeometry(14, 14);
      const sun = new THREE.Mesh(sunGeo, this.materials.sunsetSun);
      sun.position
        .copy(last.pos)
        .addScaledVector(last.tangent, 85)
        .add(new THREE.Vector3(0, 22, 0));
      sun.lookAt(frames[0].pos);
      sun.userData.ownGeo = true;
      group.add(sun);
    }
  }

  /** ④ 地底湖：天井の鍾乳石と発光きのこ＋水面 */
  _populateLakeCavern(group, frames, wallOffset) {
    const items = [];
    for (let i = 1; i < frames.length - 1; i += 2) {
      items.push({ f: frames[i], side: i % 2 === 0 ? -1 : 1, i });
    }
    if (items.length > 0) {
      const stal = new THREE.InstancedMesh(
        this.stalactiteGeo,
        this.materials.lakeWall,
        items.length
      );
      const mush = new THREE.InstancedMesh(
        this.mushroomCapGeo,
        this.materials.glowMushroom,
        items.length
      );
      const dummy = new THREE.Object3D();
      items.forEach(({ f, side, i }, idx) => {
        dummy.position
          .copy(f.pos)
          .addScaledVector(f.right, side * (1.8 + (i % 3) * 1.1))
          .addScaledVector(f.up, 5.4);
        dummy.rotation.set(0, i, 0);
        dummy.scale.setScalar(0.8 + (i % 3) * 0.25);
        dummy.updateMatrix();
        stal.setMatrixAt(idx, dummy.matrix);

        dummy.position
          .copy(f.pos)
          .addScaledVector(f.right, side * (wallOffset - 0.6))
          .addScaledVector(f.up, 0.35);
        dummy.scale.setScalar(0.9 + (i % 2) * 0.4);
        dummy.updateMatrix();
        mush.setMatrixAt(idx, dummy.matrix);
      });
      stal.instanceMatrix.needsUpdate = true;
      mush.instanceMatrix.needsUpdate = true;
      group.add(stal, mush);
    }

    const mid = frames[Math.floor(frames.length / 2)];
    if (mid) {
      const light = new THREE.PointLight(0x48cae4, 26, 30, 1.4);
      light.position.copy(mid.pos).addScaledVector(mid.up, 2.5);
      group.add(light);
    }
  }

  /** ⑤ 古代遺跡の神殿：立ち並ぶ神殿石柱＋黄金の柱頭＋神秘の青い炎 */
  _populateTempleColumns(group, frames, wallOffset) {
    const placements = [];
    for (let i = 1; i < frames.length - 1; i += 2) {
      for (const side of [-1, 1]) {
        placements.push({ f: frames[i], side });
      }
    }
    if (placements.length === 0) return;

    const cols = new THREE.InstancedMesh(
      this.templeColumnGeo,
      this.materials.templeStone,
      placements.length
    );
    const braziers = new THREE.InstancedMesh(
      this.mushroomCapGeo,
      this.materials.gold,
      placements.length
    );
    const flames = new THREE.InstancedMesh(
      this.torchFlameGeo,
      this.materials.templeFlame,
      placements.length
    );
    const dummy = new THREE.Object3D();
    const basis = new THREE.Matrix4();
    const back = new THREE.Vector3();

    placements.forEach(({ f, side }, idx) => {
      back.copy(f.tangent).negate();
      basis.makeBasis(f.right, f.up, back);

      dummy.position
        .copy(f.pos)
        .addScaledVector(f.right, side * (wallOffset - 0.2))
        .addScaledVector(f.up, 2.0);
      dummy.rotation.setFromRotationMatrix(basis);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cols.setMatrixAt(idx, dummy.matrix);

      // 黄金のかがり火鉢（下向きコーンで杯型にする）
      dummy.position
        .copy(f.pos)
        .addScaledVector(f.right, side * (wallOffset - 0.85))
        .addScaledVector(f.up, 1.88);
      dummy.rotation.set(Math.PI, 0, 0);
      dummy.scale.set(0.85, 0.9, 0.85);
      dummy.updateMatrix();
      braziers.setMatrixAt(idx, dummy.matrix);

      dummy.position
        .copy(f.pos)
        .addScaledVector(f.right, side * (wallOffset - 0.85))
        .addScaledVector(f.up, 2.25);
      dummy.rotation.set(0, idx * 0.5, 0);
      dummy.scale.setScalar(1.35);
      dummy.updateMatrix();
      flames.setMatrixAt(idx, dummy.matrix);
    });
    cols.instanceMatrix.needsUpdate = true;
    braziers.instanceMatrix.needsUpdate = true;
    flames.instanceMatrix.needsUpdate = true;
    group.add(cols, braziers, flames);

    const mid = frames[Math.floor(frames.length / 2)];
    if (mid) {
      const light = new THREE.PointLight(0xffd166, 28, 32, 1.4);
      light.position.copy(mid.pos).addScaledVector(mid.up, 3.2);
      group.add(light);
    }
  }

  /**
   * 洞窟側壁のたいまつ群（InstancedMesh × 2）と暖色ライトを生成
   */
  populateTorches(group, frames, step = 4, wallOffset = 4.5) {
    const placements = [];
    for (let i = 1; i < frames.length - 1; i += step) {
      const f = frames[i];
      for (const side of [-1, 1]) {
        placements.push({ f, side });
      }
    }
    if (placements.length === 0) return;

    const sticks = new THREE.InstancedMesh(
      this.torchStickGeo,
      this.materials.woodTimber,
      placements.length
    );
    const flames = new THREE.InstancedMesh(
      this.torchFlameGeo,
      this.materials.torchFlame,
      placements.length
    );

    const dummy = new THREE.Object3D();
    const basis = new THREE.Matrix4();
    const back = new THREE.Vector3();

    placements.forEach(({ f, side }, idx) => {
      back.copy(f.tangent).negate();
      basis.makeBasis(f.right, f.up, back);

      dummy.position
        .copy(f.pos)
        .addScaledVector(f.right, side * wallOffset)
        .addScaledVector(f.up, 2.1);
      dummy.rotation.setFromRotationMatrix(basis);
      dummy.rotateZ(-side * 0.35);
      dummy.updateMatrix();
      sticks.setMatrixAt(idx, dummy.matrix);

      dummy.position
        .copy(f.pos)
        .addScaledVector(f.right, side * (wallOffset - 0.16))
        .addScaledVector(f.up, 2.52);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.updateMatrix();
      flames.setMatrixAt(idx, dummy.matrix);
    });

    sticks.instanceMatrix.needsUpdate = true;
    flames.instanceMatrix.needsUpdate = true;
    group.add(sticks, flames);

    const mid = frames[Math.floor(frames.length / 2)];
    if (mid) {
      const light = new THREE.PointLight(0xff7b29, 20, 28, 1.5);
      light.position.copy(mid.pos).addScaledVector(mid.up, 3.0);
      group.add(light);
    }
  }

  /**
   * 谷底の溶岩川／水面メッシュを生成
   */
  createLavaStream(centerPos, width = 26, length = 70, dropY = -12, isWater = false) {
    const geo = new THREE.PlaneGeometry(width, length, 6, 10);
    geo.rotateX(-Math.PI / 2);
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      posAttr.setY(i, Math.sin(x * 0.5 + z * 0.25) * 0.35);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      isWater ? this.materials.water : this.materials.lava
    );
    mesh.position.set(centerPos.x, centerPos.y + dropY, centerPos.z);
    mesh.userData.ownGeo = true;
    return mesh;
  }

  /**
   * 木組みの坑道サポート門
   */
  createTimberArch(frame, width = 5.4, height = 4.6) {
    const arch = new THREE.Group();
    const back = frame.tangent.clone().negate();
    const m = new THREE.Matrix4().makeBasis(frame.right, frame.up, back);
    arch.position.copy(frame.pos);
    arch.quaternion.setFromRotationMatrix(m);

    const leftP = new THREE.Mesh(this.archPillarGeo, this.materials.woodTimber);
    leftP.position.set(-width * 0.5, height * 0.42, 0);
    const rightP = new THREE.Mesh(this.archPillarGeo, this.materials.woodTimber);
    rightP.position.set(width * 0.5, height * 0.42, 0);

    const topB = new THREE.Mesh(this.archBeamGeo, this.materials.woodTimber);
    topB.scale.x = (width + 1.0) / 6.2;
    topB.position.set(0, height * 0.95, 0);

    arch.add(leftP, rightP, topB);
    return arch;
  }

  /**
   * スタート地点の観音開きゲート
   */
  createStartGate(frame) {
    const gateGroup = new THREE.Group();
    const back = frame.tangent.clone().negate();
    const m = new THREE.Matrix4().makeBasis(frame.right, frame.up, back);
    gateGroup.position.copy(frame.pos);
    gateGroup.quaternion.setFromRotationMatrix(m);

    const frameArch = this.createTimberArch(
      {
        pos: new THREE.Vector3(),
        right: new THREE.Vector3(1, 0, 0),
        up: new THREE.Vector3(0, 1, 0),
        tangent: new THREE.Vector3(0, 0, -1)
      },
      5.6,
      5.0
    );
    gateGroup.add(frameArch);

    const doorGeo = new THREE.BoxGeometry(2.55, 4.3, 0.24);
    const bandGeo = new THREE.BoxGeometry(2.5, 0.22, 0.3);

    const leftPivot = new THREE.Group();
    leftPivot.position.set(-2.6, 0, 0);
    const leftDoor = new THREE.Mesh(doorGeo, this.materials.woodTimber);
    leftDoor.position.set(1.28, 2.15, 0);
    const leftBand1 = new THREE.Mesh(bandGeo, this.materials.ironDark);
    leftBand1.position.set(1.28, 1.1, 0);
    const leftBand2 = new THREE.Mesh(bandGeo, this.materials.ironDark);
    leftBand2.position.set(1.28, 3.2, 0);
    leftPivot.add(leftDoor, leftBand1, leftBand2);

    const rightPivot = new THREE.Group();
    rightPivot.position.set(2.6, 0, 0);
    const rightDoor = new THREE.Mesh(doorGeo, this.materials.woodTimber);
    rightDoor.position.set(-1.28, 2.15, 0);
    const rightBand1 = new THREE.Mesh(bandGeo, this.materials.ironDark);
    rightBand1.position.set(-1.28, 1.1, 0);
    const rightBand2 = new THREE.Mesh(bandGeo, this.materials.ironDark);
    rightBand2.position.set(-1.28, 3.2, 0);
    rightPivot.add(rightDoor, rightBand1, rightBand2);

    gateGroup.add(leftPivot, rightPivot);

    gateGroup.userData.setOpenRatio = (ratio) => {
      const clamped = Math.max(0, Math.min(1, ratio));
      const eased = 1 - Math.pow(1 - clamped, 3);
      const angle = eased * 1.48;
      leftPivot.rotation.y = angle;
      rightPivot.rotation.y = -angle;
    };
    leftDoor.userData.ownGeo = true;
    leftBand1.userData.ownGeo = true;

    return gateGroup;
  }

  /**
   * ゴールの「宝の部屋」空間（神殿ドーム＋黄金の柱列＋大宝箱＋紙吹雪）
   */
  createTreasureRoom(endFrame) {
    const room = new THREE.Group();
    const back = endFrame.tangent.clone().negate();
    const m = new THREE.Matrix4().makeBasis(endFrame.right, endFrame.up, back);
    room.position.copy(endFrame.pos);
    room.quaternion.setFromRotationMatrix(m);

    const domeGeo = new THREE.SphereGeometry(18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const domeIdx = domeGeo.index.array;
    for (let i = 0; i < domeIdx.length; i += 3) {
      const tmp = domeIdx[i + 1];
      domeIdx[i + 1] = domeIdx[i + 2];
      domeIdx[i + 2] = tmp;
    }
    domeGeo.computeVertexNormals();
    const dome = new THREE.Mesh(domeGeo, this.materials.templeStone);
    dome.position.set(0, -2, -4);
    dome.userData.ownGeo = true;
    room.add(dome);

    const floorGeo = new THREE.CylinderGeometry(16, 17, 1.4, 12);
    const floor = new THREE.Mesh(floorGeo, this.materials.ironDark);
    floor.position.set(0, -1.35, -4);
    floor.userData.ownGeo = true;
    room.add(floor);

    // 周囲を囲む黄金装飾柱（6本）
    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI * 0.15 - (i / 5) * Math.PI * 0.7;
      const col = new THREE.Mesh(this.templeColumnGeo, this.materials.gold);
      col.position.set(Math.cos(ang) * 10.5, 2.5, -4 + Math.sin(ang) * 10.5);
      room.add(col);
    }

    // 黄金の台座
    const pedestalGeo = new THREE.CylinderGeometry(3.8, 4.6, 1.1, 8);
    const pedestal = new THREE.Mesh(pedestalGeo, this.materials.gold);
    pedestal.position.set(0, -0.2, -5.8);
    pedestal.userData.ownGeo = true;
    room.add(pedestal);

    // 大宝箱
    const chestGroup = new THREE.Group();
    chestGroup.position.set(0, 0.35, -5.8);

    const baseGeo = new THREE.BoxGeometry(3.2, 1.5, 2.1);
    const chestBase = new THREE.Mesh(baseGeo, this.materials.treasureChestWood);
    chestBase.position.y = 0.75;
    chestBase.userData.ownGeo = true;
    chestGroup.add(chestBase);

    const rimGeo = new THREE.BoxGeometry(3.32, 0.24, 2.22);
    const rim = new THREE.Mesh(rimGeo, this.materials.gold);
    rim.position.y = 1.42;
    rim.userData.ownGeo = true;
    chestGroup.add(rim);

    const lockGeo = new THREE.BoxGeometry(0.48, 0.58, 0.2);
    const lock = new THREE.Mesh(lockGeo, this.materials.gold);
    lock.position.set(0, 1.35, 1.1);
    lock.userData.ownGeo = true;
    chestGroup.add(lock);

    const treasurePileGeo = new THREE.DodecahedronGeometry(1.15, 1);
    treasurePileGeo.scale(1.25, 0.55, 0.75);
    const treasurePile = new THREE.Mesh(treasurePileGeo, this.materials.gold);
    treasurePile.position.set(0, 1.38, 0);
    treasurePile.userData.ownGeo = true;
    chestGroup.add(treasurePile);

    for (const gx of [-0.75, 0, 0.75]) {
      const gemGeo = new THREE.OctahedronGeometry(0.32, 0);
      const gem = new THREE.Mesh(gemGeo, this.materials.gemCyan);
      gem.position.set(gx, 1.72, 0.2);
      gem.userData.ownGeo = true;
      chestGroup.add(gem);
    }

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 1.5, -1.02);

    const lidTopGeo = new THREE.BoxGeometry(3.22, 0.62, 2.08);
    const lidMesh = new THREE.Mesh(lidTopGeo, this.materials.treasureChestWood);
    lidMesh.position.set(0, 0.31, 1.02);
    lidMesh.userData.ownGeo = true;
    lidPivot.add(lidMesh);

    const lidCrestGeo = new THREE.BoxGeometry(3.0, 0.28, 1.55);
    const lidCrest = new THREE.Mesh(lidCrestGeo, this.materials.treasureChestWood);
    lidCrest.position.set(0, 0.72, 1.02);
    lidCrest.userData.ownGeo = true;
    lidPivot.add(lidCrest);

    for (const bx of [-1.2, 0, 1.2]) {
      const strapGeo = new THREE.BoxGeometry(0.24, 0.92, 2.16);
      const strap = new THREE.Mesh(strapGeo, this.materials.gold);
      strap.position.set(bx, 0.43, 1.02);
      strap.userData.ownGeo = true;
      lidPivot.add(strap);
    }

    chestGroup.add(lidPivot);
    room.add(chestGroup);

    const treasureLight = new THREE.PointLight(0xffd35c, 48, 40, 1.35);
    treasureLight.position.set(0, 5.5, -4.5);
    room.add(treasureLight);

    // 紙吹雪（InstancedMesh 90枚）
    const confettiCount = 90;
    const confettiGeo = new THREE.PlaneGeometry(0.26, 0.16);
    const confettiMat = new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide
    });
    const confetti = new THREE.InstancedMesh(confettiGeo, confettiMat, confettiCount);
    confetti.userData.ownGeo = true;
    confetti.userData.ownMat = true;
    const palette = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xf72585, 0xffffff];
    const seeds = [];
    const cColor = new THREE.Color();
    for (let i = 0; i < confettiCount; i++) {
      cColor.setHex(palette[i % palette.length]);
      confetti.setColorAt(i, cColor);
      seeds.push({
        x: Math.sin(i * 17.3) * 0.5 * 10,
        y: 1.5 + (i % 15) * 0.55,
        z: -5.8 + Math.cos(i * 23.1) * 5.0,
        vx: Math.sin(i * 9.2) * 2.2,
        vy: 3.5 + (i % 7) * 0.8,
        vz: Math.cos(i * 13.7) * 2.2,
        spin: 2.5 + (i % 5)
      });
    }
    if (confetti.instanceColor) confetti.instanceColor.needsUpdate = true;
    confetti.visible = false;
    room.add(confetti);

    const dummy = new THREE.Object3D();
    room.userData.updateCelebration = (elapsedSec) => {
      const openRatio = Math.max(0, Math.min(1, elapsedSec / 0.85));
      const eased = 1 - Math.pow(1 - openRatio, 3);
      lidPivot.rotation.x = -eased * 1.35;

      if (elapsedSec > 0.25) {
        confetti.visible = true;
        const t = elapsedSec - 0.25;
        for (let i = 0; i < confettiCount; i++) {
          const s = seeds[i];
          const loopT = (t + (i % 10) * 0.18) % 3.2;
          dummy.position.set(
            s.x * 0.3 + s.vx * loopT,
            1.6 + s.vy * loopT - 2.3 * loopT * loopT,
            -5.6 + s.vz * loopT
          );
          dummy.rotation.set(loopT * s.spin, loopT * s.spin * 0.8, loopT * 1.9);
          dummy.updateMatrix();
          confetti.setMatrixAt(i, dummy.matrix);
        }
        confetti.instanceMatrix.needsUpdate = true;
      }
    };

    return room;
  }
}
