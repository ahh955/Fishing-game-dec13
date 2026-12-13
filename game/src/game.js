// Pancing Senja — Sunset Angler.
// A complete fishing game on one canvas: charge a cast, watch the bobber,
// hook the bite, then reel against a living tension meter. Three spots,
// twelve species, an almanac log and a tackle shop. Vanilla JS, no assets,
// no network; every sound is synthesised in audio.js.
(function () {
  'use strict';
  var D = window.PS_DATA, A = window.PS_AUDIO;
  var cv = document.getElementById('game');
  var ctx = cv.getContext('2d');
  var W = 1280, H = 800, HORIZON = 452;

  // ---------- deterministic rng (poses and playtests stay stable) ----------
  var seed = 20261213;
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
  function rr(a, b) { return a + rnd() * (b - a); }
  function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // ---------- state ----------
  var G = {
    mode: 'title',           // title | idle | charging | casting | waiting | bite | reeling | caught | dayover
    overlay: null,           // null | log | shop
    spot: 0,
    score: 0, coins: 40, caught: 0, streak: 0, bestStreak: 0,
    dayLeft: 240, dayTotal: 240,
    power: 0, powerDir: 1,
    lure: null,              // {x,y,vx,vy} while casting; {x} bobber while waiting
    waitT: 0, biteIn: 0, nibbleT: 0,
    fish: null,              // hooked fish runtime
    tension: 0, distance: 0, slackT: 0, reelHeld: false,
    lastCatch: null, catchT: 0,
    toast: '', toastT: 0,
    banner: '', bannerSub: '', bannerT: 0, bannerColor: '#ffd23f',
    rain: 0, rainNext: 55,              // shower event seconds left / until next
    hotspot: { x: 920, dir: -1 },       // drifting bubble ring: cast into it!
    perfect: true,                      // tension never touched red this fight
    log: {},                 // species id -> {count, best}
    gear: { rod: 0, line: 0, lure: 0, net: 0 },
    t: 0, shake: 0,
    shadows: [], ripples: [], particles: [], jumpers: [], birds: [], stars: []
  };
  D.FISH.forEach(function (f) { G.log[f.id] = { count: 0, best: 0 }; });
  for (var i = 0; i < 90; i++) G.stars.push({ x: rnd() * W, y: rnd() * 300, r: rr(0.6, 1.9), p: rr(0, 6.28) });
  for (var j = 0; j < 7; j++) G.birds.push({ x: rr(0, W), y: rr(70, 200), v: rr(9, 20), p: rr(0, 6.28) });
  for (var k = 0; k < 6; k++) G.shadows.push(newShadow(true));

  function newShadow(anywhere) {
    return {
      x: anywhere ? rr(430, 1220) : (rnd() < 0.5 ? 400 : 1240),
      y: rr(HORIZON + 60, H - 60), v: rr(14, 42) * (rnd() < 0.5 ? -1 : 1),
      len: rr(46, 110), p: rr(0, 6.28)
    };
  }
  function spot() { return D.SPOTS[G.spot]; }
  function toast(msg) { G.toast = msg; G.toastT = 2.6; }
  function banner(main, sub, color) {
    G.banner = main; G.bannerSub = sub || ''; G.bannerT = 2.1;
    G.bannerColor = color || '#ffd23f';
  }

  // ---------- fish selection ----------
  function rollFish() {
    var pool = D.FISH.filter(function (f) { return f.spot === G.spot || f.spot === -1; });
    var lureBoost = 1 + G.gear.lure * 0.55;
    if (G.hotCast) lureBoost *= 1.9;
    if (G.rain > 0) lureBoost *= 1.5;
    var weights = pool.map(function (f) {
      var base = [100, 42, 13, 3.2][f.rarity];
      return f.rarity >= 2 ? base * lureBoost : base;
    });
    var total = weights.reduce(function (a, b) { return a + b; }, 0);
    var roll = rnd() * total, idx = 0;
    while (roll > weights[idx]) { roll -= weights[idx]; idx++; }
    var sp = pool[idx];
    var w = rr(sp.min, sp.max);
    w *= 1 + G.gear.net * 0.15;
    var big = (w - sp.min) / Math.max(0.01, sp.max - sp.min);
    return {
      sp: sp, weight: w,
      value: Math.round(sp.value * (0.55 + big * 1.1)),
      stamina: 1, surge: 0, surgeT: rr(0.8, 1.8), x: 0, y: 0, angle: 0, jump: 0
    };
  }

  // ---------- flow ----------
  function startDay() {
    G.score = 0; G.caught = 0; G.streak = 0; G.bestStreak = 0;
    G.dayLeft = G.dayTotal; G.mode = 'idle'; G.overlay = null;
    G.fish = null; G.lure = null;
    toast('Hold SPACE or mouse to charge your cast');
  }
  function beginCharge() {
    if (G.mode !== 'idle' || G.overlay) return;
    G.mode = 'charging'; G.power = 0; G.powerDir = 1;
  }
  function releaseCast() {
    if (G.mode !== 'charging') return;
    var p = 0.25 + G.power * 0.75;
    var tip = rodTip();
    G.lure = { x: tip.x, y: tip.y, vx: 300 + p * 560, vy: -(300 + p * 330) };
    G.mode = 'casting';
    A.cast();
  }
  function splashDown(x) {
    G.lure = { x: clamp(x, 470, 1210) };
    G.mode = 'waiting'; G.waitT = 0;
    var inHot = Math.abs(G.lure.x - G.hotspot.x) < 74;
    G.hotCast = inHot;
    G.biteIn = rr(2.2, 6.5) / (1 + G.gear.lure * 0.3) / (inHot ? 3.2 : 1) / (G.rain > 0 ? 1.7 : 1);
    if (inHot) { banner('HOTSPOT!', 'Cast landed in the bubbles — bites come fast', '#7fe0a8'); burst(G.lure.x, waterY(G.lure.x), 22, '#7fe0a8'); }
    G.nibbleT = rr(0.8, 1.6);
    ripple(G.lure.x, waterY(G.lure.x), 1);
    burst(G.lure.x, waterY(G.lure.x), 16, '#ffffff');
    A.splash();
  }
  function waterY(x) { return HORIZON + 26 + (x - 430) * 0.055; }
  function startBite() {
    G.mode = 'bite'; G.waitT = 0;
    ripple(G.lure.x, waterY(G.lure.x), 2.2);
    burst(G.lure.x, waterY(G.lure.x), 10, '#ffe9b0');
    A.bite();
  }
  function hook() {
    if (G.mode !== 'bite') return;
    G.fish = rollFish();
    G.fish.x = G.lure.x; G.fish.y = waterY(G.lure.x) + 26;
    G.distance = clamp((G.lure.x - 430) / 780, 0.25, 1);
    G.tension = 0.42; G.slackT = 0; G.mode = 'reeling'; G.perfect = true;
    A.hook();
    var big = G.fish.sp.rarity >= 2 || G.fish.weight > G.fish.sp.max * 0.78;
    if (G.fish.sp.rarity === 3) banner('LEGENDARY!', 'Something huge is on the line…', '#ffd23f');
    else if (big) banner('IKAN BESAR!', 'Big fish! Keep the tension green', '#6fc3ff');
    else banner('STRIKE!', 'Hooked! Hold to reel', '#ffffff');
    burst(G.fish.x, waterY(G.fish.x), big ? 30 : 16, '#ffffff');
    G.shake = big ? 0.7 : 0.3;
  }
  function landFish() {
    var f = G.fish;
    var streakBonus = G.streak >= 2 ? Math.round(f.value * 0.1 * G.streak) : 0;
    f.perfect = G.perfect;
    f.perfectBonus = f.perfect ? Math.round(f.value * 0.5) : 0;
    f.earned = f.value + streakBonus + f.perfectBonus;
    G.coins += f.earned; G.score += f.earned * 10 + Math.round(f.weight * 25);
    G.caught++; G.streak++; G.bestStreak = Math.max(G.bestStreak, G.streak);
    var rec = G.log[f.sp.id];
    f.isRecord = rec.count > 0 && f.weight > rec.best;
    rec.count++; rec.best = Math.max(rec.best, f.weight);
    f.isNew = rec.count === 1;
    G.lastCatch = f; G.catchT = 0; G.mode = 'caught'; G.fish = null; G.lure = null;
    burst(430, HORIZON + 40, 34 + f.sp.rarity * 16, D.RARITY[f.sp.rarity].color);
    burst(430, HORIZON + 10, 18, '#ffffff');
    if (f.sp.rarity === 3) banner('TROPHY CATCH!', f.sp.name + ' — ' + f.weight.toFixed(2) + ' kg', '#ffd23f');
    else if (f.isRecord) banner('REKOR BARU!', 'New personal best for ' + f.sp.name, '#6fc3ff');
    else if (f.perfect) banner('SEMPURNA!', 'Perfect catch — tension never hit red', '#7fe0a8');
    A.catchJingle(f.sp.rarity >= 2); A.coin();
  }
  function loseFish(reason) {
    G.streak = 0; G.fish = null; G.lure = null; G.mode = 'idle';
    if (reason === 'snap') { A.snap(); toast('The line snapped! Ease off at red tension'); }
    else { A.escape(); toast('It slipped the hook — keep some tension on'); }
  }
  function ripple(x, y, s) { G.ripples.push({ x: x, y: y, r: 6, s: s || 1, a: 0.85 }); }
  function burst(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      G.particles.push({ x: x, y: y, vx: rr(-130, 130), vy: rr(-240, -40),
        life: rr(0.4, 0.95), t: 0, color: color, r: rr(1.6, 3.6) });
    }
  }

  // ---------- update ----------
  function update(dt) {
    G.t += dt;
    if (G.toastT > 0) G.toastT -= dt;
    if (G.bannerT > 0) G.bannerT -= dt;
    // drifting bubble hotspot
    G.hotspot.x += G.hotspot.dir * dt * 17;
    if (G.hotspot.x < 580) { G.hotspot.x = 580; G.hotspot.dir = 1; }
    if (G.hotspot.x > 1150) { G.hotspot.x = 1150; G.hotspot.dir = -1; }
    if (rnd() < dt * 2.4) ripple(G.hotspot.x + rr(-46, 46), waterY(G.hotspot.x) + rr(-4, 8), 0.55);
    // rain shower event: fish feed hard while it lasts
    if (G.mode !== 'title' && G.mode !== 'dayover') {
      if (G.rain > 0) G.rain -= dt;
      else {
        G.rainNext -= dt;
        if (G.rainNext <= 0) {
          G.rain = rr(22, 34); G.rainNext = rr(70, 120);
          banner('HUJAN!', 'Rain shower — fish are feeding!', '#9fd8ff');
        }
      }
    }
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.2);
    G.birds.forEach(function (b) { b.x += b.v * dt; if (b.x > W + 40) { b.x = -40; b.y = rr(70, 200); } });
    G.shadows.forEach(function (s, i) {
      s.x += s.v * dt; s.p += dt * 3;
      if (s.x < 380 || s.x > 1260) G.shadows[i] = newShadow(false);
    });
    G.ripples = G.ripples.filter(function (r) { r.r += dt * 46 * r.s; r.a -= dt * 0.55; return r.a > 0; });
    G.particles = G.particles.filter(function (p) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt; return p.t < p.life;
    });
    if (rnd() < dt * 0.14 && G.mode !== 'title') {
      var jx = rr(560, 1160);
      G.jumpers.push({ x: jx, y: waterY(jx), vy: -rr(190, 280), vx: rr(-40, 40), sp: pick(D.FISH), rot: 0 });
      ripple(jx, waterY(jx), 1.2);
    }
    G.jumpers = G.jumpers.filter(function (jm) {
      jm.x += jm.vx * dt; jm.y += jm.vy * dt; jm.vy += 640 * dt;
      jm.rot = clamp(jm.vy / 420, -0.9, 0.9);
      if (jm.y > waterY(jm.x) + 4 && jm.vy > 0) { ripple(jm.x, waterY(jm.x), 1.4); A.plip(); return false; }
      return true;
    });

    if (G.mode === 'title' || G.mode === 'dayover' || G.overlay) return;
    G.dayLeft -= dt;
    if (G.dayLeft <= 0) { G.dayLeft = 0; G.mode = 'dayover'; G.fish = null; G.lure = null; return; }

    if (G.mode === 'charging') {
      G.power += G.powerDir * dt * 0.85;
      if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
      if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
    } else if (G.mode === 'casting' && G.lure) {
      G.lure.vy += 900 * dt;
      G.lure.x += G.lure.vx * dt; G.lure.y += G.lure.vy * dt;
      if (G.lure.y >= waterY(G.lure.x)) splashDown(G.lure.x);
    } else if (G.mode === 'waiting') {
      G.waitT += dt; G.nibbleT -= dt;
      if (G.nibbleT <= 0) {
        G.nibbleT = rr(0.7, 1.7);
        ripple(G.lure.x + rr(-14, 14), waterY(G.lure.x), 0.7);
        A.plip();
      }
      if (G.waitT >= G.biteIn) startBite();
    } else if (G.mode === 'bite') {
      G.waitT += dt;
      if (G.waitT > 0.95) { G.mode = 'waiting'; G.waitT = 0; G.biteIn = rr(1.6, 4); toast('Too slow — it took the bait'); }
    } else if (G.mode === 'reeling' && G.fish) {
      updateReel(dt);
    } else if (G.mode === 'caught') {
      G.catchT += dt;
    }
  }

  function updateReel(dt) {
    var f = G.fish, fight = f.sp.fight;
    f.surgeT -= dt;
    if (f.surgeT <= 0) { f.surge = rr(0.5, 1) * fight; f.surgeT = rr(1.1, 2.4); if (rnd() < 0.4) f.jump = 1; }
    f.surge = Math.max(0, f.surge - dt * 0.9);
    var pull = 0.16 * fight + f.surge * 0.34;
    if (G.reelHeld) {
      G.tension += dt * (0.55 + pull);
      var reelRate = (0.16 + G.gear.rod * 0.045) * (G.tension > 0.82 ? 0.35 : 1);
      G.distance -= dt * reelRate * (1.15 - fight * 0.16);
      f.stamina -= dt * 0.055 * (1 + G.gear.rod * 0.2);
      if (rnd() < dt * 22) A.reel();
      if (G.tension > 0.86 && rnd() < dt * 6) A.strain();
    } else {
      G.tension -= dt * 0.62;
      G.distance += dt * 0.028 * fight * (0.4 + f.surge);
    }
    G.tension = clamp(G.tension, 0, 1.12);
    if (G.tension > 0.86) G.perfect = false;
    var zone = greenZone();
    if (G.tension < zone[0]) { G.slackT += dt; } else G.slackT = Math.max(0, G.slackT - dt * 2);
    // fish position rides the line toward the dock
    var targetX = lerp(452, 1180, clamp(G.distance, 0, 1));
    f.x = lerp(f.x, targetX, Math.min(1, dt * 3.2));
    f.jump = Math.max(0, f.jump - dt * 1.5);
    var baseY = waterY(f.x) + 30;
    f.y = baseY - Math.sin(Math.min(1, f.jump) * Math.PI) * 92 - (G.tension > 0.7 ? 14 : 0);
    f.angle = Math.sin(G.t * 9) * 0.35 - 0.15;
    if (rnd() < dt * 7) ripple(f.x, waterY(f.x), 1.1);
    if (G.tension >= 1.08) { G.shake = 1; loseFish('snap'); return; }
    if (G.slackT > 1.5) { loseFish('escape'); return; }
    if (G.distance <= 0.02 || f.stamina <= 0) landFish();
  }
  function greenZone() {
    var w = 0.30 * (1 + G.gear.line * 0.3);
    return [0.46 - w / 2, 0.46 + w / 2];
  }

  // ---------- drawing helpers ----------
  function grad(x0, y0, x1, y1, stops) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    return g;
  }
  function text(str, x, y, size, color, align, weight) {
    ctx.font = (weight || 700) + ' ' + size + 'px Georgia, "Times New Roman", serif';
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }
  function panel(x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fill) {
      if (typeof fill === 'string' && fill.indexOf('rgba(18,10,38') === 0) {
        var pg2 = ctx.createLinearGradient(x, y, x, y + h);
        pg2.addColorStop(0, 'rgba(52,34,86,0.82)');
        pg2.addColorStop(0.5, fill);
        pg2.addColorStop(1, 'rgba(10,6,26,0.86)');
        ctx.fillStyle = pg2;
      } else ctx.fillStyle = fill;
      ctx.fill();
      ctx.save(); ctx.clip();
      ctx.fillStyle = 'rgba(255,235,200,0.13)';
      ctx.fillRect(x, y, w, Math.min(16, h * 0.32));
      ctx.restore();
    }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke(); }
  }
  // ---- v3 painterly rendering helpers ----
  function hash1(n) { var v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
  function hexRgb(hex) {
    if (hex.charAt(0) !== '#') {
      var m = hex.match(/\d+/g);
      return [Number(m[0]), Number(m[1]), Number(m[2])];
    }
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  }
  function mixc(a, b, t) {
    var A = hexRgb(a), B = hexRgb(b);
    return 'rgb(' + Math.round(lerp(A[0], B[0], t)) + ',' + Math.round(lerp(A[1], B[1], t)) +
      ',' + Math.round(lerp(A[2], B[2], t)) + ')';
  }
  function rgba(hex, a) {
    var c = hexRgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  function pine(x, baseY, h, color, rim) {
    var sway = Math.sin(G.t * 0.7 + x * 0.05) * h * 0.006;
    ctx.fillStyle = mixc(color, '#000000', 0.35);
    ctx.beginPath();
    ctx.moveTo(x - h * 0.035, baseY); ctx.lineTo(x - h * 0.012, baseY - h * 0.3);
    ctx.lineTo(x + h * 0.02, baseY - h * 0.3); ctx.lineTo(x + h * 0.045, baseY);
    ctx.closePath(); ctx.fill();
    for (var i = 0; i < 5; i++) {
      var t = i / 5, w = h * (0.52 - t * 0.34), y = baseY - h * (0.1 + t * 0.62);
      var tipX = x + sway * (0.4 + t);
      ctx.fillStyle = mixc(color, '#000000', 0.12 * (1 - t));
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y);
      ctx.quadraticCurveTo(x - w * 0.22, y - h * 0.1, tipX, y - h * 0.34);
      ctx.quadraticCurveTo(x + w * 0.22, y - h * 0.1, x + w / 2, y);
      ctx.quadraticCurveTo(x, y + h * 0.045, x - w / 2, y);
      ctx.closePath(); ctx.fill();
      if (rim) {
        ctx.strokeStyle = rgba(rim, 0.28 + t * 0.3); ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tipX, y - h * 0.34);
        ctx.quadraticCurveTo(x + w * 0.22, y - h * 0.1, x + w / 2, y);
        ctx.stroke();
      }
    }
  }
  function roundTree(x, baseY, h, color, rim, seedN) {
    ctx.strokeStyle = mixc(color, '#000000', 0.4); ctx.lineCap = 'round';
    ctx.lineWidth = h * 0.07;
    ctx.beginPath(); ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + h * 0.04, baseY - h * 0.4, x, baseY - h * 0.58); ctx.stroke();
    ctx.lineWidth = h * 0.035;
    ctx.beginPath(); ctx.moveTo(x, baseY - h * 0.42);
    ctx.quadraticCurveTo(x - h * 0.2, baseY - h * 0.55, x - h * 0.3, baseY - h * 0.68); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, baseY - h * 0.48);
    ctx.quadraticCurveTo(x + h * 0.18, baseY - h * 0.6, x + h * 0.28, baseY - h * 0.74); ctx.stroke();
    for (var i = 0; i < 9; i++) {
      var a = hash1(seedN + i * 3.1) * 6.28, d = hash1(seedN + i * 7.7) * h * 0.3;
      var cx = x + Math.cos(a) * d * 1.55, cy = baseY - h * 0.78 + Math.sin(a) * d * 0.85;
      var r = h * (0.13 + hash1(seedN + i) * 0.1);
      var g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
      g.addColorStop(0, mixc(color, rim || '#ffffff', 0.08));
      g.addColorStop(0.65, color);
      g.addColorStop(1, mixc(color, '#000000', 0.42));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill();
    }
  }
  function ridgePts(baseY, amp, s) {
    var pts = [];
    for (var x = -40; x <= W + 40; x += 26) {
      var y = baseY - Math.abs(Math.sin(x * 0.0038 + s)) * amp -
        Math.sin(x * 0.0105 + s * 2.3) * amp * 0.32 - hash1(x * 0.37 + s * 91) * amp * 0.14;
      pts.push([x, y]);
    }
    return pts;
  }
  function ridge(baseY, amp, color, s, rim, haze) {
    var pts = ridgePts(baseY, amp, s);
    var g = ctx.createLinearGradient(0, baseY - amp * 1.5, 0, HORIZON + 4);
    g.addColorStop(0, mixc(color, rim || '#ffffff', 0.24));
    g.addColorStop(0.55, color);
    g.addColorStop(1, mixc(color, '#000000', 0.38));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-40, HORIZON + 3);
    pts.forEach(function (p) { ctx.lineTo(p[0], p[1]); });
    ctx.lineTo(W + 40, HORIZON + 3); ctx.closePath(); ctx.fill();
    // sunlit crest line
    ctx.strokeStyle = rgba(rim || '#ffd9a8', 0.18); ctx.lineWidth = 1.6;
    ctx.beginPath();
    pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
    ctx.stroke();
    // slope shading streaks
    ctx.strokeStyle = 'rgba(0,0,0,0.04)'; ctx.lineWidth = 3;
    for (var i = 2; i < pts.length - 2; i += 3) {
      ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1] + 4);
      ctx.lineTo(pts[i][0] + 26 + hash1(i + s) * 40, HORIZON - 6); ctx.stroke();
    }
    if (haze) {
      var hg = ctx.createLinearGradient(0, baseY - amp * 0.4, 0, HORIZON + 2);
      hg.addColorStop(0, 'rgba(255,235,210,0)');
      hg.addColorStop(1, rgba(haze, 0.34));
      ctx.fillStyle = hg; ctx.fillRect(0, baseY - amp * 0.4, W, HORIZON - baseY + amp * 0.4 + 2);
    }
    return pts;
  }
  function cloud(cx, cy, w, dark, lit, alpha) {
    ctx.save(); ctx.globalAlpha = alpha;
    for (var i = 0; i < 11; i++) {
      var t = i / 10, x = cx + (t - 0.5) * w;
      var r = w * (0.13 + Math.sin(t * Math.PI) * 0.17) * (0.75 + hash1(cx + i * 3.3) * 0.5);
      var y = cy + Math.sin(t * 9 + cx) * w * 0.02 - Math.sin(t * Math.PI) * w * 0.055;
      var g = ctx.createRadialGradient(x, y - r * 0.45, r * 0.1, x, y, r);
      g.addColorStop(0, mixc(lit, dark, 0.35)); g.addColorStop(0.6, mixc(lit, dark, 0.72)); g.addColorStop(1, dark);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r * 0.78, 0, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = alpha * 0.35; ctx.fillStyle = lit;
    ctx.beginPath(); ctx.ellipse(cx, cy + w * 0.05, w * 0.4, w * 0.022, 0, 0, 6.29); ctx.fill();
    ctx.restore();
  }
  function reed(x, baseY, h, color, cattail) {
    var bend = Math.sin(G.t * 1.1 + x * 0.13) * 7 + 5;
    ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + bend * 0.3, baseY - h * 0.6, x + bend, baseY - h); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 5, baseY);
    ctx.quadraticCurveTo(x + 16, baseY - h * 0.45, x + 26, baseY - h * 0.72); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 5, baseY);
    ctx.quadraticCurveTo(x - 15, baseY - h * 0.4, x - 22, baseY - h * 0.6); ctx.stroke();
    if (cattail) {
      ctx.fillStyle = '#5a3a22';
      ctx.save(); ctx.translate(x + bend, baseY - h); ctx.rotate(bend * 0.012);
      ctx.beginPath(); ctx.ellipse(0, 12, 5.5, 17, 0, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(1, -20); ctx.stroke();
      ctx.restore();
    }
  }
  function rock(x, y, w, h, base, rim) {
    var g = ctx.createLinearGradient(x, y - h, x, y + h * 0.4);
    g.addColorStop(0, mixc(base, rim, 0.4)); g.addColorStop(0.5, base);
    g.addColorStop(1, mixc(base, '#000000', 0.55));
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x - w * 0.3, y - h * 0.78); ctx.lineTo(x - w * 0.05, y - h);
    ctx.lineTo(x + w * 0.28, y - h * 0.66); ctx.lineTo(x + w / 2, y - h * 0.18);
    ctx.lineTo(x + w * 0.36, y + h * 0.16); ctx.lineTo(x - w * 0.3, y + h * 0.16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(rim, 0.55); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - w * 0.3, y - h * 0.78);
    ctx.lineTo(x - w * 0.05, y - h); ctx.lineTo(x + w * 0.28, y - h * 0.66); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x - w * 0.05, y - h);
    ctx.lineTo(x + w * 0.02, y - h * 0.3); ctx.lineTo(x + w * 0.2, y); ctx.stroke();
  }

  // ---- rain shower: layered depth, splashes, wet atmosphere ----
  // Far drops are a fine faint mist, mid drops carry a motion-blur tail,
  // near drops are large with a bright head — one shared wind slant, so
  // the whole shower leans together and gusts gently.
  function drawRain(s, night) {
    var fade = clamp(G.rain / 2.5, 0, 1);
    var slant = 0.3 + Math.sin(G.t * 0.6) * 0.05;
    var deckY = HORIZON + 92;
    // grey-blue wash, heaviest in the sky, so the scene feels soaked
    var wash = ctx.createLinearGradient(0, 0, 0, H);
    wash.addColorStop(0, 'rgba(36,50,82,' + (0.36 * fade) + ')');
    wash.addColorStop(0.55, 'rgba(29,43,72,' + (0.23 * fade) + ')');
    wash.addColorStop(1, 'rgba(17,27,50,' + (0.15 * fade) + ')');
    ctx.fillStyle = wash; ctx.fillRect(0, 0, W, H);
    // sun / moon smeared behind cloud: broad glow, no hard disc
    var gx = 880, gy = HORIZON * s.sunY + 40;
    var diff = ctx.createRadialGradient(gx, gy, 10, gx, gy, 310);
    diff.addColorStop(0, rgba(s.glow, 0.3 * fade));
    diff.addColorStop(0.5, rgba(s.glow, 0.12 * fade));
    diff.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = diff; ctx.fillRect(gx - 310, gy - 310, 620, 620);
    // low mist drifting over the water
    for (var mi = 0; mi < 7; mi++) {
      var mx = ((mi * 235 + G.t * 15) % 1520) - 120;
      var my = HORIZON + 18 + hash1(mi * 6.7) * 84;
      var mg = ctx.createRadialGradient(mx, my, 6, mx, my, 210);
      mg.addColorStop(0, 'rgba(196,216,240,' + (0.13 * fade) + ')');
      mg.addColorStop(1, 'rgba(196,216,240,0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.ellipse(mx, my, 210, 30, 0, 0, 6.29); ctx.fill();
    }
    // wet sheen: specular streaks on planks, bucket, tackle box, rocks,
    // hat brim and shoulders; puddles pooling on the deck
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(205,228,255,' + (0.4 * fade) + ')'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(150, deckY - 4); ctx.lineTo(452, deckY - 4); ctx.stroke();
    for (var si = 0; si < 16; si++) {
      var sxp = 156 + hash1(si * 8.3) * 288;
      var tw = 0.5 + 0.5 * Math.sin(G.t * 3.1 + si * 2.4);
      ctx.strokeStyle = 'rgba(225,242,255,' + ((0.16 + tw * 0.4) * fade) + ')';
      ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(sxp, deckY - 2); ctx.lineTo(sxp + 9 + hash1(si) * 14, deckY - 2); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(185,218,252,' + (0.17 * fade) + ')';
    [[212, 34], [318, 26], [408, 40]].forEach(function (pd) {
      ctx.beginPath(); ctx.ellipse(pd[0], deckY + 4, pd[1], 4.6, 0, 0, 6.29); ctx.fill();
    });
    ctx.strokeStyle = 'rgba(220,240,255,' + (0.55 * fade) + ')'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(237, deckY - 31); ctx.lineTo(273, deckY - 31); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(286, deckY - 26); ctx.lineTo(330, deckY - 26); ctx.stroke();
    ctx.strokeStyle = 'rgba(205,228,255,' + (0.42 * fade) + ')';
    ctx.beginPath(); ctx.moveTo(60, HORIZON + 122); ctx.lineTo(83, HORIZON + 115);
    ctx.lineTo(114, HORIZON + 126); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(307, HORIZON + 176); ctx.lineTo(328, HORIZON + 169);
    ctx.lineTo(350, HORIZON + 179); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(1207, H - 38); ctx.lineTo(1240, H - 50);
    ctx.lineTo(1282, H - 33); ctx.stroke();
    // hat brim + crown sheen, shoulder sheen, drips off the brim tips
    ctx.strokeStyle = 'rgba(225,242,255,' + (0.6 * fade) + ')'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(375, 402, 27, 5.6, -0.05, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(363, 390); ctx.quadraticCurveTo(375, 383, 388, 389); ctx.stroke();
    ctx.strokeStyle = 'rgba(205,228,255,' + (0.4 * fade) + ')';
    ctx.beginPath(); ctx.moveTo(362, 428); ctx.quadraticCurveTo(375, 422, 389, 427); ctx.stroke();
    [349, 401].forEach(function (dripX, di) {
      var ph = (G.t * 0.85 + di * 0.47) % 1;
      ctx.fillStyle = 'rgba(220,240,255,' + ((1 - ph) * 0.85 * fade) + ')';
      ctx.beginPath();
      ctx.ellipse(dripX, 406 + ph * ph * 52, 1.9, 3.2 + ph * 2.4, 0, 0, 6.29); ctx.fill();
    });
    // lantern light scattering in the rain
    var halo = ctx.createRadialGradient(431, deckY - 62, 4, 431, deckY - 62, 150);
    halo.addColorStop(0, 'rgba(255,205,120,' + (0.2 * fade) + ')');
    halo.addColorStop(1, 'rgba(255,205,120,0)');
    ctx.fillStyle = halo; ctx.fillRect(281, deckY - 212, 300, 300);

    function dropLayer(count, seedOff, lenMin, lenMax, spdMin, spdMax,
                       wMin, wMax, aMin, aMax, tint, head) {
      for (var i = 0; i < count; i++) {
        var h1 = hash1(seedOff + i * 3.17), h2 = hash1(seedOff + i * 7.91);
        var h3 = hash1(seedOff + i * 13.43), h4 = hash1(seedOff + i * 19.77);
        var len = lerp(lenMin, lenMax, h3);
        var spd = lerp(spdMin, spdMax, h4);
        var span = H + 140;
        var y = ((h2 * span + G.t * spd) % span) - 70;
        var x = ((h1 * (W + 380) - G.t * spd * slant) % (W + 380) + W + 380) % (W + 380) - 190;
        var dx = -len * slant * (0.92 + h3 * 0.16), dy = len;
        var a = lerp(aMin, aMax, h2) * fade;
        var wdt = lerp(wMin, wMax, h4);
        // motion-blur tail behind the head
        ctx.strokeStyle = 'rgba(' + tint + ',' + (a * 0.32) + ')';
        ctx.lineWidth = wdt * 0.85;
        ctx.beginPath();
        ctx.moveTo(x - dx * 0.85, y - dy * 0.85); ctx.lineTo(x + dx, y + dy); ctx.stroke();
        // main streak
        ctx.strokeStyle = 'rgba(' + tint + ',' + a + ')';
        ctx.lineWidth = wdt;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); ctx.stroke();
        if (head) {
          // bright leading droplet with a specular head
          ctx.strokeStyle = 'rgba(240,249,255,' + (a * 0.95) + ')';
          ctx.lineWidth = wdt * 0.8;
          ctx.beginPath();
          ctx.moveTo(x + dx * 0.68, y + dy * 0.68); ctx.lineTo(x + dx, y + dy); ctx.stroke();
          ctx.fillStyle = 'rgba(245,251,255,' + (a * 0.9) + ')';
          ctx.beginPath();
          ctx.ellipse(x + dx, y + dy, wdt * 0.55, wdt * 0.95, Math.atan2(dy, dx) - Math.PI / 2, 0, 6.29);
          ctx.fill();
        }
      }
    }
    // far mist of fine streaks
    dropLayer(240, 11.3, 7, 15, 500, 700, 0.9, 1.2, 0.1, 0.22, '168,198,235', false);

    // splashes where drops strike the water: expanding rings + crowns,
    // bigger and brighter toward the foreground
    for (var wi = 0; wi < 115; wi++) {
      var depth = Math.pow(hash1(wi * 5.31), 0.6);
      var px = 402 + hash1(wi * 9.17) * 868;
      var py = HORIZON + 20 + depth * 318;
      var phase = (G.t * (1.05 + depth * 0.95) + hash1(wi * 3.71) * 7) % 1;
      var r = 3 + phase * (7 + depth * 16);
      var a = (1 - phase) * (0.13 + depth * 0.42) * fade;
      ctx.strokeStyle = 'rgba(215,238,255,' + a + ')';
      ctx.lineWidth = 1 + depth * 1.5;
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.3, 0, 0, 6.29); ctx.stroke();
      ctx.strokeStyle = 'rgba(215,238,255,' + (a * 0.65) + ')';
      ctx.beginPath(); ctx.ellipse(px, py, r * 0.55, r * 0.17, 0, 0, 6.29); ctx.stroke();
      if (phase < 0.42) {
        var lift = Math.sin(phase / 0.42 * Math.PI) * (2.5 + depth * 6.5);
        ctx.fillStyle = 'rgba(232,246,255,' + ((1 - phase / 0.42) * (0.26 + depth * 0.42) * fade) + ')';
        for (var cd = 0; cd < 5; cd++) {
          var ca = cd / 5 * 6.29 + hash1(wi + cd) * 0.8;
          ctx.beginPath();
          ctx.arc(px + Math.cos(ca) * r * 0.42,
                  py + Math.sin(ca) * r * 0.13 - lift * (0.55 + hash1(wi * 2 + cd) * 0.7),
                  0.7 + depth * 1.1, 0, 6.29);
          ctx.fill();
        }
        ctx.beginPath(); ctx.arc(px, py - lift * 1.25, 0.8 + depth * 1.2, 0, 6.29); ctx.fill();
      }
    }
    // mid drops with blur tails
    dropLayer(155, 47.9, 16, 31, 810, 1060, 1.4, 1.9, 0.26, 0.46, '194,221,250', true);

    // droplet bursts on hard surfaces: deck, bucket, tackle box, rocks,
    // lantern cap and the hat brim
    var surfaces = [
      [150, 452, deckY - 5], [238, 272, deckY - 31], [286, 330, deckY - 27],
      [56, 120, HORIZON + 118], [302, 356, HORIZON + 172],
      [1196, 1296, H - 44], [1118, 1188, H - 26],
      [420, 444, deckY - 82], [350, 402, 401]
    ];
    surfaces.forEach(function (sf, sIdx) {
      var n = Math.max(2, Math.round((sf[1] - sf[0]) / 13));
      for (var bi = 0; bi < n; bi++) {
        var ph = (G.t * 2.3 + hash1(sIdx * 31.7 + bi * 7.3) * 5) % 1;
        var bx = sf[0] + hash1(sIdx * 17.9 + bi * 11.1) * (sf[1] - sf[0]);
        var a = (1 - ph) * 0.75 * fade;
        ctx.fillStyle = 'rgba(228,244,255,' + a + ')';
        for (var bd = -1; bd <= 1; bd++) {
          ctx.beginPath();
          ctx.arc(bx + bd * (2 + ph * 6),
                  sf[2] - Math.sin(ph * Math.PI) * (4.5 - Math.abs(bd) * 1.6) - ph * 1.5,
                  1.25 - Math.abs(bd) * 0.3, 0, 6.29);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(215,238,255,' + (a * 0.6) + ')'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.ellipse(bx, sf[2] + 1, 2.5 + ph * 6, 1.1 + ph * 1.8, 0, 0, 6.29); ctx.stroke();
      }
    });
    // near foreground drops: large, bright-headed, out-of-focus feel
    dropLayer(58, 93.1, 32, 56, 1240, 1560, 2.1, 3.0, 0.34, 0.58, '218,237,255', true);
    ctx.globalAlpha = 1;
  }

  function drawScene() {
    var s = spot();
    var night = G.spot === 2;
    // ---- sky: deep multi-stop gradient + horizon glow ----
    ctx.fillStyle = grad(0, 0, 0, HORIZON, [
      [0, mixc(s.sky[0], '#000000', 0.3)], [0.34, s.sky[0]], [0.58, s.sky[1]],
      [0.8, s.sky[2]], [0.94, mixc(s.sky[3], s.glow, 0.45)], [1, s.sky[3]]]);
    ctx.fillRect(0, 0, W, HORIZON + 2);
    var sunX = 880, sunY = HORIZON * s.sunY + 40;
    // stars (full at night, faint embers of dusk at sunset)
    G.stars.forEach(function (st) {
      var a = (night ? 0.95 : 0.3) * (0.4 + 0.6 * Math.abs(Math.sin(G.t * 0.8 + st.p)));
      ctx.globalAlpha = a * clamp(1 - st.y / 340, 0, 1);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.29); ctx.fill();
    });
    ctx.globalAlpha = 1;
    // ---- sun / moon: layered glow, god rays, textured disc ----
    var halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 430);
    halo.addColorStop(0, rgba(s.glow, 0.85)); halo.addColorStop(0.35, rgba(s.glow, 0.32));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo; ctx.fillRect(sunX - 430, sunY - 430, 860, 860);
    if (!night) {
      ctx.save(); ctx.translate(sunX, sunY); ctx.rotate(G.t * 0.008);
      for (var ray = 0; ray < 12; ray++) {
        ctx.rotate(Math.PI / 6);
        var rg = ctx.createLinearGradient(0, 0, 460, 0);
        rg.addColorStop(0, rgba(s.glow, 0.16)); rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg; ctx.beginPath();
        ctx.moveTo(30, -7); ctx.lineTo(460, -34); ctx.lineTo(460, 34); ctx.lineTo(30, 7);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    var discR = night ? 36 : 48;
    var dg = ctx.createRadialGradient(sunX - discR * 0.35, sunY - discR * 0.4, discR * 0.1, sunX, sunY, discR);
    dg.addColorStop(0, '#ffffff'); dg.addColorStop(0.55, s.sun); dg.addColorStop(1, mixc(s.sun, s.glow, 0.55));
    ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(sunX, sunY, discR, 0, 6.29); ctx.fill();
    if (night) {
      ctx.fillStyle = 'rgba(180,190,220,0.5)';
      [[-12, -8, 7], [10, 12, 5], [16, -14, 4], [-4, 18, 4]].forEach(function (c) {
        ctx.beginPath(); ctx.arc(sunX + c[0], sunY + c[1], c[2], 0, 6.29); ctx.fill();
      });
      ctx.globalAlpha = 0.88; ctx.fillStyle = mixc(s.sky[1], '#000000', 0.1);
      ctx.beginPath(); ctx.arc(sunX + 17, sunY - 8, 30, 0, 6.29); ctx.fill(); ctx.globalAlpha = 1;
    }
    // ---- clouds drifting, lit from below by the sun ----
    var cloudDark = night ? '#1a2447' : mixc(s.sky[1], '#1c1038', 0.45);
    var cloudLit = night ? '#8fa5d8' : mixc(s.glow, '#ffffff', 0.35);
    for (var ci = 0; ci < 7; ci++) {
      var cw = 150 + hash1(ci * 9.1) * 190;
      var cx = ((hash1(ci * 4.7) * 1500 + G.t * (4 + ci)) % 1560) - 140;
      var cy = 46 + hash1(ci * 6.3) * 150;
      cloud(cx, cy, cw, cloudDark, cloudLit, (night ? 0.26 : 0.32) * clamp(Math.abs(cx - sunX) / 340, 0.25, 1));
    }
    ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(sunX, sunY, discR, 0, 6.29); ctx.fill();
    if (night) {
      ctx.globalAlpha = 0.88; ctx.fillStyle = mixc(s.sky[1], '#000000', 0.1);
      ctx.beginPath(); ctx.arc(sunX + 17, sunY - 8, 30, 0, 6.29); ctx.fill(); ctx.globalAlpha = 1;
    }
    // birds
    ctx.strokeStyle = 'rgba(18,10,36,0.8)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    G.birds.forEach(function (b) {
      var flap = Math.sin(G.t * 7 + b.p) * 5.5;
      ctx.beginPath();
      ctx.moveTo(b.x - 13, b.y + flap); ctx.quadraticCurveTo(b.x - 3, b.y - 5, b.x + 1, b.y);
      ctx.quadraticCurveTo(b.x + 6, b.y - 5, b.x + 17, b.y + flap); ctx.stroke();
      ctx.fillStyle = 'rgba(18,10,36,0.85)';
      ctx.beginPath(); ctx.ellipse(b.x + 1, b.y + 1, 6, 2.6, 0, 0, 6.29); ctx.fill();
    });
    // ---- mountain layers with atmospheric haze ----
    ridge(HORIZON - 96, 128, mixc(s.far, s.sky[2], 0.3), 0.9, s.glow, s.sky[3]);
    ridge(HORIZON - 66, 104, s.far, 1.7, s.glow, s.sky[3]);
    ridge(HORIZON - 38, 82, s.mid, 4.2, s.glow, null);
    // ---- forest shoreline: mixed pines + round trees ----
    ctx.fillStyle = grad(0, HORIZON - 34, 0, HORIZON + 4,
      [[0, mixc(s.near, s.glow, 0.14)], [1, mixc(s.near, '#000000', 0.4)]]);
    ctx.fillRect(0, HORIZON - 30, W, 34);
    for (var x = 6; x < W; x += 21) {
      var h = 46 + hash1(x * 1.37) * 62;
      if (x > 295 && x < 475) h *= 0.42;
      if (hash1(x * 0.71) < 0.12) roundTree(x, HORIZON - 14, h * 0.94, s.near, s.glow, x);
      else pine(x, HORIZON - 14, h, s.near, s.glow);
    }
    // mist band hugging the waterline
    for (var mi = 0; mi < 6; mi++) {
      var mx = ((mi * 260 + G.t * 9) % 1500) - 110;
      var mg = ctx.createRadialGradient(mx, HORIZON + 4, 6, mx, HORIZON + 4, 190);
      mg.addColorStop(0, 'rgba(255,240,220,' + (night ? 0.1 : 0.17) + ')');
      mg.addColorStop(1, 'rgba(255,240,220,0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.ellipse(mx, HORIZON + 4, 190, 26, 0, 0, 6.29); ctx.fill();
    }
    // ---- water: depth gradient + shore reflection streaks ----
    ctx.fillStyle = grad(0, HORIZON, 0, H, [
      [0, mixc(s.water[0], s.glow, 0.16)], [0.16, mixc(s.water[0], s.water[1], 0.35)], [0.45, s.water[1]],
      [0.8, mixc(s.water[2], '#000000', 0.25)], [1, mixc(s.water[2], '#000000', 0.55)]]);
    ctx.fillRect(0, HORIZON, W, H - HORIZON);
    for (var rx = 380; rx < W; rx += 19) {
      var rl = 34 + hash1(rx * 2.9) * 92;
      ctx.globalAlpha = 0.025 + hash1(rx) * 0.045;
      ctx.fillStyle = s.near;
      var wob = Math.sin(G.t * 1.7 + rx * 0.09) * 3;
      ctx.fillRect(rx + wob, HORIZON + 2, 7 + hash1(rx * 5) * 8, rl);
    }
    ctx.globalAlpha = 1;
    // sun / moon glitter column: broken shimmering segments
    for (var i = 0; i < 64; i++) {
      var gy = HORIZON + 6 + i * 5.4;
      var spread = 24 + i * 5.2;
      for (var seg = 0; seg < 3; seg++) {
        var off = (hash1(i * 13.7 + seg * 71 + Math.floor(G.t * 2.2)) - 0.5) * spread * 1.7;
        var gw = (14 + hash1(i * 3.1 + seg) * 46) * (0.5 + i / 64);
        ctx.globalAlpha = Math.max(0, 0.72 - i * 0.009) * (0.55 + hash1(i + seg * 9) * 0.45);
        ctx.fillStyle = mixc(s.glow, '#ffffff', hash1(i * 7 + seg) * 0.6);
        ctx.beginPath(); ctx.ellipse(sunX + off, gy, gw / 2, 1.9, 0, 0, 6.29); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // sparkles + layered wave lines
    for (var sp = 0; sp < 70; sp++) {
      var sx = 400 + hash1(sp * 17.3 + Math.floor(G.t * 1.6)) * 860;
      var sy = HORIZON + 18 + hash1(sp * 29.7) * 320;
      ctx.globalAlpha = 0.14 + hash1(sp * 3) * 0.4;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, 3 + hash1(sp) * 9, 1.7);
    }
    ctx.globalAlpha = 1;
    for (var wv = 0; wv < 11; wv++) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.2 - wv * 0.013) + ')';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      for (var wx = 396; wx <= W; wx += 22) {
        var wy = HORIZON + 36 + wv * 30 + Math.sin(wx * 0.019 + G.t * 1.7 + wv * 1.3) * 2.8;
        if (wx === 396) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }
    // lily pads + lotus near the right bank
    for (var li = 0; li < 7; li++) {
      var lx = 1010 + hash1(li * 8.9) * 240, ly = H - 44 - hash1(li * 4.3) * 86;
      var lr = 17 + hash1(li * 6) * 22;
      ctx.fillStyle = mixc(night ? '#1d3a4a' : '#2e6b4f', '#000000', hash1(li) * 0.3);
      ctx.beginPath(); ctx.ellipse(lx, ly, lr, lr * 0.34, 0, 0.35, 6.29 - 0.35); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(lx, ly, lr, lr * 0.34, 0, 0.35, 6.29 - 0.35); ctx.stroke();
      if (li % 3 === 0) {
        ctx.fillStyle = night ? '#c9b8e8' : '#ffb7c9';
        for (var pet = -2; pet <= 2; pet++) {
          ctx.save(); ctx.translate(lx, ly - 4); ctx.rotate(pet * 0.42);
          ctx.beginPath(); ctx.ellipse(0, -8, 4.6, 10, 0, 0, 6.29); ctx.fill(); ctx.restore();
        }
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath(); ctx.arc(lx, ly - 6, 3.6, 0, 6.29); ctx.fill();
      }
    }
    // fish shadows gliding under the surface
    G.shadows.forEach(function (sh) {
      ctx.save(); ctx.translate(sh.x, sh.y); ctx.scale(sh.v > 0 ? 1 : -1, 0.82);
      ctx.globalAlpha = 0.13;
      drawFishShape(sh.len, '#0a1029', '#0a1029', '#0a1029', Math.sin(sh.p) * 0.35, true);
      ctx.restore(); ctx.globalAlpha = 1;
    });
    // ripples
    G.ripples.forEach(function (r) {
      ctx.globalAlpha = Math.max(0, r.a);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.3, 0, 0, 6.29); ctx.stroke();
      ctx.globalAlpha = Math.max(0, r.a * 0.6);
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r * 0.62, r.r * 0.19, 0, 0, 6.29); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    // bubble hotspot ring — cast into it for fast bites
    if (G.mode !== 'title') {
      var hx = G.hotspot.x, hy = waterY(hx) + 6;
      var hp = 1 + Math.sin(G.t * 3.4) * 0.07;
      var hg2 = ctx.createRadialGradient(hx, hy, 4, hx, hy, 92);
      hg2.addColorStop(0, 'rgba(127,224,168,0.3)'); hg2.addColorStop(1, 'rgba(127,224,168,0)');
      ctx.fillStyle = hg2;
      ctx.beginPath(); ctx.ellipse(hx, hy, 92, 30, 0, 0, 6.29); ctx.fill();
      ctx.save(); ctx.translate(hx, hy); ctx.scale(hp, hp);
      ctx.strokeStyle = 'rgba(127,224,168,0.95)'; ctx.lineWidth = 3.4;
      ctx.setLineDash([13, 9]); ctx.lineDashOffset = -G.t * 26;
      ctx.beginPath(); ctx.ellipse(0, 0, 74, 21, 0, 0, 6.29); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, 52, 14, 0, 0, 6.29); ctx.stroke();
      for (var bi = 0; bi < 11; bi++) {
        var ba = bi * 2.4 + G.t * 1.3;
        ctx.globalAlpha = 0.55 + 0.45 * Math.sin(G.t * 5 + bi * 1.7);
        ctx.fillStyle = '#dff7e8';
        ctx.beginPath();
        ctx.arc(Math.cos(ba) * 44, Math.sin(ba) * 11 - 3 - (bi % 3) * 4, 2.6 + (bi % 3), 0, 6.29);
        ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.restore();
      text('HOTSPOT', hx, hy + 38, 15, '#a9f2c6', 'center', 900);
    }
    drawDock(s);
    // foreground reeds + rocks framing the bottom corners
    var reedCol = mixc(s.near, '#000000', 0.25);
    for (var fi = 0; fi < 9; fi++) {
      reed(1216 + fi * 9 - hash1(fi * 3) * 26, H + 6, 92 + hash1(fi * 7) * 88, reedCol, fi % 3 === 0);
      reed(6 + fi * 8 + hash1(fi * 5) * 18, H + 6, 66 + hash1(fi * 11) * 70, reedCol, fi % 4 === 0);
    }
    rock(1246, H - 8, 130, 44, mixc(s.near, '#3a3f5c', 0.5), s.glow);
    rock(1152, H - 2, 84, 30, mixc(s.near, '#3a3f5c', 0.4), s.glow);
    // fireflies at night (a few at dusk too)
    var flies = night ? 26 : 8;
    for (var ff = 0; ff < flies; ff++) {
      var fx = 120 + hash1(ff * 13.1) * 1080 + Math.sin(G.t * 0.7 + ff * 2.2) * 26;
      var fy = HORIZON - 60 + hash1(ff * 7.9) * 190 + Math.cos(G.t * 0.9 + ff * 1.7) * 16;
      var fa = Math.max(0, Math.sin(G.t * 1.8 + ff * 2.6));
      var fg = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, 8);
      fg.addColorStop(0, 'rgba(255,240,170,' + (0.65 * fa) + ')');
      fg.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = fg; ctx.fillRect(fx - 8, fy - 8, 16, 16);
    }
    // rain shower: layered drops, splashes, wet atmosphere
    if (G.rain > 0) drawRain(s, night);
    G.jumpers.forEach(function (jm) {
      ctx.save(); ctx.translate(jm.x, jm.y); ctx.rotate(jm.rot);
      drawFishShape(78 * jm.sp.len, jm.sp.body, jm.sp.fin, jm.sp.belly, 0.45, false, jm.sp);
      ctx.restore();
    });
    // soft vignette for a photographic finish
    var vg = ctx.createRadialGradient(640, 390, 420, 640, 400, 880);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(6,3,18,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  function drawDock(s) {
    var deckY = HORIZON + 92;
    // grassy bank with gradient, dirt path, stones, grass blades
    var bg = ctx.createLinearGradient(0, HORIZON + 40, 0, H);
    bg.addColorStop(0, mixc(s.near, s.glow, 0.16));
    bg.addColorStop(0.4, s.near);
    bg.addColorStop(1, mixc(s.near, '#000000', 0.62));
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(0, H); ctx.lineTo(0, HORIZON + 92);
    ctx.quadraticCurveTo(200, HORIZON + 58, 392, HORIZON + 112);
    ctx.quadraticCurveTo(424, HORIZON + 190, 436, H);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(s.glow, 0.4); ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, HORIZON + 92);
    ctx.quadraticCurveTo(200, HORIZON + 58, 392, HORIZON + 112); ctx.stroke();
    for (var gi = 0; gi < 58; gi++) {
      var gx = hash1(gi * 3.7) * 410;
      var gy = HORIZON + 84 + hash1(gi * 9.3) * 240 - gx * 0.05;
      if (gy > H - 6) continue;
      var gh = 7 + hash1(gi * 5.1) * 11;
      ctx.strokeStyle = mixc(s.near, s.glow, 0.1 + hash1(gi) * 0.16);
      ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + 2, gy - gh * 0.6, gx + 5 + Math.sin(G.t + gi) * 2, gy - gh);
      ctx.stroke();
    }
    rock(88, HORIZON + 150, 92, 36, mixc(s.near, '#454a68', 0.55), s.glow);
    rock(330, HORIZON + 196, 70, 28, mixc(s.near, '#454a68', 0.45), s.glow);
    pine(58, HORIZON + 116, 168, s.near, s.glow);
    pine(126, HORIZON + 102, 118, s.near, s.glow);
    pine(322, HORIZON + 108, 82, s.near, s.glow);
    // dock posts with water reflections + ripple rings
    [176, 268, 360, 438].forEach(function (px) {
      var pg = ctx.createLinearGradient(px, deckY, px + 13, deckY);
      pg.addColorStop(0, '#5a3d26'); pg.addColorStop(0.5, '#3d2817'); pg.addColorStop(1, '#241608');
      ctx.fillStyle = pg; ctx.fillRect(px, deckY + 6, 13, 92);
      ctx.globalAlpha = 0.24; ctx.fillStyle = '#2a1a10';
      for (var seg = 0; seg < 5; seg++) {
        ctx.fillRect(px + Math.sin(G.t * 2 + seg * 1.6 + px) * 2.4, deckY + 100 + seg * 15, 12, 8);
      }
      ctx.globalAlpha = 0.4; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(px + 6, deckY + 98, 20 + Math.sin(G.t * 2.2 + px) * 4, 6, 0, 0, 6.29);
      ctx.stroke(); ctx.globalAlpha = 1;
    });
    // side beam + individual planks with grain and nails
    ctx.fillStyle = '#2e1d10'; ctx.fillRect(146, deckY + 9, 312, 9);
    for (var px2 = 148; px2 < 454; px2 += 32) {
      var tone = hash1(px2 * 1.31);
      var wg = ctx.createLinearGradient(px2, deckY - 4, px2, deckY + 12);
      wg.addColorStop(0, mixc('#8a5f3a', s.glow, 0.24 + tone * 0.14));
      wg.addColorStop(0.45, mixc('#6b4527', '#000000', tone * 0.18));
      wg.addColorStop(1, '#3a2513');
      ctx.fillStyle = wg;
      panel(px2, deckY - 4, 29, 15, 2.5, wg, 'rgba(20,10,4,0.65)');
      ctx.strokeStyle = 'rgba(40,22,10,0.5)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px2 + 3, deckY + 1 + tone * 3);
      ctx.quadraticCurveTo(px2 + 15, deckY + tone * 5, px2 + 26, deckY + 2 + tone * 3);
      ctx.stroke();
      ctx.fillStyle = '#1c1208';
      ctx.beginPath(); ctx.arc(px2 + 5, deckY + 3, 1.7, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(px2 + 24, deckY + 3, 1.7, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = rgba(s.glow, 0.4); ctx.fillRect(148, deckY - 4, 306, 2.4);
    // coiled rope + landing net leaning on a post
    ctx.strokeStyle = '#a8845c'; ctx.lineWidth = 3.4;
    for (var coil = 0; coil < 3; coil++) {
      ctx.beginPath();
      ctx.ellipse(196, deckY - 5 - coil * 3.4, 17 - coil * 3, 5.4 - coil * 0.7, 0, 0, 6.29);
      ctx.stroke();
    }
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(446, deckY - 2); ctx.lineTo(470, deckY - 64); ctx.stroke();
    ctx.strokeStyle = 'rgba(220,230,240,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(476, deckY - 78, 17, 24, 0.5, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = 'rgba(220,230,240,0.35)'; ctx.lineWidth = 1.2;
    for (var net = -2; net <= 2; net++) {
      ctx.beginPath(); ctx.moveTo(476 + net * 7 - 8, deckY - 96);
      ctx.lineTo(476 + net * 7 + 8, deckY - 60); ctx.stroke();
    }
    // bucket with a caught fish tail + tackle box with latches
    var bk = ctx.createLinearGradient(236, deckY - 30, 274, deckY);
    bk.addColorStop(0, '#9a6a42'); bk.addColorStop(1, '#5f3c20');
    ctx.fillStyle = bk;
    ctx.beginPath();
    ctx.moveTo(238, deckY - 28); ctx.lineTo(272, deckY - 28);
    ctx.lineTo(268, deckY - 2); ctx.lineTo(242, deckY - 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9975f'; ctx.fillRect(236, deckY - 31, 38, 6);
    ctx.strokeStyle = '#3a2513'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(255, deckY - 30, 16, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.save(); ctx.translate(258, deckY - 34); ctx.rotate(-0.7 + Math.sin(G.t * 6) * 0.14);
    ctx.fillStyle = '#7fb2c9';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-7, -17); ctx.lineTo(1, -12);
    ctx.lineTo(9, -18); ctx.lineTo(6, 0); ctx.closePath(); ctx.fill(); ctx.restore();
    var tb = ctx.createLinearGradient(284, deckY - 26, 284, deckY);
    tb.addColorStop(0, '#3f6d8c'); tb.addColorStop(1, '#1d3547');
    panel(284, deckY - 26, 48, 25, 4, tb, '#12242f');
    ctx.fillStyle = '#c9a24d';
    ctx.fillRect(292, deckY - 15, 7, 8); ctx.fillRect(317, deckY - 15, 7, 8);
    ctx.strokeStyle = '#12242f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(308, deckY - 26, 11, Math.PI, 0); ctx.stroke();
    // lantern: post, hanging frame, flame, glow, light pool
    ctx.fillStyle = '#2a1a12'; ctx.fillRect(428, deckY - 78, 7, 78);
    ctx.fillRect(420, deckY - 82, 26, 6);
    var flick = 0.86 + Math.sin(G.t * 11) * 0.08 + Math.sin(G.t * 23) * 0.05;
    var lg = ctx.createRadialGradient(431, deckY - 62, 3, 431, deckY - 62, 118);
    lg.addColorStop(0, 'rgba(255,214,130,' + (0.8 * flick) + ')');
    lg.addColorStop(0.4, 'rgba(255,180,90,' + (0.3 * flick) + ')');
    lg.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = lg; ctx.fillRect(313, deckY - 180, 236, 236);
    ctx.globalAlpha = 0.16 * flick; ctx.fillStyle = '#ffbe6e';
    ctx.beginPath(); ctx.ellipse(448, deckY + 66, 86, 17, 0, 0, 6.29); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#1c1208'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(431, deckY - 79); ctx.lineTo(431, deckY - 72); ctx.stroke();
    panel(419, deckY - 74, 24, 30, 5, 'rgba(255,205,110,0.92)', '#1c1208');
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.ellipse(431, deckY - 58, 4.6, 8.5 * flick, Math.sin(G.t * 9) * 0.14, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#ff9a3d';
    ctx.beginPath(); ctx.ellipse(431, deckY - 53, 2.6, 4.6, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#1c1208'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(419, deckY - 66); ctx.lineTo(443, deckY - 66); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(431, deckY - 74); ctx.lineTo(431, deckY - 44); ctx.stroke();
    drawAngler(deckY, s);
  }

  function rodTip() {
    var deckY = HORIZON + 92;
    var bend = 0;
    if (G.mode === 'charging') bend = -G.power * 46;
    if (G.mode === 'reeling') bend = G.tension * 78;
    if (G.mode === 'bite') bend = 26;
    return { x: 452 + bend * 0.35, y: deckY - 196 + bend };
  }

  function drawAngler(deckY, s) {
    var x = 372, feet = deckY - 3;
    var ink = '#150e2c', rim = s ? s.glow : '#ffb347';
    var lean = G.mode === 'reeling' ? G.tension * 7 : G.mode === 'charging' ? -G.power * 4 : 0;
    // soft contact shadow on the planks
    ctx.globalAlpha = 0.4; ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.ellipse(x + 6, feet + 3, 42, 7, 0, 0, 6.29); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(lean, 0);
    // boots + trousers with cuffs and crease light
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(x - 15, feet); ctx.lineTo(x - 10, feet - 60); ctx.lineTo(x - 1, feet - 60);
    ctx.lineTo(x - 3, feet - 8); ctx.lineTo(x + 4, feet - 8); ctx.lineTo(x + 5, feet);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 3, feet - 60); ctx.lineTo(x + 13, feet - 58); ctx.lineTo(x + 17, feet - 6);
    ctx.lineTo(x + 24, feet - 2); ctx.lineTo(x + 24, feet + 2); ctx.lineTo(x + 7, feet + 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = mixc(ink, rim, 0.22);
    ctx.fillRect(x - 11, feet - 14, 9, 4); ctx.fillRect(x + 12, feet - 13, 9, 4);
    // coat / fishing vest with pockets, collar, belt
    var coat = ctx.createLinearGradient(x - 22, feet - 120, x + 24, feet - 46);
    coat.addColorStop(0, mixc(ink, rim, 0.16)); coat.addColorStop(0.55, ink);
    coat.addColorStop(1, mixc(ink, '#000000', 0.45));
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(x - 19, feet - 48);
    ctx.quadraticCurveTo(x - 24, feet - 96, x - 12, feet - 114);
    ctx.quadraticCurveTo(x, feet - 122, x + 13, feet - 114);
    ctx.quadraticCurveTo(x + 23, feet - 88, x + 18, feet - 47);
    ctx.quadraticCurveTo(x, feet - 41, x - 19, feet - 48);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(rim, 0.75); ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x + 13, feet - 114);
    ctx.quadraticCurveTo(x + 23, feet - 88, x + 18, feet - 47); ctx.stroke();
    ctx.fillStyle = mixc(ink, rim, 0.3);
    panel(x - 15, feet - 84, 13, 15, 2.5, mixc(ink, rim, 0.3), 'rgba(0,0,0,0.5)');
    panel(x + 4, feet - 84, 13, 15, 2.5, mixc(ink, rim, 0.24), 'rgba(0,0,0,0.5)');
    panel(x - 13, feet - 63, 11, 12, 2.5, mixc(ink, rim, 0.2), 'rgba(0,0,0,0.5)');
    ctx.fillStyle = '#3a2513'; ctx.fillRect(x - 18, feet - 52, 37, 6);
    ctx.fillStyle = '#c9a24d'; ctx.fillRect(x - 2, feet - 51, 8, 4.4);
    // head in profile: nose, beard, ear; wide-brim hat with band
    ctx.fillStyle = mixc('#8a5a3c', ink, 0.42);
    ctx.beginPath(); ctx.arc(x + 4, feet - 129, 13.5, 0, 6.29); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 15, feet - 131); ctx.lineTo(x + 21, feet - 126); ctx.lineTo(x + 14, feet - 123);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = mixc(ink, '#000000', 0.2);
    ctx.beginPath();
    ctx.moveTo(x + 6, feet - 119);
    ctx.quadraticCurveTo(x + 17, feet - 118, x + 15, feet - 108);
    ctx.quadraticCurveTo(x + 8, feet - 113, x + 3, feet - 114);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(rim, 0.8); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x + 4, feet - 129, 13.5, -0.9, 0.75); ctx.stroke();
    var hatG = ctx.createLinearGradient(x - 24, feet - 148, x + 28, feet - 134);
    hatG.addColorStop(0, mixc(ink, rim, 0.3)); hatG.addColorStop(1, mixc(ink, '#000000', 0.4));
    ctx.fillStyle = hatG;
    ctx.beginPath(); ctx.ellipse(x + 3, feet - 139, 27, 5.6, -0.05, 0, 6.29); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 12, feet - 140);
    ctx.quadraticCurveTo(x - 10, feet - 157, x + 3, feet - 158);
    ctx.quadraticCurveTo(x + 16, feet - 157, x + 17, feet - 140);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b81f45'; ctx.fillRect(x - 11, feet - 145, 27, 5);
    ctx.strokeStyle = rgba(rim, 0.65); ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(x + 3, feet - 139, 27, 5.6, -0.05, -0.4, 1.15); ctx.stroke();
    // arms: sleeves to hands gripping the rod
    ctx.strokeStyle = ink; ctx.lineCap = 'round'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(x + 10, feet - 106);
    ctx.quadraticCurveTo(x + 30, feet - 102, x + 42, feet - 89); ctx.stroke();
    ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(x + 5, feet - 96);
    ctx.quadraticCurveTo(x + 20, feet - 86, x + 31, feet - 75); ctx.stroke();
    ctx.strokeStyle = rgba(rim, 0.55); ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x + 13, feet - 111);
    ctx.quadraticCurveTo(x + 32, feet - 106, x + 43, feet - 93); ctx.stroke();
    ctx.fillStyle = mixc('#8a5a3c', ink, 0.35);
    ctx.beginPath(); ctx.arc(x + 43, feet - 88, 6, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 32, feet - 74, 5.6, 0, 6.29); ctx.fill();
    ctx.restore();
    // rod: tapered, guides, reel with handle — bends under load
    var tip = rodTip();
    var gx = x + 26 + lean, gy = feet - 68;
    var cx1 = x + 74 + lean, cy1 = feet - 158;
    for (var seg = 0; seg < 12; seg++) {
      var t0 = seg / 12, t1 = (seg + 1) / 12;
      var p0x = (1 - t0) * (1 - t0) * gx + 2 * (1 - t0) * t0 * cx1 + t0 * t0 * tip.x;
      var p0y = (1 - t0) * (1 - t0) * gy + 2 * (1 - t0) * t0 * cy1 + t0 * t0 * tip.y;
      var p1x = (1 - t1) * (1 - t1) * gx + 2 * (1 - t1) * t1 * cx1 + t1 * t1 * tip.x;
      var p1y = (1 - t1) * (1 - t1) * gy + 2 * (1 - t1) * t1 * cy1 + t1 * t1 * tip.y;
      ctx.strokeStyle = mixc('#3a2a1c', rim, 0.12 + t0 * 0.2);
      ctx.lineWidth = 5 - t0 * 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p0x, p0y); ctx.lineTo(p1x, p1y); ctx.stroke();
      if (seg % 3 === 2) {
        ctx.strokeStyle = '#c9ccd4'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(p1x, p1y + 4, 3.4 - t0 * 1.2, 0, 6.29); ctx.stroke();
      }
    }
    ctx.strokeStyle = '#241608'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(gx - 7, gy + 8); ctx.lineTo(gx + 9, gy - 7); ctx.stroke();
    var reelSpin = G.mode === 'reeling' && G.reelHeld ? G.t * 14 : 0.7;
    ctx.fillStyle = '#22242e';
    ctx.beginPath(); ctx.arc(x + 37 + lean, feet - 80, 9, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(x + 37 + lean, feet - 80, 9, 0, 6.29); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 37 + lean, feet - 80, 4.6, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = '#c9ccd4'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x + 37 + lean, feet - 80);
    ctx.lineTo(x + 37 + lean + Math.cos(reelSpin) * 13, feet - 80 + Math.sin(reelSpin) * 13);
    ctx.stroke();
    ctx.fillStyle = '#8a5a3c';
    ctx.beginPath();
    ctx.arc(x + 37 + lean + Math.cos(reelSpin) * 14, feet - 80 + Math.sin(reelSpin) * 14, 3.6, 0, 6.29);
    ctx.fill();
  }

  function drawFishShape(len, body, fin, belly, tailSwing, noEye, sp) {
    var h = len * 0.36;
    var silhouette = noEye && body === fin;
    var id = sp ? sp.id : '';
    var deep = id === 'belida' || id === 'nila' || id === 'mas' || id === 'koi';
    if (deep) h = len * 0.44;
    if (id === 'arwana' || id === 'naga' || id === 'gabus' || id === 'toman') h = len * 0.3;
    function bodyPath() {
      ctx.beginPath();
      ctx.moveTo(-len * 0.46, 0);
      ctx.bezierCurveTo(-len * 0.3, -h * 0.92, len * 0.08, -h * 1.02, len * 0.36, -h * 0.46);
      ctx.bezierCurveTo(len * 0.5, -h * 0.2, len * 0.54, h * 0.08, len * 0.4, h * 0.4);
      ctx.bezierCurveTo(len * 0.1, h * 0.96, -len * 0.3, h * 0.86, -len * 0.46, 0);
      ctx.closePath();
    }
    // forked tail with fin rays, swinging
    ctx.save(); ctx.translate(-len * 0.44, 0); ctx.rotate(tailSwing || 0); ctx.scale(0.8, 0.82);
    var tailG = ctx.createLinearGradient(0, -h, -len * 0.34, h);
    tailG.addColorStop(0, mixc(fin, '#ffffff', silhouette ? 0 : 0.28));
    tailG.addColorStop(0.55, fin);
    tailG.addColorStop(1, mixc(fin, '#000000', silhouette ? 0 : 0.34));
    ctx.fillStyle = tailG; ctx.globalAlpha *= silhouette ? 1 : 0.94;
    ctx.beginPath();
    ctx.moveTo(len * 0.03, -h * 0.16);
    ctx.bezierCurveTo(-len * 0.16, -h * 0.62, -len * 0.3, -h * 0.98, -len * 0.36, -h * 1.02);
    ctx.bezierCurveTo(-len * 0.27, -h * 0.42, -len * 0.25, -h * 0.14, -len * 0.24, 0);
    ctx.bezierCurveTo(-len * 0.25, h * 0.14, -len * 0.27, h * 0.42, -len * 0.36, h * 1.02);
    ctx.bezierCurveTo(-len * 0.3, h * 0.98, -len * 0.16, h * 0.62, len * 0.03, h * 0.16);
    ctx.closePath(); ctx.fill();
    if (!silhouette) {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = Math.max(1, len * 0.008);
      for (var tr = -3; tr <= 3; tr++) {
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-len * 0.18, tr * h * 0.2, -len * 0.33, tr * h * 0.3);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = Math.max(1, len * 0.01);
      ctx.beginPath();
      ctx.moveTo(len * 0.03, -h * 0.16);
      ctx.bezierCurveTo(-len * 0.16, -h * 0.62, -len * 0.3, -h * 0.98, -len * 0.36, -h * 1.02);
      ctx.stroke();
    }
    ctx.restore();
    // dorsal + anal fins behind body edge
    function finShape(x0, y0, x1, y1, x2, y2) {
      var fg = ctx.createLinearGradient(x0, y0, x1, y1);
      fg.addColorStop(0, mixc(fin, '#ffffff', silhouette ? 0 : 0.22));
      fg.addColorStop(1, mixc(fin, '#000000', silhouette ? 0 : 0.3));
      ctx.fillStyle = fg; ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - h * 0.14, x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2, x2, y2);
      ctx.closePath(); ctx.fill();
      if (!silhouette) {
        ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = Math.max(1, len * 0.007);
        for (var fr = 1; fr <= 4; fr++) {
          var t = fr / 5;
          ctx.beginPath();
          ctx.moveTo(lerp(x0, x2, t), lerp(y0, y2, t));
          ctx.lineTo(lerp(x0, x1, t) + (x2 - x0) * t * 0.4, lerp(y0, y1, t));
          ctx.stroke();
        }
      }
    }
    finShape(-len * 0.16, -h * 0.78, len * 0.08, -h * 1.14, len * 0.24, -h * 0.66);
    finShape(-len * 0.3, h * 0.62, -len * 0.08, h * 1.02, len * 0.04, h * 0.72);
    // body: vertical gradient, dark back to pale belly
    var bg2 = ctx.createLinearGradient(0, -h, 0, h);
    bg2.addColorStop(0, mixc(body, '#10102e', silhouette ? 0 : 0.5));
    bg2.addColorStop(0.34, body);
    bg2.addColorStop(0.68, mixc(body, belly, silhouette ? 0 : 0.2));
    bg2.addColorStop(1, mixc(belly, body, silhouette ? 0 : 0.38));
    bodyPath(); ctx.fillStyle = bg2; ctx.fill();
    if (!silhouette) {
      ctx.save(); bodyPath(); ctx.clip();
      // scale rows: overlapping arcs catching the light
      var sr = Math.max(5, len * 0.072);
      for (var row = 0; row < 5; row++) {
        var sy = -h * 0.78 + row * h * 0.26;
        for (var col = 0; col < 13; col++) {
          var sx = -len * 0.42 + col * sr * 1.52 + (row % 2) * sr * 0.76;
          ctx.strokeStyle = 'rgba(10,8,34,' + (0.1 - row * 0.01) + ')';
          ctx.lineWidth = Math.max(1, len * 0.009);
          ctx.beginPath(); ctx.arc(sx, sy, sr, 0.25, Math.PI - 0.25); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,' + (0.12 - row * 0.015) + ')';
          ctx.beginPath(); ctx.arc(sx, sy - sr * 0.16, sr * 0.92, Math.PI * 1.15, Math.PI * 1.75); ctx.stroke();
        }
      }
      // species markings
      if (id === 'koi') {
        ctx.fillStyle = 'rgba(232,74,111,0.85)';
        [[-0.24, -0.34, 0.17], [0.02, 0.16, 0.2], [0.26, -0.3, 0.13], [-0.02, -0.55, 0.11]].forEach(function (p) {
          ctx.beginPath();
          ctx.ellipse(len * p[0], h * p[1], len * p[2], h * p[2] * 1.5, 0.5, 0, 6.29); ctx.fill();
        });
        ctx.fillStyle = 'rgba(38,34,60,0.8)';
        ctx.beginPath(); ctx.ellipse(len * 0.14, -h * 0.42, len * 0.09, h * 0.2, -0.4, 0, 6.29); ctx.fill();
      } else if (id === 'toman' || id === 'hampala' || id === 'gabus') {
        ctx.fillStyle = 'rgba(8,30,26,0.26)';
        for (var bs = 0; bs < 6; bs++) {
          var bx = -len * 0.36 + bs * len * 0.13;
          ctx.beginPath();
          ctx.ellipse(bx, -h * 0.18, len * 0.032, h * 0.62, 0.22, 0, 6.29); ctx.fill();
        }
      } else if (id === 'naga' || id === 'arwana') {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1.4, len * 0.014);
        ctx.beginPath();
        ctx.moveTo(-len * 0.42, -h * 0.3);
        ctx.bezierCurveTo(-len * 0.1, -h * 0.52, len * 0.16, -h * 0.4, len * 0.38, -h * 0.18);
        ctx.stroke();
      }
      // lateral line
      ctx.strokeStyle = 'rgba(10,8,34,0.35)'; ctx.lineWidth = Math.max(1, len * 0.01);
      ctx.setLineDash([len * 0.03, len * 0.022]);
      ctx.beginPath();
      ctx.moveTo(-len * 0.44, -h * 0.04);
      ctx.bezierCurveTo(-len * 0.1, -h * 0.16, len * 0.14, -h * 0.14, len * 0.36, -h * 0.02);
      ctx.stroke(); ctx.setLineDash([]);
      // wet sheen band along the back
      var sheen = ctx.createLinearGradient(0, -h, 0, h * 0.2);
      sheen.addColorStop(0, 'rgba(255,255,255,0.32)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.beginPath(); ctx.ellipse(-len * 0.02, -h * 0.62, len * 0.4, h * 0.34, -0.06, 0, 6.29); ctx.fill();
      ctx.restore();
    }
    // gill plate curve + cheek shading
    if (!silhouette) {
      ctx.strokeStyle = 'rgba(10,8,34,0.45)'; ctx.lineWidth = Math.max(1.4, len * 0.013);
      ctx.beginPath();
      ctx.moveTo(len * 0.22, -h * 0.52);
      ctx.bezierCurveTo(len * 0.1, -h * 0.1, len * 0.1, h * 0.28, len * 0.24, h * 0.56);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = Math.max(1, len * 0.009);
      ctx.beginPath();
      ctx.moveTo(len * 0.255, -h * 0.5);
      ctx.bezierCurveTo(len * 0.14, -h * 0.1, len * 0.14, h * 0.26, len * 0.27, h * 0.53);
      ctx.stroke();
    }
    // pectoral fin, translucent with rays, fanning
    ctx.save(); ctx.translate(len * 0.12, h * 0.3); ctx.rotate(0.5 + (tailSwing || 0) * 0.4);
    ctx.globalAlpha *= silhouette ? 1 : 0.88;
    finShape(0, 0, len * 0.2, h * 0.72, len * 0.26, h * 0.08);
    ctx.restore();
    // mouth + lips; whiskers for catfish
    if (!silhouette) {
      ctx.strokeStyle = 'rgba(10,8,34,0.6)'; ctx.lineWidth = Math.max(1.4, len * 0.012);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(len * 0.52, h * 0.1);
      ctx.quadraticCurveTo(len * 0.44, h * 0.2, len * 0.36, h * 0.16);
      ctx.stroke();
      if (id === 'baung' || id === 'lele') {
        ctx.strokeStyle = 'rgba(240,240,255,0.8)'; ctx.lineWidth = Math.max(1.2, len * 0.009);
        [[0.5, 0.02, 0.78, -0.3], [0.51, 0.12, 0.82, 0.14], [0.5, 0.2, 0.76, 0.52]].forEach(function (w) {
          ctx.beginPath(); ctx.moveTo(len * w[0], h * w[1]);
          ctx.quadraticCurveTo(len * (w[0] + w[2]) / 2, h * (w[1] + w[3]) / 2 - h * 0.1, len * w[2], h * w[3]);
          ctx.stroke();
        });
      }
      if (id === 'naga') {
        ctx.strokeStyle = 'rgba(255,210,63,0.95)'; ctx.lineWidth = Math.max(2, len * 0.016);
        ctx.beginPath();
        ctx.moveTo(len * 0.3, -h * 0.62);
        ctx.quadraticCurveTo(len * 0.42, -h * 1.05, len * 0.58, -h * 1.1);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(len * 0.18, -h * 0.72);
        ctx.quadraticCurveTo(len * 0.24, -h * 1.12, len * 0.4, -h * 1.24);
        ctx.stroke();
      }
    }
    if (!noEye) {
      var ex = len * 0.34, ey = -h * 0.18, er = Math.max(2.6, len * 0.042);
      ctx.fillStyle = '#f5e9c9';
      ctx.beginPath(); ctx.arc(ex, ey, er * 1.22, 0, 6.29); ctx.fill();
      var iris = ctx.createRadialGradient(ex - er * 0.3, ey - er * 0.3, er * 0.1, ex, ey, er);
      iris.addColorStop(0, '#7a5a24'); iris.addColorStop(0.6, '#2c1e08'); iris.addColorStop(1, '#0c0a18');
      ctx.fillStyle = iris;
      ctx.beginPath(); ctx.arc(ex, ey, er, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#05050f';
      ctx.beginPath(); ctx.arc(ex + er * 0.14, ey, er * 0.52, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex - er * 0.34, ey - er * 0.38, er * 0.3, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 0.75;
      ctx.beginPath(); ctx.arc(ex + er * 0.4, ey + er * 0.42, er * 0.16, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // golden rim for rare+ so trophy fish glow in screenshots
    if (sp && sp.rarity >= 2 && !silhouette) {
      ctx.save();
      ctx.shadowColor = sp.rarity === 3 ? 'rgba(255,210,63,0.95)' : 'rgba(140,210,255,0.8)';
      ctx.shadowBlur = len * 0.09;
      ctx.strokeStyle = sp.rarity === 3 ? 'rgba(255,224,120,0.85)' : 'rgba(170,225,255,0.7)';
      ctx.lineWidth = Math.max(1.6, len * 0.014);
      bodyPath(); ctx.stroke();
      ctx.restore();
    }
  }

  function drawLineAndLure() {
    var tip = rodTip();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.7;
    if (G.mode === 'casting' && G.lure) {
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo((tip.x + G.lure.x) / 2, Math.min(tip.y, G.lure.y) - 60, G.lure.x, G.lure.y);
      ctx.stroke();
      drawBobber(G.lure.x, G.lure.y);
    } else if ((G.mode === 'waiting' || G.mode === 'bite') && G.lure) {
      var by = waterY(G.lure.x) + Math.sin(G.t * 3.2) * 3 - (G.mode === 'bite' ? 7 : 0);
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo((tip.x + G.lure.x) / 2, Math.min(tip.y, by) + 46, G.lure.x, by);
      ctx.stroke();
      drawBobber(G.lure.x, by);
      if (G.mode === 'bite') {
        var pulse = 1 + Math.sin(G.t * 16) * 0.16;
        ctx.save(); ctx.translate(G.lure.x, by - 56); ctx.scale(pulse, pulse);
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, 0, 25, 0, 6.29); ctx.fill();
        ctx.strokeStyle = '#b81f45'; ctx.lineWidth = 3.4; ctx.stroke();
        text('!', 0, 2, 36, '#b81f45', 'center', 900);
        ctx.restore();
        text('SPACE!', G.lure.x, by - 98, 21, '#ffffff', 'center', 900);
      }
    } else if (G.mode === 'reeling' && G.fish) {
      var f = G.fish;
      ctx.strokeStyle = G.tension > 0.86 ? '#ff5d5d' : 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo((tip.x + f.x) / 2, Math.min(tip.y, f.y) + 30 - G.tension * 44, f.x - 42 * f.sp.len, f.y - 8);
      ctx.stroke();
      var bigScale = f.sp.rarity >= 2 ? 1.28 : 1;
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.angle); ctx.scale(-bigScale, bigScale);
      drawFishShape(118 * f.sp.len, f.sp.body, f.sp.fin, f.sp.belly, Math.sin(G.t * 14) * 0.5, false, f.sp);
      ctx.restore();
      if (f.jump > 0.15) { burst(f.x, waterY(f.x), 2, '#ffffff'); ripple(f.x, waterY(f.x), 0.9); }
    } else if (G.mode === 'idle' || G.mode === 'charging') {
      var sway = Math.sin(G.t * 1.8) * 8;
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo(tip.x + 16, tip.y + 74, tip.x + 8 + sway, tip.y + 128);
      ctx.stroke();
      drawBobber(tip.x + 8 + sway, tip.y + 134);
    }
  }
  function drawBobber(x, y) {
    ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.arc(x, y, 8, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = '#7a1f2b'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(x, y, 8, 0, 6.29); ctx.stroke();
  }

  // ---------- HUD ----------
  function fmtTime(sec) {
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function drawHUD() {
    panel(18, 16, 470, 86, 14, 'rgba(18,10,38,0.72)', 'rgba(255,205,110,0.5)');
    text('SCORE', 38, 40, 16, '#ffd97a', 'left', 700);
    text(String(G.score), 38, 74, 38, '#ffffff', 'left', 900);
    text('CAUGHT', 196, 40, 16, '#ffd97a', 'left', 700);
    text(G.caught + ' fish', 196, 74, 32, '#ffffff', 'left', 900);
    text('COINS', 348, 40, 16, '#ffd97a', 'left', 700);
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(362, 74, 12, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 2.4; ctx.stroke();
    text(String(G.coins), 384, 74, 32, '#ffffff', 'left', 900);

    panel(792, 16, 470, 86, 14, 'rgba(18,10,38,0.72)', 'rgba(255,205,110,0.5)');
    text(spot().name.toUpperCase(), 812, 40, 20, '#ffffff', 'left', 900);
    text(spot().sub + '   ·   keys 1 2 3', 812, 72, 17, '#d9c8ff', 'left', 400);
    text('DAY LEFT', 1096, 40, 16, '#ffd97a', 'left', 700);
    text(fmtTime(G.dayLeft), 1096, 74, 36, G.dayLeft < 30 ? '#ff8a8a' : '#ffffff', 'left', 900);
    // day progress bar
    panel(812, 90, 430, 6, 3, 'rgba(255,255,255,0.18)');
    panel(812, 90, 430 * clamp(G.dayLeft / G.dayTotal, 0, 1), 6, 3, '#ffb347');

    if (G.streak >= 2) {
      panel(18, 114, 252, 48, 12, 'rgba(120,30,20,0.82)', 'rgba(255,160,90,0.8)');
      var fl = 1 + Math.sin(G.t * 9) * 0.14;
      ctx.save(); ctx.translate(44, 138); ctx.scale(fl, fl);
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath();
      ctx.moveTo(0, -15); ctx.quadraticCurveTo(11, -2, 8, 8);
      ctx.quadraticCurveTo(5, 16, 0, 16); ctx.quadraticCurveTo(-8, 14, -8, 4);
      ctx.quadraticCurveTo(-8, -4, 0, -15); ctx.fill();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(0, 7, 5.4, 0, 6.29); ctx.fill();
      ctx.restore();
      text('STREAK x' + G.streak + '  bonus!', 64, 139, 22, '#ffd9a8', 'left', 900);
    }
    if (G.rain > 0) {
      panel(18, G.streak >= 2 ? 170 : 114, 252, 40, 12, 'rgba(24,44,84,0.82)', 'rgba(159,216,255,0.7)');
      text('HUJAN — fish feeding!', 34, (G.streak >= 2 ? 170 : 114) + 21, 18, '#cfe9ff', 'left', 900);
    }
    // bottom hint bar
    panel(300, 742, 680, 42, 12, 'rgba(18,10,38,0.66)', 'rgba(255,255,255,0.22)');
    var hint = 'Hold SPACE / mouse: charge cast · L log · B shop · M mute';
    if (G.mode === 'waiting') hint = 'Watch the bobber… press SPACE the instant it plunges';
    if (G.mode === 'bite') hint = 'NOW! Press SPACE to hook!';
    if (G.mode === 'reeling') hint = 'Hold to reel · release when tension nears red · keep it green';
    if (G.mode === 'caught') hint = 'SPACE / click to cast again · L log · B shop';
    text(hint, 640, 764, 19, '#f3eaff', 'center', 400);
    if (G.toastT > 0 && G.toast) {
      ctx.globalAlpha = clamp(G.toastT, 0, 1);
      panel(390, 116, 500, 46, 12, 'rgba(18,10,38,0.8)', 'rgba(255,217,122,0.65)');
      text(G.toast, 640, 140, 20, '#ffe9b0', 'center', 700);
      ctx.globalAlpha = 1;
    }
    if (G.mode === 'charging') drawPower();
    if (G.mode === 'reeling') drawTension();
  }
  function drawPower() {
    var x = 452, y = 640, w = 420, h = 30;
    panel(x - 14, y - 44, w + 28, 96, 14, 'rgba(18,10,38,0.8)', 'rgba(255,217,122,0.6)');
    text('CAST POWER — release to throw', x + w / 2, y - 22, 19, '#ffd97a', 'center', 900);
    panel(x, y, w, h, 8, 'rgba(255,255,255,0.14)');
    var g = grad(x, 0, x + w, 0, [[0, '#7fe0a8'], [0.55, '#ffd23f'], [1, '#ff5d5d']]);
    panel(x, y, w * G.power, h, 8, g);
    text(Math.round(G.power * 100) + '%', x + w / 2, y + h / 2 + 1, 20, '#160f2e', 'center', 900);
  }
  function drawTension() {
    var x = 452, y = 600, w = 500, h = 34;
    panel(x - 16, y - 58, w + 32, 158, 14, 'rgba(18,10,38,0.84)', 'rgba(255,217,122,0.65)');
    var f = G.fish;
    text('TENSION', x, y - 34, 19, '#ffd97a', 'left', 900);
    text(f ? f.sp.name + ' · ' + f.weight.toFixed(1) + ' kg' : '', x + w, y - 34, 19, '#ffffff', 'right', 700);
    panel(x, y, w, h, 9, 'rgba(255,255,255,0.13)');
    var zone = greenZone();
    panel(x + w * zone[0], y, w * (zone[1] - zone[0]), h, 6, 'rgba(80,220,130,0.85)');
    panel(x + w * 0.86, y, w * 0.14, h, 6, 'rgba(255,70,70,0.8)');
    var nx = x + w * clamp(G.tension, 0, 1);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(nx, y - 8); ctx.lineTo(nx - 9, y - 22); ctx.lineTo(nx + 9, y - 22);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(nx - 2.5, y - 6, 5, h + 12);
    text('SLACK', x + 4, y + h + 20, 15, '#9fb7ff', 'left', 700);
    text('GREEN = SAFE', x + w / 2, y + h + 20, 15, '#7fe0a8', 'center', 900);
    text('SNAP!', x + w - 4, y + h + 20, 15, '#ff8a8a', 'right', 900);
    // distance to dock
    text('DISTANCE', x, y + h + 46, 15, '#ffd97a', 'left', 700);
    panel(x + 104, y + h + 38, w - 104, 14, 7, 'rgba(255,255,255,0.14)');
    panel(x + 104, y + h + 38, (w - 104) * (1 - clamp(G.distance, 0, 1)), 14, 7, '#6fc3ff');
  }

  function drawBanner() {
    var a = clamp(G.bannerT / 0.35, 0, 1) * clamp((2.1 - G.bannerT) / 0.22, 0, 1);
    var scale = 0.86 + 0.14 * clamp((2.1 - G.bannerT) / 0.22, 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    ctx.translate(640, 208); ctx.scale(scale, scale); ctx.rotate(-0.02);
    ctx.font = '900 64px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(18,10,38,0.9)';
    ctx.strokeText(G.banner, 0, 0);
    var bgrad = ctx.createLinearGradient(0, -36, 0, 36);
    bgrad.addColorStop(0, '#ffffff'); bgrad.addColorStop(0.45, G.bannerColor);
    bgrad.addColorStop(1, G.bannerColor);
    ctx.fillStyle = bgrad; ctx.fillText(G.banner, 0, 0);
    if (G.bannerSub) {
      ctx.font = '700 22px Georgia, "Times New Roman", serif';
      ctx.lineWidth = 6; ctx.strokeText(G.bannerSub, 0, 48);
      ctx.fillStyle = '#ffffff'; ctx.fillText(G.bannerSub, 0, 48);
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  // ---------- overlays ----------
  function stars(cx, y, n, color) {
    for (var i = 0; i < n; i++) {
      var x = cx + (i - (n - 1) / 2) * 34;
      ctx.fillStyle = color; ctx.beginPath();
      for (var p = 0; p < 10; p++) {
        var r = p % 2 ? 6 : 14, a = -Math.PI / 2 + p * Math.PI / 5;
        var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (p === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    }
  }
  function drawCatchCard() {
    var f = G.lastCatch; if (!f) return;
    var r = D.RARITY[f.sp.rarity];
    var pop = clamp(G.catchT * 3.2, 0, 1);
    var scale = 0.8 + 0.2 * (1 - Math.pow(1 - pop, 3));
    ctx.save(); ctx.translate(820, 356); ctx.scale(scale, scale);
    panel(-252, -196, 504, 392, 20, 'rgba(22,13,46,0.94)', r.color);
    // rarity sunburst behind the fish, stronger for rarer catches
    ctx.save(); ctx.translate(0, -66); ctx.rotate(G.t * 0.35);
    ctx.globalAlpha = 0.1 + f.sp.rarity * 0.09; ctx.fillStyle = r.color;
    for (var ray = 0; ray < 12; ray++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(196, -17); ctx.lineTo(196, 17);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore(); ctx.globalAlpha = 1;
    text(f.isNew ? 'NEW SPECIES!' : f.isRecord ? 'NEW RECORD!' : 'CAUGHT!', 0, -158, 34, r.color, 'center', 900);
    if (f.sp.rarity === 3) text('★ TROPHY ★', 0, -122, 20, '#ffd23f', 'center', 900);
    ctx.save(); ctx.translate(0, -44); ctx.rotate(Math.sin(G.t * 5) * 0.06);
    drawFishShape(178 * Math.min(f.sp.len, 1.45), f.sp.body, f.sp.fin, f.sp.belly, Math.sin(G.t * 8) * 0.4, false, f.sp);
    ctx.restore();
    text(f.sp.name, 0, 22, 36, '#ffffff', 'center', 900);
    text(f.sp.en + '  ·  ' + r.name, 0, 56, 19, r.color, 'center', 700);
    stars(0, 90, r.stars, r.color);
    text(f.weight.toFixed(2) + ' kg', -120, 140, 30, '#ffffff', 'center', 900);
    text('+' + f.earned + ' coins', 120, 140, 30, '#ffd23f', 'center', 900);
    var foot = 'Caught so far: ' + G.caught + '   ·   streak x' + G.streak;
    if (f.perfect) foot += '   ·   PERFECT +' + f.perfectBonus;
    text(foot, 0, 174, 17, f.perfect ? '#7fe0a8' : '#d9c8ff', 'center', 700);
    ctx.restore();
  }
  function drawLog() {
    ctx.fillStyle = 'rgba(8,5,22,0.72)'; ctx.fillRect(0, 0, W, H);
    panel(190, 84, 900, 632, 20, 'rgba(22,13,46,0.97)', 'rgba(255,217,122,0.7)');
    text('ALMANAC — what the day was worth', 640, 130, 32, '#ffd97a', 'center', 900);
    var seen = D.FISH.filter(function (f) { return G.log[f.id].count > 0; }).length;
    text('Species found ' + seen + ' / ' + D.FISH.length + '   ·   caught ' + G.caught +
      ' fish   ·   score ' + G.score + '   ·   coins ' + G.coins, 640, 168, 20, '#ffffff', 'center', 700);
    D.FISH.forEach(function (f, i) {
      var col = i % 2, row = Math.floor(i / 2);
      var x = 232 + col * 440, y = 216 + row * 76;
      var rec = G.log[f.id], r = D.RARITY[f.rarity];
      panel(x, y - 32, 416, 66, 12, 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0.14)');
      ctx.save(); ctx.translate(x + 62, y);
      if (rec.count) drawFishShape(64 * Math.min(f.len, 1.05), f.body, f.fin, f.belly, 0.2, false, f);
      else drawFishShape(64 * Math.min(f.len, 1.05), '#241a45', '#1a1236', '#241a45', 0.2, true);
      ctx.restore();
      text(rec.count ? f.name : '? ? ?', x + 128, y - 13, 21, rec.count ? '#ffffff' : '#8d7fc0', 'left', 900);
      text(rec.count ? ('x' + rec.count + '  ·  best ' + rec.best.toFixed(2) + ' kg')
                     : ('not caught yet · ' + (f.spot >= 0 ? D.SPOTS[f.spot].name : 'anywhere')),
           x + 128, y + 15, 16, '#cbbcf5', 'left', 400);
      text(r.name, x + 402, y - 13, 14, r.color, 'right', 900);
    });
    text('L or click to close', 640, 692, 17, '#d9c8ff', 'center', 400);
  }
  function shopPrice(item) { return Math.round(item.base * Math.pow(1.9, G.gear[item.id])); }
  function drawShop() {
    ctx.fillStyle = 'rgba(8,5,22,0.72)'; ctx.fillRect(0, 0, W, H);
    panel(290, 104, 700, 560, 20, 'rgba(22,13,46,0.97)', 'rgba(255,217,122,0.7)');
    text('TACKLE SHOP', 640, 152, 36, '#ffd97a', 'center', 900);
    text('Coins: ' + G.coins + '   ·   press 1–4 or click to buy', 640, 190, 20, '#ffffff', 'center', 700);
    D.SHOP.forEach(function (item, i) {
      var y = 244 + i * 96, lvl = G.gear[item.id], maxed = lvl >= item.max;
      var price = shopPrice(item), afford = G.coins >= price;
      panel(338, y - 40, 604, 84, 14, 'rgba(255,255,255,0.06)',
            afford && !maxed ? 'rgba(127,224,168,0.55)' : 'rgba(255,255,255,0.14)');
      text((i + 1) + '. ' + item.name, 362, y - 14, 24, '#ffffff', 'left', 900);
      text(item.en + ' — ' + item.desc, 362, y + 18, 17, '#cbbcf5', 'left', 400);
      for (var p = 0; p < item.max; p++) {
        ctx.fillStyle = p < lvl ? '#ffd23f' : 'rgba(255,255,255,0.2)';
        ctx.beginPath(); ctx.arc(760 + p * 26, y - 14, 9, 0, 6.29); ctx.fill();
      }
      text(maxed ? 'MAX' : price + ' coins', 918, y + 16, 22,
           maxed ? '#8d7fc0' : afford ? '#7fe0a8' : '#ff8a8a', 'right', 900);
    });
    text('B or click outside to close', 640, 638, 17, '#d9c8ff', 'center', 400);
  }
  function buy(i) {
    var item = D.SHOP[i]; if (!item) return;
    if (G.gear[item.id] >= item.max) { toast(item.name + ' is maxed'); return; }
    var price = shopPrice(item);
    if (G.coins < price) { toast('Not enough coins for ' + item.name); return; }
    G.coins -= price; G.gear[item.id]++;
    A.coin(); toast(item.name + ' upgraded to Lv ' + G.gear[item.id]);
  }

  function drawTitle() {
    ctx.fillStyle = 'rgba(10,6,26,0.34)'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.font = '900 96px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255,150,60,0.75)'; ctx.shadowBlur = 34;
    var tgrad = ctx.createLinearGradient(0, 148, 0, 246);
    tgrad.addColorStop(0, '#ffffff'); tgrad.addColorStop(0.55, '#ffe3ae');
    tgrad.addColorStop(1, '#ff9a4d');
    ctx.fillStyle = tgrad; ctx.fillText('PANCING SENJA', 640, 196);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,217,122,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(392, 234); ctx.lineTo(556, 234); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(724, 234); ctx.lineTo(888, 234); ctx.stroke();
    text('S U N S E T   A N G L E R', 640, 258, 30, '#ffd97a', 'center', 700);
    panel(340, 300, 600, 168, 18, 'rgba(18,10,38,0.78)', 'rgba(255,217,122,0.6)');
    text('Charge a cast over golden water. Hook the bite.', 640, 340, 23, '#ffffff', 'center', 400);
    text('Reel against the tension — green is safe, red snaps.', 640, 376, 23, '#ffffff', 'center', 400);
    text('12 species · 3 spots · almanac · tackle shop', 640, 412, 21, '#ffd9a8', 'center', 700);
    var pulse = 1 + Math.sin(G.t * 3.4) * 0.04;
    ctx.save(); ctx.translate(640, 540); ctx.scale(pulse, pulse);
    panel(-210, -38, 420, 76, 38, '#e2703a', '#ffd97a');
    text('PRESS ENTER TO FISH', 0, 2, 28, '#ffffff', 'center', 900);
    ctx.restore();
    text('SPACE / mouse cast & reel · 1 2 3 spots · L log · B shop', 640, 622, 19, '#e9defc', 'center', 400);
  }
  function drawDayOver() {
    ctx.fillStyle = 'rgba(8,5,22,0.66)'; ctx.fillRect(0, 0, W, H);
    panel(340, 180, 600, 420, 20, 'rgba(22,13,46,0.97)', 'rgba(255,217,122,0.7)');
    text('THE DAY IS DONE', 640, 240, 44, '#ffd97a', 'center', 900);
    text('Score', 470, 320, 22, '#cbbcf5', 'left', 700);
    text(String(G.score), 810, 320, 36, '#ffffff', 'right', 900);
    text('Fish caught', 470, 378, 22, '#cbbcf5', 'left', 700);
    text(String(G.caught), 810, 378, 36, '#ffffff', 'right', 900);
    text('Best streak', 470, 436, 22, '#cbbcf5', 'left', 700);
    text('x' + G.bestStreak, 810, 436, 36, '#ffffff', 'right', 900);
    text('Coins in purse', 470, 494, 22, '#cbbcf5', 'left', 700);
    text(String(G.coins), 810, 494, 36, '#ffd23f', 'right', 900);
    text('ENTER for a new day · L almanac', 640, 556, 20, '#ffffff', 'center', 700);
  }

  function draw() {
    ctx.save();
    if (G.shake > 0) ctx.translate(rr(-7, 7) * G.shake, rr(-5, 5) * G.shake);
    drawScene();
    drawLineAndLure();
    G.particles.forEach(function (p) {
      ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.restore();
    if (G.mode === 'title') { drawTitle(); return; }
    drawHUD();
    if (G.bannerT > 0 && G.banner) drawBanner();
    if (G.mode === 'caught') drawCatchCard();
    if (G.mode === 'dayover') drawDayOver();
    if (G.overlay === 'log') drawLog();
    if (G.overlay === 'shop') drawShop();
  }

  // ---------- input ----------
  function press() {
    A.unlock();
    if (G.overlay) return;
    if (G.mode === 'title' || G.mode === 'dayover') { startDay(); return; }
    if (G.mode === 'caught') { G.mode = 'idle'; G.lastCatch = null; return; }
    if (G.mode === 'bite') { hook(); return; }
    if (G.mode === 'reeling') { G.reelHeld = true; return; }
    beginCharge();
  }
  function release() {
    if (G.mode === 'charging') releaseCast();
    G.reelHeld = false;
  }
  window.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    var k = e.key.toLowerCase();
    if (k === ' ' || k === 'enter') { e.preventDefault(); press(); }
    else if (k === 'l') { G.overlay = G.overlay === 'log' ? null : 'log'; A.ui(); }
    else if (k === 'b') { G.overlay = G.overlay === 'shop' ? null : 'shop'; A.ui(); }
    else if (k === 'm') { toast(A.toggleMute() ? 'Sound off' : 'Sound on'); }
    else if (k === 'escape') { G.overlay = null; }
    else if (k >= '1' && k <= '4') {
      if (G.overlay === 'shop') buy(Number(k) - 1);
      else if (k <= '3' && (G.mode === 'idle' || G.mode === 'caught')) {
        G.spot = Number(k) - 1; G.mode = 'idle'; G.lastCatch = null;
        toast(spot().name + ' — ' + spot().sub); A.ui();
      }
    }
  });
  window.addEventListener('keyup', function (e) {
    if (e.key === ' ') release();
  });
  cv.addEventListener('mousedown', function (e) {
    A.unlock();
    var rect = cv.getBoundingClientRect();
    var mx = (e.clientX - rect.left) / rect.width * W;
    var my = (e.clientY - rect.top) / rect.height * H;
    if (G.overlay === 'log') { G.overlay = null; return; }
    if (G.overlay === 'shop') {
      for (var i = 0; i < D.SHOP.length; i++) {
        var y = 244 + i * 96;
        if (mx > 338 && mx < 942 && my > y - 40 && my < y + 44) { buy(i); return; }
      }
      G.overlay = null; return;
    }
    press();
  });
  window.addEventListener('mouseup', release);

  // ---------- screenshot poses (deterministic, real game state) ----------
  function pose(n) {
    seed = 987654;
    G.mode = 'idle'; G.overlay = null; G.coins = 286; G.score = 1840;
    G.caught = 7; G.streak = 3; G.bestStreak = 4; G.dayLeft = 152;
    [['wader', 3, 0.52], ['nila', 2, 1.64], ['mas', 1, 3.88], ['baung', 1, 2.1]].forEach(function (r) {
      G.log[r[0]] = { count: r[1], best: r[2] };
    });
    if (n === 1) {           // cover: mid-reel, fish leaping on the line
      G.spot = 0; G.mode = 'reeling'; G.reelHeld = true;
      G.fish = rollFish();
      G.fish.sp = D.FISH[3]; G.fish.weight = 5.42; G.fish.value = 168;
      G.fish.x = 838; G.fish.y = waterY(838) - 66; G.fish.jump = 0.72; G.fish.angle = -0.32;
      G.tension = 0.58; G.distance = 0.52;
      G.hotspot.x = 1064;
      banner('IKAN BESAR!', 'Big fish! Keep the tension green', '#6fc3ff');
      G.bannerT = 1.7;
      ripple(838, waterY(838), 2); ripple(838, waterY(838), 1.2);
      burst(838, waterY(838), 26, '#ffffff');
      burst(838, waterY(838) - 30, 12, '#ffe9b0');
    } else if (n === 2) {    // catch card: record + perfect + rarity rays
      G.spot = 0; G.mode = 'caught'; G.catchT = 1;
      var f = rollFish();
      f.sp = D.FISH[3]; f.weight = 6.84; f.value = 188; f.perfect = true;
      f.perfectBonus = 94; f.earned = 310; f.isNew = false; f.isRecord = true;
      G.lastCatch = f; G.caught = 8; G.streak = 4;
    } else if (n === 3) {    // night spot, rain shower, cast arcing to hotspot
      G.spot = 2; G.mode = 'casting'; G.rain = 18;
      G.lure = { x: 884, y: 238, vx: 420, vy: -60 };
      G.hotspot.x = 1010;
      G.score = 3260; G.caught = 12; G.dayLeft = 96;
      banner('HUJAN!', 'Rain shower — fish are feeding!', '#9fd8ff');
      G.bannerT = 1.7;
    } else if (n === 4) {    // almanac log: what the day was worth
      G.spot = 1; G.mode = 'idle'; G.overlay = 'log';
      G.log.hampala = { count: 2, best: 3.12 };
      G.log.lele = { count: 1, best: 2.44 };
      G.log.koi = { count: 1, best: 2.71 };
      G.score = 4910; G.caught = 11; G.coins = 412;
    }
  }
  var hash = window.location.hash || '';
  var poseMatch = hash.match(/shot([1-4])/);
  if (poseMatch) pose(Number(poseMatch[1]));

  // ---------- loop ----------
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!poseMatch) update(dt);
    else { G.t += dt; }
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.PS_GAME = { state: G, pose: pose, startDay: startDay };
})();
