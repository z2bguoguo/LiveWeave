import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { groups, repo, site } from './nav.mjs'

const index = [
  '# LiveWeave', '',
  '> Local visual automation for Bilibili live events, game capture and OBS overlays. The dashboard uses Chinese labels.',
  '', '## Project', '',
  '- [Repository](' + repo + ')',
  '- [AI code map](' + repo + '/blob/main/llm.md)',
  '- [Contributing](' + repo + '/blob/main/CONTRIBUTING.md)',
  '- [Full text](' + site + 'llms-full.txt)'
]
const full = []
mkdirSync("public/en",{recursive:true})
for (const prefix of ['', 'en/']) {
  index.push('',prefix ? '## English' : '## 简体中文','')
  for (const [name] of groups.flatMap(g => g[2])) {
    const route = prefix + name
    const md = readFileSync(route + '.md','utf8').trim()
    if (!md.startsWith('# ')) throw Error('Missing page title: ' + route)
    const title = md.split('\n')[0].slice(2)
    index.push('- [' + title + '](' + site + route + '.md)')
    writeFileSync('public/' + route + '.md', md.replace(/\]\(\.\/([\w-]+)\)/g, '](./$1.md)').replace(/\]\(\/llms/g, '](' + site + 'llms') + '\n')
    full.push('Source: ' + site + route + '.html\n\n' + md.replace(/\]\(\.\/([\w-]+)\)/g, '](' + site + prefix + '$1.html)').replace(/\]\(\/llms/g, '](' + site + 'llms'))
  }
}
writeFileSync('public/llms.txt', index.join('\n')+'\n')
writeFileSync('public/llms-full.txt', full.join('\n\n---\n\n')+'\n')
