const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const coinImage = new Image();
coinImage.src = "assets/logo.png";
const faceImage = new Image();
faceImage.src = "assets/face.png";

const ui = {
  home: document.getElementById("home"),
  pausePanel: document.getElementById("pausePanel"),
  start: document.getElementById("startBtn"),
  pause: document.getElementById("pauseBtn"),
  resume: document.getElementById("resumeBtn"),
  restartPause: document.getElementById("restartPauseBtn"),
  jumpTouch: document.getElementById("jumpTouch"),
  slideTouch: document.getElementById("slideTouch"),
  score: document.getElementById("score"),
  coins: document.getElementById("coins"),
  best: document.getElementById("best"),
  hearts: document.getElementById("hearts")
};

const state = {
  mode: "home",
  width: 1280,
  height: 720,
  scale: 1,
  dpr: 1,
  groundY: 560,
  time: 0,
  last: 0,
  speed: 430,
  score: 0,
  coins: 0,
  lives: 3,
  best: Number(localStorage.getItem("runnerBest") || 0),
  spawnObstacle: 0,
  spawnCoin: 0,
  invincible: 0,
  particles: [],
  obstacles: [],
  coinsList: [],
  camera: 0,
  audio: null,
  musicTimer: null,
  musicStep: 0
};

const player = {
  x: 210,
  y: 0,
  w: 70,
  h: 150,
  vy: 0,
  jumps: 0,
  sliding: 0,
  hurt: 0,
  dead: 0
};

function resize() {
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.floor(rect.width * state.dpr);
  canvas.height = Math.floor(rect.height * state.dpr);
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  state.width = rect.width;
  state.height = rect.height;
  state.scale = Math.min(state.width / 1280, state.height / 720);
  state.groundY = state.height - Math.max(96, state.height * 0.2);
  player.x = Math.max(92, state.width * 0.18);
}

function resetGame() {
  state.mode = "playing";
  state.time = 0;
  state.last = performance.now();
  state.speed = 430;
  state.score = 0;
  state.coins = 0;
  state.lives = 3;
  state.spawnObstacle = 0.9;
  state.spawnCoin = 0.65;
  state.invincible = 0;
  state.particles = [];
  state.obstacles = [];
  state.coinsList = [];
  state.camera = 0;
  player.y = state.groundY - player.h;
  player.vy = 0;
  player.jumps = 0;
  player.sliding = 0;
  player.hurt = 0;
  player.dead = 0;
  ui.home.classList.add("hidden");
  ui.pausePanel.classList.add("hidden");
  updateHud();
  ensureAudio();
  startMusic();
  beep(220, 0.06, "triangle", 0.035);
}

function finishGame() {
  if (state.mode === "home") return;
  state.mode = "home";
  stopMusic();
  if (state.score > state.best) {
    state.best = Math.floor(state.score);
    localStorage.setItem("runnerBest", String(state.best));
  }
  ui.home.classList.remove("hidden");
  ui.pausePanel.classList.add("hidden");
  updateHud();
}

function ensureAudio() {
  if (!state.audio) {
    state.audio = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (state.audio.state === "suspended") state.audio.resume();
}

function beep(freq, duration, type = "sine", volume = 0.04) {
  if (!state.audio) return;
  const now = state.audio.currentTime;
  const osc = state.audio.createOscillator();
  const gain = state.audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(state.audio.destination);
  osc.start(now);
  osc.stop(now + duration);
}

function startMusic() {
  if (!state.audio || state.musicTimer) return;
  const melody = [262, 330, 392, 330, 294, 370, 440, 370];
  state.musicStep = 0;
  state.musicTimer = window.setInterval(() => {
    if (state.mode !== "playing") return;
    const note = melody[state.musicStep % melody.length];
    const bass = state.musicStep % 2 === 0 ? 131 : 147;
    beep(note, 0.12, "triangle", 0.018);
    beep(bass, 0.16, "sine", 0.012);
    state.musicStep += 1;
  }, 260);
}

function stopMusic() {
  if (!state.musicTimer) return;
  window.clearInterval(state.musicTimer);
  state.musicTimer = null;
}

function playHitSound() {
  beep(130, 0.08, "sawtooth", 0.06);
  setTimeout(() => beep(82, 0.12, "square", 0.045), 55);
}

function playGameOverSound() {
  stopMusic();
  beep(220, 0.12, "triangle", 0.055);
  setTimeout(() => beep(165, 0.14, "triangle", 0.05), 130);
  setTimeout(() => beep(98, 0.28, "sawtooth", 0.045), 290);
}

function jump() {
  if (state.mode !== "playing") return;
  ensureAudio();
  if (player.jumps < 2) {
    player.vy = player.jumps === 0 ? -760 : -650;
    player.jumps += 1;
    player.sliding = 0;
    burst(player.x + player.w * 0.35, player.y + player.h, "#ffffff", 5);
    beep(player.jumps === 1 ? 360 : 520, 0.08, "square", 0.035);
  }
}

function slide() {
  if (state.mode !== "playing") return;
  if (player.jumps === 0) {
    player.sliding = 0.58;
    beep(150, 0.06, "sawtooth", 0.025);
  }
}

function pauseGame() {
  if (state.mode !== "playing") return;
  state.mode = "paused";
  stopMusic();
  ui.pausePanel.classList.remove("hidden");
}

function resumeGame() {
  if (state.mode !== "paused") return;
  state.mode = "playing";
  state.last = performance.now();
  ensureAudio();
  startMusic();
  ui.pausePanel.classList.add("hidden");
}

function spawnObstacle() {
  const r = Math.random();
  const kind =
    r < 0.16 ? "rock" :
    r < 0.32 ? "crate" :
    r < 0.48 ? "spikes" :
    r < 0.64 ? "barrier" :
    r < 0.8 ? "log" :
    "cone";
  const base = {
    rock: { w: 82, h: 60 },
    crate: { w: 78, h: 78 },
    spikes: { w: 112, h: 58 },
    barrier: { w: 118, h: 88 },
    log: { w: 130, h: 48 },
    cone: { w: 62, h: 78 }
  }[kind];
  state.obstacles.push({
    kind,
    x: state.width + 80,
    y: state.groundY - base.h,
    w: base.w,
    h: base.h,
    hit: false
  });

  if (state.speed > 560 && Math.random() > 0.72) {
    const secondKind = Math.random() > 0.5 ? "cone" : "spikes";
    const secondBase = secondKind === "cone" ? { w: 62, h: 78 } : { w: 112, h: 58 };
    state.obstacles.push({
      kind: secondKind,
      x: state.width + 80 + base.w + 120 + Math.random() * 80,
      y: state.groundY - secondBase.h,
      w: secondBase.w,
      h: secondBase.h,
      hit: false
    });
  }
}

function spawnCoins() {
  const count = 4 + Math.floor(Math.random() * 3);
  const startX = state.width + 70;
  const arc = Math.random() > 0.45;
  for (let i = 0; i < count; i++) {
    const y = arc
      ? state.groundY - 150 - Math.sin((i / Math.max(1, count - 1)) * Math.PI) * 92
      : state.groundY - 150 - Math.random() * 40;
    state.coinsList.push({ x: startX + i * 62, y, r: 18, taken: false, spin: Math.random() * 6 });
  }
}

function update(dt) {
  state.time += dt;
  state.camera += state.speed * dt;
  state.speed += dt * 8.5;
  state.score += dt * (state.speed * 0.09);
  state.invincible = Math.max(0, state.invincible - dt);
  player.hurt = Math.max(0, player.hurt - dt);
  player.sliding = Math.max(0, player.sliding - dt);

  const gravity = 2100;
  player.vy += gravity * dt;
  player.y += player.vy * dt;
  const floor = state.groundY - player.h;
  if (player.y >= floor) {
    player.y = floor;
    player.vy = 0;
    player.jumps = 0;
  }

  state.spawnObstacle -= dt;
  state.spawnCoin -= dt;
  if (state.spawnObstacle <= 0) {
    spawnObstacle();
    state.spawnObstacle = Math.max(0.62, 1.45 - state.speed / 1000) + Math.random() * 0.62;
  }
  if (state.spawnCoin <= 0) {
    spawnCoins();
    state.spawnCoin = 1.4 + Math.random() * 1.3;
  }

  for (const item of state.obstacles) item.x -= state.speed * dt;
  for (const coin of state.coinsList) {
    coin.x -= state.speed * dt;
    coin.spin += dt * 8;
  }
  state.obstacles = state.obstacles.filter((item) => item.x + item.w > -120);
  state.coinsList = state.coinsList.filter((coin) => coin.x + coin.r > -80 && !coin.taken);

  collide();
  updateParticles(dt);
  updateHud();
}

function playerBox() {
  if (player.sliding > 0) {
    return { x: player.x + 8, y: player.y + 58, w: player.w + 18, h: 54 };
  }
  return { x: player.x + 14, y: player.y + 10, w: player.w - 20, h: player.h - 12 };
}

function intersects(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function collide() {
  const box = playerBox();
  for (const coin of state.coinsList) {
    const dx = Math.max(box.x, Math.min(coin.x, box.x + box.w)) - coin.x;
    const dy = Math.max(box.y, Math.min(coin.y, box.y + box.h)) - coin.y;
    if (dx * dx + dy * dy < coin.r * coin.r) {
      coin.taken = true;
      state.coins += 1;
      state.score += 75;
      burst(coin.x, coin.y, "#ffc83d", 8);
      beep(760, 0.05, "triangle", 0.035);
    }
  }
  if (state.invincible > 0) return;
  for (const obstacle of state.obstacles) {
    const pad = obstacle.kind === "spikes" ? 14 : 8;
    const hitBox = { x: obstacle.x + pad, y: obstacle.y + pad, w: obstacle.w - pad * 2, h: obstacle.h - pad };
    if (!obstacle.hit && intersects(box, hitBox)) {
      obstacle.hit = true;
      state.lives -= 1;
      state.invincible = 1.25;
      player.hurt = 0.6;
      burst(player.x + 34, player.y + 44, "#ff473d", 12);
      if (state.lives <= 0) {
        playGameOverSound();
        state.mode = "ending";
        setTimeout(finishGame, 620);
      } else {
        playHitSound();
      }
      break;
    }
  }
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 240,
      vy: -Math.random() * 240,
      life: 0.35 + Math.random() * 0.28,
      color
    });
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.vy += 520 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function draw() {
  ctx.clearRect(0, 0, state.width, state.height);
  drawWorld();
  drawCoins();
  drawObstacles();
  drawPlayer();
  drawParticles();
  if (state.mode === "home") drawAttractText();
}

function drawWorld() {
  const w = state.width;
  const h = state.height;
  const grd = ctx.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, "#63cfff");
  grd.addColorStop(0.62, "#d8f6ff");
  grd.addColorStop(1, "#f9fdff");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);

  drawCloud((100 - state.camera * 0.05) % (w + 260), h * 0.16, 1.1);
  drawCloud((520 - state.camera * 0.04) % (w + 260), h * 0.23, 0.8);
  drawCloud((980 - state.camera * 0.055) % (w + 260), h * 0.14, 0.95);

  drawMountains(0.12, "#5faad0", h * 0.58);
  drawMountains(0.22, "#2f7aa3", h * 0.64);
  drawForest();
  drawGround();
}

function wrapX(x) {
  return x < -220 ? x + state.width + 440 : x;
}

function drawCloud(x, y, s) {
  x = wrapX(x);
  ctx.fillStyle = "rgba(255,255,255,.78)";
  ctx.beginPath();
  ctx.ellipse(x, y + 20 * s, 54 * s, 22 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 45 * s, y, 44 * s, 34 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 88 * s, y + 18 * s, 58 * s, 24 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawMountains(rate, color, baseY) {
  ctx.fillStyle = color;
  const step = 430;
  const offset = -(state.camera * rate) % step;
  ctx.beginPath();
  ctx.moveTo(offset - step, baseY);
  for (let x = offset - step; x < state.width + step; x += step) {
    ctx.lineTo(x + 160, baseY - 230);
    ctx.lineTo(x + 270, baseY - 60);
    ctx.lineTo(x + 390, baseY - 190);
    ctx.lineTo(x + step, baseY);
  }
  ctx.lineTo(state.width + step, state.height);
  ctx.lineTo(0, state.height);
  ctx.fill();
}

function drawForest() {
  const offset = -(state.camera * 0.48) % 120;
  for (let x = offset - 120; x < state.width + 120; x += 120) {
    drawTree(x, state.groundY + 2, 0.9 + ((x + state.camera) % 3) * 0.1);
  }
}

function drawTree(x, y, s) {
  ctx.fillStyle = "#5a321a";
  ctx.fillRect(x - 7 * s, y - 75 * s, 14 * s, 75 * s);
  ctx.fillStyle = "#2e7a48";
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x, y - (150 - i * 38) * s);
    ctx.lineTo(x - (50 - i * 9) * s, y - (58 - i * 20) * s);
    ctx.lineTo(x + (50 - i * 9) * s, y - (58 - i * 20) * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGround() {
  ctx.fillStyle = "#85d83b";
  ctx.fillRect(0, state.groundY, state.width, 34);
  ctx.fillStyle = "#a8f04a";
  ctx.fillRect(0, state.groundY, state.width, 10);
  ctx.fillStyle = "#7b4924";
  ctx.fillRect(0, state.groundY + 34, state.width, state.height - state.groundY - 34);
  const offset = -(state.camera * 0.8) % 74;
  ctx.fillStyle = "rgba(60,34,17,.28)";
  for (let x = offset - 80; x < state.width + 80; x += 74) {
    ctx.beginPath();
    ctx.ellipse(x, state.groundY + 72 + ((x / 2) % 42), 30, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCoins() {
  for (const coin of state.coinsList) {
    const sx = Math.max(0.32, Math.abs(Math.cos(coin.spin)));
    ctx.save();
    ctx.translate(coin.x, coin.y);
    ctx.scale(sx, 1);
    if (coinImage.complete && coinImage.naturalWidth > 0) {
      const size = coin.r * 2.35;
      ctx.drawImage(coinImage, -size / 2, -size / 2, size, size);
      ctx.restore();
      continue;
    }
    ctx.fillStyle = "#ffb924";
    ctx.strokeStyle = "#f18b16";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, coin.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffe66d";
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(4, -3);
    ctx.lineTo(13, -2);
    ctx.lineTo(6, 4);
    ctx.lineTo(8, 13);
    ctx.lineTo(0, 8);
    ctx.lineTo(-8, 13);
    ctx.lineTo(-6, 4);
    ctx.lineTo(-13, -2);
    ctx.lineTo(-4, -3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawObstacles() {
  for (const o of state.obstacles) {
    if (o.kind === "rock") drawRock(o);
    if (o.kind === "crate") drawCrate(o);
    if (o.kind === "spikes") drawSpikes(o);
    if (o.kind === "barrier") drawBarrier(o);
    if (o.kind === "log") drawLog(o);
    if (o.kind === "cone") drawCone(o);
  }
}

function drawRock(o) {
  ctx.fillStyle = "#9b9f9f";
  ctx.strokeStyle = "#737879";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(o.x, o.y + o.h);
  ctx.lineTo(o.x + 14, o.y + 24);
  ctx.lineTo(o.x + 42, o.y);
  ctx.lineTo(o.x + 76, o.y + 20);
  ctx.lineTo(o.x + o.w, o.y + o.h);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawCrate(o) {
  ctx.fillStyle = "#c9792f";
  ctx.strokeStyle = "#7b431d";
  ctx.lineWidth = 4;
  ctx.fillRect(o.x, o.y, o.w, o.h);
  ctx.strokeRect(o.x, o.y, o.w, o.h);
  ctx.beginPath();
  ctx.moveTo(o.x + 10, o.y + 10);
  ctx.lineTo(o.x + o.w - 10, o.y + o.h - 10);
  ctx.moveTo(o.x + o.w - 10, o.y + 10);
  ctx.lineTo(o.x + 10, o.y + o.h - 10);
  ctx.stroke();
}

function drawSpikes(o) {
  ctx.fillStyle = "#444f5c";
  ctx.fillRect(o.x, o.y + o.h - 10, o.w, 10);
  ctx.fillStyle = "#dfe6e9";
  ctx.strokeStyle = "#88929d";
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const sx = o.x + 12 + i * 34;
    ctx.beginPath();
    ctx.moveTo(sx, o.y + o.h - 10);
    ctx.lineTo(sx + 18, o.y);
    ctx.lineTo(sx + 36, o.y + o.h - 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawBarrier(o) {
  ctx.fillStyle = "#828b92";
  ctx.fillRect(o.x + 8, o.y + o.h - 18, o.w - 16, 18);
  ctx.fillStyle = "#6d7a82";
  ctx.fillRect(o.x + 26, o.y + 18, 8, o.h - 18);
  ctx.fillRect(o.x + o.w - 34, o.y + 18, 8, o.h - 18);
  ctx.fillStyle = "#f4f7f8";
  ctx.strokeStyle = "#a3322b";
  ctx.lineWidth = 3;
  ctx.fillRect(o.x, o.y + 10, o.w, 28);
  ctx.strokeRect(o.x, o.y + 10, o.w, 28);
  ctx.strokeStyle = "#f04a3e";
  for (let x = o.x + 8; x < o.x + o.w; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, o.y + 38);
    ctx.lineTo(x + 24, o.y + 10);
    ctx.stroke();
  }
}

function drawLog(o) {
  ctx.fillStyle = "#8d5626";
  ctx.strokeStyle = "#5a3217";
  ctx.lineWidth = 4;
  roundRect(o.x, o.y + 8, o.w, o.h - 8, 20);
  ctx.strokeRect(o.x + 14, o.y + 9, o.w - 28, o.h - 12);
  ctx.fillStyle = "#c48948";
  ctx.beginPath();
  ctx.ellipse(o.x + 18, o.y + o.h / 2 + 5, 18, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(o.x + o.w - 16, o.y + o.h / 2 + 5, 16, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawCone(o) {
  ctx.fillStyle = "#f26c2f";
  ctx.strokeStyle = "#a93a1d";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(o.x + o.w / 2, o.y);
  ctx.lineTo(o.x + o.w - 8, o.y + o.h - 12);
  ctx.lineTo(o.x + 8, o.y + o.h - 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(o.x + 19, o.y + 32, o.w - 38, 9);
  ctx.fillStyle = "#2f3439";
  ctx.fillRect(o.x, o.y + o.h - 12, o.w, 12);
}

function drawPlayer() {
  const t = state.time * 12;
  const hurtFlash = player.hurt > 0 && Math.floor(state.time * 18) % 2 === 0;
  const slide = player.sliding > 0;
  const air = player.jumps > 0;
  const bob = air ? 0 : Math.sin(t) * 4;
  const x = player.x;
  const y = player.y + bob;

  ctx.save();
  if (state.invincible > 0 && Math.floor(state.time * 16) % 2 === 0) ctx.globalAlpha = 0.55;
  if (slide) {
    ctx.translate(x + 40, y + 72);
    ctx.rotate(-0.22);
    ctx.translate(-x - 40, -y - 72);
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const skin = hurtFlash ? "#ff9d76" : "#c77a47";
  const shirt = "#222426";
  const pants = "#1d1f23";
  const phase = Math.sin(t);
  const hipY = y + 106;
  const footY = y + 150;
  const armSwing = phase * 12;

  ctx.strokeStyle = pants;
  ctx.lineWidth = 12;
  const legLift = slide ? 20 : phase * 20;
  limb(x + 36, hipY, x + 16, y + 128 + legLift, x + 8, footY + legLift * 0.12);
  limb(x + 47, hipY, x + 64, y + 128 - legLift, x + 80, footY - legLift * 0.1);
  ctx.strokeStyle = "#f0c33a";
  ctx.lineWidth = 3;
  limb(x + 42, hipY + 2, x + 64, y + 128 - legLift, x + 80, footY - legLift * 0.1);

  ctx.strokeStyle = skin;
  ctx.lineWidth = 11;
  limb(x + 25, y + 58, x + 9, y + 74 + armSwing, x + 20, y + 92 + armSwing * 0.35);
  limb(x + 61, y + 58, x + 78, y + 74 - armSwing, x + 67, y + 92 - armSwing * 0.35);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(x + 20, y + 92 + armSwing * 0.35, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 67, y + 92 - armSwing * 0.35, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = skin;
  roundRect(x + 36, y + 30, 15, 26, 6);
  ctx.fillStyle = shirt;
  roundRect(x + 20, y + 50, 47, 66, 8);
  ctx.fillStyle = "white";
  ctx.font = "bold 19px serif";
  ctx.fillText("CK", x + 31, y + 86);

  drawRunnerFace(x + 43, y + 13, hurtFlash);

  drawShoe(x + 4, footY + legLift * 0.12);
  drawShoe(x + 74, footY - legLift * 0.1);
  ctx.restore();
}

function drawRunnerFace(cx, cy, hurtFlash) {
  if (faceImage.complete && faceImage.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 21, 25, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(faceImage, cx - 26, cy - 27, 52, 52);
    if (hurtFlash) {
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = "rgba(255, 90, 70, .22)";
      ctx.fillRect(cx - 26, cy - 27, 52, 52);
    }
    ctx.restore();
    return;
  }

  ctx.fillStyle = hurtFlash ? "#ff9d76" : "#c77a47";
  ctx.beginPath();
  ctx.ellipse(cx, cy + 1, 19, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#171819";
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(cx - 17 + i * 7, cy - 15 + Math.sin(i) * 4, 9, 13, -0.4 + i * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(cx - 11, cy + 6, 23, 3);
  ctx.fillStyle = "#111";
  ctx.fillRect(cx - 9, cy - 2, 5, 3);
  ctx.fillRect(cx + 7, cy - 2, 5, 3);
}

function limb(x1, y1, x2, y2, x3, y3) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.stroke();
}

function drawShoe(x, y) {
  ctx.fillStyle = "#202328";
  roundRect(x - 7, y - 6, 28, 12, 5);
  ctx.fillStyle = "#e23d35";
  ctx.fillRect(x + 5, y - 5, 9, 4);
  ctx.fillStyle = "#f2f2f2";
  ctx.fillRect(x + 14, y + 1, 11, 5);
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

function drawParticles() {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life * 2);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawAttractText() {
  ctx.fillStyle = "rgba(10, 25, 44, .28)";
  ctx.fillRect(0, 0, state.width, state.height);
}

function updateHud() {
  ui.score.textContent = String(Math.floor(state.score));
  ui.coins.textContent = String(state.coins);
  ui.best.textContent = String(state.best);
  ui.hearts.textContent = "♥".repeat(Math.max(0, state.lives)) + "♡".repeat(Math.max(0, 3 - state.lives));
}

function frame(now) {
  const dt = Math.min(0.033, (now - state.last) / 1000 || 0);
  state.last = now;
  if (state.mode === "playing") update(dt);
  if (state.mode === "ending") updateParticles(dt);
  draw();
  requestAnimationFrame(frame);
}

window.addEventListener("resize", resize);
window.addEventListener("keydown", (event) => {
  if (event.code === "Space" || event.code === "ArrowUp") {
    event.preventDefault();
    if (state.mode === "home") resetGame();
    else jump();
  }
  if (event.code === "ArrowDown") {
    event.preventDefault();
    slide();
  }
  if (event.code === "Escape" || event.code === "KeyP") {
    event.preventDefault();
    state.mode === "paused" ? resumeGame() : pauseGame();
  }
});

ui.start.addEventListener("click", resetGame);
ui.pause.addEventListener("click", pauseGame);
ui.resume.addEventListener("click", resumeGame);
ui.restartPause.addEventListener("click", resetGame);
ui.jumpTouch.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  jump();
});
ui.slideTouch.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  slide();
});
canvas.addEventListener("pointerdown", (event) => {
  if (state.mode === "playing" && event.pointerType !== "mouse") jump();
});

resize();
updateHud();
requestAnimationFrame(frame);
