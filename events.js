/* =============================================================
   events.js — Event Handlers
   PF 302 – Event Driven Programming | Mater Dei College

   Every rubric event is handled here:
     1.  Page Load Event        — initializes sprites, stars, layout
     2.  Window Resize Event    — scales canvas to container
     3.  Scroll Event           — parallax + scroll-reveal animations
     4.  Keyboard Event         — movement, shooting, ESC/P pause
     5.  Button Click Events    — sidebar, start, pause, resume, quit
     6.  Form Submission Event  — pilot registration with validation
     7.  Hover Events           — JS mouseenter/mouseleave on cards
     8.  Video Events           — play, pause, ended, waiting, etc.
     9.  Image Parallax Effect  — SVG star layers shift on scroll
     10. Dynamic Sidebar Nav    — open/close with animation
   ============================================================= */

'use strict';

/* =============================================================
   1. PAGE LOAD EVENT
   Fires when the entire page (HTML + assets) has loaded.
   Initializes sprites, generates parallax stars, sets up
   scroll-reveal observers, sizes the canvas, and updates
   the HUD with default values.
   ============================================================= */
window.addEventListener('load', () => {

  console.log('[AstroStrike] Page loaded — initializing.');

  /* Build pixel-art sprites (defined in game.js) */
  initSprites();

  /* Generate SVG star fields for the three parallax layers */
  generateParallaxLayers();

  /* Add .scroll-reveal to all page sections */
  document.querySelectorAll('.page-section').forEach(el => {
    el.classList.add('scroll-reveal');
  });

  /* Start scroll reveal observer */
  initScrollReveal();

  /* Run an initial scroll check to reveal anything already in view */
  onScrollHandler();

  /* Size the canvas display to fit its container */
  resizeCanvas();

  /* Populate HUD with placeholder labels */
  updateHUD();

  console.log('[AstroStrike] Initialization complete.');
});

/* =============================================================
   2. WINDOW RESIZE EVENT
   Scales the canvas CSS size to fill its wrapper div while
   keeping the game's internal 800x500 coordinate system intact.
   ============================================================= */
window.addEventListener('resize', () => {
  resizeCanvas();
});

function resizeCanvas() {
  const wrapper = document.getElementById('canvas-wrapper');
  if (!wrapper) return;

  /* Maintain 800:500 (8:5) aspect ratio */
  const ratio        = CANVAS_H / CANVAS_W;
  const displayWidth = wrapper.clientWidth;

  canvas.style.width  = displayWidth + 'px';
  canvas.style.height = (displayWidth * ratio) + 'px';
}

/* =============================================================
   3. SCROLL EVENT
   Two effects driven by window.scrollY:
     (a) Parallax — the three star layers in the hero section
         shift at different speeds (data-speed attribute).
     (b) Scroll-Reveal — sections fade + slide in once they
         enter the viewport.
   ============================================================= */
window.addEventListener('scroll', onScrollHandler, { passive: true });

function onScrollHandler() {
  const scrollY = window.scrollY;

  /* --- (a) Parallax star layers --------------------------------
     Each layer has a data-speed="0.x" attribute set in HTML.
     Higher speed = faster shift = closer perceived distance.
  --------------------------------------------------------------- */
  document.querySelectorAll('.parallax-layer').forEach(layer => {
    const speed    = parseFloat(layer.dataset.speed) || 0.3;
    const shiftY   = scrollY * speed;
    layer.style.transform = `translateY(${shiftY}px)`;
  });

  /* --- (b) Scroll-reveal sections ----------------------------- */
  document.querySelectorAll('.scroll-reveal').forEach(el => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight - 60) {
      el.classList.add('revealed');
    }
  });
}

/* =============================================================
   9. PARALLAX STAR LAYER GENERATION
   Creates three inline SVG bitmaps packed with random dots,
   encoded as data URIs, and set as CSS background-images.
   Different star counts, sizes, and opacities give the illusion
   of distance (far = many small dim stars, near = few large bright).
   ============================================================= */
function generateParallaxLayers() {
  const layers = [
    /* id               count  size  opacity */
    { id: 'layer-far',  count: 180,  size: 1.0, opacity: 0.40 },
    { id: 'layer-mid',  count: 90,   size: 1.6, opacity: 0.60 },
    { id: 'layer-near', count: 40,   size: 2.8, opacity: 0.95 },
  ];

  layers.forEach(({ id, count, size, opacity }) => {
    const el = document.getElementById(id);
    if (!el) return;

    /* Build an SVG containing random circle elements */
    let circles = '';
    for (let i = 0; i < count; i++) {
      const x = (Math.random() * 2000).toFixed(1);
      const y = (Math.random() * 2000).toFixed(1);
      circles += `<circle cx="${x}" cy="${y}" r="${size}" fill="white" opacity="${opacity}"/>`;
    }

    const svgStr  = `<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="2000">${circles}</svg>`;
    const dataUri = 'data:image/svg+xml,' + encodeURIComponent(svgStr);

    el.style.backgroundImage  = `url("${dataUri}")`;
    el.style.backgroundSize   = '2000px 2000px';
    el.style.backgroundRepeat = 'repeat';
  });
}

/* =============================================================
   SCROLL REVEAL — IntersectionObserver (modern approach)
   Falls back to the scroll event above on older browsers.
   ============================================================= */
function initScrollReveal() {
  if (!('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
      }
    });
  }, { threshold: 0.12 });

  document.querySelectorAll('.scroll-reveal').forEach(el => observer.observe(el));
}

/* =============================================================
   4. KEYBOARD EVENTS
   keydown: records pressed keys in the `keys` map (game.js reads it),
            and handles ESC (close sidebar / pause) and P (pause toggle).
   keyup:   removes key from map so held-key detection works correctly.
   ============================================================= */
window.addEventListener('keydown', (e) => {

  /* Store key state so game.js can poll it in the game loop */
  keys[e.key] = true;

  /* Prevent page scrolling when arrow keys / space are used during gameplay */
  const gameKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];
  if (gameKeys.includes(e.key) && gameState === GameState.RUNNING) {
    e.preventDefault();
  }

  /* --- ESC key ---
     Priority: (1) close sidebar if open, (2) pause/resume game.    */
  if (e.key === 'Escape') {
    if (sidebarEl.classList.contains('open')) {
      closeSidebar();
    } else if (gameState === GameState.RUNNING) {
      pauseGame();
    } else if (gameState === GameState.PAUSED) {
      resumeGame();
    }
  }

  /* --- P key — pause / resume toggle --- */
  if (e.key === 'p' || e.key === 'P') {
    if (gameState === GameState.RUNNING) {
      pauseGame();
    } else if (gameState === GameState.PAUSED) {
      resumeGame();
    }
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.key] = false;
});

/* =============================================================
   10. DYNAMIC SIDEBAR NAVIGATION
   Sidebar opens via the hamburger button or any "open" trigger.
   It closes via:
     - the X button inside the sidebar
     - the ESC key (handled above in keydown)
     - clicking the dark overlay behind the sidebar
     - clicking any nav link inside the sidebar
   ============================================================= */
const sidebarEl = document.getElementById('sidebar');
const overlayEl = document.getElementById('sidebar-overlay');

/* Open sidebar — hamburger button click */
document.getElementById('sidebar-toggle').addEventListener('click', () => {
  openSidebar();
});

/* Close sidebar — X button click */
document.getElementById('sidebar-close').addEventListener('click', () => {
  closeSidebar();
});

/* Close sidebar — clicking the dark background overlay */
overlayEl.addEventListener('click', () => {
  closeSidebar();
});

/* Close sidebar when a nav link is clicked (smooth scroll handles the rest) */
document.querySelectorAll('.sidebar-link').forEach(link => {
  link.addEventListener('click', () => {
    closeSidebar();
  });
});

function openSidebar() {
  sidebarEl.classList.add('open');
  overlayEl.classList.add('visible');
}

function closeSidebar() {
  sidebarEl.classList.remove('open');
  overlayEl.classList.remove('visible');
}

/* =============================================================
   5. BUTTON CLICK EVENTS
   Start, resume, quit, restart — all wire to functions in game.js.
   ============================================================= */

/* Start Game button (inside the start overlay on the canvas) */
document.getElementById('btn-start').addEventListener('click', () => {
  startGame();
});

/* Resume button (pause overlay) */
document.getElementById('btn-resume').addEventListener('click', () => {
  resumeGame();
});

/* Quit to Menu button (pause overlay) */
document.getElementById('btn-quit').addEventListener('click', () => {
  quitGame();
});

/* Play Again button (game over overlay) */
document.getElementById('btn-restart').addEventListener('click', () => {
  startGame();
});

/* Back to Menu button (game over overlay) */
document.getElementById('btn-back').addEventListener('click', () => {
  quitGame();
});

/* =============================================================
   6. FORM SUBMISSION EVENT
   Validates the pilot registration form, extracts pilot name,
   difficulty, and optional custom sprite, then navigates to
   the game section and shows the start overlay.
   ============================================================= */
const pilotForm = document.getElementById('pilot-form');

pilotForm.addEventListener('submit', (e) => {
  /* Prevent the default browser page reload on form submit */
  e.preventDefault();

  const nameInput  = document.getElementById('pilot-name');
  const diffSelect = document.getElementById('difficulty');
  const spriteFile = document.getElementById('sprite-upload').files[0];
  const nameError  = document.getElementById('name-error');

  /* ----- Validation ----- */
  let valid = true;
  const name = nameInput.value.trim();

  if (!name) {
    nameError.textContent = 'Callsign cannot be empty.';
    nameInput.focus();
    valid = false;
  } else if (name.length < 2) {
    nameError.textContent = 'Callsign must be at least 2 characters.';
    nameInput.focus();
    valid = false;
  } else if (name.length > 20) {
    nameError.textContent = 'Callsign must be 20 characters or fewer.';
    nameInput.focus();
    valid = false;
  } else if (!/^[A-Za-z0-9 _\-]+$/.test(name)) {
    nameError.textContent = 'Letters, numbers, spaces and - _ only.';
    nameInput.focus();
    valid = false;
  } else {
    nameError.textContent = '';
  }

  if (!valid) return;

  /* ----- Store pilot settings into game.js globals ----- */
  playerName       = name;
  playerDifficulty = diffSelect.value;

  /* Load custom sprite if a file was provided */
  if (spriteFile) {
    setCustomSprite(spriteFile);
  } else {
    customSprite = null;  // use default pixel-art sprite
  }

  /* ----- Update start overlay with pilot info ----- */
  document.getElementById('overlay-pilot-info').textContent =
    `Pilot: ${playerName}  |  Mode: ${playerDifficulty.toUpperCase()}`;

  /* Scroll to game section, then show the start overlay */
  document.getElementById('game-section').scrollIntoView({ behavior: 'smooth' });
  setTimeout(() => {
    showOverlay('overlay-start');
    updateHUD();
  }, 550);
});

/* =============================================================
   7. HOVER EVENTS
   JS mouseenter/mouseleave on control cards — adds a glowing
   box shadow that CSS :hover alone cannot easily animate into.
   ============================================================= */
document.querySelectorAll('.control-card').forEach(card => {

  card.addEventListener('mouseenter', () => {
    card.style.boxShadow = '0 0 20px rgba(0, 229, 255, 0.2), inset 0 0 12px rgba(0,229,255,0.04)';
  });

  card.addEventListener('mouseleave', () => {
    card.style.boxShadow = '';
  });
});

/* Hover glow on primary buttons */
document.querySelectorAll('.btn-primary').forEach(btn => {
  btn.addEventListener('mouseenter', () => {
    btn.style.boxShadow = '0 0 24px rgba(0, 229, 255, 0.45)';
  });
  btn.addEventListener('mouseleave', () => {
    btn.style.boxShadow = '';
  });
});

/* =============================================================
   8. VIDEO EVENTS
   Listens for play, pause, ended, waiting, and loadedmetadata
   events on the tutorial video and updates the status bar below it.
   ============================================================= */
const gameVideo     = document.getElementById('game-video');
const videoStatusEl = document.getElementById('video-status-text');
const videoDotEl    = document.getElementById('video-dot');

/* Helper: sets the status bar label and dot color */
function setVideoStatus(message, state) {
  if (videoStatusEl) videoStatusEl.textContent = message;
  if (videoDotEl) {
    videoDotEl.className = 'video-status-dot'; // reset
    if (state) videoDotEl.classList.add(state);
  }
}

/* Video begins playing */
gameVideo.addEventListener('play', () => {
  setVideoStatus('Playing', 'playing');
  console.log('[Video] play event fired.');
});

/* Video is paused (by user or browser) */
gameVideo.addEventListener('pause', () => {
  setVideoStatus('Paused — press play to resume.', 'paused');
  console.log('[Video] pause event fired.');
});

/* Video playback has reached the end */
gameVideo.addEventListener('ended', () => {
  setVideoStatus('Video ended. Ready to play?', 'ended');
  console.log('[Video] ended event fired.');
});

/* Video is buffering — waiting for data */
gameVideo.addEventListener('waiting', () => {
  setVideoStatus('Buffering...', 'paused');
  console.log('[Video] waiting event fired.');
});

/* Video metadata (duration, dimensions) has loaded */
gameVideo.addEventListener('loadedmetadata', () => {
  const mins = Math.floor(gameVideo.duration / 60);
  const secs = Math.floor(gameVideo.duration % 60).toString().padStart(2, '0');
  setVideoStatus(`Video ready  (${mins}:${secs}) — press play to watch.`, '');
  console.log('[Video] loadedmetadata event fired.');
});

/* Volume or mute changed */
gameVideo.addEventListener('volumechange', () => {
  if (gameVideo.muted) {
    console.log('[Video] volumechange — muted.');
  }
});
