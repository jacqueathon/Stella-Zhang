-- Development project only. Lets the lab record runs written by the official qwen4:35b-a3b as well as qwen2.5:14b.
-- Changes one pattern in the existing function and stops if that pattern is not there.
do $migration$
declare
 def text:=pg_get_functiondef('lab_gateway.upload(text,text,jsonb)'::regprocedure);
 old text:=$p$'^qwen2[.]5:14b@[a-f0-9]{12,64}$'$p$;
begin
 if length(def)-length(replace(def,old,''))<>length(old) then raise exception 'Unexpected function'; end if;
 execute replace(def,old,$p$'^(qwen2[.]5:14b|qwen4:35b-a3b)@[a-f0-9]{12,64}$'$p$);
end $migration$;
