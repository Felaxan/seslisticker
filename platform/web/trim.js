// Each queued video owns its range and playback state.
export function setupTrim(row) {
  const video = row.querySelector("video");
  const box = document.createElement("fieldset");
  box.className = "trim";
  box.innerHTML = `
    <legend>Sticker bölümünü seç</legend>
    <div class="trim-head"><span>En fazla 10 saniye</span><b></b></div>
    <div class="trim-track">
      <div class="trim-window" title="Seçimi kaydır"></div>
      <input type="range" step="0.01" min="0" aria-label="Başlangıç noktası">
      <input type="range" step="0.01" min="0" aria-label="Bitiş noktası">
    </div>
    <div class="trim-times">
      <label>Başlangıç (sn)<input name="startSec" type="number" min="0" step="0.01" required></label>
      <label>Bitiş (sn)<input name="endSec" type="number" min="0" step="0.01" required></label>
      <button type="button">▶ Seçimi oynat</button>
    </div>
    <small></small>`;
  row.querySelector(".queue-fields").prepend(box);
  const [left, right] = box.querySelectorAll("input[type=range]");
  const { startSec, endSec } = row.elements;
  const track = box.querySelector(".trim-track");
  const segment = box.querySelector(".trim-window");
  const play = box.querySelector("button");
  const hint = box.querySelector("small");
  let length = 0;
  let start = 0;
  let end = 0;
  let frame;
  let preview = false;
  const round = (t) => Math.round(t * 100) / 100;
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

  function stop() {
    preview = false;
    cancelAnimationFrame(frame);
    play.textContent = "▶ Seçimi oynat";
  }
  function render(from, to) {
    start = round(from);
    end = round(to);
    left.value = startSec.value = start;
    right.value = endSec.value = end;
    segment.style.left = (100 * start) / length + "%";
    segment.style.width = (100 * (end - start)) / length + "%";
    box.querySelector("b").textContent = (end - start).toFixed(2) + " sn";
  }
  function seek(time) {
    stop();
    video.pause();
    if (Number.isFinite(video.duration)) video.currentTime = time;
  }
  function adjust(input) {
    const value = input.valueAsNumber;
    if (!Number.isFinite(value)) return render(start, end);
    const min = Math.min(0.5, length);
    if (input === left || input === startSec) {
      const from = clamp(value, 0, length - min);
      render(from, clamp(end, from + min, from + 10));
      seek(start);
    } else {
      const to = clamp(value, min, length);
      render(clamp(start, to - 10, to - min), to);
      seek(Math.max(start, end - 0.04));
    }
  }
  for (const input of [left, right]) input.oninput = () => adjust(input);
  for (const input of [startSec, endSec]) input.onchange = () => adjust(input);
  segment.onpointerdown = (e) => {
    if (box.disabled) return;
    segment.setPointerCapture(e.pointerId);
    const initial = start;
    const span = end - start;
    const scale = length / track.clientWidth;
    segment.onpointermove = (move) => {
      if (!segment.hasPointerCapture(move.pointerId) || box.disabled) return;
      const from = clamp(
        initial + (move.clientX - e.clientX) * scale,
        0,
        length - span,
      );
      render(from, from + span);
      seek(start);
    };
  };
  function checkTime() {
    if (!preview || !row.isConnected) return stop();
    if (video.currentTime >= end || video.currentTime < start - 0.05) {
      seek(start);
      return;
    }
    frame = requestAnimationFrame(checkTime);
  }
  video.addEventListener("pause", stop);
  play.onclick = async () => {
    if (preview) return seek(start);
    video.currentTime = start;
    video.muted = false;
    await video.play();
    preview = true;
    play.textContent = "■ Durdur";
    checkTime();
  };
  function init() {
    const valid = Number.isFinite(video.duration) && video.duration > 0;
    length = valid ? Math.floor(video.duration * 100) / 100 : 30;
    if (length <= 0) return;
    for (const input of [left, right, startSec, endSec]) input.max = length;
    render(0, Math.min(length, 10));
    play.disabled = !valid;
    hint.textContent = valid
      ? "Sarı bölümü kaydır veya uçlarını sürükle. Yalnızca seçtiğin kısım yayınlanır."
      : "Tarayıcı önizleyemiyor. Videonun süresine göre başlangıç ve bitişi elle gir.";
    box.disabled = false;
  }
  box.disabled = true;
  video.addEventListener("loadedmetadata", init, { once: true });
  video.addEventListener("error", init, { once: true });
  if (video.readyState || video.error) init();
  return box;
}
