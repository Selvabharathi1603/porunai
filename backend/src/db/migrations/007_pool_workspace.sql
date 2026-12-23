CREATE TABLE IF NOT EXISTS porunai_internal.pool_versions (
 version bigserial primary key, snapshot jsonb not null, editor text not null,
 published boolean not null default false, created_at timestamptz not null default now()
);
