-- Apply this AFTER the code that opens shared notes by token is deployed (the code that was running before still calls get_public_note).
--
-- A link made of a slug no longer opens anything, and slugs no longer have to be different across people: two people may both have a note
-- called "docker-basics", shared or not. A slug only has to be unique among the notes of one person (notes_owner_slug_key, unchanged).
-- Nothing that holds data is dropped.

drop function public.get_public_note(text);
drop index public.notes_shared_slug_key;
