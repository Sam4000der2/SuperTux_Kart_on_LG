'use strict';
// WebGL 1.0, single shader, one draw per material. The AC3D conversion
// stores local X right, Y forward, Z up.
const vertexSource = `
attribute vec3 position;
attribute vec2 uv;
attribute vec4 color;
uniform mat3 object, view;
uniform vec3 origin, eye;
uniform vec2 lens;
uniform mediump float style;
varying mediump vec2 coord;
varying mediump vec4 tint;
varying mediump float fog;
void main(){
  vec3 p=view*(object*position+origin-eye);
  gl_Position=vec4(p.x*lens.x*.5625+p.z*lens.y,p.y*lens.x,p.z*1.0008-.32,p.z);
  coord=uv;
  tint=color;
  fog=smoothstep(50.,290.,p.z);
  if(style==1.){
    gl_Position=vec4(position.xy,.99999,1.);
    fog=0.;
  }
}`;
const fragmentSource = `
precision mediump float;
uniform sampler2D tex;
uniform vec3 haze,sky;
uniform mediump float style;
varying mediump vec2 coord;
varying mediump vec4 tint;
varying mediump float fog;
void main(){
  if(style==1.){
    gl_FragColor=vec4(mix(haze,sky,smoothstep(.33,1.,coord.y)),1.);
    return;
  }
  if(style==2. || style==3.){
    float r=length(coord-.5);
    gl_FragColor=style==2.?vec4(.04,.04,.09,.55*(1.-smoothstep(.15,.5,r))):
                             vec4(.14,.86,1.,.52*(1.-smoothstep(.18,.5,r)));
    return;
  }
  vec4 c=texture2D(tex,coord)*tint;
  if(style==4.) c=vec4(vec3(mod(floor(coord.x*16.)+floor(coord.y*2.),2.)),1.);
  if(style==5.){
    float stripe=step(.51,fract(3.*coord.y+abs(coord.x-.5)*1.6));
    c=vec4(mix(vec3(.02,.31,.66),vec3(.19,1.,.94),stripe),1.);
  }
  if(style==0. && c.a<.42) discard;
  gl_FragColor=vec4(mix(c.rgb,haze,fog*.78),c.a);
}`;

function basis(yaw,pitch,x=1,y=1,z=1) {
  const s=Math.sin(yaw), c=Math.cos(yaw), h=Math.sin(pitch), v=Math.cos(pitch);
  return [x*c,-x*s,0, y*s*v,y*c*v,y*h, -z*s*h,-z*c*h,z*v];
}
function camera(yaw,pitch) {
  const [a,b,c,d,e,f,g,h,i]=basis(yaw,pitch);
  return [a,g,d, b,h,e, c,i,f];
}
const palettes={
  startrack:[[.025,.018,.12],[.15,.07,.29]],
  subseatrack:[[.02,.16,.28],[.13,.53,.67]],
  volcano:[[.39,.075,.22],[1,.61,.37]],
  littlevolcano:[[.31,.04,.2],[1,.41,.19]],
  sandtrack:[[.17,.54,.88],[1,.86,.61]],
  gownsbow:[[.24,.15,.65],[1,.65,.76]]
};

// The effect atlas uses the same vertex layout as the scenery. All visible
// sprites share one reusable buffer, a single upload and one blended draw.
const fxCorners=[-1,-1, 1,-1, 1,1, -1,-1, 1,1, -1,1];
const sparkColors={coin:0xffd642, box:0x61ebff, impact:0xff7725, block:0x48fff2,
                   nitro:0x27cdff, turbo:0xff8a16, gum:0xff67ba, chute:0xff4942,
                   plunger:0x5fffea, swatter:0xecff36};
const confettiColors=[0xf95673,0x68faff,0xffdb2d,0x70ff69,0xb58aff];
class Effects {
  constructor() {
    this.bytes=new Uint8Array(160*6*24);
    this.floats=new Float32Array(this.bytes.buffer);
    this.batch=[['effects',0]];
  }
  begin(yaw,pitch) {
    this.view=basis(yaw,pitch);
    this.used=0;
  }
  sprite(tile,x,y,z,w,h,color,alpha=1,angle=0) {
    if(this.used>=this.bytes.length || alpha<=0) return;
    const c=Math.cos(angle),s=Math.sin(angle),v=this.view;
    const u0=(tile%4+.5)*.25, v0=1-(Math.floor(tile/4)+.5)*.25;
    const red=color>>16,green=(color>>8)&255,blue=color&255;
    for(let i=0;i<12;i+=2) {
      const a=fxCorners[i], b=fxCorners[i+1];
      const dx=(a*w*c-b*h*s)*.5, dy=(b*h*c+a*w*s)*.5;
      const j=this.used/4, k=this.used+20;
      this.floats[j]=x+dx*v[0]+dy*v[6];
      this.floats[j+1]=y+dx*v[1]+dy*v[7];
      this.floats[j+2]=z+dy*v[8];
      this.floats[j+3]=u0+a*.122;
      this.floats[j+4]=v0+b*.122;
      this.bytes[k]=red;
      this.bytes[k+1]=green;
      this.bytes[k+2]=blue;
      this.bytes[k+3]=Math.min(255,alpha*255);
      this.used+=24;
    }
  }
  pickup(item,p,time) {
    const color=item.type==='R'?0x33dfff:item.type==='G'?0xff6722:0xffdf36;
    const size=1.65+.22*Math.sin(time*5+item.d);
    this.sprite(0,p.x,p.y,p.z+.48,size,size,color,.85);
    if(item.type!=='G') this.sprite(2,p.x+.43,p.y,p.z+1,.46,.46,0xfffcde,.8,time*2);
  }
  burst(b,track,low) {
    const {x,y,z}=roadAt(track,b.d,b.lane);
    const fire=b.type==='impact', ice=b.type==='block';
    const fx=params.fx.explosion_low, age=b.age/fx.life;
    const color=fire?0xff7711:ice?0x47ffff:0xff68eb;
    const r=fx.size*(.4+age*3.1), h=z+.53;
    this.sprite(3,x,y,h,r*2,r*2,color,1-age);
    if(fire) {
      this.sprite(0,x,y,h,4,4,color,1-age*2);
      this.sprite(0,x,y,h,2,2,0xffff96,1-age*3);
      if(!low) for(let j=0;j<4;j++) {
        const size=.6+1.6*age;
        this.sprite(0,x+Math.cos(j*2)*r*.46,y+Math.sin(j*2)*r*.46,h+b.age*fx.rise,
                    size,size,0x493d53,.7*(1-age));
      }
    }
    const count=low?6:14;
    for(let i=0;i<count;i++) {
      const a=i*2.4, radius=r*(.7+i%4*.11);
      const lift=b.age*(fx.rise+i%5)-5*b.age*b.age;
      this.sprite(ice?6:2,x+Math.cos(a)*radius,y+Math.sin(a)*radius,h+lift,
                  ice?.16:.26,ice?.53:.4,i%3?color:0xfff4ce,1-age,a+b.age*7);
    }
  }
  ambient(race,p) {
    if(race.celebration) {
      const fx=params.fx.confetti, t=race.celebration;
      for(let j=0;j<48;j++) {
        const a=t-(j%11)*.12;
        if(a<0) continue;
        const side=(j%2?1:-1)*(.9+j%13*.28+Math.sin(a*6+j)*.5);
        const z=5.5+fx.rise*a;
        if(z<0) continue;
        this.sprite(6,p.x+side*Math.cos(p.yaw),p.y-side*Math.sin(p.yaw),p.z+z,
                    fx.size*.36,fx.size,confettiColors[j%5],1,j+a*7);
      }
    } else if(race.id==='subseatrack') {
      const fx=params.fx.gfx_bubble_a;
      for(let j=0;j<14;j++) {
        const d=Math.floor(race.me.d/5)*5+j*2.5;
        const loc=roadAt(race.track,d,(j%2?1:-1)*3.2);
        const age=(race.time+d*.27)%1, size=fx.size*(.1+.2*age);
        this.sprite(1,loc.x,loc.y,loc.z+age*fx.rise,size,size,0xbbefff,.8*(1-age));
      }
    }
  }
  kart(car,p,angle,t,low) {
    const {x,y,z}=p;
    const dx=Math.cos(angle), dy=-Math.sin(angle);
    const pulse=.5+.5*Math.sin(35*t+car.i);
    if(car.swatter) {
      const swing=Math.sin(t*7);
      this.sprite(11,x+dx*1.1,y+dy*1.1,z+1.6+.21*swing,1.52,1.52,0xffffff,1,swing*.62);
    }
    if(car.chute) {
      const offset=car.i?0:-1.18, size=car.i?1.76:1.26;
      this.sprite(12,x+dy*.65+dx*offset,y-dx*.65+dy*offset,z+1.93,size,size,0xffffff,1,.14*Math.sin(t*6));
    }
    if(car.sticky) {
      for(let j=0;j<4;j++) {
        const d=.55+j*.25;
        this.sprite(6,x+dy*d+dx*Math.sin(j*4)*.52,y-dx*d+dy*Math.sin(j*4)*.52,
                    z+.18,.56,.27+.16*pulse,0xff51bc,1-j*.16);
      }
    }
    if(car.shield>0) {
      const size=3.25+.06*Math.sin(t*7);
      this.sprite(1,x,y,z+.59,size,size,0xffffff,car.shield>1?1:.45+.55*pulse);
      const phase=t*5;
      this.sprite(2,x+Math.sin(phase)*1.32,y+Math.cos(phase)*1.32,z+.83,.46,.46,0xbbffff,1,phase);
    }
    if(car.skid && (!low || !car.i)) {
      const smoke=params.fx.smoke_brown, spark=params.fx.skid2;
      for(const side of [-1,1]) {
        const a=x+dx*.61*side+dy*.72,b=y+dy*.61*side-dx*.72;
        for(let i=0;i<(low?2:4);i++) {
          const age=(t/smoke.life+i*.25)%1, dist=age*smoke.life*smoke.speed;
          const size=smoke.size*(.48+age);
          this.sprite(0,a+dy*dist,b-dx*dist,z+.1+smoke.rise*age*.19,
                      size,size,0xede3d9,(1-age)*.8*car.skid);
          const f=(t/spark.life+i*.31)%1, trail=f*spark.life*spark.speed;
          this.sprite(2,a+dy*trail,b-dx*trail,z+.12+f*spark.life*spark.rise,
                      spark.size,spark.size*2,car.skid>.8?0xff9521:0x59dbff,(1-f)*car.skid,side*.6);
        }
      }
    }
    if((car.boost || car.nitroTime) && car.v>1) {
      for(const side of [-1,1]) {
        const color=car.nitroTime && (!car.boost || side<0)?sparkColors.nitro:sparkColors.turbo;
        const smoke=params.fx['nitro-smoke'];
        const a=x+dx*.38*side+dy*1.14,b=y+dy*.38*side-dx*1.14;
        const len=.82+pulse*.44;
        this.sprite(0,a,b,z+.35,1.24,1.24,color);
        this.sprite(5,a,b,z+.18,.79,len,color,1,side*.19);
        this.sprite(5,a,b,z+.26,.33,len*.72,0xfffefa,.96,side*.19);
        for(let i=0;i<(low?1:3);i++) {
          const age=(t/smoke.life+i*.33)%1, dist=age*smoke.speed*smoke.life*2;
          const size=smoke.size*(1+age);
          if(!low) this.sprite(0,a+dy*dist,b-dx*dist,z+.24+age*.35,size,size,color,.64*(1-age));
          this.sprite(2,a+dy*dist+side*age*.23,b-dx*dist,z+.28+age*.35,.27,.39,color,1-age);
        }
      }
    }
    if(car.spin>0) for(let i=0;i<3;i++) {
      const a=i*2.094+t*6;
      this.sprite(7,x+Math.sin(a)*.89,y+Math.cos(a)*.89,z+1.53,.45,.45,0xffffff,1,a*.35);
    }
    if(car.flash>0) {
      const age=1-car.flash/.48, color=sparkColors[car.flashType];
      const size=.6+age*3.8;
      this.sprite(3,x,y,z+.75,size,size,color,1-age);
      for(let i=0;i<10;i++) {
        const a=i*2.4, r=(.55+age*1.5)*(1-i*.035);
        const h=z+.47+age*(2+i%4*.59)-age*age*2.8;
        this.sprite(i%2?7:2,x+Math.cos(a)*r,y+Math.sin(a)*r,h,.33,.33,i%2?0xffffff:color,1-age,t*5+i);
      }
    }
    if(car.scrape>0) for(let i=0;i<4;i++) {
      const a=(t*5+i*.25)%1, side=Math.sign(car.lane)*.78;
      this.sprite(2,x+dx*side+dy*a,y+dy*side-dx*a,z+.3+a*.45,.17,.48,0xffca38,1-a,i);
    }
  }
  gum(trap,track) {
    const p=roadAt(track,trap.d,trap.lane);
    const alpha=Math.min(1,trap.life*2);
    this.sprite(6,p.x,p.y,p.z+.12,2.4,.51,0xff47ad,alpha);
    this.sprite(10,p.x,p.y,p.z+.53,1.12,1.12,0xffffff,alpha);
  }
  tether(car,track) {
    const gap=car.hook.d-car.d;
    for(let i=1;i<=10;i++) {
      const f=i/11;
      if(f*gap>45) break;
      const p=roadAt(track,car.d+f*gap,car.lane+f*(car.hook.lane-car.lane));
      this.sprite(6,p.x,p.y,p.z+.85,.16,.16,i%2?0x32fffa:0xfff69b);
    }
  }
  projectile(shot,track) {
    const p=roadAt(track,shot.d,shot.lane);
    const cake=shot.type==='cake', plug=shot.type==='plunger';
    const remaining=shot.target?Math.max(0,shot.target.d-shot.d):46*(1.35-shot.age);
    const lift=cake?Math.min(2.4,shot.age*9,remaining*.28):plug?.68:0;
    const h=.54+lift, color=cake?0xffcd48:plug?0x4af9ee:0xff35bb;
    for(let i=4;i>0;i--) {
      const a=roadAt(track,shot.d-i*.53,shot.lane);
      this.sprite(0,a.x,a.y,a.z+h,1.6,1.6,color,1-.16*i);
    }
    const size=cake || plug?1.52:1.26;
    this.sprite(cake?8:plug?9:4,p.x,p.y,p.z+h,size,size,0xffffff,1,plug?-.7:shot.age*8);
  }
}

class Renderer {
  constructor(gl) {
    this.gl=gl;
    this.buffers=new Map();
    this.images=new Map();
    const program=gl.createProgram();
    for (const [type,src] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]) {
      const sh=gl.createShader(type);
      gl.shaderSource(sh,src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);
    }
    ['position','uv','color'].forEach((a,i)=>gl.bindAttribLocation(program,i,a));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    this.u={};
    for (const k of ['object','origin','eye','view','lens','style','sky','haze'])
      this.u[k]=gl.getUniformLocation(program,k);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    for(let i=0;i<3;i++) gl.enableVertexAttribArray(i);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    const quad=new Uint8Array(24*6);
    for (const [i,[x,y]] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]].entries()) {
      new Float32Array(quad.buffer,24*i,5).set([x,y,0,(x+1)/2,(y+1)/2]);
      quad.fill(255,24*i+20,24*i+24);
    }
    this.upload('_',quad);
    this.fx=new Effects();
    this.economy=false;
    this.upload('fx',this.fx.bytes.byteLength,gl.DYNAMIC_DRAW);
  }
  resolution(reduced) {
    const gl=this.gl, canvas=gl.canvas, w=reduced?1024:1280;
    if(!canvas || canvas.width===w) return;
    canvas.width=w;
    canvas.height=w*9/16;
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  }
  upload(key,bytes,usage=this.gl.STATIC_DRAW) {
    const gl=this.gl, buf=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,bytes,usage);
    this.buffers.set(key,buf);
  }
  prepare(ids) {
    const gl=this.gl, need=new Set(['','effects']);
    for (const id of ids) {
      const [groups,encoded]=models[id];
      if (!this.buffers.has(id)) {
        const raw=atob(encoded), bytes=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
        this.upload(id,bytes);
      }
      for(const [name] of groups) need.add(name);
    }
    for (const [id,buf] of this.buffers) if (id!=='_' && id!=='fx' && !ids.includes(id)) {
      gl.deleteBuffer(buf);
      this.buffers.delete(id);
    }
    for (const [name,tex] of this.images) if (!need.has(name)) {
      gl.deleteTexture(tex);
      this.images.delete(name);
    }
    for (const name of need) if (!this.images.has(name)) {
      const tex=gl.createTexture();
      this.images.set(name,tex);
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
      if (!name) continue;
      const image=new Image();
      image.onload=()=>{
        if (this.images.get(name)!==tex) return;
        gl.bindTexture(gl.TEXTURE_2D,tex);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      };
      image.src=textures[name];
    }
  }
  draw(id,pos,matrix,style=0) {
    const gl=this.gl, u=this.u;
    gl.uniformMatrix3fv(u.object,false,matrix);
    gl.uniform3f(u.origin,pos.x,pos.y,pos.z);
    gl.uniform1f(u.style,style);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers.get(id));
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);
    gl.vertexAttribPointer(1,2,gl.FLOAT,false,24,12);
    gl.vertexAttribPointer(2,4,gl.UNSIGNED_BYTE,true,24,20);
    let start=0;
    for (const [name,n] of id==='_'?[['',6]]:id==='fx'?this.fx.batch:models[id][0]) {
      gl.bindTexture(gl.TEXTURE_2D,this.images.get(name));
      gl.drawArrays(gl.TRIANGLES,start,n);
      start+=n;
    }
  }
  scene(race,menu,time) {
    const gl=this.gl, u=this.u, me=race.me, track=race.track;
    const pos=roadAt(track,me.d,me.lane);
    const look=roadAt(track,me.d+8);
    const turn=Math.sin(look.yaw-pos.yaw);
    const yaw=menu?pos.yaw+Math.PI+.56+.22*Math.sin(time*.6):pos.yaw+turn*.18+clamp(me.heading*.48,-.32,.32);
    const distance=menu?3.75:5.2;
    const pitch=menu?-.30:pos.pitch*.7-.29;
    const eyeZ=pos.z+(menu?1.62:2.55)-distance*Math.sin(pos.pitch)*.7;
    const [sky,haze]=palettes[race.id] || [[.09,.49,.93],[.88,.96,1]];
    this.fx.begin(yaw,pitch);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(u.sky,sky);
    gl.uniform3fv(u.haze,haze);
    gl.uniform3f(u.eye,pos.x-Math.sin(yaw)*distance,pos.y-Math.cos(yaw)*distance,eyeZ);
    gl.uniformMatrix3fv(u.view,false,camera(yaw,pitch));
    gl.uniform2f(u.lens,menu?2.3:(me.boost || me.nitroTime)?1.48:1.75,menu ? .36:0);
    const zero={x:0,y:0,z:0};
    this.draw(race.id,zero,basis(0,0));
    // Fill only the sky pixels remaining behind the opaque track.
    this.draw('_',zero,basis(0,0),1);
    const line=roadAt(track,0);
    line.z+=.048;
    if(!models[race.id][0].some(([name])=>name==='chess.rgb'))
      this.draw('_',line,basis(line.yaw,line.pitch,line.width,.56),4);
    // Reserve room for projectiles and the player before drawing optional effects.
    for(const trap of race.traps) {
      if(wrap(trap.d-me.d+5,race.n)<65) this.fx.gum(trap,track);
    }
    if(me.hook) this.fx.tether(me,track);
    for(const shot of race.shots) {
      if(wrap(shot.d-me.d+6,race.n)<80) this.fx.projectile(shot,track);
    }
    if (!menu) for (const item of race.items) {
      const delta=wrap(item.d-me.d+10,race.n)-10;
      if (item.wait || delta>(this.economy?48:85)) continue;
      const loc=roadAt(track,item.d,item.lane);
      if (item.type==='z') {
        loc.z+=.1;
        this.draw('_',loc,basis(loc.yaw,loc.pitch,1.2,.8),5);
      } else {
        loc.z+=.13+Math.sin(time*3+item.d)*.09;
        this.draw(item.type,loc,basis(time*2,0));
        if(!this.economy && delta<34 && this.fx.used<32*6*24) this.fx.pickup(item,loc,time);
      }
    }
    for(const c of race.cars) {
      if (c!==me && (menu || c.finish || wrap(c.d-me.d+9,race.n)>(this.economy?65:120))) continue;
      const loc=roadAt(track,c.d,c.lane);
      const angle=loc.yaw+c.heading+c.steer*.16+c.spin*7.39;
      loc.z+=.05;
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      this.draw('_',loc,basis(angle,loc.pitch,1.18,1.65),c.boost||c.nitroTime||c.shield?3:2);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      this.draw(c.model.id,loc,basis(angle,loc.pitch,1,1,c.flat?.35:1));
      if(!menu && (c===me || wrap(c.d-me.d+9,race.n)<(this.economy?22:54))) this.fx.kart(c,loc,angle,time,this.economy);
      if(!menu && c===me) {
        for(const burst of race.bursts) {
          if(wrap(burst.d-me.d+5,race.n)<60) this.fx.burst(burst,track,this.economy);
        }
        if(!this.economy) this.fx.ambient(race,pos);
      }
    }
    if(this.fx.used) {
      gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers.get('fx'));
      gl.bufferSubData(gl.ARRAY_BUFFER,0,this.fx.bytes.subarray(0,this.fx.used));
      this.fx.batch[0][1]=this.fx.used/24;
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      this.draw('fx',zero,basis(0,0),6);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }
}
