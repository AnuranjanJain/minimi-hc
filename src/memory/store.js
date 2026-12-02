import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export function openStore(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY, profile TEXT NOT NULL, title TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY, conversation TEXT NOT NULL REFERENCES conversations(id),
      role TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, payload TEXT
    );
    CREATE INDEX IF NOT EXISTS conversation_messages ON messages(conversation, at);
    CREATE INDEX IF NOT EXISTS message_dates ON messages(at);
    CREATE INDEX IF NOT EXISTS conversation_profiles ON conversations(profile);
    CREATE VIRTUAL TABLE IF NOT EXISTS message_search USING fts5(text, content='messages', content_rowid='rowid');
    CREATE TRIGGER IF NOT EXISTS index_message AFTER INSERT ON messages BEGIN
      INSERT INTO message_search(rowid, text) VALUES (new.rowid, new.text);
    END;
  `);

  const decode = (row) => row && { ...row, payload: JSON.parse(row.payload) };
  const insert = db.prepare('INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?)');
  return {
    close: () => db.close(),
    create(profile, title) {
      const id = randomUUID();
      db.prepare('INSERT INTO conversations VALUES (?, ?, ?)').run(id, profile, title);
      return id;
    },
    list(profile) {
      return db.prepare(`
        SELECT c.id, c.title, max(m.at) AS updated FROM conversations c
        LEFT JOIN messages m ON c.id = m.conversation WHERE c.profile = ?
        GROUP BY c.id ORDER BY updated DESC, c.rowid DESC
      `).all(profile);
    },
    has(profile, conversation) {
      return Boolean(db.prepare('SELECT 1 FROM conversations WHERE profile = ? AND id = ?').get(profile, conversation));
    },
    append(conversation, role, text, at, payload = null) {
      const id = randomUUID();
      insert.run(id, conversation, role, text, at, JSON.stringify(payload));
      return { id, conversation, role, text, at, payload };
    },
    messages(conversation, limit = 100) {
      return db.prepare(`
        SELECT * FROM (SELECT rowid, * FROM messages WHERE conversation = ? ORDER BY at DESC, rowid DESC LIMIT ?)
        ORDER BY at, rowid
      `).all(conversation, limit).map(decode);
    },
    day(profile, start, end, excluded) {
      return db.prepare(`
        SELECT m.* FROM messages m JOIN conversations c ON c.id = m.conversation
        WHERE c.profile = ? AND m.at >= ? AND m.at < ? AND m.id != ?
        ORDER BY m.at, m.rowid
      `).all(profile, start, end, excluded).map(decode);
    },
    get(profile, id) {
      return decode(db.prepare(`
        SELECT m.* FROM messages m JOIN conversations c ON c.id = m.conversation
        WHERE c.profile = ? AND m.id = ?
      `).get(profile, id));
    },
    search(profile, text, excluded) {
      const words = [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])].slice(0, 18);
      if (words.length === 0) return [];
      return db.prepare(`
        SELECT m.* FROM message_search JOIN messages m ON m.rowid = message_search.rowid
        JOIN conversations c ON c.id = m.conversation
        WHERE message_search MATCH ? AND c.profile = ? AND m.id != ?
        ORDER BY bm25(message_search), m.at DESC LIMIT 12
      `).all(words.map((word) => `"${word}"`).join(' OR '), profile, excluded).map(decode);
    },
  };
}
