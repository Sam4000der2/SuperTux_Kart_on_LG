'use strict';
const $=id=>document.getElementById(id);
function text(id,value) {
  const el=$(id);
  if(el.textContent!==value) el.textContent=value;
}
function clock(t) {
  const hundredths=Math.floor(t*100);
  const two=x=>String(x).padStart(2,'0');
  return two(Math.floor(hundredths/6000))+':'+two(Math.floor(hundredths/100)%60)+'.'+two(hundredths%100);
}
function circle(ctx,x,y,r,color) {
  ctx.fillStyle=color;
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fill();
}
function drawMap(canvas,track,cars=[]) {
  const ctx=canvas.getContext('2d'), w=canvas.width, h=canvas.height;
  const path=track.path;
  if(!track.map) {
    const xs=path.map(p=>p[0]), ys=path.map(p=>p[1]);
    const l=Math.min(...xs), r=Math.max(...xs), b=Math.min(...ys), t=Math.max(...ys);
    track.map={cx:(l+r)/2,cy:(t+b)/2,w:r-l,h:t-b};
  }
  const m=track.map, scale=Math.min((w-32)/m.w,(h-32)/m.h);
  const xy=p=>[w/2+(p[0]-m.cx)*scale,h/2-(p[1]-m.cy)*scale];
  // The track outline never changes during a race. Cache only the current
  // circuit per canvas, then paint six dots instead of hundreds of segments.
  if(canvas.course!==track) {
    canvas.course=track;
    const layer=canvas.outline=document.createElement('canvas');
    layer.width=w; layer.height=h;
    const base=layer.getContext('2d');
    base.beginPath();
    for(let i=0;i<path.length;i+=3) base.lineTo(...xy(path[i]));
    base.closePath();
    base.lineWidth=7;
    base.lineJoin='round';
    base.strokeStyle='#e3f3ff';
    base.stroke();
    circle(base,...xy(path[0]),8,'#00cbde');
  }
  ctx.clearRect(0,0,w,h);
  ctx.drawImage(canvas.outline,0,0);
  for(let i=cars.length-1;i>=0;i--) {
    const point=xy(path[wrap(Math.floor(cars[i].d),path.length)]);
    circle(ctx,...point,i?7:11,'#172541');
    circle(ctx,...point,i?5:8,i?'#f06453':'#ffdc2d');
  }
}

// When a firmware cannot allocate WebGL, draw the same simulation from above.
class Overhead {
  constructor() {
    this.ctx=$('flat').getContext('2d');
    this.icons={};
    for (const k of karts) {
      const im=new Image();
      im.src='assets/'+k.id+'.png';
      this.icons[k.id]=im;
    }
  }
  prepare() {}
  scene(r,menu) {
    const ctx=this.ctx, c=r.me, center=roadAt(r.track,c.d,c.lane);
    ctx.fillStyle='#387c53';
    ctx.fillRect(0,0,1280,720);
    ctx.save();
    ctx.translate(menu?875:640,menu?360:515);
    ctx.scale(15,-15);
    ctx.rotate(center.yaw);
    ctx.translate(-center.x,-center.y);
    const strip=[];
    for(let i=-40;i<70;i++) strip.push(roadAt(r.track,c.d+i));
    for (const [extra,col] of [[.5,'white'],[0,'#475066']]) {
      ctx.fillStyle=col;
      ctx.beginPath();
      for(const side of [1,-1]) {
        for(const p of strip) {
          ctx.lineTo(p.x+side*(p.width+extra)*Math.cos(p.yaw),p.y-side*(p.width+extra)*Math.sin(p.yaw));
        }
        strip.reverse();
      }
      ctx.fill();
    }
    for (const i of r.items) if (!i.wait) {
      const p=roadAt(r.track,i.d,i.lane);
      circle(ctx,p.x,p.y,.8,({R:'#30dbff',S:'white',Y:'gold',G:'#ff5040',z:'cyan'})[i.type]);
    }
    for(const trap of r.traps) {
      const p=roadAt(r.track,trap.d,trap.lane);
      circle(ctx,p.x,p.y,1.1,'#ff47ad');
    }
    for(const b of r.bursts) {
      const p=roadAt(r.track,b.d,b.lane);
      ctx.beginPath();ctx.arc(p.x,p.y,.8+b.age*3,0,2*Math.PI);
      ctx.strokeStyle=b.type==='impact'?'#ff8624':b.type==='block'?'#88ffff':'#e786ed';
      ctx.lineWidth=.25;ctx.stroke();
    }
    for(const shot of r.shots) {
      const p=roadAt(r.track,shot.d,shot.lane);
      circle(ctx,p.x,p.y,.8,'#ff57db');
      circle(ctx,p.x,p.y,.57,shot.type==='cake'?'#ffcd48':shot.type==='plunger'?'#4af9ee':'#44166f');
    }
    for(const car of r.cars) {
      const p=roadAt(r.track,car.d,car.lane);
      const size=menu?13:2.1, im=this.icons[car.model.id];
      ctx.save();
      ctx.translate(p.x,p.y);
      ctx.rotate(-p.yaw-car.heading-car.spin*7.39);
      ctx.scale(1,-1);
      if(car.boost || car.nitroTime) {
        for(const x of [-.54,.54]) {
          ctx.fillStyle=car.nitroTime && (!car.boost || x<0)?'#65ecff':'#ff9220';
          ctx.beginPath();ctx.moveTo(x-.32,.8);ctx.lineTo(x+.32,.8);
          ctx.lineTo(x,2.4+.22*Math.sin(r.time*30));ctx.fill();
        }
      }
      if(car.shield || car.flash || car.spin) {
        ctx.lineWidth=.2;
        ctx.strokeStyle=car.shield?'#72faff':'#ffce42';
        ctx.beginPath();ctx.arc(0,0,1.66,0,2*Math.PI);ctx.stroke();
        if(car.flash || car.spin) for(let j=0;j<7;j++) {
          const a=j*6.28/7+r.time*5;
          circle(ctx,Math.sin(a)*2,Math.cos(a)*2,.16,'#ffe334');
        }
      }
      if(car.swatter || car.chute || car.sticky || car.pull)
        circle(ctx,0,-1.7,.58,car.sticky?'#ff47ad':car.swatter?'#ecff36':car.chute?'#ff4942':'#4af9ee');
      if(car.flat) ctx.scale(1,.5);
      if(im.complete && im.naturalWidth) ctx.drawImage(im,-size/2,-size/2,size,size);
      else circle(ctx,0,0,1,car.i?'red':'gold');
      ctx.restore();
    }
    ctx.restore();
  }
}

function createRenderer() {
  const canvas=$('world');
  try {
    const gl=canvas.getContext('webgl',{antialias:false,alpha:false,depth:true,stencil:false});
    if(gl) return new Renderer(gl);
  } catch(e) {console.warn(e);}
  return fallback();
}
function fallback() {
  $('world').hidden=true;
  $('flat').hidden=false;
  return new Overhead();
}
function slot(id,image,item) {
  const img=$(image);
  if(img.dataset.item===item) return;
  img.dataset.item=item;
  $(id).className=item?'':'empty';
  img.alt=item?extras[item].name:'';
  if(item) img.src='assets/'+extras[item].icon+'.png';
}
function hud(r,count) {
  const c=r.me;
  const rank=r.cars.length>1 ? (r.ranking().indexOf(c)+1)+' / '+r.cars.length+'　' : '';
  text('position',rank+'Runde '+r.lap+' / '+r.laps);
  text('clock',clock(r.time));
  text('banner',count>0?String(Math.ceil(count)):r.time<.72?'Los!':'');
  text('notice',c.wall?(c.wall>0?'← Links lenken':'Rechts lenken →'):r.noteTime>0?r.note:'');
  const speed=Math.round(c.v*3.6);
  if($('speed').dataset.value!==String(speed)) {
    $('speed').dataset.value=speed;
    $('speed').innerHTML=speed+' <small>km/h</small>';
  }
  $('power').hidden=r.cars.length===1;
  if(!$('power').hidden) {
    slot('first','itemIcon',c.item);
    slot('second','reserveIcon',c.reserve);
    text('charge','×'+c.nitro);
    const active=[];
    if(c.shield) active.push('Schild '+Math.ceil(c.shield)+' s');
    if(c.boost) active.push('Turbo '+Math.ceil(c.boost)+' s');
    if(c.nitroTime) active.push('Nitro '+Math.ceil(c.nitroTime)+' s');
    if(c.swatter) active.push('Klatsche '+Math.ceil(c.swatter)+' s');
    if(c.pull) active.push('Sog '+Math.ceil(c.pull)+' s');
    if(c.chute) active.push('Fallschirm '+Math.ceil(c.chute)+' s');
    if(c.flat) active.push('Platt '+Math.ceil(c.flat)+' s');
    if(c.sticky) active.push('Kaugummi '+Math.ceil(c.sticky)+' s');
    text('active',active.join(' · '));
  }
  drawMap($('map'),r.track,r.cars);
}
