BEGIN;
ALTER TABLE decision ADD COLUMN IF NOT EXISTS request varchar, ADD COLUMN IF NOT EXISTS response text;
CREATE OR REPLACE FUNCTION immutable_event() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Append-only decision'; END $$;
DROP TRIGGER IF EXISTS protect_event ON decision;
CREATE TRIGGER protect_event BEFORE UPDATE OR DELETE ON decision FOR EACH ROW EXECUTE FUNCTION immutable_event();
CREATE TABLE IF NOT EXISTS migrations(version int primary key, applied timestamptz default now());
INSERT INTO migrations(version) VALUES(2) ON CONFLICT DO NOTHING;
COMMIT;
