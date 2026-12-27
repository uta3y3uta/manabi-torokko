import * as THREE from 'three';

/**
 * 選択可能な10ステージ一覧（洞窟＋屋外・空・雪山・和風・ジャングル・海・未来都市・宇宙！）
 */
export const SELECTABLE_STAGES = [
  {
    id: 'lava_cave',
    icon: '🌋',
    name: '溶岩の洞窟',
    short: '溶岩洞窟',
    accent: '#ff6b2b',
    desc: '赤い溶岩川とたいまつが燃えさかる，王道トロッコ洞窟！'
  },
  {
    id: 'crystal_cave',
    icon: '💎',
    name: '水晶の洞窟',
    short: '水晶洞窟',
    accent: '#4cc9f0',
    desc: 'シアンとマゼンタの巨大クリスタルがきらめく幻想の洞窟！'
  },
  {
    id: 'sunset_canyon',
    icon: '🌅',
    name: '夕焼けの渓谷',
    short: '夕焼け渓谷',
    accent: '#f48c06',
    desc: '大きな夕陽と切り立つ赤い岩山の上を木の橋で駆けぬける！'
  },
  {
    id: 'sky_clouds',
    icon: '☁️',
    name: '雲の空中鉄道',
    short: '空中鉄道',
    accent: '#38bdf8',
    desc: '真っ青な空ともこもこの雲の海，浮島と気球が浮かぶ天空コース！'
  },
  {
    id: 'snow_mountain',
    icon: '❄️',
    name: '雪と氷の銀世界',
    short: '銀世界',
    accent: '#90e0ef',
    desc: '雪をかぶったモミの木と氷柱が輝く，冬山スノーエクスプレス！'
  },
  {
    id: 'sakura_shrine',
    icon: '🌸',
    name: '桜の千本鳥居',
    short: '千本鳥居',
    accent: '#ff8fab',
    desc: '満開の桜吹雪と朱色の鳥居をくぐりぬける華やかな和風ステージ！'
  },
  {
    id: 'jungle_ruins',
    icon: '🌴',
    name: 'ジャングル遺跡',
    short: 'ジャングル',
    accent: '#52b788',
    desc: 'ヤシの木が生いしげる密林と，青い炎がゆらぐ古代石柱の秘境！'
  },
  {
    id: 'ocean_bridge',
    icon: '🌊',
    name: '南国の海上トレイン',
    short: '海上鉄道',
    accent: '#00b4d8',
    desc: 'きらめくエメラルドの大海原とヤシの小島の上を走る爽快鉄橋！'
  },
  {
    id: 'cyber_city',
    icon: '🌃',
    name: '未来のネオンシティ',
    short: 'ネオン都市',
    accent: '#c77dff',
    desc: '光る高層ビル群とネオンゲートをくぐりぬける近未来夜景コース！'
  },
  {
    id: 'space_galaxy',
    icon: '🚀',
    name: '宇宙の銀河鉄道',
    short: '銀河鉄道',
    accent: '#ffd166',
    desc: '無数の星々と土星・惑星が浮かぶ大宇宙を駆けるドリームコース！'
  }
];

export function getStageInfo(stageId) {
  if (stageId === 'tour') {
    return {
      id: 'tour',
      icon: '🎲',
      name: 'おまかせ冒険ツアー',
      short: '冒険ツアー',
      accent: '#ffd166',
      desc: '問題が進むごとに，いろんな絶景ステージへ次々ワープする特別ツアー！'
    };
  }
  return SELECTABLE_STAGES.find((s) => s.id === stageId) || SELECTABLE_STAGES[0];
}

/**
 * 選択ステージと問題進行度から，その区間のテーマIDを解決する
 * - 個別ステージを選んだ場合：全問そのステージの世界観で統一！
 * - 'tour'（おまかせ冒険ツアー）を選んだ場合：問題進行に応じて多彩な絶景を巡る！
 */
export function resolveStageThemeId(selectedStageId, qIndex, totalQuestions) {
  if (selectedStageId && selectedStageId !== 'tour' && STAGE_THEMES[selectedStageId]) {
    return selectedStageId;
  }
  // おまかせ冒険ツアー：洞窟〜屋外〜宇宙までダイナミックに変化！
  const tourSequence = [
    'lava_cave',
    'sakura_shrine',
    'ocean_bridge',
    'crystal_cave',
    'sunset_canyon',
    'sky_clouds',
    'snow_mountain',
    'jungle_ruins',
    'cyber_city',
    'space_galaxy'
  ];
  if (totalQuestions <= 1) return 'space_galaxy';
  if (qIndex >= totalQuestions - 1) return 'space_galaxy';
  if (qIndex === 0) return 'lava_cave';
  const idx = Math.min(
    tourSequence.length - 1,
    Math.floor((qIndex / Math.max(1, totalQuestions - 1)) * (tourSequence.length - 1))
  );
  return tourSequence[idx];
}

/** 後方互換用 */
export function getStageThemeId(qIndex, totalQuestions, selectedStageId = 'tour') {
  return resolveStageThemeId(selectedStageId, qIndex, totalQuestions);
}

/**
 * 各ステージの環境設定
 * wallMode: 'cave'（洞窟チューブあり） | 'valley'（上開きU字渓谷） | 'none'（完全屋外・壁なし！）
 */
export const STAGE_THEMES = {
  lava_cave: {
    id: 'lava_cave',
    name: '🌋 溶岩の洞窟',
    wallMode: 'cave',
    openSky: false,
    trestle: false,
    bgHex: 0x161426,
    fogHex: 0x191324,
    fogDensity: 0.0155,
    hemiSky: 0x6f86d6,
    hemiGround: 0xe85d1a,
    dirColor: 0xffdfb0,
    rimColor: 0xff6b2b,
    particleHex: 0xff8c2b
  },
  crystal_cave: {
    id: 'crystal_cave',
    name: '💎 水晶の洞窟',
    wallMode: 'cave',
    openSky: false,
    trestle: false,
    bgHex: 0x0f1b38,
    fogHex: 0x112042,
    fogDensity: 0.014,
    hemiSky: 0x64dfdf,
    hemiGround: 0x7209b7,
    dirColor: 0xd8f3ff,
    rimColor: 0x4cc9f0,
    particleHex: 0x72efdd
  },
  sunset_canyon: {
    id: 'sunset_canyon',
    name: '🌅 夕焼けの渓谷',
    wallMode: 'valley',
    openSky: true,
    trestle: true,
    bgHex: 0xd96b38,
    fogHex: 0x9b4649,
    fogDensity: 0.0085,
    hemiSky: 0xffc078,
    hemiGround: 0x4a294d,
    dirColor: 0xffe4ad,
    rimColor: 0xff758f,
    particleHex: 0xffe599
  },
  sky_clouds: {
    id: 'sky_clouds',
    name: '☁️ 雲の空中鉄道',
    wallMode: 'none',
    openSky: true,
    trestle: true,
    bgHex: 0x57b8ff,
    fogHex: 0x8cd5ff,
    fogDensity: 0.0068,
    hemiSky: 0xe0f7ff,
    hemiGround: 0x7bc6f7,
    dirColor: 0xfff8e7,
    rimColor: 0xffd166,
    particleHex: 0xffffff
  },
  snow_mountain: {
    id: 'snow_mountain',
    name: '❄️ 雪と氷の銀世界',
    wallMode: 'none',
    openSky: true,
    trestle: true,
    bgHex: 0x8ecae6,
    fogHex: 0xc2e5f5,
    fogDensity: 0.0082,
    hemiSky: 0xf1faee,
    hemiGround: 0x74a9cf,
    dirColor: 0xffffff,
    rimColor: 0x48cae4,
    particleHex: 0xffffff
  },
  sakura_shrine: {
    id: 'sakura_shrine',
    name: '🌸 桜の千本鳥居',
    wallMode: 'none',
    openSky: true,
    trestle: false,
    bgHex: 0xf6b8d0,
    fogHex: 0xf4c7d8,
    fogDensity: 0.0085,
    hemiSky: 0xffe6f0,
    hemiGround: 0x6a994e,
    dirColor: 0xfff3e2,
    rimColor: 0xff758f,
    particleHex: 0xffb3c6
  },
  jungle_ruins: {
    id: 'jungle_ruins',
    name: '🌴 ジャングル遺跡',
    wallMode: 'none',
    openSky: true,
    trestle: true,
    bgHex: 0x48a9a6,
    fogHex: 0x3b8c7d,
    fogDensity: 0.0092,
    hemiSky: 0xc7f9cc,
    hemiGround: 0x2d6a4f,
    dirColor: 0xfff3b0,
    rimColor: 0x52b788,
    particleHex: 0xb7e4c7
  },
  ocean_bridge: {
    id: 'ocean_bridge',
    name: '🌊 南国の海上トレイン',
    wallMode: 'none',
    openSky: true,
    trestle: true,
    bgHex: 0x2ca9e1,
    fogHex: 0x66c9f2,
    fogDensity: 0.0068,
    hemiSky: 0xdff6ff,
    hemiGround: 0x0077b6,
    dirColor: 0xfff7d6,
    rimColor: 0x48cae4,
    particleHex: 0xcaf0f8
  },
  cyber_city: {
    id: 'cyber_city',
    name: '🌃 未来のネオンシティ',
    wallMode: 'none',
    openSky: true,
    trestle: true,
    bgHex: 0x0b0d24,
    fogHex: 0x121238,
    fogDensity: 0.0095,
    hemiSky: 0x7209b7,
    hemiGround: 0x162447,
    dirColor: 0xc8e7ff,
    rimColor: 0xf72585,
    particleHex: 0x4cc9f0
  },
  space_galaxy: {
    id: 'space_galaxy',
    name: '🚀 宇宙の銀河鉄道',
    wallMode: 'none',
    openSky: true,
    trestle: false,
    bgHex: 0x050614,
    fogHex: 0x0a0921,
    fogDensity: 0.0055,
    hemiSky: 0x7b61ff,
    hemiGround: 0x1a1540,
    dirColor: 0xe2e8ff,
    rimColor: 0xffd166,
    particleHex: 0xffe89e
  },
  // 互換用（地底湖・古代神殿）
  underground_lake: {
    id: 'underground_lake',
    name: '💧 地底湖',
    wallMode: 'cave',
    openSky: false,
    trestle: false,
    bgHex: 0x0b2536,
    fogHex: 0x0c293d,
    fogDensity: 0.0135,
    hemiSky: 0x48cae4,
    hemiGround: 0x184e77,
    dirColor: 0xcaf0f8,
    rimColor: 0x00b4d8,
    particleHex: 0x80ffdb
  },
  ancient_temple: {
    id: 'ancient_temple',
    name: '🏛️ 古代遺跡の神殿',
    wallMode: 'cave',
    openSky: false,
    trestle: false,
    bgHex: 0x221b15,
    fogHex: 0x261e16,
    fogDensity: 0.0145,
    hemiSky: 0xffd166,
    hemiGround: 0x5c3d1e,
    dirColor: 0xffe8b3,
    rimColor: 0x4ea8de,
    particleHex: 0xffd166
  }
};

/**
 * 全10ステージ景観・スタート門・宝の部屋・ライティング管理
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

    // ライティング
    this.hemiLight = new THREE.HemisphereLight(0x7896e8, 0xd9652b, 1.42);
    this.scene.add(this.hemiLight);
    this._targetHemiSky = new THREE.Color(STAGE_THEMES.lava_cave.hemiSky);
    this._targetHemiGround = new THREE.Color(STAGE_THEMES.lava_cave.hemiGround);

    this.dirLight = new THREE.DirectionalLight(0xffe4bd, 1.38);
    this.dirLight.position.set(14, 28, 18);
    this.scene.add(this.dirLight);
    this._targetDir = new THREE.Color(STAGE_THEMES.lava_cave.dirColor);

    this.rimLight = new THREE.DirectionalLight(0x5b8cff, 0.82);
    this.rimLight.position.set(-18, 14, -20);
    this.scene.add(this.rimLight);
    this._targetRim = new THREE.Color(STAGE_THEMES.lava_cave.rimColor);

    // 共有マテリアル（すべてフラットシェーディングのローポリ調）
    this.materials = {
      caveWall: new THREE.MeshStandardMaterial({ color: 0x39456b, roughness: 0.86, metalness: 0.08, flatShading: true }),
      crystalWall: new THREE.MeshStandardMaterial({ color: 0x283566, roughness: 0.78, metalness: 0.14, flatShading: true }),
      canyonRock: new THREE.MeshStandardMaterial({ color: 0xa44a2f, roughness: 0.9, metalness: 0.04, flatShading: true }),
      lakeWall: new THREE.MeshStandardMaterial({ color: 0x1e4d5c, roughness: 0.82, metalness: 0.08, flatShading: true }),
      templeStone: new THREE.MeshStandardMaterial({ color: 0x8c6d46, roughness: 0.84, metalness: 0.1, flatShading: true }),
      tunnelDarkWall: new THREE.MeshStandardMaterial({ color: 0x1c2238, roughness: 0.92, metalness: 0.05, flatShading: true }),
      lava: new THREE.MeshStandardMaterial({ color: 0xff4500, emissive: 0xff5208, emissiveIntensity: 1.35, roughness: 0.4, flatShading: true }),
      water: new THREE.MeshStandardMaterial({ color: 0x0e87ab, emissive: 0x0b5878, emissiveIntensity: 0.85, roughness: 0.22, metalness: 0.25, flatShading: true }),
      oceanWater: new THREE.MeshStandardMaterial({ color: 0x0096c7, emissive: 0x005f8c, emissiveIntensity: 0.55, roughness: 0.2, metalness: 0.28, flatShading: true }),
      crystalCyan: new THREE.MeshStandardMaterial({ color: 0x56f0ff, emissive: 0x1cb5e0, emissiveIntensity: 1.3, roughness: 0.18, metalness: 0.2, flatShading: true }),
      crystalMagenta: new THREE.MeshStandardMaterial({ color: 0xf756cf, emissive: 0xb5179e, emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.2, flatShading: true }),
      glowMushroom: new THREE.MeshStandardMaterial({ color: 0x64dfdf, emissive: 0x2ec4b6, emissiveIntensity: 1.3, roughness: 0.3, flatShading: true }),
      sunsetSun: new THREE.MeshBasicMaterial({ color: 0xffd166 }),
      woodTimber: new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88, metalness: 0.05, flatShading: true }),
      ironDark: new THREE.MeshStandardMaterial({ color: 0x3a404f, roughness: 0.55, metalness: 0.65, flatShading: true }),
      torchFlame: new THREE.MeshStandardMaterial({ color: 0xffc857, emissive: 0xff7b1c, emissiveIntensity: 1.8, roughness: 0.3, flatShading: true }),
      templeFlame: new THREE.MeshStandardMaterial({ color: 0x72efdd, emissive: 0x00b4d8, emissiveIntensity: 1.8, roughness: 0.25, flatShading: true }),
      gold: new THREE.MeshStandardMaterial({ color: 0xffcf40, emissive: 0x996500, emissiveIntensity: 0.42, roughness: 0.32, metalness: 0.75, flatShading: true }),
      treasureChestWood: new THREE.MeshStandardMaterial({ color: 0x7c3f18, roughness: 0.75, metalness: 0.1, flatShading: true }),
      gemCyan: new THREE.MeshStandardMaterial({ color: 0x45f0ff, emissive: 0x12a8cc, emissiveIntensity: 1.15, roughness: 0.2, flatShading: true }),

      // 新規ステージ用マテリアル
      cloudWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdbeafe, emissiveIntensity: 0.22, roughness: 0.85, flatShading: true }),
      grassGreen: new THREE.MeshStandardMaterial({ color: 0x52b788, roughness: 0.85, flatShading: true }),
      jungleGreen: new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.84, flatShading: true }),
      palmLeaf: new THREE.MeshStandardMaterial({ color: 0x40916c, roughness: 0.8, flatShading: true }),
      sandYellow: new THREE.MeshStandardMaterial({ color: 0xf4d58d, roughness: 0.9, flatShading: true }),
      snowWhite: new THREE.MeshStandardMaterial({ color: 0xf4f9ff, emissive: 0xbfdbfe, emissiveIntensity: 0.18, roughness: 0.72, flatShading: true }),
      pineGreen: new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.86, flatShading: true }),
      iceBlue: new THREE.MeshStandardMaterial({ color: 0x90e0ef, emissive: 0x0096c7, emissiveIntensity: 0.65, roughness: 0.2, metalness: 0.2, flatShading: true }),
      toriiRed: new THREE.MeshStandardMaterial({ color: 0xe63946, emissive: 0x590d16, emissiveIntensity: 0.25, roughness: 0.65, flatShading: true }),
      sakuraPink: new THREE.MeshStandardMaterial({ color: 0xffb3c6, emissive: 0xff758f, emissiveIntensity: 0.25, roughness: 0.78, flatShading: true }),
      sakuraDeep: new THREE.MeshStandardMaterial({ color: 0xff8fab, emissive: 0xd94b70, emissiveIntensity: 0.2, roughness: 0.78, flatShading: true }),
      balloonRed: new THREE.MeshStandardMaterial({ color: 0xff595e, roughness: 0.55, flatShading: true }),
      balloonGold: new THREE.MeshStandardMaterial({ color: 0xffca3a, roughness: 0.55, flatShading: true }),
      sailWhite: new THREE.MeshStandardMaterial({ color: 0xfffdf7, roughness: 0.6, flatShading: true }),
      cyberBuilding: new THREE.MeshStandardMaterial({ color: 0x1b2244, roughness: 0.42, metalness: 0.55, flatShading: true }),
      neonCyan: new THREE.MeshStandardMaterial({ color: 0x4cc9f0, emissive: 0x00bbf9, emissiveIntensity: 1.7, roughness: 0.2, flatShading: true }),
      neonMagenta: new THREE.MeshStandardMaterial({ color: 0xf72585, emissive: 0xf72585, emissiveIntensity: 1.6, roughness: 0.2, flatShading: true }),
      neonGold: new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffbe0b, emissiveIntensity: 1.5, roughness: 0.2, flatShading: true }),
      starWhite: new THREE.MeshBasicMaterial({ color: 0xfff8dc }),
      planetOrange: new THREE.MeshStandardMaterial({ color: 0xf77f00, emissive: 0x7a3400, emissiveIntensity: 0.35, roughness: 0.6, flatShading: true }),
      planetPurple: new THREE.MeshStandardMaterial({ color: 0x9b5de5, emissive: 0x3c1874, emissiveIntensity: 0.4, roughness: 0.55, flatShading: true }),
      planetCyan: new THREE.MeshStandardMaterial({ color: 0x00bbf9, emissive: 0x005f8c, emissiveIntensity: 0.4, roughness: 0.5, flatShading: true }),
      saturnRing: new THREE.MeshBasicMaterial({ color: 0xffe599, side: THREE.DoubleSide })
    };

    // 共有インスタンス用ジオメトリ
    this.torchStickGeo = new THREE.CylinderGeometry(0.06, 0.04, 0.75, 5);
    this.torchFlameGeo = new THREE.OctahedronGeometry(0.2, 0);
    this.archPillarGeo = new THREE.BoxGeometry(0.55, 5.2, 0.55);
    this.archBeamGeo = new THREE.BoxGeometry(6.2, 0.55, 0.62);

    this.crystalGeo = new THREE.ConeGeometry(0.45, 2.5, 6);
    this.stalactiteGeo = new THREE.ConeGeometry(0.55, 3.2, 6);
    this.stalactiteGeo.rotateX(Math.PI);
    this.mushroomCapGeo = new THREE.ConeGeometry(0.52, 0.44, 7);
    this.templeColumnGeo = new THREE.BoxGeometry(0.92, 6.4, 0.92);
    this.canyonPillarGeo = new THREE.DodecahedronGeometry(4.2, 0);

    // 新規ステージ用共有ジオメトリ
    this.cloudGeo = new THREE.DodecahedronGeometry(2.8, 0);
    this.islandConeGeo = new THREE.ConeGeometry(4.4, 5.6, 7);
    this.islandConeGeo.rotateX(Math.PI);
    this.islandTopGeo = new THREE.CylinderGeometry(4.5, 4.1, 0.9, 7);
    this.balloonGeo = new THREE.SphereGeometry(2.1, 8, 6);
    this.trunkGeo = new THREE.CylinderGeometry(0.26, 0.42, 3.8, 6);
    this.pineConeGeo = new THREE.ConeGeometry(2.0, 4.2, 6);
    this.foliageGeo = new THREE.DodecahedronGeometry(2.2, 0);
    this.toriiPostGeo = new THREE.CylinderGeometry(0.26, 0.3, 6.4, 6);
    this.toriiBeamGeo = new THREE.BoxGeometry(7.2, 0.48, 0.56);
    this.toriiSubBeamGeo = new THREE.BoxGeometry(6.0, 0.32, 0.4);
    this.buildingGeo = new THREE.BoxGeometry(4.8, 16.0, 4.8);
    this.neonStripGeo = new THREE.BoxGeometry(5.0, 0.42, 5.0);
    this.neonArchGeo = new THREE.TorusGeometry(4.6, 0.16, 6, 16, Math.PI);
    this.starGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.planetGeo = new THREE.IcosahedronGeometry(3.4, 1);
    this.ringGeo = new THREE.RingGeometry(4.6, 6.6, 18);
    this.ringGeo.rotateX(Math.PI * 0.38);
    this.sailGeo = new THREE.ConeGeometry(1.4, 3.6, 4);
    this.hullGeo = new THREE.BoxGeometry(2.0, 0.7, 4.2);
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
    if (themeId === 'ancient_temple' || themeId === 'jungle_ruins') return this.materials.templeStone;
    if (themeId === 'snow_mountain') return this.materials.snowWhite;
    if (themeId === 'cyber_city') return this.materials.cyberBuilding;
    if (themeId === 'space_galaxy') return this.materials.tunnelDarkWall;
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
    if (!frames || frames.length < 2) return;

    switch (themeId) {
      case 'crystal_cave':
        this._populateCrystals(group, frames, wallOffset);
        return;
      case 'sunset_canyon':
        this._populateCanyonScenery(group, frames);
        return;
      case 'sky_clouds':
        this._populateSkyClouds(group, frames);
        return;
      case 'snow_mountain':
        this._populateSnowMountain(group, frames);
        return;
      case 'sakura_shrine':
        this._populateSakuraShrine(group, frames);
        return;
      case 'jungle_ruins':
        this._populateJungleRuins(group, frames);
        return;
      case 'ocean_bridge':
        this._populateOceanBridge(group, frames);
        return;
      case 'cyber_city':
        this._populateCyberCity(group, frames);
        return;
      case 'space_galaxy':
        this._populateSpaceGalaxy(group, frames);
        return;
      case 'underground_lake':
        this._populateLakeCavern(group, frames, wallOffset);
        return;
      case 'ancient_temple':
        this._populateTempleColumns(group, frames, wallOffset);
        return;
      default:
        this._populateLavaCave(group, frames, wallOffset);
    }
  }

  /** 1. 🌋 溶岩の洞窟 */
  _populateLavaCave(group, frames, wallOffset) {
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

  /** 2. 💎 水晶の洞窟 */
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

  /** 3. 🌅 夕焼けの渓谷 */
  _populateCanyonScenery(group, frames) {
    const peaks = [];
    for (let i = 1; i < frames.length - 1; i += 3) {
      for (const side of [-1, 1]) {
        peaks.push({ f: frames[i], side, i });
      }
    }
    if (peaks.length > 0) {
      const inst = new THREE.InstancedMesh(this.canyonPillarGeo, this.materials.canyonRock, peaks.length);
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

  /** 4. ☁️ 雲の空中鉄道：真っ青な空に雲の海・緑の浮島・カラフル気球！ */
  _populateSkyClouds(group, frames) {
    const dummy = new THREE.Object3D();

    // 雲の海（左右＆眼下にもこもこ雲を大量配置）
    const cloudEntries = [];
    for (let i = 0; i < frames.length; i += 2) {
      const f = frames[i];
      for (const side of [-1, 1]) {
        cloudEntries.push({
          pos: f.pos
            .clone()
            .addScaledVector(f.right, side * (6.5 + (i % 4) * 3.4))
            .add(new THREE.Vector3(0, -4.5 + ((i * 3) % 5) * 2.1, 0)),
          sx: 1.5 + (i % 3) * 0.7,
          sy: 0.7 + (i % 2) * 0.35,
          sz: 1.3 + (i % 3) * 0.5,
          rot: i * 0.7
        });
      }
      // 眼下の雲海
      cloudEntries.push({
        pos: f.pos
          .clone()
          .addScaledVector(f.right, ((i % 3) - 1) * 5.2)
          .add(new THREE.Vector3(0, -9.5 - (i % 3) * 1.5, 0)),
        sx: 2.6,
        sy: 0.75,
        sz: 2.4,
        rot: i * 0.4
      });
    }

    const clouds = new THREE.InstancedMesh(this.cloudGeo, this.materials.cloudWhite, cloudEntries.length);
    cloudEntries.forEach((c, idx) => {
      dummy.position.copy(c.pos);
      dummy.rotation.set(0, c.rot, 0);
      dummy.scale.set(c.sx, c.sy, c.sz);
      dummy.updateMatrix();
      clouds.setMatrixAt(idx, dummy.matrix);
    });
    clouds.instanceMatrix.needsUpdate = true;
    group.add(clouds);

    // 宙に浮かぶ緑の浮島＆気球
    const islands = [];
    for (let i = 2; i < frames.length - 1; i += 5) {
      const side = i % 2 === 0 ? -1 : 1;
      islands.push({ f: frames[i], side, i });
    }
    if (islands.length > 0) {
      const bases = new THREE.InstancedMesh(this.islandConeGeo, this.materials.canyonRock, islands.length);
      const tops = new THREE.InstancedMesh(this.islandTopGeo, this.materials.grassGreen, islands.length);
      const balloons = new THREE.InstancedMesh(this.balloonGeo, this.materials.balloonRed, islands.length);
      const baskets = new THREE.InstancedMesh(this.archPillarGeo, this.materials.balloonGold, islands.length);

      islands.forEach(({ f, side, i }, idx) => {
        const ip = f.pos
          .clone()
          .addScaledVector(f.right, side * (13.5 + (i % 2) * 3.5))
          .add(new THREE.Vector3(0, 1.5 + (i % 3) * 1.8, 0));

        dummy.position.copy(ip).add(new THREE.Vector3(0, -2.8, 0));
        dummy.rotation.set(0, i * 0.9, 0);
        dummy.scale.setScalar(1.0);
        dummy.updateMatrix();
        bases.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(ip);
        dummy.updateMatrix();
        tops.setMatrixAt(idx, dummy.matrix);

        // 反対側の高い空に気球！
        const bp = f.pos
          .clone()
          .addScaledVector(f.right, -side * (11.5 + (i % 3) * 2.5))
          .add(new THREE.Vector3(0, 8.5 + (i % 3) * 2.2, 0));
        dummy.position.copy(bp);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1.0, 1.18, 1.0);
        dummy.updateMatrix();
        balloons.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(bp).add(new THREE.Vector3(0, -3.2, 0));
        dummy.scale.set(1.2, 0.22, 1.2);
        dummy.updateMatrix();
        baskets.setMatrixAt(idx, dummy.matrix);
      });

      bases.instanceMatrix.needsUpdate = true;
      tops.instanceMatrix.needsUpdate = true;
      balloons.instanceMatrix.needsUpdate = true;
      baskets.instanceMatrix.needsUpdate = true;
      group.add(bases, tops, balloons, baskets);
    }
  }

  /** 5. ❄️ 雪と氷の銀世界：雪のモミの木・氷の結晶・雪山連峰・雪原！ */
  _populateSnowMountain(group, frames) {
    const dummy = new THREE.Object3D();

    // 眼下の白い雪原プレーン
    const mid = frames[Math.floor(frames.length / 2)];
    if (mid) {
      const snowGeo = new THREE.PlaneGeometry(54, frames.length * 2.8 + 16, 6, 8);
      snowGeo.rotateX(-Math.PI / 2);
      const pAttr = snowGeo.attributes.position;
      for (let i = 0; i < pAttr.count; i++) {
        const vx = pAttr.getX(i);
        const vz = pAttr.getZ(i);
        pAttr.setY(i, Math.sin(vx * 0.22 + vz * 0.14) * 0.8);
      }
      snowGeo.computeVertexNormals();
      const ground = new THREE.Mesh(snowGeo, this.materials.snowWhite);
      ground.position.copy(mid.pos).add(new THREE.Vector3(0, -5.2, 0));
      ground.rotation.y = mid.yaw;
      ground.userData.ownGeo = true;
      group.add(ground);
    }

    // 左右に雪をかぶったモミの木＆輝く氷の結晶柱
    const trees = [];
    const ices = [];
    for (let i = 1; i < frames.length; i += 2) {
      const f = frames[i];
      for (const side of [-1, 1]) {
        trees.push({ f, side, i });
        if ((i + (side > 0 ? 1 : 0)) % 3 === 0) {
          ices.push({ f, side, i });
        }
      }
    }

    if (trees.length > 0) {
      const trunks = new THREE.InstancedMesh(this.trunkGeo, this.materials.woodTimber, trees.length);
      const greens = new THREE.InstancedMesh(this.pineConeGeo, this.materials.pineGreen, trees.length);
      const snowCaps = new THREE.InstancedMesh(this.pineConeGeo, this.materials.snowWhite, trees.length);

      trees.forEach(({ f, side, i }, idx) => {
        const dist = 5.4 + (i % 3) * 2.4;
        const base = f.pos
          .clone()
          .addScaledVector(f.right, side * dist)
          .add(new THREE.Vector3(0, -3.2, 0));
        const sc = 0.85 + (i % 3) * 0.28;

        dummy.position.copy(base).add(new THREE.Vector3(0, 1.4 * sc, 0));
        dummy.rotation.set(0, i * 0.6, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(base).add(new THREE.Vector3(0, 4.0 * sc, 0));
        dummy.scale.set(sc * 1.15, sc * 1.15, sc * 1.15);
        dummy.updateMatrix();
        greens.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(base).add(new THREE.Vector3(0, 5.8 * sc, 0));
        dummy.scale.set(sc * 0.85, sc * 0.72, sc * 0.85);
        dummy.updateMatrix();
        snowCaps.setMatrixAt(idx, dummy.matrix);
      });

      trunks.instanceMatrix.needsUpdate = true;
      greens.instanceMatrix.needsUpdate = true;
      snowCaps.instanceMatrix.needsUpdate = true;
      group.add(trunks, greens, snowCaps);
    }

    if (ices.length > 0) {
      const iceInst = new THREE.InstancedMesh(this.crystalGeo, this.materials.iceBlue, ices.length);
      ices.forEach(({ f, side, i }, idx) => {
        dummy.position
          .copy(f.pos)
          .addScaledVector(f.right, side * (4.4 + (i % 2) * 1.4))
          .add(new THREE.Vector3(0, -0.8, 0));
        dummy.rotation.set(0.12, i * 0.9, -side * 0.25);
        const sc = 1.2 + (i % 3) * 0.45;
        dummy.scale.set(sc, sc * 1.5, sc);
        dummy.updateMatrix();
        iceInst.setMatrixAt(idx, dummy.matrix);
      });
      iceInst.instanceMatrix.needsUpdate = true;
      group.add(iceInst);
    }
  }

  /** 6. 🌸 桜の千本鳥居：線路をまたぐ朱色の鳥居列と満開の桜並木！ */
  _populateSakuraShrine(group, frames) {
    const dummy = new THREE.Object3D();
    const basis = new THREE.Matrix4();
    const back = new THREE.Vector3();

    // 眼下の若草の地面
    const mid = frames[Math.floor(frames.length / 2)];
    if (mid) {
      const groundGeo = new THREE.PlaneGeometry(52, frames.length * 2.8 + 16, 4, 6);
      groundGeo.rotateX(-Math.PI / 2);
      const ground = new THREE.Mesh(groundGeo, this.materials.grassGreen);
      ground.position.copy(mid.pos).add(new THREE.Vector3(0, -1.65, 0));
      ground.rotation.y = mid.yaw;
      ground.userData.ownGeo = true;
      group.add(ground);
    }

    // 線路をまたぐ朱色の千本鳥居（3フレームごと）
    const toriiFrames = [];
    for (let i = 1; i < frames.length - 1; i += 3) {
      toriiFrames.push(frames[i]);
    }
    if (toriiFrames.length > 0) {
      const posts = new THREE.InstancedMesh(this.toriiPostGeo, this.materials.toriiRed, toriiFrames.length * 2);
      const topBeams = new THREE.InstancedMesh(this.toriiBeamGeo, this.materials.toriiRed, toriiFrames.length);
      const subBeams = new THREE.InstancedMesh(this.toriiSubBeamGeo, this.materials.toriiRed, toriiFrames.length);
      const caps = new THREE.InstancedMesh(this.toriiBeamGeo, this.materials.ironDark, toriiFrames.length);

      toriiFrames.forEach((f, idx) => {
        back.copy(f.tangent).negate();
        basis.makeBasis(f.right, f.up, back);

        for (let s = 0; s < 2; s++) {
          const side = s === 0 ? -1 : 1;
          dummy.position
            .copy(f.pos)
            .addScaledVector(f.right, side * 2.65)
            .addScaledVector(f.up, 2.7);
          dummy.rotation.setFromRotationMatrix(basis);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          posts.setMatrixAt(idx * 2 + s, dummy.matrix);
        }

        dummy.position.copy(f.pos).addScaledVector(f.up, 5.75);
        dummy.rotation.setFromRotationMatrix(basis);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        topBeams.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(f.pos).addScaledVector(f.up, 6.12);
        dummy.scale.set(1.03, 0.45, 1.05);
        dummy.updateMatrix();
        caps.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(f.pos).addScaledVector(f.up, 4.75);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        subBeams.setMatrixAt(idx, dummy.matrix);
      });

      posts.instanceMatrix.needsUpdate = true;
      topBeams.instanceMatrix.needsUpdate = true;
      subBeams.instanceMatrix.needsUpdate = true;
      caps.instanceMatrix.needsUpdate = true;
      group.add(posts, topBeams, subBeams, caps);
    }

    // 左右に咲き誇る満開の桜の木
    const trees = [];
    for (let i = 1; i < frames.length; i += 2) {
      for (const side of [-1, 1]) {
        trees.push({ f: frames[i], side, i });
      }
    }
    if (trees.length > 0) {
      const trunks = new THREE.InstancedMesh(this.trunkGeo, this.materials.woodTimber, trees.length);
      const blossoms1 = new THREE.InstancedMesh(this.foliageGeo, this.materials.sakuraPink, trees.length);
      const blossoms2 = new THREE.InstancedMesh(this.foliageGeo, this.materials.sakuraDeep, trees.length);

      trees.forEach(({ f, side, i }, idx) => {
        const base = f.pos
          .clone()
          .addScaledVector(f.right, side * (5.6 + (i % 3) * 2.1))
          .add(new THREE.Vector3(0, -1.6, 0));
        const sc = 0.9 + (i % 3) * 0.25;

        dummy.position.copy(base).add(new THREE.Vector3(0, 1.9 * sc, 0));
        dummy.rotation.set(0, i, side * 0.08);
        dummy.scale.set(sc, sc * 1.15, sc);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(base).add(new THREE.Vector3(0, 4.8 * sc, 0));
        dummy.rotation.set(i * 0.3, i * 0.7, 0);
        dummy.scale.set(sc * 1.35, sc * 0.95, sc * 1.35);
        dummy.updateMatrix();
        blossoms1.setMatrixAt(idx, dummy.matrix);

        dummy.position
          .copy(base)
          .addScaledVector(f.right, -side * 1.1)
          .add(new THREE.Vector3(0, 5.5 * sc, 0));
        dummy.scale.set(sc * 1.0, sc * 0.78, sc * 1.0);
        dummy.updateMatrix();
        blossoms2.setMatrixAt(idx, dummy.matrix);
      });

      trunks.instanceMatrix.needsUpdate = true;
      blossoms1.instanceMatrix.needsUpdate = true;
      blossoms2.instanceMatrix.needsUpdate = true;
      group.add(trunks, blossoms1, blossoms2);
    }
  }

  /** 7. 🌴 ジャングル遺跡：熱帯ヤシ＆巨木＋古代神殿石柱と青い炎！ */
  _populateJungleRuins(group, frames) {
    const dummy = new THREE.Object3D();

    // 眼下の熱帯ジャングル地面
    const mid = frames[Math.floor(frames.length / 2)];
    if (mid) {
      const groundGeo = new THREE.PlaneGeometry(54, frames.length * 2.8 + 16, 4, 6);
      groundGeo.rotateX(-Math.PI / 2);
      const ground = new THREE.Mesh(groundGeo, this.materials.jungleGreen);
      ground.position.copy(mid.pos).add(new THREE.Vector3(0, -4.8, 0));
      ground.rotation.y = mid.yaw;
      ground.userData.ownGeo = true;
      group.add(ground);
    }

    const palms = [];
    for (let i = 1; i < frames.length; i += 2) {
      for (const side of [-1, 1]) {
        palms.push({ f: frames[i], side, i });
      }
    }
    if (palms.length > 0) {
      const trunks = new THREE.InstancedMesh(this.trunkGeo, this.materials.woodTimber, palms.length);
      const canopies = new THREE.InstancedMesh(this.foliageGeo, this.materials.palmLeaf, palms.length);
      palms.forEach(({ f, side, i }, idx) => {
        const base = f.pos
          .clone()
          .addScaledVector(f.right, side * (6.2 + (i % 3) * 2.4))
          .add(new THREE.Vector3(0, -4.2, 0));
        const sc = 1.05 + (i % 3) * 0.3;

        dummy.position.copy(base).add(new THREE.Vector3(0, 3.2 * sc, 0));
        dummy.rotation.set(0, i * 0.8, -side * 0.16);
        dummy.scale.set(sc * 0.85, sc * 1.9, sc * 0.85);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position
          .copy(base)
          .addScaledVector(f.right, -side * 0.8)
          .add(new THREE.Vector3(0, 6.8 * sc, 0));
        dummy.rotation.set(0, i, 0);
        dummy.scale.set(sc * 1.6, sc * 0.65, sc * 1.6);
        dummy.updateMatrix();
        canopies.setMatrixAt(idx, dummy.matrix);
      });
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;
      group.add(trunks, canopies);
    }

    // 古代遺跡の石柱＆青い炎を重ねて秘境感を演出！
    this._populateTempleColumns(group, frames, 5.2);
  }

  /** 8. 🌊 南国の海上トレイン：一面の大海原・砂浜＆ヤシの小島・白いヨット！ */
  _populateOceanBridge(group, frames) {
    const dummy = new THREE.Object3D();

    // 眼下に広がるエメラルドブルーの大海原
    const mid = frames[Math.floor(frames.length / 2)];
    if (mid) {
      const seaGeo = new THREE.PlaneGeometry(110, frames.length * 3.0 + 30, 8, 10);
      seaGeo.rotateX(-Math.PI / 2);
      const pAttr = seaGeo.attributes.position;
      for (let i = 0; i < pAttr.count; i++) {
        const vx = pAttr.getX(i);
        const vz = pAttr.getZ(i);
        pAttr.setY(i, Math.sin(vx * 0.35 + vz * 0.25) * 0.38);
      }
      seaGeo.computeVertexNormals();
      const sea = new THREE.Mesh(seaGeo, this.materials.oceanWater);
      sea.position.copy(mid.pos).add(new THREE.Vector3(0, -6.5, 0));
      sea.rotation.y = mid.yaw;
      sea.userData.ownGeo = true;
      group.add(sea);
    }

    // 左右に点在する南国小島（砂浜＋ヤシ）とヨット
    const spots = [];
    for (let i = 1; i < frames.length; i += 4) {
      const side = i % 2 === 0 ? -1 : 1;
      spots.push({ f: frames[i], side, i });
    }
    if (spots.length > 0) {
      const sands = new THREE.InstancedMesh(this.islandTopGeo, this.materials.sandYellow, spots.length);
      const trunks = new THREE.InstancedMesh(this.trunkGeo, this.materials.woodTimber, spots.length);
      const leaves = new THREE.InstancedMesh(this.foliageGeo, this.materials.palmLeaf, spots.length);
      const hulls = new THREE.InstancedMesh(this.hullGeo, this.materials.balloonRed, spots.length);
      const sails = new THREE.InstancedMesh(this.sailGeo, this.materials.sailWhite, spots.length);

      spots.forEach(({ f, side, i }, idx) => {
        const islPos = f.pos
          .clone()
          .addScaledVector(f.right, side * (12.5 + (i % 3) * 3.0))
          .add(new THREE.Vector3(0, -6.2, 0));

        dummy.position.copy(islPos);
        dummy.rotation.set(0, i, 0);
        dummy.scale.set(1.25, 1.3, 1.25);
        dummy.updateMatrix();
        sands.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(islPos).add(new THREE.Vector3(0, 3.0, 0));
        dummy.rotation.set(0, 0, -side * 0.18);
        dummy.scale.set(0.9, 1.5, 0.9);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(islPos).add(new THREE.Vector3(-side * 0.6, 5.8, 0));
        dummy.rotation.set(0, i, 0);
        dummy.scale.set(1.5, 0.55, 1.5);
        dummy.updateMatrix();
        leaves.setMatrixAt(idx, dummy.matrix);

        // 反対側の海上に白いヨット！
        const boatPos = f.pos
          .clone()
          .addScaledVector(f.right, -side * (9.5 + (i % 2) * 4.5))
          .add(new THREE.Vector3(0, -6.1, 0));
        dummy.position.copy(boatPos);
        dummy.rotation.set(0, f.yaw + 0.35, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        hulls.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(boatPos).add(new THREE.Vector3(0, 2.2, 0));
        dummy.scale.set(1, 1.15, 1);
        dummy.updateMatrix();
        sails.setMatrixAt(idx, dummy.matrix);
      });

      sands.instanceMatrix.needsUpdate = true;
      trunks.instanceMatrix.needsUpdate = true;
      leaves.instanceMatrix.needsUpdate = true;
      hulls.instanceMatrix.needsUpdate = true;
      sails.instanceMatrix.needsUpdate = true;
      group.add(sands, trunks, leaves, hulls, sails);
    }
  }

  /** 9. 🌃 未来のネオンシティ：ネオン高層ビル群と光のゲートアーチ！ */
  _populateCyberCity(group, frames) {
    const dummy = new THREE.Object3D();
    const basis = new THREE.Matrix4();
    const back = new THREE.Vector3();

    const bldgs = [];
    for (let i = 1; i < frames.length; i += 2) {
      for (const side of [-1, 1]) {
        bldgs.push({ f: frames[i], side, i });
      }
    }
    if (bldgs.length > 0) {
      const bodies = new THREE.InstancedMesh(this.buildingGeo, this.materials.cyberBuilding, bldgs.length);
      const cyanBands = new THREE.InstancedMesh(this.neonStripGeo, this.materials.neonCyan, bldgs.length);
      const magBands = new THREE.InstancedMesh(this.neonStripGeo, this.materials.neonMagenta, bldgs.length);

      bldgs.forEach(({ f, side, i }, idx) => {
        const hScale = 0.75 + ((i * 3 + (side > 0 ? 1 : 0)) % 4) * 0.42;
        const pos = f.pos
          .clone()
          .addScaledVector(f.right, side * (8.2 + (i % 3) * 2.5))
          .add(new THREE.Vector3(0, -4.5 + hScale * 4.0, 0));

        dummy.position.copy(pos);
        dummy.rotation.set(0, f.yaw, 0);
        dummy.scale.set(1.0, hScale, 1.0);
        dummy.updateMatrix();
        bodies.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(pos).add(new THREE.Vector3(0, hScale * 5.2, 0));
        dummy.scale.set(1.02, 1.0, 1.02);
        dummy.updateMatrix();
        cyanBands.setMatrixAt(idx, dummy.matrix);

        dummy.position.copy(pos).add(new THREE.Vector3(0, hScale * 1.4, 0));
        dummy.scale.set(1.02, 0.85, 1.02);
        dummy.updateMatrix();
        magBands.setMatrixAt(idx, dummy.matrix);
      });

      bodies.instanceMatrix.needsUpdate = true;
      cyanBands.instanceMatrix.needsUpdate = true;
      magBands.instanceMatrix.needsUpdate = true;
      group.add(bodies, cyanBands, magBands);
    }

    // 線路をまたぐ光のネオンゲートアーチ
    const gates = [];
    for (let i = 1; i < frames.length - 1; i += 3) gates.push(frames[i]);
    if (gates.length > 0) {
      const arches = new THREE.InstancedMesh(this.neonArchGeo, this.materials.neonCyan, gates.length);
      gates.forEach((f, idx) => {
        back.copy(f.tangent).negate();
        basis.makeBasis(f.right, f.up, back);
        dummy.position.copy(f.pos).addScaledVector(f.up, 0.4);
        dummy.rotation.setFromRotationMatrix(basis);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        arches.setMatrixAt(idx, dummy.matrix);
      });
      arches.instanceMatrix.needsUpdate = true;
      group.add(arches);
    }
  }

  /** 10. 🚀 宇宙の銀河鉄道：無数の星々・輪っかつき土星・色とりどりの惑星・銀河リング！ */
  _populateSpaceGalaxy(group, frames) {
    const dummy = new THREE.Object3D();
    const basis = new THREE.Matrix4();
    const back = new THREE.Vector3();

    // 周囲にきらめく星々（InstancedMesh）
    const starCount = Math.min(120, frames.length * 10);
    const stars = new THREE.InstancedMesh(this.starGeo, this.materials.starWhite, starCount);
    for (let i = 0; i < starCount; i++) {
      const f = frames[i % frames.length];
      const angle = (i * 2.39996) % (Math.PI * 2);
      const radius = 9.0 + ((i * 7) % 18);
      dummy.position
        .copy(f.pos)
        .addScaledVector(f.right, Math.cos(angle) * radius)
        .addScaledVector(f.up, Math.sin(angle) * radius * 0.75 + 2.0);
      dummy.rotation.set(i, i * 0.7, 0);
      const sc = 0.55 + (i % 4) * 0.35;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      stars.setMatrixAt(i, dummy.matrix);
    }
    stars.instanceMatrix.needsUpdate = true;
    group.add(stars);

    // 輪っかつき土星＆色とりどりの惑星
    const planetSlots = [];
    for (let i = 2; i < frames.length; i += 4) {
      planetSlots.push({ f: frames[i], side: i % 8 < 4 ? -1 : 1, i });
    }
    if (planetSlots.length > 0) {
      const orangeP = new THREE.InstancedMesh(this.planetGeo, this.materials.planetOrange, planetSlots.length);
      const rings = new THREE.InstancedMesh(this.ringGeo, this.materials.saturnRing, planetSlots.length);
      const cyanP = new THREE.InstancedMesh(this.planetGeo, this.materials.planetCyan, planetSlots.length);

      planetSlots.forEach(({ f, side, i }, idx) => {
        const satPos = f.pos
          .clone()
          .addScaledVector(f.right, side * (16.5 + (i % 3) * 4.0))
          .add(new THREE.Vector3(0, 6.0 + (i % 3) * 3.0, 0));
        const sc = 0.9 + (i % 2) * 0.35;

        dummy.position.copy(satPos);
        dummy.rotation.set(0.2, i * 0.5, 0.25);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        orangeP.setMatrixAt(idx, dummy.matrix);
        rings.setMatrixAt(idx, dummy.matrix);

        // 反対側に青い惑星！
        const bluePos = f.pos
          .clone()
          .addScaledVector(f.right, -side * (14.0 + (i % 3) * 3.5))
          .add(new THREE.Vector3(0, -1.5 + (i % 4) * 2.5, 0));
        dummy.position.copy(bluePos);
        dummy.rotation.set(0, i, 0);
        dummy.scale.setScalar(0.75 + (i % 3) * 0.22);
        dummy.updateMatrix();
        cyanP.setMatrixAt(idx, dummy.matrix);
      });

      orangeP.instanceMatrix.needsUpdate = true;
      rings.instanceMatrix.needsUpdate = true;
      cyanP.instanceMatrix.needsUpdate = true;
      group.add(orangeP, rings, cyanP);
    }

    // 銀河鉄道を導く黄金の光アーチ
    const gates = [];
    for (let i = 1; i < frames.length - 1; i += 4) gates.push(frames[i]);
    if (gates.length > 0) {
      const arches = new THREE.InstancedMesh(this.neonArchGeo, this.materials.neonGold, gates.length);
      gates.forEach((f, idx) => {
        back.copy(f.tangent).negate();
        basis.makeBasis(f.right, f.up, back);
        dummy.position.copy(f.pos).addScaledVector(f.up, 0.3);
        dummy.rotation.setFromRotationMatrix(basis);
        dummy.scale.set(1.05, 1.05, 1.05);
        dummy.updateMatrix();
        arches.setMatrixAt(idx, dummy.matrix);
      });
      arches.instanceMatrix.needsUpdate = true;
      group.add(arches);
    }
  }

  /** 地底湖：天井の鍾乳石と発光きのこ＋水面 */
  _populateLakeCavern(group, frames, wallOffset) {
    const items = [];
    for (let i = 1; i < frames.length - 1; i += 2) {
      items.push({ f: frames[i], side: i % 2 === 0 ? -1 : 1, i });
    }
    if (items.length > 0) {
      const stal = new THREE.InstancedMesh(this.stalactiteGeo, this.materials.lakeWall, items.length);
      const mush = new THREE.InstancedMesh(this.mushroomCapGeo, this.materials.glowMushroom, items.length);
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

  /** 古代遺跡の神殿：立ち並ぶ神殿石柱＋黄金のかがり火鉢＋神秘の青い炎 */
  _populateTempleColumns(group, frames, wallOffset) {
    const placements = [];
    for (let i = 1; i < frames.length - 1; i += 3) {
      for (const side of [-1, 1]) {
        placements.push({ f: frames[i], side });
      }
    }
    if (placements.length === 0) return;

    const cols = new THREE.InstancedMesh(this.templeColumnGeo, this.materials.templeStone, placements.length);
    const braziers = new THREE.InstancedMesh(this.mushroomCapGeo, this.materials.gold, placements.length);
    const flames = new THREE.InstancedMesh(this.torchFlameGeo, this.materials.templeFlame, placements.length);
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

    const sticks = new THREE.InstancedMesh(this.torchStickGeo, this.materials.woodTimber, placements.length);
    const flames = new THREE.InstancedMesh(this.torchFlameGeo, this.materials.torchFlame, placements.length);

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

  /** 谷底の溶岩川／水面メッシュを生成 */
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
    const mesh = new THREE.Mesh(geo, isWater ? this.materials.water : this.materials.lava);
    mesh.position.set(centerPos.x, centerPos.y + dropY, centerPos.z);
    mesh.userData.ownGeo = true;
    return mesh;
  }

  /** 木組みの坑道サポート門 */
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

  /** スタート地点の観音開きゲート */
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

    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI * 0.15 - (i / 5) * Math.PI * 0.7;
      const col = new THREE.Mesh(this.templeColumnGeo, this.materials.gold);
      col.position.set(Math.cos(ang) * 10.5, 2.5, -4 + Math.sin(ang) * 10.5);
      room.add(col);
    }

    const pedestalGeo = new THREE.CylinderGeometry(3.8, 4.6, 1.1, 8);
    const pedestal = new THREE.Mesh(pedestalGeo, this.materials.gold);
    pedestal.position.set(0, -0.2, -5.8);
    pedestal.userData.ownGeo = true;
    room.add(pedestal);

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

    const confettiCount = 90;
    const confettiGeo = new THREE.PlaneGeometry(0.26, 0.16);
    const confettiMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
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
