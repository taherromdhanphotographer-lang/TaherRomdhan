-- 6 · A reservation may have no session type
--
-- The public booking form no longer asks for a session type, and the studio's own "add to the agenda" form does not either
-- (the studio agrees the kind of session and the time with the client afterwards), so an empty one is normal.
-- Migration 3 required at least one character.

alter table public.reservations drop constraint reservations_session_type_check;
alter table public.reservations add constraint reservations_session_type_check check (char_length(session_type) <= 120);
