ALTER TABLE public.profiles
  ADD COLUMN tag text;

CREATE UNIQUE INDEX profiles_tag_lower_unique
  ON public.profiles (lower(tag))
  WHERE tag IS NOT NULL;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_tag_format
  CHECK (tag IS NULL OR tag ~ '^[a-z0-9_]{3,24}$');