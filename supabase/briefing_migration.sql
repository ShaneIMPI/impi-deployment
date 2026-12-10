-- ============================================================
-- IMPI Deployment — Deployment Briefing Pack
-- Run this whole file once in the Supabase SQL Editor.
-- Safe to run again: it only creates what is missing.
-- ============================================================

-- One row per event: everything typed on the Briefing Pack page
-- (event details, command, codes, per-post zone/supervisor/radio,
-- manager duties, script) stored as JSON.
create table if not exists event_briefings (
  event_id uuid primary key references events(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Duty card templates shared by all events (Access Control, Search …).
create table if not exists briefing_role_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text not null default '#DE1819',
  duties text not null default '',     -- one duty per line
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table event_briefings enable row level security;
alter table briefing_role_templates enable row level security;

-- Signed-in IMPI staff can read; everyone except view-only users
-- (viewer_emails) can write — same rule as the rest of the app.
do $$
declare
  writer text := case when to_regclass('public.viewer_emails') is not null
    then '(auth.role() = ''authenticated'' and not exists (select 1 from viewer_emails v where lower(v.email) = lower(auth.jwt() ->> ''email'')))'
    else '(auth.role() = ''authenticated'')' end;
  t text;
begin
  foreach t in array array['event_briefings', 'briefing_role_templates'] loop
    execute format('drop policy if exists "briefing read" on %I', t);
    execute format('drop policy if exists "briefing write" on %I', t);
    execute format('create policy "briefing read" on %I for select using (auth.role() = ''authenticated'')', t);
    execute format('create policy "briefing write" on %I for all using %s with check %s', t, writer, writer);
  end loop;
end $$;

-- Starter duty templates (edit them in the app afterwards).
insert into briefing_role_templates (name, color, sort_order, duties) values
  ('Access Control', '#DE1819', 0, E'Scan every ticket and check the wristband is fitted tight\nRefuse entry to intoxicated people and under-18s, and call your supervisor\nNo re-entry: scanned-out patrons may not come back in\nKeep the queue lanes orderly and the barriers closed\nReport ticket fraud or fake wristbands to the VOC'),
  ('Search', '#7A1FA2', 1, E'Search every patron and bag, same gender searches only\nConfiscate prohibited items, log them and hand them to the amnesty bin\nWeapons or drugs: hold the person, call your supervisor and the VOC\nBe polite, firm and consistent: no exceptions\nKeep the search lane moving and ask for help early if queues build'),
  ('Perimeter', '#2E8B3E', 2, E'Patrol your fence section and keep it in sight at all times\nStop and report fence jumpers, cuts or damage immediately\nNo passing of items through or over the fence\nKeep emergency gates clear and closed, but never locked\nReport suspicious vehicles or people outside the fence'),
  ('Reaction', '#231F20', 3, E'Stay at the staging point and be ready to move at once\nRespond only when called by the VOC or a supervisor\nUse minimum force. Restrain only to protect life or property\nHand detained persons over to SAPS via the VOC\nWrite an incident report for every response'),
  ('Supervisor', '#1F5FBF', 4, E'Sign in, brief and post every officer in your zone\nVisit each post at least hourly and check that the cards are carried\nArrange relief and breaks so no post is left unmanned\nEscalate incidents to the VOC and keep the occurrence book up to date\nRun the zone debrief and hand in reports at sign-out'),
  ('VIP / Backstage', '#B8860B', 5, E'Check accreditation on every entry, with no exceptions for friends or crew\nKeep the walkway to the stage clear for artists\nEscort artists only when instructed by the VOC\nNo photos, no fan requests, stay professional\nReport any breach of the backstage area immediately'),
  ('Parking / Traffic', '#E8730C', 6, E'Wear a reflective vest at all times\nDirect vehicles to their bays and keep the emergency lane open\nKeep e-hailing and drop-off traffic moving and stop double parking\nWatch for vehicle break-ins and report them to the VOC\nDuring egress, stop traffic to let pedestrians cross safely'),
  ('General Security', '#5C5C5C', 7, E'Stay at your post and in uniform, with your PSIRA card visible\nWatch the crowd and report anything unsafe or suspicious to the VOC\nKeep walkways, exits and fire equipment clear at all times\nHelp patrons politely and direct them to the right place\nNever leave your post without relief from your supervisor'),
  ('Event Safety Officer', '#0E7C86', 8, E'Do safety walk-throughs before gates open and every 2 hours after that\nCheck exits, fire equipment, structures and electrical points\nStop any unsafe activity and report it to the security manager\nCoordinate with EMS, fire and the venue during any emergency\nRecord findings for the post-event safety report'),
  ('Cleaning', '#4A7A2A', 9, E'Keep your area clean and walkways free of litter and spills\nReport spills, broken glass and hazards to the VOC immediately\nEmpty bins before they overflow, especially near the bars and food\nKeep toilets stocked and report blockages\nWear gloves and handle sharps only with the sharps kit')
on conflict (name) do nothing;
