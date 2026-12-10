-- Ensure all canonical Triple One calisthenics leaderboard movements and
-- variations exist in public.movements so members can log PRs and rank
-- across every movement family:
--   Muscle-ups
--   Pull-ups / Band Pull-ups / Australian Pull-ups
--   Dips / Bench Dips
--   Push-ups / Incline Push-ups / Knee Push-ups
--   Squats
--   Leg Raises / Knee Raises
--
-- Idempotent: skips any movement whose name already exists (case-insensitive).

insert into public.movements (name, description, is_active)
select v.name, v.description, true
from (
  values
    ('Muscle-ups',          'Bar or ring muscle-up'),
    ('Pull-ups',            'Standard bar pull-up'),
    ('Band Pull-ups',       'Resistance-band assisted pull-up'),
    ('Australian Pull-ups', 'Bodyweight inverted row / Australian pull-up'),
    ('Dips',                'Parallel bar dips or ring dips'),
    ('Bench Dips',          'Triceps bench dips'),
    ('Push-ups',            'Standard floor push-up'),
    ('Incline Push-ups',    'Elevated hands incline push-up'),
    ('Knee Push-ups',       'Knee-supported push-up'),
    ('Squats',              'Bodyweight or weighted squats'),
    ('Leg Raises',          'Hanging or floor straight leg raises'),
    ('Knee Raises',         'Hanging or floor knee raises')
) as v(name, description)
where not exists (
  select 1
  from public.movements m
  where lower(trim(m.name)) = lower(trim(v.name))
);
