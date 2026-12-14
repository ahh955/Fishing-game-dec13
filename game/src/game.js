// Samudra Neon — Neon Abyss Angler. Split-view deep-sea fishing:
// night boat above, glowing abyss below. Vanilla canvas, classic script.
var cv = document.getElementById("cv"), ctx = cv.getContext("2d");
var W = 1280, H = 800, WL = 330; // waterline y
var T = 0, lastTs = 0;
var state = "title"; // title, idle, charge, cast, wait, bite, fight, card, over
var spot = 0, score = 0, coins = 0, caught = 0, streak = 0, bestStreak = 0;
var dayLeft = 240, overlay = null; // "log" | "shop"
var gear = { rod:0, line:0, lure:0, net:0 };
var log = {}; // species id -> {count, best}
var banner = null, bannerT = 0, shake = 0;
var particles = [], floaters = [];
var hotspot = { x: 900, r: 90, dir: 1 };
var castAnim = null, bobber = null, biteTimer = 0, nibbleT = 0, hookWindow = 0;
var fight = null, card = null, power = 0, powerDir = 1, holding = false;
var stars = [], plankton = [], jellies = [], bgFish = [], bubbles = [];
for (var i=0;i<160;i++) stars.push({x:Math.random()*W, y:Math.random()*300, r:Math.random()*1.8+0.4, tw:Math.random()*6.28});
for (var i=0;i<130;i++) plankton.push({x:Math.random()*W, y:WL+20+Math.random()*(H-WL-40), r:Math.random()*2.4+0.6, ph:Math.random()*6.28, hue:Math.random()});
for (var i=0;i<7;i++) jellies.push({x:80+Math.random()*1120, y:WL+90+Math.random()*300, s:14+Math.random()*22, ph:Math.random()*6.28, hue:Math.random()});
for (var i=0;i<16;i++) bgFish.push({x:Math.random()*W, y:WL+50+Math.random()*360, s:16+Math.random()*42, v:(Math.random()<0.5?-1:1)*(8+Math.random()*22), ph:Math.random()*6.28, hue:Math.random()});
for (var i=0;i<50;i++) bubbles.push({x:Math.random()*W, y:WL+Math.random()*(H-WL), r:1+Math.random()*3.5, v:14+Math.random()*30});

function rnd(a,b){ return a + Math.random()*(b-a); }
function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }
function lerp(a,b,t){ return a+(b-a)*t; }
function showBanner(text, sub, color){ banner = {text:text, sub:sub||"", color:color||"#ffd740"}; bannerT = 2.2; SFX.banner(); }
function burst(x,y,n,color,spread,up){
  for(var i=0;i<n;i++){ var a=rnd(0,6.28), sp=rnd(30,spread||220);
    particles.push({x:x,y:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-(up||140),life:rnd(0.5,1.1),t:0,color:color,r:rnd(1.5,4)}); }
}
function floater(x,y,text,color){ floaters.push({x:x,y:y,text:text,color:color||"#fff",t:0}); }

// ---------- input ----------
function press(){
  audioInit();
  if (overlay) return;
  if (state==="title"){ state="idle"; return; }
  if (state==="over"){ resetDay(); return; }
  if (state==="card"){ state="idle"; card=null; return; }
  if (state==="idle"){ state="charge"; power=0; powerDir=1; holding=true; }
  else if (state==="bite"){ hookFish(); }
  else if (state==="fight"){ holding=true; }
}
function release(){
  if (state==="charge" && holding){ holding=false; throwCast(); }
  holding = false;
}
window.addEventListener("keydown", function(e){
  if (e.repeat) return;
  var k = e.key.toLowerCase();
  if (k===" "||k==="enter"){ e.preventDefault(); press(); }
  else if (k==="1"||k==="2"||k==="3"){ if(state==="idle"||state==="title"){ spot=+k-1; state="idle"; overlay=null; showBanner(SPOTS[spot].name.toUpperCase(), SPOTS[spot].sub, SPOTS[spot].glow); } }
  else if (k==="l"){ overlay = overlay==="log"?null:"log"; }
  else if (k==="b"){ overlay = overlay==="shop"?null:"shop"; }
  else if (k==="escape"){ overlay=null; }
  else if (overlay==="shop" && ["q","w","e","r"].indexOf(k)>=0){ buyGear(["rod","line","lure","net"][["q","w","e","r"].indexOf(k)]); }
});
window.addEventListener("keyup", function(e){ if(e.key===" ") release(); });
cv.addEventListener("mousedown", press);
window.addEventListener("mouseup", release);
cv.addEventListener("touchstart", function(e){ e.preventDefault(); press(); }, {passive:false});
cv.addEventListener("touchend", function(e){ e.preventDefault(); release(); }, {passive:false});

function buyGear(id){
  var item = SHOP.filter(function(s){return s.id===id;})[0];
  var lvl = gear[id];
  if (lvl>=3 || coins < item.prices[lvl]){ SFX.snap(); return; }
  coins -= item.prices[lvl]; gear[id]++; SFX.buy();
  floater(W/2, 200, item.name+" Lv."+(lvl+1)+"!", "#ffd740");
}
function resetDay(){
  score=0; coins=0; caught=0; streak=0; bestStreak=0; dayLeft=240; log={};
  gear={rod:0,line:0,lure:0,net:0}; state="idle"; fight=null; card=null; bobber=null;
}

// ---------- fishing flow ----------
function throwCast(){
  var dist = 260 + power*560 + gear.rod*30;
  var tx = clamp(360 + dist, 430, 1210);
  castAnim = { t:0, dur:0.85, x0:392, y0:196, x1:tx, y1:WL+6 };
  state = "cast"; SFX.cast();
}
function landBobber(){
  bobber = { x:castAnim.x1, y:WL+6, dip:0 };
  castAnim = null; state = "wait";
  var inHot = Math.abs(bobber.x - hotspot.x) < hotspot.r;
  bobber.hot = inHot;
  biteTimer = inHot ? rnd(1.2,2.6) : rnd(3.2,6.5);
  nibbleT = rnd(0.8,1.8);
  SFX.splash(); burst(bobber.x, WL+4, 26, "#b3e5fc", 160, 190);
  if (inHot) showBanner("HOTSPOT!", "ikan berkumpul di sini — gigitan cepat!", "#69f0ae");
}
function pickSpecies(){
  var pool = SPECIES.filter(function(s){ return s.spots.indexOf(spot)>=0; });
  var weights = pool.map(function(s){
    var w = [46,26,13,7,3][s.rarity];
    if (bobber && bobber.hot) w *= (1 + s.rarity*0.55);
    w *= (1 + gear.lure*0.22*s.rarity);
    return w;
  });
  var total = weights.reduce(function(a,b){return a+b;},0), roll = Math.random()*total;
  for (var i=0;i<pool.length;i++){ roll -= weights[i]; if (roll<=0) return pool[i]; }
  return pool[0];
}
function startBite(){
  state = "bite"; hookWindow = 0.85; SFX.bite();
  burst(bobber.x, WL+2, 30, "#ffffff", 200, 240);
}
function hookFish(){
  var sp = pickSpecies();
  var weight = rnd(sp.w[0], sp.w[1]) * (0.75 + Math.random()*0.5);
  fight = { sp:sp, weight:weight, dist: clamp((bobber.x-360)/7.5, 45, 115),
    tension:42, phase:rnd(0,6.28), surge:0, surgeT:rnd(1.2,2.4), leap:0, leapT:rnd(1.6,3),
    perfect:true, x:bobber.x, y:WL+70, reelSfx:0 };
  bobber = null; state = "fight"; shake = 7; SFX.hook();
  burst(fight.x, WL+2, 46, sp.glow, 280, 300);
  if (sp.rarity>=4) showBanner("LEGENDARY!", sp.name+" melawan!", "#ffd740");
  else if (sp.rarity===3) showBanner("IKAN EPIC!", sp.name, "#e040fb");
  else if (sp.rarity===2) showBanner("IKAN BESAR!", sp.name, "#40c4ff");
  else showBanner("STRIKE!", sp.name, "#69f0ae");
}
function loseFish(why){
  streak = 0; fight = null; state = "idle"; SFX.snap();
  showBanner(why==="snap" ? "SENAR PUTUS!" : "IKAN LEPAS!", why==="snap" ? "tension terlalu tinggi" : "terlalu kendur", "#ff5252");
}
function landFish(){
  var sp = fight.sp, w = fight.weight;
  var isNew = !log[sp.id];
  var prevBest = isNew ? 0 : log[sp.id].best;
  var isRecord = !isNew && w > prevBest;
  if (isNew) log[sp.id] = { count:0, best:0 };
  log[sp.id].count++; log[sp.id].best = Math.max(log[sp.id].best, w);
  caught++; streak++; bestStreak = Math.max(bestStreak, streak);
  var coinGain = Math.round(sp.coins * (0.7 + w/sp.w[1]) * (1 + gear.net*0.18) * (fight.perfect?1.5:1) * (1 + Math.min(streak,10)*0.04));
  var scoreGain = Math.round(coinGain*2.2 + sp.rarity*160 + w*4);
  coins += coinGain; score += scoreGain;
  var wasPerfect = fight.perfect;
  card = { sp:sp, weight:w, coins:coinGain, score:scoreGain, isNew:isNew, isRecord:isRecord, perfect:wasPerfect, t:0 };
  fight = null; state = "card"; shake = 5;
  SFX.catchJingle(sp.rarity); setTimeout(function(){SFX.coin();}, 350);
  burst(430, WL-60, 70, sp.glow, 340, 320);
  if (sp.rarity>=4) showBanner("TROPHY CATCH!", sp.name+" "+w.toFixed(1)+" kg", "#ffd740");
  else if (isRecord) showBanner("REKOR BARU!", sp.name+" "+w.toFixed(1)+" kg", "#ffd740");
  else if (wasPerfect) showBanner("SEMPURNA!", "+50% koin", "#69f0ae");
}

// ---------- update ----------
function update(dt){
  T += dt;
  if (bannerT>0) bannerT -= dt;
  shake = Math.max(0, shake - dt*22);
  hotspot.x += hotspot.dir * dt * 16;
  if (hotspot.x > 1130) hotspot.dir = -1;
  if (hotspot.x < 560) hotspot.dir = 1;
  particles = particles.filter(function(p){ p.t+=dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.vy+=520*dt; return p.t<p.life; });
  floaters = floaters.filter(function(f){ f.t+=dt; f.y-=dt*42; return f.t<1.6; });
  bubbles.forEach(function(b){ b.y -= b.v*dt; b.x += Math.sin(T*2+b.r*7)*dt*8; if(b.y<WL+8){ b.y=H-14; b.x=Math.random()*W; } });
  bgFish.forEach(function(f){ f.x += f.v*dt; if(f.x>W+90) f.x=-90; if(f.x<-90) f.x=W+90; });
  if (state!=="title" && state!=="over" && !overlay){
    dayLeft -= dt;
    if (dayLeft<=0){ dayLeft=0; state="over"; fight=null; bobber=null; }
  }
  if (state==="charge"){
    power += powerDir * dt * 0.85;
    if (power>=1){ power=1; powerDir=-1; }
    if (power<=0){ power=0; powerDir=1; }
  }
  if (state==="cast" && castAnim){
    castAnim.t += dt;
    if (castAnim.t >= castAnim.dur) landBobber();
  }
  if (state==="wait" && bobber){
    biteTimer -= dt; nibbleT -= dt;
    bobber.dip = Math.max(0, bobber.dip - dt*3);
    if (nibbleT<=0 && biteTimer>0.6){ nibbleT = rnd(0.9,2); bobber.dip = 1; SFX.nibble(); burst(bobber.x, WL+3, 7, "#b3e5fc", 70, 90); }
    if (biteTimer<=0) startBite();
  }
  if (state==="bite"){
    hookWindow -= dt;
    if (bobber) bobber.dip = 1.6;
    if (hookWindow<=0){ bobber=null; streak=0; state="idle"; showBanner("TERLAMBAT!", "ikan kabur membawa umpan", "#ffab40"); }
  }
  if (state==="fight" && fight){
    var f = fight;
    f.phase += dt*2.4;
    f.surgeT -= dt;
    if (f.surgeT<=0){ f.surge = rnd(0.7,1.6) * (1+f.sp.rarity*0.28); f.surgeT = rnd(1.4,2.8); }
    f.surge = Math.max(0, f.surge - dt*0.9);
    f.leapT -= dt;
    if (f.leapT<=0 && f.leap<=0){ f.leap = 1; f.leapT = rnd(2,3.6); SFX.splash(); burst(f.x, WL+2, 38, f.sp.glow, 260, 300); }
    if (f.leap>0) f.leap = Math.max(0, f.leap - dt*1.15);
    var pull = 10 + f.sp.rarity*2.6 + f.surge*11;
    if (holding){
      f.tension += (pull*1.75 - gear.line*2.2) * dt;
      f.dist -= (15.5 + gear.rod*3.2 - f.sp.rarity*1.1 - f.surge*5) * dt;
      f.reelSfx -= dt; if (f.reelSfx<=0){ f.reelSfx=0.13; SFX.reel(); }
      if (f.tension>82 && Math.random()<dt*3) SFX.strain();
    } else {
      f.tension -= 23*dt;
      f.dist += (2.2 + f.surge*7) * dt;
    }
    f.tension = clamp(f.tension, 0, 112);
    if (f.tension>=100){ f.perfect=false; loseFish("snap"); return; }
    if (f.tension>86) f.perfect = false;
    if (f.tension<=1 && !holding && f.dist>102){ loseFish("slack"); return; }
    f.dist = clamp(f.dist, 0, 130);
    f.x = 400 + f.dist*6.4 + Math.sin(f.phase)*26;
    f.y = WL + 66 + Math.sin(f.phase*1.7)*30 - (f.leap>0 ? Math.sin(f.leap*Math.PI)*168 : 0);
    if (f.dist<=2) landFish();
  }
  if (state==="card" && card) card.t += dt;
}

// ---------- drawing helpers ----------
function grad(x0,y0,x1,y1,stops){
  var g = ctx.createLinearGradient(x0,y0,x1,y1);
  stops.forEach(function(s,i){ g.addColorStop(i/(stops.length-1), s); });
  return g;
}
function rr(x,y,w,h,r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
function panel(x,y,w,h,fill){ rr(x,y,w,h,12); ctx.fillStyle=fill||"rgba(3,16,38,0.72)"; ctx.fill(); ctx.strokeStyle="rgba(0,229,255,0.45)"; ctx.lineWidth=1.5; ctx.stroke(); }
function text(str,x,y,size,color,align,weight){
  ctx.font = (weight||"700")+" "+size+"px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = align||"left"; ctx.textBaseline="middle";
  ctx.fillStyle = color||"#fff"; ctx.fillText(str,x,y);
}
function glowDot(x,y,r,color,alpha){
  var g = ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color); g.addColorStop(1,"rgba(0,0,0,0)");
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle=g;
  ctx.beginPath(); ctx.arc(x,y,r,0,6.29); ctx.fill(); ctx.restore();
}

// hero fish, facing left, len = body length px
function drawFish(sp, x, y, len, flip, alpha, glowAmt){
  ctx.save(); ctx.translate(x,y); ctx.scale(flip?-1:1,1);
  if (alpha!==undefined) ctx.globalAlpha = alpha;
  var h = len*0.42;
  if (glowAmt) glowDot(0,0,len*0.95,sp.glow,glowAmt);
  // tail
  ctx.fillStyle = sp.fin;
  ctx.beginPath(); ctx.moveTo(len*0.34,0);
  ctx.quadraticCurveTo(len*0.62,-h*0.85,len*0.72,-h*0.95);
  ctx.quadraticCurveTo(len*0.6,0,len*0.72,h*0.95);
  ctx.quadraticCurveTo(len*0.62,h*0.85,len*0.34,0); ctx.fill();
  // body
  var bg = ctx.createLinearGradient(0,-h/2,0,h/2);
  bg.addColorStop(0,sp.glow); bg.addColorStop(0.35,sp.body); bg.addColorStop(1,sp.fin);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(-len/2,0);
  ctx.quadraticCurveTo(-len*0.28,-h*0.62,len*0.1,-h*0.5);
  ctx.quadraticCurveTo(len*0.42,-h*0.3,len*0.42,0);
  ctx.quadraticCurveTo(len*0.42,h*0.3,len*0.1,h*0.5);
  ctx.quadraticCurveTo(-len*0.28,h*0.62,-len/2,0);
  ctx.fill();
  // neon stripe + spots
  ctx.strokeStyle = sp.glow; ctx.lineWidth = Math.max(2,len*0.035);
  ctx.shadowColor = sp.glow; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.moveTo(-len*0.44,h*0.05);
  ctx.quadraticCurveTo(0,-h*0.16,len*0.4,0); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = sp.glow;
  for(var i=0;i<6;i++){ ctx.beginPath(); ctx.arc(-len*0.3+i*len*0.13, Math.sin(i*2.1)*h*0.22, Math.max(1.6,len*0.022),0,6.29); ctx.fill(); }
  // dorsal + pectoral fins
  ctx.fillStyle = sp.fin; ctx.globalAlpha *= 0.92;
  ctx.beginPath(); ctx.moveTo(-len*0.05,-h*0.48); ctx.quadraticCurveTo(len*0.14,-h*1.05,len*0.3,-h*0.42); ctx.quadraticCurveTo(len*0.1,-h*0.34,-len*0.05,-h*0.48); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-len*0.18,h*0.28); ctx.quadraticCurveTo(-len*0.02,h*0.85,len*0.14,h*0.4); ctx.quadraticCurveTo(-len*0.05,h*0.3,-len*0.18,h*0.28); ctx.fill();
  ctx.globalAlpha = alpha!==undefined?alpha:1;
  // gill + eye + mouth
  ctx.strokeStyle="rgba(0,0,0,0.35)"; ctx.lineWidth=Math.max(1.5,len*0.02);
  ctx.beginPath(); ctx.arc(-len*0.24,0,h*0.34,-1.1,1.1); ctx.stroke();
  ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(-len*0.36,-h*0.14,Math.max(3,len*0.055),0,6.29); ctx.fill();
  ctx.fillStyle="#0a1428"; ctx.beginPath(); ctx.arc(-len*0.375,-h*0.14,Math.max(1.8,len*0.032),0,6.29); ctx.fill();
  ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(-len*0.39,-h*0.19,Math.max(1,len*0.014),0,6.29); ctx.fill();
  ctx.strokeStyle="rgba(0,0,0,0.5)"; ctx.lineWidth=Math.max(1.5,len*0.018);
  ctx.beginPath(); ctx.moveTo(-len/2,h*0.08); ctx.quadraticCurveTo(-len*0.44,h*0.16,-len*0.38,h*0.1); ctx.stroke();
  // shape extras
  if (sp.shape===6){ // marlin bill
    ctx.fillStyle=sp.fin; ctx.beginPath(); ctx.moveTo(-len/2,-h*0.05); ctx.lineTo(-len*0.85,0); ctx.lineTo(-len/2,h*0.07); ctx.fill();
  }
  if (sp.shape===8){ // dragon horns + whiskers
    ctx.strokeStyle="#ffd740"; ctx.lineWidth=Math.max(2,len*0.03);
    ctx.beginPath(); ctx.moveTo(-len*0.34,-h*0.4); ctx.quadraticCurveTo(-len*0.2,-h*0.95,-len*0.02,-h*0.9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-len*0.48,h*0.1); ctx.quadraticCurveTo(-len*0.72,h*0.4,-len*0.6,h*0.75); ctx.stroke();
  }
  if (sp.shape===5){ // ray wings hint
    ctx.fillStyle=sp.body; ctx.globalAlpha*=0.85;
    ctx.beginPath(); ctx.moveTo(-len*0.1,-h*0.3); ctx.quadraticCurveTo(len*0.1,-h*1.5,len*0.42,-h*0.2); ctx.fill();
    ctx.globalAlpha = alpha!==undefined?alpha:1;
  }
  ctx.restore();
}

// ---------- scene ----------
function drawScene(){
  var S = SPOTS[spot];
  // sky
  ctx.fillStyle = grad(0,0,0,WL,S.sky); ctx.fillRect(0,0,W,WL);
  if (spot!==1){
    stars.forEach(function(s){ ctx.globalAlpha = 0.45+0.55*Math.abs(Math.sin(T*1.4+s.tw)); ctx.fillStyle="#e3f2fd"; ctx.beginPath(); ctx.arc(s.x,s.y,s.r,0,6.29); ctx.fill(); });
    ctx.globalAlpha = 1;
  }
  if (S.aurora){
    for(var b=0;b<3;b++){
      ctx.save(); ctx.globalAlpha = 0.55-b*0.12;
      ctx.fillStyle = grad(0,20+b*36,0,170+b*36,["rgba(0,255,170,0)","rgba(0,255,170,0.85)","rgba(160,0,255,0.5)","rgba(160,0,255,0)"]);
      ctx.beginPath(); ctx.moveTo(0,90+b*40);
      for(var x=0;x<=W;x+=40) ctx.lineTo(x, 90+b*40 + Math.sin(x*0.006+T*0.7+b*1.7)*34);
      for(var x2=W;x2>=0;x2-=40) ctx.lineTo(x2, 190+b*40 + Math.sin(x2*0.006+T*0.7+b*1.7)*34);
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  // moon / sun
  var mx = 1055, my = 92;
  glowDot(mx,my,150, spot===1?"#fff59d":"#b3e5fc", 0.55);
  ctx.fillStyle = spot===1 ? "#fff9c4" : "#eceff1";
  ctx.beginPath(); ctx.arc(mx,my,spot===1?44:38,0,6.29); ctx.fill();
  if (spot!==1){ ctx.fillStyle="rgba(176,190,197,0.55)";
    [[-12,-8,8],[14,10,6],[4,-18,5],[-20,14,5]].forEach(function(c){ ctx.beginPath(); ctx.arc(mx+c[0],my+c[1],c[2],0,6.29); ctx.fill(); }); }
  // distant islands + volcano + lighthouse
  ctx.fillStyle = spot===1 ? "#2e7d6b" : "#160a33";
  ctx.beginPath(); ctx.moveTo(0,WL); ctx.quadraticCurveTo(120,WL-66,300,WL-30); ctx.quadraticCurveTo(430,WL-8,560,WL); ctx.closePath(); ctx.fill();
  if (S.volcano){
    var vx=770;
    ctx.fillStyle = spot===2 ? "#3d1230" : "#341a5e";
    ctx.beginPath(); ctx.moveTo(vx-190,WL); ctx.lineTo(vx-34,WL-168); ctx.lineTo(vx+34,WL-168); ctx.lineTo(vx+200,WL); ctx.closePath(); ctx.fill();
    ctx.fillStyle="#ff5722"; ctx.beginPath(); ctx.ellipse(vx,WL-168,36,9,0,0,6.29); ctx.fill();
    glowDot(vx,WL-172,90,"#ff7043",0.6);
    ctx.strokeStyle="#ff9800"; ctx.lineWidth=5; ctx.shadowColor="#ff5722"; ctx.shadowBlur=16;
    ctx.beginPath(); ctx.moveTo(vx-6,WL-164); ctx.quadraticCurveTo(vx-26,WL-90,vx-52,WL-6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(vx+14,WL-164); ctx.quadraticCurveTo(vx+40,WL-96,vx+74,WL-8); ctx.stroke();
    ctx.shadowBlur=0;
    ctx.fillStyle="rgba(200,200,220,0.35)";
    for(var s2=0;s2<5;s2++){ ctx.beginPath(); ctx.arc(vx+Math.sin(T*0.6+s2)*16+s2*9, WL-190-s2*26-((T*14+s2*30)%26), 15+s2*7,0,6.29); ctx.fill(); }
  }
  if (S.lighthouse){
    var lx=1180;
    ctx.fillStyle = spot===1 ? "#33691e" : "#12082c";
    ctx.beginPath(); ctx.moveTo(lx-90,WL); ctx.quadraticCurveTo(lx,WL-56,lx+100,WL); ctx.closePath(); ctx.fill();
    for(var seg=0;seg<4;seg++){ ctx.fillStyle = seg%2? "#e53935":"#fafafa"; ctx.fillRect(lx-13+seg*1.2, WL-52-(seg+1)*30, 26-seg*2.4, 30); }
    ctx.fillStyle="#263238"; ctx.fillRect(lx-16,WL-196,32,12);
    glowDot(lx,WL-188,60,"#fff59d",0.8);
    ctx.fillStyle="#fff9c4"; ctx.beginPath(); ctx.arc(lx,WL-188,8,0,6.29); ctx.fill();
    ctx.save(); ctx.globalAlpha=0.2; ctx.fillStyle="#fff59d";
    var ang = Math.sin(T*0.55)*0.5;
    ctx.beginPath(); ctx.moveTo(lx,WL-188);
    ctx.lineTo(lx-Math.cos(ang)*430, WL-188+Math.sin(ang)*430-60);
    ctx.lineTo(lx-Math.cos(ang)*430, WL-188+Math.sin(ang)*430+70);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  // horizon glow band
  ctx.fillStyle = grad(0,WL-70,0,WL,["rgba(0,0,0,0)",S.horizon]); ctx.globalAlpha=0.35; ctx.fillRect(0,WL-70,W,70); ctx.globalAlpha=1;
  // underwater
  ctx.fillStyle = grad(0,WL,0,H,S.deep); ctx.fillRect(0,WL,W,H-WL);
  // god rays underwater
  ctx.save(); ctx.globalAlpha = spot===1?0.2:0.13; ctx.fillStyle="#b3e5fc";
  for(var r=0;r<6;r++){ var rx=120+r*205+Math.sin(T*0.4+r)*22;
    ctx.beginPath(); ctx.moveTo(rx,WL); ctx.lineTo(rx+52,WL); ctx.lineTo(rx+150,H); ctx.lineTo(rx+30,H); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  // plankton glow
  plankton.forEach(function(p){
    var a = 0.35+0.65*Math.abs(Math.sin(T*1.8+p.ph));
    ctx.globalAlpha=a; ctx.fillStyle = p.hue<0.5?S.glow:(p.hue<0.8?"#ff80ab":"#ccff90");
    ctx.shadowColor=ctx.fillStyle; ctx.shadowBlur=8;
    ctx.beginPath(); ctx.arc(p.x+Math.sin(T+p.ph)*7,p.y,p.r,0,6.29); ctx.fill();
  });
  ctx.shadowBlur=0; ctx.globalAlpha=1;
  // background fish silhouettes with glow stripe
  bgFish.forEach(function(f){
    var sp = SPECIES[Math.floor(f.hue*SPECIES.length)%SPECIES.length];
    drawFish(sp, f.x, f.y+Math.sin(T*1.6+f.ph)*9, f.s*2.1, f.v<0, 0.5, 0.16);
  });
  // jellyfish
  jellies.forEach(function(j){
    var jy = j.y + Math.sin(T*0.9+j.ph)*16, pulse = 1+Math.sin(T*2.4+j.ph)*0.12;
    var col = j.hue<0.5?"#ea80fc":(j.hue<0.8?"#40c4ff":"#ff80ab");
    glowDot(j.x,jy,j.s*2.4,col,0.35);
    ctx.fillStyle=col; ctx.globalAlpha=0.75;
    ctx.beginPath(); ctx.ellipse(j.x,jy,j.s*pulse,j.s*0.72,0,Math.PI,0); ctx.fill();
    ctx.globalAlpha=0.6; ctx.strokeStyle=col; ctx.lineWidth=2.4;
    for(var tn=-2;tn<=2;tn++){ ctx.beginPath(); ctx.moveTo(j.x+tn*j.s*0.34,jy+2);
      ctx.quadraticCurveTo(j.x+tn*j.s*0.34+Math.sin(T*3+j.ph+tn)*9,jy+j.s*1.2,j.x+tn*j.s*0.3,jy+j.s*2.1); ctx.stroke(); }
    ctx.globalAlpha=1;
  });
  bubbles.forEach(function(b){ ctx.strokeStyle="rgba(179,229,252,0.55)"; ctx.lineWidth=1.2; ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,6.29); ctx.stroke(); });
  drawReef(S);
  // surface waves
  for(var wv=0;wv<3;wv++){
    ctx.strokeStyle = wv===0?"rgba(255,255,255,0.85)":"rgba(0,229,255,"+(0.4-wv*0.12)+")";
    ctx.lineWidth = wv===0?3:2;
    ctx.beginPath();
    for(var x3=0;x3<=W;x3+=16){ var yy=WL+wv*9+Math.sin(x3*0.022+T*2.2+wv*1.4)*4.5; x3===0?ctx.moveTo(x3,yy):ctx.lineTo(x3,yy); }
    ctx.stroke();
  }
  // moon glitter column
  ctx.fillStyle="rgba(255,249,196,0.5)";
  for(var gl=0;gl<26;gl++){ var gy=WL+8+gl*7, gw=14+gl*3.4+Math.sin(T*3+gl*2.4)*16;
    ctx.globalAlpha=0.5-gl*0.016; ctx.fillRect(mx-gw/2+Math.sin(T*2+gl)*12, gy, gw, 2.6); }
  ctx.globalAlpha=1;
  drawHotspot(S);
  drawBoat(S);
}
function drawReef(S){
  // seabed
  ctx.fillStyle = spot===1 ? "#8a6d3b" : "#0a1e3a";
  ctx.beginPath(); ctx.moveTo(0,H);
  for(var x=0;x<=W;x+=64) ctx.lineTo(x, H-38-Math.sin(x*0.008+2)*20-Math.sin(x*0.021)*8);
  ctx.lineTo(W,H); ctx.closePath(); ctx.fill();
  var corals = ["#ff4081","#ff9100","#e040fb","#00e5ff","#69f0ae","#ffd740"];
  var seed = 7;
  function srand(){ seed=(seed*16807)%2147483647; return seed/2147483647; }
  for(var i=0;i<26;i++){
    var cx = 26+srand()*1228, ch = 34+srand()*86, col = corals[i%corals.length];
    var baseY = H-30-Math.sin(cx*0.008+2)*20;
    ctx.strokeStyle=col; ctx.lineWidth=5+srand()*4; ctx.lineCap="round";
    ctx.shadowColor=col; ctx.shadowBlur=10;
    ctx.beginPath(); ctx.moveTo(cx,baseY);
    ctx.quadraticCurveTo(cx+Math.sin(i*3)*14, baseY-ch*0.6, cx+Math.sin(i*5)*20, baseY-ch); ctx.stroke();
    ctx.lineWidth=3.4;
    ctx.beginPath(); ctx.moveTo(cx,baseY-ch*0.45); ctx.quadraticCurveTo(cx-22,baseY-ch*0.7,cx-30,baseY-ch*0.92); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx,baseY-ch*0.6); ctx.quadraticCurveTo(cx+24,baseY-ch*0.82,cx+32,baseY-ch*1.02); ctx.stroke();
    ctx.shadowBlur=0;
    ctx.fillStyle=col; ctx.beginPath(); ctx.arc(cx+Math.sin(i*5)*20,baseY-ch,4.6,0,6.29); ctx.fill();
  }
  // seaweed
  ctx.strokeStyle = spot===1?"#2e9e5b":"#00bfa5"; ctx.lineWidth=4; ctx.lineCap="round";
  for(var k=0;k<18;k++){
    var sx=40+k*70+((k*37)%29), sh=60+((k*53)%80), sy=H-34-Math.sin(sx*0.008+2)*20;
    ctx.beginPath(); ctx.moveTo(sx,sy);
    ctx.quadraticCurveTo(sx+Math.sin(T*1.6+k)*16, sy-sh*0.55, sx+Math.sin(T*1.6+k+1)*22, sy-sh); ctx.stroke();
  }
  // treasure chest glow (spot 0/2) / anchor
  glowDot(150,H-72,66,"#ffd740",0.4);
  ctx.fillStyle="#6d4c41"; rr(112,H-96,76,44,6); ctx.fill();
  ctx.fillStyle="#4e342e"; rr(112,H-108,76,20,9); ctx.fill();
  ctx.fillStyle="#ffd740"; ctx.fillRect(144,H-108,12,56);
  ctx.beginPath(); ctx.arc(150,H-80,8,0,6.29); ctx.fill();
}
function drawHotspot(S){
  var pulse = 1+Math.sin(T*3.2)*0.07;
  ctx.save();
  ctx.strokeStyle="#69f0ae"; ctx.lineWidth=3; ctx.setLineDash([10,8]); ctx.lineDashOffset=-T*36;
  ctx.shadowColor="#69f0ae"; ctx.shadowBlur=14;
  ctx.beginPath(); ctx.ellipse(hotspot.x,WL+8,hotspot.r*pulse,hotspot.r*0.24*pulse,0,0,6.29); ctx.stroke();
  ctx.setLineDash([]); ctx.shadowBlur=0;
  for(var i=0;i<9;i++){ var bx=hotspot.x+Math.sin(T*2+i*2.4)*hotspot.r*0.72;
    ctx.strokeStyle="rgba(105,240,174,0.8)"; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.arc(bx, WL+16+((T*26+i*23)%44), 2.6+((i*7)%4),0,6.29); ctx.stroke(); }
  panel(hotspot.x-52, WL-46, 104, 26, "rgba(2,40,24,0.78)");
  text("HOTSPOT", hotspot.x, WL-32, 15, "#69f0ae", "center", "800");
  ctx.restore();
}

function rodTip(){
  var bend = state==="fight"&&fight ? clamp(fight.tension/100,0,1)*46 : (state==="charge"? power*30 : 6);
  return { x: 392 + bend*0.4, y: 196 + bend*0.55 };
}
function drawBoat(S){
  var bobY = Math.sin(T*1.7)*4, tilt = Math.sin(T*1.3)*0.016;
  ctx.save(); ctx.translate(300, WL+bobY); ctx.rotate(tilt);
  // reflection / wake
  ctx.fillStyle="rgba(0,229,255,0.16)";
  ctx.beginPath(); ctx.ellipse(0,26,190,17,0,0,6.29); ctx.fill();
  // hull
  var hg = ctx.createLinearGradient(0,-46,0,34);
  hg.addColorStop(0,"#8d4a2b"); hg.addColorStop(0.55,"#6d3418"); hg.addColorStop(1,"#3e1d0c");
  ctx.fillStyle=hg;
  ctx.beginPath(); ctx.moveTo(-178,-44); ctx.lineTo(186,-44);
  ctx.quadraticCurveTo(158,20,96,32); ctx.lineTo(-104,32);
  ctx.quadraticCurveTo(-162,16,-178,-44); ctx.closePath(); ctx.fill();
  ctx.strokeStyle="rgba(0,0,0,0.4)"; ctx.lineWidth=2;
  for(var pl=0;pl<3;pl++){ ctx.beginPath(); ctx.moveTo(-168+pl*10,-24+pl*19); ctx.quadraticCurveTo(0,-14+pl*19,172-pl*12,-24+pl*19); ctx.stroke(); }
  ctx.fillStyle="#ffb300"; ctx.fillRect(-178,-52,364,11);
  ctx.fillStyle="#e65100"; ctx.fillRect(-178,-41,364,5);
  // name on hull
  text("SAMUDRA NEON", 8, -8, 19, "#ffe082", "center", "800");
  // cabin + lantern mast
  ctx.fillStyle="#5d4037"; rr(-168,-118,104,68,7); ctx.fill();
  ctx.fillStyle="#3e2723"; rr(-176,-130,120,16,7); ctx.fill();
  ctx.fillStyle="#fff59d"; rr(-150,-104,34,34,4); ctx.fill(); rr(-104,-104,30,34,4); ctx.fill();
  glowDot(-133,-87,44,"#fff59d",0.5); glowDot(-89,-87,38,"#fff59d",0.45);
  ctx.strokeStyle="#4e342e"; ctx.lineWidth=6;
  ctx.beginPath(); ctx.moveTo(118,-50); ctx.lineTo(118,-196); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(118,-196); ctx.lineTo(178,-52); ctx.stroke();
  // string lights
  var cols=["#ff4081","#ffd740","#00e5ff","#69f0ae","#e040fb"];
  for(var li=0;li<9;li++){
    var lx2=118+li*7.5, ly2=-196+li*18+Math.sin(T*3+li)*2;
    glowDot(lx2,ly2,17,cols[li%5],0.75);
    ctx.fillStyle=cols[li%5]; ctx.beginPath(); ctx.arc(lx2,ly2,4.4,0,6.29); ctx.fill();
  }
  glowDot(118,-206,54,"#fff59d",0.8);
  ctx.fillStyle="#fff9c4"; ctx.beginPath(); ctx.arc(118,-206,9,0,6.29); ctx.fill();
  ctx.strokeStyle="#263238"; ctx.lineWidth=2.4; rr(106,-220,24,28,5); ctx.stroke();
  // crates, barrel, net, caught fish pile
  ctx.fillStyle="#795548"; rr(-52,-84,44,34,4); ctx.fill();
  ctx.strokeStyle="#4e342e"; ctx.lineWidth=2; ctx.strokeRect(-52,-84,44,34);
  ctx.beginPath(); ctx.moveTo(-52,-84); ctx.lineTo(-8,-50); ctx.moveTo(-8,-84); ctx.lineTo(-52,-50); ctx.stroke();
  ctx.fillStyle="#1565c0"; rr(24,-82,30,32,6); ctx.fill();
  ctx.fillStyle="#0d47a1"; ctx.fillRect(24,-70,30,5); ctx.fillRect(24,-58,30,5);
  if (caught>0) drawFish(SPECIES[1], -30, -92, 52, false, 1, 0.25);
  // angler (big, detailed)
  var ax=64, ay=-50;
  ctx.fillStyle="#263238"; // legs
  ctx.fillRect(ax-13,ay-52,12,52); ctx.fillRect(ax+4,ay-52,12,52);
  ctx.fillStyle="#111"; ctx.fillRect(ax-16,ay-6,19,7); ctx.fillRect(ax+2,ay-6,19,7);
  var jg=ctx.createLinearGradient(ax,ay-118,ax,ay-48);
  jg.addColorStop(0,"#ff7043"); jg.addColorStop(1,"#d84315");
  ctx.fillStyle=jg; rr(ax-20,ay-120,42,74,13); ctx.fill(); // jacket
  ctx.fillStyle="#ffd740"; ctx.fillRect(ax-20,ay-96,42,8); // reflective stripe
  ctx.fillStyle="#37474f"; rr(ax-15,ay-82,13,15,3); ctx.fill(); rr(ax+5,ay-82,13,15,3); ctx.fill();
  // head + hat + beard
  ctx.fillStyle="#f2b183"; ctx.beginPath(); ctx.arc(ax+2,ay-134,17,0,6.29); ctx.fill();
  ctx.fillStyle="#4e342e"; ctx.beginPath(); ctx.arc(ax+9,ay-124,11,0.2,2.6); ctx.fill(); // beard
  ctx.fillStyle="#00897b"; ctx.beginPath(); ctx.ellipse(ax+2,ay-147,27,8,0,0,6.29); ctx.fill();
  rr(ax-15,ay-166,34,21,8); ctx.fill();
  ctx.fillStyle="#ffd740"; ctx.fillRect(ax-15,ay-152,34,6);
  ctx.fillStyle="#102027"; ctx.beginPath(); ctx.arc(ax+13,ay-136,2.6,0,6.29); ctx.fill();
  // arms to rod
  ctx.strokeStyle="#e64a19"; ctx.lineWidth=13; ctx.lineCap="round";
  ctx.beginPath(); ctx.moveTo(ax+14,ay-106); ctx.quadraticCurveTo(ax+40,ay-92,ax+52,ay-76); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax+10,ay-92); ctx.quadraticCurveTo(ax+34,ay-80,ax+44,ay-64); ctx.stroke();
  ctx.fillStyle="#f2b183"; ctx.beginPath(); ctx.arc(ax+52,ay-76,7.5,0,6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(ax+44,ay-64,7,0,6.29); ctx.fill();
  ctx.restore();
  // rod (world coords, bends with tension)
  var tip = rodTip(), handX=416, handY=WL-126+bobY;
  ctx.strokeStyle="#102027"; ctx.lineWidth=7; ctx.lineCap="round";
  ctx.beginPath(); ctx.moveTo(handX-26,handY+16);
  ctx.quadraticCurveTo(430,232+bobY,tip.x,tip.y+bobY); ctx.stroke();
  ctx.strokeStyle="#00e5ff"; ctx.lineWidth=2.6;
  ctx.beginPath(); ctx.moveTo(handX-26,handY+16);
  ctx.quadraticCurveTo(430,232+bobY,tip.x,tip.y+bobY); ctx.stroke();
  // reel
  ctx.fillStyle="#ffd740"; ctx.beginPath(); ctx.arc(handX-8,handY+20,10,0,6.29); ctx.fill();
  ctx.fillStyle="#263238"; ctx.beginPath(); ctx.arc(handX-8,handY+20,4.5,0,6.29); ctx.fill();
  return { tipX:tip.x, tipY:tip.y+bobY };
}

function drawLineAndFish(rod){
  var S = SPOTS[spot];
  if (state==="cast" && castAnim){
    var p = castAnim.t/castAnim.dur;
    var lx = lerp(castAnim.x0,castAnim.x1,p), ly = lerp(castAnim.y0,castAnim.y1,p) - Math.sin(p*Math.PI)*230;
    ctx.strokeStyle="rgba(255,255,255,0.85)"; ctx.lineWidth=1.8;
    ctx.beginPath(); ctx.moveTo(rod.tipX,rod.tipY);
    ctx.quadraticCurveTo((rod.tipX+lx)/2, Math.min(rod.tipY,ly)-70, lx, ly); ctx.stroke();
    glowDot(lx,ly,20,S.glow,0.8);
    ctx.fillStyle="#ff1744"; ctx.beginPath(); ctx.arc(lx,ly,7,0,6.29); ctx.fill();
    ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(lx,ly-4,4.4,0,6.29); ctx.fill();
  }
  if (bobber && (state==="wait"||state==="bite")){
    var by = WL+4+Math.sin(T*2.6)*3 + bobber.dip*9;
    ctx.strokeStyle="rgba(255,255,255,0.9)"; ctx.lineWidth=1.8;
    ctx.beginPath(); ctx.moveTo(rod.tipX,rod.tipY);
    ctx.quadraticCurveTo((rod.tipX+bobber.x)/2, rod.tipY+90, bobber.x, by); ctx.stroke();
    ctx.strokeStyle="rgba(255,255,255,0.5)";
    for(var rip=0;rip<3;rip++){ ctx.beginPath(); ctx.ellipse(bobber.x,WL+9,16+rip*15+Math.sin(T*3-rip)*4,4.5+rip*3,0,0,6.29); ctx.stroke(); }
    glowDot(bobber.x,by,24,"#ff5252",0.65);
    ctx.fillStyle="#ff1744"; ctx.beginPath(); ctx.arc(bobber.x,by,8.5,0,6.29); ctx.fill();
    ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(bobber.x,by-5,5.2,0,6.29); ctx.fill();
    if (state==="bite"){
      var sc = 1+Math.sin(T*16)*0.14;
      ctx.save(); ctx.translate(bobber.x,by-64); ctx.scale(sc,sc);
      ctx.fillStyle="#ffd740"; ctx.shadowColor="#ffd740"; ctx.shadowBlur=22;
      ctx.beginPath(); ctx.arc(0,0,27,0,6.29); ctx.fill(); ctx.shadowBlur=0;
      text("!",0,2,42,"#b71c1c","center","900");
      ctx.restore();
    }
  }
  if (state==="fight" && fight){
    var f=fight;
    var fishLen = 150 + f.sp.rarity*44 + clamp(f.weight/3,0,60);
    var ang = f.leap>0 ? -0.65+ (1-f.leap)*1.3 : Math.sin(f.phase)*0.16;
    ctx.save(); ctx.translate(f.x,f.y); ctx.rotate(ang); ctx.translate(-f.x,-f.y);
    drawFish(f.sp, f.x, f.y, fishLen, false, 1, 0.55);
    ctx.restore();
    if (f.leap>0.12 && f.leap<0.9) burst(f.x+rnd(-50,50), WL+3, 2, "#e1f5fe", 150, 220);
    ctx.strokeStyle = f.tension>82 ? "#ff1744" : "rgba(255,255,255,0.92)";
    ctx.lineWidth = f.tension>82?2.6:1.8;
    ctx.beginPath(); ctx.moveTo(rod.tipX,rod.tipY);
    ctx.quadraticCurveTo((rod.tipX+f.x)/2, Math.min(rod.tipY,f.y)-40, f.x-fishLen*0.46, f.y-6); ctx.stroke();
    text(f.sp.name+" · "+f.weight.toFixed(1)+" kg", f.x, Math.max(100,f.y-fishLen*0.42-30), 21, f.sp.glow, "center", "800");
  }
  particles.forEach(function(p){
    ctx.globalAlpha = 1-p.t/p.life; ctx.fillStyle=p.color;
    ctx.shadowColor=p.color; ctx.shadowBlur=8;
    ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,6.29); ctx.fill();
  });
  ctx.shadowBlur=0; ctx.globalAlpha=1;
  floaters.forEach(function(fl){ ctx.globalAlpha=1-fl.t/1.6; text(fl.text,fl.x,fl.y,24,fl.color,"center","800"); });
  ctx.globalAlpha=1;
}

// ---------- HUD / overlays ----------
function drawHUD(){
  var S=SPOTS[spot];
  panel(16,14,560,64);
  text("SCORE",36,34,15,"#80deea","left","800");
  text(String(score),36,60,30,"#fff","left","900");
  text("CAUGHT",196,34,15,"#80deea","left","800");
  text(caught+" fish",196,60,28,"#69f0ae","left","900");
  text("COINS",336,34,15,"#80deea","left","800");
  ctx.fillStyle="#ffd740"; ctx.beginPath(); ctx.arc(348,60,11,0,6.29); ctx.fill();
  text(String(coins),366,60,28,"#ffd740","left","900");
  if (streak>=2) text("🔥 x"+streak, 486, 52, 25, "#ff9100","left","900");
  panel(884,14,380,64);
  text(S.name.toUpperCase()+" · "+S.sub, 904, 34, 16, S.glow, "left","800");
  var mm=Math.floor(dayLeft/60), ss=Math.floor(dayLeft%60);
  text("DAY LEFT  "+mm+":"+(ss<10?"0":"")+ss, 904, 60, 27, dayLeft<30?"#ff5252":"#fff","left","900");
  ctx.fillStyle="rgba(255,255,255,0.18)"; rr(1112,50,132,13,6); ctx.fill();
  ctx.fillStyle= dayLeft<30?"#ff5252":"#00e5ff"; rr(1112,50,132*clamp(dayLeft/240,0,1),13,6); ctx.fill();
  // controls hint
  panel(16,H-46,760,34,"rgba(3,16,38,0.55)");
  text("SPACE tahan-lepas: lempar · SPACE saat ! : hook · tahan: reel · 1/2/3 spot · L almanac · B shop", 30, H-28, 16.5, "#b3e5fc","left","600");
  var speciesCount = Object.keys(log).length;
  panel(1036,H-46,228,34,"rgba(3,16,38,0.55)");
  text("ALMANAC "+speciesCount+"/12", 1150, H-28, 18, "#ffd740","center","800");

  if (state==="idle" && !overlay){
    panel(468,120,344,44,"rgba(3,16,38,0.66)");
    text("TAHAN SPACE — LEMPAR KE HOTSPOT!", 640, 143, 19, "#fff","center","800");
  }
  if (state==="charge"){
    panel(440,108,400,66);
    text("CAST POWER",640,128,16,"#80deea","center","800");
    ctx.fillStyle="rgba(255,255,255,0.16)"; rr(464,142,352,20,9); ctx.fill();
    ctx.fillStyle=grad(464,0,816,0,["#69f0ae","#ffd740","#ff1744"]); rr(464,142,352*power,20,9); ctx.fill();
  }
  if (state==="wait"){
    panel(512,118,256,42,"rgba(3,16,38,0.6)");
    text(bobber&&bobber.hot?"HOTSPOT — tunggu !":"Tunggu gigitan…",640,140,19,"#b3e5fc","center","800");
  }
  if (state==="fight" && fight){
    var f=fight;
    panel(752,632,512,112);
    text("TENSION — tahan reel, lepas sebelum MERAH!",1008,654,16.5,"#80deea","center","800");
    ctx.fillStyle="rgba(255,255,255,0.14)"; rr(782,668,452,24,11); ctx.fill();
    ctx.fillStyle="#2e7d32"; rr(782,668,452*0.82,24,11); ctx.fill();
    ctx.fillStyle="#c62828"; rr(782+452*0.82,668,452*0.18,24,11); ctx.fill();
    var nx=782+452*clamp(f.tension/100,0,1);
    ctx.fillStyle="#fff"; ctx.shadowColor="#fff"; ctx.shadowBlur=10;
    ctx.beginPath(); ctx.moveTo(nx,662); ctx.lineTo(nx-9,646); ctx.lineTo(nx+9,646); ctx.closePath(); ctx.fill();
    ctx.fillRect(nx-2.5,664,5,32); ctx.shadowBlur=0;
    text("DISTANCE "+Math.max(0,f.dist).toFixed(0)+" m",782,718,17,"#fff","left","800");
    ctx.fillStyle="rgba(255,255,255,0.16)"; rr(946,708,180,15,7); ctx.fill();
    ctx.fillStyle="#40c4ff"; rr(946,708,180*(1-clamp(f.dist/120,0,1)),15,7); ctx.fill();
    if (f.perfect) text("PERFECT +50%",1150,718,15,"#69f0ae","center","800");
  }
  if (banner && bannerT>0){
    var a = clamp(bannerT/0.5,0,1) * clamp((2.2-bannerT)/0.18,0,1);
    var sc = 1 + Math.max(0,(0.25-(2.2-bannerT)))*1.6;
    ctx.save(); ctx.globalAlpha=a; ctx.translate(640,252); ctx.scale(sc,sc);
    ctx.font="900 64px 'Segoe UI', Arial, sans-serif"; ctx.textAlign="center"; ctx.textBaseline="middle";
    ctx.lineWidth=10; ctx.strokeStyle="rgba(2,10,28,0.85)"; ctx.strokeText(banner.text,0,0);
    ctx.fillStyle=grad(0,-34,0,34,["#ffffff",banner.color,banner.color]);
    ctx.shadowColor=banner.color; ctx.shadowBlur=26;
    ctx.fillText(banner.text,0,0); ctx.shadowBlur=0;
    if (banner.sub){ ctx.font="700 22px 'Segoe UI', Arial, sans-serif"; ctx.fillStyle="#e3f2fd"; ctx.fillText(banner.sub,0,48); }
    ctx.restore();
  }
}
function drawCard(){
  if (!card) return;
  var sp=card.sp, R=RARITY[sp.rarity];
  ctx.fillStyle="rgba(2,8,24,0.55)"; ctx.fillRect(0,0,W,H);
  var pop = clamp(card.t*3.2,0,1), sc = 0.8+0.2*pop;
  ctx.save(); ctx.translate(640,400); ctx.scale(sc,sc); ctx.translate(-640,-400);
  // sunburst
  ctx.save(); ctx.translate(640,352); ctx.rotate(T*0.35);
  for(var i=0;i<24;i++){ ctx.rotate(Math.PI/12);
    ctx.fillStyle = i%2? "rgba(255,215,64,0.20)":"rgba(255,255,255,0.05)";
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(430,-26); ctx.lineTo(430,26); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  panel(390,168,500,452,"rgba(4,20,44,0.94)");
  ctx.strokeStyle=R.color; ctx.lineWidth=3; rr(390,168,500,452,14); ctx.stroke();
  var ribbon = card.isNew?"★ NEW SPECIES ★":(card.isRecord?"★ NEW RECORD ★":(sp.rarity>=4?"★ TROPHY CATCH ★":"CAUGHT!"));
  text(ribbon,640,206,27,"#ffd740","center","900");
  drawFish(sp,640,322,330,false,1,0.6);
  text(sp.name,640,436,40,"#fff","center","900");
  text(sp.en,640,470,19,"#90caf9","center","600");
  var starsStr=""; for(var s=0;s<5;s++) starsStr += s<R.stars?"★":"☆";
  text(starsStr+"  "+R.label,640,502,24,R.color,"center","900");
  text(card.weight.toFixed(2)+" kg",520,548,30,"#fff","center","900");
  ctx.fillStyle="#ffd740"; ctx.beginPath(); ctx.arc(706,548,13,0,6.29); ctx.fill();
  text("+"+card.coins,728,548,30,"#ffd740","left","900");
  text("+"+card.score+" score"+(card.perfect?" · PERFECT +50%":"")+" · caught #"+caught,640,588,18,"#69f0ae","center","700");
  ctx.restore();
  text("SPACE / klik — lanjut mancing",640,668,19,"#b3e5fc","center","700");
}
function drawLog(){
  ctx.fillStyle="rgba(2,8,24,0.72)"; ctx.fillRect(0,0,W,H);
  panel(140,86,1000,628,"rgba(4,20,44,0.96)");
  text("ALMANAC SAMUDRA NEON",640,128,34,"#ffd740","center","900");
  text("Score "+score+" · Caught "+caught+" fish · Coins "+coins+" · Species "+Object.keys(log).length+"/12",640,164,20,"#b3e5fc","center","700");
  SPECIES.forEach(function(sp,i){
    var col=i%4, row=Math.floor(i/4);
    var x=176+col*238, y=196+row*158;
    var got=log[sp.id];
    panel(x,y,222,142, got?"rgba(6,42,66,0.9)":"rgba(10,18,36,0.9)");
    if (got){
      drawFish(sp,x+111,y+52,128,false,1,0.35);
      text(sp.name,x+111,y+98,19,"#fff","center","800");
      text(RARITY[sp.rarity].label+" · x"+got.count+" · best "+got.best.toFixed(1)+" kg",x+111,y+124,15.5,RARITY[sp.rarity].color,"center","700");
    } else {
      drawFish(sp,x+111,y+52,128,false,0.16,0);
      text("? ? ?",x+111,y+98,20,"#607d8b","center","800");
      text("belum dapat · "+sp.spots.map(function(s){return ["Laut Neon","Karang","Palung"][s];}).join("/"),x+111,y+124,14.5,"#607d8b","center","600");
    }
  });
  text("L / ESC — tutup",640,692,17,"#90caf9","center","600");
}
function drawShop(){
  ctx.fillStyle="rgba(2,8,24,0.72)"; ctx.fillRect(0,0,W,H);
  panel(290,110,700,560,"rgba(4,20,44,0.96)");
  text("TOKO PANCING NEON",640,156,34,"#ffd740","center","900");
  ctx.fillStyle="#ffd740"; ctx.beginPath(); ctx.arc(560,196,12,0,6.29); ctx.fill();
  text(coins+" coins",580,196,24,"#ffd740","left","900");
  var keys=["Q","W","E","R"];
  SHOP.forEach(function(item,i){
    var y=238+i*104, lvl=gear[item.id];
    panel(340,y,600,88,"rgba(6,42,66,0.9)");
    text("["+keys[i]+"]  "+item.name,368,y+28,23,"#fff","left","800");
    text(item.en+" — "+item.desc,368,y+58,17,"#90caf9","left","600");
    var pips=""; for(var p=0;p<3;p++) pips += p<lvl?"●":"○";
    text(pips,742,y+30,24,"#69f0ae","center","900");
    if (lvl>=3) text("MAX",856,y+46,22,"#ffd740","center","900");
    else text(item.prices[lvl]+" coins",856,y+46,21, coins>=item.prices[lvl]?"#ffd740":"#ff5252","center","800");
  });
  text("Tekan Q/W/E/R untuk beli · B / ESC tutup",640,646,17,"#90caf9","center","600");
}
function drawTitle(){
  ctx.fillStyle="rgba(2,6,20,0.42)"; ctx.fillRect(0,0,W,H);
  var tg=grad(0,120,0,240,["#ffffff","#00e5ff","#ff2e9a"]);
  ctx.font="900 104px 'Segoe UI', Arial, sans-serif"; ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.lineWidth=14; ctx.strokeStyle="rgba(2,10,28,0.9)"; ctx.strokeText("SAMUDRA NEON",640,182);
  ctx.fillStyle=tg; ctx.shadowColor="#00e5ff"; ctx.shadowBlur=34;
  ctx.fillText("SAMUDRA NEON",640,182); ctx.shadowBlur=0;
  text("— NEON ABYSS ANGLER —",640,256,30,"#ffd740","center","800");
  panel(340,300,600,196,"rgba(3,16,38,0.78)");
  text("Kapal malam di atas jurang bercahaya.",640,338,22,"#e3f2fd","center","700");
  text("Lempar ke HOTSPOT, hook saat !, reel jaga tension hijau.",640,374,20,"#b3e5fc","center","600");
  text("12 spesies neon · 3 spot · legenda menunggu di kedalaman.",640,406,20,"#b3e5fc","center","600");
  text("Satu hari = 4 menit. Kumpulkan koin, isi almanac!",640,438,20,"#69f0ae","center","700");
  if (Math.sin(T*3.4)>-0.25) text("▶  SPACE / KLIK — MULAI  ◀",640,556,32,"#ffd740","center","900");
  text("1 Laut Neon · 2 Karang Tropis · 3 Palung Vulkanik · L almanac · B shop",640,606,18,"#90caf9","center","600");
}
function drawOver(){
  ctx.fillStyle="rgba(2,8,24,0.66)"; ctx.fillRect(0,0,W,H);
  panel(340,170,600,440,"rgba(4,20,44,0.96)");
  text("HARI SELESAI!",640,228,46,"#ffd740","center","900");
  text("Score akhir",640,286,20,"#80deea","center","700");
  text(String(score),640,330,58,"#fff","center","900");
  text("Ikan tertangkap: "+caught+" · Spesies: "+Object.keys(log).length+"/12",640,392,23,"#e3f2fd","center","700");
  text("Koin terkumpul: "+coins+" · Streak terbaik: x"+bestStreak,640,432,23,"#e3f2fd","center","700");
  var best=null,bw=0;
  Object.keys(log).forEach(function(id){ if(log[id].best>bw){ bw=log[id].best; best=SPECIES.filter(function(s){return s.id===id;})[0]; } });
  if (best){ drawFish(best,640,500,220,false,1,0.4); text("Terbesar: "+best.name+" "+bw.toFixed(1)+" kg",640,556,21,best.glow,"center","800"); }
  text("SPACE / klik — hari baru",640,650,22,"#69f0ae","center","800");
}
function render(){
  ctx.save();
  if (shake>0) ctx.translate(rnd(-shake,shake),rnd(-shake,shake));
  drawScene();
  var rod = {tipX:392,tipY:196};
  // boat already drawn in scene; recompute rod tip for line
  var bend = state==="fight"&&fight ? clamp(fight.tension/100,0,1)*46 : (state==="charge"?power*30:6);
  rod = { tipX:392+bend*0.4, tipY:196+bend*0.55+Math.sin(T*1.7)*4 };
  drawLineAndFish(rod);
  ctx.restore();
  if (state==="title") drawTitle();
  else { drawHUD(); }
  if (state==="card") drawCard();
  if (state==="over") drawOver();
  if (overlay==="log") drawLog();
  if (overlay==="shop") drawShop();
  // vignette
  var vg=ctx.createRadialGradient(640,400,420,640,400,860);
  vg.addColorStop(0,"rgba(0,0,0,0)"); vg.addColorStop(1,"rgba(0,0,10,0.42)");
  ctx.fillStyle=vg; ctx.fillRect(0,0,W,H);
}
function frame(ts){
  var dt = Math.min(0.05,(ts-lastTs)/1000||0.016); lastTs=ts;
  update(dt); render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// debug hooks for headless playtest/screenshots (harmless in play)
window.__game = { get state(){return state;}, get score(){return score;}, get coins(){return coins;},
  get caught(){return caught;}, get tension(){return fight?fight.tension:0;}, get dist(){return fight?fight.dist:0;}, press:press, release:release,
  setSpot:function(n){ spot=n; }, openLog:function(){ overlay="log"; },
  forceFight:function(rarity){ var pool=SPECIES.filter(function(s){return s.rarity===rarity;});
    var sp=pool[0]; bobber={x:900,hot:true}; state="bite"; hookFish();
    fight.sp=sp; fight.weight=sp.w[1]*0.82; fight.dist=66; fight.tension=58; fight.leap=0.82; fight.x=760; fight.y=WL-90; showBanner("IKAN EPIC!", sp.name+" "+fight.weight.toFixed(1)+" kg", "#e040fb"); },
  forceCard:function(){ bobber={x:900,hot:true}; state="bite"; hookFish();
    fight.sp=SPECIES[9]; fight.weight=86.4; fight.perfect=true; landFish(); card.t=1; },
  clearBanner:function(){ banner=null; bannerT=0; }, seedLog:function(){ score=5240; coins=812; caught=11; streak=4;
    [0,1,2,3,4,5,6].forEach(function(i){ log[SPECIES[i].id]={count:1+(i%3),best:SPECIES[i].w[1]*0.8}; }); } };
