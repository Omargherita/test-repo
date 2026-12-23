/* Neon Snake — canvas renderer. Exposes window.NeonSnakeRender. */
(function (global) {
  'use strict';

  var CELL = 25;
  var particles = [];
  var lastElapsed = null;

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

  function spawnBurst(gridX, gridY, color) {
    var cx = gridX * CELL + CELL / 2;
    var cy = gridY * CELL + CELL / 2;
    for (var i = 0; i < 14; i++) {
      var angle = Math.random() * Math.PI * 2;
      var speed = 0.06 + Math.random() * 0.22;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 380 + Math.random() * 260,
        age: 0,
        size: 2 + Math.random() * 3,
        color: color || '#ff5c9e'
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
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.00035 * dt;
    }
  }

  function drawBackground(ctx, width, height, elapsed) {
    var bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#080a1a');
    bg.addColorStop(1, '#0d0b24');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    /* Soft ambient glow. */
    var pulse = 0.5 + 0.5 * Math.sin(elapsed / 1600);
    var glow = ctx.createRadialGradient(width / 2, height / 2, 40, width / 2, height / 2, width * 0.75);
    glow.addColorStop(0, 'rgba(79, 70, 229, ' + (0.10 + pulse * 0.04) + ')');
    glow.addColorStop(1, 'rgba(79, 70, 229, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    /* Grid lines. */
    ctx.strokeStyle = 'rgba(120, 140, 255, 0.07)';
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
  }

  function drawFood(ctx, food, elapsed) {
    if (!food) return;
    var cx = food.x * CELL + CELL / 2;
    var cy = food.y * CELL + CELL / 2;
    var pulse = 0.5 + 0.5 * Math.sin(elapsed / 180);

    ctx.save();
    ctx.shadowColor = '#ff4d8d';
    ctx.shadowBlur = 18 + pulse * 10;
    ctx.fillStyle = '#ff4d8d';
    ctx.beginPath();
    ctx.arc(cx, cy, 6 + pulse * 1.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(cx - 2.2, cy - 2.4, 1.8, 0, Math.PI * 2);
    ctx.fill();

    /* Pulsing ring. */
    ctx.strokeStyle = 'rgba(255, 77, 141, ' + (0.55 - pulse * 0.35) + ')';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 10 + pulse * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawSnake(ctx, snake, dir) {
    var headColor = [94, 234, 255];
    var tailColor = [139, 92, 246];
    var count = snake.length;

    for (var i = count - 1; i >= 0; i--) {
      var seg = snake[i];
      var t = count <= 1 ? 0 : i / (count - 1);
      var x = seg.x * CELL + 2;
      var y = seg.y * CELL + 2;
      var size = CELL - 4;
      var cx = seg.x * CELL + CELL / 2;
      var cy = seg.y * CELL + CELL / 2;
      var isHead = i === 0;

      ctx.save();
      ctx.shadowColor = isHead ? '#5eeaff' : '#7c5cff';
      ctx.shadowBlur = isHead ? 18 : 9;
      ctx.fillStyle = isHead ? '#7df3ff' : mixColor(headColor, tailColor, t);
      roundRect(ctx, x, y, size, size, isHead ? 8 : 6);
      ctx.fill();

      if (isHead) {
        var d = dir || { x: 1, y: 0 };
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#061423';
        /* Eyes sit toward the facing side of the head. */
        var eyeA = { x: cx + d.x * 4.5, y: cy + d.y * 4.5 };
        var side = { x: -d.y * 4, y: d.x * 4 };
        ctx.beginPath();
        ctx.arc(eyeA.x + side.x, eyeA.y + side.y, 2.2, 0, Math.PI * 2);
        ctx.arc(eyeA.x - side.x, eyeA.y - side.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        /* Subtle inner highlight. */
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        roundRect(ctx, x + 3, y + 3, size - 6, 4, 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawParticles(ctx) {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var alpha = 1 - p.age / p.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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
    updateParticles(dt);

    ctx.save();
    drawBackground(ctx, width, height, elapsed);
    drawFood(ctx, state.food, elapsed);
    drawSnake(ctx, state.snake, state.dir);
    drawParticles(ctx);

    if (!state.alive) {
      ctx.fillStyle = 'rgba(8, 10, 26, 0.55)';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  function resetParticles() {
    particles = [];
    lastElapsed = null;
  }

  global.NeonSnakeRender = {
    CELL: CELL,
    draw: draw,
    spawnBurst: spawnBurst,
    resetParticles: resetParticles
  };
})(typeof window !== 'undefined' ? window : globalThis);
