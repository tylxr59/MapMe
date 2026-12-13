import type { DatabaseSync } from 'node:sqlite';
import { getDatabase } from '../driver';

export function safeFtsQuery(query: string): string {
  return (query.normalize('NFKC').match(/[\p{L}\p{N}_]+/gu) ?? [])
    .slice(0, 20)
    .map((token) => `"${token.replaceAll('"', '""')}"*`)
    .join(' AND ');
}

export function insertPlaceSearch(
  placeId: string,
  name: string,
  address: string | null | undefined,
  description: string | null | undefined,
  database: DatabaseSync = getDatabase()
): void {
  const result = database
    .prepare(
      `INSERT INTO place_fts (place_id, name, address, description)
       VALUES (?, ?, ?, ?)`
    )
    .run(placeId, name, address ?? '', description ?? '');
  database
    .prepare(
      `INSERT INTO place_fts_map (place_id, fts_rowid)
       VALUES (?, ?)
       ON CONFLICT(place_id) DO UPDATE SET fts_rowid = excluded.fts_rowid`
    )
    .run(placeId, Number(result.lastInsertRowid));
}

export function deletePlaceSearch(placeId: string, database: DatabaseSync = getDatabase()): void {
  const mapped = database
    .prepare('SELECT fts_rowid FROM place_fts_map WHERE place_id = ?')
    .get(placeId) as { fts_rowid: number } | undefined;
  if (mapped) {
    database.prepare('DELETE FROM place_fts WHERE rowid = ?').run(mapped.fts_rowid);
    database.prepare('DELETE FROM place_fts_map WHERE place_id = ?').run(placeId);
  } else {
    database.prepare('DELETE FROM place_fts WHERE place_id = ?').run(placeId);
  }
}

export function refreshPlaceSearch(placeId: string, database: DatabaseSync = getDatabase()): void {
  const place = database
    .prepare('SELECT name, address, description FROM places WHERE id = ?')
    .get(placeId) as
    { name: string; address: string | null; description: string | null } | undefined;
  deletePlaceSearch(placeId, database);
  if (!place) return;
  insertPlaceSearch(placeId, place.name, place.address, place.description, database);
}

export function rebuildPlaceSearch(database: DatabaseSync = getDatabase()): number {
  database.exec('DELETE FROM place_fts');
  database.exec('DELETE FROM place_fts_map');
  database.exec(`
    INSERT INTO place_fts (place_id, name, address, description)
    SELECT
      p.id,
      p.name,
      coalesce(p.address, ''),
      coalesce(p.description, '')
    FROM places p
  `);
  database.exec(`
    INSERT INTO place_fts_map (place_id, fts_rowid)
    SELECT place_id, rowid
    FROM place_fts
  `);
  const row = database.prepare('SELECT count(*) AS count FROM place_fts').get() as {
    count: number;
  };
  return row.count;
}
