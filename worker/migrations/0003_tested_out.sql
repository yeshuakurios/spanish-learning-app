-- A day can be passed by a test instead of the lesson. Once set it stays set (see api.js).
ALTER TABLE day_progress ADD COLUMN tested_out INTEGER NOT NULL DEFAULT 0 CHECK (tested_out IN (0, 1));
