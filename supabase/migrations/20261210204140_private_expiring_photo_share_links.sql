create table public.photo_share_links (
 token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
 evidence_id uuid not null references public.evidences(id) on delete cascade,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 created_by uuid not null,
 storage_path text,
 external_url text,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '72 hours'),
 check (expires_at>created_at and expires_at<=created_at+interval '72 hours'),
 check ((storage_path is not null and external_url is null and storage_path like workspace_id::text||'/%') or (storage_path is null and external_url like 'https://%'))
);
alter table public.photo_share_links enable row level security;
revoke all on public.photo_share_links from public, anon, authenticated;
grant select,insert,delete on public.photo_share_links to service_role;
create index photo_share_links_expiry_idx on public.photo_share_links(expires_at);
create index photo_share_links_evidence_idx on public.photo_share_links(evidence_id);
