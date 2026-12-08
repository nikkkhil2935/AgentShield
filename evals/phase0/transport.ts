import type { Transport } from './experiment.js';
const endpoint='https://generativelanguage.googleapis.com/v1beta/decisions';
export function createRestTransport(key:string, fetcher:typeof fetch=fetch):Transport {
 if(!key.trim())throw new Error('missing_key');
 return async(req,signal)=>{
  const response=await fetcher(endpoint,{method:'POST',redirect:'error',headers:{'x-goog-api-key':key,'content-type':'application/json'},body:JSON.stringify({model:'gemini-decision-1',input:req.input,questions:req.questions}),signal});
  const status=response.status;
  if(status>=300&&status<400)throw new Error('provider_redirect');
  if(status===400)throw new Error('provider_bad_request');
  if(status===401||status===403)throw new Error('provider_auth');
  if(status===429)throw new Error('provider_rate_limit');
  if(status>=500)throw new Error('provider_server_error');
  if(!response.ok)throw new Error('request_failed');
  try{return await response.json()}catch{throw new Error('invalid_response')}
 };
}
