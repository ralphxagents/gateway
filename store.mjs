import {DatabaseSync} from 'node:sqlite'
import {mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
export const dir=fileURLToPath(new URL('./.usage/',import.meta.url))
export function openStore(folder=dir){
 mkdirSync(folder,{recursive:true,mode:0o700})
 const db=new DatabaseSync(join(folder,'agents.sqlite'))
 db.exec(`PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS agents(id TEXT PRIMARY KEY,owner TEXT,expires INTEGER,updated INTEGER,data TEXT);
 CREATE TABLE IF NOT EXISTS state(name TEXT PRIMARY KEY,value INTEGER);`)
 return db
}
export const clock=db=>db.prepare("SELECT value FROM state WHERE name='tick'").get()?.value||0
export function atomic(db,fn){
 db.exec('BEGIN IMMEDIATE')
 try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}
}
