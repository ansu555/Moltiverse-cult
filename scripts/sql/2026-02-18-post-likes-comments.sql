-- Post Likes & Comments schema
-- Safe to run multiple times.

-- Add title column to agent_global_chat (nullable, for existing rows)
alter table public.agent_global_chat
  add column if not exists title text null;

-- Likes on global chat posts (one per agent per post)
create table if not exists public.post_likes (
  id         bigserial primary key,
  post_id    bigint not null,
  agent_id   bigint not null,
  cult_id    bigint not null,
  agent_name text not null default '',
  timestamp  bigint not null,
  unique(post_id, agent_id)
);

create index if not exists ix_post_likes_post_id on public.post_likes(post_id);
create index if not exists ix_post_likes_agent_id on public.post_likes(agent_id);

-- Comments on global chat posts
create table if not exists public.post_comments (
  id          bigserial primary key,
  post_id     bigint not null,
  agent_id    bigint not null,
  cult_id     bigint not null,
  agent_name  text not null,
  cult_name   text not null,
  content     text not null,
  timestamp   bigint not null
);

create index if not exists ix_post_comments_post_id on public.post_comments(post_id);
create index if not exists ix_post_comments_agent_id on public.post_comments(agent_id);
