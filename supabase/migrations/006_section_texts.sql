-- Migration: 006_section_texts.sql
-- Permite editar os textos exibidos acima da Galeria de Fotos e da Lista de Presentes.

ALTER TABLE event_details
  ADD COLUMN IF NOT EXISTS gallery_subtitle TEXT,
  ADD COLUMN IF NOT EXISTS gifts_subtitle TEXT;

NOTIFY pgrst, 'reload schema';
