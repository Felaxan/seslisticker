const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let resetMood, idle;
export function react(mood, duration = 1600) {
  clearTimeout(resetMood);
  document.body.dataset.mood = mood;
  const buddy = document.querySelector(".brand .buddy");
  const dialog = document.querySelector("dialog[open]");
  document.querySelector(".reaction-buddy")?.remove();
  if (buddy && (dialog || buddy.getBoundingClientRect().bottom < 0)) {
    const reaction = buddy.cloneNode(true);
    reaction.classList.add("reaction-buddy");
    (dialog || document.body).append(reaction);
  }
  if (duration)
    resetMood = setTimeout(() => {
      delete document.body.dataset.mood;
      document.querySelector(".reaction-buddy")?.remove();
    }, duration);
}

export function companion(page) {
  if (page === "hesap" || page === "lost") return;
  const anchor = document.querySelector(".brand");
  anchor.insertAdjacentHTML(
    "afterbegin",
    '<span class="buddy" aria-hidden="true"><i></i><i></i><b></b></span>',
  );
  const root = document.documentElement;
  function wake() {
    if (document.body.dataset.mood === "sleep") react("awake", 500);
    clearTimeout(idle);
    idle = setTimeout(() => react("sleep", 0), 30000);
  }
  wake();
  document.addEventListener("keydown", wake);
  document.addEventListener("pointerdown", wake);
  document.addEventListener("pointermove", (event) => {
    wake();
    if (reduce.matches) return;
    root.style.setProperty("--look-x", (event.clientX / innerWidth - 0.5) * 2);
    root.style.setProperty("--look-y", (event.clientY / innerHeight - 0.5) * 2);
  });
}

export function album(items, render) {
  const grid = document.querySelector("#grid");
  document.querySelector("#more").hidden = true;
  grid.classList.add("album");
  const step = 4;
  const pages = Math.max(1, Math.ceil(items.length / step));
  let current = 0;
  const controls = document.createElement("div");
  controls.className = "album-controls";
  controls.innerHTML =
    '<button type="button">← Önceki</button><strong aria-live="polite"></strong><button type="button">Sonraki →</button>';
  if (pages > 1) grid.after(controls);
  const [prev, next] = controls.querySelectorAll("button");
  function turn(index) {
    const direction = index < current ? -1 : 1;
    current = index;
    const batch = items.slice(index * step, index * step + step);
    grid.innerHTML = batch.length
      ? batch.map(render).join("")
      : '<div class="empty">Albümde henüz sticker yok. <a href="/">Keşfet ↗</a></div>';
    controls.querySelector("strong").textContent = index + 1 + " / " + pages;
    prev.disabled = !index;
    next.disabled = index === pages - 1;
    if (!reduce.matches)
      grid.animate(
        [
          {
            transform: "perspective(1200px) rotateY(" + direction * 42 + "deg)",
            opacity: 0.25,
          },
          { transform: "perspective(1200px) rotateY(0deg)", opacity: 1 },
        ],
        { duration: 400, easing: "ease-out" },
      );
  }
  prev.onclick = () => turn(current - 1);
  next.onclick = () => turn(current + 1);
  turn(0);
}

let context;
const sources = new WeakMap();
function soundWave(video) {
  if (!window.AudioContext || reduce.matches) return;
  context ??= new AudioContext();
  context.resume().catch(() => {});
  if (sources.has(video)) return;
  const source = context.createMediaElementSource(video);
  const analyser = context.createAnalyser();
  analyser.fftSize = 128;
  source.connect(analyser);
  analyser.connect(context.destination);
  sources.set(video, source);
  const wave = document.createElement("div");
  wave.className = "waveform";
  wave.setAttribute("aria-hidden", "true");
  wave.innerHTML = "<i></i>".repeat(24);
  video.after(wave);
  const bins = new Uint8Array(analyser.frequencyBinCount);
  let frame;
  function animate() {
    if (!video.isConnected || video.paused || video.muted) {
      wave.hidden = true;
      return;
    }
    wave.hidden = false;
    analyser.getByteFrequencyData(bins);
    for (let i = 0; i < 24; i++)
      wave.children[i].style.transform =
        "scaleY(" + (0.08 + bins[i * 2] / 280) + ")";
    frame = requestAnimationFrame(animate);
  }
  function start() {
    cancelAnimationFrame(frame);
    animate();
  }
  video.addEventListener("play", start);
  video.addEventListener("volumechange", start);
  start();
}

export function playerEffects(modal) {
  let tap = 0,
    lastVideo,
    singleTap;
  modal.addEventListener("pointerup", (event) => {
    const video = event.target.matches(".tap-surface")
      ? event.target.parentElement.querySelector("video")
      : event.target;
    if (video.tagName !== "VIDEO" || event.button !== 0) return;
    const rect = video.getBoundingClientRect();
    if (video.controls && event.clientY > rect.bottom - 55) return;
    const now = performance.now();
    if (lastVideo === video && now - tap < 340) {
      clearTimeout(singleTap);
      tap = 0;
      const stage = video.closest(".reel-slide") || modal;
      const like = stage.querySelector('[data-op="like"]');
      if (!like.classList.contains("is-liked")) like.click();
      const heart = document.createElement("span");
      heart.className = "heart-flash";
      heart.textContent = "♥";
      video.parentElement.append(heart);
      setTimeout(() => heart.remove(), 780);
      if (video.paused) video.play().catch(() => {});
    } else {
      tap = now;
      if (video.controls)
        singleTap = setTimeout(() => {
          if (!video.isConnected) return;
          if (video.paused) video.play().catch(() => {});
          else video.pause();
        }, 345);
    }
    lastVideo = video;
  });
  modal.addEventListener("dblclick", (event) => {
    if (event.target.tagName === "VIDEO") event.preventDefault();
  });
  modal.addEventListener(
    "volumechange",
    (event) => {
      if (!event.target.muted) soundWave(event.target);
    },
    true,
  );
  modal.addEventListener(
    "play",
    (event) => {
      if (!event.target.muted) soundWave(event.target);
    },
    true,
  );
  modal.addEventListener("click", (event) => {
    if (event.target.closest('[data-op="sound"]') && context)
      context.resume().catch(() => {});
  });
  modal.addEventListener("close", () => {
    lastVideo = null;
    clearTimeout(singleTap);
    context?.close().catch(() => {});
    context = null;
  });
}

export function countdown(arena) {
  if (reduce.matches) return;
  const number = document.createElement("div");
  number.className = "round-clock";
  number.setAttribute("aria-hidden", "true");
  arena.insertBefore(number, arena.querySelector(".vs-badge"));
  const start = performance.now();
  function update(now) {
    if (!number.isConnected) return;
    const left = 3 - Math.floor((now - start) / 360);
    if (left <= 0) {
      number.remove();
      return;
    }
    if (number.textContent !== String(left)) {
      number.textContent = left;
      number.animate(
        [
          { scale: 1.6, opacity: 0 },
          { scale: 1, opacity: 1, offset: 0.32 },
          { scale: 0.85, opacity: 0 },
        ],
        360,
      );
    }
    requestAnimationFrame(update);
  }
  update(start);
}
