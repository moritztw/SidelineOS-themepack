-- SidelineOS-themepack Schema (ausgeführt im isolierten Core-Schema plugin_themepack)

CREATE TABLE IF NOT EXISTS theme_catalog_sources (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'custom', -- official | custom
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  cache_ttl_minutes INTEGER NOT NULL DEFAULT 60,
  etag TEXT,
  last_fetched_at TIMESTAMPTZ,
  last_error TEXT,
  cached_catalog_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cached_catalog_themes (
  source_id TEXT NOT NULL REFERENCES theme_catalog_sources(id) ON DELETE CASCADE,
  theme_id TEXT NOT NULL,
  version TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  preset_json JSONB NOT NULL,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (source_id, theme_id)
);

CREATE INDEX IF NOT EXISTS idx_cached_catalog_themes_enabled
  ON cached_catalog_themes (enabled, theme_id);
