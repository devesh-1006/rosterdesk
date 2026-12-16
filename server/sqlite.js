import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
export function openDatabase(filename) {
  if (filename!==':memory:') mkdirSync(path.dirname(filename),{recursive:true});
  const sqlite=new DatabaseSync(filename);
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(readFileSync(new URL('../drizzle/0000_workspace.sql',import.meta.url),'utf8'));
  class Statement {
    constructor(sql,args=[]) {this.sql=sql;this.args=args;}
    bind(...args) {return new Statement(this.sql,args);}
    run() {
      const stmt=sqlite.prepare(this.sql);
      if (/^\s*SELECT/i.test(this.sql)) return {results:stmt.all(...this.args),meta:{changes:0}};
      const result=stmt.run(...this.args);
      return {results:[],meta:{changes:Number(result.changes)}};
    }
  }
  return {
    prepare:sql=>new Statement(sql),
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {const result=statements.map(s=>s.run());sqlite.exec('COMMIT');return result;}
      catch (e) {sqlite.exec('ROLLBACK');throw e;}
    },
    close:()=>sqlite.close()
  };
}
