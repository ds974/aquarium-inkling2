/**
 * Interface utilisateur : panneau de contrôle (pause, vitesse, nombre de
 * poissons, réinitialisation caméra, FPS) + bannière subjective + indice bas.
 * Le rendu DOM est construit ici ; l'état reste dans main.js.
 *
 * @param {HTMLElement} root Conteneur DOM (#ui)
 * @param {object} callbacks { onPause, onSpeedChange, onFishCountChange, onResetCamera, onFpsToggle }
 */
export function createUI(root, callbacks = {}) {
  root.innerHTML = `
    <div class="ui-panel">
      <div class="ui-header">
        <h1>Aquarium</h1>
        <p class="ui-subtitle">Récif tropical interactif</p>
      </div>
      <div class="ui-row">
        <button id="ui-pause" class="ui-btn" type="button" aria-pressed="false">⏸ Pause</button>
        <div class="ui-control">
          <label for="ui-speed-range">Vitesse <span id="ui-speed-value">1.0×</span></label>
          <input id="ui-speed-range" type="range" min="0.25" max="2.5" step="0.25" value="1" />
        </div>
      </div>
      <div class="ui-row">
        <div class="ui-control">
          <label for="ui-count-range">Poissons <span id="ui-count-value">18</span></label>
          <input id="ui-count-range" type="range" min="5" max="30" step="1" value="18" />
        </div>
        <button id="ui-reset" class="ui-btn" type="button">⟲ Caméra</button>
        <button id="ui-fps" class="ui-btn ui-btn-toggle" type="button" aria-pressed="false">FPS</button>
      </div>
    </div>
    <div id="ui-banner" class="ui-banner hidden"></div>
    <div class="ui-hint">Glisser pour orbiter · Molette pour zoomer · Cliquez un poisson pour entrer · Échap pour sortir</div>
    <div id="ui-fps-badge" class="ui-fps hidden"></div>
  `;

  const $ = (id) => root.querySelector('#' + id);
  const pauseBtn = $('ui-pause');
  const speedRange = $('ui-speed-range');
  const speedValue = $('ui-speed-value');
  const countRange = $('ui-count-range');
  const countValue = $('ui-count-value');
  const resetBtn = $('ui-reset');
  const fpsBtn = $('ui-fps');
  const banner = $('ui-banner');
  const fpsBadge = $('ui-fps-badge');

  let paused = false;
  let fpsVisible = false;

  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? '▶ Lecture' : '⏸ Pause';
    pauseBtn.setAttribute('aria-pressed', String(paused));
    if (callbacks.onPause) callbacks.onPause(paused);
  });

  speedRange.addEventListener('input', () => {
    const v = parseFloat(speedRange.value);
    speedValue.textContent = v.toFixed(2).replace(/\.?0+$/, '') + '×';
    if (callbacks.onSpeedChange) callbacks.onSpeedChange(v);
  });

  countRange.addEventListener('input', () => {
    const v = parseInt(countRange.value, 10);
    countValue.textContent = String(v);
    if (callbacks.onFishCountChange) callbacks.onFishCountChange(v);
  });

  resetBtn.addEventListener('click', () => {
    if (callbacks.onResetCamera) callbacks.onResetCamera();
  });

  fpsBtn.addEventListener('click', () => {
    fpsVisible = !fpsVisible;
    fpsBtn.setAttribute('aria-pressed', String(fpsVisible));
    fpsBadge.classList.toggle('hidden', !fpsVisible);
    if (callbacks.onFpsToggle) callbacks.onFpsToggle(fpsVisible);
  });

  return {
    /** Synchronise le panneau (p. ex. après réinitialisation). */
    setPaused(v) {
      paused = v;
      pauseBtn.textContent = v ? '▶ Lecture' : '⏸ Pause';
      pauseBtn.setAttribute('aria-pressed', String(v));
    },
    setSpeed(v) {
      speedRange.value = String(v);
      speedValue.textContent = v.toFixed(2).replace(/\.?0+$/, '') + '×';
    },
    setFishCount(n) {
      countRange.value = String(n);
      countValue.textContent = String(n);
    },
    setSubjective(fishName) {
      if (fishName) {
        banner.textContent = `👁 ${fishName} — déplacez le pointeur pour regarder · cliquez l'eau vide ou Échap pour sortir`;
        banner.classList.remove('hidden');
      } else {
        banner.classList.add('hidden');
      }
    },
    setFps(fps) {
      fpsBadge.textContent = `${fps} FPS`;
    },
    dispose() {
      root.innerHTML = '';
    },
  };
}
