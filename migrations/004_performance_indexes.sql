CREATE INDEX places_normalized_name_coords_idx
  ON places(normalized_name, latitude, longitude);

CREATE INDEX places_active_rating_idx
  ON places(is_archived, is_favorite DESC, rating DESC, name COLLATE NOCASE ASC);

CREATE INDEX places_active_updated_idx
  ON places(is_archived, is_favorite DESC, updated_at DESC);

CREATE TABLE place_fts_map (
  place_id TEXT PRIMARY KEY CHECK (length(place_id) = 36),
  fts_rowid INTEGER NOT NULL
) WITHOUT ROWID, STRICT;

INSERT INTO place_fts_map (place_id, fts_rowid)
SELECT place_id, rowid
FROM place_fts;
