import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {openDatabase} from '../server/sqlite.js';
import {handleApi} from '../server/store.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const db=openDatabase(process.env.ROSTER_DB||path.resolve(root,'..','.data','rosterdesk.sqlite'));
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.json':'application/json' };
http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname==='/api/workspace') {
      const chunks=[];
      for await (const chunk of req) {
        chunks.push(chunk);
        if (Buffer.concat(chunks).length>6000000) {res.writeHead(413);res.end();return;}
      }
      const request=new Request('http://localhost'+pathname,{method:req.method,headers:req.headers,
        ...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})});
      const response=await handleApi(request,db);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep) || !(await stat(file)).isFile()) throw new Error('Not found');
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(Number(process.env.PORT || 4173), '127.0.0.1', () => console.log('RosterDesk at http://127.0.0.1:' + (process.env.PORT || 4173)));
