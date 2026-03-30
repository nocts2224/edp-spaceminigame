/* =============================================================
   game.js — AstroStrike Game Engine
   PF 302 – Event Driven Programming | Mater Dei College

   Responsibilities:
     - Canvas setup and resolution
     - Pixel-art sprite generation (player + enemies)
     - Game state machine (IDLE / RUNNING / PAUSED / OVER)
     - Entity systems: Player, Bullets, Enemies, Particles, Stars
     - Collision detection (AABB)
     - Game loop via requestAnimationFrame
     - Public API consumed by events.js
   ============================================================= */

'use strict';

/* =====================================================
   CANVAS SETUP
   The canvas internal resolution is fixed at 800x500.
   CSS scales it to fill the container on any screen.
   ===================================================== */
const canvas = document.getElementById('game-canvas');
const ctx    = canvas.getContext('2d');

const CANVAS_W = 800;   // internal width
const CANVAS_H = 500;   // internal height

canvas.width  = CANVAS_W;
canvas.height = CANVAS_H;

/* =====================================================
   GAME STATE MACHINE
   ===================================================== */
const GameState = Object.freeze({
  IDLE:    'idle',
  RUNNING: 'running',
  PAUSED:  'paused',
  OVER:    'over'
});

let gameState = GameState.IDLE;

/* =====================================================
   GAME VARIABLES (reset on each new game)
   ===================================================== */
let score     = 0;
let lives     = 3;
let wave      = 1;
let frameCount = 0;
let animId    = null;         // requestAnimationFrame handle

/* Pilot settings (set by events.js via form submission) */
let playerName       = 'Pilot';
let playerDifficulty = 'normal';
let customSprite     = null;   // HTMLImageElement from file upload

/* Wave transition state */
let waveTransitioning   = false;
let waveTransitionTimer = 0;

/* On-canvas wave announcement text */
let waveAnnouncement = { text: '', timer: 0 };

/* =====================================================
   DIFFICULTY PRESETS
   Drives enemy speed, fire rate, bullet speed, etc.
   ===================================================== */
const DIFF = {
  easy:   { pSpeed: 6,   bSpeed: 7,   enemySpd: 0.8,  fireRate: 140, spawnRows: 1, spawnCols: 4 },
  normal: { pSpeed: 5,   bSpeed: 8,   enemySpd: 1.2,  fireRate: 85,  spawnRows: 2, spawnCols: 6 },
  hard:   { pSpeed: 5,   bSpeed: 10,  enemySpd: 2.0,  fireRate: 50,  spawnRows: 3, spawnCols: 7 }
};

/* =====================================================
   INPUT STATE
   Keys held down are stored here by events.js.
   The game loop reads this each frame.
   ===================================================== */
const keys = {};

/* =====================================================
   ENTITY ARRAYS
   ===================================================== */
let player       = {};
let bullets      = [];   // player projectiles
let enemyBullets = [];   // enemy projectiles
let enemies      = [];
let particles    = [];   // explosion debris
let bgStars      = [];   // scrolling starfield inside the canvas

/* =====================================================
   SPRITES
   Built once on page load using createDefaultSprite()
   and createEnemySprite(). Can be replaced by a user
   file upload (customSprite).
   ===================================================== */
let defaultPlayerSprite = null;
let defaultEnemySprite  = null;

/* --------------------------------------------------
   buildPixelArt(grid, colors, canvasSize)
   Helper: renders a 2D pixel map onto an offscreen
   canvas and returns it. Used by both sprite builders.
   -------------------------------------------------- */
function buildPixelArt(grid, colors, canvasSize) {
  const oc  = document.createElement('canvas');
  oc.width  = canvasSize;
  oc.height = canvasSize;
  const c   = oc.getContext('2d');

  const rows    = grid.length;
  const cols    = grid[0].length;
  const pixelW  = canvasSize / cols;
  const pixelH  = canvasSize / rows;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const val = grid[row][col];
      if (val && colors[val]) {
        c.fillStyle = colors[val];
        c.fillRect(col * pixelW, row * pixelH, pixelW, pixelH);
      }
    }
  }
  return oc;
}

/* --------------------------------------------------
   createDefaultSprite()
   Pixel-art player ship (16x16 grid, 48px canvas)
   Colors: 1=hull (cyan), 2=cockpit (white), 3=thruster
   -------------------------------------------------- */
function createDefaultSprite() {
  // 16x16 pixel art map — 0 = transparent
  const grid = [
    [0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0],
    [0,0,0,0,0,1,1,2,2,1,1,0,0,0,0,0],
    [0,0,0,0,0,1,1,2,2,1,1,0,0,0,0,0],
    [0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,0],
    [0,0,0,1,1,1,1,1,1,1,1,1,1,0,0,0],
    [0,0,1,1,1,1,1,1,1,1,1,1,1,1,0,0],
    [0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [0,1,1,0,0,1,1,1,1,1,1,0,0,1,1,0],
    [0,0,0,0,0,0,1,3,3,1,0,0,0,0,0,0],
    [0,0,0,0,0,0,1,3,3,1,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,3,3,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,3,3,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  ];
  const colors = { 1: '#00e5ff', 2: '#ffffff', 3: '#ff8c00' };
  return buildPixelArt(grid, colors, 48);
}

/* --------------------------------------------------
   createEnemySprite()
   Pixel-art enemy ship (14x14 grid, 40px canvas)
   Colors: 1=hull (red), 2=eye (yellow), 3=thruster
   -------------------------------------------------- */
function createEnemySprite() {
  const grid = [
    [0,0,0,1,1,0,0,0,0,1,1,0,0,0],
    [0,0,1,1,1,1,0,0,1,1,1,1,0,0],
    [0,1,1,1,1,1,1,1,1,1,1,1,1,0],
    [1,1,1,2,2,1,1,1,1,2,2,1,1,1],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [0,1,1,1,1,1,1,1,1,1,1,1,1,0],
    [0,0,1,1,1,0,0,0,0,0,1,1,0,0],
    [0,0,0,1,3,0,0,0,0,0,3,1,0,0],
    [0,0,0,0,3,3,0,0,0,3,3,0,0,0],
    [0,0,0,0,0,3,0,0,0,3,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  ];
  const colors = { 1: '#ff3b5c', 2: '#fbbf24', 3: '#7c3aed' };
  return buildPixelArt(grid, colors, 40);
}

/* =====================================================
   initSprites()
   Called once from events.js on the 'load' event.
   ===================================================== */
function initSprites() {
  defaultPlayerSprite = createDefaultSprite();
  defaultEnemySprite  = createEnemySprite();
}

/* --------------------------------------------------
   setCustomSprite(file)
   Called by events.js when the user uploads a PNG.
   -------------------------------------------------- */
function setCustomSprite(file) {
  if (!file) { customSprite = null; return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload  = () => { customSprite = img; };
  img.onerror = () => { console.warn('[AstroStrike] Sprite load failed — using default.'); customSprite = null; };
  img.src = url;
}

/* =====================================================
   BACKGROUND STAR FIELD (inside the game canvas)
   Three layers scrolling at different speeds to
   create a parallax depth effect during gameplay.
   ===================================================== */
function initBgStars() {
  bgStars = [];

  // Layer definitions: count, speed, size range, opacity range
  const layers = [
    { count: 60,  speed: 0.3,  minSize: 0.5, maxSize: 1.2, minAlpha: 0.25, maxAlpha: 0.5  },
    { count: 35,  speed: 0.7,  minSize: 1.0, maxSize: 2.0, minAlpha: 0.4,  maxAlpha: 0.7  },
    { count: 20,  speed: 1.3,  minSize: 1.5, maxSize: 3.0, minAlpha: 0.6,  maxAlpha: 1.0  },
  ];

  layers.forEach(layer => {
    for (let i = 0; i < layer.count; i++) {
      bgStars.push({
        x:     Math.random() * CANVAS_W,
        y:     Math.random() * CANVAS_H,
        size:  layer.minSize + Math.random() * (layer.maxSize - layer.minSize),
        speed: layer.speed,
        alpha: layer.minAlpha + Math.random() * (layer.maxAlpha - layer.minAlpha)
      });
    }
  });
}

function updateBgStars() {
  bgStars.forEach(s => {
    s.y += s.speed;
    if (s.y > CANVAS_H) {
      s.y = -s.size;
      s.x = Math.random() * CANVAS_W;
    }
  });
}

function drawBgStars() {
  bgStars.forEach(s => {
    ctx.save();
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(s.x, s.y, s.size, s.size);
    ctx.restore();
  });
}

/* =====================================================
   PLAYER
   ===================================================== */
function initPlayer() {
  const cfg = DIFF[playerDifficulty];
  player = {
    x:       CANVAS_W / 2 - 24,
    y:       CANVAS_H - 80,
    w:       48,
    h:       48,
    speed:   cfg.pSpeed,
    shootCD: 0,           // shooting cooldown (frames)
    iFrames: 0,           // invincibility frames after being hit
  };
}

function updatePlayer() {
  const cfg = DIFF[playerDifficulty];

  /* Movement — arrow keys or WASD */
  if ((keys['ArrowLeft']  || keys['a'] || keys['A']) && player.x > 0)
    player.x -= player.speed;

  if ((keys['ArrowRight'] || keys['d'] || keys['D']) && player.x < CANVAS_W - player.w)
    player.x += player.speed;

  if ((keys['ArrowUp']    || keys['w'] || keys['W']) && player.y > CANVAS_H / 2)
    player.y -= player.speed;

  if ((keys['ArrowDown']  || keys['s'] || keys['S']) && player.y < CANVAS_H - player.h)
    player.y += player.speed;

  /* Shooting — Space bar */
  if (player.shootCD > 0) player.shootCD--;
  if ((keys[' '] || keys['Space']) && player.shootCD <= 0) {
    firePlayerBullet();
    player.shootCD = 10; // frames between shots
  }

  /* Count down invincibility */
  if (player.iFrames > 0) player.iFrames--;
}

function drawPlayer() {
  /* Blink while invincible */
  if (player.iFrames > 0 && Math.floor(player.iFrames / 6) % 2 === 0) return;

  const sprite = customSprite || defaultPlayerSprite;

  if (sprite) {
    ctx.drawImage(sprite, player.x, player.y, player.w, player.h);
  } else {
    /* Fallback: simple cyan triangle */
    ctx.fillStyle = '#00e5ff';
    ctx.beginPath();
    ctx.moveTo(player.x + player.w / 2, player.y);
    ctx.lineTo(player.x,               player.y + player.h);
    ctx.lineTo(player.x + player.w,    player.y + player.h);
    ctx.closePath();
    ctx.fill();
  }

  /* Thruster flame — radial gradient below ship */
  const cx  = player.x + player.w / 2;
  const ty  = player.y + player.h;
  const flicker = 10 + Math.random() * 8;  // flame length flickers each frame
  const grad = ctx.createRadialGradient(cx, ty, 0, cx, ty, flicker);
  grad.addColorStop(0,   'rgba(255, 200, 0, 0.8)');
  grad.addColorStop(0.5, 'rgba(255, 100, 0, 0.4)');
  grad.addColorStop(1,   'rgba(255,  60, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(cx - flicker, ty - 4, flicker * 2, flicker + 4);
}

/* =====================================================
   PLAYER BULLETS
   ===================================================== */
function firePlayerBullet() {
  const cfg = DIFF[playerDifficulty];
  bullets.push({
    x: player.x + player.w / 2 - 2,
    y: player.y - 4,
    w: 4,
    h: 16,
    speed: cfg.bSpeed,
    color: '#00e5ff'
  });
}

function updateBullets() {
  /* Remove bullets that leave the canvas from the top */
  bullets = bullets.filter(b => b.y + b.h > 0);
  bullets.forEach(b => { b.y -= b.speed; });
}

function drawBullets() {
  bullets.forEach(b => {
    /* Core pixel */
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(b.x + 1, b.y, b.w - 2, 4);
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y + 4, b.w, b.h - 4);

    /* Glow */
    const grad = ctx.createRadialGradient(b.x + 2, b.y + 8, 0, b.x + 2, b.y + 8, 10);
    grad.addColorStop(0, 'rgba(0,229,255,0.45)');
    grad.addColorStop(1, 'rgba(0,229,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(b.x - 8, b.y - 4, 20, b.h + 10);
  });
}

/* =====================================================
   ENEMIES
   ===================================================== */
function spawnWave() {
  const cfg  = DIFF[playerDifficulty];
  const cols = cfg.spawnCols + Math.floor(wave / 2);           // more columns as waves increase
  const rows = Math.min(cfg.spawnRows + Math.floor(wave / 3), 4);
  const marginX = 60;
  const spacingX = (CANVAS_W - marginX * 2) / (cols - 1 || 1);
  const startY   = 40;
  const spacingY = 52;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const maxHp = wave >= 4 ? 2 : 1;  // tougher enemies after wave 4
      enemies.push({
        x:        marginX + c * spacingX - 20,
        y:        startY  + r * spacingY,
        w:        40,
        h:        36,
        speed:    cfg.enemySpd + wave * 0.05,
        dx:       1,                               // horizontal drift direction
        fireCD:   Math.floor(Math.random() * cfg.fireRate) + 20,
        maxHp:    maxHp,
        hp:       maxHp,
        points:   10 * (r + 1) * wave,
        hue:      r % 3                            // 0=red, 1=purple, 2=orange for variety
      });
    }
  }

  /* Show wave announcement on canvas */
  waveAnnouncement.text  = `WAVE  ${wave}`;
  waveAnnouncement.timer = 110;
}

function updateEnemies() {
  const cfg = DIFF[playerDifficulty];

  enemies.forEach(e => {
    /* Horizontal bounce + slow descent */
    e.x += e.dx * e.speed;
    e.y += e.speed * 0.25;

    /* Bounce off walls */
    if (e.x <= 0 || e.x + e.w >= CANVAS_W) {
      e.dx *= -1;
      e.y  += 8;
    }

    /* Enemy shoots downward */
    if (e.fireCD > 0) {
      e.fireCD--;
    } else {
      enemyBullets.push({
        x:     e.x + e.w / 2 - 2,
        y:     e.y + e.h,
        w:     4,
        h:     12,
        speed: cfg.bSpeed * 0.55
      });
      e.fireCD = cfg.fireRate + Math.floor(Math.random() * 50);
    }
  });
}

function drawEnemies() {
  enemies.forEach(e => {
    /* Tint the sprite or draw a fallback shape */
    if (defaultEnemySprite) {
      /* Apply color tint based on row hue */
      const tints = ['#ff3b5c', '#7c3aed', '#ff8c00'];
      ctx.save();
      ctx.drawImage(defaultEnemySprite, e.x, e.y, e.w, e.h);

      /* Overlay a subtle tint using globalCompositeOperation */
      ctx.globalAlpha = 0.18;
      ctx.fillStyle   = tints[e.hue] || '#ff3b5c';
      ctx.fillRect(e.x, e.y, e.w, e.h);
      ctx.restore();
    } else {
      ctx.fillStyle = '#ff3b5c';
      ctx.fillRect(e.x, e.y, e.w, e.h);
    }

    /* HP bar for multi-hit enemies */
    if (e.maxHp > 1) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(e.x, e.y - 7, e.w, 4);
      ctx.fillStyle = '#ff3b5c';
      ctx.fillRect(e.x, e.y - 7, e.w * (e.hp / e.maxHp), 4);
    }
  });
}

/* =====================================================
   ENEMY BULLETS
   ===================================================== */
function updateEnemyBullets() {
  enemyBullets = enemyBullets.filter(b => b.y < CANVAS_H);
  enemyBullets.forEach(b => { b.y += b.speed; });
}

function drawEnemyBullets() {
  enemyBullets.forEach(b => {
    ctx.fillStyle = '#ff3b5c';
    ctx.fillRect(b.x, b.y, b.w, b.h);

    /* Glow */
    const grad = ctx.createRadialGradient(b.x + 2, b.y + 6, 0, b.x + 2, b.y + 6, 9);
    grad.addColorStop(0, 'rgba(255,59,92,0.5)');
    grad.addColorStop(1, 'rgba(255,59,92,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(b.x - 7, b.y - 3, 18, b.h + 8);
  });
}

/* =====================================================
   PARTICLE SYSTEM (explosions)
   ===================================================== */
function spawnExplosion(x, y, baseColor) {
  const count = 18;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
    const spd   = 1.5 + Math.random() * 3.5;
    particles.push({
      x, y,
      vx:      Math.cos(angle) * spd,
      vy:      Math.sin(angle) * spd,
      life:    30 + Math.floor(Math.random() * 25),
      maxLife: 55,
      size:    2 + Math.random() * 3,
      color:   baseColor
    });
  }
}

function updateParticles() {
  particles = particles.filter(p => p.life > 0);
  particles.forEach(p => {
    p.x  += p.vx;
    p.y  += p.vy;
    p.vx *= 0.92;  // drag
    p.vy *= 0.92;
    p.life--;
  });
}

function drawParticles() {
  particles.forEach(p => {
    ctx.save();
    ctx.globalAlpha = p.life / p.maxLife;
    ctx.fillStyle   = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  });
}

/* =====================================================
   COLLISION DETECTION
   Simple AABB (Axis-Aligned Bounding Box) check.
   ===================================================== */
function aabbOverlap(a, b) {
  return (
    a.x < b.x + (b.w || b.width)  &&
    a.x + (a.w || a.width) > b.x  &&
    a.y < b.y + (b.h || b.height) &&
    a.y + (a.h || a.height) > b.y
  );
}

/* Normalise entities to have .w and .h */
function asRect(e) {
  return { x: e.x, y: e.y, w: e.w || e.width, h: e.h || e.height };
}

function checkCollisions() {
  const pRect = asRect(player);

  /* ---- Player bullets vs enemies ---- */
  for (let bi = bullets.length - 1; bi >= 0; bi--) {
    const b = asRect(bullets[bi]);
    for (let ei = enemies.length - 1; ei >= 0; ei--) {
      const e = asRect(enemies[ei]);
      if (aabbOverlap(b, e)) {
        bullets.splice(bi, 1);   // destroy bullet

        enemies[ei].hp--;
        if (enemies[ei].hp <= 0) {
          /* Enemy destroyed */
          spawnExplosion(
            enemies[ei].x + enemies[ei].w / 2,
            enemies[ei].y + enemies[ei].h / 2,
            '#ff3b5c'
          );
          score += enemies[ei].points;
          enemies.splice(ei, 1);
          updateHUD();
        }
        break;  // one bullet hits one enemy
      }
    }
  }

  /* ---- Enemy bullets vs player ---- */
  if (player.iFrames <= 0) {
    for (let bi = enemyBullets.length - 1; bi >= 0; bi--) {
      if (aabbOverlap(asRect(enemyBullets[bi]), pRect)) {
        enemyBullets.splice(bi, 1);
        onPlayerHit();
        break;
      }
    }

    /* ---- Enemy body vs player ---- */
    for (let ei = enemies.length - 1; ei >= 0; ei--) {
      if (aabbOverlap(asRect(enemies[ei]), pRect)) {
        spawnExplosion(
          enemies[ei].x + enemies[ei].w / 2,
          enemies[ei].y + enemies[ei].h / 2,
          '#ff3b5c'
        );
        enemies.splice(ei, 1);
        onPlayerHit();
        break;
      }
    }
  }
}

/* =====================================================
   PLAYER HIT HANDLER
   ===================================================== */
function onPlayerHit() {
  lives--;
  player.iFrames = 130;   // ~2 s of blink invincibility at 60 fps
  spawnExplosion(
    player.x + player.w / 2,
    player.y + player.h / 2,
    '#00e5ff'
  );
  updateHUD();

  if (lives <= 0) {
    triggerGameOver();
  }
}

/* =====================================================
   WAVE MANAGEMENT
   ===================================================== */
function checkWaveComplete() {
  if (waveTransitioning) {
    waveTransitionTimer--;
    if (waveTransitionTimer <= 0) {
      waveTransitioning = false;
      spawnWave();
    }
    return;
  }

  if (enemies.length === 0 && gameState === GameState.RUNNING) {
    wave++;
    updateHUD();
    waveTransitioning   = true;
    waveTransitionTimer = 120;  // 2 s gap between waves
    /* Announcement is set inside spawnWave() */
  }
}

/* =====================================================
   HUD UPDATE
   Writes score, lives, wave, pilot name into the DOM.
   ===================================================== */
function updateHUD() {
  document.getElementById('hud-score').textContent      = score;
  document.getElementById('hud-lives').textContent      = lives;
  document.getElementById('hud-wave').textContent       = wave;
  document.getElementById('hud-name').textContent       = playerName;
  document.getElementById('hud-difficulty').textContent =
    playerDifficulty.charAt(0).toUpperCase() + playerDifficulty.slice(1);
}

/* =====================================================
   WAVE ANNOUNCEMENT (rendered on canvas)
   ===================================================== */
function drawWaveAnnouncement() {
  if (waveAnnouncement.timer <= 0) return;

  const progress = waveAnnouncement.timer / 110;
  ctx.save();
  ctx.globalAlpha = Math.min(1, progress * 2);  // fade in quickly, fade out slowly
  ctx.fillStyle   = '#00e5ff';
  ctx.font        = `bold ${Math.round(CANVAS_H * 0.085)}px 'Courier New', monospace`;
  ctx.textAlign   = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor  = '#00e5ff';
  ctx.shadowBlur   = 30;
  ctx.fillText(waveAnnouncement.text, CANVAS_W / 2, CANVAS_H / 2);
  ctx.restore();

  waveAnnouncement.timer--;
}

/* =====================================================
   GAME LIFECYCLE FUNCTIONS
   Called by events.js in response to button clicks.
   ===================================================== */

/* --- START / RESTART --- */
function startGame() {
  /* Reset all game state */
  score            = 0;
  lives            = 3;
  wave             = 1;
  frameCount       = 0;
  bullets          = [];
  enemyBullets     = [];
  enemies          = [];
  particles        = [];
  waveTransitioning   = false;
  waveTransitionTimer = 0;
  waveAnnouncement    = { text: '', timer: 0 };

  /* Cancel any running loop */
  if (animId) cancelAnimationFrame(animId);

  initBgStars();
  initPlayer();
  updateHUD();
  spawnWave();

  gameState = GameState.RUNNING;
  hideAllOverlays();
  gameLoop();
}

/* --- PAUSE --- */
function pauseGame() {
  if (gameState !== GameState.RUNNING) return;
  gameState = GameState.PAUSED;
  cancelAnimationFrame(animId);
  showOverlay('overlay-paused');
}

/* --- RESUME --- */
function resumeGame() {
  if (gameState !== GameState.PAUSED) return;
  gameState = GameState.RUNNING;
  hideAllOverlays();
  gameLoop();
}

/* --- QUIT TO MENU --- */
function quitGame() {
  gameState = GameState.IDLE;
  cancelAnimationFrame(animId);
  hideAllOverlays();
  showOverlay('overlay-start');
  document.getElementById('register').scrollIntoView({ behavior: 'smooth' });
}

/* --- GAME OVER --- */
function triggerGameOver() {
  gameState = GameState.OVER;
  cancelAnimationFrame(animId);

  /* Write final stats to overlay */
  document.getElementById('final-score').textContent = score;
  document.getElementById('final-name').textContent  = playerName;
  document.getElementById('final-wave').textContent  = wave;

  showOverlay('overlay-gameover');
}

/* =====================================================
   OVERLAY HELPERS
   ===================================================== */
function showOverlay(id) {
  document.querySelectorAll('.game-overlay').forEach(el => el.classList.add('hidden'));
  document.getElementById(id).classList.remove('hidden');
}

function hideAllOverlays() {
  document.querySelectorAll('.game-overlay').forEach(el => el.classList.add('hidden'));
}

/* =====================================================
   MAIN GAME LOOP
   Runs via requestAnimationFrame while RUNNING.
   ===================================================== */
function gameLoop() {
  if (gameState !== GameState.RUNNING) return;

  frameCount++;

  /* Clear canvas */
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  /* Draw space background */
  updateBgStars();
  drawBgStars();

  /* Update entities */
  updatePlayer();
  updateBullets();
  updateEnemies();
  updateEnemyBullets();
  updateParticles();

  /* Draw entities (order matters: back to front) */
  drawEnemyBullets();
  drawBullets();
  drawEnemies();
  drawPlayer();
  drawParticles();

  /* Wave announcement text */
  drawWaveAnnouncement();

  /* Check collisions */
  checkCollisions();

  /* Wave transition logic */
  checkWaveComplete();

  /* Schedule next frame */
  animId = requestAnimationFrame(gameLoop);
}
