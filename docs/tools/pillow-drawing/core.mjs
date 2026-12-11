import {CONTOUR_CAD} from './contour-cad.mjs';
import {FLAT_CAD} from './flat-cad.mjs';
export const DEFAULT_MODELS = {
  flat: { detail: 2, length: 600, width: 300, height: 50, curve: 0, dip: 0, stitch: true, seam: true, guides: false, tag: false },
  contour: { detail: 2, length: CONTOUR_CAD.dimensions[0], width: CONTOUR_CAD.dimensions[1], height: CONTOUR_CAD.dimensions[2], curve: 0, dip: 0, stitch: false, seam: true, guides: false, tag: false }
};
export const DEFAULT_POSE = { yaw: 34, pitch: 31, roll: 0, zoom: 1, panX: 0, panY: 0 };
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rad = v => v * Math.PI / 180;
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = p => { const n=Math.hypot(...p)||1; return p.map(v=>v/n); };
const lerp = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
const fmt = v => Number(v.toFixed(2));
export function cleanModel(type, input={}) {
  const d=DEFAULT_MODELS[type]||DEFAULT_MODELS.flat, m={...d,...input};
  for (const [key,min,max] of [['length',300,800],['width',200,550],['height',30,180],['curve',0,65],['dip',0,50]]) {
    const value=Number(m[key]); m[key]=Number.isFinite(value)?clamp(value,min,max):d[key];
  }
  m.detail=[1,2,3].includes(Number(m.detail))?Number(m.detail):d.detail;
  for(const key of ['stitch','seam','guides','tag']) m[key]=Boolean(m[key]);
  return m;
}
export function applyDetail(type,input,level) {
  const detail=[1,2,3].includes(Number(level))?Number(level):2;
  return cleanModel(type,{...input,detail,seam:detail>=2,guides:type==='contour'&&detail>=3,stitch:type==='flat'});
}
export function makeModel(type,input={}) {
  const params=cleanModel(type,input);
  return type==='contour'?makeContourCAD(params):makeFlatCAD(params);
}
function makeContourCAD(m) {
  const scale=[m.length,m.width,m.height].map((v,i)=>v/CONTOUR_CAD.dimensions[i]);
  const transform=p=>p.map((v,i)=>v*scale[i]);
  const vertices=CONTOUR_CAD.vertices.map(transform),triangles=CONTOUR_CAD.triangles.map(t=>[...t]);
  const curves=[];
  const ribIndices=m.guides?[0,1,2,3,4,5,6]:(m.detail===1?[1,3,5]:[0,1,3,5,6]);
  for(const curve of CONTOUR_CAD.curves){
    if(curve.kind==='rib'&&ribIndices.includes(curve.index))curves.push({kind:'guide',points:curve.points.map(transform)});
    if(curve.kind==='seam'&&m.seam)curves.push({kind:'seam',points:curve.points.map(transform)});
  }
  if(m.tag){
    const a=m.length/2,b=m.width/2,y=-b+40,z=-m.height*.12;
    const near=vertices.filter(p=>Math.abs(p[1]-y)<12);const x=near.length?Math.max(...near.map(p=>p[0])):a;
    const points=[[x,y,z],[x+38,y,z],[x+38,y+17,z],[x,y+17,z]],start=vertices.length;
    vertices.push(...points);triangles.push([start,start+1,start+2],[start,start+2,start+3]);curves.push({kind:'tag',points:[...points,points[0]]});
  }
  const faces=triangles.map(ids=>({ids,normal:unit(cross(sub(vertices[ids[1]],vertices[ids[0]]),sub(vertices[ids[2]],vertices[ids[0]])))}));
  const edgeMap=new Map();
  faces.forEach((f,fi)=>f.ids.forEach((a,i)=>{
    const b=f.ids[(i+1)%3],key=a<b?a+':'+b:b+':'+a;
    if(!edgeMap.has(key))edgeMap.set(key,{a,b,faces:[]});edgeMap.get(key).faces.push(fi);
  }));
  return {type:'contour',source:CONTOUR_CAD.source,solidName:CONTOUR_CAD.solidName,params:m,vertices,faces,edges:[...edgeMap.values()],curves};
}

function makeFlatCAD(m) {
  const a=m.length/2,b=m.width/2,radius=Math.min(28,b*.2),edge=Math.min(12,m.height*.24);
  const halfWidth=y=>{const q=Math.max(0,Math.abs(y)-(b-radius));return a-radius+Math.sqrt(Math.max(0,radius*radius-q*q));};
  const heights=(x,y)=>{
    const qx=Math.abs(x)-(a-radius),qy=Math.abs(y)-(b-radius);
    const distance=-(Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-radius);
    const t=clamp(distance/edge,0,1),rounding=edge*(1-Math.sqrt(Math.max(0,1-(1-t)*(1-t))));
    return [m.height/2-rounding,-m.height/2+rounding];
  };
  const n=48,vertices=[],triangles=[],at=(i,j)=>j*(n+1)+i;
  for(let layer=0;layer<2;layer++)for(let j=0;j<=n;j++){
    const y=b*Math.sin((j/n-.5)*Math.PI),w=halfWidth(y);
    for(let i=0;i<=n;i++){const x=w*Math.sin((i/n-.5)*Math.PI);vertices.push([x,y,heights(x,y)[layer]]);}
  }
  const offset=(n+1)*(n+1);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const p=at(i,j),q=at(i+1,j),r=at(i+1,j+1),t=at(i,j+1);
    triangles.push([p,q,r],[p,r,t],[offset+p,offset+r,offset+q],[offset+p,offset+t,offset+r]);
  }
  const ring=[];for(let i=0;i<=n;i++)ring.push(at(i,0));for(let j=1;j<=n;j++)ring.push(at(n,j));for(let i=n-1;i>=0;i--)ring.push(at(i,n));for(let j=n-1;j>0;j--)ring.push(at(0,j));
  for(let i=0;i<ring.length;i++){const p=ring[i],q=ring[(i+1)%ring.length];triangles.push([p,p+offset,q],[p+offset,q+offset,q]);}
  const curves=[];
  if(m.seam){const points=ring.map(i=>{const p=vertices[i];return [p[0]*1.001,p[1]*1.001,vertices[i+offset][2]+(p[2]-vertices[i+offset][2])*.32];});curves.push({kind:'seam',points:[...points,points[0]]});}
  if(m.stitch){
    const count=m.detail===1?3:(m.detail===2?5:7),band=Math.min(60,m.width*.21);
    for(let k=0;k<count;k++){
      const y=-b+13+k*band/(count-1),w=halfWidth(y)-3;
      const points=Array.from({length:81},(_,i)=>{const x=-w+2*w*i/80;return [x,y,heights(x,y)[0]+.25];});curves.push({kind:'stitch',points});
    }
  }
  if(m.guides)for(const sign of [-1,1])curves.push({kind:'rim',points:FLAT_CAD.profile.map(([y,z])=>{y*=m.width/300;return [sign*(halfWidth(y)-.3),y,z*m.height/50];})});
  if(m.tag){
    const y=-b+38,x=halfWidth(y)-1,z=-m.height*.12,start=vertices.length;
    const points=[[x,y,z],[x+38,y,z],[x+38,y+17,z],[x,y+17,z]];
    vertices.push(...points);triangles.push([start,start+1,start+2],[start,start+2,start+3]);curves.push({kind:'tag',points:[...points,points[0]]});
  }
  const faces=triangles.map(ids=>({ids,normal:unit(cross(sub(vertices[ids[1]],vertices[ids[0]]),sub(vertices[ids[2]],vertices[ids[0]])))}));
  const edgeMap=new Map();faces.forEach((f,fi)=>f.ids.forEach((a,i)=>{const b=f.ids[(i+1)%3],key=a<b?a+':'+b:b+':'+a;if(!edgeMap.has(key))edgeMap.set(key,{a,b,faces:[]});edgeMap.get(key).faces.push(fi);}));
  return {type:'flat',source:FLAT_CAD.source,smooth:true,params:m,vertices,faces,edges:[...edgeMap.values()],curves,heights,halfWidth};
}

export function basis(pose) {
  const yaw=rad(pose.yaw),pitch=rad(pose.pitch),roll=rad(pose.roll);
  const direction=[Math.sin(yaw)*Math.cos(pitch),-Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch)];
  const right=[Math.cos(yaw),Math.sin(yaw),0],up=cross(direction,right);
  return {direction,right:right.map((v,i)=>v*Math.cos(roll)+up[i]*Math.sin(roll)),up:up.map((v,i)=>v*Math.cos(roll)-right[i]*Math.sin(roll))};
}
function rasterDepth(projected,faces,width,height,quality) {
  const factor=Math.min(1,(quality==='export'?1500:850)/width);
  const w=Math.ceil(width*factor),h=Math.ceil(height*factor),depth=new Float32Array(w*h);
  depth.fill(-Infinity);
  for(const face of faces) {
    const a=projected[face.ids[0]],b=projected[face.ids[1]],c=projected[face.ids[2]];
    const ax=a[0]*factor,ay=a[1]*factor,bx=b[0]*factor,by=b[1]*factor,cx=c[0]*factor,cy=c[1]*factor;
    const den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
    if(Math.abs(den)<.000001)continue;
    const left=Math.max(0,Math.floor(Math.min(ax,bx,cx))),right=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx)));
    const top=Math.max(0,Math.floor(Math.min(ay,by,cy))),bottom=Math.min(h-1,Math.ceil(Math.max(ay,by,cy)));
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      const px=x+.5,py=y+.5;
      const u=((by-cy)*(px-cx)+(cx-bx)*(py-cy))/den;
      const v=((cy-ay)*(px-cx)+(ax-cx)*(py-cy))/den,t=1-u-v;
      if(u<-.00001||v<-.00001||t<-.00001)continue;
      const z=u*a[2]+v*b[2]+t*c[2],idx=y*w+x;
      if(z>depth[idx])depth[idx]=z;
    }
  }
  return {depth,width:w,height:h,factor};
}
function simplify(points,tol=.18) {
  if(points.length<=2)return points;
  const a=points[0],b=points.at(-1),dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy;
  let max=0,index=0;
  for(let i=1;i<points.length-1;i++){
    const p=points[i],t=d?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/d,0,1):0;
    const dist=Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
    if(dist>max){max=dist;index=i;}
  }
  if(max<=tol)return [a,b];
  return [...simplify(points.slice(0,index+1),tol).slice(0,-1),...simplify(points.slice(index),tol)];
}
function visibleRuns(points,buffer,tolerance,showHidden,outerOnly=false,insideOnly=false) {
  const runs=[],{depth,width,height,factor}=buffer;
  let current=[],lastVisible=null;
  const flush=()=>{if(current.length>1)runs.push({visible:lastVisible,points:simplify(current)});current=[];};
  for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.25));
    for(let j=(i===0?0:1);j<=n;j++){
      const p=lerp(a,b,j/n);
      const x=Math.floor(p[0]*factor),y=Math.floor(p[1]*factor);
      let z=Infinity;
      for(const [ox,oy] of [[0,0],[-1,0],[1,0],[0,-1],[0,1]]){
        const sx=x+ox,sy=y+oy;
        const sample=sx<0||sy<0||sx>=width||sy>=height?-Infinity:depth[sy*width+sx];
        z=Math.min(z,sample);
      }
      const centerDepth=x<0||y<0||x>=width||y>=height?-Infinity:depth[y*width+x];
      if((outerOnly&&z!==-Infinity)||(insideOnly&&centerDepth===-Infinity)){flush();lastVisible=null;continue;}
      const visible=p[2]>=z-tolerance;
      if(lastVisible!==null&&visible!==lastVisible){
        const last=current.at(-1);flush();if(last)current=[last];
      }
      lastVisible=visible;
      if(visible||showHidden)current.push(p);else flush();
    }
  }
  flush();return runs;
}
function pathString(points) {
  return points.map((p,i)=>(i?'L':'M')+fmt(p[0])+' '+fmt(p[1])).join('');
}
function outlineChains(edges,projected) {
  const byVertex=new Map(),used=new Set(),chains=[];
  edges.forEach((e,i)=>{for(const v of [e.a,e.b]){if(!byVertex.has(v))byVertex.set(v,[]);byVertex.get(v).push(i);}});
  edges.forEach((edge,i)=>{
    if(used.has(i))return;
    let vertex=(byVertex.get(edge.a).length!==2)?edge.a:edge.b;
    const points=[projected[vertex]];
    while(true){
      const next=(byVertex.get(vertex)||[]).find(id=>!used.has(id));
      if(next===undefined)break;
      used.add(next);const e=edges[next];vertex=e.a===vertex?e.b:e.a;points.push(projected[vertex]);
    }
    if(points.length>1)chains.push({kind:'outline',points});
  });
  return chains;
}
export function drawingSVG({models,pose=DEFAULT_POSE,style={},width=1200,height=760,view='both',selected='flat',quality='preview',background=false}) {
  width=Math.max(320,Number(width)||1200);height=Math.max(240,Number(height)||760);
  const keys=view==='both'?['flat','contour']:[selected];
  const entries=keys.map(key=>models[key]),axes=basis(pose);
  const ranges=entries.map(model=>{
    const xy=model.vertices.map(p=>[dot(p,axes.right),-dot(p,axes.up)]);
    const xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]);
    return {minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)};
  });
  const gap=keys.length===2?32:0,cell=(width-gap)/keys.length;
  const maxW=Math.max(...ranges.map(b=>b.maxX-b.minX)),maxH=Math.max(...ranges.map(b=>b.maxY-b.minY));
  const scale=Math.min((cell-44)/maxW,(height-88)/maxH)*.87*clamp(Number(pose.zoom)||1,.3,4);
  const line=clamp(Number(style.line)||.9,.25,4);
  const color=/^#[a-f0-9]{6}$/i.test(style.color||'')?style.color:'#20252b';
  const groups=[];
  for(let k=0;k<entries.length;k++){
    const model=entries[k],range=ranges[k],cx=(range.minX+range.maxX)/2,cy=(range.minY+range.maxY)/2;
    const originX=cell*k+gap*k+cell/2+(pose.panX||0)*width;
    const originY=height*.49+(pose.panY||0)*height;
    const project=p=>[(dot(p,axes.right)-cx)*scale+originX,(-dot(p,axes.up)-cy)*scale+originY,dot(p,axes.direction)];
    const projected=model.vertices.map(project);
    const buffer=rasterDepth(projected,model.faces,width,height,quality);
    const tolerance=.45+1.25/(Math.max(scale,.01)*buffer.factor);
    const facing=model.faces.map(f=>dot(f.normal,axes.direction)>1e-7);
    const silhouetteEdges=[];
    for(const e of model.edges){
      const silhouette=e.faces.length===1||facing[e.faces[0]]!==facing[e.faces[1]];
      if(silhouette)silhouetteEdges.push(e);
    }
    const candidates=outlineChains(silhouetteEdges,projected);
    if(model.type==='flat'&&!model.smooth){
      const creases=model.edges.filter(e=>e.faces.length===2
        && dot(model.faces[e.faces[0]].normal,model.faces[e.faces[1]].normal)<.95
        && (style.hidden||facing[e.faces[0]]||facing[e.faces[1]])
        && !silhouetteEdges.includes(e));
      candidates.push(...outlineChains(creases,projected).map(c=>({...c,kind:'rim'})));
    }
    for(const c of model.curves)candidates.push({kind:c.kind,points:c.points.map(project)});
    const paths={outline:[],rim:[],seam:[],stitch:[],guide:[],tag:[],hidden:[]};
    for(const c of candidates)for(const run of visibleRuns(c.points,buffer,c.kind==='guide'&&model.type==='contour'?tolerance+9:tolerance,Boolean(style.hidden),(model.type==='contour'||model.params.detail===1)&&c.kind==='outline',model.type==='contour'&&c.kind==='guide')){
      if(run.points.length<2)continue;
      const runLength=run.points.reduce((sum,p,i)=>i?sum+Math.hypot(p[0]-run.points[i-1][0],p[1]-run.points[i-1][1]):0,0);
      if(runLength<(c.kind==='outline'?2.5:4))continue;
      const target=run.visible?c.kind:'hidden';
      paths[target].push(pathString(run.points));
    }
    const weights={outline:1.25,rim:.85,seam:.7,stitch:.7,guide:.75,tag:.85,hidden:.6};
    let markup='<g id="pillow-'+keys[k]+'" data-model="'+keys[k]+'" data-detail="'+model.params.detail+'" fill="none" stroke="'+color+'" stroke-linecap="round" stroke-linejoin="round">';
    for(const kind of ['hidden','guide','seam','stitch','rim','tag','outline']){
      if(!paths[kind].length)continue;
      markup+='<path data-line="'+kind+'" d="'+paths[kind].join('')+'" stroke-width="'+fmt(line*weights[kind])+'"'+(kind==='hidden'?' stroke-dasharray="4 5" opacity=".28"':'')+'/>';
    }
    markup+='</g>';groups.push(markup);
  }
  const bg=background?'<rect width="100%" height="100%" fill="#fff"/>':'';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+fmt(width)+'" height="'+fmt(height)+'" viewBox="0 0 '+fmt(width)+' '+fmt(height)+'" role="img" aria-label="베개 3D 선 도면"><title>Sleep Booster · Pillow drawings</title><desc>Editable vector paths. Packaging graphics refined from source DWG and the named 10 mm reduced STEP solid. Soft exterior and simplified channel curves. Editable vector paths.</desc>'+bg+groups.join('')+'</svg>';
}

