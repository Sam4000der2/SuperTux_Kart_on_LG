/* SuperTuxKart TV, GPL-3.0-or-later. Coordinates in metres, Z up.
   A distance along the original driveline and a lateral offset replace
   the free rigid body. This keeps one-button steering viable on a TV. */
'use strict';
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const wrap = (x, n) => ((x % n) + n) % n;
const towards = (x, target, step) => x + clamp(target-x, -step, step);
const maxSpeed = params['maximum-speed'][0];
const trackIds = Object.keys(tracks);
const extras={
  boost:  {name:'Turbo',icon:'zipper_collect',info:'Gibt dir fünf Sekunden Schub.'},
  shield: {name:'Schutzschild',icon:'shield-icon',info:'Wehrt einen Treffer ab.'},
  ball:   {name:'Kugel',icon:'bowling-icon',info:'Rollt zum nächsten Kart vor dir.'},
  cake:   {name:'Torte',icon:'cake-icon',info:'Trifft auch Karts rund ums Ziel.'},
  plunger:{name:'Saugglocke',icon:'plunger-icon',info:'Zieht dich zum Kart vor dir.'},
  gum:    {name:'Kaugummi',icon:'bubblegum-icon',info:'Legt eine Klebefalle hinter dir ab.'},
  swatter:{name:'Fliegenklatsche',icon:'swatter-icon',info:'Drückt nahe Karts kurz platt.'},
  chute:  {name:'Fallschirm',icon:'parachute-icon',info:'Bremst alle vor dir kurz ab.'}
};
const leaderItems=['boost','shield','gum','swatter'];
const chaseItems=[...leaderItems,'ball','cake','plunger'];
const catchUpItems=[...chaseItems,'chute'];
// Level 1 preserves the assisted handling of TV 1.1.0.
const assists = [
  {name:'Aus'},
  {name:'Leicht',     drift:.012,  center:.8,  penalty:.63, edge:9},
  {name:'Mittel',     drift:.0085, center:1.15,penalty:.48, edge:11},
  {name:'Stark',      drift:.005,  center:1.65,penalty:.34, edge:12},
  {name:'Sehr stark', drift:.002,  center:2.2, penalty:.23, edge:13}
];

function roadAt(track, distance, offset=0) {
  const path = track.path, n = path.length;
  const d = wrap(distance, n), i = Math.floor(d), t = d-i;
  const a = path[i], b = path[(i+1)%n];
  const p = path[(i+n-3)%n], q = path[(i+3)%n], r = path[(i+4)%n], s = path[(i+n-2)%n];
  const dx = (q[0]-p[0])*(1-t)+(r[0]-s[0])*t;
  const dy = (q[1]-p[1])*(1-t)+(r[1]-s[1])*t;
  const len = Math.hypot(dx,dy) || 1;
  return {x:a[0]+(b[0]-a[0])*t+offset*dy/len, y:a[1]+(b[1]-a[1])*t-offset*dx/len,
          z:a[2]+(b[2]-a[2])*t+offset*(a[4]+(b[4]-a[4])*t), width:a[3]+(b[3]-a[3])*t,
          yaw:Math.atan2(dx,dy), pitch:Math.atan2((q[2]-p[2])*(1-t)+(r[2]-s[2])*t,len)};
}

function placeItems(track) {
  return track.items.map(([type,x,y])=>{
    let d = 0, nearest = Infinity;
    track.path.forEach(([px,py],i)=>{
      const delta = (px-x)**2+(py-y)**2;
      if (delta < nearest) { nearest=delta; d=i; }
    });
    const pos = roadAt(track,d);
    const lane = clamp((x-pos.x)*Math.cos(pos.yaw)-(y-pos.y)*Math.sin(pos.yaw),
                       -pos.width+.45,pos.width-.45);
    return {type,d,lane,wait:0};
  });
}

// Gear thresholds and multipliers follow Kart::getActualWheelForce in v0.4.
function acceleration(speed) {
  const gear = params['gear-switch-ratio'].findIndex(r => speed <= r*maxSpeed);
  return 2*params['bullet-engine-power'][0]/params['bullet-mass'][0] *
         (params['gear-power-increase'][gear] || 1);
}

class Race {
  constructor(id, laps, kart, difficulty, solo=false, sound=()=>{}, assist=3) {
    this.id=id;
    this.track=tracks[id];
    this.n=this.track.path.length;
    this.laps=laps;
    this.time=0;
    this.sound=sound;
    this.level=difficulty;
    this.assistLevel=Number(assist);
    this.assist=this.assistLevel!==0;
    this.aid=assists[this.assistLevel];
    this.shots=[];
    this.traps=[];
    this.bursts=[];
    this.celebration=0;
    this.items=solo ? [] : placeItems(this.track);
    this.cars=Array.from({length: solo?1:6}, (_, i)=>({
      i, model:karts[(kart+i)%karts.length], d:solo?0:-2.6*(5-i),
      v:0, lane:solo?0:(i%2?1:-1)*1.05, lateral:0, steer:0, nitro:0,
      boost:0, nitroTime:0, spin:0, shield:0, item:'', reserve:'', cooldown:0, finish:0,
      skid:0, sticky:0, flat:0, chute:0, swatter:0, swatted:0, pull:0, hook:null,
      heading:0, wall:0, scrape:0, flash:0, flashType:''
    }));
    this.me=this.cars[0];
    this.lap=1;
    this.lapStart=0;
    this.splits=[];
    this.note='';
    this.noteTime=0;
    this.done=false;
  }
  ranking() {
    return [...this.cars].sort((a,b)=>a.finish && b.finish ? a.finish-b.finish : b.d-a.d);
  }
  message(text, sound='grab_collectable') {
    this.note=text;
    this.noteTime=1.25;
    this.sound(sound);
  }
  flash(car,type) {
    car.flash=.48;
    car.flashType=type;
  }
  turbo(car,seconds) {
    car.boost+=seconds;
    this.flash(car,'turbo');
    if (!car.i) this.sound('turbo');
  }
  useNitro(car=this.me) {
    if(this.done || car.finish || car.spin>0 || !car.nitro) return;
    car.nitroTime+=car.nitro*1.6;
    car.nitro=0;
    this.flash(car,'nitro');
    if(!car.i) this.sound('nitro');
  }
  burst(d,lane,type) {
    if(this.bursts.length>=6) this.bursts.shift();
    this.bursts.push({d,lane,type,age:0});
  }
  hit(car,type='impact') {
    if (car.shield>0) {
      car.shield=0;
      this.flash(car,'block');
      this.burst(car.d,car.lane,'block');
      if(!car.i) this.message('Abgewehrt!','shield');
      return false;
    }
    if (car.spin>0) return false;
    if(type==='plunger') {
      this.flash(car,'plunger');
      if(!car.i) this.message('Saugglocke angedockt!',type);
    } else if(type==='impact') {
      this.flash(car,'impact');
      this.burst(car.d,car.lane,'impact');
      car.spin=.85;
      car.v*=.42;
      if (!car.i) this.message('Dreher!', 'crash');
    } else {
      this.flash(car,type);
      if(type==='chute') car.chute=2.5;
      if(type==='gum') car.sticky=2;
      if(type==='swatter') car.flat=1.6;
      car.v*=type==='chute' ? .78 : .55;
      if(!car.i) this.message({gum:'Festgeklebt!',chute:'Fallschirm!',swatter:'Plattgedrückt!'}[type],type);
    }
    return true;
  }
  launch(car,type) {
    let target=null;
    for(const c of this.cars) {
      if(!c.finish && c.d>car.d && (!target || c.d<target.d)) target=c;
    }
    const speed=target ? Math.max(46,(target.d-car.d)/1.6+target.v) : 46;
    this.shots.push({type,owner:car,target,d:car.d+1.15,lane:car.lane,speed,age:0});
    if(!car.i) this.sound(type==='ball'?'launch':type);
    if(target===this.me) this.message(extras[type].name+' im Anflug!','warning');
  }
  use(car=this.me) {
    if (this.done || car.finish || car.spin>0 || !car.item) return;
    if (car.item==='shield') {
      car.shield+=7;
      this.flash(car,'block');
      if (!car.i) this.sound('shield');
    } else if (car.item==='boost') this.turbo(car,params['zipper-time'][0]);
    else if(car.item==='gum') {
      if(this.traps.length>=8) this.traps.shift();
      this.traps.push({owner:car,d:car.d-1.6,lane:car.lane,life:12});
      if(!car.i) this.message('Kaugummi gelegt!','gum');
    } else if(car.item==='swatter') {
      car.swatter=4;
      car.swatted=0;
      if(!car.i) this.sound('swatter');
    } else if(car.item==='chute') {
      let count=0;
      for(const c of this.cars) {
        if(!c.finish && c.d>car.d && this.hit(c,'chute')) count++;
      }
      if(!car.i) this.message(count?'Gebremst × '+count:'Kein Treffer','chute');
    } else this.launch(car,car.item);
    car.item=car.reserve;
    car.reserve='';
  }
  projectiles(dt) {
    for(let i=this.shots.length-1;i>=0;i--) {
      const shot=this.shots[i], victim=shot.target;
      shot.age+=dt;
      shot.d+=shot.speed*dt;
      // A missed shot follows the road and expires without acquiring a new target.
      if(!victim || victim.finish) {
        shot.target=null;
        if(shot.age<1.35) continue;
        this.shots.splice(i,1);
        this.burst(shot.d,shot.lane,'miss');
        continue;
      }
      shot.lane=towards(shot.lane,victim.lane,dt*14);
      if(shot.d<victim.d) continue;
      this.shots.splice(i,1);
      const {owner,type}=shot;
      const hit=this.hit(victim,type==='plunger'?'plunger':'impact');
      if(type==='plunger' && hit) {
        owner.hook=victim;
        owner.pull=2.8;
        if(!owner.i) this.message('Angedockt!','plunger');
      } else {
        let count=hit?1:0;
        if(type==='cake') {
          for(const c of this.cars) {
            if(c===owner || c===victim || c.finish) continue;
            if(Math.hypot(c.d-victim.d,c.lane-victim.lane)<4.5 && this.hit(c)) count++;
          }
        }
        if(!owner.i) this.message(!count?'Abgewehrt!':count>1?'Treffer × '+count:victim.model.name+' getroffen!',count?'crash':'shield');
      }
    }
  }
  closeAttacks(dt) {
    for(let i=this.traps.length-1;i>=0;i--) {
      const trap=this.traps[i];
      trap.life-=dt;
      if(trap.life>0) for(const c of this.cars) {
        if(c===trap.owner || c.finish || Math.abs(c.lane-trap.lane)>1.3) continue;
        if(Math.abs(wrap(c.d-trap.d+this.n/2,this.n)-this.n/2)>1.1) continue;
        if(this.hit(c,'gum') && !trap.owner.i) this.message(c.model.name+' klebt fest!','gum');
        trap.life=0;
        break;
      }
      if(trap.life<=0) this.traps.splice(i,1);
    }
    for(const car of this.cars) {
      if(!car.swatter || car.finish) continue;
      for(const c of this.cars) {
        if(car===c || c.finish || (car.swatted & (1<<c.i))) continue;
        if(Math.hypot(car.d-c.d,car.lane-c.lane)>4.5) continue;
        car.swatted|=1<<c.i;
        if(this.hit(c,'swatter') && !car.i) this.message(c.model.name+' erwischt!','swatter');
      }
    }
  }
  collect(car, item) {
    if (item.type==='G') this.hit(car);
    else if (item.type==='R') {
      if (car.reserve) return;
      this.flash(car,'box');
      const rank=this.ranking().indexOf(car);
      const pool=rank===0?leaderItems:rank>=3?catchUpItems:chaseItems;
      const extra=pool[Math.floor(Math.random()*pool.length)];
      if(car.item) car.reserve=extra;
      else car.item=extra;
      if (!car.i) {
        const name=extras[extra].name;
        this.message(car.reserve?name+' in Reserve':name+'  ·  OK');
      }
    } else if (item.type==='z') this.turbo(car,2);
    else {
      this.flash(car,'coin');
      car.nitro=Math.min(4,car.nitro+(item.type==='Y'?2:1));
      if (!car.i) this.message('Nitro  ·  ↑');
    }
    item.wait=4;
  }
  manual(c,road,dt) {
    // Heading is relative to the tangent. Subtract the change of tangent so
    // releasing the wheel holds a constant world heading, even in a bend.
    const limit=road.width-.48;
    if(c.wall) {
      if(c.steer*c.wall>=-.06) { c.v=0; return; }
      c.heading=-c.wall*.13;
      this.noteTime=0;
      c.wall=0;
    }
    const turnRate=clamp(.65+c.v*.063,.65,2.25);
    c.heading+=c.steer*turnRate*dt;
    c.lateral=c.v*Math.sin(c.heading);
    c.lane+=dt*c.lateral;
    c.d+=dt*c.v*Math.max(0,Math.cos(c.heading));
    const next=roadAt(this.track,c.d);
    const delta=next.yaw-road.yaw;
    c.heading=clamp(c.heading-Math.atan2(Math.sin(delta),Math.cos(delta)),-1.37,1.37);
    const edge=Math.min(limit,next.width-.48);
    if(Math.abs(c.lane)>=edge) {
      c.wall=Math.sign(c.lane);
      c.lane=c.wall*edge;
      c.lateral=0;
      // A corrective input lets the kart glance off the kerb. With no
      // correction the car cannot progress by riding along the wall.
      if(c.steer*c.wall<-.06) {
        if(!c.scrape) { c.v*=.73; this.sound('crash'); }
        c.heading=-c.wall*.12;
        c.scrape=.24;
        c.wall=0;
        return;
      }
      c.v=0;
      c.scrape=.45;
      this.message(c.wall===1?'← Links lenken':'Rechts lenken →','crash');
    }
  }
  drive(c,dt,input) {
    const road=roadAt(this.track,c.d);
    const ai=c.i!==0, manual=!ai && !this.assist;
    const turn=manual?0:Math.sin(roadAt(this.track,c.d+8).yaw-roadAt(this.track,c.d-3).yaw);
    const limit=road.width-.48;
    let steer=input.steer;
    if (ai) {
      const ideal=(.53*Math.sin(c.d*.028+2.7*c.i)+turn*.6)*limit;
      steer=clamp((ideal-c.lane)*.54-c.lateral*.14+turn*.75,-1,1);
      if ((c.item || c.nitro) && c.cooldown<=0) {
        if(c.item) this.use(c);
        else this.useNitro(c);
        c.cooldown=4+c.i*.41;
      }
    }
    c.spin=Math.max(0,c.spin-dt);
    c.boost=Math.max(0,c.boost-dt);
    c.nitroTime=Math.max(0,c.nitroTime-dt);
    c.shield=Math.max(0,c.shield-dt);
    c.sticky=Math.max(0,c.sticky-dt);
    c.flat=Math.max(0,c.flat-dt);
    c.chute=Math.max(0,c.chute-dt);
    c.swatter=Math.max(0,c.swatter-dt);
    c.pull=Math.max(0,c.pull-dt);
    if(c.hook && (!c.pull || c.hook.finish || c.hook.d-c.d<=1)) {
      c.hook=null;
      c.pull=0;
    }
    c.cooldown=Math.max(0,c.cooldown-dt);
    c.flash=Math.max(0,c.flash-dt);
    c.scrape=Math.max(0,c.scrape-dt);
    c.steer=towards(c.steer,c.spin?0:steer,dt/(steer?params['time-full-steer'][0]:.12));
    const pace=ai ? [.62,.78,.9][this.level]+c.i*.013 : 1;
    const bend=Math.abs(turn);
    const counter=clamp(Math.sign(turn)*c.steer*2.7,0,1);
    // Brake before a bend only if the player leaves steering to the assist.
    const assistBrake=clamp((bend-.045)*2.6,0,1)*(1-counter);
    const corner=ai ? .27*bend : manual ? 0 : .065*bend+this.aid.penalty*assistBrake;
    const bonus=c.boost && c.nitroTime ? 15 : c.boost || c.nitroTime ? 10 : 0;
    // Slowdowns never multiply. Nitro and turbo still work while affected.
    const drag=c.flat ? .48 : c.sticky ? .56 : c.chute ? .72 : 1;
    const tow=c.pull?12:0;
    const top=maxSpeed*pace*(1-corner)*drag+bonus+tow;
    const skid=c.v>9 && (Math.abs(c.steer)>.52 || (!ai && input.brake));
    c.skid=towards(c.skid,skid?1:0,dt*(skid?2.3:5));
    if (!ai && input.brake) c.v=Math.max(0,c.v-dt*params['brake-factor'][0]*7);
    else if (!c.spin) {
      const decel=!ai && !manual ? 9+16*assistBrake : 8;
      c.v=towards(c.v,top,dt*(c.v>top?decel:acceleration(c.v)+bonus+tow));
    }
    if(manual) this.manual(c,road,dt);
    else {
      const drift=turn*c.v*c.v*(ai ? .010:this.aid.drift);
      const centering=ai ? 0 : c.lane*(steer ? .45+(this.aid.center-.8)*.85 : this.aid.center);
      // Soften a held direction near the inside kerb. Always allow steering back out.
      const nearKerb=clamp((c.lane*Math.sign(steer)/limit-.54)*2.5,0,1);
      const damping=ai?0:nearKerb*counter*(this.assistLevel-1)*.32;
      const target=c.steer*Math.min(c.v*.65,ai?8.6:6.4)*(1-damping)-drift-centering;
      c.lateral+=(target-c.lateral)*Math.min(1,dt*7);
      c.lane+=c.lateral*dt;
      if (Math.abs(c.lane)>limit) {
        c.lane=clamp(c.lane,-limit,limit);
        c.lateral=0;
        const floor=ai ? 9 : this.aid.edge;
        if (c.v>floor) c.v=Math.max(floor,c.v-26*dt);
        if (!ai && this.noteTime<-.8 && c.v>14) this.message('Am Rand!', 'crash');
        c.scrape=.17;
      }
      c.d+=c.v*dt;
    }
    for (const item of this.items) {
      if (item.wait || Math.abs(c.lane-item.lane)>1.05) continue;
      if (Math.abs(wrap(c.d-item.d+this.n/2,this.n)-this.n/2)<1) this.collect(c,item);
    }
    if (c.d>=this.n*this.laps) {
      c.finish=this.time;
      c.d=this.n*this.laps;
    }
  }
  tick(dt,input) {
    if (this.done) return;
    this.time+=dt;
    this.noteTime-=dt;
    for(let i=this.bursts.length-1;i>=0;i--) {
      const burst=this.bursts[i];
      burst.age+=dt;
      if(burst.age>=params.fx.explosion_low.life) this.bursts.splice(i,1);
    }
    for (const item of this.items) item.wait=Math.max(0,item.wait-dt);
    for (const c of this.cars) if (!c.finish) this.drive(c,dt,input);
    this.projectiles(dt);
    this.closeAttacks(dt);
    for (const a of this.cars) for (const b of this.cars) {
      if (a.i>=b.i || a.wall || b.wall || a.finish || b.finish || Math.abs(a.d-b.d)>1.8 || Math.abs(a.lane-b.lane)>1.25) continue;
      const sign=a.lane>b.lane?1:-1;
      a.lateral+=sign*dt*28;
      b.lateral-=sign*dt*28;
      const behind=a.d<b.d?a:b, ahead=behind===a?b:a;
      behind.v=Math.min(behind.v,ahead.v+.1);
    }
    if (this.me.d>=this.n*this.lap) {
      this.splits.push(this.time-this.lapStart);
      this.lapStart=this.time;
      if (this.lap===this.laps) this.done=true;
      else this.message('Runde '+(++this.lap),'start_race');
    }
  }
}
