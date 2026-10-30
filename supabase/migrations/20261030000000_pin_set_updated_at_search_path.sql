-- Supabase advisor 0011 (function_search_path_mutable).
-- The body only calls now() from pg_catalog, so an empty search_path is safe.
alter function public.set_updated_at() set search_path = '';
