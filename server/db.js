'use strict';

const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

class GameDatabase {
  constructor(file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        server_id INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        last_seen INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tiles (
        server_id INTEGER NOT NULL,
        tx INTEGER NOT NULL,
        ty INTEGER NOT NULL,
        owner INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (server_id, tx, ty)
      );
      CREATE INDEX IF NOT EXISTS idx_tiles_server ON tiles(server_id);
      CREATE TABLE IF NOT EXISTS captures (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        server_id INTEGER NOT NULL,
        player_id INTEGER NOT NULL,
        tile_count INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);
    this._getPlayerByToken = this.db.prepare('SELECT * FROM players WHERE token = ?');
    this._insertPlayer = this.db.prepare(
      'INSERT INTO players (token, name, color, server_id, created_at, last_seen) VALUES (?, ?, ?, ?, ?, ?)'
    );
    this._touchPlayer = this.db.prepare('UPDATE players SET last_seen = ?, name = ?, color = ?, server_id = ? WHERE id = ?');
    this._getTileOwners = this.db.prepare('SELECT tx, ty, owner FROM tiles WHERE server_id = ?');
    this._getPlayersById = this.db.prepare('SELECT id, name, color FROM players WHERE id = ?');
    this._upsertTile = this.db.prepare(`
      INSERT INTO tiles (server_id, tx, ty, owner, updated_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(server_id, tx, ty) DO UPDATE SET owner = excluded.owner, updated_at = excluded.updated_at
    `);
    this._logCapture = this.db.prepare(
      'INSERT INTO captures (server_id, player_id, tile_count, created_at) VALUES (?, ?, ?, ?)'
    );
    this.commitTiles = () => this.db.exec('COMMIT');
    this.rollbackTiles = () => { try { this.db.exec('ROLLBACK'); } catch (_) { /* zaten kapali */ } };
  }

  getOrCreatePlayer({ token, name, color, serverId }) {
    const now = Date.now();
    let player = this._getPlayerByToken.get(token || '');
    if (player) {
      this._touchPlayer.run(now, name, color, serverId, player.id);
      return { id: player.id, isNew: false };
    }
    const newToken = crypto.randomBytes(16).toString('hex');
    const result = this._insertPlayer.run(newToken, name, color, serverId, now, now);
    return { id: Number(result.lastInsertRowid), token: newToken, isNew: true };
  }

  loadTiles(serverId, cols, rows) {
    const tiles = new Uint16Array(cols * rows);
    for (const row of this._getTileOwners.all(serverId)) {
      if (row.tx >= 0 && row.tx < cols && row.ty >= 0 && row.ty < rows && row.owner > 0) {
        tiles[row.ty * cols + row.tx] = row.owner;
      }
    }
    return tiles;
  }

  getPlayerInfo(id) {
    const row = this._getPlayersById.get(id);
    return row ? { name: row.name, color: row.color } : null;
  }

  getOwnersInfo(serverId) {
    const rows = this.db.prepare('SELECT DISTINCT owner FROM tiles WHERE server_id = ? AND owner > 0').all(serverId);
    const info = {};
    for (const row of rows) {
      const player = this.getPlayerInfo(row.owner);
      if (player) info[row.owner] = player;
    }
    return info;
  }

  beginTileBatch() {
    this.db.exec('BEGIN IMMEDIATE');
  }

  writeTile(serverId, tx, ty, owner, now) {
    this._upsertTile.run(serverId, tx, ty, owner, now);
  }

  endTileBatch(serverId, playerId, count) {
    this.commitTiles();
    if (count > 0) this._logCapture.run(serverId, playerId, count, Date.now());
  }

  cancelTileBatch() {
    this.rollbackTiles();
  }
}

module.exports = { GameDatabase };
