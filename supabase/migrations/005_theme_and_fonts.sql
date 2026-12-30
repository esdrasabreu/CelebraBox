-- Migration: 005_theme_and_fonts.sql
-- Permite configurar a fonte de cada seção do site público (JSONB) em event_details.
-- Obs.: a coluna theme_color já existe em event_details.

ALTER TABLE event_details
  ADD COLUMN IF NOT EXISTS section_fonts JSONB DEFAULT '{}'::jsonb;

NOTIFY pgrst, 'reload schema';
