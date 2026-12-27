import * as THREE from 'three';
import { RNG } from './rng.js';
import { STATES, SPEECH_RATES, BGM_TRACKS, GameStateManager } from './state.js';
import { StageManager, resolveStageThemeId, STAGE_THEMES } from './stages.js';
import { SignboardFactory } from './signboard.js';
import { TrackManager } from './track.js';
import { MineCart } from './cart.js';
import { CameraRig } from './camera.js';
import { EffectsManager } from './effects.js';
import { SoundEngine } from './audio.js';
import { SpeechManager } from './speech.js';
import { QuestionRepository } from './questions.js';
import { TeacherEditorManager, decodeSetFromHash } from './editor.js';
import { InputController } from './input.js';
import { UIManager } from './ui.js';

class TorokkoApp {
  constructor() {
    this.params = new URLSearchParams(window.location.search);
    this.debugEnabled = this.params.get('debug') === '1';
    this.debugQuestionsMode = this.params.get('debug') === 'questions';
    this.autoMode = this.params.get('auto'); // 'correct' | 'wrong' | null
    this.fixedSeed = this.params.has('seed') ? Number(this.params.get('seed')) : null;

    this.rng = new RNG(this.fixedSeed !== null ? this.fixedSeed : Date.now());
    this.state = new GameStateManager();

    // 検証・授業用のURLパラメータ上書き (?grade=5&subject=shakai&level=3&rule=practice&display=classroom)
    const hasUrlGrade = Boolean(this.params.get('grade'));
    const hasUrlSubj = Boolean(this.params.get('subject'));
    const hasUrlLevel = Boolean(this.params.get('level'));
    this.directUrlStart = hasUrlGrade && hasUrlSubj;

    if (hasUrlGrade) {
      this.state.selection.grade = this.params.get('grade');
      this.state.applyGradeDefaults(this.state.selection.grade);
    }
    if (hasUrlSubj) this.state.selection.subject = this.params.get('subject');
    if (hasUrlLevel) {
      const lv = Number(this.params.get('level'));
      if (lv >= 1 && lv <= 10) this.state.selection.level = lv;
    }
    if (this.params.get('rule') === 'practice' || this.params.get('rule') === 'challenge') {
      this.state.settings.ruleMode = this.params.get('rule');
    }
    if (this.params.get('display') === 'classroom' || this.params.get('display') === 'normal') {
      this.state.settings.displayMode = this.params.get('display');
    }
    const urlStage = this.params.get('stage');
    if (urlStage && (urlStage === 'tour' || STAGE_THEMES[urlStage])) {
      this.state.selection.stageId = urlStage;
    }

    this._initRenderer();

    this.scene = new THREE.Scene();
    this.stages = new StageManager(this.scene);
    this.signboards = new SignboardFactory();
    this.tracks = new TrackManager(this.scene, this.stages, this.signboards, this.rng);
    this.cart = new MineCart(this.scene);
    this.cameraRig = new CameraRig();
    this.effects = new EffectsManager(this.scene, this.renderer, this.cameraRig.camera);
    this.effects.setQualitySetting(this.state.settings.quality);

    this.audio = new SoundEngine();
    this.audio.setVolume(this.state.settings.volume);
    this.audio.setMuted(this.state.settings.muted);
    this.audio.setBGMTrack(this.state.settings.bgmTrack);

    this.speech = new SpeechManager();
    this.speech.enabled = this.state.settings.speechEnabled;
    this.speech.setRate(this.state.settings.speechRate);

    this.questionsRepo = new QuestionRepository();
    this.editor = new TeacherEditorManager(this.questionsRepo);
    this.input = new InputController();
    this.ui = new UIManager(this.state, this.questionsRepo, this.editor);
    this.ui.setDebugVisible(this.debugEnabled);
    this.ui.updateMuteButton(this.state.settings.muted);
    this.ui.updateSpeechControls(this.state.settings.speechEnabled, this.state.settings.speechRate);
    this.ui.updateBgmButton(this.state.settings.bgmTrack);
    this._isPreviewingBgm = false;

    // 進行ランタイム変数
    this.activeCustomSet = null;
    this.currentQuizSeg = null;
    this.nextQuizSeg = null;
    this.goalSeg = null;
    this.startSeg = null;

    this.pathCursor = 0;
    this.currentSpeed = 0;
    this.phaseTimer = 0;
    this.choiceLocked = false;
    this.chosenSide = null;
    this.timeUpFlag = false;
    this._lastTickCeil = null;
    this._feintExperienced = false;
    this._feintResolved = false;

    this._bigDropStage = 'UPPER';
    this._bigDropAirTime = 0;
    this._explainOutcomeRef = null;
    this._debugFrozen = false;

    this._onRailJoint = (spd) => {
      this.audio.playRailJoint(spd);
    };
    this._onRockFall = () => {
      this.audio.playRockRumble();
      this.cameraRig.addShake(0.14);
    };

    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this._currentFps = 60;
    this._lastTime = performance.now();

    this._wireCallbacks();
    this._onResize();
    window.addEventListener('resize', () => this._onResize());
    window.addEventListener('hashchange', () => this._tryLoadFromHash());

    this._boot();
    requestAnimationFrame((now) => this._loop(now));
  }

  async _tryLoadFromHash() {
    if (!window.location.hash || !window.location.hash.includes('share=')) return false;
    try {
      const shared = await decodeSetFromHash(window.location.hash);
      if (shared && shared.questions.length > 0) {
        this.editor.close();
        const saved = this.editor.importSharedSet(shared);
        this.activeCustomSet = saved;
        this.state.selection.subject = 'custom';
        this.state.selection.customSetId = saved.id;
        this.state.selection.customTitle = saved.title;
        this.startNewRun();
        return true;
      }
    } catch (err) {
      console.warn('共有リンクの復元に失敗しました:', err);
    }
    return false;
  }

  _initRenderer() {
    const canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.cameraRig.onResize(w, h);
    this.effects.onResize(w, h);
  }

  async _boot() {
    await this.questionsRepo.loadManifest();

    if (this.debugQuestionsMode) {
      this.state.setPhase(STATES.DEBUG_QUESTIONS);
      this.tracks.initDemoTrack();
      const rows = await this.questionsRepo.buildDebugQuestionStats();
      this.ui.showDebugQuestionsTable(rows);
      return;
    }

    // URLハッシュに #share=... 共有リンクが含まれている場合，復元してすぐ遊べるようにする
    if (await this._tryLoadFromHash()) {
      return;
    }

    if (
      this.directUrlStart &&
      this.questionsRepo.isAvailable(this.state.selection.grade, this.state.selection.subject)
    ) {
      this.startNewRun();
      return;
    }
    this.enterTitle();
  }

  _wireCallbacks() {
    this.input.handlers.onUserGesture = () => {
      this.audio.unlock();
    };

    this.input.handlers.onDebugFreezeToggle = () => {
      if (!this.debugEnabled) return;
      this._debugFrozen = !this._debugFrozen;
      if (this._debugFrozen) this.audio.silenceContinuous();
    };

    this.ui.callbacks.onOpenSelect = () => {
      this.audio.unlock();
      this.audio.playSelectClick(0);
      this.openSelect(1);
    };
    this.ui.callbacks.onOpenEditor = (prefillGrade = null, prefillSubject = null) => {
      this.audio.unlock();
      this.audio.playSelectClick(1);
      this.openEditor(prefillGrade, prefillSubject);
    };
    this.ui.callbacks.onFinishSelection = () => {
      this.audio.unlock();
      this.activeCustomSet = null;
      this.startNewRun();
    };
    this.ui.callbacks.onPreviewStage = (stageId) => {
      const previewId = stageId === 'tour' ? 'sky_clouds' : stageId;
      if (STAGE_THEMES[previewId]) {
        this.stages.setTheme(previewId, false);
        this.effects.setThemeParticles(previewId);
      }
    };
    this.ui.callbacks.onPlayCustomSet = (customSet) => {
      this.audio.unlock();
      this.activeCustomSet = customSet;
      if (customSet.grade && customSet.grade !== 'all') {
        this.state.selection.grade = customSet.grade;
        this.state.applyGradeDefaults(customSet.grade);
      }
      this.state.selection.subject = 'custom';
      this.state.selection.customSetId = customSet.id;
      this.state.selection.customTitle = customSet.title;
      this.state.saveSettings();
      this.startNewRun();
    };

    this.editor.onPlaySet = (customSet) => {
      this.editor.close();
      this.activeCustomSet = customSet;
      if (customSet.grade && customSet.grade !== 'all') {
        this.state.selection.grade = customSet.grade;
        this.state.applyGradeDefaults(customSet.grade);
      }
      this.state.selection.subject = 'custom';
      this.state.selection.customSetId = customSet.id;
      this.state.selection.customTitle = customSet.title;
      this.state.saveSettings();
      this.startNewRun();
    };
    this.editor.onClose = () => {
      this.editor.close();
      this.enterTitle();
    };

    this.ui.callbacks.onChooseSide = (side) => {
      this.audio.unlock();
      this.handleChooseSide(side);
    };
    this.ui.callbacks.onExplainNext = () => {
      this.audio.unlock();
      this.proceedFromExplainCard();
    };
    this.ui.callbacks.onSettingsChanged = () => {
      this.effects.setQualitySetting(this.state.settings.quality);
      this.audio.setVolume(this.state.settings.volume);
      this.audio.setMuted(this.state.settings.muted);
      this.audio.setBGMTrack(this.state.settings.bgmTrack);
      this.ui.updateMuteButton(this.state.settings.muted);
      this.speech.enabled = this.state.settings.speechEnabled;
      this.speech.setRate(this.state.settings.speechRate);
      this.ui.updateSpeechControls(this.state.settings.speechEnabled, this.state.settings.speechRate);
      this.ui.updateBgmButton(this.state.settings.bgmTrack);
    };
    this.ui.callbacks.onPreviewBgmToggle = () => {
      this.audio.unlock();
      this.audio.setBGMTrack(this.state.settings.bgmTrack);
      if (this._isPreviewingBgm) {
        this._isPreviewingBgm = false;
        this.audio.stopBGM();
        this.ui.setBgmPreviewState(false);
      } else {
        this._isPreviewingBgm = true;
        this.audio.startBGM(0, 'normal');
        this.ui.setBgmPreviewState(true);
      }
    };
    this.ui.callbacks.onStopBgmPreview = () => {
      if (this._isPreviewingBgm) {
        this._isPreviewingBgm = false;
        // タイトル・選択・エディタ・一時停止中は試聴を止める
        const nonPlayPhases = [STATES.TITLE, STATES.SELECT, STATES.EDITOR, STATES.SUMMARY, STATES.GAME_OVER];
        if (nonPlayPhases.includes(this.state.phase)) {
          this.audio.stopBGM();
        }
        this.ui.setBgmPreviewState(false);
      }
    };
    this.ui.callbacks.onToggleSpeech = () => {
      this.audio.unlock();
      const next = !this.state.settings.speechEnabled;
      this.state.settings.speechEnabled = next;
      this.state.settings.speechOverridden = true;
      this.speech.enabled = next;
      this.state.saveSettings();
      this.ui.updateSpeechControls(next, this.state.settings.speechRate);

      if (!next) {
        this.speech.cancel();
        // 読み上げ終了待ちだった場合は即座にカウントダウンへ移行！
        if (this.state.phase === STATES.APPROACH_QUIZ && !this.choiceLocked) {
          this._finishSpeechAndStartChoice();
        }
      } else if (this.state.phase === STATES.CHOICE_WAIT && !this.choiceLocked) {
        // 出題中にONにしたら今の問題文をすぐ読み上げる
        const q = this.state.session.questions[this.state.session.currentIndex];
        if (q && q.q) {
          this.speech.speak(q.q);
        }
      }
    };
    this.ui.callbacks.onCycleSpeechRate = () => {
      this.audio.unlock();
      const curRate = Number(this.state.settings.speechRate) || 1.0;
      const curIdx = SPEECH_RATES.findIndex((r) => Math.abs(r.value - curRate) < 0.01);
      const nextRate = SPEECH_RATES[(curIdx + 1) % SPEECH_RATES.length].value;
      this.state.settings.speechRate = nextRate;
      this.speech.setRate(nextRate);
      this.state.saveSettings();
      this.ui.updateSpeechControls(this.state.settings.speechEnabled, nextRate);

      // 読み上げ中なら新しいスピードで読み直す
      if (this.state.settings.speechEnabled && this.speech.speaking) {
        const q = this.state.session.questions[this.state.session.currentIndex];
        if (q && q.q) {
          const isWaitingApproach = this.state.phase === STATES.APPROACH_QUIZ && !this.choiceLocked;
          this.speech.speak(q.q, isWaitingApproach ? () => this._finishSpeechAndStartChoice() : undefined);
        }
      }
    };
    this.ui.callbacks.onCycleBgmTrack = () => {
      this.audio.unlock();
      const curIdx = BGM_TRACKS.findIndex((t) => t.id === this.state.settings.bgmTrack);
      const nextTrack = BGM_TRACKS[(curIdx + 1) % BGM_TRACKS.length];
      this.state.settings.bgmTrack = nextTrack.id;
      this.audio.setBGMTrack(nextTrack.id);
      this.state.saveSettings();
      this.ui.updateBgmButton(nextTrack.id);
    };
    this.ui.callbacks.onToggleTiltRequest = async (want) => {
      return await this.input.setTiltEnabled(want);
    };

    this.ui.callbacks.onRetry = () => {
      this.audio.unlock();
      this.startNewRun();
    };
    this.ui.callbacks.onNextLevel = () => {
      this.audio.unlock();
      if (this.state.selection.level < 10) {
        this.state.selection.level += 1;
        this.state.saveSettings();
      }
      this.startNewRun();
    };
    this.ui.callbacks.onReselect = () => {
      this.audio.unlock();
      this.openSelect(1);
    };
    this.ui.callbacks.onBackToTitle = () => this.enterTitle();
    this.ui.callbacks.onTogglePause = () => this.togglePause();
    this.ui.callbacks.onToggleMute = () => {
      this.audio.unlock();
      this.state.settings.muted = !this.state.settings.muted;
      this.audio.setMuted(this.state.settings.muted);
      this.ui.updateMuteButton(this.state.settings.muted);
      this.state.saveSettings();
    };

    this.input.handlers.onNavArrow = (dir) => {
      if (this.state.paused || this._debugFrozen || this.ui.isSettingsOpen()) return false;
      if (
        this.state.phase === STATES.SELECT ||
        this.state.phase === STATES.TITLE ||
        this.state.phase === STATES.SUMMARY
      ) {
        return this.ui.handleGridArrowNavigation(dir);
      }
      return false;
    };

    this.input.handlers.onBack = () => {
      if (this.ui.isSettingsOpen()) {
        this.ui.closeSettings();
        return true;
      }
      if (this.state.phase === STATES.EDITOR) {
        this.editor.close();
        this.enterTitle();
        return true;
      }
      if (this.state.paused) return false;
      if (this.state.phase === STATES.SELECT) {
        return this.ui.stepSelectBack();
      }
      return false;
    };

    this.input.handlers.onChoose = (side) => {
      if (this.state.paused || this._debugFrozen || this.ui.isSettingsOpen()) return;
      if (this.state.phase === STATES.EXPLAIN_CARD) {
        // プレゼン用リモコン（PageUp / PageDown）でも解説カードから次へ再開できるようにする（0.45秒の誤連打ガード付き）
        if (this.phaseTimer >= 0.45) {
          this.proceedFromExplainCard();
        }
        return;
      }
      this.handleChooseSide(side);
    };

    this.input.handlers.onConfirm = () => {
      if (this.state.paused || this._debugFrozen || this.ui.isSettingsOpen()) return;
      if (this.state.phase === STATES.TITLE) {
        this.openSelect(1);
      } else if (this.state.phase === STATES.EXPLAIN_CARD) {
        this.proceedFromExplainCard();
      } else if (this.state.phase === STATES.SUMMARY) {
        this.startNewRun();
      }
    };

    this.input.handlers.onPauseToggle = () => {
      this.togglePause();
    };
  }

  togglePause() {
    const playablePhases = [
      STATES.INTRO_DROP,
      STATES.APPROACH_QUIZ,
      STATES.CHOICE_WAIT,
      STATES.TIMEUP_WAIT,
      STATES.JUDGE_RUN,
      STATES.RESULT_CORRECT,
      STATES.RESULT_FALL,
      STATES.PRACTICE_REVIVE,
      STATES.GOAL_ROOM
    ];
    if (!playablePhases.includes(this.state.phase)) return;
    this.state.paused = !this.state.paused;
    this.ui.setPaused(this.state.paused);
    if (this.state.paused) {
      this.audio.silenceContinuous();
      this.speech.cancel();
    }
  }

  openEditor(prefillGrade = null, prefillSubject = null) {
    this.state.paused = false;
    this.speech.cancel();
    this.audio.stopBGM();
    this.audio.silenceContinuous();
    this.ui.els.titleScreen.classList.add('hidden');
    this.ui.els.selectScreen.classList.add('hidden');
    if (this.tracks.demoSegments.length === 0) {
      this.tracks.initDemoTrack();
    }
    this.state.setPhase(STATES.EDITOR);
    this.editor.open(prefillGrade, prefillSubject);
  }

  openSelect(step = 1) {
    this.state.paused = false;
    this.speech.cancel();
    this.audio.stopBGM();
    this.audio.silenceContinuous();
    if (this.tracks.demoSegments.length === 0) {
      this.tracks.initDemoTrack();
    }
    this.state.setPhase(STATES.SELECT);
    this.ui.openSelectScreen(step);
  }

  enterTitle() {
    this.state.paused = false;
    this._debugFrozen = false;
    this.speech.cancel();
    this.audio.stopBGM();
    this.audio.silenceContinuous();
    this.stages.setTheme('lava_cave', true);
    this.effects.setThemeParticles('lava_cave');
    this.state.setPhase(STATES.TITLE);
    this.cart.resetPhysics();
    this.cameraRig.setFirstPerson();
    this.tracks.initDemoTrack();
    this.ui.showTitle();
  }

  async startNewRun() {
    if (this.fixedSeed !== null) {
      this.rng.setSeed(this.fixedSeed);
    }

    this.state.paused = false;
    this._debugFrozen = false;
    this._feintExperienced = false;
    this.speech.cancel();
    this.ui.setPaused(false);
    this.ui.hideBanner();
    this.ui.hideExplainCard();

    if (this.state.selection.subject === 'custom' && !this.activeCustomSet) {
      this.activeCustomSet =
        this.editor.getSetById(this.state.selection.customSetId) ||
        this.editor.getAllSets()[0];
    }

    let picked;
    try {
      picked = await this.questionsRepo.pickQuestions({
        grade: this.state.selection.grade,
        subject: this.state.selection.subject,
        level: this.state.selection.level,
        count: this.state.settings.questionCount,
        rng: this.rng,
        recentIds: this.state.getRecentQuestionIds(),
        hiddenIds: this.state.hiddenQuestionIds,
        customQuestions: this.activeCustomSet ? this.activeCustomSet.questions : null
      });
    } catch (err) {
      console.error(err);
      this.enterTitle();
      this.ui.showBanner('問題の読み込みに失敗しました', String(err.message || err), 'danger');
      return;
    }

    const count = picked.length;
    const sideSeq = this.rng.generateSideSequence(count);

    this.state.session.questions = picked;
    this.state.session.sideSequence = sideSeq;
    this.state.session.currentIndex = 0;
    this.state.session.results = [];
    this.state.session.timeLimitSec = this.state.getEffectiveTimeLimit();
    this.state.session.timeRemaining = this.state.session.timeLimitSec;

    this.state.recordUsedQuestionIds(picked.map((q) => q.id));
    this.state.saveSettings();

    this.cart.resetPhysics();
    this.cameraRig.setFirstPerson();

    const selectedStageId = this.state.selection.stageId || 'lava_cave';
    const firstThemeId = resolveStageThemeId(selectedStageId, 0, count);
    this.stages.setTheme(firstThemeId, true);
    this.effects.setThemeParticles(firstThemeId);
    this.startSeg = this.tracks.createStartSegment(firstThemeId);
    this.currentQuizSeg = this.tracks.createQuizForkSegment(
      this.startSeg.endPos,
      this.startSeg.endYaw,
      picked[0],
      sideSeq[0],
      this.state.settings.showRuby,
      0,
      count,
      selectedStageId
    );
    this.nextQuizSeg = null;
    this.goalSeg = null;

    this.pathCursor = 1.2;
    this.currentSpeed = 0;
    this.phaseTimer = 0;

    const f0 = this.startSeg.path.getFrameAtDistance(this.pathCursor);
    this.cart.placeOnFrame(f0, 0.016, 0, this.state.settings.gentleMode);

    this.audio.setBGMTrack(this.state.settings.bgmTrack);
    this.audio.playGateOpen();
    this.audio.startBGM(0, 'normal');

    this.ui.updateSpeechControls(this.state.settings.speechEnabled, this.state.settings.speechRate);
    this.ui.updateBgmButton(this.state.settings.bgmTrack);
    this.ui.showPlayHUD();
    this.ui.setStageName((STAGE_THEMES[firstThemeId] || STAGE_THEMES.lava_cave).name);
    this.ui.showBanner('出発！', 'しっかりつかまって！', 'accent');
    this.state.setPhase(STATES.INTRO_DROP);
  }

  /** 第 qIndex 問の出題開始（読み上げON時は読了後にカウントダウン開始！） */
  _beginQuizPhase(qIndex) {
    this.state.session.currentIndex = qIndex;
    this.choiceLocked = false;
    this.chosenSide = null;
    this.timeUpFlag = false;
    this.phaseTimer = 0;

    const total = this.state.session.questions.length;
    const progress = total > 1 ? qIndex / (total - 1) : 1;
    const isFinal = qIndex === total - 1;
    this.audio.setBGMProgress(progress);
    this.audio.setBGMMode(isFinal ? 'climax' : 'quiz');

    const themeId = resolveStageThemeId(this.state.selection.stageId, qIndex, total);
    this.stages.setTheme(themeId, false);
    this.effects.setThemeParticles(themeId);
    if (STAGE_THEMES[themeId]) {
      this.ui.setStageName(STAGE_THEMES[themeId].name);
    }

    const q = this.state.session.questions[qIndex];
    const correctSide = this.state.session.sideSequence[qIndex];
    const leftText = correctSide === 'left' ? q.correct : q.wrong;
    const rightText = correctSide === 'right' ? q.correct : q.wrong;

    this.state.session.timeLimitSec = this.state.getEffectiveTimeLimit();
    this.state.session.timeRemaining = this.state.session.timeLimitSec;
    this._lastTickCeil = Math.ceil(this.state.session.timeRemaining);

    this.cameraRig.setFirstPerson();
    this.ui.hideBanner();
    this.ui.hideExplainCard();
    this.ui.updateProgressDots();

    const useSpeech = Boolean(this.state.settings.speechEnabled) && !this.autoMode;
    this.ui.showQuiz(q, qIndex, total, leftText, rightText, { readingSpeech: useSpeech });
    this.ui.updateTimer(this.state.session.timeRemaining, this.state.session.timeLimitSec);

    if (qIndex === total - 1) {
      this.cameraRig.addShake(0.28);
    }

    if (useSpeech) {
      this.speech.enabled = true;
      this.speech.setRate(this.state.settings.speechRate);
      this.state.setPhase(STATES.APPROACH_QUIZ);
      this.speech.speak(q.q, () => this._finishSpeechAndStartChoice());
    } else {
      this.state.setPhase(STATES.CHOICE_WAIT);
    }
  }

  _finishSpeechAndStartChoice() {
    if (this.state.phase === STATES.APPROACH_QUIZ && !this.choiceLocked) {
      if (this.state.settings.displayMode === 'classroom') {
        this.ui.setClassroomPromptText('🏃 正しいと思う方に移動しよう！', true);
      } else {
        this.ui.setClassroomPromptText('', false);
      }
      this.phaseTimer = 0;
      this.state.setPhase(STATES.CHOICE_WAIT);
    }
  }

  /** プレイヤーが左右を選択（読み上げ中でも選択可能，教室表示のTIMEUP_WAITからの先生入力にも対応） */
  handleChooseSide(side, isTimeUp = false) {
    const validPhase =
      this.state.phase === STATES.CHOICE_WAIT ||
      this.state.phase === STATES.APPROACH_QUIZ ||
      this.state.phase === STATES.TIMEUP_WAIT;
    if (!validPhase || this.choiceLocked) return;

    this.speech.cancel();

    // 教室表示モードで時間切れになった場合は，落とさずにその場で止まって先生の入力を待つ！
    if (isTimeUp && this.state.settings.displayMode === 'classroom') {
      this.audio.playTimeUp();
      this.ui.setClassroomPromptText(
        '⏰ 時間です！先生，みんなの選んだ方（← / →）を入力してください',
        true
      );
      this.state.setPhase(STATES.TIMEUP_WAIT);
      return;
    }

    if (this.state.phase !== STATES.CHOICE_WAIT) {
      this.state.setPhase(STATES.CHOICE_WAIT);
    }

    this.choiceLocked = true;
    this.timeUpFlag = isTimeUp;

    const qIndex = this.state.session.currentIndex;
    const total = this.state.session.questions.length;
    const q = this.state.session.questions[qIndex];
    const correctSide = this.state.session.sideSequence[qIndex];

    const actualSide = isTimeUp ? (correctSide === 'left' ? 'right' : 'left') : side;
    const isCorrect = !isTimeUp && actualSide === correctSide;
    this.chosenSide = actualSide;

    this.ui.lockChoice(isTimeUp ? null : actualSide);
    if (isTimeUp) {
      this.audio.playTimeUp();
      this.ui.showBanner('⏰ 時間切れ！', '', 'danger');
    } else {
      this.audio.playSwitch();
    }

    this.cart.triggerChoiceLean(actualSide);
    this.effects.emitWheelSparks(this.cart, 16, 1.15);
    this.cameraRig.addShake(0.26);

    const isPenultimateBigDrop = total >= 2 && qIndex === total - 2;
    let feintType = null;
    if (isCorrect && !isPenultimateBigDrop && qIndex < total - 2) {
      const mustTrigger = !this._feintExperienced && qIndex === total - 3;
      if (mustTrigger || this.rng.chance(0.55)) {
        feintType = this.rng.chance(0.5) ? 'dip' : 'hop';
        this._feintExperienced = true;
      }
    }

    const outcome = this.tracks.attachOutcomeSegment(
      this.currentQuizSeg,
      actualSide,
      isCorrect,
      { feintType, isPenultimateBigDrop }
    );

    if (isCorrect) {
      this._prepareNextAfterOutcome(outcome, qIndex, total);
    }

    this.state.session.results.push({
      question: q,
      chosenSide: isTimeUp ? null : actualSide,
      correctSide,
      isCorrect,
      timeUp: isTimeUp
    });
  }

  _prepareNextAfterOutcome(outcome, qIndex, total) {
    const nextIdx = qIndex + 1;
    if (nextIdx < total) {
      this.nextQuizSeg = this.tracks.createQuizForkSegment(
        outcome.endPos,
        outcome.endYaw,
        this.state.session.questions[nextIdx],
        this.state.session.sideSequence[nextIdx],
        this.state.settings.showRuby,
        nextIdx,
        total,
        this.state.selection.stageId
      );
    } else {
      const goalThemeId = resolveStageThemeId(this.state.selection.stageId, total - 1, total);
      this.goalSeg = this.tracks.createGoalSegment(outcome.endPos, outcome.endYaw, goalThemeId);
    }
  }

  /** 毎問後の解説カードへ遷移 */
  _openExplainForCurrentQuestion(outcomeRef = null) {
    this._explainOutcomeRef = outcomeRef;
    this.phaseTimer = 0;
    this.audio.silenceContinuous();
    const results = this.state.session.results;
    const latest = results[results.length - 1];
    const isLast = this.state.session.currentIndex >= this.state.session.questions.length - 1;
    this.state.setPhase(STATES.EXPLAIN_CARD);
    this.ui.showExplainCard(latest, { isLastQuestion: isLast });
  }

  /** 解説カードの「つぎへ」実行（正解進行 / 練習モード復活 / チャレンジGAME OVER結果へ） */
  proceedFromExplainCard() {
    if (this.state.phase !== STATES.EXPLAIN_CARD) return;
    this.ui.hideExplainCard();

    const results = this.state.session.results;
    const latest = results[results.length - 1];
    const gentle = this.state.settings.gentleMode;

    if (latest && latest.isCorrect) {
      this._advanceAfterCorrectOutcome(this._explainOutcomeRef, 0.016, gentle);
      return;
    }

    // 不正解だった場合：練習モードなら正しい側のレールから復活！
    if (this.state.settings.ruleMode === 'practice') {
      this._reviveOnCorrectRail();
    } else {
      this.state.setPhase(STATES.SUMMARY);
      this.ui.showSummary({ cleared: false });
    }
  }

  /** 練習モード：落ちたあと正しい側のレールを生成して復活し，最後まで進める */
  _reviveOnCorrectRail() {
    const qIndex = this.state.session.currentIndex;
    const total = this.state.session.questions.length;
    const correctSide = this.state.session.sideSequence[qIndex];

    // 既存の不正解outcomeをクリアして正解側ブランチに正解outcomeを接続
    this.currentQuizSeg.outcome = null;
    const reviveOutcome = this.tracks.attachOutcomeSegment(
      this.currentQuizSeg,
      correctSide,
      true,
      { feintType: null, isPenultimateBigDrop: false }
    );
    this._prepareNextAfterOutcome(reviveOutcome, qIndex, total);

    this.cart.resetPhysics();
    this.cameraRig.setFirstPerson();
    this.pathCursor = Math.max(0, reviveOutcome.path.totalLength - 14.0);
    this.currentSpeed = 14.5;
    this.phaseTimer = 0;

    const fr = reviveOutcome.path.getFrameAtDistance(this.pathCursor);
    this.cart.placeOnFrame(fr, 0.016, this.currentSpeed, this.state.settings.gentleMode);
    this.effects.emitWheelSparks(this.cart, 20, 1.2);
    this.audio.playCorrectChime();
    this.audio.setBGMTrack(this.state.settings.bgmTrack);
    this.audio.startBGM(0.35, 'normal');

    this.ui.showBanner('✨ 正しいレールから復活！', 'さあ，つぎの分かれ道へ進もう！', 'success');
    this.state.setPhase(STATES.PRACTICE_REVIVE);
  }

  _loop(now) {
    const rawDt = (now - this._lastTime) / 1000;
    this._lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this._fpsFrames++;
    this._fpsAccum += rawDt;
    if (this._fpsAccum >= 0.5) {
      this._currentFps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;
    }

    if (!this.state.paused && !this._debugFrozen) {
      this.stages.updateLighting(dt, this.effects.effectiveTier);
      this._updateSimulation(dt);
    }

    this.effects.renderScene(this.state.settings.gentleMode);

    if (this.debugEnabled) {
      const activeCount = this.tracks.activeSegments.filter((s) => !s.disposed).length;
      this.ui.updateDebugInfo({
        fps: this._currentFps,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        phase: `${this.state.phase}(${this.effects.effectiveTier})`,
        speed: this.cart.speed,
        segCount: activeCount || this.tracks.demoSegments.length
      });
    }

    requestAnimationFrame((t) => this._loop(t));
  }

  _updateSimulation(dt) {
    const gentle = this.state.settings.gentleMode;
    const phase = this.state.phase;
    const totalQ = this.state.session.questions.length;
    const isFinalQuestion =
      totalQ > 0 &&
      this.state.session.currentIndex === totalQ - 1 &&
      (phase === STATES.CHOICE_WAIT ||
        phase === STATES.JUDGE_RUN ||
        phase === STATES.RESULT_CORRECT);

    // 1. タイトル・選択・エディタ・?debug=questions 画面の背景デモ走行
    if (
      phase === STATES.TITLE ||
      phase === STATES.SELECT ||
      phase === STATES.DEBUG_QUESTIONS ||
      phase === STATES.EDITOR
    ) {
      const frame = this.tracks.advanceDemo(dt, 8.2);
      this.cart.placeOnFrame(frame, dt, 8.2, gentle);
      this.cameraRig.update(
        dt,
        this.cart,
        gentle,
        this.state.settings.displayMode === 'classroom'
      );
      this.effects.update(dt, this.cart, { gentleMode: true });
      this.audio.silenceContinuous();
      return;
    }

    // 2. スタート：門が開き，急な下り坂を一気に駆け下りる
    if (phase === STATES.INTRO_DROP) {
      this.phaseTimer += dt;
      const openRatio = Math.min(1, this.phaseTimer / 0.8);
      if (this.startSeg && this.startSeg.gate) {
        this.startSeg.gate.userData.setOpenRatio(openRatio);
      }

      if (this.phaseTimer < 0.45) {
        this.currentSpeed = 2.2 * (this.phaseTimer / 0.45);
      } else {
        if (this.phaseTimer > 1.35) {
          this.ui.hideBanner();
        }
        const fCurr = this.startSeg.path.getFrameAtDistance(this.pathCursor);
        const slopeAccel = Math.max(0, -fCurr.slope) * 35 + 10.0;
        this.currentSpeed = Math.min(25.8, this.currentSpeed + slopeAccel * dt);
        const rem = this.startSeg.path.totalLength - this.pathCursor;
        if (rem < 15) {
          this.currentSpeed += (12.5 - this.currentSpeed) * Math.min(1, dt * 3.5);
        }
      }

      this.pathCursor += this.currentSpeed * dt;
      if (this.pathCursor >= this.startSeg.path.totalLength) {
        this.pathCursor -= this.startSeg.path.totalLength;
        this._beginQuizPhase(0);
        const fQuiz = this.currentQuizSeg.approachPath.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(fQuiz, dt, this.currentSpeed, gentle, this._onRailJoint);
      } else {
        const f = this.startSeg.path.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(f, dt, this.currentSpeed, gentle, this._onRailJoint);
      }

      this.audio.updateContinuous(this.currentSpeed, true, false);
      this.cameraRig.update(
        dt,
        this.cart,
        gentle,
        this.state.settings.displayMode === 'classroom'
      );
      this.effects.update(dt, this.cart, { gentleMode: gentle });
      return;
    }

    // 3A. 読み上げ待機中（APPROACH_QUIZ：分岐の手前をゆっくり進みながら読み上げ完了を待つ）
    if (phase === STATES.APPROACH_QUIZ) {
      const appLen = this.currentQuizSeg.approachPath.totalLength;
      const maxPreReadPos = appLen - 12.0;
      const targetSpd = this.pathCursor < maxPreReadPos ? 1.8 : 0;
      this.currentSpeed += (targetSpd - this.currentSpeed) * Math.min(1, dt * 5.0);
      this.pathCursor = Math.min(maxPreReadPos, this.pathCursor + this.currentSpeed * dt);

      const fa = this.currentQuizSeg.approachPath.getFrameAtDistance(this.pathCursor);
      this.cart.placeOnFrame(fa, dt, this.currentSpeed, gentle, this._onRailJoint);
      this.audio.updateContinuous(this.currentSpeed, true, false);
      this.cameraRig.update(
        dt,
        this.cart,
        gentle,
        this.state.settings.displayMode === 'classroom'
      );
      this.effects.update(dt, this.cart, { gentleMode: gentle });
      return;
    }

    // 3B. 教室表示の時間切れ停止（先生の ← / → キー入力待ち）
    if (phase === STATES.TIMEUP_WAIT) {
      this.currentSpeed += (0 - this.currentSpeed) * Math.min(1, dt * 8.0);
      const fa = this.currentQuizSeg.approachPath.getFrameAtDistance(this.pathCursor);
      this.cart.placeOnFrame(fa, dt, this.currentSpeed, gentle);
      this.audio.silenceContinuous();
      this.cameraRig.update(
        dt,
        this.cart,
        gentle,
        this.state.settings.displayMode === 'classroom'
      );
      this.effects.update(dt, this.cart, { gentleMode: gentle });
      return;
    }

    // 3C. 出題＆選択カウントダウン
    if (phase === STATES.CHOICE_WAIT) {
      this.phaseTimer += dt;
      const appLen = this.currentQuizSeg.approachPath.totalLength;

      if (!this.choiceLocked && (this.autoMode === 'correct' || this.autoMode === 'wrong')) {
        if (this.phaseTimer >= 0.85) {
          const cSide = this.state.session.sideSequence[this.state.session.currentIndex];
          const pick =
            this.autoMode === 'correct' ? cSide : cSide === 'left' ? 'right' : 'left';
          this.handleChooseSide(pick, false);
        }
      }

      if (!this.choiceLocked) {
        if (Number.isFinite(this.state.session.timeLimitSec)) {
          this.state.session.timeRemaining -= dt;
          const nowCeil = Math.ceil(Math.max(0, this.state.session.timeRemaining));
          if (nowCeil > 0 && nowCeil !== this._lastTickCeil) {
            this._lastTickCeil = nowCeil;
            this.audio.playCountdownTick(nowCeil);
          }
          this.ui.updateTimer(
            this.state.session.timeRemaining,
            this.state.session.timeLimitSec
          );
          if (this.state.session.timeRemaining <= 0) {
            this.handleChooseSide(null, true);
            return;
          }
        } else {
          this.ui.updateTimer(Infinity, Infinity);
        }

        const stopPoint = appLen - 5.5;
        const distToStop = Math.max(0, stopPoint - this.pathCursor);
        let desiredSpeed;
        if (
          Number.isFinite(this.state.session.timeRemaining) &&
          this.state.session.timeRemaining > 0.2
        ) {
          desiredSpeed = Math.min(
            6.0,
            Math.max(1.1, distToStop / this.state.session.timeRemaining)
          );
        } else {
          desiredSpeed = Math.min(5.0, distToStop * 0.65);
        }
        this.currentSpeed += (desiredSpeed - this.currentSpeed) * Math.min(1, dt * 5.0);
        this.pathCursor = Math.min(stopPoint, this.pathCursor + this.currentSpeed * dt);
      } else {
        this.currentSpeed += (18.8 - this.currentSpeed) * Math.min(1, dt * 5.8);
        this.pathCursor += this.currentSpeed * dt;
      }

      if (this.pathCursor >= appLen) {
        this.pathCursor -= appLen;
        this.ui.hideQuiz();
        if (!this.timeUpFlag) {
          this.ui.hideBanner();
        }
        this.phaseTimer = 0;
        this.audio.startDrumRoll();
        this.state.setPhase(STATES.JUDGE_RUN);

        const branchPath = this.currentQuizSeg.branches[this.chosenSide].path;
        const fb = branchPath.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(fb, dt, this.currentSpeed, gentle, this._onRailJoint);
      } else {
        const fa = this.currentQuizSeg.approachPath.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(fa, dt, this.currentSpeed, gentle, this._onRailJoint);
      }

      this.audio.updateContinuous(this.currentSpeed, true, false);
      this.cameraRig.update(
        dt,
        this.cart,
        gentle,
        this.state.settings.displayMode === 'classroom'
      );
      this.effects.update(dt, this.cart, {
        gentleMode: gentle,
        isFinalClimax: isFinalQuestion,
        onRockFall: this._onRockFall
      });
      return;
    }

    // 4. 判定待ち走行（暗い遮蔽トンネル＋急カーブを通過中＋ドラムロール）
    if (phase === STATES.JUDGE_RUN) {
      this.phaseTimer += dt;
      const branchPath = this.currentQuizSeg.branches[this.chosenSide].path;
      this.currentSpeed += (18.2 - this.currentSpeed) * Math.min(1, dt * 4.0);
      this.pathCursor += this.currentSpeed * dt;

      if (this.pathCursor >= branchPath.totalLength) {
        this.pathCursor -= branchPath.totalLength;
        this.phaseTimer = 0;
        this.audio.stopDrumRoll();
        const outcome = this.currentQuizSeg.outcome;
        if (outcome.isCorrect) {
          this.audio.setBGMMode(isFinalQuestion ? 'climax' : 'normal');
        }

        if (outcome.isBigDrop) {
          this._bigDropStage = 'UPPER';
          this._bigDropAirTime = 0;
          this.ui.showBanner('うわぁぁ！滝つぼへ大落下だー！', '下に線路はあるか…！？', 'accent');
          this.state.setPhase(
            outcome.isCorrect ? STATES.RESULT_CORRECT : STATES.RESULT_FALL
          );
          const fo = outcome.upperPath.getFrameAtDistance(this.pathCursor);
          this.cart.placeOnFrame(fo, dt, this.currentSpeed, gentle, this._onRailJoint);
        } else if (outcome.isCorrect) {
          if (outcome.feintType) {
            this._feintResolved = false;
            this.audio.playFeintJolt();
            this.cameraRig.addShake(0.42);
            this.effects.emitWheelSparks(this.cart, 22, 1.3);
            this.ui.showBanner('あっ！？レールがガタガタだ…！', '', 'accent');
          } else {
            this._feintResolved = true;
            this.audio.playCorrectChime();
            this.ui.updateProgressDots();
            this.ui.showBanner('⭕ 正解！', '線路がつづいているぞ！', 'success');
          }
          this.state.setPhase(STATES.RESULT_CORRECT);
          const fo = outcome.path.getFrameAtDistance(this.pathCursor);
          this.cart.placeOnFrame(fo, dt, this.currentSpeed, gentle, this._onRailJoint);
        } else {
          this.ui.updateProgressDots();
          this.ui.showBanner('あっ！線路が…！', '', 'danger');
          this.state.setPhase(STATES.RESULT_FALL);
          const fo = outcome.path.getFrameAtDistance(this.pathCursor);
          this.cart.placeOnFrame(fo, dt, this.currentSpeed, gentle, this._onRailJoint);
        }
      } else {
        const fb = branchPath.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(fb, dt, this.currentSpeed, gentle, this._onRailJoint);
      }

      this.audio.updateContinuous(this.currentSpeed, true, false);
      this.cameraRig.update(
        dt,
        this.cart,
        gentle,
        this.state.settings.displayMode === 'classroom'
      );
      this.effects.update(dt, this.cart, {
        gentleMode: gentle,
        isFinalClimax: isFinalQuestion,
        onRockFall: this._onRockFall
      });
      return;
    }

    // 5A. 正解ルート走行 → 毎問の解説カードへ
    if (phase === STATES.RESULT_CORRECT) {
      this.phaseTimer += dt;
      const outcome = this.currentQuizSeg.outcome;

      if (outcome.isBigDrop) {
        this._updateBigDropCorrect(dt, outcome, gentle);
        return;
      }

      this.currentSpeed += (17.5 - this.currentSpeed) * Math.min(1, dt * 3.5);
      this.pathCursor += this.currentSpeed * dt;

      if (outcome.feintType && !this._feintResolved && this.pathCursor >= 15.0) {
        this._feintResolved = true;
        this.audio.playCorrectChime();
        this.ui.updateProgressDots();
        this.ui.showBanner('⭕ セーフ！正解！', '線路がつながっていた！', 'success');
      } else if (this._feintResolved && this.phaseTimer > 1.75) {
        this.ui.hideBanner();
      }

      if (this.pathCursor >= outcome.path.totalLength) {
        this.pathCursor = 0;
        const foEnd = outcome.path.getFrameAtDistance(outcome.path.totalLength);
        this.cart.placeOnFrame(foEnd, dt, 0, gentle);
        this._openExplainForCurrentQuestion(outcome);
        return;
      } else {
        const fo = outcome.path.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(fo, dt, this.currentSpeed, gentle, this._onRailJoint);
      }

      this.audio.updateContinuous(this.currentSpeed, true, false);
      this.cameraRig.update(
        dt,
        this.cart,
        gentle,
        this.state.settings.displayMode === 'classroom'
      );
      this.effects.update(dt, this.cart, {
        gentleMode: gentle,
        isFinalClimax: isFinalQuestion,
        onRockFall: this._onRockFall
      });
      return;
    }

    // 5B. 不正解ルート落下 → 必ず解説カードを表示！
    if (phase === STATES.RESULT_FALL) {
      const outcome = this.currentQuizSeg.outcome;

      if (outcome.isBigDrop) {
        this._updateBigDropWrong(dt, outcome, gentle);
        return;
      }

      if (!this.cart.isFreeFalling) {
        this.currentSpeed += (17.8 - this.currentSpeed) * Math.min(1, dt * 4.0);
        this.pathCursor += this.currentSpeed * dt;

        if (this.pathCursor >= outcome.path.totalLength) {
          const exitFrame = outcome.path.getFrameAtDistance(outcome.path.totalLength);
          this.cart.placeOnFrame(exitFrame, dt, this.currentSpeed, gentle);
          this.cart.startFreeFall(exitFrame, this.currentSpeed);
          this.cameraRig.setFallThirdPerson(exitFrame);
          this.effects.emitWheelSparks(this.cart, 18, 1.2);
          this.audio.stopBGM();
          this.audio.playComicalFall();
          this.phaseTimer = 0;
          const subMsg =
            this.state.settings.ruleMode === 'practice'
              ? '解説を見て正しいレールから復活しよう！'
              : 'おしい！解説をたしかめよう！';
          this.ui.showBanner(
            this.state.settings.ruleMode === 'practice' ? '💥 コースアウト！' : '💥 GAME OVER',
            subMsg,
            'danger'
          );
        } else {
          const fo = outcome.path.getFrameAtDistance(this.pathCursor);
          this.cart.placeOnFrame(fo, dt, this.currentSpeed, gentle, this._onRailJoint);
        }
      } else {
        this.phaseTimer += dt;
        this.cart.updateFreeFall(dt);
        if (this.phaseTimer >= 1.95) {
          this._openExplainForCurrentQuestion(outcome);
          return;
        }
      }

      this.audio.updateContinuous(this.currentSpeed, !this.cart.isFreeFalling, this.cart.isFreeFalling);
      this.cameraRig.update(
        dt,
        this.cart,
        gentle,
        this.state.settings.displayMode === 'classroom'
      );
      this.effects.update(dt, this.cart, { gentleMode: gentle });
      return;
    }

    // 5C. 毎問の解説カード表示中（教室表示では止まって先生の操作を待つ。?auto時は自動進行）
    if (phase === STATES.EXPLAIN_CARD) {
      this.phaseTimer += dt;
      if (this.autoMode === 'correct' || this.autoMode === 'wrong') {
        if (this.phaseTimer >= 0.55) {
          this.proceedFromExplainCard();
        }
      }
      this.cameraRig.update(
        dt,
        this.cart,
        gentle,
        this.state.settings.displayMode === 'classroom'
      );
      return;
    }

    // 5D. 練習モードの復活走行 → 次の問題または宝の部屋へ
    if (phase === STATES.PRACTICE_REVIVE) {
      this.phaseTimer += dt;
      const outcome = this.currentQuizSeg.outcome;
      this.currentSpeed += (16.5 - this.currentSpeed) * Math.min(1, dt * 4.0);
      this.pathCursor += this.currentSpeed * dt;

      if (this.phaseTimer > 1.1) {
        this.ui.hideBanner();
      }

      if (this.pathCursor >= outcome.path.totalLength) {
        this.pathCursor -= outcome.path.totalLength;
        this._advanceAfterCorrectOutcome(outcome, dt, gentle);
      } else {
        const fr = outcome.path.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(fr, dt, this.currentSpeed, gentle, this._onRailJoint);
      }

      this.audio.updateContinuous(this.currentSpeed, true, false);
      this.cameraRig.update(
        dt,
        this.cart,
        gentle,
        this.state.settings.displayMode === 'classroom'
      );
      this.effects.update(dt, this.cart, { gentleMode: gentle });
      return;
    }

    // 6. ゴール：宝の部屋に到着 → 宝箱が開き紙吹雪とファンファーレ → 結果画面へ
    if (phase === STATES.GOAL_ROOM) {
      const goalPath = this.goalSeg.path;
      const stopS = goalPath.totalLength - 1.2;

      if (this.pathCursor < stopS) {
        const rem = stopS - this.pathCursor;
        const targetSpd = Math.max(2.2, Math.min(15.5, rem * 0.72));
        this.currentSpeed += (targetSpd - this.currentSpeed) * Math.min(1, dt * 4.5);
        this.pathCursor = Math.min(stopS, this.pathCursor + this.currentSpeed * dt);

        const fg = goalPath.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(fg, dt, this.currentSpeed, gentle, this._onRailJoint);
        this.audio.updateContinuous(this.currentSpeed, true, false);

        if (this.pathCursor >= stopS - 0.05) {
          this.pathCursor = stopS;
          this.currentSpeed = 0;
          this.phaseTimer = 0;
          this.audio.silenceContinuous();
          this.audio.stopBGM();
          this.audio.playGoalFanfare();
          this.cameraRig.setGoalThirdPerson();
          this.ui.showBanner('🎉 CLEAR!', '宝の部屋にとうちゃく！', 'gold');
        }
      } else {
        this.phaseTimer += dt;
        const fg = goalPath.getFrameAtDistance(stopS);
        this.cart.placeOnFrame(fg, dt, 0, gentle);
        if (
          this.goalSeg.treasureRoom &&
          this.goalSeg.treasureRoom.userData.updateCelebration
        ) {
          this.goalSeg.treasureRoom.userData.updateCelebration(this.phaseTimer);
        }

        if (this.phaseTimer >= 3.4) {
          this.state.setPhase(STATES.SUMMARY);
          this.ui.showSummary({ cleared: true });
          return;
        }
      }

      this.cameraRig.update(
        dt,
        this.cart,
        gentle,
        this.state.settings.displayMode === 'classroom'
      );
      this.effects.update(dt, this.cart, { gentleMode: gentle });
    }
  }

  _updateBigDropCorrect(dt, outcome, gentle) {
    if (this._bigDropStage === 'UPPER') {
      this.currentSpeed = 17.5;
      this.pathCursor += this.currentSpeed * dt;
      if (this.pathCursor >= outcome.upperPath.totalLength) {
        this._bigDropStage = 'AIR';
        this._bigDropAirTime = 0;
        this.audio.playBigDropDive();
        this.cameraRig.setBigDropThirdPerson();
        this.effects.emitWheelSparks(this.cart, 16, 1.2);
      } else {
        const fu = outcome.upperPath.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(fu, dt, this.currentSpeed, gentle, this._onRailJoint);
      }
      this.audio.updateContinuous(this.currentSpeed, true, false);
    } else if (this._bigDropStage === 'AIR') {
      this._bigDropAirTime += dt;
      const dp = outcome.dropParams;
      if (this._bigDropAirTime >= dp.dropDuration) {
        this._bigDropStage = 'LOWER';
        this.pathCursor = 0.2;
        this.currentSpeed = 19.5;
        this.cart.triggerLandingImpact(gentle);
        const fl = outcome.lowerPath.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(fl, dt, this.currentSpeed, gentle, this._onRailJoint);

        this.audio.playRailLanding();
        this.cameraRig.addShake(0.5);
        this.effects.emitWheelSparks(this.cart, 28, 1.45);
        this.effects.emitSplashBurst(dp.landPos, true, 24);
        this.ui.updateProgressDots();
        this.ui.showBanner('⭕ ナイス着地！正解！', '下の線路につながったぞ！', 'success');
      } else {
        this.cart.placeInBigDropAir(dp, this._bigDropAirTime, dt);
      }
      this.audio.updateContinuous(this.cart.speed, false, true);
    } else if (this._bigDropStage === 'LOWER') {
      this.currentSpeed += (17.5 - this.currentSpeed) * Math.min(1, dt * 3.5);
      this.pathCursor += this.currentSpeed * dt;
      if (this.pathCursor > 7.5 && this.cameraRig.mode !== 'FIRST_PERSON') {
        this.cameraRig.setFirstPerson();
      }
      if (this.pathCursor > 19.0) {
        this.ui.hideBanner();
      }
      if (this.pathCursor >= outcome.lowerPath.totalLength) {
        this.pathCursor = 0;
        this.cameraRig.setFirstPerson();
        const flEnd = outcome.lowerPath.getFrameAtDistance(outcome.lowerPath.totalLength);
        this.cart.placeOnFrame(flEnd, dt, 0, gentle);
        this._openExplainForCurrentQuestion(outcome);
        return;
      } else {
        const fl = outcome.lowerPath.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(fl, dt, this.currentSpeed, gentle, this._onRailJoint);
      }
      this.audio.updateContinuous(this.currentSpeed, true, false);
    }

    this.cameraRig.update(dt, this.cart, gentle);
    this.effects.update(dt, this.cart, {
      gentleMode: gentle,
      inBigDrop: this._bigDropStage === 'AIR'
    });
  }

  _updateBigDropWrong(dt, outcome, gentle) {
    if (this._bigDropStage === 'UPPER') {
      this.currentSpeed = 17.5;
      this.pathCursor += this.currentSpeed * dt;
      if (this.pathCursor >= outcome.upperPath.totalLength) {
        this._bigDropStage = 'AIR';
        this._bigDropAirTime = 0;
        this.audio.playBigDropDive();
        this.cameraRig.setBigDropThirdPerson();
      } else {
        const fu = outcome.upperPath.getFrameAtDistance(this.pathCursor);
        this.cart.placeOnFrame(fu, dt, this.currentSpeed, gentle, this._onRailJoint);
      }
      this.audio.updateContinuous(this.currentSpeed, true, false);
    } else if (this._bigDropStage === 'AIR') {
      this._bigDropAirTime += dt;
      const dp = outcome.dropParams;
      this.cart.placeInBigDropAir(dp, this._bigDropAirTime, dt);
      if (this._bigDropAirTime >= dp.dropDuration * 0.78) {
        this._bigDropStage = 'ABYSS';
        this.phaseTimer = 0;
        const exitFrame = {
          pos: this.cart.root.position.clone(),
          tangent: dp.dir.clone(),
          right: new THREE.Vector3().crossVectors(dp.dir, new THREE.Vector3(0, 1, 0)).normalize()
        };
        this.cart.startFreeFall(exitFrame, 15.0);
        this.cart.fallVelocity.y = dp.upInit - dp.gravity * this._bigDropAirTime;
        this.audio.stopBGM();
        this.audio.playComicalFall();
        this.ui.updateProgressDots();
        this.ui.showBanner(
          this.state.settings.ruleMode === 'practice' ? '💥 コースアウト！' : '💥 GAME OVER',
          '下には線路がなかった…！',
          'danger'
        );
      }
      this.audio.updateContinuous(this.cart.speed, false, true);
    } else {
      this.phaseTimer += dt;
      this.cart.updateFreeFall(dt);
      this.audio.updateContinuous(this.cart.speed, false, true);
      if (this.phaseTimer >= 1.85) {
        this._openExplainForCurrentQuestion(outcome);
        return;
      }
    }

    this.cameraRig.update(dt, this.cart, gentle);
    this.effects.update(dt, this.cart, { gentleMode: gentle, inBigDrop: true });
  }

  _advanceAfterCorrectOutcome(outcome, dt, gentle) {
    if (outcome) {
      const outcomeIdx = this.tracks.activeSegments.indexOf(outcome);
      if (outcomeIdx > 1) {
        this.tracks.pruneBehind(outcomeIdx - 1);
      }
    }

    const nextIdx = this.state.session.currentIndex + 1;
    if (nextIdx < this.state.session.questions.length && this.nextQuizSeg) {
      this.currentQuizSeg = this.nextQuizSeg;
      this.nextQuizSeg = null;
      this._beginQuizPhase(nextIdx);
      const fn = this.currentQuizSeg.approachPath.getFrameAtDistance(this.pathCursor);
      this.cart.placeOnFrame(fn, dt, this.currentSpeed, gentle, this._onRailJoint);
    } else if (this.goalSeg) {
      const goalIdx = this.tracks.activeSegments.indexOf(this.goalSeg);
      if (goalIdx > 0) {
        this.tracks.pruneBehind(goalIdx);
      }
      this.phaseTimer = 0;
      this.stages.setTheme('ancient_temple', false);
      this.ui.setStageName('宝の部屋');
      this.state.setPhase(STATES.GOAL_ROOM);
      const fg = this.goalSeg.path.getFrameAtDistance(this.pathCursor);
      this.cart.placeOnFrame(fg, dt, this.currentSpeed, gentle, this._onRailJoint);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__torokkoApp = new TorokkoApp();
});
