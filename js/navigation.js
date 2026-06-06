const NAVIGATION = {
  init() {
    try {
      if (STORAGE.hasUnfinishedSession()) {
        const confirmed = confirm('An unfinished session was found. Resume it?');
        if (confirmed) STORAGE.restoreSession(); else { STORAGE.clearSession(); STATE.resetSession(); }
      } else {
        STATE.resetSession();
      }
    } catch (e) {
      console.warn('Session recovery failed; starting new session.', e);
      STATE.resetSession();
    }
    this.render();
    this.updateSessionInfo();
  },

  render() {
    const mainContent = document.getElementById('mainContent');
    if (!mainContent) return;
    const currentPage = STATE.getCurrentPageName();
    let html = '';
    try {
      if (currentPage === 'setup') html = UI_CONTROLS.renderSetup();
      else if (currentPage === 'consent') html = UI_CONTROLS.renderConsent();
      else if (currentPage === 'aft') html = AFT_MODULE.render();
      else if (currentPage === 'practice') html = UI_CONTROLS.renderTaskPlaceholder('Practice Trial','This short page confirms that the participant understands the response format.');
      else if (currentPage === 'scientific-color') html = this.renderStartPage('Scientific Colour Task','This task presents full-screen colours and asks short emotion ratings.','NAVIGATION.startScientificTask()', 'Enter Fullscreen & Begin');
      else if (currentPage === 'face-color') html = this.renderStartPage('Face-to-Colour Association','Select the colour that best matches each grayscale emotional face.','NAVIGATION.startFaceToColourTask()', 'Begin Face-to-Colour Task');
      else if (currentPage === 'color-face') html = this.renderStartPage('Colour-to-Face Association','Select the face that best matches each displayed colour.','NAVIGATION.startColourToFaceTask()', 'Begin Colour-to-Face Task');
      else if (currentPage === 'memory') html = this.renderStartPage('Indian Chromatic Memory Task','Answer familiarity, memory, and feeling questions for cultural colours.','NAVIGATION.startIndianMemoryTask()', 'Begin Indian Memory Task');
      else if (currentPage === 'summary') html = UI_CONTROLS.renderSummary();
      else html = '<section class="task-page"><h2>Unknown page</h2><button onclick="NAVIGATION.goToPage(0)">Return to Setup</button></section>';
      mainContent.innerHTML = html;
      STATE.logEvent(CONFIG.EVENT_TYPES.PAGE_ENTER, { page_name: currentPage });
    } catch (e) {
      console.error('Render failed:', e);
      mainContent.innerHTML = `<section class="task-page"><h2>Application Error</h2><p>${String(e)}</p><button onclick="NAVIGATION.goToPage(8)">Go to Summary</button></section>`;
    }
    this.updateSessionInfo();
    STORAGE.autoSave();
  },

  renderStartPage(title, desc, action, beginLabel='Begin') {
    return `<section class="scientific-page"><h2>${title}</h2><p>${desc}</p><div class="alert alert-info"><p>Use Demo Mode for technical testing. Participant responses stay local in this browser.</p></div><div class="button-container"><button type="button" class="btn-success" onclick="${action}">${beginLabel}</button><button type="button" class="btn-warning" onclick="NAVIGATION.skipToNextPage()">Skip Task</button><button type="button" class="btn-secondary" onclick="NAVIGATION.previousPage()">Back</button><button type="button" class="btn-secondary" onclick="NAVIGATION.pause()">Pause</button><button type="button" class="btn-danger" onclick="NAVIGATION.stopTest()">Stop Test</button></div></section>`;
  },

  askSkipReason() {
    const reason = prompt('Reason for skip?\n' + CONFIG.SKIP_REASONS.join(', '), 'participant fatigue');
    return reason || 'not_specified';
  },

  startScientificTask() {
    try {
      SCIENTIFIC_TASK.init(STATE.version);
      SCIENTIFIC_TASK.startFullscreen();
      setTimeout(() => SCIENTIFIC_TASK.runTrial(), 100);
    } catch (e) {
      console.error('Scientific task failed to start:', e);
      STATE.logEvent(CONFIG.EVENT_TYPES.RESPONSE, { task_name: CONFIG.TASKS.SCIENTIFIC, event: 'start_error', error: String(e) });
      alert('Scientific task could not start. Error: ' + String(e));
    }
  },
  startFaceToColourTask() { try { FACE_TO_COLOUR_TASK.init(); } catch(e) { console.error(e); alert('Face-to-colour task error: '+String(e)); } },
  startColourToFaceTask() { try { COLOUR_TO_FACE_TASK.init(); } catch(e) { console.error(e); alert('Colour-to-face task error: '+String(e)); } },
  startIndianMemoryTask() { try { INDIAN_MEMORY_TASK.init(); } catch(e) { console.error(e); alert('Indian memory task error: '+String(e)); } },

  skipToNextPage() { const p = STATE.getCurrentPageName(); STATE.logSkip(p, this.askSkipReason()); STORAGE.autoSave(); this.nextPage(); },
  nextPage() { STATE.nextPage(); this.render(); },
  previousPage() { if (STATE.previousPage()) this.render(); else alert('Cannot go back from this page.'); },
  goToPage(pageIndex) { if (STATE.goToPage(pageIndex)) this.render(); },
  pause() { STATE.isPaused = true; STATE.pausedAt = new Date().toISOString(); STATE.logEvent(CONFIG.EVENT_TYPES.PAUSE, { page_name: STATE.getCurrentPageName() }); STORAGE.autoSave(); alert('Session paused. Click OK to continue when ready.'); this.resume(); },
  resume() { STATE.isPaused = false; STATE.logEvent(CONFIG.EVENT_TYPES.RESUME, { page_name: STATE.getCurrentPageName() }); STORAGE.autoSave(); },
  stopTest() { if (confirm('Stop the test and go to summary?')) { STATE.logEvent(CONFIG.EVENT_TYPES.STOP, { page_name: STATE.getCurrentPageName(), reason:'user_stop' }); STORAGE.autoSave(); this.goToPage(8); } },
  startNewSession() { if (confirm('Clear this session and start new?')) { STORAGE.clearSession(); STATE.resetSession(); this.render(); } },
  updateSessionInfo() { const el=document.getElementById('sessionInfo'); if(el) el.textContent = `Session: ${STATE.sessionId ? STATE.sessionId.substring(0,12)+'...' : 'New'} | Participant: ${STATE.participantId || 'Not Set'} | Page: ${STATE.currentPageIndex+1}/${CONFIG.PAGES.length}`; }
};

document.addEventListener('DOMContentLoaded', () => { NAVIGATION.init(); setInterval(() => NAVIGATION.updateSessionInfo(), 5000); });
