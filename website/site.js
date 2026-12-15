/* global document, window, navigator, history, location, ResizeObserver, requestAnimationFrame, performance */
function tour() {
  const tabs = document.querySelector('.views')
  if (!tabs) return
  const links = [...tabs.querySelectorAll('a')]
  const panels = links.map(link => document.querySelector(link.hash))
  if (panels.some(panel => !panel)) return

  tabs.setAttribute('role', 'tablist')
  tabs.setAttribute('aria-label', 'Recorded local experiments')
  function select(index, focus = false) {
    links.forEach((link, i) => {
      link.tabIndex = i === index ? 0 : -1
      link.setAttribute('aria-selected', String(i === index))
      panels[i].hidden = i !== index
    })
    if (focus) {
      links[index].focus({ preventScroll: true })
      links[index].scrollIntoView({block:'nearest',inline:'nearest'})
      // Keep the controls visible when switching between screenshots.
      history.replaceState(null,'', links[index].hash)
    }
  }
  links.forEach((link, index) => {
    link.id = panels[index].id+'-tab'
    link.setAttribute('role','tab')
    link.setAttribute('aria-controls',panels[index].id)
    panels[index].setAttribute('role','tabpanel')
    panels[index].setAttribute('aria-labelledby',link.id)
    link.addEventListener('click', event => {
      if(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      event.preventDefault()
      select(index,true)
    })
    link.addEventListener('keydown',event=>{
      const options = {
        ArrowRight:(index+1)%links.length, ArrowLeft:(index+links.length-1)%links.length,
        Home:0,End:links.length-1
      }
      if(Object.hasOwn(options,event.key)) {
        event.preventDefault()
        select(options[event.key],true)
      }
    })
  })
  function fromHash(){
    const chosen=links.findIndex(link=>link.hash===location.hash)
    if(chosen>=0)select(chosen)
  }
  select(0)
  fromHash()
  window.addEventListener('hashchange',fromHash)
}

function clipboard() {
  document.querySelectorAll('button[data-copy]').forEach(button=>{
    const source = document.getElementById(button.dataset.copy)
    if (!source || !navigator.clipboard?.writeText) return
    button.hidden=false
    button.setAttribute('aria-live','polite')
    const label=button.textContent
    let timer
    button.addEventListener('click',async()=>{
      window.clearTimeout(timer)
      try{
        await navigator.clipboard.writeText(source.textContent)
        button.textContent='Copied'
      }catch{
        const range=document.createRange()
        range.selectNodeContents(source)
        const selection=window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        button.textContent='Selected · copy manually'
      }
      timer=window.setTimeout(()=>{button.textContent=label},3200)
    })
  })
}

// A swept tube around a parametric trefoil, used only as a brand illustration.
// Normals come from the centreline tangent, so every turn shows the same object.
function buildMesh(){
  const {sin,cos,PI,hypot}=Math
  const count=216,sides=32,radius=.72
  const vertices=[], faces=[]
  for(let i=0;i<count;i++){
    const t=2*PI*i/count
    const center=[sin(t)+2*sin(2*t),cos(t)-2*cos(2*t),-1.1*sin(3*t)]
    const dx=cos(t)+4*cos(2*t),dy=-sin(t)+4*sin(2*t),dz=-3.3*cos(3*t)
    const flat=hypot(dx,dy),speed=hypot(dx,dy,dz)
    const right=[-dy/flat,dx/flat,0]
    const up=[-dz*dx/(flat*speed),-dz*dy/(flat*speed),flat/speed]
    for(let j=0;j<sides;j++){
      const angle=2*PI*j/sides
      const normal=right.map((a,n)=>a*cos(angle)+up[n]*sin(angle))
      const point=center.map((a,n)=>a+normal[n]*radius)
      vertices.push({point,normal})
      const k=(j+1)%sides, next=(i+1)%count
      faces.push([i*sides+j,next*sides+j,next*sides+k,i*sides+k])
    }
  }
  return {vertices,faces}
}

function artwork() {
  const canvas=document.getElementById('knot')
  const ctx=canvas?.getContext('2d')
  if(!ctx || !window.ResizeObserver)return
  const button=document.querySelector('.rotate')
  const still=window.matchMedia('(prefers-reduced-motion: reduce)')
  const {vertices,faces}=buildMesh()
  const {sin,cos,PI}=Math
  let yaw=-.29,pitch=-.19,turn=-.27

  function draw(){
    const cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch),cr=cos(turn),sr=sin(turn)
    function rotate([x,y,z]){
      const u=x*cy+z*sy,w=z*cy-x*sy,v=y*cp-w*sp
      return [u*cr-v*sr, u*sr+v*cr, y*sp+w*cp]
    }
    const points=vertices.map(({point,normal})=>{
      const [x,y,z]=rotate(point)
      const [nx,ny,nz]=rotate(normal)
      return {x,y,z,nz,light:.45*nz-.45*nx-.7*ny}
    })
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
    const x0=(Math.max(...xs)+Math.min(...xs))/2,y0=(Math.max(...ys)+Math.min(...ys))/2
    const ordered=[]
    for(const face of faces){
      const [a,b,c,d]=face.map(i=>points[i])
      const front=(a.nz+b.nz+c.nz+d.nz)/4
      if(front<-.04)continue
      ordered.push({a,b,c,d,front,z:(a.z+b.z+c.z+d.z)/4})
    }
    ordered.sort((a,b)=>a.z-b.z)
    ctx.clearRect(0,0,600,560)
    ctx.save()
    const scale=71
    ctx.translate(300-x0*scale,280-y0*scale)
    ctx.scale(scale,scale)
    ctx.lineJoin='round'
    for(const {a,b,c,d,front,z} of ordered){
      const depth=Math.max(.1,Math.min(1,.66+.15*z))
      const light=(a.light+b.light+c.light+d.light)/4
      const edge=1-Math.max(0,front)
      const glow=Math.max(.06,Math.min(1,depth*(.38+.47*light+.55*edge)))
      ctx.beginPath()
      ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath()
      ctx.fillStyle='rgb('+(6+10*glow)+' '+(10+20*glow)+' 8)'
      ctx.fill()
      ctx.strokeStyle='rgb('+(40+163*glow)+' '+(63+200*glow)+' '+(16+68*glow)+')'
      ctx.lineWidth=(.68+.55*glow)/scale
      ctx.stroke()
    }
    ctx.restore()
  }
  let nextFrame=0
  function queue(){
    if(nextFrame)return
    nextFrame=requestAnimationFrame(()=>{nextFrame=0;draw()})
  }
  const observer=new ResizeObserver(()=>{
    const ratio=Math.min(window.devicePixelRatio||1,2)
    const width=Math.round(canvas.clientWidth*ratio)
    if(!width)return
    canvas.width=width
    canvas.height=Math.round(width*560/600)
    ctx.setTransform(canvas.width/600,0,0,canvas.height/560,0,0)
    draw()
    canvas.parentElement.classList.add('active')
    button.hidden=false
  })
  observer.observe(canvas)

  // Render only while the visitor manipulates the artwork. Idle pages do no animation work.
  let drag=null,sequence=0
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0)return
    sequence++
    drag={x:e.clientX,y:e.clientY,yaw,pitch}
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove',e=>{
    if(!drag || !canvas.hasPointerCapture(e.pointerId))return
    yaw=drag.yaw+(e.clientX-drag.x)*PI/canvas.clientWidth
    pitch=drag.pitch-(e.clientY-drag.y)*PI/canvas.clientHeight
    queue()
  })
  canvas.addEventListener('lostpointercapture',()=>{drag=null})
  button.addEventListener('click',()=>{
    const id=++sequence, start=performance.now(), prior=yaw
    function rotate(now){
      if(id!==sequence)return
      const p=still.matches?1:Math.min(1,Math.max(0,(now-start)/480))
      yaw=prior+PI/3*(1-(1-p)**3)
      draw()
      if(p<1)requestAnimationFrame(rotate)
    }
    requestAnimationFrame(rotate)
  })
}

tour()
clipboard()
artwork()
