'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SQLITE_PATH = path.join(__dirname, '..', 'data', 'tracker.db');

function isLocalHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

function postgresSsl(connectionString) {
  try {
    const url = new URL(connectionString);
    if (isLocalHost(url.hostname)) return false;
    return { rejectUnauthorized: false };
  } catch {
    return { rejectUnauthorized: false };
  }
}

function toPgPlaceholders(sql) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

class SqliteDriver {
  constructor() {
    const { DatabaseSync } = require('node:sqlite');
    fs.mkdirSync(path.dirname(SQLITE_PATH), { recursive: true });
    this.db = new DatabaseSync(SQLITE_PATH);
    this.kind = 'sqlite';
  }

  async exec(sql) {
    this.db.exec(sql);
  }

  async query(sql, params = []) {
    const statement = this.db.prepare(sql);
    const trimmed = sql.trim().toLowerCase();
    if (trimmed.startsWith('select') || trimmed.startsWith('with')) {
      return statement.all(...params);
    }
    statement.run(...params);
    return [];
  }

  async get(sql, params = []) {
    const statement = this.db.prepare(sql);
    return statement.get(...params) || null;
  }

  async close() {
    this.db.close();
  }
}

class PostgresDriver {
  constructor(connectionString) {
    const { Pool } = require('pg');
    this.pool = new Pool({
      connectionString,
      ssl: postgresSsl(connectionString),
      max: 8,
    });
    this.kind = 'postgres';
  }

  async exec(sql) {
    await this.pool.query(sql);
  }

  async query(sql, params = []) {
    const result = await this.pool.query(toPgPlaceholders(sql), params);
    return result.rows;
  }

  async get(sql, params = []) {
    const rows = await this.query(sql, params);
    return rows[0] || null;
  }

  async close() {
    await this.pool.end();
  }
}

async function createDriver() {
  if (process.env.DATABASE_URL) {
    const driver = new PostgresDriver(process.env.DATABASE_URL);
    await driver.query('SELECT 1 AS ok');
    return driver;
  }
  return new SqliteDriver();
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS weights (
  id TEXT PRIMARY KEY,
  logged_on TEXT NOT NULL UNIQUE,
  weight_lbs REAL NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  day_id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workouts (
  id TEXT PRIMARY KEY,
  completed_at TEXT NOT NULL,
  day_id TEXT NOT NULL,
  day_label TEXT NOT NULL,
  variation TEXT NOT NULL,
  payload TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS nutrition_logs (
  id TEXT PRIMARY KEY,
  logged_on TEXT NOT NULL UNIQUE,
  calories REAL,
  protein_g REAL,
  carbs_g REAL,
  net_carbs_g REAL,
  fat_g REAL,
  source TEXT,
  updated_at TEXT NOT NULL
);
`;

const SEED_WEIGHTS = [
  { logged_on: '2026-01-01', weight_lbs: 190, note: '2026 start' },
  { logged_on: '2026-07-01', weight_lbs: 158, note: 'Birthday low' },
  { logged_on: '2026-12-18', weight_lbs: 164, note: 'Current' },
];

async function migrateAndSeed(driver) {
  const statements = SCHEMA.split(';')
    .map((part) => part.trim())
    .filter(Boolean);
  for (const statement of statements) {
    await driver.exec(statement);
  }

  const countRow = await driver.get('SELECT COUNT(*) AS count FROM weights');
  const count = Number(countRow && (countRow.count ?? countRow.COUNT ?? 0));
  if (count === 0) {
    const now = new Date().toISOString();
    for (const entry of SEED_WEIGHTS) {
      await driver.query(
        'INSERT INTO weights (id, logged_on, weight_lbs, note, created_at) VALUES (?, ?, ?, ?, ?)',
        [crypto.randomUUID(), entry.logged_on, entry.weight_lbs, entry.note, now]
      );
    }
  }

  const defaults = {
    up_next: 'back',
    'variation:back': 'A',
    'variation:chest': 'A',
    'variation:shoulders-arms': 'A',
    'variation:legs': 'A',
  };
  for (const [key, value] of Object.entries(defaults)) {
    const existing = await driver.get('SELECT value FROM app_state WHERE key = ?', [key]);
    if (!existing) {
      await driver.query('INSERT INTO app_state (key, value) VALUES (?, ?)', [key, value]);
    }
  }
}

async function getState(driver, key, fallback = null) {
  const row = await driver.get('SELECT value FROM app_state WHERE key = ?', [key]);
  return row ? row.value : fallback;
}

async function setState(driver, key, value) {
  const existing = await driver.get('SELECT key FROM app_state WHERE key = ?', [key]);
  if (existing) {
    await driver.query('UPDATE app_state SET value = ? WHERE key = ?', [String(value), key]);
  } else {
    await driver.query('INSERT INTO app_state (key, value) VALUES (?, ?)', [key, String(value)]);
  }
}

module.exports = {
  createDriver,
  migrateAndSeed,
  getState,
  setState,
  SQLITE_PATH,
};
