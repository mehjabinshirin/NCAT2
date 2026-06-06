const SCIENTIFIC_TASK = {
  trials: [],
  index: 0,
  current: null,
  currentTimes: {},
  ratingOnsetPerf: null,
  ratingOnset: null,
  active: false,
  paused: false,
  timeoutIds: [],

  timings() {
    return STATE.version === 'demo' ? CONFIG.DEMO_TIMINGS : CONFIG.RESEARCH_TIMINGS;
  },

  init(version) {
    this.clearTimeouts();
    STATE.version = ['full','short','demo'].includes(version) ? version : 'demo';
    const ids = STATE.version === 'full' ? TRIAL_SEQUENCES.generateFullVersion() : TRIAL_SEQUENCES.SHORT_VERSION;
    this.trials = TRIAL_SEQUENCES.randomizeTrials(ids).map((id, i) => {
      const base = SCIENTIFIC_STIMULI.getStimulusById(id);
      if (!base) throw new Error('Missing scientific stimulus: ' + id);
      return { ...SCIENTIFIC_STIMULI.enrichStimulus(base), trialNumber: i + 1 };
    });
    this.index = 0;
    this.current = null;
    this.active = true;
    this.paused = false;
    STATE.pageState.scientificBreakDone = false;
    STATE.logEvent(CONFIG.EVENT_TYPES.RESPONSE, { task_name: CONFIG.TASKS.SCIENTIFIC, event: 'task_initialized', test_version: STATE.version, total_trials: this.trials.length });
    STORAGE.autoSave();
  },

  startFullscreen() {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen && !document.fullscreenElement) {
        const result = el.requestFullscreen();
        if (result && typeof result.catch === 'function') {
          result.catch(error => {
            console.warn('Fullscreen unavailable:', error);
            STATE.logEvent(CONFIG.EVENT_TYPES.RESPONSE, { task_name: CONFIG.TASKS.SCIENTIFIC, event: 'fullscreen_unavailable', error: String(error) });
          });
        }
      }
    } catch (error) {
      console.warn('Fullscreen request failed:', error);
      STATE.logEvent(CONFIG.EVENT_TYPES.RESPONSE, { task_name: CONFIG.TASKS.SCIENTIFIC, event: 'fullscreen_unavailable', error: String(error) });
    }
  },

  exitFullscreenSafe() {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        const result = document.exitFullscreen();
        if (result && typeof result.catch === 'function') result.catch(() => {});
      }
    } catch (e) {}
  },

  clearTimeouts() {
    this.timeoutIds.forEach(id => clearTimeout(id));
    this.timeoutIds = [];
  },

  delay(ms) {
    return new Promise(resolve => {
      const id = setTimeout(resolve, ms);
      this.timeoutIds.push(id);
    });
  },

  renderFullScreen(color) {
    const main = document.getElementById('mainContent');
    main.innerHTML = `<div class="fullscreen-passive" style="background:${color};" aria-label="colour stimulus"></div>`;
  },

  async runTrial() {
    if (!this.active) return;
    this.clearTimeouts();
    if (this.index >= this.trials.length) return this.completeTask();
    if (STATE.version === 'full' && this.index === 8 && !STATE.pageState.scientificBreakDone) return this.showBreak();

    this.current = this.trials[this.index];
    const t = this.timings();
    this.currentTimes = { baseline_onset_time: new Date().toISOString() };
    this.renderFullScreen('#919191');
    await this.delay(t.baseline);
    if (!this.active || this.paused) return;

    this.currentTimes.stimulus_onset_time = new Date().toISOString();
    this.renderFullScreen(this.current.hex);
    await this.delay(t.exposure);
    if (!this.active || this.paused) return;

    this.currentTimes.stimulus_offset_time = new Date().toISOString();
    this.showRating();
  },

  showBreak() {
    this.clearTimeouts();
    STATE.pageState.scientificBreakDone = true;
    const t = this.timings();
    const seconds = Math.max(1, Math.ceil(t.break / 1000));
    document.getElementById('mainContent').innerHTML = `<section class="break-screen"><h2>Mandatory Break</h2><p>Please rest before continuing.</p><div class="break-timer" id="breakTimer">${seconds}</div><div class="button-container"><button type="button" class="btn-success" onclick="SCIENTIFIC_TASK.runTrial()">Continue Now</button><button type="button" class="btn-danger" onclick="NAVIGATION.stopTest()">Stop Test</button></div></section>`;
    let rem = seconds;
    const int = setInterval(() => {
      rem--;
      const el = document.getElementById('breakTimer');
      if (el) el.textContent = Math.max(0, rem);
      if (rem <= 0) { clearInterval(int); if (this.active) this.runTrial(); }
    }, 1000);
    this.timeoutIds.push(int);
  },

  showRating() {
    this.ratingOnset = new Date().toISOString();
    this.ratingOnsetPerf = performance.now();
    const s = this.current;
    document.getElementById('mainContent').innerHTML = `
      <div class="rating-screen" style="background:${s.hex};">
        <div class="rating-panel">
          <h3>Trial ${this.index + 1} of ${this.trials.length}</h3>
          <div class="form-group"><label for="valence">How does this colour feel?</label><select id="valence"><option value="">Select</option><option>Unpleasant</option><option>Neutral</option><option>Pleasant</option></select></div>
          <div class="form-group"><label for="arousal">Calm or active?</label><select id="arousal"><option value="">Select</option><option>Calm</option><option>Neutral</option><option>Active</option></select></div>
          <div class="form-group"><label for="emotion">Closest emotional family</label><select id="emotion" onchange="document.getElementById('emotionOtherWrap').style.display=this.value==='Other'?'block':'none'"><option value="">Select</option><option>Joy / Happy</option><option>Calm / Content</option><option>Excited / Interested</option><option>Love / Warmth</option><option>Sad</option><option>Angry</option><option>Fearful / Anxious</option><option>Disgusted</option><option>Surprised</option><option>Bored / Tired</option><option>No emotion</option><option>Other</option></select></div>
          <div id="emotionOtherWrap" class="form-group" style="display:none"><label for="emotionOther">Other emotion</label><input id="emotionOther" type="text"></div>
          <div class="form-group"><label for="intensity">Intensity</label><select id="intensity"><option value="">Select</option><option value="0">0 No feeling</option><option value="1">1 Mild</option><option value="2">2 Moderate</option><option value="3">3 Strong</option></select></div>
          <div class="button-container"><button type="button" class="btn-success" onclick="SCIENTIFIC_TASK.submitRating()">Submit Response</button><button type="button" class="btn-warning" onclick="SCIENTIFIC_TASK.skipTrial()">Skip Trial</button><button type="button" class="btn-secondary" onclick="SCIENTIFIC_TASK.pause()">Pause</button><button type="button" class="btn-danger" onclick="NAVIGATION.stopTest()">Stop Test</button></div>
        </div>
        <div class="stimulus-details">${s.id} | ${s.name}<br>LCh: ${s.L}, ${s.C}, ${s.h}<br>LAB: ${s.cielab.L.toFixed(1)}, ${s.cielab.a.toFixed(1)}, ${s.cielab.b.toFixed(1)}<br>HEX: ${s.hex} | ${s.gamutStatus}<div class="provisional-notice">Provisional until monitor calibration.</div></div>
      </div>`;
  },

  submitRating() {
    const valence = document.getElementById('valence').value;
    const arousal = document.getElementById('arousal').value;
    const emotion = document.getElementById('emotion').value;
    const intensity = document.getElementById('intensity').value;
    if (!valence || !arousal || !emotion || intensity === '') { alert('Please answer all questions, or use Skip Trial.'); return; }
    this.logTrial('completed', { valence_response: valence, arousal_response: arousal, emotion_response: emotion, emotion_other_text: document.getElementById('emotionOther').value, intensity_score: intensity });
    this.nextAfterWashout();
  },

  skipTrial() {
    const reason = NAVIGATION.askSkipReason();
    this.logTrial('skipped', { skip_status: 'skipped', skip_reason: reason });
    this.nextAfterWashout();
  },

  logTrial(status, extra = {}) {
    const s = this.current;
    const responseMs = this.ratingOnsetPerf ? Math.round(performance.now() - this.ratingOnsetPerf) : '';
    STATE.logEvent(status === 'skipped' ? CONFIG.EVENT_TYPES.SKIP : CONFIG.EVENT_TYPES.RESPONSE, {
      task_name: CONFIG.TASKS.SCIENTIFIC,
      trial_number: this.index + 1,
      stimulus_id: s.id,
      stimulus_name: s.name,
      cielab_L: s.cielab.L,
      cielab_a: s.cielab.a,
      cielab_b: s.cielab.b,
      cielch_L: s.L,
      cielch_C: s.C,
      cielch_h: s.h,
      rgb_r: s.rgb.r,
      rgb_g: s.rgb.g,
      rgb_b: s.rgb.b,
      hex_value: s.hex,
      gamut_status: s.gamutStatus,
      ...this.currentTimes,
      rating_onset_time: this.ratingOnset,
      response_time_ms: responseMs,
      trial_status: status,
      skip_status: status === 'skipped' ? 'skipped' : 'not_skipped',
      skip_reason: '',
      ...extra
    });
    STORAGE.autoSave();
  },

  async nextAfterWashout() {
    this.index++;
    this.renderFullScreen('#919191');
    await this.delay(this.timings().washout);
    if (this.active) this.runTrial();
  },

  pause() {
    this.paused = true;
    STATE.logEvent(CONFIG.EVENT_TYPES.PAUSE, { task_name: CONFIG.TASKS.SCIENTIFIC, trial_number: this.index + 1 });
    STORAGE.autoSave();
    alert('Task paused. Press OK to resume.');
    this.paused = false;
    this.showRating();
  },

  resume() { this.paused = false; this.runTrial(); },

  completeTask() {
    this.active = false;
    this.clearTimeouts();
    this.exitFullscreenSafe();
    STATE.logEvent(CONFIG.EVENT_TYPES.COMPLETE, { task_name: CONFIG.TASKS.SCIENTIFIC, total_trials: this.trials.length });
    STORAGE.autoSave();
    NAVIGATION.nextPage();
  }
};
