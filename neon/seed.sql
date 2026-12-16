-- Single, consistent read. Replace the placeholder only after confirming ownership.
-- A pre-existing owner_id fails the insert. Never overwrite an existing book.
INSERT INTO ledger_api.books(owner_id,budget_cents,payload)
SELECT u.id::text, COALESCE((SELECT cents FROM public.ledger_budget WHERE id=1),450000),
       jsonb_build_object(
         'import_batches', (SELECT COALESCE(jsonb_agg(b ORDER BY id),'[]'::jsonb) FROM public.import_batches b),
         'category_rules', (SELECT COALESCE(jsonb_agg(r ORDER BY id),'[]'::jsonb) FROM public.category_rules r),
         'transactions', (SELECT COALESCE(jsonb_agg(t ORDER BY id),'[]'::jsonb) FROM public.transactions t)
       )
FROM neon_auth."user" u WHERE u.id::text = 'VERIFIED_OWNER_UUID'
RETURNING jsonb_array_length(payload->'transactions') AS transactions,
          jsonb_array_length(payload->'import_batches') AS imports,
          jsonb_array_length(payload->'category_rules') AS rules;
