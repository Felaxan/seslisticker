const ink = "#151029";
const tau = Math.PI * 2;

function ellipse(ctx, x, y, rx, ry, fill, stroke, line = 4) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = line;
    ctx.stroke();
  }
}

function sparkle(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(0, -1.25);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(0, 0, 1.25, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function paintPlanet(ctx, t, look, joining) {
  ctx.clearRect(0, 0, 640, 400);
  ctx.save();
  ctx.translate(320 + look.x * 7, 196 + Math.sin(t * 1.5) * 9 + look.y * 6);
  ctx.rotate(-0.26 + 0.055 * Math.sin(t));
  const ring = (front) => {
    ctx.save();
    if (front) {
      ctx.beginPath();
      ctx.rect(-170, 0, 340, 92);
      ctx.clip();
    }
    for (const [width, color] of [
      [44, ink],
      [33, "#fff8ee"],
      [24, "#ff6a96"],
      [10, "#ffabc0"],
    ]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 216, 54, 0, 0, front ? Math.PI : tau);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.restore();
  };
  ring(false);
  const surface = ctx.createRadialGradient(-58, -70, 12, 0, 0, 141);
  surface.addColorStop(0, "#fff48d");
  surface.addColorStop(0.75, "#ffdc39");
  surface.addColorStop(1, "#ff9d24");
  ellipse(ctx, 0, 0, 143, 143, ink, "#fff9ed", 9);
  ellipse(ctx, 0, 0, 135, 135, surface, ink, 5);
  ctx.save();
  ctx.rotate(0.35);
  ctx.translate(look.x * 7, look.y * 5 - 23);
  const blink = Math.pow(Math.max(0, Math.cos(t * 1.56 + 1.7)), 95);
  for (const side of [-1, 1]) {
    ellipse(ctx, side * 80, 10, 18, 10, "#ff9170");
    if (joining && side === 1) {
      ctx.beginPath();
      ctx.moveTo(62, -46);
      ctx.lineTo(28, -32);
      ctx.lineTo(62, -18);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.lineWidth = 10;
      ctx.strokeStyle = ink;
      ctx.stroke();
    } else {
      ellipse(ctx, side * 44, -32, 15, 3 + 32 * (1 - blink), ink);
      if (blink < 0.4) ellipse(ctx, side * 44 - 3, -49, 4, 7, "#fff");
    }
  }
  ctx.beginPath();
  ctx.moveTo(-53, 6);
  ctx.quadraticCurveTo(0, 16, 53, 6);
  ctx.bezierCurveTo(45, 74, -45, 74, -53, 6);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.clip();
  ellipse(ctx, 5, 61, 36, 25, "#ff5983");
  ctx.restore();
  ring(true);
  ctx.restore();
  for (const [x, y, r, color] of [
    [84, 108, 23, "#ffdf37"],
    [536, 288, 24, "#70ffe0"],
    [153, 320, 13, "#fff"],
    [474, 56, 14, "#fff"],
  ]) {
    sparkle(ctx, x, y, r * (1 + 0.18 * Math.sin(t * 2 + x)), color);
  }
}

export function startSky() {
  const sky = document.querySelector("#cosmos");
  const planet = document.querySelector("#planet");
  const ctx = sky.getContext("2d");
  const face = planet.getContext("2d");
  planet.width = 1280;
  planet.height = 800;
  face.scale(2, 2);
  const motion = document.querySelector("#sky-motion");
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = preference.matches;
  let width,
    height,
    frame,
    last = 0,
    time = paused ? 2 : 0;
  const look = { x: 0, y: 0 };
  const stars = Array.from({ length: 440 }, () => ({
    x: Math.random() - 0.5,
    y: Math.random() - 0.5,
    depth: Math.random(),
    phase: Math.random() * tau,
  }));
  function resize() {
    width = sky.clientWidth;
    height = sky.clientHeight;
    const ratio = Math.min(devicePixelRatio, 1.5);
    sky.width = width * ratio;
    sky.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }
  function draw() {
    ctx.clearRect(0, 0, width, height);
    const arrival = Math.min(1, time / 1.1);
    const zoom = 1 - Math.pow(1 - arrival, 3);
    const count = Math.min(stars.length, Math.ceil((width * height) / 2950));
    for (let i = 0; i < count; i++) {
      const star = stars[i];
      const distance = 0.04 + zoom * (1.05 + star.depth * 0.12);
      const x = width * (0.5 + star.x * distance) + look.x * star.depth * 18;
      const y = height * (0.5 + star.y * distance) + look.y * star.depth * 18;
      ctx.globalAlpha = 0.65 + 0.34 * Math.sin(time * 1.6 + star.phase);
      if (arrival < 1) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(
          x - (x - width / 2) * (1 - arrival) * 0.45,
          y - (y - height / 2) * (1 - arrival) * 0.45,
        );
        ctx.lineWidth = star.depth * 2;
        ctx.strokeStyle = i % 3 ? "#dfd6ff" : "#82f9ff";
        ctx.stroke();
      }
      if (i % 12 === 0)
        sparkle(ctx, x, y, 3 + star.depth * 4, i % 24 ? "#ffde84" : "#fff");
      else {
        ctx.fillStyle = i % 4 ? "white" : "#bcadff";
        const size = 1 + star.depth * 1.8;
        ctx.fillRect(x, y, size, size);
      }
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const progress = ((time + i * 3.9) % 10) / 1.3;
      if (progress > 1) continue;
      const x = width * (0.34 + i * 0.33) - progress * 320;
      const y = height * (0.06 + i * 0.19) + progress * 140;
      const trail = ctx.createLinearGradient(x, y, x + 150, y - 65);
      trail.addColorStop(0, "white");
      trail.addColorStop(1, "#b4adff00");
      ctx.globalAlpha = Math.sin(progress * Math.PI);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 150, y - 65);
      ctx.strokeStyle = trail;
      ctx.lineWidth = 2;
      ctx.stroke();
      sparkle(ctx, x, y, 5, "white");
    }
    ctx.globalAlpha = 1;
    paintPlanet(
      face,
      time,
      look,
      document.querySelector("main").classList.contains("joining"),
    );
  }
  function tick(now) {
    if (now - last >= 32) {
      time += (now - last) / 1000;
      last = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function updateMotion() {
    cancelAnimationFrame(frame);
    last = performance.now();
    motion.textContent = paused ? "▶" : "Ⅱ";
    motion.title = paused ? "Gökyüzünü hareketlendir" : "Hareketi durdur";
    motion.setAttribute("aria-label", motion.title);
    if (paused) time = Math.max(time, 1.2);
    draw();
    if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
  }
  window.addEventListener("pointermove", (event) => {
    if (!paused) {
      look.x = (event.clientX / width) * 2 - 1;
      look.y = (event.clientY / height) * 2 - 1;
    }
  });
  window.addEventListener("resize", resize);
  document.querySelector(".auth .switch")?.addEventListener("click", () => {
    if (paused) draw();
  });
  document.addEventListener("visibilitychange", updateMotion);
  preference.onchange = () => {
    paused = preference.matches;
    updateMotion();
  };
  motion.onclick = () => {
    paused = !paused;
    updateMotion();
  };
  motion.hidden = false;
  resize();
  updateMotion();
}
