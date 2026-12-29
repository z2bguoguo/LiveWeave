import { readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import {groups,site} from './nav.mjs'
const root='.vitepress/dist/'
const map=readFileSync(root+'sitemap.xml','utf8')
const index=readFileSync(root+'llms.txt','utf8')
const full=readFileSync(root+'llms-full.txt','utf8')
let pages=0,links=0
for(const prefix of ['', 'en/']){
  for(const name of ['index', ...groups.flatMap(g=>g[2].map(p=>p[0]))]){
    const route=prefix+name
    const html=readFileSync(root+route+'.html','utf8')
    assert(html.includes('<title>'),route)
    for (const [,url] of html.matchAll(/(?:href|src)="(\/[^"]+)"/g)){
      assert(url.startsWith('/LiveWeave/'),route+' outside base: '+url)
      const file=decodeURIComponent(url.slice('/LiveWeave/'.length).split(/[?#]/)[0])
      assert(existsSync(root+file+(!file||file.endsWith('/')?'index.html':'')),route+': '+url)
      links++
    }
    if(name!=='index'){
      assert(map.includes(site+route+'.html'),route+' missing in sitemap')
      assert(index.includes(site+route+'.md'),route+' missing in llms.txt')
      assert(full.includes(site+route+'.html'),route+' missing in llms-full.txt')
      const md=readFileSync(root+route+'.md','utf8')
      for (const [,example] of md.matchAll(/```json\n([\s\S]*?)```/g))JSON.parse(example)
    }
    pages++
  }
}
console.log('Verified',pages,'pages and',links,'internal references')
