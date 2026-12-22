'use strict';
const settings={kart:0,track:0,mode:0,cup:0,laps:3,level:1,audio:0,assist:3};
const modes=['Einzelrennen','Zeitfahren','Grand Prix'];
const levels=['Leicht','Mittel','Schwer'];
const audioModes=['Musik + Effekte','Nur Effekte','Aus'];
const held=new Set();
let renderer=createRenderer(), race, screen='menu', row=0, options=[], countdown=0;
let stage=0, scores=[], records={}, previousPad=[], lastTime=0, lastDraw=0;
let padSteer=0,padBrake=false,engine=null;
try {
  const saved=JSON.parse(localStorage.getItem('stk.tv.1'));
  if(saved) {
    for(const [key,n] of Object.entries({kart:karts.length,track:trackIds.length,mode:3,cup:cups.length,laps:10,level:3,audio:3,assist:assists.length})) {
      const value=saved.settings[key];
      if(Number.isInteger(value) && value>=(key==='laps'?1:0) && value<n) settings[key]=value;
    }
    if(!saved.assistVersion && settings.assist===1) settings.assist=3;
    records=saved.records || {};
  }
} catch(e) { /* Storage can be disabled on a TV. Keep records in memory. */ }
function save() {
  try { localStorage.setItem('stk.tv.1',JSON.stringify({settings,records,assistVersion:2})); } catch(e) {}
}
const music=new Audio();
const playCounts={};
function theme(song) {
  if(settings.audio!==0 || document.hidden) { music.pause(); return; }
  const src='assets/'+song+'.mp3';
  if(music.getAttribute('src')!==src) {
    music.src=src;
    music.playbackRate=1;
  }
  if(music.paused) play(music);
}
music.loop=true;
music.volume=.38;
const effects={};
function play(el) {
  try { const p=el.play(); if(p) p.catch(()=>{}); } catch(e) {}
}
function sound(name) {
  if(settings.audio===2 || document.hidden) return;
  const el=effects[name] || (effects[name]=new Audio('assets/'+name+'.wav'));
  el.volume=.6;
  el.currentTime=0;
  play(el);
}
function startAudio() {
  if(settings.audio===0) play(music);
  if(settings.audio===2 || !window.AudioContext) return;
  try {
    if(!engine) {
      const ctx=new AudioContext(), oscillator=ctx.createOscillator(), gain=ctx.createGain();
      oscillator.type='triangle';
      gain.gain.value=0;
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start();
      engine={ctx,oscillator,gain};
    }
    engine.ctx.resume().catch(()=>{});
  } catch(e) {}
}
function silence() {
  music.pause();
  if(engine) engine.gain.gain.value=0;
  for(const el of Object.values(effects)) el.pause();
}
function stageInfo() {
  const cup=cups[settings.cup];
  return settings.mode===2?[cup.tracks[stage],cup.laps[stage]]:[trackIds[settings.track],settings.laps];
}
function recordKey(id,laps) {
  return [settings.mode,id,laps,settings.mode===1?0:settings.level].join('-')+
    (settings.assist===0?'-manual':settings.assist===1?'':'-assist'+settings.assist);
}
function prepare(menu) {
  const [id,laps]=stageInfo();
  race=new Race(id,laps,settings.kart,settings.level,menu || settings.mode===1,sound,settings.assist);
  const keys=[id,...race.cars.map(c=>c.model.id)];
  if(!menu) keys.push('R','G','Y','S');
  renderer.prepare(keys);
}
function buttons(container,entries,selected=0) {
  options=entries;
  row=selected;
  const box=$(container);
  box.replaceChildren();
  entries.forEach(([label,action,value],i)=>{
    const b=document.createElement('button');
    b.className=i===row?'selected':'';
    if(value===undefined) b.textContent=label;
    else b.innerHTML='<small>'+label+'</small><i>‹</i><strong>'+value+'</strong><i>›</i>';
    b.onclick=event=>{
      sound('select_option');
      row=i;
      action(event.target.textContent==='‹'?-1:1);
    };
    box.appendChild(b);
  });
}
function move(delta) {
  row=wrap(row+delta,options.length);
  const box=screen==='menu'?$('options'):$('choices');
  Array.from(box.children).forEach((el,i)=>el.className=row===i?'selected':'');
  sound('move_option');
}
function menu(selected=0) {
  screen='menu';
  held.clear();
  theme('main_theme');
  if(renderer.resolution) renderer.resolution(false);
  renderer.economy=false;
  stage=0;
  $('menu').hidden=false;
  $('hud').hidden=$('modal').hidden=true;
  const [id,laps]=stageInfo();
  if(!race || race.id!==id || race.me.model!==karts[settings.kart] || race.cars.length!==1 || race.time || race.items.length)
    prepare(true);
  const cup=settings.mode===2;
  const change=(key,n,base=0)=>delta=>{
    settings[key]=wrap(settings[key]+delta-base,n)+base;
    save();
    menu(row);
  };
  const entries=[
    ['▶  Start',()=>{scores=Array(6).fill(0);start();}],
    ['Modus',change('mode',3),modes[settings.mode]],
    cup?['Pokal',change('cup',cups.length),cups[settings.cup].name]:
        ['Strecke',change('track',trackIds.length),tracks[id].name],
    ['Fahrer',change('kart',karts.length),karts[settings.kart].name]
  ];
  if(!cup) entries.push(['Runden',change('laps',9,1),String(laps)]);
  if(settings.mode!==1) entries.push(['Gegner',change('level',3),levels[settings.level]]);
  entries.push(['Lenkhilfe',change('assist',assists.length),assists[settings.assist].name]);
  entries.push(['Ton',change('audio',3),audioModes[settings.audio]],['Steuerung & Infos',help]);
  buttons('options',entries,selected);
  const k=karts[settings.kart], best=records[recordKey(id,laps)];
  $('driver').innerHTML='<img src="assets/'+k.id+'.png" alt="">'+k.name;
  text('distance',cup?'RENNEN 1 / '+cups[settings.cup].tracks.length:
       'STRECKE '+(settings.track+1)+' / '+trackIds.length+'　·　'+race.n+' M');
  text('course',tracks[id].name);
  text('record',best?'Bestzeit  '+clock(best):laps+(laps===1?' Runde':' Runden')+'　·　'+(settings.assist?'Lenkhilfe '+assists[settings.assist].name:'Manuell'));
  drawMap($('route'),tracks[id]);
}
function dialog(mode,title,body,entries) {
  screen=mode;
  held.clear();
  silence();
  $('modal').hidden=false;
  text('heading',title);
  $('description').innerHTML=body;
  buttons('choices',entries);
}
function help() {
  dialog('help','Steuerung',
    '<p>Das Kart gibt selbst Gas · <b>← →</b> Lenken · <b>↓</b> Bremsen · <b>↩</b> Pause<br>'+
    'Mitlenken spart Zeit. Ohne Lenkhilfe musst du selbst durch die Kurven lenken.</p>'+
    '<p><b>OK / A</b> Erstes Item einsetzen · <b>↑ / X</b> Nitro zünden<br>'+
    'Blaue Boxen geben dir bis zu zwei Items. Die Reserve rückt automatisch nach.<br>'+
    'Kugeln rollen auch ohne Ziel los. Münzen laden Nitro unabhängig davon auf.</p>'+
    '<p>Gamepad · Stick / Steuerkreuz · B oder Start für Pause</p>'+
    '<p>Classic TV 1.3.0 · Inoffizielle Fassung mit Daten aus SuperTuxKart 0.4<br>Steve & Oliver Baker, Ingo Ruhnke, Marianne Gagnon und das STK-Team<br>Musik und weitere Mitwirkende im App-Paket</p>',
    [['Items ansehen',()=>itemGuide(false)],['Zurück',()=>menu(optionsBeforeHelp())]]);
}
function itemGuide(paused) {
  const guide=Object.values(extras).map(e=>
    '<div><img src="assets/'+e.icon+'.png" alt=""><span><b>'+e.name+'</b><br>'+e.info+'</span></div>').join('');
  dialog(paused?'raceItems':'items','Items','<div id="guide">'+guide+'</div>'+
    '<p><b>OK / A</b> Item einsetzen · <b>↑ / X</b> Nitro zünden</p>',
    [['Zurück',paused?pause:help]]);
}
function optionsBeforeHelp() {return settings.mode===0?8:7;}
function exitDialog() {
  dialog('exit','Spiel beenden?','Gespeicherte Bestzeiten bleiben erhalten.',
    [['Weiterspielen',()=>menu()],['Beenden',()=>{
      if(window.webOS && typeof window.webOS.platformBack==='function') window.webOS.platformBack();
      else window.close();
      menu();
    }]]);
}
function start() {
  held.clear();
  prepare(false);
  $('menu').hidden=$('modal').hidden=true;
  $('hud').hidden=false;
  countdown=3;
  screen='race';
  const list=race.track.playlist;
  const count=playCounts[race.id]||0;
  playCounts[race.id]=count+1;
  music.src='assets/'+list[count%list.length]+'.mp3';
  music.playbackRate=1;
  startAudio();
  sound('pre_start_race');
  hud(race,countdown);
}
function pause() {
  frameStart=frameCount=0;
  if(screen!=='race' && screen!=='raceItems') return;
  dialog('paused','Pause',race.track.name+'　·　'+clock(race.time),
    [['Weiter',resume],['Rennen neu starten',start],['Hauptmenü',()=>menu()],['Items ansehen',()=>itemGuide(true)]]);
}
function resume() {
  screen='race';
  $('modal').hidden=true;
  held.clear();
  startAudio();
}
function finish() {
  const key=recordKey(race.id,race.laps), best=!records[key] || race.time<records[key];
  if(best) { records[key]=race.time; save(); }
  const order=race.ranking();
  const place=order.indexOf(race.me)+1, cup=settings.mode===2;
  const next=cup && stage+1<cups[settings.cup].tracks.length;
  let title=settings.mode===1?'Ziel!':place+'. Platz';
  let body=race.track.name+'　·　'+clock(race.time)+(best?'　<b>Neue Bestzeit!</b>':'')+
    '<br>Schnellste Runde　'+clock(Math.min(...race.splits));
  if(cup) {
    order.forEach((car,i)=>scores[car.i]+=[10,7,5,3,2,1][i]);
    order.sort((a,b)=>scores[b.i]-scores[a.i]);
    if(!next) title=cups[settings.cup].name+'　·　'+(order.indexOf(race.me)+1)+'. Platz';
    body+='<p><b>Gesamtwertung nach Rennen '+(stage+1)+'</b></p>';
  }
  if(order.length>1) body+='<table>'+order.map((c,i)=>
    '<tr class="'+(c.i?'':'mine')+'"><td>'+(i+1)+'.</td><td>'+c.model.name+'</td><td>'+
    (cup?scores[c.i]+' Pkt.':c.finish?clock(c.finish):'−'+Math.ceil(race.me.d-c.d)+' m')+'</td></tr>').join('')+'</table>';
  const again=next?['Weiter · '+tracks[cups[settings.cup].tracks[stage+1]].name,()=>{stage++;start();}]:
    [cup?'Pokal neu starten':'Nochmal',()=>{stage=0;scores.fill(0);start();}];
  dialog('finish',title,body,[again,['Hauptmenü',()=>menu()]]);
  sound('energy_bar_full');
}
function press(k) {
  if(screen==='race') {
    if(k==='back' || k==='pause') pause();
    else if(!countdown && k==='ok') race.use();
    else if(!countdown && k==='up') race.useNitro();
    return;
  }
  if(screen==='menu' && music.paused) theme('main_theme');
  if(k==='back') {
    if(screen==='menu') exitDialog();
    else if(screen==='paused') resume();
    else if(screen==='items') help();
    else if(screen==='raceItems') pause();
    else if(screen==='help') menu(optionsBeforeHelp());
    else menu();
  } else if(k==='up'||k==='down') move(k==='up'?-1:1);
  else if(k==='ok'||((k==='left'||k==='right') && options[row][2]!==undefined)) {
    sound('select_option');
    options[row][1](k==='left'?-1:1);
  }
}
const keyCodes={13:'ok',32:'ok',37:'left',38:'up',39:'right',40:'down',8:'back',27:'back',
                461:'back',19:'pause',80:'pause',415:'ok',413:'pause'};
document.addEventListener('keydown',e=>{
  const k=keyCodes[e.keyCode];
  if(!k) return;
  e.preventDefault();
  if(!e.repeat && !held.has(k)) press(k);
  held.add(k);
});
document.addEventListener('keyup',e=>held.delete(keyCodes[e.keyCode]));
$('hud').addEventListener('click',e=>press(e.target.closest('#nitro')?'up':'ok'));
window.addEventListener('blur',()=>{held.clear();pause();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) {held.clear();pause();silence();}
  else if(screen==='menu') theme('main_theme');
  lastTime=0;
});
$('world').addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  pause();
  renderer=fallback();
});
function gamepad() {
  let pad;
  try { pad=navigator.getGamepads && Array.from(navigator.getGamepads()).find(Boolean); } catch(e) {}
  padSteer=0;padBrake=false;
  if(!pad) {previousPad=[];return;}
  const down=i=>pad.buttons[i] && pad.buttons[i].pressed;
  const axis=pad.axes[0]||0, vertical=pad.axes[1]||0;
  padSteer=down(14)?-1:down(15)?1:Math.abs(axis)>.19?axis:0;
  padBrake=down(13)||down(6)||vertical>.65;
  const keys=[down(0),down(1),down(9),down(12)||(screen==='race'?down(2):vertical<-.6),down(13)||vertical>.6,padSteer<-.6,padSteer>.6];
  keys.forEach((on,i)=>{
    if(on && !previousPad[i]) press(['ok','back','pause','up','down','left','right'][i]);
  });
  previousPad=keys;
}
// Fall back to a shorter draw distance for distant karts and pickups only
// after sustained slow rendering. Hysteresis prevents switching every frame.
let frameCount=0,frameStart=0;
function monitorPace(ms) {
  if(!frameStart) { frameStart=ms; return; }
  frameCount++;
  const span=ms-frameStart;
  if(span<2500) return;
  const fps=1000*frameCount/span;
  // One resolution reduction per race, only after two slow windows.
  // Leave the HUD at native resolution. Restore on returning to the garage.
  if(fps<24) {
    if(renderer.economy && renderer.resolution) renderer.resolution(true);
    renderer.economy=true;
  }
  if(fps>28) renderer.economy=false;
  frameCount=0; frameStart=ms;
}
function frame(ms) {
  requestAnimationFrame(frame);
  if(document.hidden) return;
  const dt=lastTime?Math.min(.12,(ms-lastTime)/1000):0;
  lastTime=ms;
  gamepad();
  if(screen==='race') {
    if(countdown) {
      const before=Math.ceil(countdown);
      countdown=Math.max(0,countdown-dt);
      if(Math.ceil(countdown)!==before) sound(countdown?'pre_start_race':'start_race');
    } else {
      const input={steer:held.has('left')?-1:held.has('right')?1:padSteer,brake:held.has('down')||padBrake};
      const steps=Math.ceil(dt*60);
      for(let i=0;i<steps;i++) race.tick(dt/steps,input);
      if(race.lap===race.laps && race.laps>1 && music.playbackRate===1) music.playbackRate=1.1;
      if(engine && settings.audio!==2) {
        engine.gain.gain.value=.055;
        engine.oscillator.frequency.value=50+race.me.v*3.2;
      }
    }
    if(race.done) {hud(race,0);finish();return;}
  }
  if(screen==='finish') race.celebration+=dt;
  if(ms-lastDraw<(screen==='race'?30:65)) return;
  lastDraw=ms;
  if(screen==='race') {
    hud(race,countdown);
    if(!countdown) monitorPace(ms);
  } else frameStart=frameCount=0;
  if(screen==='menu'||screen==='race'||(screen==='finish' && race.celebration<2.8)) renderer.scene(race,screen==='menu',ms*.001);
}
menu();
requestAnimationFrame(frame);
