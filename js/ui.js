import { formatRichHTML } from './speech.js';
import { renderMathDiagram } from './math-gen.js';
import { SELECTABLE_STAGES, getStageInfo } from './stages.js';
import {
  GRADES_ORDER,
  GRADE_LABELS,
  SUBJECT_LABELS,
  SPEECH_RATES,
  getBgmTrackInfo,
  getSubjectsForGrade,
  getLevelGuideText
} from './state.js';

const ENCOURAGE_MESSAGES = [
  'おしい！もう一回ちょうせんしよう！',
  'いい線いってたよ！次はきっとクリアできる！',
  'ナイスチャレンジ！解説を読んでリベンジしよう！'
];

/**
 * UI・3段階選択・解説カード・教室表示・設定モーダル・結果画面管理
 */
export class UIManager {
  constructor(stateManager, questionRepo, editorManager) {
    this.state = stateManager;
    this.repo = questionRepo;
    this.editor = editorManager;
    this.selectStep = 1; // 1=学年, 2=教科, 3=難易度, 4=ステージ10種, 'custom'=オリジナル問題セット選択
    this._pendingCustomSet = null;

    this.callbacks = {
      onOpenSelect: null,
      onOpenEditor: null,
      onFinishSelection: null,
      onPlayCustomSet: null,
      onPreviewStage: null,
      onChooseSide: null,
      onExplainNext: null,
      onSettingsChanged: null,
      onToggleTiltRequest: null,
      onRetry: null,
      onNextLevel: null,
      onReselect: null,
      onBackToTitle: null,
      onTogglePause: null,
      onToggleMute: null,
      onToggleSpeech: null,
      onCycleSpeechRate: null,
      onCycleBgmTrack: null,
      onPreviewBgmToggle: null,
      onStopBgmPreview: null
    };

    this.els = {
      titleScreen: document.getElementById('screen-title'),
      appTitleText: document.getElementById('app-title-text'),
      btnTitleSelect: document.getElementById('btn-title-select'),
      btnTitleEditor: document.getElementById('btn-title-editor'),
      btnTitleSettings: document.getElementById('btn-title-settings'),

      selectScreen: document.getElementById('screen-select'),
      btnSelectBack: document.getElementById('btn-select-back'),
      selectStepCrumbs: document.getElementById('select-step-crumbs'),
      selectStepTitle: document.getElementById('select-step-title'),
      selectGrid: document.getElementById('select-grid'),
      selectLevelGuide: document.getElementById('select-level-guide'),
      selectCustomSection: document.getElementById('select-custom-section'),

      debugQScreen: document.getElementById('screen-debug-questions'),
      debugQTableWrap: document.getElementById('debug-q-table-wrap'),

      hud: document.getElementById('hud-layer'),
      hudMetaBadge: document.getElementById('hud-meta-badge'),
      hudStageBadge: document.getElementById('hud-stage-badge'),
      hudProgressDots: document.getElementById('hud-progress-dots'),
      btnHudSpeech: document.getElementById('btn-hud-speech'),
      btnHudSpeechRate: document.getElementById('btn-hud-speech-rate'),
      btnHudBgm: document.getElementById('btn-hud-bgm'),
      btnMute: document.getElementById('btn-mute'),
      btnPause: document.getElementById('btn-pause'),
      btnFullscreen: document.getElementById('btn-fullscreen'),

      quizPanel: document.getElementById('quiz-panel'),
      quizUnitBadge: document.getElementById('quiz-unit-badge'),
      quizNumberLabel: document.getElementById('quiz-number-label'),
      quizDiagramWrap: document.getElementById('quiz-diagram-wrap'),
      quizDiagramCanvas: document.getElementById('quiz-diagram-canvas'),
      quizQuestionText: document.getElementById('quiz-question-text'),
      classroomMovePrompt: document.getElementById('classroom-move-prompt'),
      timerBarWrap: document.getElementById('timer-bar-wrap'),
      timerBarFill: document.getElementById('timer-bar-fill'),
      timerSecText: document.getElementById('timer-sec-text'),

      choicePad: document.getElementById('choice-pad'),
      btnChooseLeft: document.getElementById('btn-choose-left'),
      btnChooseRight: document.getElementById('btn-choose-right'),
      choiceLeftText: document.getElementById('choice-left-text'),
      choiceRightText: document.getElementById('choice-right-text'),

      bannerOverlay: document.getElementById('banner-overlay'),
      bannerMain: document.getElementById('banner-main'),
      bannerSub: document.getElementById('banner-sub'),

      explainOverlay: document.getElementById('explain-overlay'),
      explainCard: document.getElementById('explain-card'),
      explainResultBadge: document.getElementById('explain-result-badge'),
      explainCorrectText: document.getElementById('explain-correct-text'),
      explainBodyText: document.getElementById('explain-body-text'),
      btnExplainHideQ: document.getElementById('btn-explain-hide-q'),
      btnExplainNext: document.getElementById('btn-explain-next'),

      pauseOverlay: document.getElementById('pause-overlay'),
      btnPauseResume: document.getElementById('btn-pause-resume'),
      btnPauseSettings: document.getElementById('btn-pause-settings'),
      btnPauseRetry: document.getElementById('btn-pause-retry'),
      btnPauseTitle: document.getElementById('btn-pause-title'),

      settingsOverlay: document.getElementById('settings-overlay'),
      btnSettingsClose: document.getElementById('btn-settings-close'),
      setRuleMode: document.getElementById('set-rule-mode'),
      setDisplayMode: document.getElementById('set-display-mode'),
      setQuestionCount: document.getElementById('set-question-count'),
      setTimeLimit: document.getElementById('set-time-limit'),
      setShowRuby: document.getElementById('set-show-ruby'),
      setSpeech: document.getElementById('set-speech'),
      setSpeechRate: document.getElementById('set-speech-rate'),
      setBgmTrack: document.getElementById('set-bgm-track'),
      btnSetBgmPreview: document.getElementById('btn-set-bgm-preview'),
      setTilt: document.getElementById('set-tilt'),
      setGentle: document.getElementById('set-gentle'),
      setQuality: document.getElementById('set-quality'),
      setVolume: document.getElementById('set-volume'),
      setAppTitle: document.getElementById('set-app-title'),
      btnSetClearMedals: document.getElementById('btn-set-clear-medals'),
      setHiddenCountLabel: document.getElementById('set-hidden-count-label'),
      btnSetExportHidden: document.getElementById('btn-set-export-hidden'),
      btnSetResetHidden: document.getElementById('btn-set-reset-hidden'),
      settingsToast: document.getElementById('settings-toast'),

      summaryScreen: document.getElementById('screen-summary'),
      summaryHeaderTitle: document.getElementById('summary-header-title'),
      summaryMeta: document.getElementById('summary-meta'),
      summaryScore: document.getElementById('summary-score'),
      summaryEncourage: document.getElementById('summary-encourage'),
      summaryList: document.getElementById('summary-list'),
      btnSummaryNextLevel: document.getElementById('btn-summary-next-level'),
      btnSummaryRetry: document.getElementById('btn-summary-retry'),
      btnSummaryReselect: document.getElementById('btn-summary-reselect'),
      btnSummaryTitle: document.getElementById('btn-summary-title'),

      debugPanel: document.getElementById('debug-panel')
    };

    this._currentExplainQuestion = null;
    this.syncDisplayModeClass();
    this._bindEvents();
  }

  syncDisplayModeClass() {
    document.body.dataset.display = this.state.settings.displayMode || 'normal';
    document.title = `${this.state.settings.appTitle || 'まなびトロッコ'} — 3D二択クイズ`;
  }

  _bindEvents() {
    this.els.btnTitleSelect.addEventListener('click', () => {
      if (this.callbacks.onOpenSelect) this.callbacks.onOpenSelect();
    });

    this.els.btnTitleEditor.addEventListener('click', () => {
      if (this.callbacks.onOpenEditor) this.callbacks.onOpenEditor();
    });

    this.els.btnTitleSettings.addEventListener('click', () => {
      this.openSettings();
    });

    this.els.btnSelectBack.addEventListener('click', () => {
      this.stepSelectBack();
    });

    this.els.btnChooseLeft.addEventListener('click', () => {
      if (this.callbacks.onChooseSide) this.callbacks.onChooseSide('left');
    });

    this.els.btnChooseRight.addEventListener('click', () => {
      if (this.callbacks.onChooseSide) this.callbacks.onChooseSide('right');
    });

    this.els.btnExplainNext.addEventListener('click', () => {
      if (this.callbacks.onExplainNext) this.callbacks.onExplainNext();
    });

    this.els.btnExplainHideQ.addEventListener('click', () => {
      if (!this._currentExplainQuestion) return;
      this.state.hideQuestion(this._currentExplainQuestion.id);
      this.els.btnExplainHideQ.disabled = true;
      this.els.btnExplainHideQ.textContent = '✓ 非表示にしました（設定から戻せます）';
    });

    if (this.els.btnHudSpeech) {
      this.els.btnHudSpeech.addEventListener('click', () => {
        if (this.callbacks.onToggleSpeech) this.callbacks.onToggleSpeech();
      });
    }

    if (this.els.btnHudSpeechRate) {
      this.els.btnHudSpeechRate.addEventListener('click', () => {
        if (this.callbacks.onCycleSpeechRate) this.callbacks.onCycleSpeechRate();
      });
    }

    if (this.els.btnHudBgm) {
      this.els.btnHudBgm.addEventListener('click', () => {
        if (this.callbacks.onCycleBgmTrack) this.callbacks.onCycleBgmTrack();
      });
    }

    if (this.els.btnMute) {
      this.els.btnMute.addEventListener('click', () => {
        if (this.callbacks.onToggleMute) this.callbacks.onToggleMute();
      });
    }

    this.els.btnPause.addEventListener('click', () => {
      if (this.callbacks.onTogglePause) this.callbacks.onTogglePause();
    });

    this.els.btnPauseResume.addEventListener('click', () => {
      if (this.callbacks.onTogglePause) this.callbacks.onTogglePause();
    });

    this.els.btnPauseSettings.addEventListener('click', () => {
      this.openSettings();
    });

    this.els.btnPauseRetry.addEventListener('click', () => {
      if (this.callbacks.onRetry) this.callbacks.onRetry();
    });

    this.els.btnPauseTitle.addEventListener('click', () => {
      if (this.callbacks.onBackToTitle) this.callbacks.onBackToTitle();
    });

    this.els.btnSummaryNextLevel.addEventListener('click', () => {
      if (this.callbacks.onNextLevel) this.callbacks.onNextLevel();
    });

    this.els.btnSummaryRetry.addEventListener('click', () => {
      if (this.callbacks.onRetry) this.callbacks.onRetry();
    });

    this.els.btnSummaryReselect.addEventListener('click', () => {
      if (this.callbacks.onReselect) this.callbacks.onReselect();
    });

    this.els.btnSummaryTitle.addEventListener('click', () => {
      if (this.callbacks.onBackToTitle) this.callbacks.onBackToTitle();
    });

    this._bindSettingsEvents();

    if (document.fullscreenEnabled || document.webkitFullscreenEnabled) {
      this.els.btnFullscreen.classList.remove('hidden');
      this.els.btnFullscreen.addEventListener('click', () => {
        this._toggleFullscreen();
      });
    } else {
      this.els.btnFullscreen.classList.add('hidden');
    }
  }

  _bindSettingsEvents() {
    const s = this.state.settings;
    const notify = () => {
      this.state.saveSettings();
      this.syncDisplayModeClass();
      if (this.callbacks.onSettingsChanged) this.callbacks.onSettingsChanged();
    };

    this.els.btnSettingsClose.addEventListener('click', () => {
      this.closeSettings();
    });

    this.els.setRuleMode.addEventListener('change', () => {
      s.ruleMode = this.els.setRuleMode.value;
      notify();
    });
    this.els.setDisplayMode.addEventListener('change', () => {
      s.displayMode = this.els.setDisplayMode.value;
      notify();
    });
    this.els.setQuestionCount.addEventListener('change', () => {
      s.questionCount = Number(this.els.setQuestionCount.value) || 5;
      notify();
    });
    this.els.setTimeLimit.addEventListener('change', () => {
      const v = this.els.setTimeLimit.value;
      s.timeLimitMode = v === 'auto' || v === 'none' ? v : Number(v);
      notify();
    });
    this.els.setShowRuby.addEventListener('change', () => {
      s.showRuby = this.els.setShowRuby.checked;
      s.rubyOverridden = true;
      notify();
    });
    this.els.setSpeech.addEventListener('change', () => {
      s.speechEnabled = this.els.setSpeech.checked;
      s.speechOverridden = true;
      notify();
    });
    if (this.els.setSpeechRate) {
      this.els.setSpeechRate.addEventListener('change', () => {
        s.speechRate = Number(this.els.setSpeechRate.value) || 1.0;
        notify();
      });
    }
    if (this.els.setBgmTrack) {
      this.els.setBgmTrack.addEventListener('change', () => {
        s.bgmTrack = this.els.setBgmTrack.value;
        notify();
      });
    }
    if (this.els.btnSetBgmPreview) {
      this.els.btnSetBgmPreview.addEventListener('click', () => {
        if (this.callbacks.onPreviewBgmToggle) this.callbacks.onPreviewBgmToggle();
      });
    }
    this.els.setTilt.addEventListener('change', async () => {
      const want = this.els.setTilt.checked;
      if (this.callbacks.onToggleTiltRequest) {
        const res = await this.callbacks.onToggleTiltRequest(want);
        s.tiltEnabled = Boolean(res && res.enabled);
        this.els.setTilt.checked = s.tiltEnabled;
        if (res && !res.ok && res.reason) {
          this.els.settingsToast.textContent = res.reason;
        }
      } else {
        s.tiltEnabled = want;
      }
      notify();
    });
    this.els.setGentle.addEventListener('change', () => {
      s.gentleMode = this.els.setGentle.checked;
      notify();
    });
    this.els.setQuality.addEventListener('change', () => {
      s.quality = this.els.setQuality.value;
      notify();
    });
    this.els.setVolume.addEventListener('input', () => {
      s.volume = Number(this.els.setVolume.value) / 100;
      s.muted = s.volume === 0;
      notify();
    });
    this.els.setAppTitle.addEventListener('input', () => {
      s.appTitle = this.els.setAppTitle.value.trim() || 'まなびトロッコ';
      this.els.appTitleText.textContent = s.appTitle;
      notify();
    });

    this.els.btnSetClearMedals.addEventListener('click', () => {
      this.state.clearAllMedals();
      this.els.settingsToast.textContent = 'クリアメダルを消去しました。';
    });

    this.els.btnSetExportHidden.addEventListener('click', () => {
      const ids = this.state.hiddenQuestionIds;
      if (ids.length === 0) {
        this.els.settingsToast.textContent = '非表示にした問題はまだありません。';
        return;
      }
      const content = JSON.stringify({ hiddenQuestionIds: ids, exportedAt: new Date().toISOString() }, null, 2);
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'hidden-questions.json';
      a.click();
      URL.revokeObjectURL(url);
      this.els.settingsToast.textContent = `非表示リスト（${ids.length}件）を書き出しました。`;
    });

    this.els.btnSetResetHidden.addEventListener('click', () => {
      this.state.unhideAllQuestions();
      this._refreshSettingsHiddenCount();
      this.els.settingsToast.textContent = '非表示にした問題をすべて出題対象に戻しました。';
    });
  }

  openSettings() {
    const s = this.state.settings;
    this.els.setRuleMode.value = s.ruleMode;
    this.els.setDisplayMode.value = s.displayMode;
    this.els.setQuestionCount.value = String(s.questionCount);
    this.els.setTimeLimit.value = String(s.timeLimitMode);
    this.els.setShowRuby.checked = Boolean(s.showRuby);
    this.els.setSpeech.checked = Boolean(s.speechEnabled);
    if (this.els.setSpeechRate) this.els.setSpeechRate.value = String(s.speechRate || 1.0);
    if (this.els.setBgmTrack) this.els.setBgmTrack.value = s.bgmTrack || 'adventure';
    this.els.setTilt.checked = Boolean(s.tiltEnabled);
    this.els.setGentle.checked = Boolean(s.gentleMode);
    this.els.setQuality.value = s.quality;
    this.els.setVolume.value = String(Math.round((s.volume ?? 0.8) * 100));
    this.els.setAppTitle.value = s.appTitle || 'まなびトロッコ';
    this.els.settingsToast.textContent = '';
    this._refreshSettingsHiddenCount();
    this.els.settingsOverlay.classList.remove('hidden');
  }

  closeSettings() {
    this.els.settingsOverlay.classList.add('hidden');
    if (this.callbacks.onStopBgmPreview) this.callbacks.onStopBgmPreview();
    if (!this.els.titleScreen.classList.contains('hidden')) {
      this.showTitle();
    }
  }

  isSettingsOpen() {
    return !this.els.settingsOverlay.classList.contains('hidden');
  }

  _refreshSettingsHiddenCount() {
    this.els.setHiddenCountLabel.textContent = `非表示にした問題：${this.state.hiddenQuestionIds.length}件`;
  }

  _toggleFullscreen() {
    const doc = document;
    const elem = doc.documentElement;
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      if (elem.requestFullscreen) elem.requestFullscreen().catch(() => {});
      else if (elem.webkitRequestFullscreen) elem.webkitRequestFullscreen();
    } else {
      if (doc.exitFullscreen) doc.exitFullscreen().catch(() => {});
      else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
    }
  }

  // =========================================================================
  // タイトル画面
  // =========================================================================
  showTitle() {
    this.syncDisplayModeClass();
    this.els.appTitleText.textContent = this.state.settings.appTitle;

    this.els.titleScreen.classList.remove('hidden');
    this.els.selectScreen.classList.add('hidden');
    this.els.debugQScreen.classList.add('hidden');
    this.els.hud.classList.add('hidden');
    this.els.explainOverlay.classList.add('hidden');
    this.els.summaryScreen.classList.add('hidden');
    this.els.pauseOverlay.classList.add('hidden');
    this.hideBanner();
    this.hideQuiz();
    this.els.btnTitleSelect.focus();
  }

  // =========================================================================
  // 4段階選択画面（①学年 → ②教科 → ③レベル → ④ステージ10種）＋オリジナル問題
  // =========================================================================
  openSelectScreen(step = 1) {
    this._pendingCustomSet = null;
    this.els.titleScreen.classList.add('hidden');
    this.els.summaryScreen.classList.add('hidden');
    this.els.explainOverlay.classList.add('hidden');
    this.els.hud.classList.add('hidden');
    this.els.selectScreen.classList.remove('hidden');
    this.renderSelectStep(step);
  }

  stepSelectBack() {
    if (this.selectStep === 'custom') {
      this.renderSelectStep(1);
      return true;
    }
    if (this.selectStep === 4 && this._pendingCustomSet) {
      const fromScope = this._pendingCustomSet._fromStep3;
      this._pendingCustomSet = null;
      this.renderSelectStep(fromScope ? 3 : 'custom');
      return true;
    }
    if (this.selectStep > 1) {
      this.renderSelectStep(this.selectStep - 1);
      return true;
    }
    if (this.callbacks.onBackToTitle) this.callbacks.onBackToTitle();
    return true;
  }

  renderSelectStep(step) {
    this.selectStep = step;
    const gLabel = GRADE_LABELS[this.state.selection.grade] || '';
    const sLabel = SUBJECT_LABELS[this.state.selection.subject] || '';

    if (step === 'custom') {
      this.els.selectStepCrumbs.innerHTML =
        '<span class="crumb-pill is-active">📝 オリジナル問題をえらぶ</span><span>▶</span><span class="crumb-pill">ステージ</span>';
      this.els.selectStepTitle.textContent = 'オリジナル問題で遊ぶ';
      this.els.selectGrid.dataset.cols = 'subjects';
      this.els.selectGrid.innerHTML = '';
      this.els.selectLevelGuide.classList.add('hidden');
      if (this.els.selectCustomSection) {
        this.els.selectCustomSection.classList.add('hidden');
        this.els.selectCustomSection.innerHTML = '';
      }

      const sets = this.editor ? this.editor.getAllSets() : [];
      for (const cs of sets) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-select-tile';

        const titleSpan = document.createElement('span');
        titleSpan.textContent = cs.title || '無題のセット';

        const badge = document.createElement('span');
        badge.className = 'tile-sub-badge';
        const scopeLabel = this.editor && this.editor.formatSetScopeLabel
          ? this.editor.formatSetScopeLabel(cs)
          : '';
        badge.textContent = scopeLabel
          ? `${scopeLabel} ・ ${cs.questions.length}問`
          : `${cs.questions.length}問`;

        btn.appendChild(titleSpan);
        btn.appendChild(badge);
        btn.addEventListener('click', () => {
          this._pendingCustomSet = { set: cs, _fromStep3: false };
          this.renderSelectStep(4);
        });
        this.els.selectGrid.appendChild(btn);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-select-tile btn-select-tile-accent';
      editBtn.innerHTML =
        '<span>＋ オリジナル問題を追加・編集</span><span class="tile-sub-badge">学年・教科ごとに管理</span>';
      editBtn.addEventListener('click', () => {
        if (this.callbacks.onOpenEditor) this.callbacks.onOpenEditor();
      });
      this.els.selectGrid.appendChild(editBtn);

      const first = this.els.selectGrid.querySelector('button');
      if (first) first.focus();
      return;
    }

    if (step === 4 && this._pendingCustomSet) {
      this.els.selectStepCrumbs.innerHTML = `
        <span class="crumb-pill">📝 ${this._pendingCustomSet.set.title || 'オリジナル問題'}</span>
        <span>▶</span>
        <span class="crumb-pill is-active">ステージをえらぶ</span>
      `;
    } else {
      this.els.selectStepCrumbs.innerHTML = `
        <span class="crumb-pill ${step === 1 ? 'is-active' : ''}">① 学年${step > 1 ? `（${gLabel}）` : ''}</span>
        <span>▶</span>
        <span class="crumb-pill ${step === 2 ? 'is-active' : ''}">② 教科${step > 2 ? `（${sLabel}）` : ''}</span>
        <span>▶</span>
        <span class="crumb-pill ${step === 3 ? 'is-active' : ''}">③ レベル${step > 3 ? `（Lv${this.state.selection.level}）` : ''}</span>
        <span>▶</span>
        <span class="crumb-pill ${step === 4 ? 'is-active' : ''}">④ ステージ</span>
      `;
    }

    this.els.selectGrid.innerHTML = '';
    this.els.selectLevelGuide.classList.add('hidden');
    if (this.els.selectCustomSection) {
      this.els.selectCustomSection.classList.add('hidden');
      this.els.selectCustomSection.innerHTML = '';
    }

    if (step === 1) {
      this._pendingCustomSet = null;
      this.els.selectStepTitle.textContent = '1. 学年をえらぼう';
      this.els.selectGrid.dataset.cols = 'grades';

      for (const g of GRADES_ORDER) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-select-tile';
        if (this.state.selection.subject !== 'custom' && this.state.selection.grade === g) {
          btn.classList.add('is-current-choice');
        }
        btn.innerHTML = `<span>${GRADE_LABELS[g]}</span>`;
        btn.addEventListener('click', () => {
          this.state.selection.grade = g;
          this.state.applyGradeDefaults(g);
          const allowed = getSubjectsForGrade(g);
          if (!allowed.includes(this.state.selection.subject)) {
            this.state.selection.subject = 'sansu';
          }
          this.renderSelectStep(2);
        });
        this.els.selectGrid.appendChild(btn);
      }

      // 「オリジナル問題」タイル
      const customBtn = document.createElement('button');
      customBtn.type = 'button';
      customBtn.className = 'btn-select-tile';
      if (this.state.selection.subject === 'custom') customBtn.classList.add('is-current-choice');
      customBtn.innerHTML =
        '<span>📝 オリジナル問題</span><span class="tile-sub-badge">追加・自作セット</span>';
      customBtn.addEventListener('click', () => {
        this.renderSelectStep('custom');
      });
      this.els.selectGrid.appendChild(customBtn);
    } else if (step === 2) {
      this.els.selectStepTitle.textContent = `2. 教科をえらぼう（${gLabel}）`;
      this.els.selectGrid.dataset.cols = 'subjects';

      const subjects = getSubjectsForGrade(this.state.selection.grade);
      for (const subj of subjects) {
        const available = this.repo.isAvailable(this.state.selection.grade, subj);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-select-tile';
        btn.disabled = !available;
        if (available && this.state.selection.subject === subj) {
          btn.classList.add('is-current-choice');
        }

        let medalCount = 0;
        if (available) {
          for (let lv = 1; lv <= 10; lv++) {
            if (this.state.hasMedal(this.state.selection.grade, subj, lv)) medalCount++;
          }
        }
        const subBadge = !available
          ? '<span class="tile-sub-badge">じゅんび中</span>'
          : medalCount > 0
            ? `<span class="tile-sub-badge">🏅 ${medalCount} / 10</span>`
            : subj === 'sansu'
              ? '<span class="tile-sub-badge">自動出題</span>'
              : '<span class="tile-sub-badge">あそべる！</span>';

        btn.innerHTML = `<span>${SUBJECT_LABELS[subj]}</span>${subBadge}`;
        if (available) {
          btn.addEventListener('click', () => {
            this.state.selection.subject = subj;
            this.renderSelectStep(3);
          });
        }
        this.els.selectGrid.appendChild(btn);
      }
    } else if (step === 3) {
      this._pendingCustomSet = null;
      this.els.selectStepTitle.textContent = `3. 難易度（レベル）をえらぼう（${gLabel}・${sLabel}）`;
      this.els.selectGrid.dataset.cols = 'levels';
      this.els.selectLevelGuide.classList.remove('hidden');
      this.els.selectLevelGuide.textContent = getLevelGuideText(this.state.selection.level);

      for (let lv = 1; lv <= 10; lv++) {
        const hasMedal = this.state.hasMedal(
          this.state.selection.grade,
          this.state.selection.subject,
          lv
        );
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-select-tile';
        if (this.state.selection.level === lv) btn.classList.add('is-current-choice');
        btn.innerHTML = `
          ${hasMedal ? '<span class="tile-medal" title="クリアずみ">🏅</span>' : ''}
          <span>レベル ${lv}</span>
        `;

        const activateTile = (el) => {
          this.els.selectGrid
            .querySelectorAll('.btn-select-tile.is-current-choice')
            .forEach((b) => b.classList.remove('is-current-choice'));
          el.classList.add('is-current-choice');
          this.els.selectLevelGuide.textContent = getLevelGuideText(lv);
        };
        btn.addEventListener('focus', () => activateTile(btn));
        btn.addEventListener('mouseenter', () => activateTile(btn));
        btn.addEventListener('click', () => {
          this.state.selection.level = lv;
          this.state.saveSettings();
          this.renderSelectStep(4);
        });
        this.els.selectGrid.appendChild(btn);
      }

      // 選んだ学年・教科に紐づくオリジナル問題のクイック起動・追加バー
      if (this.els.selectCustomSection && this.editor) {
        const curG = this.state.selection.grade;
        const curS = this.state.selection.subject;
        const matched = this.editor.getSetsByScope
          ? this.editor.getSetsByScope(curG, curS)
          : [];

        this.els.selectCustomSection.classList.remove('hidden');
        this.els.selectCustomSection.innerHTML = '';

        const heading = document.createElement('div');
        heading.className = 'select-custom-head';
        heading.textContent = `📝 ${gLabel}・${sLabel} のオリジナル問題`;
        this.els.selectCustomSection.appendChild(heading);

        const row = document.createElement('div');
        row.className = 'select-custom-row';

        for (const cs of matched) {
          const playBtn = document.createElement('button');
          playBtn.type = 'button';
          playBtn.className = 'btn-secondary btn-sm';
          playBtn.textContent = `▶ ${cs.title || '無題'}（${cs.questions.length}問）`;
          playBtn.addEventListener('click', () => {
            this._pendingCustomSet = { set: cs, _fromStep3: true };
            this.renderSelectStep(4);
          });
          row.appendChild(playBtn);
        }

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn-ghost btn-sm';
        addBtn.textContent = `＋ ${gLabel}・${sLabel}にオリジナル問題を追加・修正`;
        addBtn.addEventListener('click', () => {
          if (this.callbacks.onOpenEditor) this.callbacks.onOpenEditor(curG, curS);
        });
        row.appendChild(addBtn);

        this.els.selectCustomSection.appendChild(row);
      }
    } else if (step === 4) {
      const pending = this._pendingCustomSet;
      this.els.selectStepTitle.textContent = pending
        ? `ステージをえらぼう（${pending.set.title || 'オリジナル問題'}）`
        : `4. ステージをえらぼう（${gLabel}・${sLabel}・レベル${this.state.selection.level}）`;
      this.els.selectGrid.dataset.cols = 'stages';
      this.els.selectLevelGuide.classList.remove('hidden');

      const curStageId = this.state.selection.stageId || 'lava_cave';
      const curInfo = getStageInfo(curStageId);
      this.els.selectLevelGuide.textContent = `${curInfo.icon} ${curInfo.name}：${curInfo.desc}`;

      const launchWithStage = (stageId) => {
        this.state.selection.stageId = stageId;
        this.state.saveSettings();
        if (pending && this.callbacks.onPlayCustomSet) {
          const chosenSet = pending.set;
          this._pendingCustomSet = null;
          this.callbacks.onPlayCustomSet(chosenSet);
        } else if (this.callbacks.onFinishSelection) {
          this.callbacks.onFinishSelection();
        }
      };

      const previewStage = (el, info) => {
        this.els.selectGrid
          .querySelectorAll('.btn-select-tile.is-current-choice')
          .forEach((b) => b.classList.remove('is-current-choice'));
        if (el) el.classList.add('is-current-choice');
        this.els.selectLevelGuide.textContent = `${info.icon} ${info.name}：${info.desc}`;
        if (this.callbacks.onPreviewStage) {
          this.callbacks.onPreviewStage(info.id);
        }
      };

      SELECTABLE_STAGES.forEach((st, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-select-tile btn-stage-tile';
        btn.style.setProperty('--stage-accent', st.accent);
        if (curStageId === st.id) btn.classList.add('is-current-choice');
        btn.innerHTML = `
          <span class="stage-tile-num">${idx + 1}</span>
          <span class="stage-tile-icon">${st.icon}</span>
          <span class="stage-tile-name">${st.name}</span>
        `;
        btn.addEventListener('focus', () => previewStage(btn, st));
        btn.addEventListener('mouseenter', () => previewStage(btn, st));
        btn.addEventListener('click', () => launchWithStage(st.id));
        this.els.selectGrid.appendChild(btn);
      });

      // 「おまかせ冒険ツアー」も選べるように下部へ配置
      if (this.els.selectCustomSection) {
        const tourInfo = getStageInfo('tour');
        this.els.selectCustomSection.classList.remove('hidden');
        this.els.selectCustomSection.innerHTML = '';

        const row = document.createElement('div');
        row.className = 'select-tour-row';

        const tourBtn = document.createElement('button');
        tourBtn.type = 'button';
        tourBtn.className = 'btn-secondary select-tour-btn';
        if (curStageId === 'tour') tourBtn.classList.add('is-current-choice');
        tourBtn.textContent = '🎲 おまかせ冒険ツアー（問題ごとにいろんなステージへワープ！）';
        tourBtn.addEventListener('focus', () => previewStage(null, tourInfo));
        tourBtn.addEventListener('mouseenter', () => previewStage(null, tourInfo));
        tourBtn.addEventListener('click', () => launchWithStage('tour'));
        row.appendChild(tourBtn);

        this.els.selectCustomSection.appendChild(row);
      }
    }

    const preferred =
      this.els.selectGrid.querySelector('.btn-select-tile.is-current-choice:not(:disabled)') ||
      this.els.selectGrid.querySelector('.btn-select-tile:not(:disabled)');
    if (preferred) preferred.focus();
  }

  handleGridArrowNavigation(dir) {
    if (this.isSettingsOpen()) return false;
    let container = null;
    let cols = 1;

    if (!this.els.selectScreen.classList.contains('hidden')) {
      container = this.els.selectGrid;
      cols = this.selectStep === 3 || this.selectStep === 4 ? 5 : this.selectStep === 1 ? 4 : 2;
    } else if (!this.els.titleScreen.classList.contains('hidden')) {
      container = this.els.titleScreen.querySelector('.title-card');
      cols = 2;
    } else if (!this.els.summaryScreen.classList.contains('hidden')) {
      container = this.els.summaryScreen.querySelector('.summary-actions');
      cols = 4;
    }

    if (!container) return false;

    const buttons = Array.from(container.querySelectorAll('button:not(:disabled)')).filter(
      (b) => !b.classList.contains('hidden') && b.id !== 'btn-select-back'
    );
    if (buttons.length === 0) return false;

    const activeIdx = buttons.indexOf(document.activeElement);
    if (activeIdx === -1) {
      buttons[0].focus();
      return true;
    }

    let nextIdx = activeIdx;
    if (dir === 'left') nextIdx = (activeIdx - 1 + buttons.length) % buttons.length;
    else if (dir === 'right') nextIdx = (activeIdx + 1) % buttons.length;
    else if (dir === 'up') nextIdx = (activeIdx - cols + buttons.length) % buttons.length;
    else if (dir === 'down') nextIdx = (activeIdx + cols) % buttons.length;

    buttons[nextIdx].focus();
    return true;
  }

  // =========================================================================
  // ?debug=questions 問題数一覧表
  // =========================================================================
  showDebugQuestionsTable(rows) {
    this.els.titleScreen.classList.add('hidden');
    this.els.selectScreen.classList.add('hidden');
    this.els.hud.classList.add('hidden');
    this.els.summaryScreen.classList.add('hidden');
    this.els.debugQScreen.classList.remove('hidden');

    let html = '<table class="dq-table"><thead><tr><th>学年</th><th>教科</th>';
    for (let lv = 1; lv <= 10; lv++) html += `<th>Lv${lv}</th>`;
    html += '<th>合計 (ok / check)</th></tr></thead><tbody>';

    for (const r of rows) {
      const gName = GRADE_LABELS[r.grade] || r.grade;
      const sName = SUBJECT_LABELS[r.subject] || r.subject;
      html += `<tr><td><strong>${gName}</strong></td><td>${sName}</td>`;
      for (let i = 0; i < 10; i++) {
        const cell = r.levels[i];
        if (r.isAuto) {
          html += '<td class="dq-cell-auto">自動</td>';
        } else if (cell.ok === 0 && cell.check === 0) {
          html += '<td class="dq-cell-zero">-</td>';
        } else {
          html += `<td>${cell.ok}${cell.check > 0 ? `<span class="dq-check">(chk:${cell.check})</span>` : ''}</td>`;
        }
      }
      if (r.isAuto) {
        html += '<td class="dq-cell-auto">自動生成</td>';
      } else {
        html += `<td><strong>${r.totalOk}</strong> / ${r.totalCheck}</td>`;
      }
      html += '</tr>';
    }

    html += '</tbody></table>';
    this.els.debugQTableWrap.innerHTML = html;
  }

  // =========================================================================
  // プレイ中HUD・出題・教室プロンプト・解説カード・結果画面
  // =========================================================================
  showPlayHUD() {
    this.syncDisplayModeClass();
    this.els.titleScreen.classList.add('hidden');
    this.els.selectScreen.classList.add('hidden');
    this.els.debugQScreen.classList.add('hidden');
    this.els.summaryScreen.classList.add('hidden');
    this.els.explainOverlay.classList.add('hidden');
    this.els.pauseOverlay.classList.add('hidden');
    this.els.hud.classList.remove('hidden');
    this.els.hudMetaBadge.textContent = this.state.getSelectionLabel();
    this.updateProgressDots();
  }

  setStageName(nameText) {
    if (!this.els.hudStageBadge) return;
    this.els.hudStageBadge.textContent = nameText;
  }

  updateProgressDots() {
    const total = this.state.session.questions.length;
    const curr = this.state.session.currentIndex;
    const results = this.state.session.results;
    let html = '';
    for (let i = 0; i < total; i++) {
      let cls = 'p-dot';
      if (i < results.length) {
        cls += results[i].isCorrect ? ' is-correct' : ' is-wrong';
      } else if (i === curr) {
        cls += ' is-current';
      }
      html += `<span class="${cls}">${i + 1}</span>`;
    }
    this.els.hudProgressDots.innerHTML = html;
  }

  showQuiz(question, qIndex, totalCount, leftText, rightText, { readingSpeech = false } = {}) {
    const showRuby = this.state.settings.showRuby;
    const isClassroom = this.state.settings.displayMode === 'classroom';

    this.els.quizNumberLabel.textContent = `だい ${qIndex + 1} もん / ${totalCount}`;
    this.els.quizUnitBadge.textContent = question.unit || '';
    this.els.quizUnitBadge.classList.toggle('hidden', !question.unit);
    this.els.quizQuestionText.innerHTML = formatRichHTML(question.q, showRuby);

    if (question.diagram && this.els.quizDiagramCanvas) {
      this.els.quizDiagramWrap.classList.remove('hidden');
      renderMathDiagram(this.els.quizDiagramCanvas, question.diagram);
    } else if (this.els.quizDiagramWrap) {
      this.els.quizDiagramWrap.classList.add('hidden');
    }

    if (readingSpeech) {
      this.els.classroomMovePrompt.textContent = '🔊 問題を読み上げています…';
      this.els.classroomMovePrompt.classList.remove('hidden');
    } else if (isClassroom) {
      this.els.classroomMovePrompt.textContent = '🏃 正しいと思う方に移動しよう！';
      this.els.classroomMovePrompt.classList.remove('hidden');
    } else {
      this.els.classroomMovePrompt.classList.add('hidden');
    }

    this.els.choiceLeftText.innerHTML = formatRichHTML(leftText, showRuby);
    this.els.choiceRightText.innerHTML = formatRichHTML(rightText, showRuby);

    this.els.btnChooseLeft.disabled = false;
    this.els.btnChooseRight.disabled = false;
    this.els.btnChooseLeft.classList.remove('is-selected', 'is-dimmed');
    this.els.btnChooseRight.classList.remove('is-selected', 'is-dimmed');

    this.els.quizPanel.classList.remove('hidden');
    this.els.choicePad.classList.remove('hidden');
  }

  setClassroomPromptText(text, visible = true) {
    if (!this.els.classroomMovePrompt) return;
    if (text) this.els.classroomMovePrompt.textContent = text;
    this.els.classroomMovePrompt.classList.toggle('hidden', !visible);
  }

  lockChoice(chosenSide) {
    this.els.btnChooseLeft.disabled = true;
    this.els.btnChooseRight.disabled = true;
    this.setClassroomPromptText('', false);
    if (chosenSide === 'left') {
      this.els.btnChooseLeft.classList.add('is-selected');
      this.els.btnChooseRight.classList.add('is-dimmed');
    } else if (chosenSide === 'right') {
      this.els.btnChooseRight.classList.add('is-selected');
      this.els.btnChooseLeft.classList.add('is-dimmed');
    } else {
      this.els.btnChooseLeft.classList.add('is-dimmed');
      this.els.btnChooseRight.classList.add('is-dimmed');
    }
  }

  /**
   * 毎問のあとに表示する解説カード
   */
  showExplainCard(resultEntry, { isLastQuestion = false } = {}) {
    this.hideQuiz();
    this.hideBanner();

    const showRuby = this.state.settings.showRuby;
    const isPractice = this.state.settings.ruleMode === 'practice';
    const q = resultEntry.question;
    this._currentExplainQuestion = q;

    this.els.explainCard.dataset.result = resultEntry.isCorrect ? 'correct' : 'wrong';
    if (resultEntry.isCorrect) {
      this.els.explainResultBadge.textContent = '⭕ 正解！';
    } else if (resultEntry.timeUp) {
      this.els.explainResultBadge.textContent = '⏰ 時間切れ！';
    } else {
      this.els.explainResultBadge.textContent = '❌ ざんねん…！';
    }

    this.els.explainCorrectText.innerHTML = formatRichHTML(q.correct, showRuby);
    this.els.explainBodyText.innerHTML = q.explain
      ? formatRichHTML(q.explain, showRuby)
      : '正しい答えをたしかめて，つぎへ進もう！';

    // 内蔵問題（算数自動生成・先生の問題以外）は非表示ボタンを出す
    const canHide = q.subject !== 'sansu' && q.subject !== 'custom' && Boolean(q.id);
    this.els.btnExplainHideQ.classList.toggle('hidden', !canHide);
    if (canHide) {
      const already = this.state.hiddenQuestionIds.includes(q.id);
      this.els.btnExplainHideQ.disabled = already;
      this.els.btnExplainHideQ.textContent = already
        ? '✓ 非表示にしました'
        : '🙈 この問題を非表示にする';
    }

    if (resultEntry.isCorrect) {
      this.els.btnExplainNext.textContent = isLastQuestion
        ? '宝の部屋へ進む ▶（Enter）'
        : 'つぎの問題へ ▶（Enter）';
    } else if (isPractice) {
      this.els.btnExplainNext.textContent = isLastQuestion
        ? '✨ 正しいレールから宝の部屋へ！ ▶'
        : '✨ 正しいレールから復活してつぎへ！ ▶';
    } else {
      this.els.btnExplainNext.textContent = '結果を見る ▶（Enter）';
    }

    this.els.explainOverlay.classList.remove('hidden');
    this.els.btnExplainNext.focus();
  }

  hideExplainCard() {
    this.els.explainOverlay.classList.add('hidden');
  }

  updateMuteButton(muted) {
    if (!this.els.btnMute) return;
    this.els.btnMute.textContent = muted ? '🔇 音OFF' : '🔊 音ON';
  }

  updateSpeechControls(enabled, rate = 1.0) {
    const rateInfo =
      SPEECH_RATES.find((r) => Math.abs(r.value - Number(rate)) < 0.01) || SPEECH_RATES[2];
    if (this.els.btnHudSpeech) {
      this.els.btnHudSpeech.textContent = enabled ? '🗣️ 読上ON' : '🗣️ 読上OFF';
      this.els.btnHudSpeech.classList.toggle('is-active', Boolean(enabled));
    }
    if (this.els.btnHudSpeechRate) {
      this.els.btnHudSpeechRate.textContent = `⏩ ${rateInfo.short}`;
      this.els.btnHudSpeechRate.title = `読み上げスピード：${rateInfo.label}（クリックで変更）`;
      this.els.btnHudSpeechRate.classList.toggle('is-dimmed', !enabled);
    }
  }

  updateBgmButton(trackId) {
    if (!this.els.btnHudBgm) return;
    const info = getBgmTrackInfo(trackId);
    this.els.btnHudBgm.textContent = `🎵 ${info.short}`;
    this.els.btnHudBgm.title = `BGM：${info.name}（クリックで次の曲へ）`;
  }

  setBgmPreviewState(isPlaying) {
    if (!this.els.btnSetBgmPreview) return;
    this.els.btnSetBgmPreview.textContent = isPlaying ? '⏹ 停止' : '▶ 試聴';
  }

  updateTimer(remainingSec, totalSec) {
    if (!Number.isFinite(totalSec)) {
      this.els.timerBarWrap.classList.add('hidden');
      return;
    }
    this.els.timerBarWrap.classList.remove('hidden');
    const ratio = Math.max(0, Math.min(1, remainingSec / Math.max(0.1, totalSec)));
    const urgent = remainingSec <= 3.0;
    this.els.timerBarFill.style.transform = `scaleX(${ratio.toFixed(4)})`;
    this.els.timerBarFill.classList.toggle('is-urgent', urgent);
    this.els.timerSecText.classList.toggle('is-urgent', urgent);
    this.els.timerSecText.textContent = `${Math.ceil(Math.max(0, remainingSec))}秒`;
  }

  hideQuiz() {
    this.els.quizPanel.classList.add('hidden');
    this.els.choicePad.classList.add('hidden');
  }

  showBanner(mainText, subText = '', variant = 'info') {
    this.els.bannerMain.textContent = mainText;
    this.els.bannerSub.textContent = subText;
    this.els.bannerSub.classList.toggle('hidden', !subText);
    this.els.bannerOverlay.dataset.variant = variant;
    this.els.bannerOverlay.classList.remove('hidden');
  }

  hideBanner() {
    this.els.bannerOverlay.classList.add('hidden');
  }

  setPaused(paused) {
    this.els.pauseOverlay.classList.toggle('hidden', !paused);
    if (paused) {
      this.els.btnPauseResume.focus();
    }
  }

  showSummary({ cleared }) {
    this.hideQuiz();
    this.hideBanner();
    this.hideExplainCard();
    this.els.hud.classList.add('hidden');

    const showRuby = this.state.settings.showRuby;
    const isPractice = this.state.settings.ruleMode === 'practice';
    const results = this.state.session.results;
    const total = this.state.session.questions.length;
    const correctCount = results.filter((r) => r.isCorrect).length;
    const allCorrect = correctCount === total && total > 0;

    if (allCorrect) {
      this.state.awardMedal(
        this.state.selection.grade,
        this.state.selection.subject,
        this.state.selection.level
      );
    }

    this.els.summaryHeaderTitle.textContent = allCorrect
      ? '🏅 全問正解クリア！メダルゲット！'
      : cleared && isPractice
        ? '🌱 練習モード完走！ゴールとうちゃく！'
        : '💥 GAME OVER';
    this.els.summaryScreen.dataset.outcome = cleared ? 'clear' : 'gameover';
    this.els.summaryMeta.textContent = this.state.getSelectionLabel();
    this.els.summaryScore.textContent = `${total}問中 ${correctCount}問 正解！`;

    if (allCorrect) {
      this.els.summaryEncourage.textContent = 'すばらしい！すべての分かれ道を突破しました！';
    } else if (cleared && isPractice) {
      this.els.summaryEncourage.textContent =
        '最後まで走りきったね！まちがえた問題をたしかめて，次は全問正解をめざそう！';
    } else if (correctCount === 0) {
      this.els.summaryEncourage.textContent =
        'ドンマイ！解説を読んで，もう一回1問目から突破しよう！';
    } else if (correctCount === total - 1) {
      this.els.summaryEncourage.textContent =
        'あと1問だったね！おしい！次はきっと宝の部屋へ行けるよ！';
    } else {
      const msg = ENCOURAGE_MESSAGES[correctCount % ENCOURAGE_MESSAGES.length];
      this.els.summaryEncourage.textContent = msg;
    }

    const canNextLevel =
      allCorrect &&
      this.state.selection.subject !== 'custom' &&
      this.state.selection.level < 10;
    if (canNextLevel) {
      this.els.btnSummaryNextLevel.textContent = `次のレベルへ（レベル${this.state.selection.level + 1}）`;
      this.els.btnSummaryNextLevel.classList.remove('hidden');
    } else {
      this.els.btnSummaryNextLevel.classList.add('hidden');
    }

    let listHtml = '';
    results.forEach((r, idx) => {
      const mark = r.isCorrect ? '⭕' : '❌';
      const cls = r.isCorrect ? 'sum-item is-correct' : 'sum-item is-wrong';
      const qHtml = formatRichHTML(r.question.q, showRuby);
      const ansHtml = formatRichHTML(r.question.correct, showRuby);
      const expHtml = r.question.explain ? formatRichHTML(r.question.explain, showRuby) : '';
      const timeUpNote = r.timeUp ? ' <span class="sum-tag-timeup">時間切れ</span>' : '';
      const canHide =
        r.question.subject !== 'sansu' &&
        r.question.subject !== 'custom' &&
        Boolean(r.question.id);

      listHtml += `
        <li class="${cls}">
          <div class="sum-item-head">
            <span class="sum-mark">${mark}</span>
            <span class="sum-qnum">第${idx + 1}問${timeUpNote}</span>
            <span class="sum-qtext">${qHtml}</span>
            ${
              canHide
                ? `<button type="button" class="btn-hide-q btn-sm sum-hide-btn" data-qid="${r.question.id}">🙈 非表示</button>`
                : ''
            }
          </div>
          <div class="sum-item-ans">正しい答え：<strong>${ansHtml}</strong></div>
          ${expHtml ? `<div class="sum-item-exp">${expHtml}</div>` : ''}
        </li>
      `;
    });

    this.els.summaryList.innerHTML = listHtml;
    this.els.summaryList.querySelectorAll('.sum-hide-btn').forEach((btn) => {
      const qid = btn.dataset.qid;
      if (this.state.hiddenQuestionIds.includes(qid)) {
        btn.disabled = true;
        btn.textContent = '✓ 非表示済';
      }
      btn.addEventListener('click', () => {
        this.state.hideQuestion(qid);
        btn.disabled = true;
        btn.textContent = '✓ 非表示済';
      });
    });

    this.els.summaryScreen.classList.remove('hidden');
    if (canNextLevel) {
      this.els.btnSummaryNextLevel.focus();
    } else {
      this.els.btnSummaryRetry.focus();
    }
  }

  updateDebugInfo({ fps, drawCalls, triangles, phase, speed, segCount }) {
    if (this.els.debugPanel.classList.contains('hidden')) return;
    this.els.debugPanel.textContent =
      `FPS: ${fps} | DrawCalls: ${drawCalls} | Tris: ${triangles} | Phase: ${phase} | Speed: ${speed.toFixed(1)}m/s | Segs: ${segCount}`;
  }

  setDebugVisible(visible) {
    this.els.debugPanel.classList.toggle('hidden', !visible);
  }
}
