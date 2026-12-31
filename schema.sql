-- ============================================================================
-- Greenway Solutions BOS — Production Supabase PostgreSQL Schema
-- Currency: ZAR (South African Rand), Non-VAT Vendor (No Tax)
-- Features:
--   1. Manual Outreach & Reply Logging + 4-Day No-Reply Auto-Follow-Up Queue
--   2. Lead Sorter Agent (TikTok / Facebook Screenshot Extraction + Save Date)
--   3. Manual 9-Stage Sales Pipeline (Offer-Stage Deal Value)
--   4. Meeting Calendar
--   5. Client Handling & Full PM Suite (Once-Off Staged Projects + Monthly Retainers,
--      Admin/Onboarding Fee, Software Setup Fee, Kanban Tasks, Time Tracker, Files)
--   6. ZAR Non-VAT Invoice Maker & Payments
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------- 1. Company Settings (Single Founder Workspace) ----------
create table if not exists public.company_settings (
  id text primary key default 'default',
  name text not null default 'Greenway Solutions',
  tagline text not null default 'Bringing ideas to life',
  founder_name text not null default 'Founder',
  email text not null default '',
  phone text not null default '',
  website text not null default '',
  address text not null default '',
  bank_name text not null default '',
  account_holder text not null default 'Greenway Solutions',
  account_number text not null default '',
  branch_code text not null default '',
  account_type text not null default 'Business Cheque',
  invoice_prefix text not null default 'GW-2026-',
  tax_notice text not null default 'Non-VAT Registered Vendor (Turnover under R1,000,000 threshold — No VAT charged)',
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  updated_at timestamptz not null default now()
);

insert into public.company_settings (id) values ('default') on conflict (id) do nothing;

-- ---------- 2. Contacts & Manual 11-Stage Sales Pipeline ----------
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company text not null,
  industry text not null default 'General',
  phone text not null default '',
  secondary_phone text not null default '',
  email text not null default '',
  website text not null default '',
  platform text not null default 'Google Maps' check (platform in ('Website', 'Google Maps', 'TikTok', 'Facebook', 'Manual')),
  handle text not null default '',
  tiktok_handle text not null default '',
  facebook_handle text not null default '',
  location text not null default '',
  rating numeric(3,1) not null default 0,
  review_count integer not null default 0,
  business_hours text not null default '',
  google_maps_url text not null default '',
  review_snippet text not null default '',
  likes integer not null default 0,
  followers integer not null default 0,
  extracted_info text not null default '',
  opportunity_flags text[] not null default '{}',
  heat_score text not null default 'Warm' check (heat_score in ('Hot', 'Warm', 'Cold')),
  save_date date not null default current_date,
  stage text not null default 'Uncontacted' check (stage in (
    'Uncontacted',
    '1st Outreach',
    '2nd Outreach',
    '3rd Outreach',
    'Replied',
    'Call',
    'Interested',
    'Offer',
    'Booked Meeting',
    'Won',
    'Lost / Ghosted'
  )),
  stage_changed_at timestamptz,
  -- Deal value is strictly captured starting at Offer stage (0 before Offer)
  deal_value_zar numeric(12,2) not null default 0,
  outbound_count integer not null default 0,
  last_outbound_at timestamptz,
  last_inbound_at timestamptz,
  lead_origin text not null default 'cold_outreach' check (lead_origin in ('cold_outreach', 'inbound_website', 'referral', 'existing_client')),
  batch_id text not null default '',
  batch_date date,
  offer_variant text not null default '',
  first_contacted_at timestamptz,
  first_reply_at timestamptz,
  meeting_at timestamptz,
  offer_at timestamptz,
  won_at timestamptz,
  lost_at timestamptz,
  lost_reason text not null default '',
  tier text not null default '' check (tier in ('', 'A', 'B', 'C', 'X')),
  digital_gap_score integer not null default 0,
  dealer_buy_score integer,
  niche_group text not null default '',
  door text not null default '',
  hook text not null default '',
  stock_count integer,
  proposal_requested_at timestamptz,
  opted_out boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe live-upgrade statements for existing databases
alter table public.contacts add column if not exists secondary_phone text not null default '';
alter table public.contacts add column if not exists tiktok_handle text not null default '';
alter table public.contacts add column if not exists facebook_handle text not null default '';
alter table public.contacts add column if not exists location text not null default '';
alter table public.contacts add column if not exists rating numeric(3,1) not null default 0;
alter table public.contacts add column if not exists review_count integer not null default 0;
alter table public.contacts add column if not exists business_hours text not null default '';
alter table public.contacts add column if not exists google_maps_url text not null default '';
alter table public.contacts add column if not exists review_snippet text not null default '';
alter table public.contacts add column if not exists stage_changed_at timestamptz;
alter table public.contacts add column if not exists lead_origin text not null default 'cold_outreach';
alter table public.contacts add column if not exists batch_id text not null default '';
alter table public.contacts add column if not exists batch_date date;
alter table public.contacts add column if not exists offer_variant text not null default '';
alter table public.contacts add column if not exists first_contacted_at timestamptz;
alter table public.contacts add column if not exists first_reply_at timestamptz;
alter table public.contacts add column if not exists meeting_at timestamptz;
alter table public.contacts add column if not exists offer_at timestamptz;
alter table public.contacts add column if not exists won_at timestamptz;
alter table public.contacts add column if not exists lost_at timestamptz;
alter table public.contacts add column if not exists lost_reason text not null default '';
-- V6 Execution Plan columns
alter table public.contacts add column if not exists tier text not null default '';
alter table public.contacts add column if not exists digital_gap_score integer not null default 0;
alter table public.contacts add column if not exists dealer_buy_score integer;
alter table public.contacts add column if not exists niche_group text not null default '';
alter table public.contacts add column if not exists door text not null default '';
alter table public.contacts add column if not exists hook text not null default '';
alter table public.contacts add column if not exists stock_count integer;
alter table public.contacts add column if not exists proposal_requested_at timestamptz;
alter table public.contacts add column if not exists opted_out boolean not null default false;
alter table public.contacts drop constraint if exists contacts_platform_check;
alter table public.contacts add constraint contacts_platform_check check (platform in ('Website', 'Google Maps', 'TikTok', 'Facebook', 'Manual'));
alter table public.contacts drop constraint if exists contacts_stage_check;
alter table public.contacts add constraint contacts_stage_check check (stage in (
  'Uncontacted','1st Outreach','2nd Outreach','3rd Outreach','Replied',
  'Call','Interested','Offer','Booked Meeting','Won','Lost / Ghosted'
));
alter table public.contacts drop constraint if exists contacts_lead_origin_check;
alter table public.contacts add constraint contacts_lead_origin_check check (lead_origin in ('cold_outreach', 'inbound_website', 'referral', 'existing_client'));
alter table public.contacts drop constraint if exists contacts_tier_check;
alter table public.contacts add constraint contacts_tier_check check (tier in ('', 'A', 'B', 'C', 'X'));

create index if not exists idx_contacts_stage on public.contacts(stage);
create index if not exists idx_contacts_save_date on public.contacts(save_date desc);

-- ---------- 3. Manual Outreach Messages & Unsent 4-Day Follow-Up Drafts ----------
create table if not exists public.outreach_messages (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts(id) on delete cascade,
  channel text not null default 'whatsapp' check (channel in ('whatsapp', 'email')),
  direction text not null check (direction in ('outbound', 'inbound')),
  -- 'unsent' = prepared by 4-day follow-up rule waiting for founder to copy, send & click Mark as Sent
  -- 'sent'   = manually sent by founder (outbound) or logged customer reply (inbound)
  status text not null default 'sent' check (status in ('sent', 'unsent')),
  subject text,
  body text not null,
  automation_note text,
  sent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_contact on public.outreach_messages(contact_id, sent_at desc);
create index if not exists idx_messages_unsent on public.outreach_messages(status) where status = 'unsent';

-- ---------- 4. Meeting Calendar ----------
create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.contacts(id) on delete set null,
  title text not null,
  meeting_date date not null,
  meeting_time text not null,
  duration_min integer not null default 30,
  channel text not null default 'Google Meet',
  link text not null default '',
  notes text not null default '',
  status text not null default 'Scheduled' check (status in ('Scheduled', 'Completed', 'Rescheduled', 'No-Show')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_meetings_date on public.meetings(meeting_date, meeting_time);

-- ---------- 5. Clients ----------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.contacts(id) on delete set null,
  name text not null,
  company text not null,
  email text not null default '',
  phone text not null default '',
  industry text not null default 'General',
  since date not null default current_date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 6. Projects (Once-Off Staged Projects OR Monthly Retainers + Fee Breakdown) ----------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  status text not null default 'Current' check (status in ('Current', 'Old')),
  billing_type text not null default 'once_off' check (billing_type in ('once_off', 'monthly_retainer')),
  summary text not null default '',
  start_date date not null default current_date,
  target_end_date date,
  -- Structured Commercial Pricing (Strictly ZAR, No Tax)
  admin_onboard_fee_zar numeric(12,2) not null default 0,
  software_setup_fee_zar numeric(12,2) not null default 0,
  project_fee_zar numeric(12,2) not null default 0,
  monthly_fee_zar numeric(12,2) not null default 0,
  billing_day integer check (billing_day between 1 and 28),
  retainer_status text default 'Active' check (retainer_status in ('Active', 'Paused', 'Ended')),
  last_invoiced_month text,
  -- Client-Facing Status Portal
  portal_enabled boolean not null default true,
  portal_message text not null default '',
  seo_pitched_at timestamptz,
  seo_accepted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.projects add column if not exists seo_pitched_at timestamptz;
alter table public.projects add column if not exists seo_accepted boolean not null default false;

create index if not exists idx_projects_client on public.projects(client_id);
create index if not exists idx_projects_status on public.projects(status);

-- ---------- 7. Staged Payments for Once-Off Projects ----------
create table if not exists public.project_payment_stages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  stage_order integer not null default 1,
  label text not null,
  amount_zar numeric(12,2) not null default 0,
  due_date date,
  status text not null default 'Pending' check (status in ('Pending', 'Invoiced', 'Paid')),
  created_at timestamptz not null default now()
);

create index if not exists idx_payment_stages_project on public.project_payment_stages(project_id, stage_order);

-- ---------- 8. Project Kanban Tasks ----------
create table if not exists public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  column_name text not null default 'Backlog' check (column_name in ('Backlog', 'In Progress', 'Review', 'Done')),
  priority text not null default 'Medium' check (priority in ('High', 'Medium', 'Low')),
  due_date date,
  client_visible boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_tasks_project on public.project_tasks(project_id);

-- ---------- 9. Project Time Tracking ----------
create table if not exists public.project_time_entries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  task_title text not null,
  entry_date date not null default current_date,
  duration_sec integer not null default 0,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_time_entries_project on public.project_time_entries(project_id);

-- ---------- 10. Project File Attachments (Store actual binaries in Supabase Storage bucket 'deliverables') ----------
create table if not exists public.project_attachments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  storage_path text,
  size_label text not null default '',
  mime_type text not null default 'application/octet-stream',
  uploaded_at date not null default current_date,
  client_visible boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- 11. ZAR Non-VAT Invoices & Line Items ----------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  client_id uuid not null references public.clients(id) on delete restrict,
  project_id uuid references public.projects(id) on delete set null,
  payment_stage_id uuid references public.project_payment_stages(id) on delete set null,
  is_retainer_invoice boolean not null default false,
  issue_date date not null default current_date,
  due_date date not null default current_date,
  status text not null default 'Draft' check (status in ('Draft', 'Sent', 'Paid', 'Overdue')),
  paid_date date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  description text not null,
  quantity numeric(10,2) not null default 1,
  unit_price_zar numeric(12,2) not null default 0
);

create index if not exists idx_invoices_status on public.invoices(status);

-- ---------- 11b. Client Quotes / Pricing Proposals (NOT Invoices) ----------
alter table public.company_settings add column if not exists quote_prefix text not null default 'QT-2026-';
alter table public.contacts add column if not exists secondary_phone text not null default '';
alter table public.contacts add column if not exists tiktok_handle text not null default '';
alter table public.contacts add column if not exists facebook_handle text not null default '';

create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  quote_number text not null unique,
  contact_id uuid references public.contacts(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  recipient_company text not null default '',
  recipient_name text not null default '',
  recipient_email text not null default '',
  recipient_phone text not null default '',
  title text not null default 'Project Pricing Quotation',
  billing_model text not null default 'once_off' check (billing_model in ('once_off', 'monthly_retainer', 'hybrid')),
  issue_date date not null default current_date,
  valid_until date not null default (current_date + interval '14 days')::date,
  status text not null default 'Pending' check (status in ('Draft', 'Pending', 'Sent', 'Accepted', 'Rejected', 'Declined', 'Expired')),
  terms text not null default 'This is a pricing quotation and NOT a tax invoice. Valid for 14 days from issue date.',
  notes text not null default '',
  converted_invoice_id uuid references public.invoices(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ensure existing quotes tables also accept Pending & Rejected statuses
alter table public.quotes drop constraint if exists quotes_status_check;
alter table public.quotes add constraint quotes_status_check check (status in ('Draft', 'Pending', 'Sent', 'Accepted', 'Rejected', 'Declined', 'Expired'));

create table if not exists public.quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  description text not null,
  billing_cycle text not null default 'once_off' check (billing_cycle in ('once_off', 'monthly')),
  quantity numeric(10,2) not null default 1,
  unit_price_zar numeric(12,2) not null default 0
);

create index if not exists idx_quotes_status on public.quotes(status);

-- ---------- 12. Activity / Follow-Up Log ----------
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  created_at timestamptz not null default now()
);

-- ---------- 13. Updated-At Trigger ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array['company_settings','contacts','meetings','clients','projects','invoices','quotes']
  loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I', tbl, tbl);
    execute format('create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()', tbl, tbl);
  end loop;
end $$;

-- ---------- 14. 4-Day No-Reply Auto-Follow-Up Function ----------
-- Call via supabase.rpc('run_four_day_followup_check') or schedule daily with pg_cron:
--   select cron.schedule('bos-4day-followup', '0 6 * * *', $$select public.run_four_day_followup_check();$$);
create or replace function public.run_four_day_followup_check()
returns integer
language plpgsql
security definer
as $$
declare
  rec record;
  next_stage text;
  draft_body text;
  first_name text;
  moved_count integer := 0;
begin
  for rec in
    select c.*
    from public.contacts c
    where c.stage in ('1st Outreach', '2nd Outreach')
      and c.last_outbound_at is not null
      and c.last_outbound_at <= now() - interval '4 days'
      and (c.last_inbound_at is null or c.last_inbound_at < c.last_outbound_at)
      and not exists (
        select 1 from public.outreach_messages m
        where m.contact_id = c.id and m.status = 'unsent'
      )
  loop
    next_stage := case when rec.stage = '1st Outreach' then '2nd Outreach' else '3rd Outreach' end;
    first_name := split_part(rec.name, ' ', 1);

    if next_stage = '2nd Outreach' then
      draft_body := format(
        'Hey %s — just bumping my earlier note about %s in case it got buried this week. Still keen for me to share that quick breakdown?',
        first_name, rec.company
      );
    else
      draft_body := format(
        'Hi %s — don''t want to crowd your inbox. Should I close the loop on %s for now, or is this something on your radar for next month?',
        first_name, rec.company
      );
    end if;

    update public.contacts
      set stage = next_stage
      where id = rec.id;

    insert into public.outreach_messages (contact_id, channel, direction, status, body, automation_note, sent_at)
    values (
      rec.id,
      case when rec.phone <> '' then 'whatsapp' else 'email' end,
      'outbound',
      'unsent',
      draft_body,
      format('4+ days with no reply → Auto-moved to %s & prepared UNSENT follow-up', next_stage),
      now()
    );

    insert into public.activity_logs (text)
    values (format('%s: 4 days no reply → Auto-moved to %s (Unsent follow-up ready)', rec.company, next_stage));

    moved_count := moved_count + 1;
  end loop;

  return moved_count;
end;
$$;

-- ---------- 15. Optional Single-Founder Full-State Snapshot Table (for instant BOS sync) ----------
-- Allows zero-dependency REST sync alongside normalized tables above.
create table if not exists public.bos_workspace_snapshot (
  id text primary key default 'founder-main',
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (configure auth.role() = 'authenticated' once Supabase Auth is enabled)
alter table public.company_settings enable row level security;
alter table public.contacts enable row level security;
alter table public.outreach_messages enable row level security;
alter table public.meetings enable row level security;
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.project_payment_stages enable row level security;
alter table public.project_tasks enable row level security;
alter table public.project_time_entries enable row level security;
alter table public.project_attachments enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_items enable row level security;
alter table public.activity_logs enable row level security;
alter table public.bos_workspace_snapshot enable row level security;

-- Founder Solo Workspace Policies (replace `using (true)` with `using (auth.role() = 'authenticated')` when adding login)
do $$
declare
  t text;
begin
  foreach t in array array[
    'company_settings','contacts','outreach_messages','meetings','clients',
    'projects','project_payment_stages','project_tasks','project_time_entries',
    'project_attachments','invoices','invoice_items','quotes','quote_items',
    'activity_logs','bos_workspace_snapshot'
  ]
  loop
    execute format('drop policy if exists "founder_full_access" on public.%I', t);
    execute format('create policy "founder_full_access" on public.%I for all using (true) with check (true)', t);
  end loop;
end $$;
