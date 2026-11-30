-- Module 3: Extend movies table with director, cast_members, and language

ALTER TABLE movies
  ADD COLUMN IF NOT EXISTS director VARCHAR(200) NOT NULL DEFAULT 'TBA',
  ADD COLUMN IF NOT EXISTS cast_members TEXT NOT NULL DEFAULT 'TBA',
  ADD COLUMN IF NOT EXISTS language VARCHAR(60) NOT NULL DEFAULT 'English';
