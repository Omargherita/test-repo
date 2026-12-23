/* Neon Snake — canvas renderer. Exposes window.NeonSnakeRender. */
(function (global) {
  'use strict';

  var CELL = 25;
  var HEAD_COLOR = [94, 234, 255];
  var TAIL_COLOR = [139, 92, 246];
  var particles = [];
  var lastElapsed = null;

  /* Smooth step interpolation state. */
  var prevSnake = null;
  var motionFrom = null;
  var moveStart = 0;
  var moveDuration = 140;

  /* Death / win effect timers. */
  var lastAlive = null;
  var deathAt = null;
  var lastWon = null;
  var winAt = null;

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function fract(v) {
    return v - Math.floor(v);
  }

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function mixColor(c1, c2, t) {
    return 'rgb(' +
      Math.round(lerp(c1[0], c2[0], t)) + ',' +
      Math.round(lerp(c1[1], c2[1], t)) + ',' +
      Math.round(lerp(c1[2], c2[2], t)) + ')';
  }

  function rgba(r, g, b, a) {
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  function spawnBurst(gridX, gridY, color) {
    var cx = gridX * CELL + CELL / 2;
    var cy = gridY * CELL + CELL / 2;
    var sparkColor = color || '#ff5c9e';

    for (var i = 0; i < 18; i++) {
      var angle = Math.random() * Math.PI * 2;
      var speed = 0.05 + Math.random() * 0.24;
      particles.push({
        kind: 'spark',
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 360 + Math.random() * 320,
        age: 0,
        size: 1.8 + Math.random() * 3.2,
        color: sparkColor
      });
    }

    /* Expanding neon shockwave ring. */
    particles.push({
      kind: 'ring',
      x: cx,
      y: cy,
      life: 420,
      age: 0,
      radius: 4,
      growth: 24,
      color: sparkColor
    });

    /* A couple of bright core glints. */
    for (var j = 0; j < 3; j++) {
      var a = Math.random() * Math.PI * 2;
      var s = 0.02 + Math.random() * 0.05;
      particles.push({
        kind: 'spark',
        x: cx,
        y: cy,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 260 + Math.random() * 120,
        age: 0,
        size: 2.4,
        color: '#ffffff'
      });
    }
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ring') continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.00035 * dt;
      p.vx *= Math.max(0, 1 - 0.0006 * dt);
    }
  }

  function cloneSnake(snake) {
    var copy = [];
    for (var i = 0; i < snake.length; i++) {
      copy.push({ x: snake[i].x, y: snake[i].y });
    }
    return copy;
  }

  function snakeChanged(a, b) {
    if (!a || !b || a.length !== b.length) return true;
    for (var i = 0; i < a.length; i++) {
      if (a[i].x !== b[i].x || a[i].y !== b[i].y) return true;
    }
    return false;
  }

  function isContinuousMove(prev, current) {
    if (!prev || !current || prev.length === 0 || current.length === 0) return false;
    var growth = current.length - prev.length;
    if (growth < 0 || growth > 1) return false;
    /* Head can only move one cell at a time. */
    if (Math.abs(current[0].x - prev[0].x) > 1) return false;
    if (Math.abs(current[0].y - prev[0].y) > 1) return false;
    if (Math.abs(current[0].x - prev[0].x) + Math.abs(current[0].y - prev[0].y) > 1) return false;
    /* Every following segment must follow the previous cell ahead of it. */
    for (var i = 1; i < current.length; i++) {
      if (i - 1 >= prev.length) return false;
      if (current[i].x !== prev[i - 1].x || current[i].y !== prev[i - 1].y) return false;
    }
    return true;
  }

  function updateMotion(state, elapsed) {
    var current = state.snake;
    if (!current || !current.length) {
      prevSnake = null;
      motionFrom = null;
      return;
    }
    if (!prevSnake) {
      prevSnake = cloneSnake(current);
      motionFrom = cloneSnake(current);
      moveStart = elapsed - moveDuration;
      return;
    }
    if (snakeChanged(prevSnake, current)) {
      if (isContinuousMove(prevSnake, current)) {
        motionFrom = prevSnake;
        moveStart = elapsed;
        moveDuration = Math.max(40, state.stepMs || 140);
      } else {
        /* Teleport (restart / reset): snap instead of sliding across the board. */
        motionFrom = cloneSnake(current);
        moveStart = elapsed - moveDuration;
      }
      prevSnake = cloneSnake(current);
    }
  }

  function interpolatedSnake(state, elapsed) {
    var current = state.snake;
    if (!motionFrom || !current || !current.length) return current;
    var t = clamp01((elapsed - moveStart) / moveDuration);
    if (t >= 1) return current;
    var out = [];
    for (var i = 0; i < current.length; i++) {
      var from = motionFrom[Math.min(i, motionFrom.length - 1)];
      out.push({
        x: lerp(from.x, current[i].x, t),
        y: lerp(from.y, current[i].y, t)
      });
    }
    return out;
  }

  function spawnWinBursts(state) {
    var palette = ['#5eeaff', '#ff5c9e', '#8b5cf6', '#ffe066'];
    var spots = [];
    if (state.snake && state.snake[0]) spots.push(state.snake[0]);
    for (var i = 0; i < 5; i++) {
      spots.push({
        x: Math.floor(Math.random() * Math.max(1, state.cols || 24)),
        y: Math.floor(Math.random() * Math.max(1, state.rows || 24))
      });
    }
    for (var j = 0; j < spots.length; j++) {
      spawnBurst(spots[j].x, spots[j].y, palette[j % palette.length]);
    }
  }

  function updateLifeFx(state, elapsed) {
    if (!state) return;
    var alive = state.alive !== false;
    if (lastAlive === null) lastAlive = alive;
    if (lastAlive && !alive) {
      deathAt = elapsed;
      var head = state.snake && state.snake[0];
      if (head) spawnBurst(head.x, head.y, '#ff4d8d');
    } else if (!lastAlive && alive) {
      deathAt = null;
    }
    lastAlive = alive;

    var won = !!state.won;
    if (lastWon === null) lastWon = won;
    if (!lastWon && won) {
      winAt = elapsed;
      spawnWinBursts(state);
    } else if (lastWon && !won) {
      winAt = null;
    }
    lastWon = won;
  }

  function getShake(elapsed) {
    if (deathAt === null) return { x: 0, y: 0 };
    var age = elapsed - deathAt;
    if (age < 0 || age > 460) return { x: 0, y: 0 };
    var amp = 5.5 * Math.pow(1 - age / 460, 2);
    return {
      x: Math.sin(age * 0.085) * amp,
      y: Math.cos(age * 0.11) * amp
    };
  }

  function drawBackground(ctx, width, height, elapsed) {
    var bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#080a1a');
    bg.addColorStop(0.55, '#0a0a20');
    bg.addColorStop(1, '#100b2a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    /* Drifting ambient glows. */
    var pulse = 0.5 + 0.5 * Math.sin(elapsed / 1600);
    var gx1 = width * (0.3 + 0.1 * Math.sin(elapsed / 4200));
    var gy1 = height * (0.32 + 0.08 * Math.cos(elapsed / 5100));
    var glowA = ctx.createRadialGradient(gx1, gy1, 20, gx1, gy1, width * 0.62);
    glowA.addColorStop(0, rgba(79, 70, 229, 0.16 + pulse * 0.04));
    glowA.addColorStop(1, rgba(79, 70, 229, 0));

    var gx2 = width * (0.72 + 0.09 * Math.cos(elapsed / 4700));
    var gy2 = height * (0.7 + 0.09 * Math.sin(elapsed / 3800));
    var glowB = ctx.createRadialGradient(gx2, gy2, 10, gx2, gy2, width * 0.55);
    glowB.addColorStop(0, rgba(255, 77, 141, 0.07 + pulse * 0.03));
    glowB.addColorStop(1, rgba(255, 77, 141, 0));

    ctx.fillStyle = glowA;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = glowB;
    ctx.fillRect(0, 0, width, height);

    /* Twinkling neon dust. */
    for (var i = 0; i < 26; i++) {
      var dx = fract(Math.sin(i * 12.9898) * 43758.5453) * width;
      var dy = fract(Math.sin(i * 78.233 + 1.7) * 24634.6345) * height;
      var twinkle = 0.5 + 0.5 * Math.sin(elapsed / (700 + i * 90) + i * 1.7);
      ctx.fillStyle = rgba(170, 200, 255, 0.08 + twinkle * 0.18);
      ctx.beginPath();
      ctx.arc(dx, dy, 0.8 + (i % 3) * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    /* Grid lines. */
    ctx.strokeStyle = 'rgba(120, 140, 255, 0.065)';
    ctx.lineWidth = 1;
    for (var x = 0; x <= width; x += CELL) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
      ctx.stroke();
    }
    for (var y = 0; y <= height; y += CELL) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
      ctx.stroke();
    }

    /* Subtle intersection nodes every 4 cells. */
    var cols = Math.ceil(width / CELL);
    var rows = Math.ceil(height / CELL);
    ctx.fillStyle = 'rgba(140, 170, 255, 0.11)';
    for (var ix = 4; ix < cols; ix += 4) {
      for (var iy = 4; iy < rows; iy += 4) {
        ctx.fillRect(ix * CELL - 1, iy * CELL - 1, 2, 2);
      }
    }

    /* Vignette. */
    var vignette = ctx.createRadialGradient(
      width / 2, height / 2, width * 0.28,
      width / 2, height / 2, width * 0.78
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    /* Inner neon frame. */
    var frame = ctx.createLinearGradient(0, 0, width, height);
    frame.addColorStop(0, 'rgba(94, 234, 255, 0.5)');
    frame.addColorStop(0.5, 'rgba(139, 92, 246, 0.3)');
    frame.addColorStop(1, 'rgba(255, 77, 141, 0.45)');
    ctx.save();
    ctx.strokeStyle = frame;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(94, 234, 255, 0.5)';
    ctx.shadowBlur = 10;
    roundRect(ctx, 1, 1, width - 2, height - 2, 10);
    ctx.stroke();
    ctx.restore();
  }

  function drawFood(ctx, food, elapsed) {
    if (!food) return;
    var cx = food.x * CELL + CELL / 2;
    var cy = food.y * CELL + CELL / 2;
    var pulse = 0.5 + 0.5 * Math.sin(elapsed / 180);
    var breathe = 0.5 + 0.5 * Math.sin(elapsed / 420);

    ctx.save();

    /* Soft aura. */
    var aura = ctx.createRadialGradient(cx, cy, 1, cx, cy, 22 + pulse * 4);
    aura.addColorStop(0, 'rgba(255, 77, 141, 0.42)');
    aura.addColorStop(0.5, 'rgba(255, 77, 141, 0.12)');
    aura.addColorStop(1, 'rgba(255, 77, 141, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, 22 + pulse * 4, 0, Math.PI * 2);
    ctx.fill();

    /* Pulsing concentric rings. */
    ctx.strokeStyle = rgba(255, 120, 175, 0.5 - pulse * 0.34);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 10 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = rgba(255, 77, 141, 0.22 + breathe * 0.2);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 13 + breathe * 4, 0, Math.PI * 2);
    ctx.stroke();

    /* Glowing orb. */
    var radius = 5.6 + pulse * 1.5;
    ctx.shadowColor = '#ff4d8d';
    ctx.shadowBlur = 18 + pulse * 10;
    var orb = ctx.createRadialGradient(cx - 2.2, cy - 2.6, 0.6, cx, cy, radius);
    orb.addColorStop(0, '#fff4fa');
    orb.addColorStop(0.35, '#ff9cc2');
    orb.addColorStop(1, '#ff2e7a');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    /* Specular highlight. */
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(cx - 2.1, cy - 2.4, 1.6, 0, Math.PI * 2);
    ctx.fill();

    /* Orbiting sparkles. */
    for (var i = 0; i < 3; i++) {
      var angle = elapsed / 520 + i * (Math.PI * 2 / 3);
      var orbit = 11 + pulse * 2.5;
      var sx = cx + Math.cos(angle) * orbit;
      var sy = cy + Math.sin(angle) * orbit;
      ctx.fillStyle = rgba(255, 230, 242, 0.65 + 0.3 * Math.sin(elapsed / 240 + i));
      ctx.beginPath();
      ctx.arc(sx, sy, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawSnake(ctx, snake, dir, elapsed) {
    if (!snake || !snake.length) return;
    var count = snake.length;
    var headColor = HEAD_COLOR;
    var tailColor = TAIL_COLOR;
    var d = dir || { x: 1, y: 0 };
    if (d.x === 0 && d.y === 0) d = { x: 1, y: 0 };

    var centers = [];
    for (var c = 0; c < count; c++) {
      centers.push({
        x: snake[c].x * CELL + CELL / 2,
        y: snake[c].y * CELL + CELL / 2
      });
    }

    /* Glowing spine connecting all segments. */
    if (count > 1) {
      var first = centers[0];
      var last = centers[count - 1];
      var spine = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
      spine.addColorStop(0, 'rgba(125, 243, 255, 0.95)');
      spine.addColorStop(0.5, 'rgba(124, 150, 255, 0.8)');
      spine.addColorStop(1, 'rgba(139, 92, 246, 0.7)');
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#5eeaff';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = spine;
      ctx.lineWidth = CELL * 0.52;
      ctx.beginPath();
      ctx.moveTo(centers[count - 1].x, centers[count - 1].y);
      for (var k = count - 2; k >= 0; k--) {
        ctx.lineTo(centers[k].x, centers[k].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    for (var i = count - 1; i >= 0; i--) {
      var center = centers[i];
      var t = count <= 1 ? 0 : i / (count - 1);
      var isHead = i === 0;
      var bodyPulse = 0.5 + 0.5 * Math.sin(elapsed / 520 - i * 0.55);
      var size = isHead ? CELL - 2.5 : CELL - 5.5;
      var radius = isHead ? 9 : 6;
      var x = center.x - size / 2;
      var y = center.y - size / 2;

      ctx.save();
      ctx.shadowColor = isHead ? '#5eeaff' : '#7c5cff';
      ctx.shadowBlur = isHead ? 20 + bodyPulse * 5 : 8 + bodyPulse * 4;

      if (isHead) {
        var headGrad = ctx.createLinearGradient(x, y, x + size, y + size);
        headGrad.addColorStop(0, '#b6fbff');
        headGrad.addColorStop(0.5, '#7df3ff');
        headGrad.addColorStop(1, '#6ac8ff');
        ctx.fillStyle = headGrad;
      } else {
        ctx.fillStyle = mixColor(headColor, tailColor, t);
      }

      roundRect(ctx, x, y, size, size, radius);
      ctx.fill();

      if (isHead) {
        /* Bright rim and soft inner sheen. */
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1;
        roundRect(ctx, x + 0.75, y + 0.75, size - 1.5, size - 1.5, radius - 1);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        roundRect(ctx, x + 3, y + 3, size - 6, size * 0.3, 4);
        ctx.fill();

        /* Direction-aware eyes. */
        ctx.fillStyle = '#061423';
        var eyeA = { x: center.x + d.x * 4.6, y: center.y + d.y * 4.6 };
        var side = { x: -d.y * 4.1, y: d.x * 4.1 };
        var ex1 = eyeA.x + side.x;
        var ey1 = eyeA.y + side.y;
        var ex2 = eyeA.x - side.x;
        var ey2 = eyeA.y - side.y;
        ctx.beginPath();
        ctx.arc(ex1, ey1, 2.5, 0, Math.PI * 2);
        ctx.arc(ex2, ey2, 2.5, 0, Math.PI * 2);
        ctx.fill();

        /* Tiny catchlights. */
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(ex1 - 0.7 + d.x * 0.4, ey1 - 0.8 + d.y * 0.4, 0.85, 0, Math.PI * 2);
        ctx.arc(ex2 - 0.7 + d.x * 0.4, ey2 - 0.8 + d.y * 0.4, 0.85, 0, Math.PI * 2);
        ctx.fill();
      } else {
        /* Scale highlight and soft underside shade. */
        ctx.shadowBlur = 0;
        ctx.fillStyle = rgba(255, 255, 255, 0.15 + bodyPulse * 0.05);
        roundRect(ctx, x + 2.5, y + 2.5, size - 5, size * 0.28, 2.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(5, 8, 30, 0.16)';
        roundRect(ctx, x + 3, y + size - 5, size - 6, 2.5, 1.25);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawParticles(ctx) {
    if (!particles.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var progress = clamp01(p.age / p.life);
      var alpha = 1 - progress;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.shadowColor = p.color;
      ctx.shadowBlur = p.kind === 'ring' ? 12 : 8;

      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.6, 2.4 * alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + p.growth * progress, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.2, p.size * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFx(ctx, width, height, elapsed) {
    if (deathAt !== null) {
      var age = elapsed - deathAt;
      if (age >= 0 && age < 340) {
        var flash = 0.42 * (1 - age / 340);
        ctx.fillStyle = rgba(255, 130, 180, flash);
        ctx.fillRect(0, 0, width, height);
      }
    }
    if (winAt !== null) {
      var wAge = elapsed - winAt;
      if (wAge >= 0 && wAge < 700) {
        var wFlash = 0.34 * (1 - wAge / 700);
        ctx.fillStyle = rgba(94, 234, 255, wFlash);
        ctx.fillRect(0, 0, width, height);
      }
    }
  }

  /* Draw the full scene. state is from NeonSnakeCore.createGame(). */
  function draw(ctx, state, elapsedMs) {
    if (!ctx || !state) return;
    var elapsed = typeof elapsedMs === 'number' ? elapsedMs : 0;
    var width = state.cols * CELL;
    var height = state.rows * CELL;

    if (lastElapsed === null) lastElapsed = elapsed;
    var dt = elapsed - lastElapsed;
    if (dt < 0 || dt > 250) dt = 16;
    lastElapsed = elapsed;

    updateMotion(state, elapsed);
    updateLifeFx(state, elapsed);
    updateParticles(dt);

    ctx.save();
    drawBackground(ctx, width, height, elapsed);

    var shake = getShake(elapsed);
    ctx.save();
    ctx.translate(shake.x, shake.y);
    drawFood(ctx, state.food, elapsed);
    drawSnake(ctx, interpolatedSnake(state, elapsed), state.dir, elapsed);
    drawParticles(ctx);
    ctx.restore();

    drawFx(ctx, width, height, elapsed);

    if (state.alive === false) {
      ctx.fillStyle = 'rgba(8, 10, 26, 0.45)';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  function resetParticles() {
    particles = [];
    lastElapsed = null;
    prevSnake = null;
    motionFrom = null;
    moveStart = 0;
    moveDuration = 140;
    lastAlive = null;
    deathAt = null;
    lastWon = null;
    winAt = null;
  }

  global.NeonSnakeRender = {
    CELL: CELL,
    draw: draw,
    spawnBurst: spawnBurst,
    resetParticles: resetParticles
  };
})(typeof window !== 'undefined' ? window : globalThis);
