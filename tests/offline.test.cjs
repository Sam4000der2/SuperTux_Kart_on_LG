'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const test=require('node:test');
const app=path.resolve(__dirname,'../app');
const read=f=>fs.readFileSync(path.join(app,f),'utf8');
const scripts=Array.from(read('index.html').matchAll(/<script src="([^"]+)"/g),m=>m[1]);
const data=name=>JSON.parse(read('assets/'+name+'.js').slice(('const '+name+'=').length).trim().slice(0,-1));
const tracks=data('tracks'), karts=data('karts'), cups=data('cups'), params=data('params');
const {Race,roadAt}=new Function('tracks','karts','params',read('race.js')+';return {Race,roadAt}')(tracks,karts,params);

test('Offline-Paket enthält lokale Ressourcen, vollständige Dreiecke und TV-Icons',()=>{
  const info=JSON.parse(read('appinfo.json'));
  for(const [file,size] of [[info.icon,80],[info.largeIcon,130]]) {
    const png=fs.readFileSync(path.join(app,file));
    assert.equal(png.readUInt32BE(16),size);
    assert.equal(png.readUInt32BE(20),size);
  }
  assert.equal(info.disableBackHistoryAPI,true);
  const html=read(info.main);
  assert.match(html,/connect-src 'none'/);
  for(const [,f] of html.matchAll(/(?:src|href)="([^"]+)"/g)) assert(fs.existsSync(path.join(app,f)),f);
  for(const file of scripts) {
    const source=read(file);
    new vm.Script(source,{filename:file});
    if(!file.startsWith('assets/')) assert.doesNotMatch(source,/https?:|fetch\(|WebSocket|XMLHttpRequest/);
  }
  const models=data('models'), textures=data('textures');
  assert.equal(Object.keys(tracks).length,14);
  assert.equal(karts.length,11);
  for (const k of karts) {
    assert(models[k.id]);assert(fs.existsSync(path.join(app,'assets',k.id+'.png')));
  }
  for(const [id,t] of Object.entries(tracks)) {
    assert(models[id]);assert(fs.existsSync(path.join(app,'assets',t.music+'.mp3')));
  }
  for(const [groups,encoded] of Object.values(models)) {
    let count=0;
    for(const [name,n] of groups) {
      assert(!name || textures[name].startsWith('data:image/webp;base64,'));
      assert.equal(n%3,0);
      count+=n;
    }
    assert.equal(count*24,Buffer.from(encoded,'base64').length);
  }
  assert.equal(cups.length,5);
  for (const cup of cups) {
    assert.equal(cup.tracks.length,cup.laps.length);
    assert(cup.tracks.every(id=>tracks[id]));
  }
});

test('Alle Strecken schließen die Runde ab, auch über die Startlinie hinweg',()=>{
  for(const [id,track] of Object.entries(tracks)) {
    const race=new Race(id,1,0,1);
    assert.deepEqual(roadAt(track,-1),roadAt(track,race.n-1));
    for (const p of track.path) assert(p.length===5 && p.every(Number.isFinite));
    for(let i=0;i<30*300 && !race.done;i++) {
      race.tick(1/30,{steer:Math.sin(i*.05),brake:false});
    }
    assert(race.done,id);
    assert.equal(race.splits.length,1);
    assert.equal(race.me.d,race.n);
    assert.equal(race.ranking().length,6);
    assert(race.cars.every(c=>[c.v,c.d,c.lane].every(Number.isFinite)));
  }
});
test('Bremsen, Schild, Kugel, Nitro, Runden und Zeitfahren',()=>{
  const r=new Race('race',2,0,0);
  const m=r.me;
  m.v=10;
  r.tick(.01,{steer:1,brake:true});
  assert(m.v<10 && m.lateral>0);
  m.item='shield'; r.use();r.hit(m);assert(!m.spin && !m.shield);
  m.item='ball';r.use();assert.equal(r.shots.length,1);r.projectiles(.1);assert(r.cars[1].spin>0);
  r.collect(m,{type:'Y'});r.useNitro();assert(m.nitroTime>0 && !m.nitro);
  m.d=r.n-.01;r.tick(.02,{steer:0});
  assert.equal(r.lap,2);assert(!r.done);
  m.d=r.n*2-.01;r.tick(.02,{steer:0});
  assert(r.done);assert.equal(r.splits.length,2);
  const solo=new Race('beach',1,3,1,true);
  assert.equal(solo.items.length,0);assert.equal(solo.cars.length,1);
});

// Run the actual event handlers with a minimal offline DOM and Canvas 2D.
function simulate(storage={}) {
  const elements={}, events={}, calls=[];
  const ctx=new Proxy({},{get:()=>()=>{}});
  function element() {
    return {dataset:{},children:[],width:270,height:185,replaceChildren(){this.children=[];},
      appendChild(b){this.children.push(b);},getContext:k=>k==='2d'?ctx:null,
      addEventListener(name,fn){events[name]=fn;}};
  }
  for (const [,id] of read('index.html').matchAll(/id="([^"]+)"/g)) elements[id]=element();
  const box=vm.createContext({
    document:{getElementById:id=>elements[id],createElement:element,addEventListener:(k,fn)=>events[k]=fn},
    window:{addEventListener:(k,fn)=>events[k]=fn,close:()=>calls.push('close')},
    navigator:{},Image:class {},Audio:class {paused=true;getAttribute(k){return this[k];} play(){this.paused=false;} pause(){this.paused=true;}},
    requestAnimationFrame(){},console,
    localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},tracks,karts,cups,params
  });
  const run=code=>vm.runInContext(code,box);
  for(const file of scripts.filter(f=>!f.startsWith('assets/'))) run(read(file));
  function key(keyCode) {
    events.keydown({keyCode,preventDefault(){}});
    events.keyup({keyCode});
  }
  return {run,key,events,calls,box};
}
test('Fernbedienung, Pause, Neustart, Hintergrund, Ziel und Bestzeit',()=>{
  const storage={};
  const {run,key,events,box,calls}=simulate(storage);
  assert.equal(run('screen'),'menu');
  key(38);key(13);assert.equal(run('screen'),'help');key(461);
  key(40);key(13);assert.equal(run('screen'),'race');
  run('for(let i=1;i<=220;i++)frame(i*20)');
  assert(run('race.time>1'));
  key(461);assert.equal(run('screen'),'paused');
  key(40);key(13);assert.equal(run('countdown'),3);
  box.document.hidden=true;events.visibilitychange();
  assert.equal(run('screen'),'paused');
  box.document.hidden=false;events.visibilitychange();key(461);
  assert.equal(run('screen'),'race');
  run('countdown=0;race.me.d=race.n*race.laps;race.lap=race.laps;frame(5000);frame(5050)');
  assert.equal(run('screen'),'finish');
  assert.equal(simulate(storage).run('Object.keys(records).length'),1);
  key(461);key(461);key(40);key(13);assert.deepEqual(calls,['close']);
});
test('Grand Prix übernimmt Punkte und startet die nächste Strecke',()=>{
  const {run,key}=simulate();
  key(40);key(37);key(38);key(13);
  assert.equal(run('race.id'),cups[0].tracks[0]);
  for(let i=0;i<cups[0].tracks.length;i++) {
    assert.equal(run('race.laps'),cups[0].laps[i]);
    run('race.me.d=race.n*race.laps;race.lap=race.laps;race.tick(.01,{steer:0});finish()');
    assert.equal(run('scores[0]'),(i+1)*10);
    key(13);
  }
  assert.equal(run('stage'),0);assert.equal(run('scores[0]'),0);
});

test('Gamepad startet, lenkt, pausiert und gibt die Steuerung wieder frei',()=>{
  const {run,box}=simulate();
  const pad={buttons:Array.from({length:16},()=>({pressed:false})),axes:[0,0]};
  box.navigator.getGamepads=()=>[null,pad];
  pad.buttons[0].pressed=true;
  run('frame(100)');
  assert.equal(run('screen'),'race');
  pad.buttons[0].pressed=false;
  pad.axes[0]=-.8;
  run('countdown=0;frame(150)');
  assert(run('race.me.steer<0'));
  pad.buttons[9].pressed=true;
  run('frame(200);frame(250)');
  assert.equal(run('screen'),'paused');
  box.navigator.getGamepads=()=>[];
  run('frame(300)');
  assert.equal(run('padSteer'),0);
});

test('Gerätespeicher darf gesperrt sein, Wechsel zur Draufsicht bleibt spielbar',()=>{
  const {run,key,events,box}=simulate();
  box.localStorage.setItem=()=>{throw Error('Storage disabled');};
  key(40);key(39);key(38);key(13);
  assert.equal(run('race.cars.length'),1);
  events.webglcontextlost({preventDefault(){}});
  assert.equal(run('screen'),'paused');
  key(13);
  run('countdown=0;frame(100);frame(150)');
  assert(run('race.time>0 && renderer instanceof Overhead'));
});

test('Lenkhilfe ist umschaltbar, dauerhaft gespeichert und trennt Bestzeiten',()=>{
  const storage={};
  const {key,run}=simulate(storage);
  const old=run('recordKey("race",1)');
  for(let i=0;i<6;i++) key(40);
  assert.equal(run('options[row][0]'),'Lenkhilfe');
  assert.equal(run('settings.assist'),3);
  key(37);key(37);key(37);
  assert.equal(run('settings.assist'),0);
  const after=simulate(storage);
  after.key(13);
  assert.equal(after.run('race.assist'),false);
  assert.notEqual(after.run('recordKey("race",1)'),old);
});

test('Alle 14 Kurse – manuell ohne Eingabe am Rand stoppen und wieder anfahren',()=>{
  for(const id of Object.keys(tracks)) {
    const race=new Race(id,1,0,1,true,()=>{},false);
    for(let i=0;i<60*20 && !race.me.wall;i++) race.tick(1/60,{steer:0});
    const {d,wall}=race.me;
    assert(wall && d<race.n/2, id);
    for(let i=0;i<120;i++) race.tick(1/60,{steer:0});
    assert.equal(race.me.d,d,id);
    for(let i=0;i<18;i++) race.tick(1/60,{steer:-wall});
    assert(race.me.d>d && !race.me.wall,id);
  }
});

test('Mitlenken mit Lenkhilfe ist auf jeder Strecke schneller als Freihandfahren',()=>{
  for(const id of Object.keys(tracks)) {
    let previous=Infinity;
    for(const level of [1,2,3,4]) {
      const times=[0,1,2].map(active=>{
        const r=new Race(id,1,0,1,true,()=>{},level);
        while(!r.done && r.time<300) {
          const c=r.me;
          const turn=Math.sin(roadAt(r.track,c.d+8).yaw-roadAt(r.track,c.d-3).yaw);
          const analog=Math.max(-1,Math.min(1,turn*1.6-c.lane*.4-c.lateral*.14));
          const digital=Math.abs(turn)>.15?Math.sign(turn):0;
          r.tick(1/60,{steer:active===2?digital:active===1?analog:0});
        }
        assert(r.done,id);
        return r.time;
      });
      assert(times[0]<previous,id+' Stufe '+level);
      previous=times[0];
      assert(times[1]<times[0]*(level===1?.91:1),id+' '+times);
      if(level>=3) assert(times[2]<times[0],id+' '+times);
    }
  }
});

test('Manuelle Runden mit simulierten kurzen Tastendrücken sind fahrbar',()=>{
  for(const id of Object.keys(tracks)) {
    const r=new Race(id,1,0,1,true,()=>{},false);
    let steer=0;
    for(let i=0;i<60*200 && !r.done;i++) {
      if(i%6===0){
        const c=r.me;
        const angle=Math.sin(roadAt(r.track,c.d+4).yaw-roadAt(r.track,c.d).yaw);
        const demand=angle-c.heading-c.lane*.16-.14*c.steer;
        steer=c.wall?-c.wall:Math.abs(demand)>.06?Math.sign(demand):0;
      }
      r.tick(1/60,{steer});
    }
    assert(r.done,id);
  }
});

test('Kugel fliegt, ein nachträglich aktivierter Schild fängt sie ab',()=>{
  const r=new Race('lighthouse',1,0,1);
  const target=r.cars[1];
  r.me.item='ball';
  r.me.d=-30;
  r.use();
  r.projectiles(.15);
  assert.equal(target.spin,0);
  assert.equal(r.shots.length,1);
  target.item='shield';r.use(target);
  r.projectiles(.5);
  assert.equal(r.shots.length,0);
  assert.equal(target.shield,0);
  assert.equal(target.spin,0);
  assert.equal(target.flashType,'block');
  r.collect(r.me,{type:'z'});
  assert.equal(r.me.boost,2);
  r.collect(r.me,{type:'Y'});r.useNitro();
  assert.equal(r.me.nitroTime,3.2);
  assert.equal(r.me.boost,2);
  r.collect(r.me,{type:'G'});
  assert.equal(r.me.flashType,'impact');
});

test('Musik und Sounds liegen lokal vor, alternative Streckentitel wechseln',()=>{
  const files=new Set(['main_theme',...Object.values(tracks).flatMap(t=>t.playlist)]);
  assert.equal(files.size,14);
  for(const song of files) assert(fs.statSync(path.join(app,'assets',song+'.mp3')).size>10000);
  for(const sound of ['nitro','turbo','warning','launch','shield'])
    assert(fs.statSync(path.join(app,'assets',sound+'.wav')).size>1000);
  const {key,run}=simulate();
  assert.equal(run('music.src'),'assets/main_theme.mp3');
  run('settings.track=trackIds.indexOf("race")');
  key(13);assert.equal(run('music.src'),'assets/tk5a.mp3');
  key(461);key(40);key(13);assert.equal(run('music.src'),'assets/tk2.mp3');
});

test('Ein Puffer und ein Zeichenaufruf für alle Effekte, Lastanpassung reversibel',()=>{
  const {run,box}=simulate();
  box.models=data('models');
  box.textures=data('textures');
  box.atob=atob;
  let uploads=0, draws=0;
  let lastTexture;
  const gl=new Proxy({
    getShaderParameter:()=>true,getProgramParameter:()=>true,
    createBuffer:()=>({}),createTexture:()=>({}),bindTexture:(_,tex)=>{lastTexture=tex;},
    bufferSubData:(_,offset,bytes)=>{uploads++;assert(bytes.byteLength<=160*6*24);},
    drawArrays:(_,start,n)=>{if(lastTexture===box.atlas) {draws++;assert(n<=160*6);}}
  },{get:(obj,key)=>obj[key]||(()=>{})});
  box.gl=gl;
  run('renderer=new Renderer(gl); start();');
  box.atlas=run('renderer.images.get("effects")');
  run(`for(const c of race.cars) {
    c.flash=.4;c.spin=.6;c.shield=3;c.boost=4;c.nitroTime=3;c.skid=1;c.v=22;
    race.burst(c.d,c.lane,c.i%2?'impact':'block');
  }
  race.shots.push({d:race.me.d+2,lane:1,age:.05});
  renderer.scene(race,false,1)`);
  assert.equal(run('renderer.fx.used'),160*6*24);
  // Each vertex ends with four packed RGBA bytes after the five floats.
  assert(run('renderer.fx.floats.every((v,i)=>i%6===5 || Number.isFinite(v))'));
  assert.equal(uploads,1);
  assert.equal(draws,1);
  run('for(let i=1;i<=55;i++) monitorPace(i*50)');
  assert(run('renderer.economy'));
  run('for(let i=1;i<=90;i++) monitorPace(2750+i*33)');
  assert(!run('renderer.economy'));
});

test('Bei anhaltender Last wird nur die 3D-Auflösung reduziert, im Menü wiederhergestellt',()=>{
  const {run,box}=simulate();
  box.models=data('models');
  box.textures=data('textures');
  box.atob=atob;
  const canvas={width:1280,height:720};
  box.gl=new Proxy({canvas,
    getShaderParameter:()=>true,getProgramParameter:()=>true,createBuffer:()=>({}),createTexture:()=>({})
  },{get:(obj,key)=>obj[key]||(()=>{})});
  run('renderer=new Renderer(gl); start(); for(let i=1;i<=51;i++) monitorPace(i*50)');
  assert.equal(canvas.width,1280);
  run('for(let i=52;i<=101;i++) monitorPace(i*50)');
  assert.equal(canvas.width,1024);assert.equal(canvas.height,576);
  run('menu()');
  assert.equal(canvas.width,1280);assert.equal(canvas.height,720);
});

test('Lenkhilfe aus 1.1 übernehmen, alle Stufen speichern und Zeiten zuordnen',()=>{
  for(const old of [0,1]) {
    const storage={'stk.tv.1':JSON.stringify({settings:{assist:old},records:{'0-race-1-1':36}})};
    const {key,run}=simulate(storage);
    assert.equal(run('settings.assist'),old?3:0);
    for(let i=0;i<6;i++) key(40);
    const keys=new Set();
    for(let i=0;i<5;i++) {
      key(39);
      const n=run('settings.assist'), after=simulate(storage);
      after.key(13);
      assert.equal(after.run('race.assistLevel'),n);
      const record=after.run('recordKey("race",1)');
      keys.add(record);
      if(n===1) assert.equal(after.run('records[recordKey("race",1)]'),36);
      if(n===0) assert.equal(record,'0-race-1-1-manual');
    }
    assert.equal(keys.size,5);
  }
});

test('Zwei Boxen, dritte bleibt liegen, Nitro und beide Items getrennt auslösen',()=>{
  const {key,run}=simulate();
  key(13);
  run(`const player=race.me, third={type:'R',wait:0};
    race.collect(player,{type:'R'});race.collect(player,{type:'R'});
    race.collect(player,third);race.collect(player,{type:'Y'});hud(race,0)`);
  assert(run('player.item && player.reserve && !third.wait'));
  assert(run("$('itemIcon').dataset.item===player.item && $('reserveIcon').dataset.item===player.reserve"));
  assert.equal(run("$('charge').textContent"),'×2');
  run("player.item='shield';player.reserve='boost'");
  key(38);key(13);
  assert(run("player.nitro===2 && player.item==='shield'"));
  run('countdown=0');
  key(38);
  assert(run("player.nitroTime>0 && !player.nitro && player.item==='shield' && player.reserve==='boost'"));
  key(13);
  assert(run("player.shield && player.item==='boost' && !player.reserve"));
  run("race.collect(player,{type:'S'})");
  key(13);key(13);
  assert(run('player.nitro===1 && player.nitroTime>0 && player.boost>0 && !player.item'));
  run('hud(race,0)');
  assert.match(run("$('active').textContent"),/Schild .*Turbo .*Nitro/);
  key(38);
  assert(run('player.nitroTime>4 && player.boost>0 && !player.nitro'));
});

test('Gamepad X zündet Nitro, Stick nach oben verbraucht nichts, A nutzt das Item',()=>{
  const {run,box,key}=simulate();
  const pad={buttons:Array.from({length:16},()=>({pressed:false})),axes:[0,-1]};
  box.navigator.getGamepads=()=>[pad];
  key(13);
  run("countdown=0;race.me.item='shield';race.me.nitro=2;gamepad()");
  assert.equal(run('race.me.nitro'),2);
  pad.buttons[2].pressed=true;run('gamepad()');
  assert(run("race.me.item==='shield' && race.me.nitroTime && !race.me.nitro"));
  pad.buttons[0].pressed=true;run('gamepad()');
  assert(run('race.me.shield && !race.me.item && race.me.nitroTime'));
});

test('Kugel ohne Ziel und bei Zieleinlauf verbrauchen, rollen lassen und entfernen',()=>{
  for(const lost of [false,true]) {
    const r=new Race('lighthouse',1,0,1);
    const m=r.me;
    m.d=lost?-30:3;
    m.item='ball';m.reserve='shield';m.nitro=3;
    r.use();
    assert.equal(m.item,'shield');assert.equal(m.reserve,'');assert.equal(m.nitro,3);
    const shot=r.shots[0], start=shot.d;
    if(lost) shot.target.finish=1;
    else assert.equal(shot.target,null);
    r.projectiles(.15);
    assert.equal(shot.target,null);assert(shot.d>start);
    r.use();
    assert(m.shield && !m.item);
    r.projectiles(1.3);
    assert.equal(r.shots.length,0);assert(r.cars.every(c=>!c.spin));
    assert.equal(r.bursts[0].type,'miss');
  }
});

test('Partikel aus dem Checkout, begrenzte Treffer und auslaufender Rauch',()=>{
  assert.equal(params.fx.skid2.life,.075);
  assert.equal(params.fx['nitro-smoke'].speed,6);
  const r=new Race('subseatrack',2,0,0,true);
  for(let i=0;i<20;i++) r.burst(0,0,'impact');
  assert.equal(r.bursts.length,6);
  r.me.v=22;
  for(let i=0;i<60;i++) r.tick(1/60,{steer:1});
  assert.equal(r.bursts.length,0);assert(r.me.skid>0);
  for(let i=0;i<60;i++) r.tick(1/60,{steer:0});
  assert.equal(r.me.skid,0);
});

test('Acht Items mit lokalen Symbolen, Item-Hilfe im Menü und in der Pause',()=>{
  const {run,key}=simulate();
  key(38);key(13);key(13);
  assert.equal(run('screen'),'items');
  assert.equal(run('Object.keys(extras).length'),8);
  for(const [item,e] of Object.entries(run('extras'))) {
    assert(run("$('description').innerHTML").includes(e.name));
    assert(fs.existsSync(path.join(app,'assets',e.icon+'.png')));
    if(!['boost','shield','ball'].includes(item))
      assert(fs.existsSync(path.join(app,'assets',item+'.wav')));
  }
  key(461);key(461);key(40);key(13);
  run("countdown=0;race.me.item='swatter';race.me.reserve='chute';hud(race,0)");
  assert.match(run("$('itemIcon').src"),/swatter-icon/);
  assert.match(run("$('reserveIcon').src"),/parachute-icon/);
  key(461);key(38);key(13);
  assert.equal(run('screen'),'raceItems');
  run('frame(100);frame(240)');
  assert.equal(run('race.time'),0);
  key(461);key(13);
  assert.equal(run('screen'),'race');
  assert.equal(run('race.me.item'),'swatter');
});

test('Alle acht Items sind über Boxen erreichbar, Aufholitems kommen von hinten',()=>{
  const {run}=simulate();
  run(`start(); const seen=new Set(), leaders=new Set();
    for(let i=0;i<8;i++) {
      Math.random=()=>i/8;
      for(const c of [race.me,race.cars[5]]) {
        c.item='';race.collect(c,{type:'R'});
        (c.i?leaders:seen).add(c.item);
      }
    }`);
  assert.equal(run('seen.size'),8);
  assert.equal(run("Array.from(leaders).sort().join()"),'boost,gum,shield,swatter');
});

test('Torte trifft die Gruppe, Schilde schützen und das eigene Kart bleibt verschont',()=>{
  const r=new Race('race',2,0,1);
  const [m,a,b,c,d,e]=r.cars;
  [m.d,a.d,b.d,c.d,d.d,e.d]=[0,2,4,5,10,3];
  c.shield=4;e.finish=1;
  m.item='cake';r.use();r.projectiles(.1);
  assert(a.spin && b.spin);
  assert(!c.spin && !c.shield && !d.spin && !m.spin && !e.spin);
  assert.equal(r.shots.length,0);
});

test('Saugglocke zieht bis zum Überholen, ein Schild verhindert die Verbindung',()=>{
  for(const protectedKart of [true,false]) {
    const r=new Race('race',2,0,1);
    const m=r.me, target=r.cars[1];
    target.shield=protectedKart?4:0;
    m.d=-32;m.v=22;m.item='plunger';r.use();r.projectiles(.6);
    assert.equal(target.shield,0);
    assert.equal(m.hook,protectedKart?null:target);
    if(!protectedKart) {
      r.drive(m,.05,{steer:0});
      assert(m.pull>0 && m.v>22);
      target.d=m.d-1;r.drive(m,.05,{steer:0});
      assert(!m.pull && !m.hook);
    }
  }
});

test('Kaugummi wirkt einmal, auch über die Ziellinie, und verschwindet nach 12 Sekunden',()=>{
  const r=new Race('race',2,0,1);
  const [m,a,b]=r.cars;
  m.d=.5;m.lane=a.lane=b.lane=0;
  a.d=r.n-1;b.d=r.n-1;
  m.item='gum';r.use();r.closeAttacks(.05);
  assert(a.sticky && !m.sticky && !b.sticky);
  assert.equal(r.traps.length,0);
  a.shield=4;m.item='gum';r.use();r.closeAttacks(.05);
  assert.equal(a.shield,0);assert(!b.sticky);
  for(let i=0;i<12;i++) {m.item='gum';r.use();}
  assert.equal(r.traps.length,8);
  r.closeAttacks(12);
  assert.equal(r.traps.length,0);
});

test('Klatsche trifft pro Einsatz jeden Nachbarn höchstens einmal, Fallschirm nur Karts davor',()=>{
  const r=new Race('race',2,0,1);
  const [m,a,b,c,d,e]=r.cars;
  [m.d,a.d,b.d,c.d,d.d,e.d]=[0,-2,3,7,10,2];
  b.shield=2;e.finish=2;
  m.item='swatter';r.use();r.closeAttacks(.1);r.closeAttacks(.1);
  assert(a.flat && !m.flat && !b.flat && !b.shield && !c.flat && !e.flat);
  c.shield=2;m.item='chute';r.use();
  assert(!a.chute && b.chute && !c.chute && !c.shield && d.chute && !e.chute);
  r.items=[];
  for(let i=0;i<250;i++) r.tick(1/60,{steer:0});
  assert(!a.flat && !m.swatter && !b.chute && !d.chute);
});

test('Alle neuen Items lassen sich an der Spitze ohne Ziel verbrauchen',()=>{
  for(const item of ['cake','plunger','gum','swatter','chute']) {
    const r=new Race('beach',2,0,1);
    const m=r.me;
    m.d=100;m.item=item;m.reserve='boost';m.nitro=3;
    r.use();
    assert.equal(m.item,'boost');assert(!m.reserve);assert.equal(m.nitro,3);
    if(item==='cake' || item==='plunger') {
      assert.equal(r.shots[0].target,null);
      r.projectiles(1.4);
      assert(!r.shots.length && !m.pull && r.cars.every(c=>!c.spin));
    }
  }
});
