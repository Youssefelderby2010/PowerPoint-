/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  BRAND_CONFIG,
  type CoverStyle,
  type DeckLanguage,
  type OwnerUserSummary,
  type Presentation,
  type Slide,
  type UserRole,
  type WorkspaceSettings,
} from '../src/types/presentation';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'fastcode.db');

export const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours persistent session expiration
export const RESET_CODE_TTL_MS = 1000 * 60 * 15; // 15 minutes password reset expiration

export interface DbUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  password_salt: string;
  password_hash: string;
  created_at: string;
}

export interface SessionWithUser {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  expiresAt: number;
}

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('owner', 'member')),
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS presentations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      category TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      presenter TEXT NOT NULL,
      cover_style TEXT NOT NULL,
      watermark_enabled INTEGER NOT NULL DEFAULT 1,
      slides_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_presentations_user ON presentations(user_id);

    CREATE TABLE IF NOT EXISTS workspace_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Initialize default owner governance settings if absent
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO workspace_settings (key, value) VALUES (?, ?)',
  );
  insertSetting.run('default_watermark', 'true');
  insertSetting.run('watermark_locked', 'false');

  dbInstance = db;
  return db;
}

export function hashPassword(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

// ---- Users & Authentication ----

export function getOwnerUser(): DbUser | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM users WHERE role = 'owner' ORDER BY created_at ASC LIMIT 1")
    .get() as DbUser | undefined;
  return row ?? null;
}

export function findUserByEmail(email: string): DbUser | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(email.trim().toLowerCase()) as DbUser | undefined;
  return row ?? null;
}

export function findUserById(id: string): DbUser | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUser | undefined;
  return row ?? null;
}

export function createUser(params: {
  email: string;
  name: string;
  role: UserRole;
  passcode: string;
}): DbUser {
  const db = getDb();
  const id = `usr-${crypto.randomUUID()}`;
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(params.passcode, salt);
  const createdAt = new Date().toISOString();
  const normalizedEmail = params.email.trim().toLowerCase();

  db.prepare(
    `INSERT INTO users (id, email, name, role, password_salt, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, normalizedEmail, params.name.trim(), params.role, salt, hash, createdAt);

  return {
    id,
    email: normalizedEmail,
    name: params.name.trim(),
    role: params.role,
    password_salt: salt,
    password_hash: hash,
    created_at: createdAt,
  };
}

export function ensureEnvOwnerUser(email: string, passcode: string): DbUser {
  const existingOwner = getOwnerUser();
  if (existingOwner) return existingOwner;
  return createUser({
    email: email.trim().toLowerCase() || BRAND_CONFIG.email,
    name: BRAND_CONFIG.developer,
    role: 'owner',
    passcode,
  });
}

export function verifyUserPasscode(user: DbUser, passcode: string): boolean {
  const derived = hashPassword(passcode, user.password_salt);
  return timingSafeCompare(derived, user.password_hash);
}

export function updateUserPassword(userId: string, newPasscode: string): void {
  const db = getDb();
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(newPasscode, salt);
  db.prepare('UPDATE users SET password_salt = ?, password_hash = ? WHERE id = ?').run(
    salt,
    hash,
    userId,
  );
  // Revoke all existing sessions after password change/reset
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

// ---- Persistent Sessions ----

export function purgeExpiredSessions(): void {
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}

export function createPersistentSession(user: DbUser): { token: string; expiresAt: number } {
  const db = getDb();
  purgeExpiredSessions();

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  ).run(tokenHash, user.id, now, expiresAt);

  return { token, expiresAt };
}

export function getSessionByToken(rawToken: string): SessionWithUser | null {
  const db = getDb();
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.expires_at, u.id AS user_id, u.email, u.name, u.role
       FROM sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .get(tokenHash) as
    | {
        expires_at: number;
        user_id: string;
        email: string;
        name: string;
        role: UserRole;
      }
    | undefined;

  if (!row) return null;

  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  return {
    userId: row.user_id,
    email: row.email,
    name: row.name,
    role: row.role,
    expiresAt: row.expires_at,
  };
}

export function deleteSessionByToken(rawToken: string): void {
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
}

// ---- Password Reset Codes ----

export function createPasswordResetCode(userId: string): { code: string; expiresAt: number } {
  const db = getDb();
  // Invalidate prior unused reset codes for this user
  db.prepare('UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0').run(userId);

  const code = crypto.randomBytes(5).toString('hex').toUpperCase(); // 10-char hex code
  const codeHash = hashToken(code);
  const now = Date.now();
  const expiresAt = now + RESET_CODE_TTL_MS;

  db.prepare(
    `INSERT INTO password_resets (id, user_id, code_hash, created_at, expires_at, used)
     VALUES (?, ?, ?, ?, ?, 0)`,
  ).run(`rst-${crypto.randomUUID()}`, userId, codeHash, now, expiresAt);

  return { code, expiresAt };
}

export function consumePasswordResetCode(
  email: string,
  code: string,
  newPasscode: string,
): { ok: true } | { ok: false; error: string } {
  const db = getDb();
  const user = findUserByEmail(email);
  if (!user) {
    return { ok: false, error: 'Invalid email or reset code.' };
  }

  const normalizedCode = code.trim().toUpperCase();
  const codeHash = hashToken(normalizedCode);

  const record = db
    .prepare(
      `SELECT id, expires_at, used
       FROM password_resets
       WHERE user_id = ? AND code_hash = ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(user.id, codeHash) as { id: string; expires_at: number; used: number } | undefined;

  if (!record || record.used === 1) {
    return { ok: false, error: 'Invalid or already used reset code.' };
  }
  if (record.expires_at < Date.now()) {
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(record.id);
    return { ok: false, error: 'This password reset code has expired. Request a new code.' };
  }

  db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(record.id);
  updateUserPassword(user.id, newPasscode);
  return { ok: true };
}

// ---- Workspace Governance Settings (Owner-Only Write) ----

export function getWorkspaceSettings(): WorkspaceSettings {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM workspace_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    defaultWatermark: map.get('default_watermark') !== 'false',
    watermarkLocked: map.get('watermark_locked') === 'true',
  };
}

export function updateWorkspaceSettings(patch: Partial<WorkspaceSettings>): WorkspaceSettings {
  const db = getDb();
  const upsert = db.prepare(
    'INSERT INTO workspace_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  );
  if (typeof patch.defaultWatermark === 'boolean') {
    upsert.run('default_watermark', String(patch.defaultWatermark));
  }
  if (typeof patch.watermarkLocked === 'boolean') {
    upsert.run('watermark_locked', String(patch.watermarkLocked));
  }
  return getWorkspaceSettings();
}

export function applyWatermarkToAllPresentations(enabled: boolean): number {
  const db = getDb();
  const res = db
    .prepare('UPDATE presentations SET watermark_enabled = ?, updated_at = ?')
    .run(enabled ? 1 : 0, new Date().toISOString().slice(0, 10));
  return Number(res.changes ?? 0);
}

export function listAllUsersForOwner(): OwnerUserSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role, u.created_at,
              COUNT(p.id) AS deck_count
       FROM users u
       LEFT JOIN presentations p ON p.user_id = u.id
       GROUP BY u.id
       ORDER BY CASE WHEN u.role = 'owner' THEN 0 ELSE 1 END, u.created_at DESC`,
    )
    .all() as Array<{
    id: string;
    email: string;
    name: string;
    role: UserRole;
    created_at: string;
    deck_count: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    name: r.name,
    role: r.role,
    createdAt: r.created_at.slice(0, 10),
    deckCount: Number(r.deck_count ?? 0),
  }));
}

// ---- Presentations CRUD (Strictly scoped to user_id) ----

interface PresentationRow {
  id: string;
  user_id: string;
  title: string;
  subtitle: string;
  category: string;
  language: string;
  presenter: string;
  cover_style: string;
  watermark_enabled: number;
  slides_json: string;
  created_at: string;
  updated_at: string;
}

function rowToPresentation(row: PresentationRow): Presentation {
  let slides: Slide[] = [];
  try {
    const parsed = JSON.parse(row.slides_json);
    if (Array.isArray(parsed)) slides = parsed;
  } catch {
    slides = [];
  }
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    category: row.category,
    language: row.language === 'ar' ? 'ar' : 'en',
    presenter: row.presenter,
    coverStyle: row.cover_style === 'light-editorial' ? 'light-editorial' : 'royal-dark',
    watermarkEnabled: row.watermark_enabled === 1,
    updatedAt: row.updated_at,
    slides,
  };
}

export function listPresentationsForUser(userId: string): Presentation[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM presentations WHERE user_id = ? ORDER BY updated_at DESC, created_at DESC')
    .all(userId) as unknown as PresentationRow[];
  return rows.map(rowToPresentation);
}

export function getPresentationForUser(userId: string, deckId: string): Presentation | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM presentations WHERE id = ? AND user_id = ?')
    .get(deckId, userId) as PresentationRow | undefined;
  return row ? rowToPresentation(row) : null;
}

export function savePresentationForUser(userId: string, deck: Presentation): Presentation {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const updatedAt = deck.updatedAt || nowIso.slice(0, 10);
  const language: DeckLanguage = deck.language === 'ar' ? 'ar' : 'en';
  const coverStyle: CoverStyle =
    deck.coverStyle === 'light-editorial' ? 'light-editorial' : 'royal-dark';

  const existing = db
    .prepare('SELECT id, user_id FROM presentations WHERE id = ?')
    .get(deck.id) as { id: string; user_id: string } | undefined;

  if (existing && existing.user_id !== userId) {
    throw new Error('FORBIDDEN_RESOURCE');
  }

  if (existing) {
    db.prepare(
      `UPDATE presentations
       SET title = ?, subtitle = ?, category = ?, language = ?, presenter = ?,
           cover_style = ?, watermark_enabled = ?, slides_json = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    ).run(
      deck.title,
      deck.subtitle,
      deck.category,
      language,
      deck.presenter,
      coverStyle,
      deck.watermarkEnabled ? 1 : 0,
      JSON.stringify(deck.slides),
      updatedAt,
      deck.id,
      userId,
    );
  } else {
    db.prepare(
      `INSERT INTO presentations
       (id, user_id, title, subtitle, category, language, presenter, cover_style, watermark_enabled, slides_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      deck.id,
      userId,
      deck.title,
      deck.subtitle,
      deck.category,
      language,
      deck.presenter,
      coverStyle,
      deck.watermarkEnabled ? 1 : 0,
      JSON.stringify(deck.slides),
      nowIso,
      updatedAt,
    );
  }

  return {
    ...deck,
    language,
    coverStyle,
    updatedAt,
  };
}

export function deletePresentationForUser(userId: string, deckId: string): boolean {
  const db = getDb();
  const res = db
    .prepare('DELETE FROM presentations WHERE id = ? AND user_id = ?')
    .run(deckId, userId);
  return Number(res.changes ?? 0) > 0;
}
