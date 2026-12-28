// All coordinates in the map renderer are CSS pixels.
function context(canvas,h) {
  const w=canvas.clientWidth
  h=Math.round(h)
  canvas.style.height=h+'px'
  const scale=Math.min(3,window.devicePixelRatio||1)
  canvas.width=Math.ceil(w*scale)
  canvas.height=Math.ceil(h*scale)
  const c=canvas.getContext('2d')
  c.scale(canvas.width/w,canvas.height/h)
  return {c,w,h}
}

function diamond(c,x,y,r){
  c.save()
  c.translate(x,y)
  c.rotate(Math.PI/4)
  c.fillStyle='#ed531b'
  c.strokeStyle='#702508'
  c.lineWidth=1
  c.fillRect(-r,-r,2*r,2*r)
  c.strokeRect(-r,-r,2*r,2*r)
  c.restore()
}

export function drawMap(canvas,g,r,cm,selected,show,bay) {
  const {width:cols,height:rows,z}=g
  const {c,w,h}=context(canvas,canvas.clientWidth*Math.max(.48,Math.min(1.15,rows/cols)))
  const d=Math.min(w/cols,h/rows), left=(w-d*cols)/2,top=(h-d*rows)/2
  const x=i=>left+(i%cols+.5)*d,y=i=>top+(Math.floor(i/cols)+.5)*d
  const tile=document.createElement('canvas')
  tile.width=cols
  tile.height=rows
  const ctx=tile.getContext('2d')
  const pixels=ctx.createImageData(cols,rows)
  for(let i=0;i<z.length;i++){
    const v=z[i],relief=Math.min(1,Math.max(0,(v-cm)/220))
    const west=i%cols?(z[i-1]??v):v,north=z[i-cols]??v
    const shade=Math.max(-31,Math.min(31,((v-west)+(v-north))*.18))
    let rgb
    if(v===null||i===g.blocked) rgb=[52,64,77]
    else if(v>cm) rgb=[160+relief*77+shade,186+relief*38+shade,151+relief*49+shade]
    else if(r.levels[i]===null||r.levels[i]>cm) rgb=[249,181+Math.min(36,(cm-v)*.35),79]
    else {
      const deep=Math.min(1,(cm-v)/210)
      rgb=[58-45*deep,173-76*deep,187-44*deep]
    }
    pixels.data.set([...rgb,255],4*i)
  }
  ctx.putImageData(pixels,0,0)
  c.imageSmoothingEnabled=false
  c.drawImage(tile,left,top,d*cols,d*rows)
  c.lineJoin=c.lineCap='round'
  if(show&&r.path.length) {
    c.beginPath()
    for(const i of r.path)c.lineTo(x(i),y(i))
    for(const [lineWidth,strokeStyle] of [[5,'#133441'],[2.6,'#fffdf2']]){
      c.strokeStyle=strokeStyle
      c.lineWidth=lineWidth
      c.stroke()
    }
    for(const i of r.required)diamond(c,x(i),y(i),Math.min(6,Math.max(2.2,d*.64)))
  }
  if(bay&&w>240){
    const length=1000/30*d
    c.fillStyle='#102f3eed'
    c.fillRect(9,h-32,length+64,24)
    c.fillStyle='white'
    c.fillRect(18,h-21,length,2)
    c.font='bold 11px system-ui'
    c.fillText('1 km',25+length,h-16)
  }
  const labels=g.source===g.target?[[g.source,'AB']]:[[g.source,'A'],[g.target,'B']]
  if(g.blocked!==null) labels.push([g.blocked,'×'])
  const badges=[]
  for (const [i,text] of labels) {
    const a=x(i),b=y(i)
    const options=[]
    for(const dx of [0,28,-28,57,-57])for(const dy of [-24,24,-52,52]){
      const u=Math.max(14,Math.min(w-14,a+dx)),v=b+dy
      if(v>=14 && v<=h-14 && badges.every(([px,py])=>Math.hypot(px-u,py-v)>26)
        && labels.every(([j])=>Math.hypot(x(j)-u,y(j)-v)>16))options.push([u,v])
    }
    const [mx,my]=options[0]??[Math.max(14,Math.min(w-14,a)),b<38?b+24:b-24]
    badges.push([mx,my])
    c.fillStyle=text==='B'?'#992e13':'#102f3e'
    c.strokeStyle='#fff'
    c.lineWidth=2
    c.beginPath()
    c.moveTo(a,b)
    c.lineTo(mx,my)
    c.stroke()
    for(const [px,py,radius] of [[a,b,3],[mx,my,12]]) {
      c.beginPath()
      c.arc(px,py,radius,0,Math.PI*2)
      c.fill()
      c.stroke()
    }
    c.fillStyle='white'
    c.textAlign='center'
    c.font='bold 13px system-ui'
    c.fillText(text,mx,my+4)
  }
  const size=Math.max(14,d)
  for(const [color,line] of [['#142932',4],['white',2]]){
    c.strokeStyle=color
    c.lineWidth=line
    c.strokeRect(x(selected)-size/2,y(selected)-size/2,size,size)
  }
  return (px,py)=>{
    const col=Math.floor((px-left)/d),row=Math.floor((py-top)/d)
    return col<0||col>=cols||row<0||row>=rows?null:row*cols+col
  }
}

export function drawProfile(canvas,g,r,cm){
  const {c,w,h}=context(canvas,158)
  if (!r.path.length) return
  const values=r.path.map(i=>g.z[i])
  let min=cm,max=cm
  for(const z of values){min=Math.min(min,z);max=Math.max(max,z)}
  if(min===max){min--;max++}
  const x=j=>66+(w-80)*j/Math.max(1,values.length-1)
  const y=v=>h-18-(v-min)/(max-min)*(h-36)
  c.font='12px system-ui'
  for(const v of [min,max]){
    c.fillStyle='#34545d'
    c.fillText((v/100).toFixed(2),0,y(v)+4)
    c.fillStyle='#cfdbd9'
    c.fillRect(66,y(v),w-80,1)
  }
  c.beginPath()
  c.moveTo(x(0),h-10)
  values.forEach((v,j)=>c.lineTo(x(j),y(v)))
  c.lineTo(x(values.length-1),h-10)
  c.fillStyle='#d9e4cc'
  c.fill()
  c.beginPath()
  values.forEach((v,j)=>c.lineTo(x(j),y(v)))
  c.lineWidth=2
  c.strokeStyle='#24493d'
  c.stroke()
  c.fillStyle='#096da8'
  c.fillRect(66,y(cm)-1,w-80,2)
  if(values.length===1) {
    c.fillStyle='#24493d'
    c.beginPath()
    c.arc(x(0),y(values[0]),5,0,Math.PI*2)
    c.fill()
  }
  const required=new Set(r.required)
  r.path.forEach((i,j)=>{if(required.has(i))diamond(c,x(j),y(values[j]),3)})
}
