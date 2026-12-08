(() => {
  'use strict';

  const canvas = document.querySelector('#pitch');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const field = { left: 112, right: 1088, top: 122, bottom: 650, midY: 386 };
  const keys = new Set();
  const rand = (n) => {
    let x = (n ^ 0x9e3779b9) >>> 0;
    return () => {
      x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  };
  const noise = rand(7341);
  const crowd = Array.from({ length: 288 }, (_, i) => {
    const row = Math.floor(i / 48);
    const column = i % 48;
    return {
      x: 22 + column * 24.5 + (row % 2) * 12.25 + (noise() - 0.5) * 2,
      y: 87 + row * 17 + (noise() - 0.5) * 2,
      c: ['#e9bd72', '#92c8b1', '#e38167', '#e8dfc0', '#708f9a', '#d7a46b'][i % 6],
      skin: ['#f0caa0', '#dba77f', '#f1d2b2', '#c88f70'][i % 4],
      hair: ['#26323a', '#523b34', '#76513c', '#d5c39a'][i % 4],
      cheer: noise() > 0.72,
      bob: noise() * Math.PI * 2,
    };
  });

  let mode = 'title';
  let last = 0;
  let elapsed = 0;
  let score = [0, 0];
  let message = '';
  let messageTime = 0;
  let goalPause = 0;
  let possession = 0;
  let shotFlash = 0;
  let selected = 0;
  let mouse = null;
  let players = [];
  let difficulty = 1;
  let stamina = 100;
  let tackleTime = 0;
  let shake = 0;
  let goalTime = 0;
  const confetti = [];
  let audio = null;
  const ball = { x: W / 2, y: field.midY, vx: 0, vy: 0, owner: -1, spin: 0 };
  const team = [
    { name: 'Lanternwick Town', short: 'LANTERNS', color: '#dc654f', light: '#ffb36a', ink: '#512b2d' },
    { name: 'Fog Harbor', short: 'FOG HARBOR', color: '#4c9b9a', light: '#a5dfcb', ink: '#193c47' },
  ];

  function makePlayers() {
    players = [
      { id: 0, side: 0, x: 370, y: 386, homeX: 370, homeY: 386, r: 24, speed: 238, number: '7', cap: 'tuft', name: 'Little Lantern' },
      { id: 1, side: 0, x: 235, y: 265, homeX: 235, homeY: 265, r: 22, speed: 185, number: '4', cap: 'beret', name: 'Chestnut' },
      { id: 2, side: 0, x: 235, y: 506, homeX: 235, homeY: 506, r: 22, speed: 185, number: '9', cap: 'ear', name: 'Sprout' },
      { id: 3, side: 1, x: 830, y: 386, homeX: 830, homeY: 386, r: 24, speed: 184, number: '8', cap: 'fin', name: 'Ripple' },
      { id: 4, side: 1, x: 965, y: 260, homeX: 965, homeY: 260, r: 22, speed: 171, number: '3', cap: 'hood', name: 'Misty' },
      { id: 5, side: 1, x: 965, y: 510, homeX: 965, homeY: 510, r: 22, speed: 171, number: '5', cap: 'hood', name: 'Reef' },
    ];
    selected = 0;
    ball.x = W / 2; ball.y = field.midY; ball.vx = 0; ball.vy = 0; ball.owner = -1;
  }

  function startMatch() {
    mode = 'play'; elapsed = 0; score = [0, 0]; message = 'Kick-off!'; messageTime = 1.2; goalPause = 0;
    possession = 0; shotFlash = 0; stamina = 100; makePlayers(); playWhistle();
  }

  function finishMatch() {
    mode = 'end';
    message = score[0] > score[1] ? 'The lanterns light the pitch!' : score[0] < score[1] ? 'Fog Harbor takes the night.' : 'Tonight, both sides share the light.';
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function nearest(side) {
    return players.filter(p => p.side === side).sort((a, b) => dist(a, ball) - dist(b, ball))[0];
  }

  function movePlayer(p, dx, dy, dt, boost = false) {
    const mag = Math.hypot(dx, dy) || 1;
    const pace = p.speed * (boost ? 1.4 : 1);
    p.x += dx / mag * pace * dt;
    p.y += dy / mag * pace * dt;
    p.x = clamp(p.x, field.left + 22, field.right - 22);
    p.y = clamp(p.y, field.top + 22, field.bottom - 22);
  }

  function audioContext() {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  function tone(freq, duration, type = 'sine', gain = 0.08, endFreq = freq) {
    try { const a = audioContext(); const o = a.createOscillator(); const g = a.createGain(); o.type = type; o.frequency.setValueAtTime(freq, a.currentTime); o.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), a.currentTime + duration); g.gain.setValueAtTime(gain, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + duration); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + duration); } catch {}
  }
  function playWhistle() { tone(2100, 0.22, 'sine', 0.045, 1450); tone(1800, 0.25, 'sine', 0.035, 1200); }
  function cheer() { for (let i=0;i<12;i++) setTimeout(() => tone(180 + Math.random()*440, 0.16, 'triangle', 0.018, 120 + Math.random()*180), i*45); }
  function kick(p, targetX, targetY, power = 620) {
    if (!p) return;
    if (ball.owner !== p.id && dist(p, ball) > 56) return;
    const dx = targetX - p.x;
    const dy = targetY - p.y;
    const mag = Math.hypot(dx, dy) || 1;
    ball.owner = -1;
    ball.x = p.x + dx / mag * 34;
    ball.y = p.y + dy / mag * 34;
    ball.vx = dx / mag * power;
    ball.vy = dy / mag * power;
    possession = 0;
    tone(135, 0.09, 'triangle', 0.12, 55);
    shotFlash = 0.24;
    message = p.side === 0 ? 'What a strike!' : 'The visitors shoot!'; messageTime = 0.55;
  }

  function userKick() {
    const p = players[selected];
    let tx = p.side === 0 ? 1188 : 12;
    let ty = field.midY;
    if (mouse) {
      const r = canvas.getBoundingClientRect();
      tx = (mouse.x - r.left) / r.width * W;
      ty = (mouse.y - r.top) / r.height * H;
      mouse = null;
    } else {
      const dx = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
      const dy = (keys.has('ArrowDown') || keys.has('s') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('w') ? 1 : 0);
      ty = p.y + (dy || (p.y < field.midY ? 0.25 : -0.25)) * 230;
      tx = p.x + (dx || 1) * 360;
      tx = p.side === 0 ? Math.max(tx, p.x + 90) : Math.min(tx, p.x - 90);
    }
    kick(p, tx, ty, 705);
  }

  function passBall() {
    const p = players[selected];
    const mate = players.filter(q => q.side === 0 && q.id !== p.id).sort((a,b) => (dist(a, ball) + (a.x < p.x ? 150 : 0)) - (dist(b, ball) + (b.x < p.x ? 150 : 0)))[0];
    if (mate && (ball.owner === p.id || dist(p, ball) < 56)) kick(p, mate.x + 20, mate.y, 500);
  }
  function tackle() {
    const p = players[selected]; tackleTime = 0.38;
    const foe = players.filter(q => q.side === 1).sort((a,b) => dist(a,p)-dist(b,p))[0];
    if (foe && dist(p, foe) < 82) { if (ball.owner === foe.id || dist(ball, foe) < 34) { ball.owner = p.id; possession = 0; message = 'Clean tackle!'; messageTime = 0.8; tone(95,0.18,'sawtooth',0.08,48); } }
  }
  function update(dt) {
    if (mode !== 'play') return;
    shake = Math.max(0, shake-dt*22); goalTime = Math.max(0, goalTime-dt); tackleTime = Math.max(0,tackleTime-dt);
    for (let i=confetti.length-1;i>=0;i--) { const c=confetti[i]; c.x+=c.vx*dt; c.y+=c.vy*dt; c.vy+=210*dt; c.life-=dt; if(c.life<=0) confetti.splice(i,1); }
    if (goalPause > 0) {
      goalPause -= dt;
      if (goalPause <= 0) {
        if (elapsed >= 45) finishMatch();
        else {
          const x = W / 2; const y = field.midY;
          ball.x = x; ball.y = y; ball.vx = 0; ball.vy = 0; ball.owner = -1;
          players.forEach(p => { p.x = p.homeX; p.y = p.homeY; });
        }
      }
      return;
    }
    elapsed += dt;
    if (elapsed >= 45) { elapsed = 45; finishMatch(); return; }
    if (messageTime > 0) messageTime -= dt;
    if (shotFlash > 0) shotFlash -= dt;

    const p = players[selected];
    const ix = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
    const iy = (keys.has('ArrowDown') || keys.has('s') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('w') ? 1 : 0);
    const sprinting = keys.has('Shift') && stamina > 0 && (ix || iy);
    if (sprinting) stamina = Math.max(0, stamina-dt*30); else stamina = Math.min(100,stamina+dt*17);
    if (ix || iy) movePlayer(p, ix, iy, dt, sprinting);

    // Computer teammates press toward the loose ball, while the deepest player guards its own net.
    for (const mate of players.filter(q => q.side === 0 && q.id !== selected)) {
      const assigned = ball.owner !== mate.id && dist(mate, ball) < 270;
      const tx = assigned ? ball.x - 64 : mate.homeX + (ball.x - W / 2) * 0.13;
      const ty = assigned ? ball.y : mate.homeY + (ball.y - field.midY) * 0.12;
      movePlayer(mate, tx - mate.x, ty - mate.y, dt);
    }

    for (const foe of players.filter(q => q.side === 1)) {
      const chase = foe.id === nearest(1).id || (ball.owner >= 0 && players[ball.owner].side === 0 && dist(foe, ball) < 230);
      const tx = chase ? ball.x + 28 : foe.homeX + (ball.x - W / 2) * 0.10;
      const ty = chase ? ball.y : foe.homeY + (ball.y - field.midY) * 0.12;
      const skill = [0.77, 1, 1.19][difficulty];
      movePlayer(foe, tx - foe.x, ty - foe.y, dt, false);
      foe.speed = (foe.id === 3 ? 184 : 171) * skill;
    }

    // A player gathers the ball at close range. The opposing team may steal or clear it.
    if (ball.owner < 0 && Math.hypot(ball.vx, ball.vy) < 265) {
      const toucher = players.find(q => dist(q, ball) < q.r + 9);
      if (toucher) { ball.owner = toucher.id; possession = 0; }
    }
    if (ball.owner >= 0) {
      const carrier = players[ball.owner];
      possession += dt;
      const facing = carrier.side === 0 ? 1 : -1;
      ball.x = carrier.x + facing * 27;
      ball.y = carrier.y + 12;
      if (carrier.side === 1 && (possession > 1.35 || carrier.x < 610)) {
        kick(carrier, 16, field.midY + (noise() - 0.5) * 92, 515);
      }
      for (const tackler of players.filter(q => q.side !== carrier.side)) {
        if (dist(tackler, carrier) < 31 && Math.random() < dt * 1.4) {
          ball.owner = tackler.id; possession = 0;
          if (tackler.side === 1) message = 'Possession changes!';
          messageTime = 0.5;
          break;
        }
      }
    } else {
      ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      const drag = Math.pow(0.985, dt * 60);
      ball.vx *= drag; ball.vy *= drag;
      if (ball.y < field.top + 12 || ball.y > field.bottom - 12) ball.vy *= -0.72;
      ball.y = clamp(ball.y, field.top + 10, field.bottom - 10);
      if (ball.x > field.right - 12 && (ball.y < 304 || ball.y > 468)) ball.vx *= -0.68;
      if (ball.x < field.left + 12 && (ball.y < 304 || ball.y > 468)) ball.vx *= -0.68;
    }
    ball.spin += dt * 8;
    if (tackleTime > 0 && ball.owner >= 0 && players[ball.owner].side === 1) { const tackler=players[selected]; if(dist(tackler,players[ball.owner])<42){ball.owner=selected;possession=0;} }
    if (ball.x > 1120 && ball.y > 305 && ball.y < 467) { score[0]++; goal('Lanternwick Town scores!'); }
    if (ball.x < 80 && ball.y > 305 && ball.y < 467) { score[1]++; goal('Fog Harbor scores!'); }
  }

  function goal(text) {
    message = text; messageTime = 1.55; goalPause = 1.65; goalTime = 1.65; shake = 12; playWhistle(); cheer();
    for(let i=0;i<100;i++) confetti.push({x:600,y:260,vx:(Math.random()-.5)*650,vy:-80-Math.random()*380,life:1.3+Math.random()*1.8,color:['#ffcf79','#f3e4c1','#dc654f','#a5dfcb'][i%4],r:3+Math.random()*5});
    ball.owner = -1; ball.vx = 0; ball.vy = 0;
  }

  function sketchLine(points, color, width = 2, wobble = 1.1) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((p, i) => {
      const ox = i && wobble ? Math.sin(i * 7.7 + points.length) * wobble : 0;
      const oy = i && wobble ? Math.cos(i * 5.3 + points.length) * wobble : 0;
      if (i === 0) ctx.moveTo(p[0] + ox, p[1] + oy); else ctx.lineTo(p[0] + ox, p[1] + oy);
    });
    ctx.stroke();
  }

  function drawBackground(t) {
    const sky = ctx.createLinearGradient(0, 0, 0, 220);
    sky.addColorStop(0, '#18333c'); sky.addColorStop(1, '#35565a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // Hill silhouettes and a row of hand-inked lanterns frame the town ground.
    ctx.fillStyle = '#263f42';
    ctx.beginPath(); ctx.moveTo(0, 191); ctx.quadraticCurveTo(150, 117, 298, 190); ctx.quadraticCurveTo(456, 96, 620, 188); ctx.quadraticCurveTo(778, 113, 937, 189); ctx.quadraticCurveTo(1080, 125, 1200, 190); ctx.lineTo(1200, 228); ctx.lineTo(0, 228); ctx.fill();
    const stand = ctx.createLinearGradient(0, 66, 0, 207);
    stand.addColorStop(0, '#344e52'); stand.addColorStop(0.55, '#263f45'); stand.addColorStop(1, '#172f36');
    ctx.fillStyle = stand; ctx.fillRect(0, 66, W, 142);
    ctx.fillStyle = '#20383e'; ctx.fillRect(0, 72, W, 16);
    for (let section = 0; section < 8; section++) {
      const x = section * 150;
      ctx.fillStyle = section % 2 ? '#ffffff08' : '#071a2010';
      ctx.fillRect(x, 88, 150, 101);
      ctx.strokeStyle = '#d5b47736'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 4, 91); ctx.lineTo(x + 4, 190); ctx.stroke();
    }
    for (let row = 0; row < 6; row++) {
      const y = 98 + row * 17;
      ctx.fillStyle = row % 2 ? '#112b32' : '#40575a';
      ctx.fillRect(0, y + 8, W, 3);
      ctx.strokeStyle = '#d5b47732'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y + 11); ctx.lineTo(W, y + 11); ctx.stroke();
    }
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const [x, edge] of [[105, 1], [1095, -1]]) {
      const beam = ctx.createLinearGradient(x, 78, x + edge * 250, 218);
      beam.addColorStop(0, '#ffe2a51f'); beam.addColorStop(1, '#ffe2a500');
      ctx.fillStyle = beam; ctx.beginPath();
      ctx.moveTo(x - 12, 82); ctx.lineTo(x + 12, 82);
      ctx.lineTo(x + edge * 300, 218); ctx.lineTo(x - edge * 150, 218); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    for (const c of crowd) {
      const scale = c.cheer ? 1.1 : 1;
      ctx.fillStyle = c.c;
      const bob = Math.sin(t * 2.2 + c.bob) * 1.1;
      if (c.cheer) {
        ctx.strokeStyle = c.skin; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(c.x - 3, c.y + bob + 4); ctx.lineTo(c.x - 6, c.y + bob - 3); ctx.moveTo(c.x + 3, c.y + bob + 4); ctx.lineTo(c.x + 6, c.y + bob - 3); ctx.stroke();
      }
      ctx.beginPath(); ctx.roundRect(c.x - 4.5 * scale, c.y + bob + 3, 9 * scale, 7, 2.8); ctx.fill();
      ctx.fillStyle = c.skin; ctx.beginPath(); ctx.arc(c.x, c.y + bob, 3.2 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c.hair; ctx.beginPath(); ctx.ellipse(c.x, c.y + bob - 1.8 * scale, 3.5 * scale, 2.1 * scale, 0, Math.PI, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 9; i++) {
      const x = 80 + i * 130;
      ctx.strokeStyle = '#d5a964'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, 42); ctx.lineTo(x, 71); ctx.stroke();
      ctx.fillStyle = '#ffd58a'; ctx.shadowColor = '#ffd58a'; ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.ellipse(x, 76, 6, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    }
    ctx.fillStyle = '#172e34'; ctx.fillRect(0, 190, W, 19);
    ctx.fillStyle = '#dbad69'; ctx.fillRect(0, 190, W, 2);
    ctx.fillStyle = '#81928a'; ctx.globalAlpha = 0.6; ctx.fillRect(0, 204, W, 4); ctx.globalAlpha = 1;
    sketchLine([[0, 198], [178, 199], [367, 197], [575, 201], [808, 198], [1005, 200], [1200, 197]], '#dbad69', 2, 1.8);
    // Paper grain: deterministic flecks, so every frame and screenshot stays composed.
    for (let i = 0; i < 620; i++) {
      const x = (i * 137.31) % W; const y = (i * 79.17) % H;
      ctx.fillStyle = i % 2 ? '#fff2d3' : '#071b21'; ctx.globalAlpha = 0.035;
      ctx.fillRect(x, y, i % 5 ? 1 : 2, 1);
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    const g = ctx.createLinearGradient(0, 220, 0, 680);
    g.addColorStop(0, '#4b875e'); g.addColorStop(1, '#285642');
    ctx.fillStyle = g; ctx.fillRect(0, 220, W, 500);
    ctx.fillStyle = '#dfba78'; ctx.globalAlpha = 0.055;
    for (let i = 0; i < 20; i++) ctx.fillRect(112 + i * 49, 224, 25, 450);
    ctx.globalAlpha = 1;
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (const [x, color] of [[245, '#ffdaa72b'], [955, '#b9e9d629']]) {
      const beam = ctx.createRadialGradient(x, 222, 8, x, 412, 440);
      beam.addColorStop(0, color); beam.addColorStop(1, '#ffffff00');
      ctx.fillStyle = beam; ctx.fillRect(112, 220, 976, 440);
    }
    ctx.restore();
    // Goal nets sit behind the touch lines.
    for (const x of [37, 1085]) {
      ctx.fillStyle = '#b9c6aa'; ctx.globalAlpha = 0.18; ctx.fillRect(x, 305, 78, 162); ctx.globalAlpha = 1;
      for (let y = 310; y < 466; y += 15) sketchLine([[x, y], [x + 76, y + 1]], '#d8d4b7', 1, 0.4);
      for (let xx = x; xx < x + 78; xx += 15) sketchLine([[xx, 306], [xx + 1, 466]], '#d8d4b7', 1, 0.4);
    }
    const chalk = '#f5e8bf';
    sketchLine([[112, 122], [1088, 122], [1088, 650], [112, 650], [112, 122]], chalk, 4, 1.8);
    sketchLine([[600, 125], [599, 651]], chalk, 3, 1.6);
    ctx.beginPath(); ctx.ellipse(600, 386, 98, 74, 0, 0, Math.PI * 2); ctx.strokeStyle = chalk; ctx.lineWidth = 3; ctx.stroke();
    for (const [x, dir] of [[112, 1], [1088, -1]]) {
      ctx.beginPath(); ctx.rect(x, 274, dir * 142, 224); ctx.strokeStyle = chalk; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.rect(x, 322, dir * 66, 128); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + dir * 86, 386, 3, 0, Math.PI * 2); ctx.fillStyle = chalk; ctx.fill();
    }
    // Scuffed patches and tiny blades add the illustrated, printed-paper surface.
    for (let i = 0; i < 280; i++) {
      const x = 130 + ((i * 73) % 940); const y = 135 + ((i * 97) % 500);
      ctx.strokeStyle = i % 3 ? '#b5cf8c' : '#153f3c'; ctx.globalAlpha = 0.22;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (i % 2 ? 3 : -2), y - 5); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const lamp=ctx.createRadialGradient(600,225,25,600,390,520); lamp.addColorStop(0,'#fff2c018'); lamp.addColorStop(1,'#fff2c000'); ctx.fillStyle=lamp; ctx.fillRect(112,220,976,440);
  }

  function drawGoalGlow() {
    for (const x of [22, 1178]) {
      const glow = ctx.createRadialGradient(x, 385, 5, x, 385, 105);
      glow.addColorStop(0, '#ffd68444'); glow.addColorStop(1, '#ffd68400');
      ctx.fillStyle = glow; ctx.fillRect(x - 105, 275, 210, 220);
    }
  }

  function strokeLimb(start, control, end, color, width, outline) {
    ctx.beginPath(); ctx.moveTo(start[0], start[1]); ctx.quadraticCurveTo(control[0], control[1], end[0], end[1]);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = outline; ctx.lineWidth = width + 2.2; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }

  function drawPlayer(p, t) {
    const side = team[p.side];
    const scale = p.r / 22;
    const phase = t * 9 + p.id * 1.7;
    const gait = Math.sin(phase);
    const bob = Math.abs(Math.sin(phase * 2)) * 0.9;
    ctx.save(); ctx.translate(p.x, p.y + bob * scale); ctx.scale(scale, scale);
    const shadow = ctx.createRadialGradient(2, 28, 2, 2, 28, 18);
    shadow.addColorStop(0, '#081b2390'); shadow.addColorStop(1, '#081b2300');
    ctx.fillStyle = shadow; ctx.beginPath(); ctx.ellipse(2, 28, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
    if (p.side === 0 && p.id === selected && mode === 'play') {
      ctx.strokeStyle = '#ffe09a'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.ellipse(0, -1, 19, 35, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffe09a'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText('YOU', 0, -40);
    }

    const drawLeg = (sign, offset) => {
      const swing = Math.sin(phase + offset);
      const lift = Math.max(0, Math.cos(phase + offset)) * 2.8;
      const hip = [sign * 4, 9];
      const knee = [sign * 5 + swing * 2.2, 18 - lift * 0.35];
      const ankle = [sign * 6 + swing * 4.2, 27 - lift];
      strokeLimb(hip, [sign * 4 + swing * 1.5, 14], knee, '#dca77f', 5.5, side.ink);
      strokeLimb([knee[0], knee[1] - 1], [knee[0] + swing, 23], ankle, '#eee7d4', 6.2, side.ink);
      ctx.strokeStyle = side.light; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(knee[0] - 2, knee[1] + 2); ctx.lineTo(knee[0] + 2, knee[1] + 2); ctx.stroke();
      ctx.save(); ctx.translate(ankle[0] + swing * 0.7, ankle[1] + 2); ctx.rotate(swing * 0.13);
      ctx.fillStyle = '#17272b'; ctx.strokeStyle = side.ink; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(0, 0, 6.1, 3.7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = side.light; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-3, -0.5); ctx.lineTo(3, -0.5); ctx.stroke();
      ctx.restore();
    };
    drawLeg(-1, Math.PI); drawLeg(1, 0);

    const armSwing = gait * 3.2;
    strokeLimb([-8, -12], [-12, -7 - armSwing], [-13, -1 - armSwing], side.color, 5.8, side.ink);
    strokeLimb([-13, -1 - armSwing], [-14, 2 - armSwing], [-12, 4 - armSwing], '#dca77f', 4, side.ink);
    strokeLimb([8, -12], [12, -7 + armSwing], [13, -1 + armSwing], side.color, 5.8, side.ink);
    strokeLimb([13, -1 + armSwing], [14, 2 + armSwing], [12, 4 + armSwing], '#dca77f', 4, side.ink);

    ctx.fillStyle = '#dca77f'; ctx.strokeStyle = side.ink; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(-2.8, -19, 5.6, 8, 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, -15); ctx.quadraticCurveTo(-14, -17, -17, -10); ctx.lineTo(-14, 5);
    ctx.quadraticCurveTo(-12, 8, -9, 5); ctx.lineTo(-8, -7); ctx.quadraticCurveTo(-6, -12, -4, -13);
    ctx.quadraticCurveTo(0, -15, 4, -13); ctx.quadraticCurveTo(7, -12, 8, -7); ctx.lineTo(9, 5);
    ctx.quadraticCurveTo(12, 8, 14, 5); ctx.lineTo(17, -10); ctx.quadraticCurveTo(14, -17, 10, -15);
    ctx.lineTo(7, -13); ctx.quadraticCurveTo(0, -16, -7, -13); ctx.closePath();
    const jersey = ctx.createLinearGradient(-12, -13, 12, 7);
    jersey.addColorStop(0, side.light); jersey.addColorStop(0.48, side.color); jersey.addColorStop(1, side.ink);
    ctx.fillStyle = jersey; ctx.strokeStyle = side.ink; ctx.lineWidth = 1.8; ctx.fill(); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.moveTo(-8, -13); ctx.quadraticCurveTo(0, -16, 8, -13); ctx.lineTo(9, 5); ctx.quadraticCurveTo(0, 9, -9, 5); ctx.closePath(); ctx.clip();
    ctx.fillStyle = '#fff7df24'; ctx.fillRect(-2, -16, 4, 26);
    ctx.strokeStyle = '#fff4d782'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(-4, -8); ctx.moveTo(8, -10); ctx.lineTo(4, -8); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = side.light; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-2.5, -13); ctx.lineTo(0, -10); ctx.lineTo(2.5, -13); ctx.stroke();
    ctx.fillStyle = '#fff3d8'; ctx.textAlign = 'center'; ctx.font = 'bold 9px Georgia'; ctx.fillText(p.number, 0, 2);

    ctx.fillStyle = side.ink; ctx.strokeStyle = '#17272b'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-9, 4); ctx.lineTo(9, 4); ctx.lineTo(10, 13); ctx.lineTo(2, 16); ctx.lineTo(0, 13); ctx.lineTo(-2, 16); ctx.lineTo(-10, 13); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = side.light; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-8, 5); ctx.lineTo(8, 5); ctx.moveTo(0, 6); ctx.lineTo(0, 13); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, 13); ctx.lineTo(-3, 14); ctx.moveTo(3, 14); ctx.lineTo(8, 13); ctx.stroke();

    // Proportioned kit layers and animated limbs keep each player readable.
    // Distinct hair, calm faces and kit seams keep the human silhouettes easy to read.
    ctx.fillStyle = '#dca77f'; ctx.strokeStyle = side.ink; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.ellipse(-8, -24, 2.2, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(8, -24, 2.2, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const hair = ['#49372f', '#553f36', '#342f35', '#68503e', '#3d3934', '#55453a'][p.id % 6];
    ctx.fillStyle = hair; ctx.strokeStyle = side.ink; ctx.lineWidth = 1.3;
    if (p.cap === 'hood') {
      ctx.beginPath(); ctx.roundRect(-10, -36, 20, 23, 9); ctx.fillStyle = side.light; ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(0, -25, 9.2, 11.1, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#edbd91'; ctx.strokeStyle = side.ink; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(0, -25, 7.4, 9.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#242a2d';
    ctx.beginPath(); ctx.ellipse(-2.7, -26.2, 1.05, 1.35, 0, 0, Math.PI * 2); ctx.ellipse(2.7, -26.2, 1.05, 1.35, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#9b5448'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-2.2, -21.8); ctx.quadraticCurveTo(0, -20.2, 2.2, -21.8); ctx.stroke();
    ctx.fillStyle = hair; ctx.beginPath();
    if (p.cap === 'beret') {
      ctx.ellipse(0, -33, 9, 3.2, -0.12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f0c17a'; ctx.fillRect(-1, -36, 2, 1.4);
    } else if (p.cap === 'ear') {
      ctx.moveTo(-7, -29); ctx.quadraticCurveTo(-5, -36, 1, -34); ctx.quadraticCurveTo(7, -35, 8, -29); ctx.lineTo(6, -31); ctx.quadraticCurveTo(1, -28, -3, -31); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-8, -20, 2.1, 6, -0.12, 0, Math.PI * 2); ctx.ellipse(8, -20, 2.1, 6, 0.12, 0, Math.PI * 2); ctx.fill();
    } else if (p.cap === 'fin') {
      ctx.moveTo(-8, -28); ctx.quadraticCurveTo(-5, -37, 2, -34); ctx.quadraticCurveTo(7, -36, 8, -28); ctx.lineTo(3, -30); ctx.quadraticCurveTo(-2, -28, -8, -28); ctx.closePath(); ctx.fill();
      ctx.fillStyle = side.light; ctx.beginPath(); ctx.moveTo(-3, -35); ctx.quadraticCurveTo(1, -38, 4, -34); ctx.fill();
    } else {
      ctx.moveTo(-8, -27); ctx.quadraticCurveTo(-7, -36, 0, -35); ctx.quadraticCurveTo(7, -36, 8, -27); ctx.lineTo(4, -30); ctx.quadraticCurveTo(0, -28, -4, -30); ctx.closePath(); ctx.fill();
      if (p.cap === 'tuft') { ctx.beginPath(); ctx.moveTo(-2, -34); ctx.quadraticCurveTo(1, -39, 4, -35); ctx.fill(); }
    }
    ctx.restore();
  }

  function drawBall(t) {
    ctx.fillStyle = '#102d29aa'; ctx.beginPath(); ctx.ellipse(ball.x + 3, ball.y + 11, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff5db'; ctx.strokeStyle = '#392f35'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ball.x, ball.y, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.translate(ball.x, ball.y); ctx.rotate(ball.spin);
    ctx.fillStyle = '#39323a';
    for (const a of [0.1, 2.2, 4.3]) { ctx.beginPath(); ctx.arc(Math.cos(a) * 5, Math.sin(a) * 5, 2.8, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    if (shotFlash > 0) {
      ctx.strokeStyle = '#fff2c9aa'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ball.x, ball.y, 18 + (0.24 - shotFlash) * 70, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function drawHud() {
    ctx.fillStyle = '#10272d'; ctx.fillRect(0, 0, W, 105);
    sketchLine([[0, 105], [178, 103], [420, 106], [635, 104], [900, 106], [1200, 103]], '#d6a75e', 3, 1);
    ctx.fillStyle = '#f5d38e'; ctx.textAlign = 'left'; ctx.font = 'bold 16px Georgia'; ctx.fillText('Night Lantern FC', 34, 35);
    ctx.fillStyle = '#b9d1bd'; ctx.font = '12px system-ui'; ctx.fillText('LANTERN LEAGUE · TOWN NIGHT MATCH', 35, 57);
    ctx.textAlign = 'center'; ctx.fillStyle = team[0].light; ctx.font = 'bold 15px system-ui'; ctx.fillText(team[0].short, 468, 38);
    ctx.fillStyle = '#fff2d3'; ctx.font = 'bold 34px Georgia'; ctx.fillText(`${score[0]}  :  ${score[1]}`, 600, 72);
    ctx.fillStyle = team[1].light; ctx.font = 'bold 15px system-ui'; ctx.fillText(team[1].short, 732, 38);
    const remain = Math.max(0, 45 - Math.floor(elapsed));
    ctx.fillStyle = '#f8e6bf'; ctx.font = 'bold 17px ui-monospace, monospace'; ctx.fillText(`${String(Math.floor(remain / 60)).padStart(2, '0')}:${String(remain % 60).padStart(2, '0')}`, 600, 95);
    ctx.textAlign = 'right'; ctx.fillStyle = '#dbc69f'; ctx.font = '12px system-ui'; ctx.fillText(`AI ${['EASY','NORMAL','HARD'][difficulty]} · NIGHT BREEZE · LAMPS ON`, 1162, 43);
    ctx.textAlign='left'; ctx.fillStyle='#172f32aa'; ctx.fillRect(430,674,340,25); ctx.fillStyle='#f4e8c8'; ctx.font='12px system-ui'; ctx.fillText('SPRINT',430,692); ctx.fillStyle='#40524a'; ctx.fillRect(474,680,250,12); ctx.fillStyle=stamina>30?'#f5c86c':'#dc654f'; ctx.fillRect(474,680,250*stamina/100,12);
    ctx.textAlign='right'; ctx.fillStyle='#fff2d3'; ctx.font='12px system-ui'; ctx.fillText('F PASS   Q TACKLE   SHIFT SPRINT',1150,692);
  }

  function drawOverlay() {
    ctx.fillStyle = '#081b2082'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(600, 350); ctx.rotate(-0.012);
    ctx.fillStyle = '#f3e4c1'; ctx.strokeStyle = '#d2a15e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-300, -222, 600, 448, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1b3940'; ctx.textAlign = 'center';
    ctx.font = 'bold 47px Georgia, serif'; ctx.fillText(mode === 'title' ? 'Night Lantern FC' : 'FULL TIME', 0, -144);
    ctx.fillStyle = '#b15e48'; ctx.font = 'bold 15px system-ui'; ctx.fillText(mode === 'title' ? 'LANTERN LEAGUE · UNDER THE OLD LIGHTS' : 'FULL TIME · THE LAMPS STILL GLOW', 0, -111);
    ctx.strokeStyle = '#cda96c'; ctx.lineWidth = 1; sketchLine([[-206, -91], [211, -90]], '#cda96c', 1.5, 0.5);
    if (mode === 'title') {
      ctx.fillStyle = '#36574e'; ctx.font = 'italic 18px Georgia'; ctx.fillText("The town's night watch has one more match to play.", 0, -49);
      ctx.textAlign = 'left'; ctx.fillStyle = '#263d3d'; ctx.font = '15px system-ui';
      ctx.fillText('WASD / Arrows: Move Little Lantern', -218, -2);
      ctx.fillText('Space / Click: Shoot　·　F: Pass', -218, 26);
      ctx.fillText('Q: Tackle　·　Shift: Sprint　·　E: Switch', -218, 54);
      ctx.fillStyle='#263d3d'; ctx.font='bold 14px system-ui'; ctx.fillText(`AI Difficulty: ${['EASY','NORMAL','HARD'][difficulty]}　(1 / 2 / 3 to change)`, -218, 87);
      ctx.fillStyle = '#7a6a50'; ctx.font = '13px system-ui'; ctx.fillText('Defend the right goal. The score decides it after 45 seconds.', -218, 114);
      ctx.fillStyle = '#c25f47'; ctx.beginPath(); ctx.roundRect(-118, 137, 236, 54, 27); ctx.fill();
      ctx.fillStyle = '#fff2d3'; ctx.textAlign = 'center'; ctx.font = 'bold 17px system-ui'; ctx.fillText('LIGHTS ON · KICK OFF', 0, 171);
      ctx.fillStyle = '#6d7c6c'; ctx.font = '12px system-ui'; ctx.fillText('Press Enter or click to start', 0, 214);
    } else {
      ctx.fillStyle = '#263d3d'; ctx.font = 'bold 51px Georgia'; ctx.fillText(`${score[0]}  :  ${score[1]}`, 0, -24);
      ctx.fillStyle = '#6d5740'; ctx.font = '16px system-ui'; ctx.fillText(message, 0, 16);
      ctx.fillStyle = '#36574e'; ctx.font = '14px system-ui'; ctx.fillText("The story continues under tomorrow's lights.", 0, 70);
      ctx.fillStyle='#a45b45'; ctx.font='bold 14px system-ui'; ctx.fillText(`Final difficulty: ${['EASY','NORMAL','HARD'][difficulty]}`,0,96);
      ctx.fillStyle = '#c25f47'; ctx.beginPath(); ctx.roundRect(-118, 116, 236, 54, 27); ctx.fill();
      ctx.fillStyle = '#fff2d3'; ctx.font = 'bold 17px system-ui'; ctx.fillText('PLAY AGAIN', 0, 151);
      ctx.fillStyle = '#7a6a50'; ctx.font = '12px system-ui'; ctx.fillText('Enter / Click to play again', 0, 192);
    }
    ctx.restore();
  }

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    ctx.save(); if(shake>0) ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);
    drawBackground(t); drawPitch(); drawGoalGlow(); drawHud();
    if (players.length) players.slice().sort((a, b) => a.y - b.y).forEach(p => drawPlayer(p, t));
    drawBall(t);
    if (messageTime > 0 && mode === 'play' && !goalPause) {
      ctx.fillStyle = '#fff0c9'; ctx.strokeStyle = '#243d38'; ctx.lineWidth = 5; ctx.textAlign = 'center'; ctx.font = 'bold 27px Georgia';
      ctx.strokeText(message, 600, 151); ctx.fillText(message, 600, 151);
    }
    for(const c of confetti){ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.x*0.03);ctx.fillStyle=c.color;ctx.globalAlpha=Math.min(1,c.life);ctx.fillRect(-c.r/2,-c.r,c.r,c.r*1.8);ctx.restore();}
    if(goalTime>0){ctx.save();ctx.textAlign='center';ctx.font='italic 900 108px Georgia';ctx.lineWidth=10;ctx.strokeStyle='#302c25';ctx.fillStyle='#ffd77d';ctx.strokeText('GOAL!',600,328);ctx.fillText('GOAL!',600,328);ctx.restore();}
    if (mode === 'title' || mode === 'end') drawOverlay();
    ctx.restore();
  }

  function frame(now) {
    const dt = Math.min(0.034, (now - last) / 1000 || 0);
    last = now;
    update(dt); draw(now / 1000);
    requestAnimationFrame(frame);
  }

  function handleStart() { if (mode === 'title' || mode === 'end') startMatch(); }
  canvas.addEventListener('click', (event) => {
    if (mode !== 'play') { handleStart(); return; }
    mouse = { x: event.clientX, y: event.clientY };
    userKick();
  });
  window.addEventListener('keydown', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (mode !== 'play' && (event.key === 'Enter' || event.key === ' ')) { handleStart(); return; }
    if (key === 'e' && mode === 'play') { selected = selected === 0 ? 1 : 0; return; }
    if (key === '1' || key === '2' || key === '3') { difficulty=Number(key)-1; return; }
    if (key === 'f' && mode === 'play') { passBall(); return; }
    if (key === 'q' && mode === 'play') { tackle(); return; }
    if (event.key === ' ' && mode === 'play' && !event.repeat) userKick();
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
  window.addEventListener('blur', () => keys.clear());
  makePlayers();
  window.__lanternLeague = { startMatch, finishMatch, passBall, tackle, setDifficulty: n => difficulty=clamp(n,0,2), scoreGoal: () => {score[0]++;goal('Lanternwick Town scores!');}, state: () => ({ mode, score: [...score], elapsed, difficulty, stamina, players: players.map(p => ({ ...p })), ball: { ...ball } }) };
  requestAnimationFrame(frame);
})();
