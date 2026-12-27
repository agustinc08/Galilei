-- Only on the small, quiescent, synthetic databases inside hosted-backup-drill.sh.
-- A sorted digest per table verifies both values and multiplicity, independent of heap order.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SELECT format(
  'SELECT %L, count(*), encode(sha256(convert_to(COALESCE(string_agg(h, '''' ORDER BY h), ''''), ''UTF8'')), ''hex'')
   FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text, ''UTF8'')), ''hex'') h FROM public.%I t) row_hashes',
  tablename, tablename
)
FROM pg_tables WHERE schemaname = 'public'
ORDER BY tablename
\gexec
COMMIT;
