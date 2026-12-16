const collections=['employees','brands','processes','pods','assignments','rules','holidays','absences'];
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
async function workspaceId(request) {
  const token=(request.headers.get('Authorization')||'').replace(/^Bearer /,'');
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export function validPayload(payload) {
  const d=payload?.data;
  return Boolean(d && d.version===1 && /^\d{4}-(0[1-9]|1[0-2])$/.test(payload.month||'') &&
    collections.every(c=>Array.isArray(d[c]) && d[c].every(x=>x && typeof x.id==='string')) &&
    d.rosters && typeof d.rosters==='object' && !Array.isArray(d.rosters));
}
export async function handleApi(request,db) {
  const id=await workspaceId(request);
  if (!id) return json({error:'A workspace key is required.'},401);
  if (!db) return json({error:'Database unavailable.'},503);
  try {
    if (request.method==='GET') {
      if (db.load) {
        const result=await db.load(id);
        return result?json(result):json({error:'Workspace not found.'},404);
      }
      const result=await db.batch([
        db.prepare('SELECT revision, month FROM workspaces WHERE id = ?').bind(id),
        db.prepare('SELECT collection, record_id, payload FROM workspace_records WHERE workspace_id = ? ORDER BY collection, position').bind(id)
      ]);
      const meta=result[0].results[0];
      if (!meta) return json({error:'Workspace not found.'},404);
      const data={version:1,rosters:{}};
      for (const c of collections) data[c]=[];
      for (const r of result[1].results) {
        const item=JSON.parse(r.payload);
        if (r.collection==='rosters') data.rosters[r.record_id]=item;
        else if (collections.includes(r.collection)) data[r.collection].push(item);
      }
      return json({revision:meta.revision,workspace:{data,month:meta.month}});
    }
    if (request.method!=='PUT') return json({error:'Method not allowed.'},405);
    const text=await request.text();
    if (text.length>3000000) return json({error:'Workspace is too large.'},413);
    const body=JSON.parse(text), payload=body.workspace, expected=body.revision;
    if (!validPayload(payload)||!Number.isInteger(expected)||expected<0) return json({error:'Invalid workspace.'},400);
    if (db.save) {
      const saved=await db.save(id,payload,expected);
      return saved?json({revision:expected+1}):json({error:'Workspace changed in another tab. Reload the database version before saving.'},409);
    }
    const nonce=crypto.randomUUID(), now=new Date().toISOString();
    const first=expected===0
      ?db.prepare('INSERT OR IGNORE INTO workspaces (id, revision, month, write_token, updated_at) VALUES (?, 1, ?, ?, ?)').bind(id,payload.month,nonce,now)
      :db.prepare('UPDATE workspaces SET revision = revision + 1, month = ?, write_token = ?, updated_at = ? WHERE id = ? AND revision = ?').bind(payload.month,nonce,now,id,expected);
    const statements=[first,
      db.prepare('DELETE FROM workspace_records WHERE workspace_id = ? AND EXISTS (SELECT 1 FROM workspaces WHERE id = ? AND write_token = ?)').bind(id,id,nonce)];
    const groups=collections.map(c=>[c,payload.data[c]]).concat([['rosters',Object.entries(payload.data.rosters).map(([key,value])=>({...value,id:key}))]]);
    for (const [collection,items] of groups) {
      statements.push(db.prepare('INSERT INTO workspace_records (workspace_id, collection, record_id, position, payload) SELECT ?, ?, json_extract(value, \'$.id\'), CAST(key AS INTEGER), value FROM json_each(?) WHERE EXISTS (SELECT 1 FROM workspaces WHERE id = ? AND write_token = ?)').bind(id,collection,JSON.stringify(items),id,nonce));
    }
    const result=await db.batch(statements);
    if (!result[0].meta.changes) return json({error:'Workspace changed in another tab. Reload the database version before saving.'},409);
    return json({revision:expected+1});
  } catch (error) {
    console.error('Workspace database request failed',error?.message);
    return json({error:'The workspace could not be saved or loaded.'},500);
  }
}
