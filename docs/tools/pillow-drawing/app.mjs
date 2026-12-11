import {DEFAULT_MODELS,DEFAULT_POSE,makeModel,drawingSVG,cleanModel,clamp,applyDetail} from './core.mjs?v=4';
const $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)];
const STORE='sleepbooster-drawing-studio-v4';
let state={version:4,models:structuredClone(DEFAULT_MODELS),pose:{...DEFAULT_POSE},selected:'flat',view:'both',style:{line:.9,color:'#20252b',hidden:false},transparent:true,exportWidth:2000};
try {
  const saved=JSON.parse(localStorage.getItem(STORE)||localStorage.getItem('sleepbooster-drawing-studio-v2')||localStorage.getItem('sleepbooster-drawing-studio-v1'));
  if([1,2,3,4].includes(saved?.version)){
    state={...state,...saved,version:4,models:{flat:cleanModel('flat',saved.version===4?saved.models?.flat:undefined),contour:cleanModel('contour',saved.version===4?saved.models?.contour:undefined)},pose:{...DEFAULT_POSE,...saved.pose},style:{...state.style,...saved.style}};
    state.selected=['flat','contour'].includes(state.selected)?state.selected:'flat';
    state.view=['both','single'].includes(state.view)?state.view:'both';
    for(const key of ['yaw','pitch','roll','zoom','panX','panY']) if(!Number.isFinite(Number(state.pose[key])))state.pose[key]=DEFAULT_POSE[key];
    state.pose.zoom=clamp(state.pose.zoom,.3,4);
    state.exportWidth=[1200,2000,3000].includes(Number(state.exportWidth))?Number(state.exportWidth):2000;
  }
} catch {}
let models={},frame=0,saveTimer,toastTimer,preset='iso';
const stage=$('stage'),holder=$('svg-holder');
function rebuild(key) { models[key]=makeModel(key,state.models[key]); }
rebuild('flat');rebuild('contour');
function persist(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{try{localStorage.setItem(STORE,JSON.stringify(state));}catch{}},160);}
function notify(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3000);}
function fillRange(input){const percent=(Number(input.value)-Number(input.min))/(Number(input.max)-Number(input.min))*100;input.style.setProperty('--fill',percent+'%');}
function sync(){
  const m=state.models[state.selected];
  for(const key of ['length','width','height','curve','dip'])$(key).value=m[key];
  for(const key of ['seam','stitch','guides','tag'])$(key).checked=m[key];
  for(const key of ['yaw','pitch','roll']){
    $(key).value=state.pose[key];$(key+'-value').textContent=Math.round(state.pose[key])+'°';
  }
  $('curve-value').textContent=m.curve+' mm';$('dip-value').textContent=m.dip+' mm';
  $('contour-controls').hidden=true;
  $('detail-model-label').textContent=(state.selected==='flat'?'사각 베개':'경추 베개')+'에 적용';
  $('seam-label').textContent='옆면 봉제선';
  $('stitch-row').hidden=state.selected==='contour';
  all('[data-detail]').filter(b=>b.tagName==='BUTTON').forEach(b=>{const active=Number(b.dataset.detail)===m.detail;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  $('source-label').textContent=state.selected==='flat'?'DWG 기준 · 소프트 외곽 + 목 스티치':'높이 10mm 축소 STEP · 곡면선 정리';
  $('line').value=state.style.line;$('line-value').textContent=Number(state.style.line).toFixed(2)+' px';
  $('color').value=state.style.color;$('hidden-lines').checked=state.style.hidden;
  $('transparent').checked=state.transparent;$('export-size').value=state.exportWidth;
  all('[data-model]').forEach(b=>b.classList.toggle('active',b.dataset.model===state.selected));
  all('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===state.view));
  all('[data-color]').forEach(b=>b.classList.toggle('active',b.dataset.color===state.style.color));
  all('[data-preset]').forEach(b=>b.classList.toggle('active',b.dataset.preset===preset));
  $('stage-models').classList.toggle('single',state.view==='single');
  all('#stage-models [data-model]').forEach(b=>b.hidden=state.view==='single'&&b.dataset.model!==state.selected);
  $('fit').textContent=Math.round(state.pose.zoom*100)+'%';
  all('input[type=range]').forEach(fillRange);
}
function render(){
  frame=0;
  const rect=stage.getBoundingClientRect();
  holder.innerHTML=drawingSVG({models,pose:state.pose,style:state.style,width:rect.width,height:rect.height,view:state.view,selected:state.selected});
}
function update({geometry=false,key=state.selected}={}){
  if(geometry)rebuild(key);sync();persist();
  if(!frame)frame=requestAnimationFrame(render);
}
function resetView(){state.pose={...DEFAULT_POSE};preset='iso';update();}
all('[data-model]').forEach(b=>b.addEventListener('click',()=>{state.selected=b.dataset.model;update();}));
all('button[data-detail]').forEach(b=>b.addEventListener('click',()=>{state.models[state.selected]=applyDetail(state.selected,state.models[state.selected],Number(b.dataset.detail));update({geometry:true});}));
all('[data-view]').forEach(b=>b.addEventListener('click',()=>{state.view=b.dataset.view;state.pose.panX=0;state.pose.panY=0;update();}));
all('[data-preset]').forEach(b=>b.addEventListener('click',()=>{
  const poses={iso:{yaw:34,pitch:31},front:{yaw:0,pitch:0},side:{yaw:90,pitch:0},top:{yaw:0,pitch:90},bottom:{yaw:0,pitch:-90}};
  preset=b.dataset.preset;state.pose={...DEFAULT_POSE,...poses[preset]};update();
}));
for(const key of ['length','width','height']){
  $(key).addEventListener('change',()=>{
    state.models[state.selected]=cleanModel(state.selected,{...state.models[state.selected],[key]:$(key).value});
    update({geometry:true});
  });
}
for(const key of ['curve','dip'])$(key).addEventListener('input',()=>{state.models[state.selected][key]=Number($(key).value);update({geometry:true});});
for(const key of ['seam','stitch','guides','tag'])$(key).addEventListener('change',()=>{state.models[state.selected][key]=$(key).checked;
  if(key!=='tag'){const m=state.models[state.selected];m.detail=m.guides?3:(m.seam||m.stitch?2:1);}
  update({geometry:true});});
$('reset-model').addEventListener('click',()=>{state.models[state.selected]=structuredClone(DEFAULT_MODELS[state.selected]);update({geometry:true});notify('선택한 제품의 형태를 초기화했습니다.');});
for(const key of ['yaw','pitch','roll'])$(key).addEventListener('input',()=>{state.pose[key]=Number($(key).value);preset='';update();});
$('line').addEventListener('input',()=>{state.style.line=Number($('line').value);update();});
$('hidden-lines').addEventListener('change',()=>{state.style.hidden=$('hidden-lines').checked;update();});
$('color').addEventListener('input',()=>{state.style.color=$('color').value;update();});
all('[data-color]').forEach(b=>b.addEventListener('click',()=>{state.style.color=b.dataset.color;update();}));
$('transparent').addEventListener('change',()=>{state.transparent=$('transparent').checked;persist();});
$('export-size').addEventListener('change',()=>{state.exportWidth=Number($('export-size').value);persist();});
$('reset-view').addEventListener('click',resetView);
$('fit').addEventListener('click',()=>{state.pose.zoom=1;state.pose.panX=0;state.pose.panY=0;update();});
$('zoom-in').addEventListener('click',()=>{state.pose.zoom=clamp(state.pose.zoom*1.15,.3,4);update();});
$('zoom-out').addEventListener('click',()=>{state.pose.zoom=clamp(state.pose.zoom/1.15,.3,4);update();});
stage.addEventListener('wheel',event=>{
  event.preventDefault();state.pose.zoom=clamp(state.pose.zoom*Math.exp(-event.deltaY*.0012),.3,4);update();
},{passive:false});
const pointers=new Map();
let gesture=null;
const getGesture=()=>{
  const ps=[...pointers.values()],a=ps[0],b=ps[1];
  return ps.length>1?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(a.x-b.x,a.y-b.y)}:{x:a?.x||0,y:a?.y||0,distance:0};
};
stage.addEventListener('pointerdown',event=>{
  if(event.target.closest('button'))return;
  event.preventDefault();stage.focus({preventScroll:true});stage.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  gesture=getGesture();stage.classList.add('dragging');
});
stage.addEventListener('pointermove',event=>{
  if(!pointers.has(event.pointerId))return;
  pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  const next=getGesture(),dx=next.x-gesture.x,dy=next.y-gesture.y;
  if(pointers.size>1||event.shiftKey||event.buttons===4||event.buttons===2){
    const rect=stage.getBoundingClientRect();
    state.pose.panX+=dx/rect.width;state.pose.panY+=dy/rect.height;
    if(pointers.size>1&&gesture.distance>0)state.pose.zoom=clamp(state.pose.zoom*next.distance/gesture.distance,.3,4);
  }else{
    state.pose.yaw=((state.pose.yaw+dx*.38+540)%360)-180;
    state.pose.pitch=clamp(state.pose.pitch+dy*.3,-90,90);preset='';
  }
  gesture=next;update();
});
function endPointer(event){pointers.delete(event.pointerId);gesture=pointers.size?getGesture():null;if(!pointers.size)stage.classList.remove('dragging');}
stage.addEventListener('pointerup',endPointer);stage.addEventListener('pointercancel',endPointer);stage.addEventListener('lostpointercapture',endPointer);
stage.addEventListener('contextmenu',e=>e.preventDefault());
stage.addEventListener('dblclick',()=>{state.pose.zoom=1;state.pose.panX=0;state.pose.panY=0;update();});
document.addEventListener('keydown',event=>{
  if(event.target.matches('input,select,textarea'))return;
  const key=event.key.toLowerCase();
  if(key==='r')resetView();
  if(key==='f')$('fit').click();
  if(['1','2','3','4','5'].includes(key))all('[data-preset]')[Number(key)-1].click();
  if(key==='+'||key==='=')$('zoom-in').click();
  if(key==='-')$('zoom-out').click();
});
$('export').addEventListener('click',async()=>{
  const button=$('export');button.disabled=true;
  await new Promise(resolve=>requestAnimationFrame(resolve));
  try{
    const rect=stage.getBoundingClientRect(),width=state.exportWidth,height=Math.round(width*rect.height/rect.width);
    const svg=drawingSVG({models,pose:state.pose,style:state.style,width,height,view:state.view,selected:state.selected,quality:'export',background:!state.transparent});
    const blob=new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n'+svg],{type:'image/svg+xml;charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    const date=new Date().toISOString().slice(0,10);
    a.href=url;a.download='sleepbooster-'+(state.view==='both'?'two-pillows':state.selected)+'-'+date+'.svg';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    notify('SVG 도면을 저장했습니다. 선과 두께를 벡터 편집기로 수정할 수 있어요.');
  }catch(error){notify('저장에 실패했습니다. 화면을 초기화한 뒤 다시 시도해 주세요.');console.error(error);}
  finally{button.disabled=false;}
});
new ResizeObserver(()=>{if(!frame)frame=requestAnimationFrame(render);}).observe(stage);
update();

