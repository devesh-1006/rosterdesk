import {handleApi} from '../server/store.js';
import {postgresStore} from '../server/postgres.js';
export default async function handler(req,res) {
  try {
    const db=postgresStore();
    const headers=new Headers();
    for (const [key,value] of Object.entries(req.headers)) if (value!==undefined) headers.set(key,Array.isArray(value)?value.join(','):value);
    const request=new Request('https://rosterdesk.local/api/workspace',{
      method:req.method,headers,
      ...(['GET','HEAD'].includes(req.method)?{}:{body:typeof req.body==='string'?req.body:JSON.stringify(req.body??{})})
    });
    const response=await handleApi(request,db);
    for (const [key,value] of response.headers) res.setHeader(key,value);
    res.status(response.status).send(await response.text());
  } catch {
    res.status(503).json({error:'Database is not configured or is temporarily unavailable.'});
  }
}
