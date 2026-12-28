-- Existing networking-ai-dev only. Preserve the current function, grants and paired device.
do $change$
declare
  original text := pg_get_functiondef('lab_gateway.upload(text,text,jsonb)'::regprocedure);
  old_rule text := '^qwen2[.]5:14b@[a-f0-9]{12,64}$';
  new_rule text := '^[A-Za-z0-9][A-Za-z0-9_./-]{0,95}:[A-Za-z0-9][A-Za-z0-9_.-]{0,63}@[a-f0-9]{12,64}$';
begin
  if position(new_rule in original)>0 then return; end if;
  if position(old_rule in original)=0 then raise exception 'Review uploader before migration'; end if;
  execute replace(original,old_rule,new_rule);
end
$change$;
