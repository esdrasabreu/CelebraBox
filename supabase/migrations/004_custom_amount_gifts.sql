-- Migration: 004_custom_amount_gifts.sql
-- Permite criar presentes com valor personalizado/livre (ex.: Pix ou Cartão com valor definido pelo convidado)

ALTER TABLE gifts
  ADD COLUMN IF NOT EXISTS allow_custom_amount BOOLEAN DEFAULT FALSE;

NOTIFY pgrst, 'reload schema';
