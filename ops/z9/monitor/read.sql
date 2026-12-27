-- Operator only. Never treat a stale report as current activity.
select freshness, enabled, seen_at at time zone 'America/Tijuana' as last_local,
       snapshot->>'version' as installed_worker,
       snapshot->>'state' as recorded_state,snapshot->>'phase' as recorded_phase,
       to_timestamp((snapshot->>'job_epoch')::bigint) as last_job_change,
       to_timestamp((snapshot->>'report_epoch')::bigint) as last_report,
       snapshot->'last_review' as reviewable, snapshot->'last_held' as held,
       snapshot->'grounded' as failed_grounding,snapshot->'specific' as failed_specificity,
       snapshot->'useful' as failed_usefulness,snapshot->'personal_safe' as failed_personal_safety,
       snapshot->'ollama' as ollama_reachable,snapshot->'vram_mib' as resident_mib,
       model.name,((snapshot->>'installed')::int & model.bit)>0 as installed,
       ((snapshot->>'loaded')::int & model.bit)>0 as resident
from z2_monitor.status
cross join (values ('qwen2.5:14b',1),('gemma4:12b',2),('gpt-oss:20b',4)) model(name,bit);
