create schema z83_repairs;
revoke all on schema z83_repairs from public,anon,authenticated,service_role;
create table z83_repairs.held (
 q int not null,id bigint not null, category text not null check(category in ('job','headline')),
 priority int not null, flags text[] not null check(cardinality(flags)>0),
 input_hash text not null, source_hash text, grouped_with text, captured timestamptz not null default now(),
 primary key(q,id)
);
create table z83_repairs.suggestions (
 q int not null,id bigint not null,method text not null, proposal jsonb not null,
 created timestamptz not null default now(),
 primary key(q,id), foreign key(q,id) references z83_repairs.held,
 check(method in ('intact_fields','source_lines','publisher_lead')),
 check(jsonb_typeof(proposal)='object' and not (proposal ? 'approved'))
);
alter table z83_repairs.held enable row level security;
alter table z83_repairs.suggestions enable row level security;
revoke all on all tables in schema z83_repairs from public,anon,authenticated,service_role;
