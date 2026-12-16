import pg from 'pg';
const {Pool}=pg;
const schema=`
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  month TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS workspace_records (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  collection TEXT NOT NULL,
  record_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  payload JSONB NOT NULL,
  PRIMARY KEY (workspace_id, collection, record_id)
);`;
const collections=['employees','brands','processes','pods','assignments','rules','holidays','absences'];
let singleton;
export function postgresStore(url=process.env.DATABASE_URL||process.env.POSTGRES_URL) {
  if (!url) throw new Error('DATABASE_URL is not configured.');
  if (singleton) return singleton;
  const pool=new Pool({connectionString:url,max:2,idleTimeoutMillis:10000,connectionTimeoutMillis:10000});
  pool.on('error',()=>console.error('Idle database connection failed.'));
  let ready;
  async function initialize() {
    if (!ready) ready=(async()=>{
      const c=await pool.connect();
      try {
        await c.query('BEGIN');
        await c.query('SELECT pg_advisory_xact_lock(814927301)');
        await c.query(schema);
        await c.query('COMMIT');
      } catch (e) {await c.query('ROLLBACK');throw e;}
      finally {c.release();}
    })().catch(e=>{ready=null;throw e;});
    return ready;
  }
  singleton={
    async load(id) {
      await initialize();
      const c=await pool.connect();
      try {
        await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const meta=(await c.query('SELECT revision, month FROM workspaces WHERE id=$1',[id])).rows[0];
        if (!meta) {await c.query('COMMIT');return null;}
        const records=(await c.query('SELECT collection, record_id, payload FROM workspace_records WHERE workspace_id=$1 ORDER BY collection, position',[id])).rows;
        await c.query('COMMIT');
        const data={version:1,rosters:{}};
        for (const name of collections) data[name]=[];
        for (const r of records) {
          if (r.collection==='rosters') data.rosters[r.record_id]=r.payload;
          else if (collections.includes(r.collection)) data[r.collection].push(r.payload);
        }
        return {revision:meta.revision,workspace:{data,month:meta.month}};
      } catch (e) {await c.query('ROLLBACK');throw e;}
      finally {c.release();}
    },
    async save(id,payload,expected) {
      await initialize();
      const c=await pool.connect();
      try {
        await c.query('BEGIN');
        const result=expected===0
          ?await c.query('INSERT INTO workspaces (id, revision, month) VALUES ($1,1,$2) ON CONFLICT DO NOTHING RETURNING revision',[id,payload.month])
          :await c.query('UPDATE workspaces SET revision=revision+1, month=$2, updated_at=NOW() WHERE id=$1 AND revision=$3 RETURNING revision',[id,payload.month,expected]);
        if (!result.rowCount) {await c.query('ROLLBACK');return false;}
        await c.query('DELETE FROM workspace_records WHERE workspace_id=$1',[id]);
        const groups=collections.map(name=>[name,payload.data[name]]).concat([['rosters',Object.entries(payload.data.rosters).map(([key,value])=>({...value,id:key}))]]);
        for (const [name,items] of groups) {
          await c.query(`INSERT INTO workspace_records (workspace_id, collection, record_id, position, payload)
            SELECT $1, $2, value->>'id', ordinality::integer-1, value
            FROM jsonb_array_elements($3::jsonb) WITH ORDINALITY AS t(value, ordinality)`,[id,name,JSON.stringify(items)]);
        }
        await c.query('COMMIT');return true;
      } catch (e) {await c.query('ROLLBACK');throw e;}
      finally {c.release();}
    }
  };
  return singleton;
}
