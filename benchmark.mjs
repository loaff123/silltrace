import assert from 'node:assert/strict'
import {cpus} from 'node:os'
import {counts,curve,solve,thresholds} from './core.mjs'
import bay from './examples/bay.json' with {type:'json'}

// Independent, single-stage FIFO with row/column boundary checks.
function fill({width:w,height:h,z,neighbors,blocked,source},level) {
  const seen=new Uint8Array(z.length),q=new Int32Array(z.length)
  let n=0
  function add(i) {
    if(!seen[i]&&i!==blocked&&z[i]!==null&&z[i]<=level) {
      q[n++]=i
      seen[i]=1
    }
  }
  add(source)
  for(let k=0;k<n;k++){
    const v=q[k], x=v%w,y=Math.floor(v/w)
    for(let a=Math.max(0,y-1);a<=Math.min(h-1,y+1);a++)
      for(let b=Math.max(0,x-1);b<=Math.min(w-1,x+1);b++)
        if(neighbors===8||a===y||b===x) add(a*w+b)
  }
  return {seen,n}
}
function timed(f) {
  const start=performance.now(),out=f()
  return [out,+(performance.now()-start).toFixed(3)]
}
function paired(g,stages){
  const methods={
    height:()=>stages.map(x=>g.z.reduce((s,y)=>s+Number(y!==null&&y<=x),0)),
    single:()=>fill(g,159).n,
    fill:()=>stages.map(x=>fill(g,x).n),
    index:()=>{
      const query=curve(g,thresholds(g))
      return stages.map(query)
    }
  }
  const keys=Object.keys(methods),times={},values={},median={}
  for (const key of keys) {
    times[key]=[]
    values[key]=methods[key]()
  }
  for(let trial=0;trial<8;trial++){
    for(const key of keys){
      const [out,ms]=timed(methods[key])
      assert.deepEqual(out,values[key])
      times[key].push(ms)
    }
    keys.push(keys.shift())
  }
  for(const key of keys) {
    const a=times[key].slice().sort((a,b)=>a-b)
    median[key]=+((a[3]+a[4])/2).toFixed(3)
  }
  return {values,times,median}
}
function compare(g) {
  const stages=Array.from({length:101},(_,j)=>j*4-50)
  const {values:{height:heightOnly,single,fill:baseline,index:compiled},times,median}=paired(g,stages)
  const r=solve(g)
  const rows=stages.map((x,j)=>{
    assert.deepEqual(compiled[j],counts(g,r.levels,x))
    assert.equal(compiled[j].low,heightOnly[j])
    assert.equal(compiled[j].connected,baseline[j])
    const {seen}=fill(g,x)
    for(let i=0;i<seen.length;i++)assert.equal(!!seen[i],r.levels[i]!==null&&r.levels[i]<=x)
    return [x,heightOnly[j],baseline[j]]
  })
  const limit=r.levels[g.target]
  assert.equal(single,counts(g,r.levels,159).connected)
  assert.equal(fill(g,limit-1).seen[g.target],0)
  assert.equal(fill(g,limit).seen[g.target],1)
  const removed=r.path.slice(1,-1).filter(blocked=>!fill({...g,blocked},limit).seen[g.target])
  assert.deepEqual(removed,r.required)
  return {neighbors:g.neighbors,times,median,limit,removed,
    deletionChecks:r.path.length-2,overcounts:rows.filter(([,a,b])=>a>b).length,rows}
}
const checks=[4,8].map(neighbors=>compare({...bay,neighbors}))
let s=17408
const z=Array.from({length:512**2},()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)>>>16)%2000-1000)
const stress=[4,8].map(neighbors=>{
  const g={width:512,height:512,z,neighbors,source:0,target:z.length-1,blocked:null}
  const [r,ms]=timed(()=>solve(g))
  const first=r.levels[g.target]
  assert.equal(fill(g,first).seen[g.target],1)
  assert.equal(fill(g,first-1).seen[g.target],0)
  assert(ms<5000)
  return {neighbors,ms,first,steps:r.path.length-1,required:r.required.length}
})
const rssKiB=process.resourceUsage().maxRSS
assert(rssKiB<384*1024)
console.log(JSON.stringify({node:process.version,cpu:cpus()[0].model,rssKiB,checks,stress},null,2))
