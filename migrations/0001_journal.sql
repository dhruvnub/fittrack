CREATE TABLE journals (
  user_id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  payload TEXT NOT NULL
);

CREATE TABLE progress_photos (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created INTEGER NOT NULL,
  review TEXT
);
CREATE INDEX progress_by_user ON progress_photos (user_id, created DESC);

CREATE TABLE contributions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  created INTEGER NOT NULL,
  image_key TEXT,
  details TEXT NOT NULL,
  photo_id TEXT REFERENCES progress_photos(id) ON DELETE CASCADE
);
CREATE INDEX contributions_by_user ON contributions (user_id, created DESC);
CREATE INDEX contributions_by_date ON contributions (created DESC, id);

CREATE TABLE request_limits (
  scope TEXT PRIMARY KEY,
  window INTEGER NOT NULL,
  hits INTEGER NOT NULL
);
