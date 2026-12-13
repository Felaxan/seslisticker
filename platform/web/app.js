import { setupTrim } from "./trim.js";
import { album, companion, countdown, playerEffects, react } from "./motion.js";

const $ = (s) => document.querySelector(s);
const main = $("main"),
  modal = $("dialog");
const [, page = "", rawId = ""] = location.pathname.split("/");
const id = decodeURIComponent(rawId);
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const ICONS = {
  wrench:
    '<path d="M20 7a6 6 0 0 1-7.6 7.2l-6 6a2 2 0 1 1-2.8-2.8l6-6A6 6 0 0 1 17 4l-4 4 3 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  play: '<path d="M7 5.5v13l11-6.5-11-6.5z" fill="currentColor"/>',
  heart:
    '<path d="M12 20.5s-7.2-4.6-9.2-9C1.4 8.3 3.3 5 6.8 5c2 0 3.6 1.1 5.2 2.9C13.6 6.1 15.2 5 17.2 5c3.5 0 5.4 3.3 4 6.5-2 4.4-9.2 9-9.2 9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  heartFilled:
    '<path d="M12 20.5s-7.2-4.6-9.2-9C1.4 8.3 3.3 5 6.8 5c2 0 3.6 1.1 5.2 2.9C13.6 6.1 15.2 5 17.2 5c3.5 0 5.4 3.3 4 6.5-2 4.4-9.2 9-9.2 9z" fill="currentColor"/>',
  volumeOn:
    '<path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  volumeOff:
    '<path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  soundWave:
    '<path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  verified:
    '<path d="M12 2l2.6 2.1 3.3-.4 1.1 3.1 2.8 1.8-.9 3.2.9 3.2-2.8 1.8-1.1 3.1-3.3-.4L12 22l-2.6-2.1-3.3.4-1.1-3.1-2.8-1.8.9-3.2-.9-3.2 2.8-1.8 1.1-3.1 3.3.4L12 2z" fill="currentColor"/><path d="M8.8 12.2l2.1 2.1 4.4-4.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  close:
    '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  download:
    '<path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  share:
    '<circle cx="18" cy="5" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="6" cy="12" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="19" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.3 10.9l7.4-4.6M8.3 13.1l7.4 4.6" stroke="currentColor" stroke-width="2"/>',
  whatsapp:
    '<path d="M12 3a9 9 0 0 0-7.8 13.4L3 21l4.8-1.2A9 9 0 1 0 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9.4 9.2c.2-.4.5-.5.8-.3l1.1.8c.2.2.3.5.1.8l-.4.7c.5.9 1.3 1.7 2.2 2.2l.7-.4c.3-.2.6-.1.8.1l.8 1.1c.2.3.1.6-.3.8-.8.5-2 .6-3.4-.2-1.6-.9-2.8-2.1-3.6-3.7-.6-1.1-.4-1.6.2-1.9z" fill="currentColor"/>',
  plus: '<path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  check:
    '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
  flag: '<path d="M5 21V4m0 0h11l-2 4.5L16 13H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  prev: '<path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  next: '<path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  bookmark:
    '<path d="M6 4h12v17l-6-4-6 4V4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  trophy:
    '<path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5a2 2 0 0 0 0 4h3M16 6h3a2 2 0 0 1 0 4h-3M12 13v5M8 20h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  refresh:
    '<path d="M20 11a8 8 0 1 0 2 5.3M20 4v7h-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  swords:
    '<path d="M5 19l6-6m-4-8l12 12M19 5l-6 6m4 8L5 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  upload:
    '<path d="M12 16V4m0 0l-4.5 4.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
};

const ico = (name, cls = "") =>
  `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;

let data,
  visible = [],
  toastTimer,
  scrollObserver,
  reelObserver,
  userUnmuted = false,
  hoverTimer,
  activeHoverPoster;

function toast(text) {
  $("aside").textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("aside").textContent = ""), 4000);
}
window.onunhandledrejection = (e) => {
  react("oops");
  toast(e.reason?.message || "Bir hata oluştu.");
};

async function api(url, body) {
  const res = await fetch(
    url,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Platform": "1" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const value = await res.json();
  if (!res.ok) throw Error(value.error || "İşlem başarısız.");
  return value;
}
const action = (op, b = {}) => api("/action/" + op, b);
const input = (key, label, value = "", type = "text", extra = "") =>
  `<label>${label}<input type="${type}" name="${key}" value="${esc(value)}" ${extra}></label>`;
const checkBox = (key, label, value) =>
  `<label class="inline"><input type="checkbox" name="${key}" ${value ? "checked" : ""}> ${label}</label>`;
const options = (arr, selected) =>
  arr
    .map(
      (v) => `<option ${v === selected ? "selected" : ""}>${esc(v)}</option>`,
    )
    .join("");
const btn = (text, op, key = "", style = "") =>
  `<button type="button" class="${style}" data-op="${op}" data-id="${esc(key)}">${text}</button>`;
const form = (op, content, label = "Kaydet", key = "") =>
  `<form data-op="${op}" data-id="${esc(key)}">${content}<button class="primary">${label}</button></form>`;
const media = (c) => "/media/" + c.id + "/video";
const title = (c) => esc(c.title);
const creator = (c) =>
  c.name
    ? `<a href="/profil/${c.creator}">${esc(c.name)}${c.verified ? ` <span class="verified-badge" title="Doğrulanmış üretici">${ico("verified")}</span>` : ""}</a>`
    : esc(c.nick || "Anonim");

const tools = {
  qr: "QR kod oluşturucu",
  compressImage: "Fotoğraf sıkıştırıcı",
  resize: "Fotoğraf boyutlandırıcı",
  meme: "Caps oluşturucu",
  nick: "Şekilli nick",
  wa: "WhatsApp mesajı",
  compress: "Video sıkıştırıcı",
  format: "Video dönüştürücü",
  gif: "GIF oluşturucu",
  text: "Görsele yazı ekle",
};
const split = (v) =>
  (v || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
const categories = () => [
  ...new Set([
    ...split(data.settings.categories || "Tepki,Hayvanlar,Oyun,Spor"),
    ...data.clips.map((c) => c.category),
  ]),
];
const tags = () => [
  ...new Set([
    ...split(data.settings.tags),
    ...data.clips.flatMap((c) => split(c.tags)),
  ]),
];
const empty = (text) => `<div class="empty"><div>${text}</div></div>`;

function comicHeading(text, icon) {
  return `<div class="comic-heading"><h1>${esc(text)}</h1><span class="comic-mark" aria-hidden="true">${ico(icon)}</span></div>`;
}

const stickerShareText = (c) =>
  `🔊 "${c.title}" sesli sticker'ını dinle ve indir 👇 ${location.origin}/sticker/${c.id}`;
const battleShareText = (a, b) =>
  `⚔️ Sence hangisi daha komik? Ben oyumu verdim, sıra sende 👉 ${location.origin}/battle?a=${encodeURIComponent(a.id)}&b=${encodeURIComponent(b.id)}`;
const share = (url, customText = "") => {
  const fullUrl = location.origin + url;
  const waText = customText || fullUrl;
  return `<a class="pill wa-btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(waText)}">${ico("whatsapp")} WhatsApp'ta paylaş</a><button type="button" data-op="share" data-id="${esc(url)}" data-text="${esc(customText)}">${ico("share")} Paylaş</button>`;
};

const likeLabel = (c) =>
  `${ico(c.liked ? "heartFilled" : "heart", c.liked ? "liked-ico" : "")}<span>${c.likes}</span>`;

const card = (c) =>
  `<article class="sticker-card"><button type="button" class="poster" data-op="play" data-id="${c.id}" aria-label="${title(c)} oynat"><img loading="lazy" decoding="async" src="/media/${c.id}/cover" alt="${title(c)}"><span class="sound-badge" aria-hidden="true">${c.hasAudio === 0 ? "Sessiz" : c.hasAudio === 1 ? ico("soundWave") + " Sesli" : "Sticker"}</span><b class="dur-badge">${ico("play")} ${Math.ceil(c.duration)} sn</b></button><div class="row card-head"><strong><a href="/sticker/${c.id}" data-op="play" data-id="${c.id}">${title(c)}</a></strong><button type="button" class="like-btn ${c.liked ? "is-liked" : ""}" data-op="like" data-id="${c.id}" aria-label="Beğen">${likeLabel(c)}</button></div><small class="card-meta">${creator(c)} · ${c.views} izlenme · ${c.downloads || 0} indirme</small></article>`;

function renderSkeleton() {
  const cards = Array.from(
    { length: 8 },
    () =>
      `<article class="sticker-card skel-card" aria-hidden="true"><div class="skel skel-poster"></div><div class="skel skel-line"></div><div class="skel skel-line short"></div></article>`,
  ).join("");
  main.innerHTML = `<div class="skel-hero skel" aria-hidden="true"></div><section id="grid">${cards}</section>`;
}

function clearHoverPreview() {
  clearTimeout(hoverTimer);
  if (activeHoverPoster) {
    const vid = activeHoverPoster.querySelector("video.hover-preview");
    if (vid) {
      vid.pause();
      vid.removeAttribute("src");
      vid.load();
      vid.remove();
    }
    activeHoverPoster.classList.remove("is-previewing");
    activeHoverPoster = null;
  }
}

const canHover = () =>
  window.matchMedia &&
  window.matchMedia("(hover: hover) and (pointer: fine)").matches;

function bindHoverPreview(container) {
  if (!canHover() || !container) return;
  container.onmouseover = (e) => {
    const poster = e.target.closest(".poster[data-id]");
    if (!poster || poster === activeHoverPoster) return;
    clearHoverPreview();
    const key = poster.dataset.id;
    hoverTimer = setTimeout(() => {
      if (!poster.isConnected) return;
      activeHoverPoster = poster;
      const vid = document.createElement("video");
      vid.className = "hover-preview";
      vid.src = "/media/" + key + "/video";
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.preload = "auto";
      poster.appendChild(vid);
      poster.classList.add("is-previewing");
      vid.play().catch(() => {});
    }, 300);
  };
  container.onmouseout = (e) => {
    const poster = e.target.closest(".poster[data-id]");
    if (!poster) return;
    if (e.relatedTarget && poster.contains(e.relatedTarget)) return;
    if (poster === activeHoverPoster) clearHoverPreview();
    else clearTimeout(hoverTimer);
  };
}

function grid(items) {
  visible = items;
  let limit = 16;
  if (scrollObserver) scrollObserver.disconnect();
  clearHoverPreview();
  function draw(start = 0) {
    const gridEl = $("#grid");
    if (!start) gridEl.replaceChildren();
    const markup = items.length
      ? items.slice(start, limit).map(card).join("")
      : empty('Burada henüz sticker yok. <a href="/yukle">Video yükle ↗</a>');
    gridEl.insertAdjacentHTML("beforeend", markup);
    bindHoverPreview(gridEl);
    const more = $("#more");
    more.hidden = limit >= items.length;
  }
  const loadMore = () => {
    if (limit >= items.length) return;
    const start = limit;
    limit += 16;
    draw(start);
  };
  $("#more").onclick = loadMore;
  if ("IntersectionObserver" in window) {
    scrollObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMore();
      },
      { rootMargin: "240px" },
    );
    scrollObserver.observe($("#more"));
  }
  draw();
}

const gallery =
  '<section id="grid"></section><button id="more">Daha fazla göster</button>';

// Sesli sticker WhatsApp'a kanal üzerinden gider: bot seçilen stickerı kanala bir kez gönderir.
const channelUrl = () => data.settings.channel || "";
const channelReady = (c) => channelUrl() && (c.inChannel || c.channelPick);
function channelAction(c, rail = false) {
  if (!channelReady(c)) return "";
  if (!c.inChannel) {
    return rail
      ? `<span class="rail-btn wa-get is-pending" aria-label="WhatsApp kanalına ekleniyor">${ico("whatsapp")}<span>Yakında</span></span>`
      : `<span class="pill wa-get is-pending">${ico("whatsapp")} Kanala ekleniyor</span>`;
  }
  return rail
    ? `<a class="rail-btn primary wa-get" href="${esc(channelUrl())}" target="_blank" rel="noopener" aria-label="Kanalda aç ve ilet">${ico("whatsapp")}<span>Kanal</span></a>`
    : `<a class="primary wa-get" href="${esc(channelUrl())}" target="_blank" rel="noopener">${ico("whatsapp")} Kanalda aç ve ilet</a>`;
}
const channelHint = (c) =>
  c.inChannel
    ? "Kanalda bu sticker'a basılı tut, <b>İlet</b>'e dokun ya da <b>Favorilere ekle</b>. Sesiyle birlikte gider."
    : "Bu sticker kısa süre içinde WhatsApp kanalına eklenecek.";

function home(preset = {}) {
  const s = data.settings;
  const initialQ = new URLSearchParams(location.search).get("q") || "";
  let selectedCategory = preset.category || "";
  const cats = categories();
  const heading = preset.category
    ? `${comicHeading(preset.category + " Stickerları", "play")}<p><a href="/">← Tüm arşiv</a></p>`
    : preset.tag
      ? `${comicHeading("#" + preset.tag + " Stickerları", "soundWave")}<p><a href="/">← Tüm arşiv</a></p>`
      : `<div class="hero hero-compact"><div class="hero-copy"><h1>${esc(s.headline || "Tepkini seç,\nsesini aç!").replace("\n", "<br>")}</h1><div class="hero-cta"><a class="dark" href="/yukle">${ico("plus")} Sticker yükle</a><a class="pill" href="/battle">${ico("swords")} Sticker Battle</a></div></div><div class="art" aria-hidden="true"><i>✦</i><div class="face"><b></b></div><em>♪</em></div></div>`;
  const chipHtml = [
    `<button type="button" class="cat-chip ${!selectedCategory ? "selected" : ""}" data-cat="">Tümü</button>`,
    ...cats.map(
      (c) =>
        `<button type="button" class="cat-chip ${selectedCategory === c ? "selected" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`,
    ),
  ].join("");

  main.innerHTML = `${heading}
 ${s.ad ? `<a class="ad" href="${esc(s.link)}" target="_blank" rel="noopener sponsored">Reklam · ${esc(s.ad)}</a>` : ""}
 <div class="row archive-head"><h2>Sticker arşivi</h2><input id="search" type="search" value="${esc(initialQ)}" placeholder="Başlık, açıklama veya etiket ara" aria-label="Sticker ara"></div>
 <div class="cat-chips" id="cat-chips" role="tablist" aria-label="Kategoriler">${chipHtml}</div>
 <div class="filters"><div id="sort">${["Yeni", "Popüler", "Trend", "En beğenilen", "Öne çıkan"].map((v, i) => `<button type="button" class="${i ? "" : "selected"}">${v}</button>`).join("")}</div>
 <select id="tag" aria-label="Etiket"><option value="">Tüm etiketler</option>${options(tags(), preset.tag)}</select></div>${gallery}`;

  const sortMenu = document.createElement("select");
  sortMenu.id = "sort-menu";
  sortMenu.setAttribute("aria-label", "Sıralama");
  const sortButtons = [...document.querySelectorAll("#sort button")];
  for (const button of sortButtons) sortMenu.add(new Option(button.textContent));
  $("#sort").after(sortMenu);
  function filter() {
    const sort = sortMenu.value;
    sortButtons.forEach((button) => button.classList.toggle("selected", button.textContent === sort));
    const q = $("#search")
      .value.toLocaleLowerCase("tr")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const items = data.clips.filter(
      (c) =>
        (!selectedCategory || c.category === selectedCategory) &&
        (!$("#tag").value || split(c.tags).includes($("#tag").value)) &&
        q.every((w) =>
          [c.title, c.description, c.tags, c.category]
            .join(" ")
            .toLocaleLowerCase("tr")
            .includes(w),
        ) &&
        (sort !== "Öne çıkan" || c.featured),
    );
    const rank = (c) =>
      ({
        Popüler:
          c.promoted * 1e10 + c.views + c.likes * 2 + (c.downloads || 0) * 2,
        Trend: c.trend,
        "En beğenilen": c.likes,
      })[sort] ?? c.published;
    grid(items.sort((a, b) => rank(b) - rank(a) || b.published - a.published));
  }
  $("#cat-chips").onclick = (e) => {
    const chip = e.target.closest(".cat-chip");
    if (!chip) return;
    selectedCategory = chip.dataset.cat || "";
    $("#cat-chips")
      .querySelectorAll(".cat-chip")
      .forEach((b) => b.classList.toggle("selected", b === chip));
    filter();
  };
  $("#sort").onclick = (e) => {
    if (e.target.tagName === "BUTTON") {
      sortMenu.value = e.target.textContent;
      filter();
    }
  };
  main.oninput = filter;
  filter();
  if (page === "sticker") {
    if (data.clips.some((c) => c.id === id)) play(id);
    else toast("Sticker bulunamadı.");
  }
}

const isMobileViewport = () =>
  window.matchMedia && window.matchMedia("(max-width: 800px)").matches;

function collectionPanelHtml(key) {
  return data.name
    ? data.lists
        .filter((l) => l.owner === data.id)
        .map((l) =>
          btn(
            `${ico(l.items.includes(key) ? "check" : "plus")} ${title(l)}`,
            "item",
            l.id,
          ),
        )
        .join("") + ' <a href="/koleksiyonlar">Yeni koleksiyon ↗</a>'
    : loginLink;
}

function playMobileReels(key, list) {
  if (reelObserver) reelObserver.disconnect();
  const pos = Math.max(
    0,
    list.findIndex((x) => x.id === key),
  );
  const start = Math.max(0, pos - 6);
  const slice = list.slice(start, start + 24);
  modal.className = "player-modal reels-mode";
  modal.innerHTML = `<div class="reels-feed" id="reels-feed">${slice
    .map((c) => {
      const shareTxt = stickerShareText(c);
      return `<div class="reel-slide" data-clip="${c.id}">
        <video src="${media(c)}" poster="/media/${c.id}/cover" ${userUnmuted ? "" : "muted"} playsinline loop preload="metadata"></video>
        <button type="button" class="reel-close" data-op="close" aria-label="Kapat">${ico("close")}</button>
        <button type="button" class="sound-pill ${userUnmuted ? "is-unmuted" : ""}" data-op="sound" data-id="${c.id}">${ico(userUnmuted ? "volumeOff" : "volumeOn")}<span>${userUnmuted ? "Sessize al" : "Sesi Aç"}</span></button>
        <div class="reel-rail">
          <button type="button" class="rail-btn ${c.liked ? "is-liked" : ""}" data-op="like" data-id="${c.id}" aria-label="Beğen">${likeLabel(c)}</button>
          ${channelAction(c, true)}
          <a class="rail-btn ${c.inChannel && channelUrl() ? "" : "primary"}" href="/sound/${c.id}" download aria-label="Sticker indir">${ico("download")}<span>Sticker</span></a>
          <a class="rail-btn" href="/download/${c.id}" download aria-label="Videoyu indir">MP4</a>
          <a class="rail-btn wa-btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareTxt)}" aria-label="Bağlantıyı WhatsApp'ta paylaş">${ico("whatsapp")}<span>Gönder</span></a>
          <button type="button" class="rail-btn" data-op="share" data-id="/sticker/${c.id}" data-text="${esc(shareTxt)}" aria-label="Paylaş">${ico("share")}<span>Paylaş</span></button>
          <button type="button" class="rail-btn" data-op="report" data-id="${c.id}" aria-label="Bildir">${ico("flag")}</button>
        </div>
        <div class="reel-info">
          <strong>${title(c)}</strong>
          <p>${creator(c)} · <a href="/kategori/${encodeURIComponent(c.category)}">${esc(c.category)}</a></p>
          <small>${c.views} izlenme · ${c.downloads || 0} indirme</small>
          ${channelUrl() && c.inChannel ? `<small class="reel-hint">${ico("whatsapp")} Kanal → stickera basılı tut, İlet ya da Favorilere ekle</small>` : ""}
        </div>
      </div>`;
    })
    .join("")}</div>`;
  modal.dataset.key = key;
  if (!modal.open) modal.showModal();
  const feed = $("#reels-feed");
  const targetSlide = feed.querySelector(`[data-clip="${key}"]`);
  if (targetSlide) targetSlide.scrollIntoView({ behavior: "instant" });

  reelObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const slide = entry.target;
        const vid = slide.querySelector("video");
        if (!vid) continue;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          modal.dataset.key = slide.dataset.clip;
          vid.muted = !userUnmuted;
          const sp = slide.querySelector(".sound-pill");
          if (sp) {
            sp.classList.toggle("is-unmuted", !vid.muted);
            sp.innerHTML = `${ico(vid.muted ? "volumeOn" : "volumeOff")}<span>${vid.muted ? "Sesi Aç" : "Sessize al"}</span>`;
          }
          vid.play().catch(() => {
            vid.muted = true;
            vid.play().catch(() => {});
          });
        } else {
          vid.pause();
        }
      }
    },
    { root: feed, threshold: [0.2, 0.65] },
  );
  feed.querySelectorAll(".reel-slide").forEach((s) => reelObserver.observe(s));

  modal.onclose = () => {
    if (reelObserver) reelObserver.disconnect();
    modal.className = "";
    modal.innerHTML = "";
    if (page === "sticker") history.replaceState(null, "", "/");
  };
}

function play(key) {
  clearHoverPreview();
  const index = visible.findIndex((c) => c.id === key);
  const c = index >= 0 ? visible[index] : data.clips.find((x) => x.id === key);
  if (!c) return;
  const list = index >= 0 ? visible : data.clips;

  if (isMobileViewport()) {
    return playMobileReels(key, list);
  }

  const pos = list.findIndex((x) => x.id === key);
  const adjacent = (n) => list[(pos + n + list.length) % list.length].id;
  const tagLinks = split(c.tags)
    .map((t) => `<a href="/etiket/${encodeURIComponent(t)}">#${esc(t)}</a>`)
    .join(" ");
  const shareTxt = stickerShareText(c);
  modal.className = "player-modal";
  modal.innerHTML = `<div class="row player-top"><strong>${title(c)}</strong><button type="button" class="icon-close" data-op="close" aria-label="Kapat">${ico("close")}</button></div>
 <div class="player-stage">
  <video src="${media(c)}" poster="/media/${c.id}/cover" ${userUnmuted ? "" : "muted"} playsinline autoplay controls loop></video>
  <div class="tap-surface" aria-hidden="true"></div>
  <button type="button" class="sound-pill ${userUnmuted ? "is-unmuted" : ""}" data-op="sound">${ico(userUnmuted ? "volumeOff" : "volumeOn")}<span>${userUnmuted ? "Sessize al" : "Sesi Aç"}</span></button>
 </div>
 <div class="row player-nav">${btn(`${ico("prev")} Önceki`, "play", adjacent(-1), "ghost-btn")}${btn(`Sonraki ${ico("next")}`, "play", adjacent(1), "ghost-btn")}</div>
 <p class="player-meta">${creator(c)} · <a href="/kategori/${encodeURIComponent(c.category)}">${esc(c.category)}</a> ${tagLinks ? "· " + tagLinks : ""}</p>
 ${c.description ? `<p class="player-desc">${esc(c.description)}</p>` : ""}
 <p class="player-stats"><small>${c.views} izlenme · ${c.downloads || 0} indirme</small></p>
 <div class="actions player-actions">
  ${channelAction(c)}
  <a class="${c.inChannel && channelUrl() ? "pill" : "primary"}" href="/sound/${c.id}" download>${ico("download")} Sticker indir</a>
  <a class="pill" href="/download/${c.id}" download>MP4</a>
  <button type="button" class="like-btn ${c.liked ? "is-liked" : ""}" data-op="like" data-id="${key}">${likeLabel(c)}</button>
  ${share("/sticker/" + key, shareTxt)}
  ${btn(`${ico("flag")} Bildir`, "report", key, "ghost-btn")}
 </div>
 ${channelReady(c) ? `<p class="wa-hint">${channelHint(c)}</p>` : ""}
 <details class="player-collections"><summary>${ico("bookmark")} Koleksiyona ekle</summary><div class="collection-list">${collectionPanelHtml(key)}</div></details>`;
  modal.dataset.key = key;
  if (!modal.open) modal.showModal();
  const vid = modal.querySelector("video");
  if (vid && userUnmuted) {
    vid.play().catch(() => {
      vid.muted = true;
      userUnmuted = false;
      const sp = modal.querySelector(".sound-pill");
      if (sp) {
        sp.classList.remove("is-unmuted");
        sp.innerHTML = `${ico("volumeOn")}<span>Sesi Aç</span>`;
      }
      vid.play().catch(() => {});
    });
  }
  modal.onclose = () => {
    modal.className = "";
    modal.innerHTML = "";
    if (page === "sticker") history.replaceState(null, "", "/");
  };
  modal.onkeydown = (e) => {
    if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      play(adjacent(e.key === "ArrowLeft" ? -1 : 1));
    }
  };
}

document.addEventListener(
  "play",
  (e) => {
    const v = e.target;
    if (v.classList.contains("hover-preview")) return;
    document.querySelectorAll("video").forEach((other) => {
      if (other !== v) other.pause();
    });
    if (v.src.includes("/media/") && !v.dataset.seen && page !== "admin") {
      v.dataset.seen = "1";
      action("view", { id: v.src.split("/").at(-2) }).catch(() => {});
    }
  },
  true,
);
document.onvisibilitychange = () => {
  if (document.hidden)
    document.querySelectorAll("video").forEach((v) => v.pause());
};

function stats(entries) {
  return `<dl class="metrics">${Object.entries(entries)
    .map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`)
    .join("")}</dl>`;
}
function listEditor(list) {
  const label = list ? "Düzenle" : "Koleksiyon oluştur";
  return `<button class="dark" popovertarget="editor">${ico(list ? "bookmark" : "plus")} ${label}</button>
 <div popover id="editor"><div class="row"><h2>${label}</h2><button aria-label="Kapat" popovertarget="editor">${ico("close")}</button></div>${listForm(list)}</div>`;
}
function collections() {
  const mine = data.lists.filter((l) => l.owner === data.id);
  const others = data.lists.filter((l) => l.owner !== data.id);
  main.innerHTML = `<div class="mast"><div><h1>Koleksiyonlar</h1><p>Sticker oynatıcısındaki yer imiyle favorilerini bir araya getir.</p></div>${data.name ? listEditor() : loginLink}</div>
 ${mine.length ? `<h2>Koleksiyonlarım</h2>${lists(mine)}` : ""}
 <h2>Keşfet</h2>${lists(others)}`;
}
function lists(items) {
  if (!items.length)
    return empty("Henüz koleksiyon yok. <a href='/'>Sticker keşfet ↗</a>");
  return `<section class="shelves">${items
    .map(
      (l) => `<a class="shelf" href="/koleksiyon/${l.id}">
 <div class="covers">${
   l.items
     .slice(0, 3)
     .map((key) => `<img loading="lazy" src="/media/${esc(key)}/cover" alt="">`)
     .join("") || ico("bookmark")
 }</div>
 <div><strong>${title(l)}</strong><p>${esc(l.description)}</p><small>${l.items.length} sticker · ${esc(l.name)}${l.public ? "" : " · Özel"}</small></div></a>`,
    )
    .join("")}</section>`;
}
const listForm = (l = {}) =>
  form(
    "list",
    input(
      "title",
      "Koleksiyon adı",
      l.title,
      "text",
      'required maxlength="90"',
    ) +
      input(
        "description",
        "Açıklama",
        l.description,
        "text",
        'maxlength="500"',
      ) +
      checkBox("public", "Herkese açık", l.public),
    "Kaydet",
    l.id,
  );
const loginLink = '<a class="pill" href="/hesap">Üye girişi yap ↗</a>';

async function profile() {
  const p = await api("/profiles/" + id);
  const items = data.clips.filter((c) => c.creator === id);
  const sum = (k) => items.reduce((s, c) => s + (c[k] || 0), 0);
  const covers = {
    mint: "Nane",
    orbit: "Galaksi",
    sunset: "Gün batımı",
    comic: "Pop",
  };
  const badges = [
    items.length && "★ İlk yayın",
    items.length >= 5 && "◆ Üretken",
    sum("likes") >= 10 && "♥ Sevilen",
    sum("wins") >= 3 && "♛ Arena yıldızı",
    sum("views") >= 100 && "✦ 100 izlenme",
  ].filter(Boolean);
  main.innerHTML = `<div class="mast identity"><div class="person">${p.avatar ? `<img class="avatar" src="${esc(p.avatar)}" alt="">` : `<span class="avatar">${esc(Array.from(p.name)[0])}</span>`}<h1>${esc(p.name)}${p.verified ? ico("verified") : ""}</h1></div>
 ${id === data.id ? `<label class="picker dark">${ico("upload")} Fotoğraf seç<input type="file" name="avatar" accept="image/*"></label>` : btn(data.following.includes(id) ? "Takibi bırak" : "Takip et", "follow", id, "dark")}</div>
 ${stats({ Takipçi: `<span id="follower-count">${p.followers}</span>`, İzlenme: sum("views"), Beğeni: sum("likes"), İndirme: sum("downloads") })}
 <h2>Koleksiyonlar</h2>${lists(data.lists.filter((l) => l.owner === id))}<h2>Sticker’lar</h2>${gallery}`;
  const identity = $(".identity");
  identity.dataset.cover = p.theme || "mint";
  if (badges.length)
    identity.insertAdjacentHTML(
      "afterend",
      `<div class="awards">${badges.map((label) => `<span>${label}</span>`).join("")}</div>`,
    );
  grid(items);
  if (id === data.id) {
    identity.insertAdjacentHTML(
      "beforeend",
      `<label>Kapak seç<select id="cover-theme">${Object.entries(covers)
        .map(
          ([key, label]) =>
            `<option value="${key}" ${key === identity.dataset.cover ? "selected" : ""}>${label}</option>`,
        )
        .join("")}</select></label>`,
    );
    const select = $("#cover-theme");
    select.onchange = async () => {
      select.disabled = true;
      try {
        await action("cover", { theme: select.value });
        identity.dataset.cover = select.value;
        toast("Kapak kaydedildi.");
      } finally {
        select.value = identity.dataset.cover;
        select.disabled = false;
      }
    };
    $("[name=avatar]").onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 200;
      const side = Math.min(image.width, image.height);
      canvas
        .getContext("2d")
        .drawImage(
          image,
          (image.width - side) / 2,
          (image.height - side) / 2,
          side,
          side,
          0,
          0,
          200,
          200,
        );
      image.close();
      await action("avatar", { avatar: canvas.toDataURL("image/jpeg", 0.8) });
      location.reload();
    };
  }
}

function account() {
  $("header").innerHTML = `<nav aria-label="Hesap menüsü">
    <a class="brand" href="/">sticker<span>pop</span></a>
    <button type="button" id="sky-motion" hidden></button>
    <a class="return-home" href="/">${ico("prev")} Keşfet</a>
  </nav>`;
  const total = (key) => data.mine.reduce((sum, c) => sum + (c[key] || 0), 0);
  const credentials =
    input(
      "name",
      "Kullanıcı adı",
      "",
      "text",
      'required autocomplete="username"',
    ) +
    input(
      "password",
      "Parola",
      "",
      "password",
      'required minlength="8" autocomplete="current-password"',
    );
  main.innerHTML = `<canvas id="cosmos" aria-hidden="true"></canvas>
  <div class="account-layout">
 <div class="passport">
 ${
   data.name
     ? `<div class="mast"><h1>${esc(data.name)}</h1><a class="dark" href="/profil/${data.id}">Profilim ↗</a></div>`
     : `<div class="auth"><h1>Hesabım</h1><div class="switch"><button aria-pressed="true" value="login">Giriş yap</button><button aria-pressed="false" value="register">Kayıt ol</button></div>
 ${form("login", credentials, "Giriş yap")}
 ${data.googleEnabled ? '<a class="google-login" href="/auth/google">Google ile devam et</a>' : ""}
 ${location.search === "?google=error" ? '<small role="alert">Google ile giriş tamamlanamadı. Lütfen tekrar dene.</small>' : ""}
 <small>Misafir yüklemelerini bu tarayıcıdan izleyebilirsin. Kayıt olursan hesabına bağlanırlar.</small></div>`
 }
 ${data.name || data.admin ? btn("Çıkış yap", "logout") : ""}
 </div>
 <div class="orbit" aria-hidden="true"><canvas id="planet"></canvas></div>
 <div class="cargo">
 ${data.name || data.mine.length ? stats({ Yüklenen: data.mine.length, İzlenme: total("views"), Beğeni: total("likes"), İndirme: total("downloads") }) : ""}
 <div class="row"><h2>Yüklemelerim</h2><a class="dark" href="/yukle">${ico("plus")} Yükle</a></div>
 ${data.mine.length ? "<p>İndirdiğin .stickerpop dosyasını Sticker Stüdyosu’nda açabilirsin.</p>" : ""}
${
  data.mine
    .map(
      (c) =>
        `<article><div class="row"><strong>${c.status === "Yayında" ? `<a href="/sticker/${c.id}">${title(c)}</a>` : title(c)}</strong><b>${esc(c.status)}</b></div>${c.reason ? `<p>Ret nedeni: ${esc(c.reason)}</p>` : ""}<small>${esc(c.category || "Diğer")} · ${c.views || 0} izlenme · ${c.likes || 0} beğeni · ${c.downloads || 0} indirme · ${c.wins || 0} battle oyu</small><a class="mine-download" href="/sound/${c.id}" download>Sticker indir ↓</a></article>`,
    )
    .join("") || empty("Henüz yüklemen yok.")
}</div></div>`;
  import("./cosmos.js").then(({ startSky }) => startSky());
  for (const tab of document.querySelectorAll(".auth .switch button")) {
    tab.onclick = () => {
      const f = $(".auth form");
      f.dataset.op = tab.value;
      main.classList.toggle("joining", tab.value === "register");
      f.querySelector("button").textContent = tab.textContent;
      f.elements.password.autocomplete =
        tab.value === "login" ? "current-password" : "new-password";
      for (const other of tab.parentNode.children)
        other.setAttribute("aria-pressed", String(tab === other));
    };
  }
}

let currentBattle = null;

function renderBattleRank() {
  const rankEl = $("#rank");
  if (!rankEl) return;
  const top = [...data.clips]
    .filter((c) => c.wins > 0)
    .sort((a, b) => b.wins - a.wins)
    .slice(0, 10);
  if (!top.length) {
    rankEl.innerHTML = `<div class="battle-muted">Henüz oy kullanılmadı. İlk oyu veren sen ol.</div>`;
    return;
  }
  const maxWins = Math.max(1, top[0].wins);
  rankEl.innerHTML = `<ol class="rank-list">${top
    .map(
      (c, i) =>
        `<li>
          <span class="rank-num rank-${i + 1}">#${i + 1}</span>
          <a class="rank-title" href="/sticker/${c.id}">${title(c)}</a>
          <span class="rank-bar"><i style="width:${Math.round((c.wins * 100) / maxWins)}%"></i></span>
          <b class="rank-votes">${c.wins} oy</b>
        </li>`,
    )
    .join("")}</ol>`;
}

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function animateClash(arena) {
  if (reducedMotion.matches) return;
  const cards = arena.querySelectorAll(".duel-card");
  const vertical = matchMedia("(max-width: 800px)").matches;
  const axis = vertical ? "translateY" : "translateX";
  const gap = parseFloat(getComputedStyle(arena).gap);
  const impact = 270;
  cards.forEach((card, index) => {
    const side = index === 0 ? -1 : 1;
    card.animate(
      [
        {
          transform: `${axis}(${side * 120}%) rotate(${side * 6}deg)`,
          easing: "ease-in",
        },
        {
          transform: `${axis}(${(-side * gap) / 2}px)`,
          offset: 0.5,
          easing: "ease-out",
        },
        {
          transform: `${axis}(${side * 7}px) rotate(${side}deg)`,
          offset: 0.76,
        },
        { transform: "none" },
      ],
      impact * 2,
    );
  });
  arena.animate(
    {
      transform: [
        "none",
        "translate(-4px, 2px)",
        "translate(4px, -2px)",
        "translate(-2px, 1px)",
        "none",
      ],
    },
    { delay: impact, duration: 170 },
  );
}

function burstConfetti(card, compact = false) {
  if (reducedMotion.matches) return;
  const colors = ["#ffe133", "#ff506e", "#71ffdc", "#8856ff", "#fff"];
  const layer = document.createElement("div");
  layer.className = "confetti";
  layer.setAttribute("aria-hidden", "true");
  card.append(layer);
  const width = compact ? 115 : card.clientWidth;
  const height = compact ? 105 : card.clientHeight;
  const count = compact ? 12 : 38;
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("i");
    piece.style.background = colors[i % colors.length];
    layer.append(piece);
    const x = (Math.random() - 0.5) * width * 1.2;
    const y = -(0.2 + Math.random() * 0.4) * height;
    piece.animate(
      [
        { transform: "scale(0.4)", easing: "ease-out" },
        {
          transform: `translate(${x}px,${y}px) rotate(280deg)`,
          offset: 0.4,
          easing: "ease-in",
        },
        {
          transform: `translate(${x * 1.2}px,${height * 0.56}px) rotate(790deg)`,
          opacity: 0,
        },
      ],
      {
        duration: (compact ? 430 : 750) + Math.random() * 400,
        fill: "forwards",
      },
    );
  }
  setTimeout(() => layer.remove(), 1200);
}

function showBattleResult(a, b, result) {
  const duelEl = $("#duel");
  if (!duelEl) return;
  duelEl.querySelector(".round-clock")?.remove();
  const pctA = result.percent[a.id] ?? 50;
  const pctB = result.percent[b.id] ?? 50;
  const margin = result.votes[a.id] - result.votes[b.id];
  const leadingId = margin === 0 ? null : margin > 0 ? a.id : b.id;
  duelEl.querySelector(".vs-badge").textContent = margin === 0 ? "=" : "VS";

  duelEl.querySelectorAll(".duel-card").forEach((cardEl) => {
    const cid = cardEl.dataset.clip;
    const pct = result.percent[cid] ?? 50;
    const vCount = result.votes[cid] ?? 0;
    const isChosen = cid === result.winner;
    const isLeader = cid === leadingId;
    cardEl.classList.toggle("is-winner", isLeader);
    cardEl.classList.toggle("is-behind", !!leadingId && !isLeader);
    cardEl.classList.toggle("is-chosen", isChosen);
    const voteBtn = cardEl.querySelector('[data-op="vote"]');
    if (voteBtn) {
      voteBtn.disabled = true;
      voteBtn.innerHTML = isChosen
        ? `${ico("check")} Senin seçimin`
        : "Oy verildi";
    }
    const meter = cardEl.querySelector(".duel-meter");
    if (meter) {
      meter.hidden = false;
      meter.innerHTML = `<div class="meter-head"><strong>%${pct}</strong><span>${vCount} oy${isLeader ? " · Önde" : ""}</span></div><div class="meter-track"><div class="meter-fill" style="width:${pct}%"></div></div>`;
    }
    const stats = cardEl.querySelector(".duel-stats");
    const clipObj = data.clips.find((x) => x.id === cid);
    if (stats && clipObj) {
      stats.textContent = `Toplam ${clipObj.wins} oy`;
    }
  });

  if (leadingId) burstConfetti(duelEl.querySelector(".is-winner"));
  const postEl = $("#duel-post");
  if (postEl) {
    const shareTxt = battleShareText(a, b);
    const duelUrl = `/battle?a=${encodeURIComponent(a.id)}&b=${encodeURIComponent(b.id)}`;
    postEl.hidden = false;
    postEl.innerHTML = `<div class="duel-post-bar">
      <span><strong>${margin === 0 ? "Berabere" : `%${pctA} – %${pctB}`}</strong> · ${result.total} oy</span>
      ${result.streak > 1 ? `<strong class="streak">★ Seçimin üst üste ${result.streak} kez kazandı!</strong>` : ""}
      <div class="actions">
        <a class="pill wa-btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareTxt)}">${ico("whatsapp")} Bu düelloyu arkadaşına at</a>
        <button type="button" data-op="share" data-id="${esc(duelUrl)}" data-text="${esc(shareTxt)}">${ico("share")} Linki paylaş</button>
        <button type="button" class="primary" id="next-duel">Sonraki düello ${ico("next")}</button>
      </div>
    </div>`;
    $("#next-duel").onclick = () => currentBattle?.draw(false);
  }
}

const versus = '<div class="vs-badge" aria-hidden="true">VS</div>';

function battle() {
  main.innerHTML = `<div class="battle-top">
    <div class="battle-title">
      <h1>Sticker <em>Battle</em></h1>
    </div>
    <div class="actions battle-controls">
      <select id="cat" aria-label="Kategori"><option value="">Tüm kategoriler</option>${options(categories())}</select>
      <select id="kind" aria-label="Soru">${options(["Hangisi daha komik?", "Hangisi daha iyi?", "Hangisi daha kullanışlı?"])}</select>
      <div class="mode-switch">
        <button type="button" id="daily" class="selected">Günün düellosu</button>
        <button type="button" id="random">${ico("refresh")} Rastgele</button>
      </div>
    </div>
  </div>
  <div class="duel-wrap">
    <section id="duel" class="duel-arena"></section>
    <div id="duel-post" aria-live="polite" hidden></div>
    ${data.name ? "" : `<div class="battle-login-bar"><span>Oy vermek ve haftalık sıralamaya katılmak için giriş yap.</span><a class="dark" href="/hesap">Üye girişi yap ↗</a></div>`}
  </div>
  <div class="battle-board">
    <div class="battle-col">
      <div class="board-box">
        <h2>${ico("trophy")} Haftanın lideri</h2>
        <div id="winner"></div>
      </div>
      <div class="board-box">
        <h2>Başarı sıralaması</h2>
        <div id="rank"></div>
      </div>
    </div>
    <div class="board-box battle-suggest-box">
      <h2>Yarışma öner</h2>
      ${form("suggest", input("reason", "Bir sonraki düellonun sorusu ne olsun?", "", "text", 'required maxlength="400" placeholder="En iyi kedi tepkisi hangisi?"'), "Öneriyi gönder ↗")}
    </div>
  </div>`;

  function setMode(daily) {
    $("#daily").classList.toggle("selected", !!daily);
    $("#random").classList.toggle("selected", !daily);
  }

  function draw(daily, forcedPair = null) {
    setMode(daily && !forcedPair);
    const selectedCat = $("#cat").value;
    const pool = data.clips
      .filter((c) => !selectedCat || c.category === selectedCat)
      .sort((a, b) => a.id.localeCompare(b.id));
    const postEl = $("#duel-post");
    if (postEl) {
      postEl.hidden = true;
      postEl.innerHTML = "";
    }
    if (pool.length < 2) {
      currentBattle = null;
      $("#duel").innerHTML = `<div class="battle-empty">
        <div class="faceoff" aria-hidden="true">
          <div class="contender grin"><i></i><b></b></div>
          ${versus}
          <div class="contender joker"><i></i><b></b></div>
        </div>
        <div class="challenge">
        <div><strong>${pool.length ? "Rakip aranıyor!" : "İlk düelloyu başlat!"}</strong>
        <p>${selectedCat ? `“${esc(selectedCat)}” kategorisinde` : "Arenada"} kapışma için ${2 - pool.length} sticker daha gerekiyor.</p></div>
        <div class="actions">
          <a class="primary" href="/yukle">${ico("plus")} Sticker yükle</a>
          ${selectedCat ? '<button type="button" id="reset-cat">Tüm kategorileri göster</button>' : ""}
        </div></div>
      </div>`;
      if ($("#reset-cat")) {
        $("#reset-cat").onclick = () => {
          $("#cat").value = "";
          draw(true);
        };
      }
      return;
    }

    let a, b;
    if (forcedPair && forcedPair[0] && forcedPair[1]) {
      [a, b] = forcedPair;
    } else if (daily) {
      const n = pool.length;
      const seed = Number(data.today.replaceAll("-", ""));
      a = pool.splice(seed % n, 1)[0];
      b = pool[(seed * 7) % pool.length];
    } else {
      const prevIds = currentBattle
        ? [currentBattle.a.id, currentBattle.b.id].sort().join("|")
        : "";
      let chosen = null;
      for (let tries = 0; tries < 12; tries++) {
        const copy = [...pool];
        const c1 = copy.splice(Math.floor(Math.random() * copy.length), 1)[0];
        const c2 = copy[Math.floor(Math.random() * copy.length)];
        const pairKey = [c1.id, c2.id].sort().join("|");
        const already = data.voted.some(
          (v) => [v.a, v.b].includes(c1.id) && [v.a, v.b].includes(c2.id),
        );
        if (!already && pairKey !== prevIds) {
          chosen = [c1, c2];
          break;
        }
        if (!chosen && pairKey !== prevIds) chosen = [c1, c2];
      }
      [a, b] = chosen || [pool[0], pool[1]];
    }

    currentBattle = { a, b, draw };
    const prevVote = data.voted.find(
      (v) => [v.a, v.b].includes(a.id) && [v.a, v.b].includes(b.id),
    );
    const cardHtml = (c, other) =>
      `<article class="duel-card ${prevVote?.winner === c.id ? "is-chosen" : ""}" data-clip="${c.id}">
        <video playsinline controls preload="none" poster="/media/${c.id}/cover" src="${media(c)}"></video>
        <div class="duel-meter" hidden></div>
        <div class="row"><strong>${title(c)}</strong>
          <button type="button" data-op="vote" data-id="${c.id}" data-other="${other.id}" ${prevVote ? "disabled" : ""}>
          ${prevVote ? (prevVote.winner === c.id ? `${ico("check")} Senin seçimin` : "Oy verildi") : `${ico("heart")} Bunu seç`}</button>
        </div>
        <small class="duel-stats">Toplam ${c.wins} oy</small>
      </article>`;

    $("#duel").innerHTML = `${cardHtml(a, b)}${versus}${cardHtml(b, a)}`;
    animateClash($("#duel"));
    if (!prevVote) countdown($("#duel"));

    if (prevVote && postEl) {
      const shareTxt = battleShareText(a, b);
      const duelUrl = `/battle?a=${encodeURIComponent(a.id)}&b=${encodeURIComponent(b.id)}`;
      postEl.hidden = false;
      postEl.innerHTML = `<div class="duel-post-bar">
        <span>Bu düelloya bugün oy verdin.</span>
        <div class="actions">
          <a class="pill wa-btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareTxt)}">${ico("whatsapp")} Bu düelloyu arkadaşına at</a>
          <button type="button" data-op="share" data-id="${esc(duelUrl)}" data-text="${esc(shareTxt)}">${ico("share")} Linki paylaş</button>
          <button type="button" class="primary" id="next-duel">Sonraki düello ${ico("next")}</button>
        </div>
      </div>`;
      $("#next-duel").onclick = () => draw(false);
    }
  }

  $("#daily").onclick = () => draw(true);
  $("#random").onclick = () => draw(false);
  $("#cat").onchange = () => draw(false);

  const params = new URLSearchParams(location.search);
  const qa = params.get("a"),
    qb = params.get("b");
  const forcedA = qa && data.clips.find((c) => c.id === qa);
  const forcedB = qb && data.clips.find((c) => c.id === qb);
  if (forcedA && forcedB && forcedA.id !== forcedB.id) {
    draw(false, [forcedA, forcedB]);
  } else {
    draw(true);
  }

  const winner = data.clips.find((c) => c.id === data.weekly?.winner);
  $("#winner").innerHTML = winner
    ? `<a class="winner-card" href="/sticker/${winner.id}"><strong>${title(winner)}</strong><span>${data.weekly.total} oy</span></a>`
    : `<div class="battle-muted">Bu hafta henüz oy yok.</div>`;
  renderBattleRank();
}

function send(file, mode, fields, progress) {
  return new Promise((resolve, reject) => {
    if (data.preview && file.size > 4 * 1024 ** 2)
      return reject(Error("Test sürümünde en fazla 4 MB yükleyebilirsin."));
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.append(k, v);
    body.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/upload/" + mode);
    xhr.setRequestHeader("X-Platform", "1");
    xhr.responseType = "blob";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progress.value = (95 * e.loaded) / e.total;
    };
    xhr.upload.onload = () => progress.removeAttribute("value");
    xhr.onerror = () => reject(Error("Bağlantı kesildi."));
    xhr.onload = async () => {
      progress.value = 100;
      if (xhr.status === 200) resolve(xhr.response);
      else {
        try {
          reject(Error(JSON.parse(await xhr.response.text()).error));
        } catch {
          reject(Error("Yükleme başarısız."));
        }
      }
    };
    xhr.send(body);
  });
}

const videoTypes =
  'accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"';
function fields(c = {}) {
  return (
    input("title", "Başlık", c.title, "text", 'required maxlength="90"') +
    input("description", "Açıklama", c.description, "text", 'maxlength="600"') +
    input(
      "category",
      "Kategori",
      c.category,
      "text",
      'list="cats" maxlength="50"',
    ) +
    input(
      "tags",
      "Etiketler (virgülle)",
      c.tags,
      "text",
      'list="tags" maxlength="150"',
    )
  );
}
const suggestions = () =>
  `<datalist id="cats">${options(categories())}</datalist><datalist id="tags">${options(tags())}</datalist>`;

function upload() {
  main.innerHTML = `<div class="upload-wrap">
    <div class="upload-head">
      <h1>Sticker yükle</h1>
      <a class="pill" href="/hesap">Yüklemelerim ↗</a>
    </div>
    <div id="drop" class="upload-drop" role="button" tabindex="0" aria-label="Video dosyası seç veya sürükle">
      <span class="comic-mark" aria-hidden="true">${ico("upload")}</span>
      <strong>Videoları buraya bırak</strong>
      <span>Her videodan 10 saniyeye kadar bir bölüm seç.</span>
      <p class="drop-hint">MP4, MOV veya WebM · En fazla 3 dk ve ${data.preview ? 4 : 100} MB · 10 sn'lik bölümü sen seç</p>
      <button type="button" class="dark drop-pick" id="pick-files">${ico("plus")} Dosya seç</button>
      <input type="file" id="file-input" class="sr-file" multiple ${videoTypes}>
    </div>
    ${suggestions()}
    <div id="queue" class="upload-queue"></div>
    <div class="upload-footer">
      <p class="upload-terms">Yalnızca paylaşım hakkına sahip olduğun, kişilerin izinsiz görüntülerini içermeyen videolar yükle. Onaylanan videolar herkese açık olacak.</p>
      <label class="consent-box"><input type="checkbox" name="consent"><span>Koşulları kabul ediyorum ve videoların yayınlanmasına izin veriyorum.</span></label>
      <div class="upload-actions">
        <button type="button" class="primary upload-submit" id="send"><span>İncelemeye gönder</span></button>
        <span class="upload-count" id="queue-count"></span>
      </div>
    </div>
  </div>`;

  const queue = [];
  const dropEl = $("#drop");
  const fileInput = $("#file-input");
  const pickBtn = $("#pick-files");
  const sendBtn = $("#send");
  const countEl = $("#queue-count");

  function syncCount() {
    const pending = queue.filter((i) => i.row.isConnected && !i.sent).length;
    const total = queue.filter((i) => i.row.isConnected).length;
    countEl.textContent = total
      ? `${total} video seçildi${pending !== total ? ` · ${total - pending} gönderildi` : ""}`
      : "";
    sendBtn.querySelector("span").textContent = pending
      ? `İncelemeye gönder (${pending})`
      : "İncelemeye gönder";
  }

  function add(files) {
    for (const file of files) {
      if (file.size > 100 * 1024 ** 2 || !/\.(mp4|webm|mov)$/i.test(file.name)) {
        toast("Boyut (100 MB) veya biçim (MP4/MOV/WebM) uygun değil.");
        continue;
      }
      const sizeMb = (file.size / 1024 ** 2).toFixed(1);
      const row = document.createElement("form");
      row.className = "queue-item";
      row.innerHTML = `<div class="queue-media">
        <video controls playsinline preload="metadata" src="${URL.createObjectURL(file)}"></video>
        <div class="queue-filemeta"><span>${esc(file.name)}</span><b>${sizeMb} MB</b></div>
      </div>
      <div class="queue-fields">
        <div class="queue-grid">${fields({ title: file.name.replace(/\.[^.]+$/, "") })}${input("nick", "Takma ad", data.name || "", "text", 'maxlength="40"')}</div>
        <div class="queue-status">
          <progress value="0" max="100"></progress>
          <div class="row"><output></output><button type="button" class="remove-btn">${ico("close")} Kaldır</button></div>
        </div>
      </div>`;
      row.onsubmit = (e) => e.preventDefault();
      const trim = setupTrim(row);
      row.querySelector(".remove-btn").onclick = () => {
        row.querySelector("video").pause();
        URL.revokeObjectURL(row.querySelector("video").src);
        row.remove();
        syncCount();
      };
      $("#queue").append(row);
      if (!reducedMotion.matches) {
        const token = document.createElement("span");
        token.className = "portal-token";
        token.innerHTML = ico("play");
        dropEl.append(token);
        setTimeout(() => token.remove(), 800);
      }
      queue.push({ row, file, trim });
    }
    fileInput.value = "";
    syncCount();
  }

  pickBtn.onclick = (e) => {
    e.stopPropagation();
    fileInput.click();
  };
  dropEl.onclick = (e) => {
    if (e.target !== fileInput) fileInput.click();
  };
  dropEl.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  };
  fileInput.onchange = (e) => add(e.target.files);
  dropEl.ondragover = (e) => {
    e.preventDefault();
    dropEl.classList.add("is-dragging");
  };
  dropEl.ondragleave = () => dropEl.classList.remove("is-dragging");
  dropEl.ondrop = (e) => {
    e.preventDefault();
    dropEl.classList.remove("is-dragging");
    add(e.dataTransfer.files);
  };
  sendBtn.onclick = async () => {
    const active = queue.filter((i) => i.row.isConnected && !i.sent);
    if (!active.length) return toast("Önce en az bir video seç.");
    if (!$("[name=consent]").checked) return toast("Yayın iznini onayla.");
    sendBtn.disabled = true;
    for (const item of active) {
      const { row, file, trim } = item;
      if (!row.isConnected || item.sent || !row.reportValidity()) continue;
      const out = row.querySelector("output");
      out.className = "is-loading";
      react("waiting", 0);
      try {
        if (row.querySelector("video").duration > 180)
          throw Error("3 dakikayı aşan video.");
        if (trim.disabled) throw Error("Video bilgileri yükleniyor. Biraz sonra tekrar dene.");
        row.querySelector("video").pause();
        const fields = Object.fromEntries(new FormData(row));
        row.querySelectorAll("input,button,fieldset").forEach(el => el.disabled = true);
        out.value = "Seçilen bölüm sticker’a dönüştürülüyor…";
        const response = await send(
          file,
          "archive",
          { ...fields, consent: 1 },
          row.querySelector("progress"),
        );
        const saved = JSON.parse(await response.text());
        item.sent = true;
        out.className = "is-done";
        out.value = (saved.hasAudio ? "Sesli sticker" : "Sessiz sticker") + " hazır · İnceleniyor ✓";
        row.querySelector(".queue-status").insertAdjacentHTML("beforeend",
          `<a class="pill" href="/sound/${esc(saved.id)}" download>Sticker indir ↓</a>
          <small>.stickerpop dosyasını <a href="http://localhost:3030/" target="_blank" rel="noopener">yerel WhatsApp Stüdyosu</a> ile açıp gönderebilirsin.</small>`);
        react("happy");
        burstConfetti(row, true);
        syncCount();
      } catch (err) {
        out.className = "is-err";
        react("oops");
        out.value = err.message;
      } finally {
        row.querySelector(".remove-btn").disabled = false;
        if (!item.sent && row.elements.startSec.value) {
          row.querySelectorAll("input,button,fieldset").forEach(el => el.disabled = false);
        }
      }
    }
    sendBtn.disabled = false;
  };
}

async function manage() {
  const { clips, users, reports } = await api("/manage");
  const stats = {
    Toplam: clips.length,
    Bekleyen: clips.filter((c) => c.status === "İnceleniyor").length,
    Yayında: data.clips.length,
    İzlenme: data.clips.reduce((n, c) => n + c.views, 0),
    Beğeni: data.clips.reduce((n, c) => n + c.likes, 0),
    İndirme: data.clips.reduce((n, c) => n + (c.downloads || 0), 0),
    Bugün: clips.filter((c) =>
      new Date(c.created + 10800000).toISOString().startsWith(data.today),
    ).length,
    "Aktif (15 dk)": users.filter((u) => u.active > Date.now() - 900000).length,
  };
  const statuses = ["İnceleniyor", "Onaylandı", "Yayında", "Reddedildi"];
  const editor = (c) =>
    `<details id="c${c.id}"><summary>${title(c)} · ${esc(c.status)} (${c.views || 0} izlenme · ${c.likes || 0} beğeni · ${c.downloads || 0} indirme)</summary><video src="${media(c)}" playsinline controls preload="none"></video>${form("moderate", fields(c) + `<select name="status">${options(statuses, c.status)}</select>` + input("reason", "Red nedeni", c.reason) + checkBox("featured", "Öne çıkar", c.featured) + checkBox("promoted", "Popüler listesinde üste al", c.promoted) + checkBox("channelPick", c.inChannel ? "Kanalda paylaşıldı" : "WhatsApp kanalına gönder", c.channelPick || c.inChannel), "Kaydet", c.id)}${btn("Sil", "delete", c.id)}</details>`;
  const link = (c) => `<a href="#c${c.id}">${title(c)} ↗</a> `;
  const labels = {
    headline: "Ana sayfa başlığı",
    categories: "Kategoriler (virgülle)",
    tags: "Etiketler (virgülle)",
    channel: "WhatsApp sticker kanalı (whatsapp.com/channel/... bağlantısı)",
    title: "SEO başlığı",
    description: "SEO açıklaması",
    ad: "Reklam metni",
    link: "Reklam bağlantısı",
  };
  main.innerHTML = `<div class="row"><h1>Yönetim</h1><div class="actions"><a class="pill" href="/manage/backup">${ico("download")} Veritabanı yedeği indir</a>${btn("Çıkış", "logout")}</div></div><section>${Object.entries(
    stats,
  )
    .map(([k, v]) => `<article>${k}<h2>${v}</h2></article>`)
    .join("")}</section>${suggestions()}
 <div class="switch management">${Object.entries({
   videos: "Videolar",
   reports: "Bildirimler",
   users: "Kullanıcılar",
   settings: "Site ayarları",
 })
   .map(([k, v]) => `<button value="${k}">${v}</button>`)
   .join("")}</div>
 <div id="reports"><h2>Şikâyet ve öneriler</h2>${
   reports
     .map(
       (r) =>
         `<p>${clips
           .filter((c) => c.id === r.clip)
           .map(link)
           .join(
             "",
           )}${esc(r.reason)} ${r.done ? "<b>Sonuçlandı</b>" : btn("Sonuçlandır", "resolve", r.id)} ${clips.some((c) => c.id === r.clip) ? btn("İçeriği sil", "delete", r.clip) : ""}</p>`,
     )
     .join("") || empty("Bekleyen şikâyet veya öneri yok.")
 }
 </div><div id="videos"><h2>Videolar</h2>${statuses
   .map((s) =>
     clips
       .filter((c) => c.status === s)
       .map(editor)
       .join(""),
   )
   .join("")}
 </div><div id="users"><h2>Kullanıcılar</h2>${users
   .map(
     (u) =>
       `<details><summary>${esc(u.name || "Misafir " + u.id.slice(0, 6))} (${u.clipCount || 0} video)</summary>Son aktivite · ${new Date(u.active).toLocaleString("tr")}<p>${clips
         .filter((c) => c.owner === u.id)
         .map(link)
         .join(
           "",
         )}</p>${form("user", checkBox("blocked", "Engelle", u.blocked) + checkBox("verified", "Doğrula", u.verified), "Kaydet", u.id)}</details>`,
   )
   .join("")}
 </div><div id="settings"><h2>Site ayarları</h2>${form(
   "settings",
   Object.entries(labels)
     .map(([k, v]) => input(k, v, data.settings[k]))
     .join(""),
 )}</div>`;
  const tabs = document.querySelectorAll(".management button");
  function activate() {
    const hash = location.hash.slice(1);
    const target = document.getElementById(hash);
    const active = Array.from(tabs).some((tab) => tab.value === hash)
      ? hash
      : "videos";
    for (const tab of tabs) {
      tab.setAttribute("aria-pressed", String(tab.value === active));
      document.getElementById(tab.value).hidden = tab.value !== active;
    }
    if (target?.matches("#videos details")) {
      target.open = true;
      target.scrollIntoView();
    }
  }
  for (const tab of tabs) tab.onclick = () => (location.hash = tab.value);
  window.onhashchange = activate;
  if (!clips.length)
    $("#videos").insertAdjacentHTML("beforeend", empty("Henüz video yok."));
  activate();
}

const toolGroups = [
  [
    "Görsel",
    {
      compressImage: ["⇲", "JPEG kalitesini ayarla, dosyayı küçült."],
      resize: ["⤢", "Genişlik ve yüksekliği piksel olarak belirle."],
      meme: ["☺", "Fotoğrafın üstüne ve altına yazı koy."],
      text: ["T", "Yazının rengini ve yerini seç."],
    },
  ],
  [
    "Video",
    {
      compress: ["▶", "Videoyu daha küçük bir MP4 olarak kaydet."],
      format: ["⇆", "MP4 ve WebM arasında dönüştür."],
      gif: ["GIF", "Kısa videodan hareketli GIF yap."],
    },
  ],
  [
    "Mesaj ve paylaşım",
    {
      wa: [ico("whatsapp"), "Numarayı kaydetmeden sohbet başlat."],
      qr: ["▦", "Bir bağlantıyı veya metni QR koda çevir."],
      nick: ["Aa", "Takma adını farklı biçimlerde kopyala."],
    },
  ],
];
function toolMenu() {
  main.innerHTML = `${comicHeading("Ücretsiz araçlar", "wrench")}${toolGroups
    .map(
      ([group, items]) =>
        `<div class="tool-group"><h2>${group}</h2><div>${Object.entries(items)
          .map(
            ([key, [icon, desc]]) =>
              `<a href="/araclar/${key}"><i>${icon}</i><div><strong>${tools[key]}</strong><small>${desc}</small></div><b>↗</b></a>`,
          )
          .join("")}</div></div>`,
    )
    .join("")}`;
}
function tool() {
  main.dataset.tool = id;
  const video = ["compress", "format", "gif"].includes(id);
  const image = ["resize", "meme", "compressImage", "text"].includes(id);
  const file = video || image;
  const labels = {
    wa: "Ülke koduyla telefon numarası",
    nick: "Takma ad",
    qr: "Metin veya bağlantı",
  };
  main.innerHTML = `<a href="/araclar">← Araçlar</a>${comicHeading(tools[id], video ? "play" : image ? "heart" : "share")}<form id="tool">
 <div class="controls">
 ${file ? `<label class="picker pick-area">${ico("upload")}<strong>Dosya seç</strong><small>${video ? "MP4, MOV, WebM · 100 MB · 60 sn" : "Görsel cihazında işlenir."}</small><input name="source" type="file" ${video ? videoTypes : 'accept="image/*"'} required></label>` : input("value", labels[id], "", "text", "required")}
 ${video ? "<small>Video sunucuda işlenir ve işlem bitince silinir.</small>" : ""}
 ${id === "format" ? '<select name="format"><option>mp4</option><option>webm</option></select>' : ""}
 ${id === "resize" ? input("width", "Genişlik (px)", 800, "number", 'min="1" max="4096" required') + input("height", "Yükseklik (px)", 800, "number", 'min="1" max="4096" required') : ""}
 ${id === "compressImage" ? input("quality", "Kalite (%)", 65, "range", 'min="5" max="100"') : ""}
 ${["text", "meme", "wa"].includes(id) ? input("caption", id === "wa" ? "Mesaj" : "Metin") : ""}
 ${id === "meme" ? input("bottom", "Alt metin") : ""}
 ${id === "text" ? input("color", "Renk", "#ffffff", "color") + input("position", "Dikey konum", 50, "range") : ""}
 <button class="primary">Oluştur</button><progress hidden max="100"></progress></div>
 <div class="workbench">
 ${file ? `<div><strong>Önizleme</strong><div class="stage" id="sourcePreview">${video ? "<video hidden playsinline controls></video>" : '<img hidden id="preview" alt="Seçilen görsel">'}</div></div>` : ""}
 <div><strong>Sonuç</strong><div class="stage" id="result" aria-live="polite"></div></div></div></form>`;
  const f = $("#tool"),
    result = $("#result"),
    progress = $("progress");
  let previous;
  if (file)
    f.elements.source.onchange = (e) => {
      const selected = e.target.files?.[0];
      if (!selected) return;
      if (previous) URL.revokeObjectURL(previous);
      previous = URL.createObjectURL(selected);
      const preview = $("#sourcePreview").firstElementChild;
      preview.src = previous;
      preview.hidden = false;
      $(".pick-area strong").textContent = selected.name;
      result.replaceChildren();
    };
  f.oninput = () => result.replaceChildren();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(f));
    progress.hidden = false;
    progress.value = 0;
    f.querySelector("button").disabled = true;
    react("waiting", 0);
    result.innerHTML = "";
    try {
      if (id === "wa") {
        const phone = b.value.replace(/\D/g, "");
        if (!/^\d{7,15}$/.test(phone)) throw Error("Numarayı kontrol edin.");
        result.innerHTML = `<a class="pill wa-btn" target="_blank" rel="noopener" href="https://wa.me/${phone}?text=${encodeURIComponent(b.caption || "")}">${ico("whatsapp")} WhatsApp’ta aç ↗</a>`;
        return;
      }
      if (id === "nick") {
        const styled = Array.from(b.value, (c) =>
          /[A-Za-z]/.test(c)
            ? String.fromCodePoint(
                0x1d400 + c.charCodeAt(0) - (c < "a" ? 65 : 71),
              )
            : c,
        ).join("");
        result.innerHTML = [
          styled,
          "✦ " + b.value + " ✦",
          "꧁ " + b.value + " ꧂",
        ]
          .map((n) => `<p>${esc(n)} ${btn("Kopyala", "copy")}</p>`)
          .join("");
        return;
      }
      let url,
        ext = "jpg";
      if (video) {
        const mode = b.format || id;
        ext = mode === "compress" ? "mp4" : mode;
        url = URL.createObjectURL(await send(b.source, mode, {}, progress));
      } else if (id === "qr") {
        const code = qrcode(0, "M");
        const utf8 = Array.from(new TextEncoder().encode(b.value), (x) =>
          String.fromCharCode(x),
        ).join("");
        code.addData(utf8, "Byte");
        code.make();
        url = code.createDataURL(6, 24);
        ext = "gif";
      } else {
        const bitmap = await createImageBitmap(b.source);
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
        const w = (canvas.width =
          Number(b.width) || Math.round(bitmap.width * scale));
        const h = (canvas.height =
          Number(b.height) || Math.round(bitmap.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(bitmap, 0, 0, w, h);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "bold " + Math.min(w / 11, h / 8) + "px sans-serif";
        ctx.fillStyle = b.color || "white";
        ctx.lineWidth = w / 100;
        for (const [text, y] of [
          [b.caption, (h * (b.position ?? 12)) / 100],
          [b.bottom, h * 0.88],
        ]) {
          if (text) {
            ctx.strokeText(text, w / 2, y, w * 0.95);
            ctx.fillText(text, w / 2, y, w * 0.95);
          }
        }
        url = canvas.toDataURL("image/jpeg", (b.quality || 92) / 100);
      }
      result.innerHTML = `${video && id !== "gif" ? `<video controls src="${url}"></video>` : `<img src="${url}" alt="Sonuç">`}<a class="pill" href="${url}" download="stickerpop.${ext}">${ico("download")} İndir</a>`;
    } finally {
      react(result.childElementCount ? "happy" : "oops");
      progress.value = 100;
      f.querySelector("button").disabled = false;
    }
  };
}

async function submit(f, op) {
  const body = Object.fromEntries(new FormData(f));
  for (const box of f.querySelectorAll("[type=checkbox]"))
    body[box.name] = box.checked;
  await action(op, { ...body, id: f.dataset.id });
  if (op === "admin") location.href = "/admin";
  else location.reload();
}
document.onsubmit = (e) => {
  const f = e.target;
  if (!f.dataset.op) return;
  e.preventDefault();
  submit(f, f.dataset.op);
};
document.onclick = async (e) => {
  const el = e.target.closest("[data-op]");
  if (!el) return;
  const { id: key, op } = el.dataset;
  if (op === "play") {
    e.preventDefault();
    return play(key);
  }
  if (el.tagName !== "BUTTON") return;
  if (op === "close") return modal.close();

  if (op === "sound") {
    const scope = el.closest(".reel-slide") || modal;
    const v = scope.querySelector("video");
    if (!v) return;
    v.muted = !v.muted;
    userUnmuted = !v.muted;
    el.classList.toggle("is-unmuted", !v.muted);
    el.innerHTML = `${ico(v.muted ? "volumeOn" : "volumeOff")}<span>${v.muted ? "Sesi Aç" : "Sessize al"}</span>`;
    return v.play().catch(() => {});
  }
  if (op === "copy" || op === "share") {
    const textToShare = el.dataset.text || "";
    const fullUrl = location.origin + key;
    if (op === "share" && navigator.share)
      return navigator
        .share({ text: textToShare || undefined, url: fullUrl })
        .catch(() => {});
    await navigator.clipboard.writeText(
      op === "share"
        ? textToShare || fullUrl
        : el.parentNode.firstChild.textContent.trim(),
    );
    return toast("Kopyalandı");
  }
  if (op === "report") {
    const reason = prompt("Bildirim nedeni");
    if (reason) {
      await action(op, { id: key, reason });
      toast("Bildirim alındı");
    }
    return;
  }
  if (op === "like") {
    const c = data.clips.find((c) => c.id === key);
    if (!c) return;
    const enabled = !c.liked;
    await action(op, { id: key, enabled });
    if (enabled !== !!c.liked) c.likes += enabled ? 1 : -1;
    c.liked = enabled;
    if (enabled) react("happy");
    document
      .querySelectorAll(`[data-op="like"][data-id="${key}"]`)
      .forEach((button) => {
        button.classList.toggle("is-liked", enabled);
        button.innerHTML = likeLabel(c);
      });
    if (enabled) burstConfetti(el, true);
    return;
  }
  if (op === "follow") {
    const enabled = !data.following.includes(key);
    await action(op, { id: key, enabled });
    data.following = enabled
      ? [...data.following, key]
      : data.following.filter((x) => x !== key);
    el.textContent = enabled ? "Takibi bırak" : "Takip et";
    if (enabled) burstConfetti(el, true);
    const fc = $("#follower-count");
    if (fc)
      fc.textContent = String(
        Math.max(0, Number(fc.textContent) + (enabled ? 1 : -1)),
      );
    return toast(enabled ? "Takip edildi" : "Takipten çıkıldı");
  }
  if (op === "vote") {
    const pair = currentBattle;
    const buttons = document.querySelectorAll('#duel [data-op="vote"]');
    buttons.forEach((button) => (button.disabled = true));
    try {
      const res = await action("vote", {
        id: key,
        other: el.dataset.other,
        question: $("#kind")?.value,
      });
      const [sa, sb] = [key, el.dataset.other].sort();
      data.voted.push({ a: sa, b: sb, winner: key });
      const winClip = data.clips.find((c) => c.id === key);
      const otherClip = data.clips.find((c) => c.id === el.dataset.other);
      if (winClip) {
        winClip.wins = (winClip.wins || 0) + 1;
        winClip.matches = (winClip.matches || 0) + 1;
      }
      if (otherClip) {
        otherClip.matches = (otherClip.matches || 0) + 1;
      }
      renderBattleRank();
      if (currentBattle === pair) showBattleResult(pair.a, pair.b, res);
    } catch (err) {
      buttons.forEach((button) => (button.disabled = false));
      throw err;
    }
    return;
  }
  if (op === "item") {
    const list = data.lists.find((l) => l.id === key);
    const clip = modal.dataset.key;
    const enabled = !list.items.includes(clip);
    await action(op, { id: key, clip, enabled });
    if (page === "koleksiyon") return location.reload();
    list.items = enabled
      ? [...list.items, clip]
      : list.items.filter((i) => i !== clip);
    el.innerHTML = `${ico(enabled ? "check" : "plus")} ${title(list)}`;
    if (enabled) burstConfetti(el, true);
    return;
  }
  if (op === "delete" && !confirm("Video kalıcı olarak silinsin mi?")) return;
  await action(op, {
    id: key,
    enabled: !data.following.includes(key),
    other: el.dataset.other,
    question: $("#kind")?.value,
  });
  if (op === "logout") location.href = "/";
  else location.reload();
};

async function init() {
  if (main.dataset.status === "404") {
    main.dataset.page = "lost";
    main.innerHTML = `<canvas id="cosmos" aria-hidden="true"></canvas><div class="lost-scene"><canvas id="planet" aria-hidden="true"></canvas><h1>404</h1><p>Bu sayfa yörüngeden çıkmış.</p><a class="primary" href="/">Keşfet’e dön ↗</a><button id="sky-motion" hidden></button></div>`;
    const { startSky } = await import("./cosmos.js");
    startSky();
    return;
  }
  main.dataset.page = page || "home";
  if (page === "hesap") {
    const theme = document.createElement("link");
    theme.rel = "stylesheet";
    theme.href = "/cosmos.css";
    document.head.append(theme);
  }
  const activePage = ["kategori", "etiket", "sticker"].includes(page)
    ? ""
    : page === "koleksiyon"
      ? "koleksiyonlar"
      : page;
  if (["", "kategori", "etiket", "sticker"].includes(page)) renderSkeleton();
  data = await api("/data");
  if (data.preview) $("header").insertAdjacentHTML("beforebegin", '<aside style="text-align:center;background:#ffe45c;color:#191724;padding:6px;font-size:13px;position:relative;z-index:2">Test sürümü · Hesaplar ve yüklemeler geçicidir. Özel bilgi kullanma.</aside>');
  const s = data.settings;
  $("header").innerHTML =
    `<nav aria-label="Ana menü"><a class="brand" href="/">sticker<span>pop</span></a><div>${Object.entries(
      {
        "": "Keşfet",
        battle: "Battle",
        koleksiyonlar: "Koleksiyonlar",
        araclar: "Araçlar",
      },
    )
      .map(
        ([url, label]) =>
          `<a class="${activePage === url ? "active" : ""}" href="/${url}">${label}</a>`,
      )
      .join(
        "",
      )}</div><a href="/hesap">${esc(data.name || "Hesabım")}</a><a class="primary" href="/yukle">${ico("plus")} Yükle</a></nav>`;
  document.body.insertAdjacentHTML(
    "beforeend",
    `<footer><span>Stickerpop</span>${s.channel ? `<a href="${esc(s.channel)}" target="_blank" rel="noopener">WhatsApp kanalı ↗</a>` : ""}${data.admin ? '<a href="/admin">Yönetim</a>' : ""}</footer>`,
  );
  playerEffects(modal);
  companion(page);
  if (page === "yonetici")
    main.innerHTML =
      comicHeading("Yönetici girişi", "verified") +
      form(
        "admin",
        input("password", "Yönetici parolası", "", "password", "required"),
        "Giriş yap",
      );
  else if (page === "admin") await manage();
  else if (page === "hesap") account();
  else if (page === "yukle") upload();
  else if (page === "battle") battle();
  else if (page === "profil") await profile();
  else if (page === "kategori" && id) home({ category: id });
  else if (page === "etiket" && id) home({ tag: id });
  else if (page === "koleksiyonlar") collections();
  else if (page === "koleksiyon") {
    const l = data.lists.find((l) => l.id === id);
    if (!l) {
      main.innerHTML = empty(
        'Koleksiyon bulunamadı. <a href="/koleksiyonlar">Koleksiyonlara dön ↗</a>',
      );
      return;
    }
    const colShare = `📦 "${l.title}" sesli sticker koleksiyonunu keşfet 👇 ${location.origin}${location.pathname}`;
    main.innerHTML = `<a href="/koleksiyonlar">← Koleksiyonlar</a><div class="mast"><div><h1>${title(l)}</h1><p>${esc(l.description)}</p><a href="/profil/${l.owner}">${esc(l.name)}</a> · ${l.items.length} sticker · ${l.public ? "Herkese açık" : "Özel"}</div><div class="actions">${l.public ? share(location.pathname, colShare) : ""}${l.owner === data.id ? listEditor(l) : ""}</div></div>${gallery}`;
    visible = data.clips.filter((c) => l.items.includes(c.id));
    album(visible, card);
    bindHoverPreview($("#grid"));
  } else if (page === "araclar" && Object.hasOwn(tools, id)) tool();
  else if (page === "araclar") toolMenu();
  else if (page === "" || page === "sticker") home();
}
init().catch((err) => (main.textContent = err.message));
