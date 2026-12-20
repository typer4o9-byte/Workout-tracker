'use strict';

const crypto = require('crypto');
const path = require('path');
const express = require('express');
const multer = require('multer');
const {
  createDriver,
  migrateAndSeed,
  getState,
  setState,
} = require('./lib/db');
const { parseCarbManagerCsv } = require('./lib/carbManager');
const {
  DAY_ORDER,
  DAYS,
  nextDayId,
  nextVariation,
  getDay,
  getVariationExercises,
  catalogSummary,
  cueFor,
  attachCue,
} = require('./lib/program');
const { dispatchWorkoutWebhook } = require('./lib/webhook');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const DEFAULT_WARMUP = {
  done: false,
  activity: 'Incline Walk',
  minutes: 20,
  incline: 15,
  speed: null,
};

let driver;

function nowIso() {
  return new Date().toISOString();
}

function parseJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function roundTo(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function computeVolume(exercises) {
  let volume = 0;
  for (const exercise of exercises || []) {
    for (const set of exercise.sets || []) {
      const weight = Number(set.weight) || 0;
      const reps = Number(set.reps) || 0;
      if (set.done || (weight > 0 && reps > 0)) {
        volume += weight * reps;
      }
    }
  }
  return Math.round(volume);
}

async function lastPerformanceMap() {
  const rows = await driver.query(
    'SELECT payload FROM workouts ORDER BY completed_at DESC LIMIT 40'
  );
  const map = new Map();
  for (const row of rows) {
    const workout = parseJson(row.payload, null);
    if (!workout || !Array.isArray(workout.exercises)) continue;
    for (const exercise of workout.exercises) {
      if (!exercise || !exercise.name || map.has(exercise.name)) continue;
      const completedSets = (exercise.sets || []).filter(
        (set) => Number(set.reps) > 0
      );
      if (completedSets.length) {
        map.set(exercise.name, completedSets);
      }
    }
  }
  return map;
}

function buildSets(template, previousSets) {
  const count = template.defaultSets;
  const sets = [];
  for (let i = 0; i < count; i += 1) {
    const previous = previousSets && previousSets[i];
    sets.push({
      weight: previous ? Number(previous.weight) || template.defaultWeight : template.defaultWeight,
      reps: previous ? Number(previous.reps) || template.defaultReps : template.defaultReps,
      done: false,
    });
  }
  return sets;
}

async function buildExercises(dayId, variation) {
  const templates = getVariationExercises(dayId, variation);
  const previous = await lastPerformanceMap();
  return templates.map((template, slot) => ({
    slot,
    name: template.name,
    cue: cueFor(template.name),
    altIndex: 0,
    alternatives: template.alternatives,
    sets: buildSets(template, previous.get(template.name)),
  }));
}

function hydrateSession(session) {
  if (!session || !Array.isArray(session.exercises)) return session;
  let changed = false;
  const exercises = session.exercises.map((exercise) => {
    const next = attachCue(exercise);
    if (next.cue !== exercise.cue) changed = true;
    return next;
  });
  return changed ? { ...session, exercises } : session;
}

function hydrateWorkout(workout) {
  if (!workout || !Array.isArray(workout.exercises)) return workout;
  return {
    ...workout,
    exercises: workout.exercises.map((exercise) => attachCue(exercise)),
  };
}

async function readSession(dayId) {
  const row = await driver.get('SELECT payload FROM sessions WHERE day_id = ?', [dayId]);
  return row ? hydrateSession(parseJson(row.payload, null)) : null;
}

async function writeSession(session) {
  const payload = JSON.stringify(session);
  const existing = await driver.get('SELECT day_id FROM sessions WHERE day_id = ?', [session.dayId]);
  if (existing) {
    await driver.query(
      'UPDATE sessions SET payload = ?, updated_at = ? WHERE day_id = ?',
      [payload, nowIso(), session.dayId]
    );
  } else {
    await driver.query(
      'INSERT INTO sessions (day_id, payload, updated_at) VALUES (?, ?, ?)',
      [session.dayId, payload, nowIso()]
    );
  }
  return session;
}

async function deleteSession(dayId) {
  await driver.query('DELETE FROM sessions WHERE day_id = ?', [dayId]);
}

async function getOrCreateSession(dayId) {
  const day = getDay(dayId);
  if (!day) return null;
  const existing = await readSession(dayId);
  if (existing) {
    await writeSession(existing);
    return existing;
  }

  const variation = (await getState(driver, `variation:${dayId}`, 'A')) || 'A';
  const session = {
    id: crypto.randomUUID(),
    dayId,
    dayLabel: day.label,
    variation,
    startedAt: nowIso(),
    warmup: { ...DEFAULT_WARMUP },
    exercises: await buildExercises(dayId, variation),
    notes: '',
  };
  return writeSession(session);
}

async function listWeights() {
  const rows = await driver.query(
    'SELECT id, logged_on, weight_lbs, note, created_at FROM weights ORDER BY logged_on ASC'
  );
  return rows.map((row) => ({
    id: row.id,
    date: row.logged_on,
    weight: Number(row.weight_lbs),
    note: row.note || '',
    createdAt: row.created_at,
  }));
}

async function listHistory(limit = 50) {
  const rows = await driver.query(
    'SELECT payload FROM workouts ORDER BY completed_at DESC LIMIT ?',
    [limit]
  );
  return rows.map((row) => hydrateWorkout(parseJson(row.payload, null))).filter(Boolean);
}

async function listNutrition(limit = 30) {
  const rows = await driver.query(
    `SELECT id, logged_on, calories, protein_g, carbs_g, net_carbs_g, fat_g, source, updated_at
     FROM nutrition_logs
     ORDER BY logged_on DESC
     LIMIT ?`,
    [limit]
  );
  return rows.map((row) => ({
    id: row.id,
    date: row.logged_on,
    calories: row.calories === null || row.calories === undefined ? null : Number(row.calories),
    protein_g: row.protein_g === null || row.protein_g === undefined ? null : Number(row.protein_g),
    carbs_g: row.carbs_g === null || row.carbs_g === undefined ? null : Number(row.carbs_g),
    net_carbs_g: row.net_carbs_g === null || row.net_carbs_g === undefined ? null : Number(row.net_carbs_g),
    fat_g: row.fat_g === null || row.fat_g === undefined ? null : Number(row.fat_g),
    source: row.source || '',
    updatedAt: row.updated_at,
  }));
}

async function upsertWeight(date, weight, note) {
  const existing = await driver.get('SELECT id, note FROM weights WHERE logged_on = ?', [date]);
  if (existing) {
    await driver.query(
      'UPDATE weights SET weight_lbs = ?, note = ? WHERE logged_on = ?',
      [roundTo(weight, 1), note || existing.note || '', date]
    );
    return 'updated';
  }
  await driver.query(
    'INSERT INTO weights (id, logged_on, weight_lbs, note, created_at) VALUES (?, ?, ?, ?, ?)',
    [crypto.randomUUID(), date, roundTo(weight, 1), note || '', nowIso()]
  );
  return 'inserted';
}

async function upsertNutrition(entry) {
  const existing = await driver.get('SELECT id FROM nutrition_logs WHERE logged_on = ?', [entry.date]);
  const values = [
    entry.calories,
    entry.protein_g,
    entry.carbs_g,
    entry.net_carbs_g,
    entry.fat_g,
    'carb-manager',
    nowIso(),
  ];
  if (existing) {
    await driver.query(
      `UPDATE nutrition_logs
       SET calories = ?, protein_g = ?, carbs_g = ?, net_carbs_g = ?, fat_g = ?, source = ?, updated_at = ?
       WHERE logged_on = ?`,
      [...values, entry.date]
    );
    return 'updated';
  }
  await driver.query(
    `INSERT INTO nutrition_logs
      (id, logged_on, calories, protein_g, carbs_g, net_carbs_g, fat_g, source, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), entry.date, ...values]
  );
  return 'inserted';
}

async function bootstrapPayload() {
  const upNext = (await getState(driver, 'up_next', 'back')) || 'back';
  const variations = {};
  for (const dayId of DAY_ORDER) {
    variations[dayId] = (await getState(driver, `variation:${dayId}`, 'A')) || 'A';
  }
  const sessionRows = await driver.query('SELECT payload FROM sessions');
  const sessions = sessionRows
    .map((row) => hydrateSession(parseJson(row.payload, null)))
    .filter(Boolean);

  return {
    days: catalogSummary().map((day) => ({
      ...day,
      variation: variations[day.id],
      upNext: day.id === upNext,
      inProgress: sessions.some((session) => session.dayId === day.id),
    })),
    upNext,
    variations,
    sessions,
    weights: await listWeights(),
    nutrition: await listNutrition(30),
    history: await listHistory(),
    db: driver.kind,
  };
}

function sanitizeWarmup(input, current) {
  const warmup = { ...DEFAULT_WARMUP, ...current };
  if (!input || typeof input !== 'object') return warmup;
  if (typeof input.done === 'boolean') warmup.done = input.done;
  if (typeof input.activity === 'string' && input.activity.trim()) {
    warmup.activity = input.activity.trim().slice(0, 80);
  }
  if (input.minutes !== undefined) {
    warmup.minutes = clampNumber(input.minutes, 1, 90, warmup.minutes);
  }
  if (input.incline !== undefined) {
    warmup.incline = clampNumber(input.incline, 0, 30, warmup.incline);
  }
  if (input.speed === null || input.speed === '') {
    warmup.speed = null;
  } else if (input.speed !== undefined) {
    warmup.speed = roundTo(clampNumber(input.speed, 0, 12, warmup.speed || 0), 1);
  }
  return warmup;
}

function sanitizeExercises(input, current) {
  if (!Array.isArray(input)) return current;
  return current.map((exercise, index) => {
    const incoming = input[index];
    if (!incoming || !Array.isArray(incoming.sets)) return exercise;
    const sets = exercise.sets.map((set, setIndex) => {
      const next = incoming.sets[setIndex];
      if (!next) return set;
      return {
        weight: roundTo(clampNumber(next.weight, 0, 1500, set.weight), 1),
        reps: Math.round(clampNumber(next.reps, 0, 100, set.reps)),
        done: Boolean(next.done),
      };
    });
    return { ...exercise, sets };
  });
}

async function pingDb() {
  await driver.query('SELECT 1 AS ok');
}

async function start() {
  driver = await createDriver();
  await migrateAndSeed(driver);

  const app = express();
  app.disable('x-powered-by');
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024 },
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.text({ type: ['text/csv', 'text/plain'], limit: '2mb' }));
  app.use(express.static(path.join(__dirname, 'public'), {
    extensions: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.webmanifest')) {
        res.setHeader('Content-Type', 'application/manifest+json');
      }
    },
  }));

  app.get('/healthz', async (_req, res) => {
    try {
      await pingDb();
      res.status(200).json({ ok: true, db: driver.kind });
    } catch (error) {
      console.error(`[healthz] ${error.message}`);
      res.status(503).json({ ok: false, db: driver.kind });
    }
  });

  app.get('/api/bootstrap', async (_req, res) => {
    try {
      res.json(await bootstrapPayload());
    } catch (error) {
      console.error(`[bootstrap] ${error.message}`);
      res.status(500).json({ error: 'Failed to load tracker data' });
    }
  });

  app.post('/api/session/:dayId/start', async (req, res) => {
    try {
      const session = await getOrCreateSession(req.params.dayId);
      if (!session) return res.status(404).json({ error: 'Unknown training day' });
      res.json({ session, bootstrap: await bootstrapPayload() });
    } catch (error) {
      console.error(`[session:start] ${error.message}`);
      res.status(500).json({ error: 'Failed to start session' });
    }
  });

  app.patch('/api/session/:dayId', async (req, res) => {
    try {
      const session = await getOrCreateSession(req.params.dayId);
      if (!session) return res.status(404).json({ error: 'Unknown training day' });
      if (req.body && req.body.warmup) {
        session.warmup = sanitizeWarmup(req.body.warmup, session.warmup);
      }
      if (req.body && req.body.exercises) {
        session.exercises = sanitizeExercises(req.body.exercises, session.exercises);
      }
      if (req.body && typeof req.body.notes === 'string') {
        session.notes = req.body.notes.slice(0, 500);
      }
      await writeSession(session);
      res.json({ session });
    } catch (error) {
      console.error(`[session:patch] ${error.message}`);
      res.status(500).json({ error: 'Failed to update session' });
    }
  });

  app.post('/api/session/:dayId/mix', async (req, res) => {
    try {
      const session = await getOrCreateSession(req.params.dayId);
      if (!session) return res.status(404).json({ error: 'Unknown training day' });
      const variation = nextVariation(session.variation);
      session.variation = variation;
      session.exercises = await buildExercises(session.dayId, variation);
      await setState(driver, `variation:${session.dayId}`, variation);
      await writeSession(session);
      res.json({ session, bootstrap: await bootstrapPayload() });
    } catch (error) {
      console.error(`[session:mix] ${error.message}`);
      res.status(500).json({ error: 'Failed to mix variation' });
    }
  });

  app.post('/api/session/:dayId/swap', async (req, res) => {
    try {
      const session = await getOrCreateSession(req.params.dayId);
      if (!session) return res.status(404).json({ error: 'Unknown training day' });
      const slot = Number(req.body && req.body.slot);
      const exercise = session.exercises[slot];
      if (!exercise) return res.status(400).json({ error: 'Unknown exercise slot' });
      const alternatives = exercise.alternatives || [exercise.name];
      const nextIndex = ((exercise.altIndex || 0) + 1) % alternatives.length;
      exercise.altIndex = nextIndex;
      exercise.name = alternatives[nextIndex];
      exercise.cue = cueFor(exercise.name);
      const previous = await lastPerformanceMap();
      const template = {
        defaultSets: exercise.sets.length,
        defaultReps: exercise.sets[0] ? exercise.sets[0].reps : 10,
        defaultWeight: exercise.sets[0] ? exercise.sets[0].weight : 0,
      };
      exercise.sets = buildSets(template, previous.get(exercise.name));
      await writeSession(session);
      res.json({ session });
    } catch (error) {
      console.error(`[session:swap] ${error.message}`);
      res.status(500).json({ error: 'Failed to swap exercise' });
    }
  });

  app.post('/api/session/:dayId/finish', async (req, res) => {
    try {
      const day = getDay(req.params.dayId);
      if (!day) return res.status(404).json({ error: 'Unknown training day' });
      const session = await getOrCreateSession(req.params.dayId);
      if (req.body && req.body.warmup) {
        session.warmup = sanitizeWarmup(req.body.warmup, session.warmup);
      }
      if (req.body && req.body.exercises) {
        session.exercises = sanitizeExercises(req.body.exercises, session.exercises);
      }
      if (req.body && typeof req.body.notes === 'string') {
        session.notes = req.body.notes.slice(0, 500);
      }

      const completedAt = nowIso();
      const totalVolume = computeVolume(session.exercises);
      const workout = {
        id: crypto.randomUUID(),
        event: 'workout_completed',
        completedAt,
        dayId: session.dayId,
        dayLabel: session.dayLabel,
        variation: session.variation,
        warmup: session.warmup,
        exercises: session.exercises.map((exercise) => ({
          name: exercise.name,
          sets: exercise.sets.map((set) => ({
            weight: set.weight,
            reps: set.reps,
            done: Boolean(set.done),
          })),
        })),
        totalVolume,
        notes: session.notes || '',
      };

      await driver.query(
        'INSERT INTO workouts (id, completed_at, day_id, day_label, variation, payload) VALUES (?, ?, ?, ?, ?, ?)',
        [
          workout.id,
          workout.completedAt,
          workout.dayId,
          workout.dayLabel,
          workout.variation,
          JSON.stringify(workout),
        ]
      );

      const upcomingVariation = nextVariation(session.variation);
      await setState(driver, `variation:${session.dayId}`, upcomingVariation);
      await setState(driver, 'up_next', nextDayId(session.dayId));
      await deleteSession(session.dayId);

      dispatchWorkoutWebhook({
        event: 'workout_completed',
        completedAt: workout.completedAt,
        dayId: workout.dayId,
        dayLabel: workout.dayLabel,
        variation: workout.variation,
        warmup: workout.warmup,
        exercises: workout.exercises,
        totalVolume: workout.totalVolume,
        notes: workout.notes,
      });

      res.json({ workout, bootstrap: await bootstrapPayload() });
    } catch (error) {
      console.error(`[session:finish] ${error.message}`);
      res.status(500).json({ error: 'Failed to finish workout' });
    }
  });

  app.post('/api/weights', async (req, res) => {
    try {
      const date = String((req.body && req.body.date) || '').slice(0, 10);
      const weight = Number(req.body && req.body.weight);
      const note = String((req.body && req.body.note) || '').slice(0, 80);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ error: 'Date must be YYYY-MM-DD' });
      }
      if (!Number.isFinite(weight) || weight < 50 || weight > 700) {
        return res.status(400).json({ error: 'Weight must be between 50 and 700 lbs' });
      }

      await upsertWeight(date, weight, note);

      res.json({ weights: await listWeights() });
    } catch (error) {
      console.error(`[weights] ${error.message}`);
      res.status(500).json({ error: 'Failed to save weigh-in' });
    }
  });

  app.get('/api/nutrition', async (_req, res) => {
    try {
      res.json({ nutrition: await listNutrition(90) });
    } catch (error) {
      console.error(`[nutrition] ${error.message}`);
      res.status(500).json({ error: 'Failed to load nutrition logs' });
    }
  });

  app.post('/api/nutrition/import', upload.single('file'), async (req, res) => {
    try {
      let csvText = '';
      if (req.file && req.file.buffer) {
        csvText = req.file.buffer.toString('utf8');
      } else if (typeof req.body === 'string') {
        csvText = req.body;
      } else if (req.body && typeof req.body.csv === 'string') {
        csvText = req.body.csv;
      }

      if (!csvText.trim()) {
        return res.status(400).json({ error: 'Upload a Carb Manager CSV file' });
      }

      const parsed = parseCarbManagerCsv(csvText);
      if (!parsed.nutrition.length && !parsed.weights.length) {
        return res.status(400).json({ error: 'No nutrition or weight rows found in that CSV' });
      }

      let nutritionUpserts = 0;
      let weightUpserts = 0;
      for (const entry of parsed.nutrition) {
        await upsertNutrition(entry);
        nutritionUpserts += 1;
      }
      for (const entry of parsed.weights) {
        await upsertWeight(entry.date, entry.weight, 'Carb Manager');
        weightUpserts += 1;
      }

      res.json({
        imported: {
          nutritionDays: nutritionUpserts,
          weightDays: weightUpserts,
          skipped: parsed.skipped,
          foodLevel: parsed.foodLevel,
        },
        nutrition: await listNutrition(30),
        weights: await listWeights(),
      });
    } catch (error) {
      console.error(`[nutrition:import] ${error.message}`);
      res.status(400).json({ error: error.message || 'Failed to import Carb Manager CSV' });
    }
  });

  app.get('/api/history', async (_req, res) => {
    try {
      res.json({ history: await listHistory(100) });
    } catch (error) {
      console.error(`[history] ${error.message}`);
      res.status(500).json({ error: 'Failed to load history' });
    }
  });

  app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  const server = app.listen(PORT, HOST, () => {
    console.log(`Training tracker listening on http://${HOST}:${PORT} (${driver.kind})`);
  });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}, shutting down`);
    server.close(async () => {
      try {
        await driver.close();
      } catch (error) {
        console.error(`[shutdown] ${error.message}`);
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((error) => {
  console.error(`[startup] ${error.stack || error.message}`);
  process.exit(1);
});
