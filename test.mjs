import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync,mkdtempSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import bay from './examples/bay.json' with {type:'json'}
import pass from './examples/pass.json' with {type:'json'}
import {ascii,counts,curve,report,csv,validate} from './core.mjs'

const base=report(pass)
test('pass at equality',()=>{
  assert.equal(base.firstCm,90)
  assert.deepEqual(base.required,[4,5,6,7])
  assert.equal(report({...pass,blocked:5}).firstCm,150)
})
test('lower saddle with corner crossing',()=>{
  assert.equal(report({...pass,neighbors:8}).firstCm,90)
  const corner={...pass,z:[0,null,null,0],width:2}
  assert.equal(report(corner).firstCm,null)
  assert.equal(report({...corner,neighbors:8}).firstCm,0)
})
test('do not wrap edges',()=>{
  const r=report({...pass,z:[null,null,null,0,0,null,null,null],source:3,target:4})
  assert.deepEqual(r.path,[])
  assert.deepEqual(r.required,[])
})
test('multiple shortest paths on a flat grid',()=>{
  const r=report({...pass,z:Array(8).fill(-25),target:7})
  assert.deepEqual(r.required,[])
  assert.equal(r.firstCm,-25)
  assert.equal(r.path.length,5)
})
test('longer alternative removes a shortest-path bottleneck',()=>{
  const r=report({...pass,z:Array(8).fill(1)})
  assert.deepEqual(r.path,[0,1,2,3])
  assert.deepEqual(r.required,[])
})
test('source controls threshold',()=>{
  const r=report({...pass,source:2})
  assert.equal(r.firstCm,150)
  assert.deepEqual(r.path,[2,3])
})
test('identical endpoints',()=>{
  const r=report({...pass,target:0})
  assert.deepEqual(r.path,[0])
  assert.deepEqual(r.required,[])
})
test('Bay exclusion changes threshold',()=>{
  const r=report(bay)
  assert.deepEqual(counts(bay,r.levels,159),{low:10645,connected:8920,isolated:1725})
  assert.equal(r.firstCm,160)
  assert.equal(r.required.length,11)
  assert.equal(report({...bay,blocked:4366}).firstCm,166)
  assert.equal(report({...bay,blocked:1520}).firstCm,169)
  assert.equal(report({...bay,neighbors:8}).firstCm,158)
})
test('masked and excluded cells absent from curve',()=>{
  const g={...pass,z:[0,0,null,0,0,0,0,0],blocked:6}
  const r=report(g)
  const at=curve(g,r.levels)
  assert.deepEqual(at(0),{low:6,connected:4,isolated:2})
  assert.deepEqual(at(-1),{low:0,connected:0,isolated:0})
  assert.deepEqual(at(10),counts(g,r.levels,10))
  assert.throws(()=>at(0.1))
  assert.throws(()=>counts(g,r.levels,NaN))
})
test('CSV keeps zeroes and one-based indices',()=>{
  const out=csv(pass,base).trim().split('\n')
  assert.equal(out.length,9)
  assert.equal(out[1],'1,1,0,0,source,1,0')
  assert.equal(out[7],'2,3,90,90,valid,1,1')
})
for(const edit of [{width:0},{height:513},{neighbors:'8'},{z:[]},{z:Array(8).fill(0.4)},
  {z:Array(8).fill(null)},{target:8},{blocked:0},{blocked:3},{blocked:undefined},{source:-1},{extra:true}])
  test('invalid '+Object.keys(edit)[0]+' '+String(Object.values(edit)[0]),()=>{
    assert.throws(()=>validate({...pass,...edit}))
  })

const cli=(...args)=>spawnSync(process.execPath,['cli.mjs',...args],{encoding:'utf8'})
test('CLI catches corrupted report',()=>{
  const p=cli('verify','examples/pass.json','evidence/damaged.json')
  assert.equal(p.status,1)
  assert.match(p.stderr,/Report mismatch/)
})
test('negative zero round trip and unreachable target',()=>{
  const dir=mkdtempSync(join(tmpdir(),'check-'))
  const grid=join(dir,'case.json'),out=join(dir,'out.json')
  writeFileSync(grid,'{"width":3,"height":1,"source":-0,"target":2,"neighbors":4,"blocked":null,"z":[-0,null,1]}')
  const p=cli('solve',grid)
  assert.equal(p.status,0)
  writeFileSync(out,p.stdout)
  const v=cli('verify',grid,out)
  assert.equal(v.status,0)
  assert.match(v.stdout,/no route/)
})
test('demo output stays reproducible',()=>{
  assert.equal(cli('demo').stdout,readFileSync('evidence/demo.json','utf8'))
})
test('only grids with geometry export ASCII, including a distinct mask',()=>{
  assert.equal(cli('asc','examples/pass.json').status,1)
  const invalid=[null,{x:1,y:2,cell:0,epsg:26910},{...bay.geo,epsg:'26910'},{...bay.geo,url:'a'}]
  for(const geo of invalid)assert.throws(()=>validate({...bay,geo}))
  const a=cli('asc','examples/bay.json').stdout.trim().split('\n')
  const masked={...pass,blocked:5,geo:bay.geo}
  assert.match(ascii(masked,report(masked)),/10 -9999999 /)
  assert.equal(a.length,126)
  assert.equal(a[4],'cellsize 30')
  assert.equal(a[36].split(' ')[21],'160')
})
