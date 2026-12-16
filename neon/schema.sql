-- Run after creating the dedicated ledger_api schema, enabling Neon Auth and
-- enabling Data API for ledger_api only, with automatic grants disabled.
CREATE TABLE ledger_api.books (
  owner_id text PRIMARY KEY,
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  budget_cents bigint NOT NULL DEFAULT 450000 CHECK (budget_cents BETWEEN 0 AND 100000000000),
  payload jsonb NOT NULL,
  previous jsonb
);
ALTER TABLE ledger_api.books ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_book ON ledger_api.books FOR ALL TO authenticated
  USING (owner_id = auth.user_id()::text)
  WITH CHECK (owner_id = auth.user_id()::text);
GRANT USAGE ON SCHEMA ledger_api TO authenticated;
GRANT SELECT, UPDATE(revision, budget_cents, payload, previous) ON ledger_api.books TO authenticated;
