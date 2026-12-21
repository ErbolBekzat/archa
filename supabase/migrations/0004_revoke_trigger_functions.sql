-- Trigger functions are never meant to be called through the API.
-- (Postgres checks EXECUTE only when a trigger is created, so the triggers keep working.)
revoke execute on function public.guard_balance() from public, anon, authenticated;
revoke execute on function public.track_status() from public, anon, authenticated;
