ALTER TABLE public.profiles ADD COLUMN approved boolean NOT NULL DEFAULT false;
UPDATE public.profiles SET approved = true;