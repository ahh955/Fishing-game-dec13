// WebAudio synth sfx — no assets
var AC = null;
function audioInit(){ if(!AC){ try{ AC = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){} } if(AC && AC.state==="suspended") AC.resume(); }
function tone(f, d, type, vol, slide){
  if(!AC) return;
  var o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
  o.type = type||"sine"; o.frequency.setValueAtTime(f, t);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,slide), t+d);
  g.gain.setValueAtTime(vol||0.15, t);
  g.gain.exponentialRampToValueAtTime(0.001, t+d);
  o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t+d+0.02);
}
function noiseBurst(d, vol, freq){
  if(!AC) return;
  var n = Math.floor(AC.sampleRate*d), buf = AC.createBuffer(1,n,AC.sampleRate), ch = buf.getChannelData(0);
  for(var i=0;i<n;i++) ch[i] = (Math.random()*2-1)*(1-i/n);
  var src = AC.createBufferSource(); src.buffer = buf;
  var f = AC.createBiquadFilter(); f.type="bandpass"; f.frequency.value = freq||900;
  var g = AC.createGain(); g.gain.value = vol||0.2;
  src.connect(f); f.connect(g); g.connect(AC.destination); src.start();
}
var SFX = {
  cast: function(){ noiseBurst(0.35,0.12,1400); tone(600,0.3,"sine",0.05,180); },
  splash: function(){ noiseBurst(0.4,0.25,700); },
  nibble: function(){ tone(880,0.08,"square",0.06); },
  bite: function(){ tone(1320,0.15,"square",0.14); setTimeout(function(){tone(1320,0.15,"square",0.14);},120); },
  hook: function(){ tone(300,0.25,"sawtooth",0.12,900); noiseBurst(0.3,0.2,500); },
  reel: function(){ tone(200+Math.random()*80,0.06,"square",0.04); },
  strain: function(){ tone(90,0.2,"sawtooth",0.1,60); },
  snap: function(){ noiseBurst(0.15,0.3,2500); tone(800,0.3,"sawtooth",0.12,80); },
  catchJingle: function(r){ var base=[523,587,659,784,880,1046]; for(var i=0;i<3+(r||0);i++){ (function(k){ setTimeout(function(){ tone(base[k%base.length],0.28,"triangle",0.16); }, k*110); })(i); } },
  coin: function(){ tone(1568,0.12,"square",0.08); setTimeout(function(){tone(2093,0.2,"square",0.08);},70); },
  banner: function(){ tone(392,0.2,"triangle",0.14); setTimeout(function(){tone(587,0.3,"triangle",0.14);},100); },
  buy: function(){ SFX.coin(); }
};
