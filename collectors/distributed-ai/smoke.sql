-- Database-owner integration smoke test. All test enrolments, jobs and toggles roll back.
-- Run only on an empty, disabled pilot before any real worker is enrolled.
begin;
do $$
declare z uuid:=gen_random_uuid(); j uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); o uuid:=gen_random_uuid();
 e jsonb; a jsonb; q jsonb; q2 jsonb; done jsonb;
 event_id bigint; article_id bigint;
 r jsonb:='{"signals":[{"label":"data","quote":"data analytics"}],"questions":[],"uncertainties":[]}';
begin
 if (select enabled from hydra_ai_pilot.control where singleton) or exists(select 1 from hydra_ai_pilot.nodes) or exists(select 1 from hydra_ai_pilot.jobs) then raise exception 'Smoke requires empty paused pilot'; end if;
 insert into auth.users(id,email,aud,role) values
 (z,z||'@example.invalid','authenticated','authenticated'),
 (j,j||'@example.invalid','authenticated','authenticated'),
 (p,p||'@example.invalid','authenticated','authenticated'),
 (o,o||'@example.invalid','authenticated','authenticated');
 insert into hydra_ai_pilot.nodes(owner_id,name,kinds,producer,enabled) values
 (z,'zal',array['article','event'],false,true),(j,'jordan',array['event','article'],false,true),(p,'producer',array[]::text[],true,true);
 e:='{"kind":"event","public_attested":true,"input":{"source_id":"synthetic-event","source_url":"https://ics.uci.edu/pilot-fixture","title":"Synthetic data analytics workshop","source_excerpt":"Learn data analytics.","source_date":"synthetic"}}';
 a:='{"kind":"article","public_attested":true,"input":{"source_id":"synthetic-article","source_url":"https://figma.com/pilot-fixture","title":"Synthetic research programme","source_excerpt":"Research programme example.","source_date":"synthetic"}}';
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',o::text,true);
 begin
  perform public.hydra_ai_pilot('status','{}');
  raise exception 'Ordinary account was granted access';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',p::text,true);
 begin
  perform public.hydra_ai_pilot('enqueue',e);
  raise exception 'Paused enqueue accepted';
 exception when raise_exception then if sqlerrm<>'Pilot paused' then raise; end if; end;
 execute 'reset role';
 update hydra_ai_pilot.control set enabled=true;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',p::text,true);
 q:=public.hydra_ai_pilot('enqueue',e); event_id:=(q->>'id')::bigint;
 q:=public.hydra_ai_pilot('enqueue',e); if q->>'deduplicated'<>'true' or (q->>'id')::bigint<>event_id then raise exception 'Deduplication failed';end if;
 q:=public.hydra_ai_pilot('enqueue',a);article_id:=(q->>'id')::bigint;
 begin
  perform count(*) from hydra_ai_pilot.jobs;
  raise exception 'Direct table read allowed';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',j::text,true);
 q:=public.hydra_ai_pilot('claim','{"primary_model":"j-primary","verify_model":"j-verify"}');
 if (q->>'id')::bigint is distinct from event_id then raise exception 'Wrong preferred event worker';end if;
 perform set_config('request.jwt.claim.sub',z::text,true);
 q2:=public.hydra_ai_pilot('claim','{"primary_model":"z-primary","verify_model":"z-verify"}');
 if (q2->>'id')::bigint is distinct from article_id then raise exception 'Wrong preferred article worker';end if;
 begin
  perform public.hydra_ai_pilot('finish',jsonb_build_object('id',event_id,'lease_token',q->>'lease_token','result',r,'elapsed_ms',42));
  raise exception 'Wrong worker could finish lease';
 exception when insufficient_privilege then null;end;
 perform public.hydra_ai_pilot('fail',jsonb_build_object('id',article_id,'lease_token',q2->>'lease_token','reason','inference'));
 perform set_config('request.jwt.claim.sub',j::text,true);
 done:=public.hydra_ai_pilot('finish',jsonb_build_object('id',event_id,'lease_token',q->>'lease_token','result',r,'elapsed_ms',42));
 if done->>'status'<>'waiting_for_verification' then raise exception 'No verification stage';end if;
 perform set_config('request.jwt.claim.sub',z::text,true);
 q:=public.hydra_ai_pilot('claim','{"primary_model":"z-primary","verify_model":"j-primary"}');
 if q is not null then raise exception 'Same model may verify';end if;
 q:=public.hydra_ai_pilot('claim','{"primary_model":"z-primary","verify_model":"z-verify"}');
 if q->>'stage' is distinct from 'verify' then raise exception 'No independent verification';end if;
 done:=public.hydra_ai_pilot('finish',jsonb_build_object('id',q->>'id','lease_token',q->>'lease_token','result',r,'elapsed_ms',42));
 if done->>'status'<>'needs_review' then raise exception 'Unexpected verdict';end if;
 perform set_config('request.jwt.claim.sub',p::text,true);
 done:=public.hydra_ai_pilot('review',jsonb_build_object('id',event_id));
 if done->>'status'<>'needs_review' then raise exception 'Review not available';end if;
 execute 'reset role';
 -- Make the article eligible for fallback; emulate a PC disconnect.
 update hydra_ai_pilot.jobs set available_at=now()-interval '1 second',fallback_at=now()-interval '1 second' where id=article_id;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',j::text,true);
 q:=public.hydra_ai_pilot('claim','{"primary_model":"j-primary","verify_model":"j-verify"}');
 if (q->>'id')::bigint is distinct from article_id then raise exception 'Fallback failed';end if;
 execute 'reset role';
 update hydra_ai_pilot.jobs set lease_until=now()-interval '1 second' where id=article_id;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',z::text,true);
 q2:=public.hydra_ai_pilot('claim','{"primary_model":"z-primary","verify_model":"z-verify"}');
 if (q2->>'id')::bigint is distinct from article_id or q2->>'lease_token'=q->>'lease_token' then raise exception 'Recovery failed';end if;
 perform set_config('request.jwt.claim.sub',j::text,true);
 begin
  perform public.hydra_ai_pilot('fail',jsonb_build_object('id',article_id,'lease_token',q->>'lease_token','reason','inference'));
  raise exception 'Stale lease accepted';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',z::text,true);
 perform public.hydra_ai_pilot('fail',jsonb_build_object('id',article_id,'lease_token',q2->>'lease_token','reason','inference'));
 execute 'reset role';
 if (select status from hydra_ai_pilot.jobs where id=article_id)<>'dead' then raise exception 'Retry exhaustion failed';end if;
end $$;
select 'PASS: rollback-only access, pause, dedupe, preference, independent review, fallback, stale lease, retry cap' as result;
rollback;
