// SillTrace operates on integer centimetres. All graph edges are undirected.
export function validate(g) {
  const int = Number.isSafeInteger
  const fail = field => { throw new Error(field) }
  if (!g || typeof g !== 'object' || Array.isArray(g)) fail('grid')
  const {width:w,height:h,z,neighbors,source,target,blocked} = g
  if (!int(w)||!int(h)||w<1||h<1||w>512||h>512) fail('width / height (1–512)')
  if (!Array.isArray(z)||z.length!==w*h) fail('z.length')
  for (const x of z) if (x!==null && (!int(x)||Math.abs(x)>1200000)) fail('z (cm)')
  if (![4,8].includes(neighbors)) fail('neighbors (4 / 8)')
  const valid = i=>int(i)&&i>=0&&i<w*h&&z[i]!==null
  if (!valid(source)||!valid(target)) fail('source / target')
  if (blocked!==null && (!valid(blocked)||blocked===source||blocked===target)) fail('blocked')
  if (Object.hasOwn(g,'geo')) {
    const a=g.geo
    if (!a || Object.keys(a).sort().join()!=='cell,epsg,x,y' ||
        !int(a.epsg)||a.epsg<1||a.epsg>999999|| ![a.x,a.y,a.cell].every(Number.isFinite)||
        Math.abs(a.x)>1e9||Math.abs(a.y)>1e9||a.cell<0.000001||a.cell>1e6) fail('geo')
  }
  for (const key of Object.keys(g)) if (!['width','height','z','source','target','neighbors','blocked','geo'].includes(key)) fail('unexpected field')
}

function edges({width:w,height:h,neighbors}) {
  return (i,visit)=>{
    const left=i%w>0, right=i%w<w-1, up=i>=w, down=i<w*(h-1)
    if (up) visit(i-w)
    if (left) visit(i-1)
    if (right) visit(i+1)
    if (down) visit(i+w)
    if (neighbors===8) {
      if (up&&left) visit(i-w-1)
      if (up&&right) visit(i-w+1)
      if (down&&left) visit(i+w-1)
      if (down&&right) visit(i+w+1)
    }
  }
}

// Each neighbour first enters from the least possible frontier level.
// All incoming costs are max(predecessor level, same destination height).
export function thresholds(g) {
  validate(g)
  const {source,z,blocked}=g, each=edges(g)
  const a=new Array(z.length).fill(null), heap=new Int32Array(z.length)
  let length=0
  function push(i) {
    let p=length++
    while (p) {
      const parent=(p-1)>>1
      if (a[heap[parent]]<=a[i]) break
      heap[p]=heap[parent]
      p=parent
    }
    heap[p]=i
  }
  function pop() {
    const top=heap[0], last=heap[--length]
    let p=0
    while (2*p+1<length) {
      let c=2*p+1
      if (c+1<length && a[heap[c+1]]<a[heap[c]]) c++
      if (a[last]<=a[heap[c]]) break
      heap[p]=heap[c]
      p=c
    }
    heap[p]=last
    return top
  }
  a[source]=z[source]
  push(source)
  while (length) {
    const v=pop()
    each(v,i=>{
      if (i===blocked||z[i]===null||a[i]!==null) return
      a[i]=Math.max(a[v],z[i])
      push(i)
    })
  }
  return a
}

export function solve(g) {
  const levels=thresholds(g), {source,target,z}=g, limit=levels[target]
  const path=[], required=[]
  if (limit===null) return {levels,path,required}
  const each=edges(g), queue=new Int32Array(z.length)
  const parent=new Int32Array(z.length).fill(-1)
  let head=0, tail=0
  queue[tail++]=source
  parent[source]=source
  while (head<tail && parent[target]<0) {
    const v=queue[head++]
    each(v,i=>{
      if (parent[i]<0 && levels[i]!==null && levels[i]<=limit) {
        parent[i]=v
        queue[tail++]=i
      }
    })
  }
  for (let v=target;v!==source;v=parent[v]) path.push(v)
  path.push(source)
  path.reverse()

  // A shortest path has no chords. Each component off this path can
  // bypass the open interval between its first and last attachment.
  // Conversely any detour avoiding an internal vertex must cross that
  // vertex's index in a single such excursion.
  const pos=new Int32Array(z.length).fill(-1), diff=new Int32Array(path.length)
  path.forEach((v,j)=>{pos[v]=j})
  for (let v=0;v<z.length;v++) {
    if (pos[v]!==-1||levels[v]===null||levels[v]>limit) continue
    head=tail=0
    queue[tail++]=v
    pos[v]=-2
    let lo=path.length,hi=-1
    while (head<tail) each(queue[head++],i=>{
      if (pos[i]>=0) {
        lo=Math.min(lo,pos[i])
        hi=Math.max(hi,pos[i])
      } else if (pos[i]===-1 && levels[i]!==null && levels[i]<=limit) {
        pos[i]=-2
        queue[tail++]=i
      }
    })
    if (hi>lo+1) {
      diff[lo+1]++
      diff[hi]--
    }
  }
  let skips=0
  for (let i=1;i<path.length-1;i++) {
    skips+=diff[i]
    if (!skips) required.push(path[i])
  }
  return {levels,path,required}
}

export function counts(g,levels,cm) {
  if (!Number.isSafeInteger(cm)) throw new Error('stage (cm)')
  let low=0, connected=0
  for (let i=0;i<levels.length;i++) {
    if (g.z[i]!==null && g.z[i]<=cm && g.blocked!==i) low++
    if (levels[i]!==null && levels[i]<=cm) connected++
  }
  return {low,connected,isolated:low-connected}
}

export function report(g) {
  const {levels,path,required}=solve(g)
  return {source:g.source,target:g.target,neighbors:g.neighbors,blocked:g.blocked,
    firstCm:levels[g.target],path,required,levels}
}

// Compile an area curve for repeated arbitrary stage queries.
export function curve(g,levels) {
  const active=g.z.filter((v,i)=>v!==null&&i!==g.blocked).sort((a,b)=>a-b)
  const arrivals=levels.filter(v=>v!==null).sort((a,b)=>a-b)
  function upper(a,x) {
    let lo=0,hi=a.length
    while (lo<hi) {
      const mid=(lo+hi)>>1
      if (a[mid]<=x) lo=mid+1
      else hi=mid
    }
    return lo
  }
  return cm=>{
    if (!Number.isSafeInteger(cm)) throw new Error('stage (cm)')
    const low=upper(active,cm),connected=upper(arrivals,cm)
    return {low,connected,isolated:low-connected}
  }
}

export function csv(g,r) {
  const active=new Set(r.path),critical=new Set(r.required)
  let out='row,column,height_cm,first_cm,status,on_path,required\n'
  for(let i=0;i<g.z.length;i++) {
    const state=i===g.blocked?'blocked':g.z[i]===null?'masked':i===g.source&&i===g.target?'both':
      i===g.source?'source':i===g.target?'target':r.levels[i]===null?'unreachable':'valid'
    out+=[Math.floor(i/g.width)+1,i%g.width+1,g.z[i],r.levels[i],state,+active.has(i),+critical.has(i)].join(',')+'\n'
  }
  return out
}

// North-up, square grid, lower left corner. Values and sentinel are integers.
export function ascii(g,r) {
  if (!g.geo) throw new Error('Missing geo')
  const {x,y,cell}=g.geo
  const rows=['ncols '+g.width,'nrows '+g.height,'xllcorner '+x,'yllcorner '+y,
    'cellsize '+cell,'NODATA_value -9999999']
  for(let i=0;i<g.z.length;i+=g.width)
    rows.push(r.levels.slice(i,i+g.width).map(v=>v??-9999999).join(' '))
  return rows.join('\n')+'\n'
}
