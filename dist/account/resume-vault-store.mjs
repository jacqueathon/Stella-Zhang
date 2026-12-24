// The session-bound client is supplied by the account page, never privileged keys.
export function resumeVaultRequest(client,userId,active){
  const guard=()=>{if(!active())throw Error('Account changed');};
  const table=()=>client.from('customer_resume_vault');
  const timeout=query=>query.abortSignal(AbortSignal.timeout(12000));
  return async ({read,expected,payload})=>{
    guard();
    if(read){
      const {data,error}=await timeout(table().select('revision,payload').eq('owner_id',userId).maybeSingle());
      guard();if(error)throw Error('Résumé vault unavailable');return data;
    }
    if(!Number.isSafeInteger(expected)||expected<0)throw Error('Invalid revision');
    const query=expected===0
      ? table().insert({owner_id:userId,payload,revision:1}).select('revision').single()
      : table().update({payload,revision:expected+1}).eq('owner_id',userId).eq('revision',expected).select('revision').maybeSingle();
    const {data,error}=await timeout(query);
    guard();if(error||!data)throw Error('Cloud changed; retry');return data;
  };
}

