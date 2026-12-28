import {validate,report,csv,ascii,counts,thresholds} from './core.mjs'
import {drawMap,drawProfile} from './map.mjs'
const $=id=>document.getElementById(id)
let zh=false,bay,g,r,selected,hit,isBay,oldLevel
const t=(a,b)=>zh?b:a
const metres=v=>v===null?'—':(v/100).toFixed(2)+' m'
const pos=i=>'R'+(Math.floor(i/g.width)+1)+' C'+(i%g.width+1)
const stage=()=>Number($('stage').value)
const usable=i=>g.z[i]!==null&&i!==g.blocked
const set=(id,v)=>$(id).textContent=v
const on=(id,fn)=>$(id).onclick=fn

function localise(){
  document.documentElement.lang=zh?'zh-CN':'en'
  document.title='SillTrace · '+t('Terrain connectivity','地形连通性')
  set('lang',t('简体中文','English'))
  for(const e of document.querySelectorAll('[data-t]'))e.textContent=e.dataset.t.split('|')[+zh]
  for(const [id,name] of [['stage',t('Stage in cm','水位厘米')],['required',t('Required cells','必经格')],['file',t('Grid file','网格文件')],['map',t('Terrain, arrow keys to inspect','地形图，方向键查看')]])$(id).setAttribute('aria-label',name)
}
function draw(){
  hit=drawMap($('map'),g,r,stage(),selected,$('route').checked,isBay)
  drawProfile($('profile'),g,r,stage())
}
function inspect(i){
  selected=i
  $('row').value=Math.floor(i/g.width)+1
  $('col').value=i%g.width+1
  const info=usable(i)?t('Ground ','地面 ')+metres(g.z[i])+t(' · First ',' · 连通 ')+metres(r.levels[i]):t('Excluded','已排除')
  set('readout',pos(i)+' · '+info)
  for(const id of ['target','source'])$(id).disabled=!usable(i)
  $('block').disabled=!usable(i)||i===g.target||i===g.source
  set('block',g.blocked===null?t('Exclude cell','排除此格'):t('Move exclusion','移动排除格'))
  draw()
}
function moveStage(v){
  $('stage').value=v
  const cm=stage(), n=counts(g,r.levels,cm)
  for (const k of Object.keys(n)) set(k,n[k].toLocaleString('en-US'))
  document.querySelectorAll('i').forEach((e,j)=>e.style.width=100*(j?n.isolated:n.connected)/g.z.length+'%')
  const reached=r.firstCm!==null&&r.firstCm<=cm
  set('status',reached?t('Connected','已连通'):t('Disconnected','未连通'))
  $('status').classList.toggle('on',reached)
  set('stageOut',metres(cm))
  $('stage').setAttribute('aria-valuetext',metres(cm))
  draw()
}
function selectionLabel(){
  const id=$('required').value
  set('simulate',g.blocked!==null?t('Restore excluded cell','恢复排除格'):
    id?t('Exclude ','排除 ')+pos(Number(id)):t('No required cell','没有必经格'))
}
function refresh(cm=stage(),focus=g.target,preserve=''){
  r=report(g)
  const noPath=r.firstCm===null
  oldLevel=g.blocked===null?r.firstCm:thresholds({...g,blocked:null})[g.target]
  set('location',isBay?t('San Francisco Bay · USGS 3DEP','旧金山湾 · USGS 3DEP'):t('Custom terrain','自定义地形'))
  set('meta',g.width+' × '+g.height+(isBay?t(' · 30 m grid · NAVD88',' · 30 米网格 · NAVD88'):t(' · User grid',' · 自定义网格'))+
    t(' · Static test, not a flood forecast.',' · 静态连通性测试，不用于洪水预报。'))
  $('asc').hidden=!g.geo
  if(g.geo)set('asc',t('First cm','连通厘米')+' · EPSG:'+g.geo.epsg+' ASC ↓')
  $('diag').checked=g.neighbors===8
  $('row').max=g.height
  $('col').max=g.width
  let lo=Infinity,hi=-Infinity
  for(const v of g.z)if(v!==null){lo=Math.min(lo,v);hi=Math.max(hi,v)}
  $('stage').min=lo-1
  $('stage').max=hi
  set('min',metres(lo-1))
  set('max',metres(hi))
  set('first',noPath?t('No route','无路径'):metres(r.firstCm))
  set('summary','A '+pos(g.source)+' → B '+pos(g.target)+t(' · B ground ',' · B 高程 ')+metres(g.z[g.target]))
  $('jump').disabled=$('below').disabled=noPath
  set('num',r.required.length)
  set('explain',noPath?t('No route even at the highest stage.','最高水位仍无路径。'):
    r.required.length?t('Every route at first connection uses these cells. Test one exclusion at a time.','首次连通时所有路径都经过这些格。每次可排除一格。'):
    t('No internal cell is required on all first routes.','首次连通时没有必经的内部格点。'))
  const pick=$('required')
  pick.replaceChildren()
  const choices=r.required.length>500?[...r.required.slice(0,499),r.required.find(i=>g.z[i]===r.firstCm)??r.required[499]]:r.required
  if(r.required.length>500)set('explain',$('explain').textContent+t(' Showing a subset. CSV lists all.',' 此处显示部分格点，CSV 含全部。'))
  for (const i of new Set(choices))pick.add(new Option(pos(i)+' · '+metres(g.z[i]),String(i)))
  if(choices.length)pick.value=String(choices.find(i=>g.z[i]===r.firstCm)??choices[0])
  if(preserve && choices.includes(Number(preserve)))pick.value=preserve
  pick.hidden=!choices.length
  pick.style.display=choices.length?'block':'none'
  $('simulate').disabled=g.blocked===null&&!choices.length
  selectionLabel()
  set('delta',g.blocked===null?'':t('Excluded ','排除 ')+pos(g.blocked)+t(' · First ',' · 连通水位 ')+metres(oldLevel)+' → '+metres(r.firstCm))
  set('steps',noPath?'—':(r.path.length-1)+t(' steps · m',' 步 · 米'))
  $('profile').hidden=noPath
  $('profile').style.display=noPath?'none':'block'
  $('profile').setAttribute('aria-label',t('Route elevation, highest point ','沿途最高高程 ')+metres(r.firstCm))
  moveStage(cm)
  inspect(focus)
  set('error',bay?'':t('Grid unavailable. Bay reset disabled. Reload to retry.','湾区网格加载失败，还原样区不可用。刷新可重试。'))
}
function load(grid,sample){
  validate(grid)
  g={...grid}
  isBay=sample
  $('route').checked=true
  refresh(sample?159:g.z[g.target])
}
function change(mod){
  g={...g,...mod}
  refresh(stage(),selected)
}
function download(name,data){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type:name.endsWith('.csv')?'text/csv':name.endsWith('.asc')?'text/plain':'application/json'}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
on('export',()=>download('cells.csv',csv(g,r)))
on('report',()=>download('report.json',JSON.stringify(r)+'\n'))
on('asc',()=>download('first-cm-EPSG-'+g.geo.epsg+'.asc',ascii(g,r)))
on('input',()=>download('grid.json',JSON.stringify(g)+'\n'))
on('reset',()=>load(bay,true))
on('target',()=>change({target:selected}))
on('source',()=>change({source:selected}))
on('block',()=>change({blocked:selected}))
on('simulate',()=>change({blocked:g.blocked===null?Number($('required').value):null}))
on('jump',()=>moveStage(r.firstCm))
on('below',()=>moveStage(r.firstCm-1))
on('diag',()=>change({neighbors:$('diag').checked?8:4}))
on('route',draw)
on('lang',()=>{zh=!zh;localise();if(g)refresh(stage(),selected,$('required').value)})
$('stage').oninput=()=>moveStage(stage())
$('required').onchange=()=>{selectionLabel();inspect(Number($('required').value))}
on('go',()=>{
  if(!['row','col'].every(id=>$(id).value&&$(id).reportValidity()))return
  inspect((Number($('row').value)-1)*g.width+Number($('col').value)-1)
})
on('map',e=>{
  const b=$('map').getBoundingClientRect(),i=hit(e.clientX-b.left,e.clientY-b.top)
  if(i!==null)inspect(i)
})
$('map').onkeydown=e=>{
  const w=g.width, x=selected%w
  if(e.key==='Enter'){$('target').click();return}
  const d={ArrowUp:-w,ArrowDown:w,ArrowRight:x<w-1?1:0,ArrowLeft:x?-1:0}[e.key]
  if(d===undefined)return
  e.preventDefault()
  if(selected+d>=0&&selected+d<g.z.length)inspect(selected+d)
}
on('guide',()=>{
  set('heading',$('guide').textContent)
  $('editor').hidden=true
  $('guideText').replaceChildren()
  for(const msg of [
    t('Set the stage to the first connection, then step down one centimetre. In the bay example, B is low but separated from A. Exclude R25 C47 to raise the threshold from 1.60 to 1.66 m.','跳至首次连通水位后降低一厘米。湾区样例中 B 虽低却与 A 隔开。排除 R25 C47 可把门槛从 1.60 米提高到 1.66 米。'),
    t('Select a cell and set A or B. The first level is the lowest stage that admits a continuous route, including both endpoints. Equal heights count. Diagonal links can cross a masked corner.','选格后设为 A 或 B。首次水位是全路径（含端点）都不高于水面的最低水位。斜向连通可跨过掩膜角点。'),
    t('A is the only source. Counts include existing water. The static grid omits waves, time, drainage, narrow barriers and culverts. Grid edges are closed. Never use for safety decisions.','A 是唯一水源。统计含既有水域，边界封闭。静态网格未模拟波浪、时间、排水、窄堤或涵洞。请勿用于安全决策。'),
    t('Bay sample derived from USGS 3DEP tile n38w123, north up, 30 m cells. Height precision does not imply centimetre accuracy. Export the grid to keep edits.','湾区数据来自 USGS 3DEP n38w123，北向上，格宽 30 米。厘米数值不代表厘米精度。导出网格可保存修改。')
  ]){const p=document.createElement('p');p.textContent=msg;$('guideText').append(p)}
  $('dialog').showModal()
})
const example={width:4,height:2,z:[0,140,150,5,10,70,90,10],source:0,target:3,blocked:null,neighbors:4}
on('edit',()=>{
  set('heading',$('edit').textContent)
  $('guideText').replaceChildren()
  $('editor').hidden=false
  $('file').value=''
  $('draft').value=JSON.stringify(example)
  set('bad','')
  $('dialog').showModal()
})
$('file').onchange=async()=>{
  const f=$('file').files[0]
  if(!f)return
  $('draft').value=''
  try{
    if(f.size>8388608)throw Error()
    const text=await f.text()
    if($('file').files[0]===f){$('draft').value=text;set('bad','')}
  }catch{set('bad',t('Cannot read grid. Limit 8 MiB.','无法读取。上限 8 MiB。'))}
}
on('apply',()=>{
  try{
    if(new Blob([$('draft').value]).size>8388608)throw Error('8 MiB')
    load(JSON.parse($('draft').value),false)
    $('dialog').close()
  }catch(e){set('bad',t('Check input · ','检查输入 · ')+(e instanceof SyntaxError?'JSON':e.message))}
})
async function start(){
  localise()
  document.querySelector('main').inert=true
  try{
    const response=await fetch('./examples/bay.json')
    if(!response.ok)throw Error()
    bay=await response.json()
    validate(bay)
  }catch{
    bay=null
    $('reset').disabled=true
  }
  load(bay||example,!!bay)
  new ResizeObserver(()=>{if(g)draw()}).observe($('map').parentElement)
  document.querySelector('main').inert=false
}
start()
