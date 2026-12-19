'use strict';

const state = {
  tab: 'train',
  view: 'home',
  bootstrap: null,
  session: null,
  timer: {
    remaining: 20 * 60,
    running: false,
    handle: null,
  },
  persistChain: Promise.resolve(),
};

const els = {
  app: document.getElementById('app'),
  title: document.getElementById('screen-title'),
  pill: document.getElementById('db-pill'),
  toast: document.getElementById('toast'),
  tabs: [...document.querySelectorAll('.tab')],
};

function toast(message) {
  els.toast.hidden = false;
  els.toast.textContent = message;
  clearTimeout(toast.handle);
  toast.handle = setTimeout(() => {
    els.toast.hidden = true;
  }, 1800);
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(path, {
    ...options,
    headers,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

function formatMacro(value, suffix = '') {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return `${Math.round(Number(value) * 10) / 10}${suffix}`;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTimer(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function warmupSummary(warmup) {
  if (!warmup) return 'No warmup logged';
  const speed = warmup.speed ? ` @ ${warmup.speed} mph` : '';
  const done = warmup.done ? 'Done' : 'Skipped';
  return `${done} · ${warmup.activity} — ${warmup.minutes} min @ ${warmup.incline}% grade${speed}`;
}

function stopTimer() {
  if (state.timer.handle) {
    clearInterval(state.timer.handle);
    state.timer.handle = null;
  }
  state.timer.running = false;
}

function resetTimerFromSession() {
  stopTimer();
  const minutes = state.session?.warmup?.minutes || 20;
  state.timer.remaining = Math.round(minutes * 60);
}

function startTimer() {
  if (state.timer.running) return;
  state.timer.running = true;
  state.timer.handle = setInterval(() => {
    state.timer.remaining = Math.max(0, state.timer.remaining - 1);
    const node = document.getElementById('warmup-timer');
    if (node) node.textContent = formatTimer(state.timer.remaining);
    if (state.timer.remaining === 0) {
      stopTimer();
      toast('Warmup complete');
    }
  }, 1000);
}

function setTab(tab) {
  state.tab = tab;
  state.view = tab === 'train' ? (state.session ? 'session' : 'home') : tab;
  if (tab !== 'train') state.session = state.session;
  els.tabs.forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tab === tab);
  });
  render();
}

async function loadBootstrap() {
  state.bootstrap = await api('/api/bootstrap');
  els.pill.textContent = state.bootstrap.db === 'postgres' ? 'Postgres' : 'Local SQLite';
  const resumeId = sessionStorage.getItem('activeDayId');
  const resumeSession = (state.bootstrap.sessions || []).find((session) => session.dayId === resumeId);
  if (resumeSession) {
    state.session = resumeSession;
    state.tab = 'train';
    state.view = 'session';
    resetTimerFromSession();
  }
}

function currentDay() {
  return state.bootstrap?.days.find((day) => day.id === state.session?.dayId);
}

async function openDay(dayId) {
  const data = await api(`/api/session/${dayId}/start`, { method: 'POST', body: '{}' });
  state.bootstrap = data.bootstrap;
  state.session = data.session;
  sessionStorage.setItem('activeDayId', dayId);
  state.tab = 'train';
  state.view = 'session';
  resetTimerFromSession();
  els.tabs.forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tab === 'train');
  });
  render();
}

async function persistSession(partial) {
  if (!state.session) return;
  const dayId = state.session.dayId;
  state.persistChain = state.persistChain
    .catch(() => {})
    .then(() =>
      api(`/api/session/${dayId}`, {
        method: 'PATCH',
        body: JSON.stringify(partial),
      })
    );
  await state.persistChain;
}

function renderHome() {
  els.title.textContent = 'Train';
  const days = state.bootstrap.days;
  els.app.innerHTML = days
    .map((day) => {
      const preview = (day.variations[day.variation] || []).slice(0, 3).join(' · ');
      return `
        <button class="card day-card ${day.upNext ? 'is-next' : ''}" data-day="${day.id}" type="button">
          <div class="day-head">
            <div>
              <div class="day-title">${day.label}</div>
              <div class="muted">Variation ${day.variation}</div>
            </div>
            <span class="badge var">${day.variation}</span>
          </div>
          <div class="badge-row">
            ${day.upNext ? '<span class="badge next">Up next</span>' : ''}
            ${day.inProgress ? '<span class="badge live">In progress</span>' : ''}
          </div>
          <p class="exercise-preview">${preview}</p>
        </button>
      `;
    })
    .join('');

  els.app.querySelectorAll('[data-day]').forEach((button) => {
    button.addEventListener('click', () => openDay(button.dataset.day).catch(showError));
  });
}

function stepper(kind, exerciseIndex, setIndex, value, step) {
  const label = kind === 'weight' ? 'Weight' : 'Reps';
  return `
    <div class="stepper-block">
      <div class="stepper-label">${label}</div>
      <div class="stepper">
        <button type="button" data-step="${kind}" data-ex="${exerciseIndex}" data-set="${setIndex}" data-dir="-1">−</button>
        <input inputmode="decimal" data-input="${kind}" data-ex="${exerciseIndex}" data-set="${setIndex}" value="${value}" />
        <button type="button" data-step="${kind}" data-ex="${exerciseIndex}" data-set="${setIndex}" data-dir="1" data-inc="${step}">+</button>
      </div>
    </div>
  `;
}

function renderSession() {
  const session = state.session;
  const day = currentDay();
  els.title.textContent = session.dayLabel;
  const warmup = session.warmup;

  els.app.innerHTML = `
    <div class="session-hero">
      <button class="btn btn-secondary back-link" id="back-home" type="button">← All days</button>
      <div class="row">
        <div>
          <div class="muted">Variation ${session.variation}</div>
          <h2>${session.dayLabel}</h2>
        </div>
        ${day?.upNext ? '<span class="badge next">Up next</span>' : ''}
      </div>
      <button class="btn btn-secondary" id="mix-it-up" type="button">Mix it up</button>
    </div>

    <section class="card warmup-card">
      <div class="warmup-top">
        <div>
          <p class="eyebrow">Warmup Cardio</p>
          <h3>${warmup.activity} — ${warmup.minutes} min @ ${warmup.incline}% grade</h3>
        </div>
        <button class="btn ${warmup.done ? 'btn-primary' : 'btn-secondary'} warmup-done-btn" id="warmup-done" type="button">
          ${warmup.done ? 'Done' : 'Mark done'}
        </button>
      </div>
      <div class="timer" id="warmup-timer">${formatTimer(state.timer.remaining)}</div>
      <div class="timer-actions">
        <button class="btn btn-primary" id="timer-start" type="button">${state.timer.running ? 'Pause' : 'Start'}</button>
        <button class="btn btn-secondary" id="timer-pause" type="button">Pause</button>
        <button class="btn btn-secondary" id="timer-reset" type="button">Reset</button>
      </div>
      <div class="field-grid" style="margin-top:12px;">
        <div class="field">
          <label for="warmup-minutes">Minutes</label>
          <input id="warmup-minutes" inputmode="numeric" value="${warmup.minutes}" />
        </div>
        <div class="field">
          <label for="warmup-incline">Incline %</label>
          <input id="warmup-incline" inputmode="decimal" value="${warmup.incline}" />
        </div>
        <div class="field">
          <label for="warmup-speed">Speed mph</label>
          <input id="warmup-speed" inputmode="decimal" placeholder="opt" value="${warmup.speed ?? ''}" />
        </div>
      </div>
    </section>

    ${session.exercises
      .map(
        (exercise, exerciseIndex) => `
        <article class="card exercise-card">
          <div class="exercise-head">
            <div>
              <div class="muted">Exercise ${exerciseIndex + 1}</div>
              <div class="exercise-name">${exercise.name}</div>
            </div>
            <button class="swap-btn" data-swap="${exerciseIndex}" type="button">Swap</button>
          </div>
          ${exercise.sets
            .map(
              (set, setIndex) => `
              <div class="set-card">
                <div class="set-card-head">
                  <div class="set-index">Set ${setIndex + 1}</div>
                  <button class="set-check ${set.done ? 'is-done' : ''}" data-done="${exerciseIndex}:${setIndex}" type="button">${set.done ? '✓ Done' : 'Mark set'}</button>
                </div>
                ${stepper('weight', exerciseIndex, setIndex, set.weight, 5)}
                ${stepper('reps', exerciseIndex, setIndex, set.reps, 1)}
              </div>
            `
            )
            .join('')}
        </article>
      `
      )
      .join('')}

    <section class="card">
      <div class="field">
        <label for="session-notes">Notes</label>
        <textarea class="notes" id="session-notes" maxlength="500">${session.notes || ''}</textarea>
      </div>
    </section>

    <button class="btn btn-primary" id="finish-workout" type="button">Finish Workout</button>
  `;

  document.getElementById('back-home').addEventListener('click', () => {
    stopTimer();
    state.session = null;
    state.view = 'home';
    sessionStorage.removeItem('activeDayId');
    loadBootstrap().then(render).catch(showError);
  });

  document.getElementById('mix-it-up').addEventListener('click', async () => {
    const data = await api(`/api/session/${session.dayId}/mix`, { method: 'POST', body: '{}' });
    state.session = data.session;
    state.bootstrap = data.bootstrap;
    toast(`Variation ${state.session.variation}`);
    render();
  });

  document.getElementById('warmup-done').addEventListener('click', async () => {
    state.session.warmup.done = !state.session.warmup.done;
    await persistSession({ warmup: state.session.warmup });
    render();
  });

  document.getElementById('timer-start').addEventListener('click', () => {
    if (state.timer.running) {
      stopTimer();
    } else {
      startTimer();
    }
    render();
  });
  document.getElementById('timer-pause').addEventListener('click', () => {
    stopTimer();
    render();
  });
  document.getElementById('timer-reset').addEventListener('click', () => {
    resetTimerFromSession();
    render();
  });

  const syncWarmupFields = async () => {
    state.session.warmup.minutes = Number(document.getElementById('warmup-minutes').value) || 20;
    state.session.warmup.incline = Number(document.getElementById('warmup-incline').value) || 0;
    const speedValue = document.getElementById('warmup-speed').value;
    state.session.warmup.speed = speedValue === '' ? null : Number(speedValue);
    await persistSession({ warmup: state.session.warmup });
    if (!state.timer.running) resetTimerFromSession();
    render();
  };
  ['warmup-minutes', 'warmup-incline', 'warmup-speed'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => syncWarmupFields().catch(showError));
  });

  els.app.querySelectorAll('[data-swap]').forEach((button) => {
    button.addEventListener('click', async () => {
      const data = await api(`/api/session/${session.dayId}/swap`, {
        method: 'POST',
        body: JSON.stringify({ slot: Number(button.dataset.swap) }),
      });
      state.session = data.session;
      toast(state.session.exercises[Number(button.dataset.swap)].name);
      render();
    });
  });

  const commitSets = async () => {
    await persistSession({ exercises: state.session.exercises });
  };

  els.app.querySelectorAll('[data-step]').forEach((button) => {
    button.addEventListener('click', async () => {
      const exercise = state.session.exercises[Number(button.dataset.ex)];
      const set = exercise.sets[Number(button.dataset.set)];
      const dir = Number(button.dataset.dir);
      if (button.dataset.step === 'weight') {
        set.weight = Math.max(0, Math.round((Number(set.weight) + dir * 5) * 10) / 10);
      } else {
        set.reps = Math.max(0, Number(set.reps) + dir);
      }
      render();
      await commitSets();
    });
  });

  els.app.querySelectorAll('[data-input]').forEach((input) => {
    input.addEventListener('change', async () => {
      const exercise = state.session.exercises[Number(input.dataset.ex)];
      const set = exercise.sets[Number(input.dataset.set)];
      set[input.dataset.input] = Number(input.value) || 0;
      await commitSets();
    });
  });

  els.app.querySelectorAll('[data-done]').forEach((button) => {
    button.addEventListener('click', async () => {
      const [exerciseIndex, setIndex] = button.dataset.done.split(':').map(Number);
      const set = state.session.exercises[exerciseIndex].sets[setIndex];
      set.done = !set.done;
      render();
      await commitSets();
    });
  });

  document.getElementById('session-notes').addEventListener('change', async (event) => {
    state.session.notes = event.target.value;
    await persistSession({ notes: state.session.notes });
  });

  document.getElementById('finish-workout').addEventListener('click', async () => {
    stopTimer();
    const data = await api(`/api/session/${session.dayId}/finish`, {
      method: 'POST',
      body: JSON.stringify({
        warmup: state.session.warmup,
        exercises: state.session.exercises,
        notes: state.session.notes,
      }),
    });
    state.bootstrap = data.bootstrap;
    state.session = null;
    state.view = 'home';
    sessionStorage.removeItem('activeDayId');
    toast(`Saved · ${data.workout.totalVolume.toLocaleString()} lb volume`);
    render();
  });
}

function weightChart(weights) {
  if (!weights.length) {
    return '<p class="empty">Log a weigh-in to see the trend.</p>';
  }
  const width = 520;
  const height = 220;
  const pad = 28;
  const values = weights.map((entry) => entry.weight);
  const min = Math.min(...values) - 2;
  const max = Math.max(...values) + 2;
  const span = Math.max(1, max - min);
  const points = weights.map((entry, index) => {
    const x = pad + (index * (width - pad * 2)) / Math.max(1, weights.length - 1);
    const y = height - pad - ((entry.weight - min) / span) * (height - pad * 2);
    return { x, y, entry };
  });
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const dots = points
    .map(
      (point) =>
        `<circle cx="${point.x}" cy="${point.y}" r="5" fill="#c8f542"></circle>
         <text x="${point.x}" y="${point.y - 10}" text-anchor="middle" fill="#f4f7fb" font-size="11">${point.entry.weight}</text>`
    )
    .join('');
  const firstDate = weights[0].date.slice(5);
  const lastDate = weights[weights.length - 1].date.slice(5);
  return `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Weight trend">
      <path d="${path}" fill="none" stroke="#c8f542" stroke-width="3"></path>
      ${dots}
      <text x="${pad}" y="${height - 8}" fill="#9aa6b8" font-size="11">${firstDate}</text>
      <text x="${width - pad}" y="${height - 8}" text-anchor="end" fill="#9aa6b8" font-size="11">${lastDate}</text>
    </svg>
  `;
}

function renderWeight() {
  els.title.textContent = 'Weight';
  const weights = state.bootstrap.weights;
  const nutrition = state.bootstrap.nutrition || [];
  const latest = weights[weights.length - 1];
  const first = weights[0];
  const delta = latest && first ? (latest.weight - first.weight).toFixed(1) : '—';
  const today = new Date().toISOString().slice(0, 10);
  const latestMacros = nutrition[0];

  els.app.innerHTML = `
    <section class="card">
      <div class="stat-grid">
        <div class="stat"><span class="muted">Latest</span><strong>${latest ? `${latest.weight} lb` : '—'}</strong></div>
        <div class="stat"><span class="muted">Start</span><strong>${first ? `${first.weight} lb` : '—'}</strong></div>
        <div class="stat"><span class="muted">Change</span><strong>${delta} lb</strong></div>
      </div>
    </section>
    <section class="card chart-wrap">${weightChart(weights)}</section>
    <section class="card">
      <div class="row">
        <div>
          <p class="eyebrow">Nutrition</p>
          <h3>Recent macros</h3>
        </div>
        <span class="muted">${latestMacros ? latestMacros.date : 'No import yet'}</span>
      </div>
      <div class="macro-grid">
        <div class="stat"><span class="muted">Calories</span><strong>${formatMacro(latestMacros && latestMacros.calories)}</strong></div>
        <div class="stat"><span class="muted">Protein</span><strong>${formatMacro(latestMacros && latestMacros.protein_g, 'g')}</strong></div>
        <div class="stat"><span class="muted">Carbs</span><strong>${formatMacro(latestMacros && (latestMacros.net_carbs_g ?? latestMacros.carbs_g), 'g')}</strong></div>
        <div class="stat"><span class="muted">Fat</span><strong>${formatMacro(latestMacros && latestMacros.fat_g, 'g')}</strong></div>
      </div>
      <div class="macro-list">
        ${
          nutrition.length
            ? nutrition
                .slice(0, 7)
                .map(
                  (entry) => `
              <div class="macro-row">
                <strong>${entry.date}</strong>
                <span>${formatMacro(entry.calories)} kcal</span>
                <span>P ${formatMacro(entry.protein_g, 'g')}</span>
                <span>C ${formatMacro(entry.net_carbs_g ?? entry.carbs_g, 'g')}</span>
                <span>F ${formatMacro(entry.fat_g, 'g')}</span>
              </div>
            `
                )
                .join('')
            : '<p class="muted">Import a Carb Manager CSV to see daily calories and macros next to your weight trend.</p>'
        }
      </div>
      <label class="btn btn-secondary file-btn" for="carb-csv">Import Carb Manager CSV</label>
      <input id="carb-csv" type="file" accept=".csv,text/csv" hidden />
    </section>
    <section class="card">
      <form id="weight-form" class="weight-form" style="display:grid;gap:10px;">
        <div class="field">
          <label for="weight-date">Date</label>
          <input id="weight-date" type="date" value="${today}" required />
        </div>
        <div class="field">
          <label for="weight-lbs">Weight (lb)</label>
          <input id="weight-lbs" inputmode="decimal" placeholder="164.0" required />
        </div>
        <div class="field">
          <label for="weight-note">Note</label>
          <input id="weight-note" maxlength="80" placeholder="Morning weigh-in" />
        </div>
        <button class="btn btn-primary" type="submit">Save weigh-in</button>
      </form>
    </section>
    <section class="card weight-list">
      ${weights
        .slice()
        .reverse()
        .map(
          (entry) => `
          <div class="weight-item">
            <div class="weight-head">
              <strong>${entry.weight} lb</strong>
              <span class="muted">${entry.date}</span>
            </div>
            <div class="muted">${entry.note || 'Weigh-in'}</div>
          </div>
        `
        )
        .join('')}
    </section>
  `;

  document.getElementById('weight-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = {
      date: document.getElementById('weight-date').value,
      weight: Number(document.getElementById('weight-lbs').value),
      note: document.getElementById('weight-note').value,
    };
    const data = await api('/api/weights', { method: 'POST', body: JSON.stringify(payload) });
    state.bootstrap.weights = data.weights;
    toast('Weigh-in saved');
    render();
  });

  document.getElementById('carb-csv').addEventListener('change', async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    const data = await api('/api/nutrition/import', { method: 'POST', body: form });
    state.bootstrap.nutrition = data.nutrition;
    state.bootstrap.weights = data.weights;
    toast(`Imported ${data.imported.nutritionDays} nutrition days`);
    render();
  });
}

function renderHistory() {
  els.title.textContent = 'History';
  const history = state.bootstrap.history;
  if (!history.length) {
    els.app.innerHTML = '<p class="empty">Finish a workout to build history.</p>';
    return;
  }

  els.app.innerHTML = history
    .map((workout) => {
      const exercises = (workout.exercises || [])
        .map((exercise) => {
          const sets = (exercise.sets || [])
            .map((set) => `${set.weight}×${set.reps}${set.done ? '' : ' (open)'}`)
            .join(', ');
          return `<div><strong>${exercise.name}</strong><div class="muted">${sets}</div></div>`;
        })
        .join('');
      return `
        <article class="card history-item">
          <div class="history-head">
            <div>
              <strong>${workout.dayLabel} · ${workout.variation}</strong>
              <div class="muted">${formatDate(workout.completedAt)}</div>
            </div>
            <span class="badge var">${Number(workout.totalVolume).toLocaleString()} lb</span>
          </div>
          <div class="muted">${warmupSummary(workout.warmup)}</div>
          <details>
            <summary>Exercises & sets</summary>
            <div class="history-sets">${exercises}</div>
            ${workout.notes ? `<p class="muted">${workout.notes}</p>` : ''}
          </details>
        </article>
      `;
    })
    .join('');
}

function render() {
  if (!state.bootstrap) {
    els.app.innerHTML = '<p class="loading">Loading today’s session…</p>';
    return;
  }
  if (state.view === 'session' && state.session) return renderSession();
  if (state.tab === 'weight') return renderWeight();
  if (state.tab === 'history') return renderHistory();
  return renderHome();
}

function showError(error) {
  console.error(error);
  toast(error.message || 'Something went wrong');
}

els.tabs.forEach((button) => {
  button.addEventListener('click', () => {
    if (button.dataset.tab !== 'train') stopTimer();
    setTab(button.dataset.tab);
  });
});

loadBootstrap()
  .then(render)
  .catch(showError);
