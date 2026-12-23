import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
export function openStore(path){
  const conn=new DatabaseSync(path);
  conn.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;');
  const folder=new URL('../drizzle/',import.meta.url);
  conn.exec('CREATE TABLE IF NOT EXISTS applied_migration(name TEXT PRIMARY KEY)');
  function transaction(fn){
    conn.exec('BEGIN IMMEDIATE');
    try{const result=fn();conn.exec('COMMIT');return result}
    catch(e){conn.exec('ROLLBACK');throw e}
  }
  for(const file of readdirSync(folder).filter(n=>n.endsWith('.sql')).sort()){
    if(!conn.prepare('SELECT 1 FROM applied_migration WHERE name=?').get(file)){
      transaction(()=>{
        conn.exec(readFileSync(new URL(file,folder),'utf8'));
        conn.prepare('INSERT INTO applied_migration VALUES(?)').run(file)
      })
    }
  }
  return {
    prepare(query){
      const st=conn.prepare(query);
      function bind(...args){
        return {
          bind,first:()=>st.get(...args),all:()=>({results:st.all(...args)}),run:()=>st.run(...args)
        }
      }
      return bind()
    },
    batch:group=>transaction(()=>group.map(s=>s.run())),
    close:()=>conn.close()
  }
}
