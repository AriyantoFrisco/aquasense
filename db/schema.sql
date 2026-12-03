CREATE TABLE IF NOT EXISTS water_quality (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  temperature DOUBLE PRECISION NOT NULL CHECK (temperature BETWEEN -55 AND 125),
  tds DOUBLE PRECISION NOT NULL CHECK (tds >= 0 AND tds < 'Infinity'::float8),
  ec DOUBLE PRECISION NOT NULL CHECK (ec >= 0 AND ec < 'Infinity'::float8),
  turbidity DOUBLE PRECISION NOT NULL CHECK (turbidity >= 0 AND turbidity < 'Infinity'::float8),
  ph DOUBLE PRECISION CHECK (ph BETWEEN 0 AND 14),
  source TEXT NOT NULL DEFAULT 'device' CHECK (source IN ('device', 'demo')),
  measured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS water_quality_time_idx ON water_quality (measured_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS water_quality_device_idx ON water_quality (measured_at DESC, id DESC) WHERE source = 'device';
