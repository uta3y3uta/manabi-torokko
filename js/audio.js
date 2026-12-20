/**
 * Web Audio API シネマティック・マルチジャンル音源合成エンジン（外部音源ファイル一切不使用）
 * - ステレオ・ホールリバーブ ＋ ステレオ・ピンポンディレイ ＋ マスタリングEQ＆コンプレッサー
 * - 選べる5曲の本格16小節BGM（Aメロ8小節＋サビ8小節の大展開・局面連動）:
 *   1. adventure   : 黄金の秘境オーケストラ（王道テレビ冒険クイズ番組・転調サビ展開）
 *   2. brass_show  : ゴージャス・クイズショー（華やかビッグバンド＆ファンクブラス＋FMエレピ）
 *   3. cyber_rush  : ネオン・ハイスピード（4つ打ちキック＋スーパーソー＋高速アルペジオEDM）
 *   4. temple_drum : 古代遺跡の太鼓と笛（和太鼓＆大タム＋跳ねるマリンバ＋ビブラート民族笛）
 *   5. hero_rock   : 激走！ブラスロック（歪みパワーコードギター＋疾走ロックドラム＋熱いブラス）
 * - テレビの大型冒険クイズ番組級の豪華効果音一式
 * - iPad Safari 対応（初回ユーザー操作で AudioContext 作成・resume）
 */

const TRACK_BASE_BPM = {
  adventure: 126,
  brass_show: 126,
  cyber_rush: 132,
  temple_drum: 124,
  hero_rock: 136
};

// =========================================================================
// 5曲の16小節（Aメロ8小節＋サビ8小節）オリジナル楽曲スコア定義
// =========================================================================

// 1. 黄金の秘境オーケストラ（Dm Aメロ → Fメジャー高揚サビ！）
const SCORE_ADVENTURE = {
  chords: [
    // Aメロ（緊迫と期待の短調）
    { root: 73.42, pad: [293.66, 349.23, 440.0], ost: [293.66, 440.0, 349.23, 440.0] }, // Dm
    { root: 58.27, pad: [233.08, 293.66, 349.23], ost: [233.08, 349.23, 293.66, 349.23] }, // Bb
    { root: 65.41, pad: [261.63, 329.63, 392.0], ost: [261.63, 392.0, 329.63, 392.0] }, // C
    { root: 55.0, pad: [220.0, 277.18, 329.63], ost: [220.0, 329.63, 277.18, 329.63] }, // A7
    { root: 73.42, pad: [293.66, 349.23, 440.0], ost: [293.66, 440.0, 587.33, 440.0] }, // Dm
    { root: 98.0, pad: [293.66, 392.0, 466.16], ost: [392.0, 466.16, 587.33, 466.16] }, // Gm
    { root: 58.27, pad: [233.08, 349.23, 466.16], ost: [349.23, 466.16, 587.33, 466.16] }, // Bb
    { root: 55.0, pad: [220.0, 277.18, 392.0], ost: [329.63, 440.0, 554.37, 440.0] }, // A7
    // サビ（Fメジャーへ華やかに開ける大冒険！）
    { root: 87.31, pad: [349.23, 440.0, 523.25], ost: [349.23, 523.25, 440.0, 523.25] }, // F
    { root: 65.41, pad: [329.63, 392.0, 523.25], ost: [392.0, 523.25, 659.25, 523.25] }, // C
    { root: 73.42, pad: [293.66, 349.23, 440.0], ost: [293.66, 440.0, 587.33, 440.0] }, // Dm
    { root: 55.0, pad: [261.63, 329.63, 440.0], ost: [329.63, 440.0, 523.25, 440.0] }, // Am
    { root: 58.27, pad: [233.08, 293.66, 349.23], ost: [293.66, 466.16, 587.33, 466.16] }, // Bb
    { root: 87.31, pad: [349.23, 440.0, 523.25], ost: [349.23, 523.25, 698.46, 523.25] }, // F
    { root: 98.0, pad: [293.66, 392.0, 466.16], ost: [392.0, 466.16, 587.33, 466.16] }, // Gm
    { root: 55.0, pad: [220.0, 277.18, 329.63, 392.0], ost: [329.63, 440.0, 554.37, 659.25] } // A7
  ],
  melody: [
    [587.33, 0, 0, 587.33, 659.25, 0, 698.46, 0, 880.0, 0, 0, 0, 698.46, 0, 659.25, 0],
    [587.33, 0, 0, 466.16, 587.33, 0, 698.46, 0, 783.99, 0, 0, 0, 698.46, 0, 587.33, 0],
    [659.25, 0, 0, 523.25, 659.25, 0, 783.99, 0, 880.0, 0, 783.99, 0, 659.25, 0, 587.33, 0],
    [554.37, 0, 0, 0, 659.25, 0, 880.0, 0, 783.99, 0, 659.25, 0, 554.37, 0, 0, 0],
    [587.33, 0, 659.25, 698.46, 880.0, 0, 0, 0, 1046.5, 0, 880.0, 0, 698.46, 0, 587.33, 0],
    [783.99, 0, 0, 698.46, 783.99, 0, 932.33, 0, 880.0, 0, 783.99, 0, 698.46, 0, 0, 0],
    [932.33, 0, 0, 880.0, 783.99, 0, 698.46, 0, 783.99, 0, 880.0, 0, 932.33, 0, 0, 0],
    [880.0, 0, 0, 0, 830.61, 0, 880.0, 0, 1108.73, 0, 0, 0, 0, 0, 0, 0],
    // サビ旋律（雄大で覚えやすい冒険テーマ）
    [1046.5, 0, 0, 880.0, 1046.5, 0, 1174.66, 0, 1396.91, 0, 0, 0, 1318.51, 0, 1174.66, 0],
    [1046.5, 0, 0, 783.99, 880.0, 0, 1046.5, 0, 1174.66, 0, 1046.5, 0, 880.0, 0, 783.99, 0],
    [880.0, 0, 0, 698.46, 880.0, 0, 1046.5, 0, 1174.66, 0, 0, 0, 1046.5, 0, 880.0, 0],
    [1046.5, 0, 0, 0, 880.0, 0, 783.99, 0, 659.25, 0, 0, 0, 783.99, 0, 880.0, 0],
    [932.33, 0, 0, 880.0, 932.33, 0, 1174.66, 0, 1396.91, 0, 0, 0, 1174.66, 0, 1046.5, 0],
    [1046.5, 0, 0, 880.0, 698.46, 0, 880.0, 0, 1046.5, 0, 0, 0, 1174.66, 0, 1318.51, 0],
    [1174.66, 0, 0, 1046.5, 932.33, 0, 783.99, 0, 932.33, 0, 1046.5, 0, 1174.66, 0, 0, 0],
    [1108.73, 0, 0, 0, 880.0, 0, 1108.73, 0, 1318.51, 0, 0, 0, 0, 0, 0, 0]
  ]
};

// 2. ゴージャス・クイズショー（ゴールデンタイムの華やかファンクブラス＆FMエレピ）
const SCORE_BRASS_SHOW = {
  chords: [
    { root: 65.41, pad: [261.63, 311.13, 392.0, 466.16] }, // Cm7
    { root: 87.31, pad: [261.63, 311.13, 349.23, 415.3] }, // Fm7
    { root: 58.27, pad: [233.08, 293.66, 349.23, 415.3] }, // Bb7
    { root: 77.78, pad: [233.08, 311.13, 392.0, 466.16] }, // EbMaj7
    { root: 103.83, pad: [261.63, 311.13, 392.0, 415.3] }, // AbMaj7
    { root: 87.31, pad: [261.63, 349.23, 415.3, 466.16] }, // Fm7
    { root: 98.0, pad: [246.94, 293.66, 349.23, 392.0] }, // G7
    { root: 98.0, pad: [246.94, 311.13, 392.0, 466.16] }, // G7#5
    // サビ（超華やかテレビスタジオ・ショータイム！）
    { root: 77.78, pad: [311.13, 392.0, 466.16, 587.33] }, // EbMaj7
    { root: 58.27, pad: [293.66, 349.23, 466.16, 523.25] }, // Bb
    { root: 65.41, pad: [261.63, 311.13, 392.0, 466.16] }, // Cm7
    { root: 98.0, pad: [293.66, 349.23, 392.0, 466.16] }, // Gm7
    { root: 103.83, pad: [261.63, 311.13, 415.3, 523.25] }, // Ab
    { root: 77.78, pad: [311.13, 392.0, 466.16, 622.25] }, // Eb
    { root: 87.31, pad: [261.63, 349.23, 415.3, 523.25] }, // Fm7
    { root: 58.27, pad: [293.66, 349.23, 415.3, 466.16] } // Bb7
  ],
  melody: [
    [523.25, 0, 0, 622.25, 0, 0, 698.46, 0, 783.99, 0, 622.25, 0, 523.25, 0, 466.16, 0],
    [523.25, 0, 0, 415.3, 0, 0, 523.25, 0, 622.25, 0, 0, 0, 523.25, 0, 0, 0],
    [587.33, 0, 0, 698.46, 0, 0, 830.61, 0, 783.99, 0, 698.46, 0, 587.33, 0, 466.16, 0],
    [622.25, 0, 0, 0, 783.99, 0, 932.33, 0, 0, 0, 783.99, 0, 622.25, 0, 0, 0],
    [830.61, 0, 0, 783.99, 0, 0, 622.25, 0, 830.61, 0, 932.33, 0, 1046.5, 0, 0, 0],
    [1046.5, 0, 0, 932.33, 0, 0, 830.61, 0, 698.46, 0, 622.25, 0, 523.25, 0, 0, 0],
    [783.99, 0, 0, 783.99, 0, 783.99, 830.61, 0, 987.77, 0, 0, 0, 783.99, 0, 0, 0],
    [987.77, 0, 0, 0, 1046.5, 0, 1174.66, 0, 0, 0, 0, 0, 783.99, 0, 932.33, 0],
    // サビ（キレキレのショーブラス！）
    [932.33, 0, 0, 783.99, 0, 0, 932.33, 0, 1244.51, 0, 0, 0, 1174.66, 0, 932.33, 0],
    [1174.66, 0, 0, 932.33, 0, 0, 698.46, 0, 932.33, 0, 0, 0, 783.99, 0, 0, 0],
    [783.99, 0, 0, 622.25, 0, 0, 783.99, 0, 1046.5, 0, 0, 0, 932.33, 0, 783.99, 0],
    [932.33, 0, 0, 783.99, 0, 0, 587.33, 0, 783.99, 0, 0, 0, 622.25, 0, 0, 0],
    [830.61, 0, 0, 932.33, 0, 0, 1046.5, 0, 1244.51, 0, 0, 0, 1046.5, 0, 830.61, 0],
    [932.33, 0, 0, 783.99, 0, 0, 622.25, 0, 932.33, 0, 1046.5, 0, 1244.51, 0, 0, 0],
    [1046.5, 0, 0, 830.61, 0, 0, 698.46, 0, 830.61, 0, 932.33, 0, 1046.5, 0, 0, 0],
    [1174.66, 0, 0, 0, 1174.66, 0, 1244.51, 0, 1396.91, 0, 0, 0, 0, 0, 0, 0]
  ]
};

// 3. ネオン・ハイスピード（爽快4つ打ちEDM＆シンセウェーブ）
const SCORE_CYBER_RUSH = {
  chords: [
    { root: 55.0, pad: [220.0, 261.63, 329.63, 392.0], arp: [440.0, 523.25, 659.25, 880.0] }, // Am7
    { root: 87.31, pad: [261.63, 349.23, 440.0, 523.25], arp: [349.23, 440.0, 523.25, 698.46] }, // F
    { root: 65.41, pad: [261.63, 329.63, 392.0, 493.88], arp: [523.25, 659.25, 783.99, 1046.5] }, // CMaj7
    { root: 98.0, pad: [246.94, 293.66, 392.0, 493.88], arp: [392.0, 493.88, 587.33, 783.99] }, // G
    { root: 55.0, pad: [220.0, 261.63, 329.63, 440.0], arp: [440.0, 523.25, 659.25, 880.0] }, // Am
    { root: 87.31, pad: [261.63, 349.23, 440.0, 523.25], arp: [349.23, 523.25, 698.46, 880.0] }, // F
    { root: 73.42, pad: [293.66, 349.23, 440.0, 523.25], arp: [587.33, 698.46, 880.0, 1046.5] }, // Dm7
    { root: 82.41, pad: [246.94, 329.63, 415.3, 493.88], arp: [329.63, 415.3, 493.88, 659.25] }, // E7
    // サビ（王道エモ疾走進行 F -> G -> Em -> Am！）
    { root: 87.31, pad: [261.63, 349.23, 440.0, 523.25], arp: [698.46, 880.0, 1046.5, 1396.91] }, // F
    { root: 98.0, pad: [293.66, 392.0, 493.88, 587.33], arp: [783.99, 987.77, 1174.66, 1567.98] }, // G
    { root: 82.41, pad: [246.94, 329.63, 392.0, 493.88], arp: [659.25, 783.99, 987.77, 1318.51] }, // Em7
    { root: 55.0, pad: [261.63, 329.63, 440.0, 523.25], arp: [880.0, 1046.5, 1318.51, 1760.0] }, // Am
    { root: 87.31, pad: [261.63, 349.23, 440.0, 523.25], arp: [698.46, 880.0, 1046.5, 1396.91] }, // F
    { root: 98.0, pad: [293.66, 392.0, 493.88, 587.33], arp: [783.99, 987.77, 1174.66, 1567.98] }, // G
    { root: 65.41, pad: [261.63, 329.63, 392.0, 523.25], arp: [523.25, 659.25, 783.99, 1046.5] }, // C
    { root: 82.41, pad: [246.94, 329.63, 415.3, 493.88], arp: [659.25, 830.61, 987.77, 1318.51] } // E7
  ],
  melody: [
    [880.0, 0, 0, 783.99, 880.0, 0, 1046.5, 0, 987.77, 0, 783.99, 0, 659.25, 0, 0, 0],
    [698.46, 0, 0, 659.25, 698.46, 0, 880.0, 0, 783.99, 0, 0, 0, 659.25, 0, 0, 0],
    [1046.5, 0, 0, 987.77, 1046.5, 0, 1318.51, 0, 1174.66, 0, 1046.5, 0, 783.99, 0, 0, 0],
    [783.99, 0, 880.0, 987.77, 1174.66, 0, 987.77, 0, 880.0, 0, 0, 0, 783.99, 0, 0, 0],
    [880.0, 0, 0, 1046.5, 1174.66, 0, 1318.51, 0, 1046.5, 0, 880.0, 0, 659.25, 0, 0, 0],
    [698.46, 0, 0, 880.0, 1046.5, 0, 1174.66, 0, 1046.5, 0, 880.0, 0, 0, 0, 0, 0],
    [1174.66, 0, 0, 1046.5, 880.0, 0, 698.46, 0, 880.0, 0, 1046.5, 0, 1174.66, 0, 0, 0],
    [1318.51, 0, 0, 0, 1174.66, 0, 1046.5, 0, 987.77, 0, 830.61, 0, 659.25, 0, 0, 0],
    // サビ（突き抜けるスーパーシンセリード！）
    [1396.91, 0, 0, 1318.51, 1396.91, 0, 1567.98, 0, 1318.51, 0, 0, 0, 1046.5, 0, 880.0, 0],
    [1174.66, 0, 0, 1046.5, 1174.66, 0, 1318.51, 0, 1567.98, 0, 0, 0, 1174.66, 0, 0, 0],
    [1318.51, 0, 0, 1174.66, 1318.51, 0, 1567.98, 0, 1975.53, 0, 1760.0, 0, 1567.98, 0, 0, 0],
    [1760.0, 0, 0, 1567.98, 1318.51, 0, 1046.5, 0, 1318.51, 0, 0, 0, 1046.5, 0, 0, 0],
    [1396.91, 0, 0, 1318.51, 1396.91, 0, 1760.0, 0, 1567.98, 0, 1396.91, 0, 1318.51, 0, 0, 0],
    [1567.98, 0, 0, 1396.91, 1318.51, 0, 1174.66, 0, 1567.98, 0, 0, 0, 1760.0, 0, 0, 0],
    [1567.98, 0, 1318.51, 0, 1046.5, 0, 1318.51, 0, 1567.98, 0, 0, 0, 1318.51, 0, 0, 0],
    [1661.22, 0, 0, 0, 1318.51, 0, 1661.22, 0, 1975.53, 0, 0, 0, 0, 0, 0, 0]
  ]
};

// 4. 古代遺跡の太鼓と笛（ペンタトニック＆ドリアン秘境探検！）
const SCORE_TEMPLE_DRUM = {
  chords: [
    { root: 73.42, pad: [293.66, 440.0, 523.25], marimba: [293.66, 349.23, 440.0, 523.25] }, // Dm7
    { root: 73.42, pad: [293.66, 392.0, 440.0], marimba: [293.66, 392.0, 440.0, 587.33] }, // Dsus4
    { root: 65.41, pad: [261.63, 392.0, 440.0], marimba: [261.63, 329.63, 392.0, 523.25] }, // C6
    { root: 58.27, pad: [233.08, 349.23, 440.0], marimba: [233.08, 293.66, 349.23, 466.16] }, // BbMaj7
    { root: 73.42, pad: [293.66, 440.0, 523.25], marimba: [293.66, 349.23, 440.0, 587.33] }, // Dm7
    { root: 98.0, pad: [293.66, 392.0, 466.16], marimba: [392.0, 466.16, 587.33, 698.46] }, // Gm
    { root: 65.41, pad: [261.63, 329.63, 392.0], marimba: [261.63, 392.0, 523.25, 659.25] }, // C
    { root: 55.0, pad: [220.0, 329.63, 392.0], marimba: [220.0, 293.66, 329.63, 440.0] }, // Asus4
    // サビ（壮大な遺跡神殿の鼓動＋ホルン＆フルート！）
    { root: 87.31, pad: [349.23, 440.0, 523.25], marimba: [349.23, 440.0, 523.25, 698.46] }, // F
    { root: 65.41, pad: [261.63, 392.0, 523.25], marimba: [392.0, 523.25, 659.25, 783.99] }, // C
    { root: 73.42, pad: [293.66, 349.23, 440.0], marimba: [293.66, 440.0, 587.33, 698.46] }, // Dm
    { root: 58.27, pad: [233.08, 349.23, 466.16], marimba: [293.66, 466.16, 587.33, 783.99] }, // Bb
    { root: 98.0, pad: [293.66, 392.0, 466.16], marimba: [392.0, 466.16, 587.33, 783.99] }, // Gm
    { root: 73.42, pad: [293.66, 440.0, 587.33], marimba: [440.0, 587.33, 698.46, 880.0] }, // Dm
    { root: 58.27, pad: [233.08, 293.66, 392.0], marimba: [349.23, 466.16, 587.33, 698.46] }, // Bb
    { root: 55.0, pad: [220.0, 277.18, 329.63], marimba: [329.63, 440.0, 554.37, 659.25] } // A7
  ],
  melody: [
    [587.33, 0, 0, 0, 698.46, 0, 783.99, 0, 880.0, 0, 783.99, 0, 698.46, 0, 587.33, 0],
    [783.99, 0, 0, 698.46, 587.33, 0, 523.25, 0, 587.33, 0, 0, 0, 0, 0, 0, 0],
    [523.25, 0, 0, 587.33, 659.25, 0, 783.99, 0, 880.0, 0, 783.99, 0, 659.25, 0, 523.25, 0],
    [587.33, 0, 0, 698.46, 783.99, 0, 698.46, 0, 587.33, 0, 0, 0, 0, 0, 0, 0],
    [880.0, 0, 0, 783.99, 880.0, 0, 1046.5, 0, 1174.66, 0, 1046.5, 0, 880.0, 0, 783.99, 0],
    [783.99, 0, 0, 698.46, 587.33, 0, 698.46, 0, 783.99, 0, 0, 0, 880.0, 0, 0, 0],
    [1046.5, 0, 0, 880.0, 783.99, 0, 659.25, 0, 783.99, 0, 880.0, 0, 1046.5, 0, 0, 0],
    [880.0, 0, 0, 0, 783.99, 0, 880.0, 0, 1174.66, 0, 0, 0, 0, 0, 0, 0],
    // サビ（秘境フルート＆ホルンユニゾン！）
    [1046.5, 0, 0, 880.0, 1046.5, 0, 1174.66, 0, 1396.91, 0, 0, 0, 1174.66, 0, 1046.5, 0],
    [1046.5, 0, 0, 783.99, 880.0, 0, 1046.5, 0, 1174.66, 0, 1046.5, 0, 880.0, 0, 0, 0],
    [1174.66, 0, 0, 1046.5, 880.0, 0, 698.46, 0, 880.0, 0, 1046.5, 0, 1174.66, 0, 0, 0],
    [932.33, 0, 0, 880.0, 783.99, 0, 698.46, 0, 783.99, 0, 0, 0, 880.0, 0, 0, 0],
    [1174.66, 0, 0, 1046.5, 1174.66, 0, 1396.91, 0, 1567.98, 0, 1396.91, 0, 1174.66, 0, 0, 0],
    [1174.66, 0, 0, 1046.5, 880.0, 0, 1046.5, 0, 1174.66, 0, 0, 0, 1396.91, 0, 0, 0],
    [1396.91, 0, 0, 1174.66, 1046.5, 0, 932.33, 0, 1046.5, 0, 1174.66, 0, 0, 0, 0, 0],
    [1108.73, 0, 0, 0, 880.0, 0, 1108.73, 0, 1318.51, 0, 0, 0, 0, 0, 0, 0]
  ]
};

// 5. 激走！ブラスロック（アニメ主題歌級の熱いロックギター＆ブラス！）
const SCORE_HERO_ROCK = {
  chords: [
    // Aメロ（Em系疾走ロック）
    { root: 82.41, pad: [329.63, 392.0, 493.88] }, // Em
    { root: 65.41, pad: [261.63, 329.63, 392.0] }, // C
    { root: 73.42, pad: [293.66, 369.99, 440.0] }, // D
    { root: 98.0, pad: [293.66, 392.0, 493.88] }, // G
    { root: 82.41, pad: [329.63, 392.0, 493.88] }, // Em
    { root: 65.41, pad: [261.63, 329.63, 392.0] }, // C
    { root: 55.0, pad: [220.0, 261.63, 329.63] }, // Am
    { root: 61.74, pad: [246.94, 311.13, 369.99] }, // B7
    // サビ（Gメジャーの突き抜けるヒーロー・ブラスロック！）
    { root: 98.0, pad: [293.66, 392.0, 493.88] }, // G
    { root: 73.42, pad: [293.66, 369.99, 440.0] }, // D
    { root: 82.41, pad: [329.63, 392.0, 493.88] }, // Em
    { root: 61.74, pad: [246.94, 293.66, 369.99] }, // Bm
    { root: 65.41, pad: [261.63, 329.63, 392.0] }, // C
    { root: 98.0, pad: [293.66, 392.0, 493.88] }, // G
    { root: 55.0, pad: [261.63, 329.63, 440.0] }, // Am
    { root: 73.42, pad: [293.66, 369.99, 440.0, 523.25] } // D7
  ],
  melody: [
    [659.25, 0, 0, 659.25, 783.99, 0, 987.77, 0, 880.0, 0, 783.99, 0, 659.25, 0, 0, 0],
    [523.25, 0, 0, 659.25, 783.99, 0, 659.25, 0, 587.33, 0, 0, 0, 523.25, 0, 0, 0],
    [587.33, 0, 0, 739.99, 880.0, 0, 987.77, 0, 880.0, 0, 739.99, 0, 587.33, 0, 0, 0],
    [783.99, 0, 0, 0, 880.0, 0, 987.77, 0, 0, 0, 880.0, 0, 783.99, 0, 0, 0],
    [987.77, 0, 0, 880.0, 783.99, 0, 659.25, 0, 783.99, 0, 880.0, 0, 987.77, 0, 0, 0],
    [1046.5, 0, 0, 987.77, 880.0, 0, 783.99, 0, 659.25, 0, 783.99, 0, 1046.5, 0, 0, 0],
    [880.0, 0, 0, 783.99, 880.0, 0, 1046.5, 0, 987.77, 0, 880.0, 0, 0, 0, 0, 0],
    [987.77, 0, 0, 0, 987.77, 0, 1108.73, 0, 1244.51, 0, 0, 0, 0, 0, 0, 0],
    // サビ（超爽快ヒーロー旋律！）
    [1174.66, 0, 0, 987.77, 1174.66, 0, 1318.51, 0, 1567.98, 0, 0, 0, 1479.98, 0, 1318.51, 0],
    [1174.66, 0, 0, 880.0, 987.77, 0, 1174.66, 0, 1318.51, 0, 1174.66, 0, 987.77, 0, 0, 0],
    [1318.51, 0, 0, 1174.66, 1318.51, 0, 1567.98, 0, 1479.98, 0, 1318.51, 0, 1174.66, 0, 0, 0],
    [987.77, 0, 0, 0, 1174.66, 0, 1318.51, 0, 1479.98, 0, 0, 0, 1174.66, 0, 0, 0],
    [1046.5, 0, 0, 987.77, 1046.5, 0, 1318.51, 0, 1567.98, 0, 0, 0, 1318.51, 0, 1046.5, 0],
    [1174.66, 0, 0, 987.77, 783.99, 0, 987.77, 0, 1174.66, 0, 0, 0, 1318.51, 0, 0, 0],
    [1318.51, 0, 0, 1174.66, 1046.5, 0, 880.0, 0, 1046.5, 0, 1174.66, 0, 1318.51, 0, 0, 0],
    [1479.98, 0, 0, 0, 1479.98, 0, 1567.98, 0, 1760.0, 0, 0, 0, 0, 0, 0, 0]
  ]
};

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
    this.delaySend = null;
    this.driveCurve = null;

    this.volume = 0.85;
    this.muted = false;
    this.unlocked = false;

    this.pinkNoiseBuffer = null;
    this.whiteNoiseBuffer = null;

    this.rollSource = null;
    this.rollFilter = null;
    this.rollGain = null;
    this.railRingFilter = null;
    this.railRingGain = null;
    this.windFilter = null;
    this.windGain = null;

    this._drumRollTimer = null;
    this._riserNodes = null;

    // BGMシーケンサー状態
    this.bgmPlaying = false;
    this.bgmTrack = 'adventure';
    this.bgmBpm = 126;
    this.bgmProgress = 0; // 0..1 進行度によるテンポ加算
    this.bgmMode = 'normal'; // 'normal' | 'quiz' | 'judge' | 'climax'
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

      // マスタリング段
      this.lowShelf = this.ctx.createBiquadFilter();
      this.lowShelf.type = 'lowshelf';
      this.lowShelf.frequency.value = 105;
      this.lowShelf.gain.value = 4.0;

      this.highShelf = this.ctx.createBiquadFilter();
      this.highShelf.type = 'highshelf';
      this.highShelf.frequency.value = 5200;
      this.highShelf.gain.value = 2.8;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -13;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4.2;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();

      this.sfxGain.gain.value = 0.96;
      this.bgmGain.gain.value = 0.62;

      // 1. ステレオ・コンサートホールリバーブ
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.34;
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this._createHallImpulseResponse(1.65, 2.7);
      this.reverbReturn = this.ctx.createGain();
      this.reverbReturn.gain.value = 0.54;

      const revLP = this.ctx.createBiquadFilter();
      revLP.type = 'lowpass';
      revLP.frequency.value = 4400;

      this.sfxGain.connect(this.reverbSend);
      this.bgmGain.connect(this.reverbSend);
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(revLP);
      revLP.connect(this.reverbReturn);
      this.reverbReturn.connect(this.lowShelf);

      // 2. ステレオ・ピンポンディレイ（メロディ＆エレピ＆ギターにプロ級の立体感！）
      this.delaySend = this.ctx.createGain();
      this.delaySend.gain.value = 0.28;
      const delayL = this.ctx.createDelay(1.0);
      const delayR = this.ctx.createDelay(1.0);
      delayL.delayTime.value = 0.23;
      delayR.delayTime.value = 0.34;

      const fbL = this.ctx.createGain();
      const fbR = this.ctx.createGain();
      fbL.gain.value = 0.34;
      fbR.gain.value = 0.34;

      const dFilter = this.ctx.createBiquadFilter();
      dFilter.type = 'lowpass';
      dFilter.frequency.value = 2800;

      this.delaySend.connect(dFilter);
      dFilter.connect(delayL);
      dFilter.connect(delayR);
      delayL.connect(fbL);
      fbL.connect(delayR);
      delayR.connect(fbR);
      fbR.connect(delayL);

      const delayRet = this.ctx.createGain();
      delayRet.gain.value = 0.45;
      this._connectWithPan(delayL, delayRet, -0.65);
      this._connectWithPan(delayR, delayRet, 0.65);
      delayRet.connect(this.lowShelf);

      // ドライ出力
      this.sfxGain.connect(this.lowShelf);
      this.bgmGain.connect(this.lowShelf);

      this.lowShelf.connect(this.highShelf);
      this.highShelf.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.driveCurve = this._createDistortionCurve(28);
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

  _createDistortionCurve(amount = 24) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  _createHallImpulseResponse(durationSec, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = this.ctx.createBuffer(2, length, rate);
    const preDelay = Math.floor(rate * 0.016);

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
        lp = lp * 0.6 + white * 0.4;
        const earlyBoost = i < preDelay + rate * 0.05 ? 1.35 : 1.0;
        data[i] = lp * env * earlyBoost * 0.65;
      }
    }
    return impulse;
  }

  _createNoiseBuffers() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;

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

    const whiteBuf = this.ctx.createBuffer(1, length, sampleRate);
    const wData = whiteBuf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = whiteBuf;
  }

  _setupContinuousLoops() {
    if (!this.ctx || !this.pinkNoiseBuffer) return;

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
    if (this.bgmMode === 'quiz') return 0.52;
    if (this.bgmMode === 'climax') return 0.68;
    return 0.62;
  }

  // =========================================================================
  // プロ級シンセ＆パーカッション音源プリセット
  // =========================================================================

  /** パンチの効いた本物級キックドラム */
  _playKick(t, vol, dest) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.055);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.22);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + 0.26);

    // ビーターのアタッククリック
    const clk = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    clk.type = 'triangle';
    clk.frequency.setValueAtTime(1100, t);
    clk.frequency.exponentialRampToValueAtTime(180, t + 0.018);
    cg.gain.setValueAtTime(vol * 0.42, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
    clk.connect(cg);
    cg.connect(dest);
    clk.start(t);
    clk.stop(t + 0.025);
  }

  /** キレの良いハイハット（クローズ／オープン） */
  _playHiHat(t, vol, dest, open = false, pan = 0.22) {
    if (!this.whiteNoiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, t);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(9800, t);
    bp.Q.value = 1.2;

    const dur = open ? 0.22 : 0.048;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    this._connectWithPan(g, dest, pan);
    src.start(t, Math.random() * 0.6, dur + 0.02);
  }

  /** 3連マイクロディレイによる厚みあるハンドクラップ（ファンク＆EDM） */
  _playClap(t, vol, dest) {
    if (!this.whiteNoiseBuffer) return;
    for (const [dt, amp] of [
      [0, 0.7],
      [0.011, 0.85],
      [0.022, 1.0]
    ]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1350, t + dt);
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      const dur = dt === 0.022 ? 0.14 : 0.03;
      g.gain.setValueAtTime(vol * amp, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(t + dt, Math.random() * 0.5, dur + 0.01);
    }
  }

  /** 和太鼓・大タム（古代遺跡曲・迫力パーカッション） */
  _playTaiko(t, freq, vol, dest, pan = 0) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.65, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.065);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.86, t + 0.42);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
    osc.connect(g);
    this._connectWithPan(g, dest, pan);
    osc.start(t);
    osc.stop(t + 0.46);

    if (this.pinkNoiseBuffer) {
      const hit = this.ctx.createBufferSource();
      hit.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq * 3.8, t);
      bp.Q.value = 1.4;
      const hg = this.ctx.createGain();
      hg.gain.setValueAtTime(vol * 0.55, t);
      hg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      hit.connect(bp);
      bp.connect(hg);
      this._connectWithPan(hg, dest, pan);
      hit.start(t, Math.random() * 0.8, 0.1);
    }
  }

  /** オーケストラ・ティンパニ */
  _playTimpani(t, freq, vol, dest, dur = 0.52) {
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

    if (this.pinkNoiseBuffer) {
      const hit = this.ctx.createBufferSource();
      hit.buffer = this.pinkNoiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, t);
      const hg = this.ctx.createGain();
      hg.gain.setValueAtTime(vol * 0.5, t);
      hg.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      hit.connect(lp);
      lp.connect(hg);
      hg.connect(dest);
      hit.start(t, Math.random() * 0.8, 0.09);
    }
  }

  /** タイトなスネアドラム */
  _playSnare(t, vol, dest, accent = false) {
    if (!this.whiteNoiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(accent ? 2450 : 1900, t);
    bp.Q.value = 1.05;

    const g = this.ctx.createGain();
    const dur = accent ? 0.165 : 0.09;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 0.9, dur + 0.02);

    const body = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(accent ? 225 : 198, t);
    body.frequency.exponentialRampToValueAtTime(118, t + 0.055);
    bg.gain.setValueAtTime(vol * 0.62, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.068);
    body.connect(bg);
    bg.connect(dest);
    body.start(t);
    body.stop(t + 0.08);
  }

  /** 豪華クラッシュシンバル */
  _playCrashCymbal(t, vol, dest, dur = 1.35) {
    if (!this.whiteNoiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3500, t);
    const peak = this.ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.value = 7400;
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
   * 艶やかウォーム・ステレオパッド（和音の豊かな下敷きでスカスカ感を完全解消！）
   */
  _playWarmPad(t, chordFreqs, dur, vol, dest, { brightness = 1650, pump = false } = {}) {
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 0.7;
    flt.frequency.setValueAtTime(brightness * 0.6, t);
    flt.frequency.linearRampToValueAtTime(brightness, t + Math.min(0.28, dur * 0.35));
    flt.frequency.linearRampToValueAtTime(brightness * 0.72, t + dur);

    const env = this.ctx.createGain();
    const atk = pump ? 0.09 : 0.14;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol / Math.sqrt(chordFreqs.length), t + atk);
    env.gain.setValueAtTime((vol * 0.85) / Math.sqrt(chordFreqs.length), t + Math.max(atk + 0.04, dur * 0.78));
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.14);

    flt.connect(env);
    env.connect(dest);

    chordFreqs.forEach((f, idx) => {
      const detune = idx % 2 === 0 ? -7 : 7;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.detune.setValueAtTime(detune, t);
      osc.connect(flt);
      osc.start(t);
      osc.stop(t + dur + 0.16);
    });
  }

  /**
   * ゴージャス・シンフォニックブラス（温かみあるローパス＋4音ユニゾン＋ディレイ送り）
   */
  _playBrassNote(t, freq, dur, vol, dest, { brightness = 3000, pan = 0, attack = 0.024, sendDelay = true } = {}) {
    const detunes = [-11, -3, 4, 11];
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(Math.max(380, freq * 1.25), t);
    filter.frequency.exponentialRampToValueAtTime(Math.min(5800, brightness), t + attack + 0.055);
    filter.frequency.exponentialRampToValueAtTime(Math.max(720, brightness * 0.48), t + dur + 0.05);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + attack);
    env.gain.setValueAtTime(vol * 0.84, t + Math.max(attack + 0.02, dur * 0.74));
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.09);

    filter.connect(env);
    this._connectWithPan(env, dest, pan);
    if (sendDelay && this.delaySend) {
      env.connect(this.delaySend);
    }

    for (const d of detunes) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.detune.setValueAtTime(d, t);
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + dur + 0.12);
    }
  }

  /** 疾走ストリングス（弦楽アンサンブル刻み） */
  _playStringNote(t, freq, dur, vol, dest, { pan = 0, staccato = true } = {}) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(3400, freq * 3.8), t);
    filter.Q.value = 0.9;

    const env = this.ctx.createGain();
    const atk = staccato ? 0.01 : 0.07;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + atk);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.05);

    filter.connect(env);
    this._connectWithPan(env, dest, pan);

    for (const d of [-10, 10]) {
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
   * 艶やか FM エレクトリックピアノ／ヴィブラフォン（2オペレーター FM 合成）
   */
  _playFMKeys(t, freq, dur, vol, dest, { modRatio = 2.0, modIndex = 2.4, pan = 0, sendDelay = true } = {}) {
    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const env = this.ctx.createGain();

    carrier.type = 'sine';
    mod.type = 'sine';
    carrier.frequency.setValueAtTime(freq, t);
    mod.frequency.setValueAtTime(freq * modRatio, t);

    modGain.gain.setValueAtTime(freq * modIndex, t);
    modGain.gain.exponentialRampToValueAtTime(Math.max(1, freq * 0.18), t + Math.min(0.28, dur * 0.7));

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.08);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    this._connectWithPan(env, dest, pan);
    if (sendDelay && this.delaySend) env.connect(this.delaySend);

    carrier.start(t);
    mod.start(t);
    carrier.stop(t + dur + 0.1);
    mod.stop(t + dur + 0.1);
  }

  /** 跳ねる木質マリンバ（古代遺跡曲の主役） */
  _playMarimba(t, freq, dur, vol, dest, pan = 0) {
    // 基音
    const o1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, t);
    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(vol, t + 0.004);
    g1.gain.exponentialRampToValueAtTime(0.0008, t + Math.min(0.28, dur + 0.1));
    o1.connect(g1);
    this._connectWithPan(g1, dest, pan);
    if (this.delaySend) g1.connect(this.delaySend);
    o1.start(t);
    o1.stop(t + Math.min(0.3, dur + 0.12));

    // 木の打撃感（4倍音短減衰）
    const o2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(freq * 4.0, t);
    g2.gain.setValueAtTime(vol * 0.34, t);
    g2.gain.exponentialRampToValueAtTime(0.0008, t + 0.038);
    o2.connect(g2);
    this._connectWithPan(g2, dest, pan);
    o2.start(t);
    o2.stop(t + 0.045);
  }

  /** 息とビブラートが揺らぐ神秘的民族フルート */
  _playFlute(t, freq, dur, vol, dest, pan = 0) {
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoG = this.ctx.createGain();
    const env = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.6, t);
    lfoG.gain.setValueAtTime(freq * 0.012, t);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.045);
    env.gain.setValueAtTime(vol * 0.85, t + Math.max(0.06, dur * 0.75));
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.08);

    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);
    osc.connect(env);
    this._connectWithPan(env, dest, pan);
    if (this.delaySend) env.connect(this.delaySend);

    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.1);
    lfo.stop(t + dur + 0.1);

    // 息のアタックノイズ
    if (this.whiteNoiseBuffer) {
      const breath = this.ctx.createBufferSource();
      breath.buffer = this.whiteNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq * 1.6, t);
      bp.Q.value = 3.5;
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(vol * 0.24, t + 0.035);
      bg.gain.exponentialRampToValueAtTime(0.0008, t + Math.min(0.18, dur));
      breath.connect(bp);
      bp.connect(bg);
      this._connectWithPan(bg, dest, pan);
      breath.start(t, Math.random() * 0.5, Math.min(0.2, dur + 0.02));
    }
  }

  /** オーバードライブ・ロックギター（パワーコード：ルート＋5度＋オクターブ） */
  _playRockGuitar(t, rootFreq, dur, vol, dest, pan = 0) {
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.driveCurve;
    shaper.oversample = '2x';

    const cab = this.ctx.createBiquadFilter();
    cab.type = 'lowpass';
    cab.frequency.setValueAtTime(2650, t);
    cab.Q.value = 1.2;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.04);

    shaper.connect(cab);
    cab.connect(env);
    this._connectWithPan(env, dest, pan);

    for (const mult of [1, 1.498, 2.0]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(rootFreq * mult, t);
      osc.connect(shaper);
      osc.start(t);
      osc.stop(t + dur + 0.06);
    }
  }

  /** スーパー・シンセリード（EDM・ネオン曲の輝くリード） */
  _playSynthLead(t, freq, dur, vol, dest, pan = 0) {
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 2.0;
    flt.frequency.setValueAtTime(Math.min(6800, freq * 5.2), t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(1100, freq * 2.1), t + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.012);
    env.gain.setValueAtTime(vol * 0.82, t + Math.max(0.02, dur * 0.72));
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.08);

    flt.connect(env);
    this._connectWithPan(env, dest, pan);
    if (this.delaySend) env.connect(this.delaySend);

    for (const [type, d] of [
      ['sawtooth', -10],
      ['sawtooth', 10],
      ['square', 0]
    ]) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      osc.detune.setValueAtTime(d, t);
      osc.connect(flt);
      osc.start(t);
      osc.stop(t + dur + 0.1);
    }
  }

  /** うねるグルーヴベース／オーケストラベース（サブSine＋フィルタースウィープSaw） */
  _playBassNote(t, freq, dur, vol, dest, { funky = false } = {}) {
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, t);
    subG.gain.setValueAtTime(0.0001, t);
    subG.gain.linearRampToValueAtTime(vol * 0.88, t + 0.01);
    subG.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.035);
    sub.connect(subG);
    subG.connect(dest);
    sub.start(t);
    sub.stop(t + dur + 0.05);

    const saw = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const sawG = this.ctx.createGain();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(freq, t);
    lp.type = 'lowpass';
    lp.Q.value = funky ? 4.2 : 1.3;
    lp.frequency.setValueAtTime(funky ? Math.min(1800, freq * 12) : Math.min(820, freq * 5.8), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(160, freq * 2.1), t + Math.min(0.18, dur));
    sawG.gain.setValueAtTime(0.0001, t);
    sawG.gain.linearRampToValueAtTime(vol * (funky ? 0.56 : 0.44), t + 0.014);
    sawG.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.035);
    saw.connect(lp);
    lp.connect(sawG);
    sawG.connect(dest);
    saw.start(t);
    saw.stop(t + dur + 0.05);
  }

  /** きらびやかなベル／グロッケン */
  _playBellNote(t, freq, dur, vol, dest, pan = 0) {
    for (const [mult, amp, dMult] of [
      [1, 1.0, 1.0],
      [2.0, 0.36, 0.55],
      [3.01, 0.15, 0.32]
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

  /** 映画的オーケストラ・ヒット */
  _playOrchestraHit(t, chordFreqs, dur, vol, dest, { withCrash = true, bassFreq = null } = {}) {
    chordFreqs.forEach((f, idx) => {
      const pan = chordFreqs.length > 1 ? ((idx / (chordFreqs.length - 1)) * 2 - 1) * 0.55 : 0;
      this._playBrassNote(t, f, dur, vol / Math.sqrt(chordFreqs.length), dest, {
        brightness: 4200,
        pan,
        attack: 0.016,
        sendDelay: false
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
    this.rollGain.gain.setTargetAtTime(railRatio * 0.32, now, 0.06);
    this.rollFilter.frequency.setTargetAtTime(105 + railRatio * 380, now, 0.06);

    if (this.railRingGain && this.railRingFilter) {
      this.railRingGain.gain.setTargetAtTime(railRatio * 0.1, now, 0.06);
      this.railRingFilter.frequency.setTargetAtTime(640 + railRatio * 680, now, 0.06);
    }

    const windSpeed = inAir ? Math.max(speed, 24) : Math.max(0, speed - 10);
    const windRatio = Math.max(0, Math.min(1, windSpeed / 16));
    this.windGain.gain.setTargetAtTime(windRatio * (inAir ? 0.42 : 0.24), now, 0.07);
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

  playRailJoint(speed = 14) {
    if (!this.ctx || this.muted) return;
    const vol = Math.min(0.3, Math.max(0.07, (speed / 22) * 0.24));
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

    if (this.whiteNoiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.whiteNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 2.5;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.42, t);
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

  playSelectClick(pitchIndex = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const freqs = [587.33, 659.25, 783.99, 880.0];
    const f = freqs[Math.abs(pitchIndex) % freqs.length];
    this._playFMKeys(t, f, 0.14, 0.2, this.sfxGain, { modRatio: 3.0, modIndex: 1.5, sendDelay: false });
  }

  playGateOpen() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._metalClang(t, 165, 0.34);
    this._metalClang(t + 0.13, 240, 0.28);
    this._playTimpani(t, 73.42, 0.45, this.sfxGain, 0.7);
    this._playOrchestraHit(t + 0.18, [293.66, 440.0, 587.33], 0.55, 0.42, this.sfxGain, {
      withCrash: true,
      bassFreq: 73.42
    });
  }

  playSwitch() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._metalClang(t, 380, 0.36);
    this._metalClang(t + 0.055, 640, 0.3);
    this._playTimpani(t, 110, 0.32, this.sfxGain, 0.22);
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

  playCountdownTick(secRemaining) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const urgent = secRemaining <= 3;

    if (!urgent) {
      this._playBellNote(t, 659.25, 0.09, 0.14, this.sfxGain);
      this._playTimpani(t, 98, 0.14, this.sfxGain, 0.14);
      return;
    }

    const pitch = secRemaining === 1 ? 1046.5 : secRemaining === 2 ? 932.33 : 880.0;
    const timpF = secRemaining === 1 ? 110 : 87.31;
    this._playTimpani(t, timpF, 0.44, this.sfxGain, 0.34);
    this._playBrassNote(t, pitch * 0.5, 0.2, 0.24, this.sfxGain, {
      brightness: 3800,
      attack: 0.01,
      sendDelay: false
    });
    this._playBellNote(t, pitch, 0.24, 0.28, this.sfxGain);
  }

  startDrumRoll() {
    this.stopDrumRoll();
    if (!this.ctx || this.muted || !this.whiteNoiseBuffer) return;
    this.setBGMMode('judge');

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
      this._playSnare(t, crescendo, this.sfxGain, count % 4 === 0);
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

  playFeintJolt() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._clackHit(t, 95, 0.48);
    this._playTimpani(t, 65, 0.5, this.sfxGain, 0.4);
    this._metalClang(t + 0.02, 220, 0.34);
    for (const f of [370, 392, 554.37]) {
      this._playStringNote(t, f, 0.32, 0.15, this.sfxGain, { staccato: true });
    }
  }

  playBigDropDive() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._duckBGM(0.3, 0.7, 0.6);
    this._playTimpani(t, 82.41, 0.52, this.sfxGain, 0.65);
    this._playCrashCymbal(t, 0.32, this.sfxGain, 1.1);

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

  playRailLanding() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._metalClang(t, 240, 0.44);
    this._clackHit(t + 0.03, 120, 0.46);
    this._playTimpani(t, 73.42, 0.56, this.sfxGain, 0.5);
    this.playCorrectChime(0.12);
  }

  playCorrectChime(delay = 0) {
    if (!this.ctx || this.muted) return;
    const baseT = this.ctx.currentTime + delay;
    this._duckBGM(0.38, 0.5, 0.6);

    this._playBellNote(baseT, 659.25, 0.28, 0.36, this.sfxGain, -0.25);
    this._playBellNote(baseT + 0.11, 1046.5, 0.72, 0.42, this.sfxGain, 0.25);

    const sparkle = [783.99, 1046.5, 1318.51, 1567.98];
    sparkle.forEach((f, i) => {
      this._playBellNote(baseT + 0.14 + i * 0.055, f, 0.42, 0.22, this.sfxGain, (i - 1.5) * 0.3);
    });

    this._playOrchestraHit(baseT + 0.12, [523.25, 659.25, 783.99, 1046.5], 0.55, 0.38, this.sfxGain, {
      withCrash: true,
      bassFreq: 130.81
    });
  }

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

  playComicalFall() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;

    this._playOrchestraHit(t, [277.18, 329.63, 392.0, 466.16], 0.34, 0.42, this.sfxGain, {
      withCrash: true,
      bassFreq: 92.5
    });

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

  playGoalFanfare() {
    if (!this.ctx || this.muted) return;
    const baseT = this.ctx.currentTime;

    for (let i = 0; i < 4; i++) {
      this._playSnare(baseT + i * 0.06, 0.18 + i * 0.05, this.sfxGain, i === 3);
    }
    this._playTimpani(baseT, 98.0, 0.42, this.sfxGain, 0.35);

    const phrase = [
      { time: 0.24, freqs: [523.25, 392.0, 261.63], bass: 130.81, dur: 0.17, crash: true },
      { time: 0.42, freqs: [523.25, 392.0, 261.63], bass: 130.81, dur: 0.17, crash: false },
      { time: 0.6, freqs: [523.25, 392.0, 261.63], bass: 130.81, dur: 0.18, crash: false },
      { time: 0.8, freqs: [659.25, 523.25, 392.0], bass: 130.81, dur: 0.44, crash: true },
      { time: 1.26, freqs: [587.33, 440.0, 349.23], bass: 116.54, dur: 0.34, crash: false },
      { time: 1.62, freqs: [659.25, 493.88, 392.0], bass: 123.47, dur: 0.36, crash: false },
      { time: 2.0, freqs: [783.99, 587.33, 493.88, 392.0], bass: 98.0, dur: 0.45, crash: true },
      { time: 2.48, freqs: [1046.5, 783.99, 659.25, 587.33, 523.25], bass: 130.81, dur: 1.45, crash: true }
    ];

    for (const p of phrase) {
      const t = baseT + p.time;
      this._playOrchestraHit(t, p.freqs, p.dur, p.time >= 2.4 ? 0.56 : 0.44, this.sfxGain, {
        withCrash: p.crash,
        bassFreq: p.bass
      });
    }

    const harpScale = [
      523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 2093.0
    ];
    harpScale.forEach((f, i) => {
      const t = baseT + 2.05 + i * 0.075;
      const pan = ((i / (harpScale.length - 1)) * 2 - 1) * 0.75;
      this._playBellNote(t, f, 0.85, 0.24, this.sfxGain, pan);
    });

    this._playTimpani(baseT + 2.34, 98.0, 0.42, this.sfxGain, 0.22);
    this._playTimpani(baseT + 2.41, 110.0, 0.46, this.sfxGain, 0.22);
    this._playTimpani(baseT + 2.48, 130.81, 0.62, this.sfxGain, 1.1);
  }

  // =========================================================================
  // 選べる5曲のマルチジャンル16小節BGMシーケンサー
  // =========================================================================

  setBGMTrack(trackId) {
    const valid = Object.prototype.hasOwnProperty.call(TRACK_BASE_BPM, trackId);
    this.bgmTrack = valid ? trackId : 'adventure';
    this._recomputeBpm();
    // 再生中に曲を切り替えたら小節頭から気持ちよくスタート
    if (this.bgmPlaying) {
      this._bgmStep = 0;
    }
  }

  _recomputeBpm() {
    const base = TRACK_BASE_BPM[this.bgmTrack] || 126;
    this.bgmBpm = Math.max(96, Math.min(176, Math.round(base + this.bgmProgress * 28)));
  }

  startBGM(bpmOrProgress = 0, mode = 'normal') {
    if (bpmOrProgress > 1) {
      // 後方互換：BPM数値が渡された場合
      this.bgmBpm = bpmOrProgress;
    } else {
      this.bgmProgress = Math.max(0, Math.min(1, Number(bpmOrProgress) || 0));
      this._recomputeBpm();
    }
    this.setBGMMode(mode);
    if (!this.ctx) return;
    if (this.bgmPlaying) return;
    this.bgmPlaying = true;
    this._bgmStep = 0;
    this._bgmNextNoteTime = this.ctx.currentTime + 0.05;

    this._bgmTimer = setInterval(() => this._scheduleBGM(), 28);
  }

  setBGMProgress(progress) {
    this.bgmProgress = Math.max(0, Math.min(1, Number(progress) || 0));
    this._recomputeBpm();
  }

  setBGMBpm(bpm) {
    this.bgmBpm = Math.max(96, Math.min(176, bpm));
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

  _getHoldSteps(barRow, step) {
    let hold = 1;
    for (let k = step + 1; k < 16; k++) {
      if (barRow[k] > 0) break;
      hold++;
      if (hold >= 5) break;
    }
    return hold;
  }

  _scheduleBGM() {
    if (!this.bgmPlaying || !this.ctx) return;
    const lookahead = 0.14;
    const sixteenth = 60 / this.bgmBpm / 4;

    while (this._bgmNextNoteTime < this.ctx.currentTime + lookahead) {
      const stepInLoop = this._bgmStep % 256; // 16小節＝256ステップ！
      const bar = Math.floor(stepInLoop / 16);
      const step = stepInLoop % 16;
      const t = this._bgmNextNoteTime;

      if (!this.muted) {
        if (this.bgmTrack === 'brass_show') {
          this._renderTrackBrassShow(t, bar, step, sixteenth);
        } else if (this.bgmTrack === 'cyber_rush') {
          this._renderTrackCyberRush(t, bar, step, sixteenth);
        } else if (this.bgmTrack === 'temple_drum') {
          this._renderTrackTempleDrum(t, bar, step, sixteenth);
        } else if (this.bgmTrack === 'hero_rock') {
          this._renderTrackHeroRock(t, bar, step, sixteenth);
        } else {
          this._renderTrackAdventure(t, bar, step, sixteenth);
        }
      }

      this._bgmNextNoteTime += sixteenth;
      this._bgmStep++;
    }
  }

  /** 曲1：黄金の秘境オーケストラ（AメロDm＋サビFメジャー大展開！） */
  _renderTrackAdventure(t, bar, step, s16) {
    const chord = SCORE_ADVENTURE.chords[bar];
    const isChorus = bar >= 8;
    const isClimax = this.bgmMode === 'climax';
    const isJudge = this.bgmMode === 'judge';

    // 1. 豊かなウォーム・ストリングスパッド（毎小節頭で音切れゼロのゴージャス土台！）
    if (step === 0) {
      this._playWarmPad(t, chord.pad, s16 * 15.5, isChorus || isClimax ? 0.2 : 0.14, this.bgmGain, {
        brightness: isChorus ? 2200 : 1550
      });
    }

    // 2. 疾走ストリングス16分オスティナート
    const ostFreq = chord.ost[step % 4];
    const ostVol = isJudge ? 0.035 : isChorus || isClimax ? 0.095 : 0.075;
    this._playStringNote(t, ostFreq, s16 * 0.85, ostVol, this.bgmGain, {
      pan: step % 2 === 0 ? -0.55 : 0.55,
      staccato: true
    });

    // 3. オーケストラベース＆キック＋ティンパニ
    if (step === 0 || step === 4 || step === 8 || step === 12) {
      this._playKick(t, isJudge ? 0.18 : isChorus ? 0.42 : 0.34, this.bgmGain);
    }
    if (step === 0 || step === 4 || step === 6 || step === 8 || step === 12 || step === 14) {
      const mult = step === 6 || step === 14 ? 1.5 : 1.0;
      this._playBassNote(t, chord.root * mult, s16 * 2.2, isJudge ? 0.16 : 0.28, this.bgmGain);
    }
    if (step === 0 || step === 8 || ((bar === 7 || bar === 15) && step >= 12)) {
      this._playTimpani(t, chord.root * 2, step === 0 ? 0.3 : 0.22, this.bgmGain, 0.34);
    }

    // 4. マーチスネア＆シンバル
    if (!isJudge) {
      if (step === 4 || step === 12) {
        this._playSnare(t, isChorus || isClimax ? 0.22 : 0.16, this.bgmGain, true);
      } else if (step === 10 || step === 15 || (isChorus && step === 2)) {
        this._playSnare(t, 0.085, this.bgmGain, false);
      }
      if (step % 2 === 0) {
        this._playHiHat(t, 0.06, this.bgmGain, false, 0.3);
      }
      if (step === 0 && (bar === 0 || bar === 8 || (isChorus && bar % 2 === 0))) {
        this._playCrashCymbal(t, isChorus ? 0.24 : 0.16, this.bgmGain, 1.25);
      }
    }

    // 5. 勇壮なトランペット＋ホルン主旋律＆グロッケンきらめき
    if (!isJudge) {
      const mel = SCORE_ADVENTURE.melody[bar][step];
      if (mel > 0) {
        const dur = s16 * Math.max(1.4, this._getHoldSteps(SCORE_ADVENTURE.melody[bar], step) * 0.94);
        const vol = isChorus || isClimax ? 0.2 : 0.16;
        this._playBrassNote(t, mel, dur, vol, this.bgmGain, {
          brightness: isChorus || isClimax ? 4200 : 3000,
          pan: 0.16,
          attack: 0.022
        });
        this._playBrassNote(t, mel * 0.5, dur, vol * 0.68, this.bgmGain, {
          brightness: 1650,
          pan: -0.22,
          attack: 0.03
        });
        if (isChorus && (step === 0 || step === 8)) {
          this._playBellNote(t, mel * 2, 0.48, 0.1, this.bgmGain, -0.35);
        }
      }
    }
  }

  /** 曲2：ゴージャス・クイズショー（華やかテレビ番組ビッグバンド＆ファンクブラス！） */
  _renderTrackBrassShow(t, bar, step, s16) {
    const chord = SCORE_BRASS_SHOW.chords[bar];
    const isChorus = bar >= 8;
    const isClimax = this.bgmMode === 'climax';
    const isJudge = this.bgmMode === 'judge';

    // 1. ファンキー16ビート・ドラム（キック＋スネア＋クラップ＋キレキレのハイハット！）
    if (step === 0 || step === 6 || step === 10 || (isChorus && step === 8)) {
      this._playKick(t, isJudge ? 0.2 : 0.42, this.bgmGain);
    }
    if (!isJudge) {
      if (step === 4 || step === 12) {
        this._playSnare(t, 0.22, this.bgmGain, true);
        this._playClap(t, isChorus ? 0.16 : 0.1, this.bgmGain);
      }
      if (step % 2 === 0 || step === 15) {
        const isOpen = step === 6 || step === 14;
        this._playHiHat(t, isOpen ? 0.11 : 0.075, this.bgmGain, isOpen, 0.32);
      }
      if (step === 0 && (bar === 0 || bar === 8 || bar === 12)) {
        this._playCrashCymbal(t, 0.2, this.bgmGain, 1.15);
      }
    }

    // 2. うねるスラップ風ファンクベース（オクターブ跳躍！）
    if (step === 0 || step === 3 || step === 6 || step === 8 || step === 10 || step === 14) {
      const oct = step === 3 || step === 10 || step === 14 ? 2.0 : 1.0;
      this._playBassNote(t, chord.root * oct, s16 * 1.4, isJudge ? 0.16 : 0.3, this.bgmGain, { funky: true });
    }

    // 3. 艶やかFMエレクトリックピアノのオシャレなコードバッキング（シンコペーション）
    if (step === 0 || step === 6 || step === 12) {
      chord.pad.forEach((f, idx) => {
        this._playFMKeys(t, f, s16 * 3.8, isJudge ? 0.05 : 0.1, this.bgmGain, {
          modRatio: 2.0,
          modIndex: 2.0,
          pan: ((idx / 3) * 2 - 1) * 0.55
        });
      });
    }

    // 4. ビッグバンド・ブラスセクションのキメ＆メロディ！
    if (!isJudge) {
      const mel = SCORE_BRASS_SHOW.melody[bar][step];
      if (mel > 0) {
        const dur = s16 * Math.max(1.3, this._getHoldSteps(SCORE_BRASS_SHOW.melody[bar], step) * 0.88);
        this._playBrassNote(t, mel, dur, isChorus || isClimax ? 0.22 : 0.18, this.bgmGain, {
          brightness: 4500,
          pan: 0.15,
          attack: 0.015
        });
        this._playBrassNote(t, mel * 0.5, dur, 0.12, this.bgmGain, {
          brightness: 2100,
          pan: -0.25,
          attack: 0.02
        });
      }
      // サビ頭＆キメでゴージャスなブラス和音スタブ＋ベルきらめき
      if (isChorus && (step === 0 || step === 8)) {
        for (const f of chord.pad) {
          this._playBrassNote(t, f * 1.0, s16 * 2.2, 0.075, this.bgmGain, {
            brightness: 3400,
            attack: 0.014,
            sendDelay: false
          });
        }
        this._playBellNote(t, chord.pad[chord.pad.length - 1] * 2, 0.45, 0.11, this.bgmGain, -0.4);
      }
    }
  }

  /** 曲3：ネオン・ハイスピード（爽快4つ打ちEDM＆シンセウェーブ！） */
  _renderTrackCyberRush(t, bar, step, s16) {
    const chord = SCORE_CYBER_RUSH.chords[bar];
    const isChorus = bar >= 8;
    const isClimax = this.bgmMode === 'climax';
    const isJudge = this.bgmMode === 'judge';

    // 1. 極太4つ打ちキック＋裏拍オープンハイハット＋クラップ
    if (step % 4 === 0) {
      this._playKick(t, isJudge ? 0.22 : 0.46, this.bgmGain);
    }
    if (!isJudge) {
      if (step === 4 || step === 12) {
        this._playSnare(t, 0.2, this.bgmGain, true);
        this._playClap(t, 0.18, this.bgmGain);
      }
      if (step % 4 === 2) {
        this._playHiHat(t, 0.12, this.bgmGain, true, 0.28);
      } else if (step % 2 === 1) {
        this._playHiHat(t, 0.055, this.bgmGain, false, -0.24);
      }
      if (step === 0 && (bar === 0 || bar === 8)) {
        this._playCrashCymbal(t, 0.24, this.bgmGain, 1.3);
      }
    }

    // 2. サイドチェイン風のうねるスーパーソー・コードパッド（拍ごとにポンピング！）
    if (step % 4 === 0) {
      this._playWarmPad(t + s16 * 0.35, chord.pad, s16 * 3.4, isChorus || isClimax ? 0.22 : 0.15, this.bgmGain, {
        brightness: isChorus ? 3200 : 2100,
        pump: true
      });
    }

    // 3. 8分ドライブ・シンセベース
    if (step % 2 === 0) {
      const oct = step % 4 === 2 ? 2.0 : 1.0;
      this._playBassNote(t, chord.root * oct, s16 * 1.5, isJudge ? 0.16 : 0.3, this.bgmGain, { funky: true });
    }

    // 4. きらめく16分アルペジオ（FMベル）
    if (!isJudge) {
      const arpF = chord.arp[step % 4];
      const arpPan = ((step % 4) - 1.5) * 0.42;
      this._playFMKeys(t, arpF, s16 * 0.9, isChorus ? 0.11 : 0.085, this.bgmGain, {
        modRatio: 3.0,
        modIndex: 2.2,
        pan: arpPan
      });

      // 5. 突き抜けるスーパーシンセリード旋律
      const mel = SCORE_CYBER_RUSH.melody[bar][step];
      if (mel > 0) {
        const dur = s16 * Math.max(1.4, this._getHoldSteps(SCORE_CYBER_RUSH.melody[bar], step) * 0.92);
        this._playSynthLead(t, mel, dur, isChorus || isClimax ? 0.16 : 0.13, this.bgmGain, 0.12);
      }
    }
  }

  /** 曲4：古代遺跡の太鼓と笛（和太鼓＆大タム＋マリンバ＋ビブラート民族フルート！） */
  _renderTrackTempleDrum(t, bar, step, s16) {
    const chord = SCORE_TEMPLE_DRUM.chords[bar];
    const isChorus = bar >= 8;
    const isClimax = this.bgmMode === 'climax';
    const isJudge = this.bgmMode === 'judge';

    // 1. 神秘的なドローン・パッド
    if (step === 0) {
      this._playWarmPad(t, chord.pad, s16 * 15.5, isChorus ? 0.18 : 0.12, this.bgmGain, {
        brightness: 1450
      });
    }

    // 2. 迫力の和太鼓＆大タム・トライバルリズム（ドコドン！ドドドン！）
    if (step === 0 || step === 6 || step === 8) {
      this._playTaiko(t, 68, isJudge ? 0.24 : 0.44, this.bgmGain, -0.15);
    }
    if (step === 3 || step === 10 || step === 12 || step === 14) {
      const f = step === 14 ? 132 : 108;
      this._playTaiko(t, f, isJudge ? 0.16 : 0.3, this.bgmGain, step % 4 === 2 ? 0.35 : -0.35);
    }
    if (!isJudge && step % 2 === 1) {
      this._playHiHat(t, 0.065, this.bgmGain, false, step % 4 === 1 ? -0.4 : 0.4);
    }
    if (!isJudge && step === 0 && (bar === 0 || bar === 8)) {
      this._playCrashCymbal(t, 0.22, this.bgmGain, 1.35);
    }

    // 3. 重低音ベース
    if (step === 0 || step === 6 || step === 8 || step === 12) {
      this._playBassNote(t, chord.root, s16 * 2.5, isJudge ? 0.16 : 0.28, this.bgmGain);
    }

    // 4. 軽快に跳ねるマリンバ刻み
    if (!isJudge) {
      if (step % 2 === 0 || step === 3 || step === 11) {
        const mf = chord.marimba[step % 4];
        this._playMarimba(t, mf, s16 * 1.4, isChorus ? 0.16 : 0.13, this.bgmGain, step % 2 === 0 ? -0.42 : 0.42);
      }

      // 5. ビブラート付き神秘的民族フルート旋律（サビではホルンを重ねて壮大に！）
      const mel = SCORE_TEMPLE_DRUM.melody[bar][step];
      if (mel > 0) {
        const dur = s16 * Math.max(1.6, this._getHoldSteps(SCORE_TEMPLE_DRUM.melody[bar], step) * 0.96);
        this._playFlute(t, mel, dur, 0.2, this.bgmGain, 0.1);
        if (isChorus || isClimax) {
          this._playBrassNote(t, mel * 0.5, dur, 0.15, this.bgmGain, {
            brightness: 2100,
            pan: -0.22,
            attack: 0.03
          });
        }
      }
    }
  }

  /** 曲5：激走！ブラスロック（歪みロックギター＋熱い8ビート＋突き抜けるブラス！） */
  _renderTrackHeroRock(t, bar, step, s16) {
    const chord = SCORE_HERO_ROCK.chords[bar];
    const isChorus = bar >= 8;
    const isClimax = this.bgmMode === 'climax';
    const isJudge = this.bgmMode === 'judge';

    // 1. 疾走8ビート・ロックドラム
    if (step === 0 || step === 6 || step === 8 || step === 10 || (isChorus && step === 14)) {
      this._playKick(t, isJudge ? 0.22 : 0.44, this.bgmGain);
    }
    if (!isJudge) {
      if (step === 4 || step === 12 || ((bar === 7 || bar === 15) && step >= 12)) {
        this._playSnare(t, 0.24, this.bgmGain, true);
      }
      if (step % 2 === 0) {
        this._playHiHat(t, isChorus ? 0.1 : 0.075, this.bgmGain, isChorus && step % 4 === 2, 0.28);
      }
      if (step === 0 && (bar === 0 || bar === 8 || (isChorus && bar % 2 === 0))) {
        this._playCrashCymbal(t, 0.25, this.bgmGain, 1.2);
      }
    }

    // 2. 歪みロックギター・パワーコード刻み（8分音符でゴリゴリ推進！）
    if (!isJudge && step % 2 === 0) {
      const gVol = isChorus || isClimax ? 0.15 : 0.11;
      const gDur = step === 0 || step === 8 ? s16 * 1.9 : s16 * 1.25;
      this._playRockGuitar(t, chord.root * 2, gDur, gVol, this.bgmGain, step % 4 === 0 ? -0.48 : 0.48);
    }

    // 3. 疾走ルート・ロックベース
    if (step % 2 === 0) {
      this._playBassNote(t, chord.root, s16 * 1.6, isJudge ? 0.16 : 0.3, this.bgmGain);
    }

    // 4. サビの厚いコードパッド
    if (isChorus && step === 0) {
      this._playWarmPad(t, chord.pad, s16 * 15.5, 0.16, this.bgmGain, { brightness: 2400 });
    }

    // 5. 突き抜けるブラス＆シンセリード・ヒーロー旋律！
    if (!isJudge) {
      const mel = SCORE_HERO_ROCK.melody[bar][step];
      if (mel > 0) {
        const dur = s16 * Math.max(1.4, this._getHoldSteps(SCORE_HERO_ROCK.melody[bar], step) * 0.92);
        this._playBrassNote(t, mel, dur, isChorus || isClimax ? 0.21 : 0.17, this.bgmGain, {
          brightness: 4400,
          pan: 0.18,
          attack: 0.016
        });
        if (isChorus || isClimax) {
          this._playSynthLead(t, mel, dur, 0.1, this.bgmGain, -0.2);
        }
      }
    }
  }
}
