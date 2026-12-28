-- The booking form now saves Tunisian numbers as 8 digits. Older reservations written with +216 or 00216 are shortened too,
-- so that the same person is recognised. (person_key is computed from phone, so it follows.)

update public.reservations
set phone = right(regexp_replace(phone, '\D', '', 'g'), 8)
where regexp_replace(phone, '\D', '', 'g') ~ '^(00)?216[0-9]{8}$';
