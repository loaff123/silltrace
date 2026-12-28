import {readFileSync,statSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {counts,ascii,csv,report} from './core.mjs'
function read(path) {
  if (statSync(path).size>16*1024*1024) throw new Error('file too large')
  return JSON.parse(readFileSync(path,'utf8'),(_,v)=>v===0?0:v)
}
const [cmd,input,result,...rest]=process.argv.slice(2)
try {
  if (cmd==='demo'&&!input) {
    const g=read(new URL('./examples/bay.json',import.meta.url)),r=report(g)
    const blocked=r.required.find(i=>g.z[i]===r.firstCm)
    console.log(JSON.stringify({targetCm:g.z[g.target],firstCm:r.firstCm,steps:r.path.length-1,
      mandatory:r.required.length,at159cm:counts(g,r.levels,159),blocked,
      afterBlockCm:report({...g,blocked}).firstCm,eightCm:report({...g,neighbors:8}).firstCm},null,2))
  } else if (['solve','csv','asc','verify'].includes(cmd)&&input&&!rest.length&&!!result===(cmd==='verify')) {
    const g=read(input),r=report(g)
    if (cmd==='verify') {
      if (!isDeepStrictEqual(r,read(result))) throw new Error('Report mismatch')
      console.log(r.firstCm===null?'Verified · no route':'Verified '+r.firstCm+' cm')
    } else process.stdout.write(cmd==='asc'?ascii(g,r):cmd==='csv'?csv(g,r):JSON.stringify(r)+'\n')
  } else throw new Error('Use demo | solve grid.json | csv grid.json | asc grid.json | verify grid.json report.json')
} catch(e) {
  console.error(e.message)
  process.exitCode=1
}
