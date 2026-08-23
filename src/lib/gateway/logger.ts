// Z.ROUTER — Runtime logger
// Dual-sink: in-memory ring buffer (for fast UI access) + file-based persistent
// (logs/zrouter.log for audit trail that survives restarts).

import { appendFileSync, mkdirSync, existsSync, readFileSync, statSync, truncateSync } from "fs";
import { join, resolve } from "path";

export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";
export type LogComponent = "Router" | "TokenEngine" | "Provider" | "Cache" | "Auth" | "System";

export interface LogEntry {
  id: number;
  time: string; // ISO
  level: LogLevel;
  component: LogComponent;
  message: string;
}

const MAX = 500;
const buffer: LogEntry[] = [];
let counter = 0;

// ---------- File-based logging ----------
const LOG_DIR = resolve(process.cwd(), "logs");
const LOG_FILE = join(LOG_DIR, "zrouter.log");
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB rotation

function ensureLogDir() {
  try {
    if (!existsSync(LOG_DIR)) mkdirSync(LOG_DIR, { recursive: true });
  } catch {
    // ignore — disk may be read-only in some envs
  }
}

function rotateIfNeeded() {
  try {
    const st = statSync(LOG_FILE);
    if (st.size > MAX_FILE_BYTES) {
      // rotate: rename to .old, start fresh
      truncateSync(LOG_FILE);
    }
  } catch {
    // file doesn't exist yet — fine
  }
}

function appendToFile(line: string) {
  try {
    ensureLogDir();
    rotateIfNeeded();
    appendFileSync(LOG_FILE, line + "\n", "utf-8");
  } catch {
    // disk write failed — don't crash the gateway
  }
}

// Load recent log entries from file on module load (survives restart)
function loadFromFile() {
  try {
    if (!existsSync(LOG_FILE)) return;
    const content = readFileSync(LOG_FILE, "utf-8");
    const lines = content.split("\n").filter(Boolean).slice(-MAX);
    for (const line of lines) {
      try {
        const entry = JSON.parse(line) as LogEntry;
        buffer.push(entry);
        if (entry.id > counter) counter = entry.id;
      } catch {
        // skip malformed lines
      }
    }
  } catch {
    // ignore
  }
}

loadFromFile();

export function log(level: LogLevel, component: LogComponent, message: string) {
  const entry: LogEntry = {
    id: ++counter,
    time: new Date().toISOString(),
    level,
    component,
    message,
  };
  buffer.push(entry);
  if (buffer.length > MAX) buffer.shift();

  // File-based persistent log (JSON lines format)
  appendToFile(JSON.stringify(entry));

  // Console echo for dev visibility
  const prefix = `[${level}] [${component}]`;
  if (level === "ERROR") console.error(prefix, message);
  else if (level === "WARN") console.warn(prefix, message);
  else console.log(prefix, message);
}

export function getLogs(opts?: { limit?: number; level?: string; component?: string; search?: string }): LogEntry[] {
  let out = buffer;
  if (opts?.level && opts.level !== "all") out = out.filter((e) => e.level === opts.level);
  if (opts?.component && opts.component !== "all") out = out.filter((e) => e.component === opts.component);
  if (opts?.search) {
    const q = opts.search.toLowerCase();
    out = out.filter((e) => e.message.toLowerCase().includes(q));
  }
  const limit = opts?.limit ?? 200;
  return out.slice(-limit).reverse(); // newest first
}

export function clearLogs() {
  buffer.length = 0;
  try {
    if (existsSync(LOG_FILE)) truncateSync(LOG_FILE);
  } catch {
    // ignore
  }
}

export function getLogFileStats(): { path: string; sizeBytes: number; exists: boolean } {
  try {
    const st = statSync(LOG_FILE);
    return { path: LOG_FILE, sizeBytes: st.size, exists: true };
  } catch {
    return { path: LOG_FILE, sizeBytes: 0, exists: false };
  }
}

// Convenience
export const logger = {
  debug: (c: LogComponent, m: string) => log("DEBUG", c, m),
  info: (c: LogComponent, m: string) => log("INFO", c, m),
  warn: (c: LogComponent, m: string) => log("WARN", c, m),
  error: (c: LogComponent, m: string) => log("ERROR", c, m),
};
