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
let data,
  visible = [],
  toastTimer,
  scrollObserver;
function toast(text) {
  $("aside").textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("aside").textContent = ""), 4000);
}
window.onunhandledrejection = (e) => toast(e.reason?.message || "Bir hata oluştu.");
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
    ? `<a href="/profil/${c.creator}">${esc(c.name)} ${c.verified ? "✦" : ""}</a>`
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
const empty = (text) => `<div class="empty">${text}</div>`;
const card = (c) =>
  `<article><button class="poster" data-op="play" data-id="${c.id}" aria-label="${title(c)} oynat"><img loading="lazy" decoding="async" src="/media/${c.id}/cover" alt="${title(c)}"><b>▶ ${Math.ceil(c.duration)} sn</b></button><div class="row"><strong><a href="/sticker/${c.id}" data-op="play" data-id="${c.id}">${title(c)}</a></strong>${btn((c.liked ? "♥ " : "♡ ") + c.likes, "like", c.id)}</div><small>${creator(c)} · ${c.views} izlenme · ${c.downloads || 0} indirme</small></article>`;

function grid(items) {
  visible = items;
  let limit = 16;
  if (scrollObserver) scrollObserver.disconnect();
  function draw() {
    $("#grid").innerHTML = items.length
      ? items.slice(0, limit).map(card).join("")
      : empty('Burada henüz sticker yok. <a href="/yukle">Video yükle ↗</a>');
    const more = $("#more");
    more.hidden = limit >= items.length;
  }
  const loadMore = () => {
    if (limit >= items.length) return;
    limit += 16;
    draw();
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

function home(preset = {}) {
  const s = data.settings;
  const initialQ = new URLSearchParams(location.search).get("q") || "";
  const heading = preset.category
    ? `<h1>${esc(preset.category)} Stickerları</h1><p><a href="/">← Tüm arşiv</a></p>`
    : preset.tag
      ? `<h1>#${esc(preset.tag)} Stickerları</h1><p><a href="/">← Tüm arşiv</a></p>`
      : `<div class="hero"><div><h1>${esc(s.headline || "Tepkini seç,\nsesini aç!").replace("\n", "<br>")}</h1><a class="dark" href="/yukle">＋ Sticker yükle</a> <a class="pill" href="/battle">Sticker Battle ↗</a></div><div class="art" aria-hidden="true"><i>✦</i><div class="face"><b></b></div><em>♪</em></div></div>`;
  main.innerHTML = `${heading}
 ${s.ad ? `<a class="ad" href="${esc(s.link)}" target="_blank" rel="noopener sponsored">Reklam · ${esc(s.ad)}</a>` : ""}
 <div class="row"><h2>Sticker arşivi</h2><input id="search" type="search" value="${esc(initialQ)}" placeholder="Başlık, açıklama veya etiket ara" aria-label="Sticker ara"></div>
 <div class="filters"><div id="sort">${["Yeni", "Popüler", "Trend", "En beğenilen", "Öne çıkan"].map((v, i) => `<button type="button" class="${i ? "" : "selected"}">${v}</button>`).join("")}</div>
 <select id="category" aria-label="Kategori"><option value="">Tüm kategoriler</option>${options(categories(), preset.category)}</select><select id="tag" aria-label="Etiket"><option value="">Tüm etiketler</option>${options(tags(), preset.tag)}</select></div>${gallery}`;
  function filter() {
    const sort = $("#sort .selected").textContent;
    const q = $("#search").value.toLocaleLowerCase("tr").trim().split(/\s+/).filter(Boolean);
    const items = data.clips.filter(
      (c) =>
        (!$("#category").value || c.category === $("#category").value) &&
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
        Popüler: c.promoted * 1e10 + c.views + c.likes * 2 + (c.downloads || 0) * 2,
        Trend: c.trend,
        "En beğenilen": c.likes,
      })[sort] ?? c.published;
    grid(items.sort((a, b) => rank(b) - rank(a) || b.published - a.published));
  }
  $("#sort").onclick = (e) => {
    if (e.target.tagName === "BUTTON") {
      $("#sort .selected").className = "";
      e.target.className = "selected";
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

function play(key) {
  const index = visible.findIndex((c) => c.id === key);
  const c = index >= 0 ? visible[index] : data.clips.find((x) => x.id === key);
  if (!c) return;
  const list = index >= 0 ? visible : data.clips;
  const pos = list.findIndex((x) => x.id === key);
  const adjacent = (n) => list[(pos + n + list.length) % list.length].id;
  const tagLinks = split(c.tags)
    .map((t) => `<a href="/etiket/${encodeURIComponent(t)}">#${esc(t)}</a>`)
    .join(" ");
  modal.innerHTML = `<div class="row"><strong>${title(c)}</strong>${btn("Kapat ×", "close")}</div>
 <video src="${media(c)}" poster="/media/${c.id}/cover" muted playsinline autoplay controls loop></video>
 <div class="row">${btn("← Önceki", "play", adjacent(-1))}${btn("🔊 Sesi aç", "sound")}${btn("Sonraki →", "play", adjacent(1))}</div>
 <p>${creator(c)} · <a href="/kategori/${encodeURIComponent(c.category)}">${esc(c.category)}</a> ${tagLinks ? "· " + tagLinks : ""}</p>
 ${c.description ? `<p>${esc(c.description)}</p>` : ""}
 <p><small>${c.views} izlenme · ${c.downloads || 0} indirme</small></p>
 <div class="actions">
  <a class="primary" href="/download/${c.id}" download>İndir ↓</a>
  ${btn((c.liked ? "♥ " : "♡ ") + c.likes, "like", key)}
  ${share("/sticker/" + key)}
  ${btn("Bildir", "report", key)}
 </div>
 <details><summary>Koleksiyona ekle</summary>${
   data.name
     ? data.lists
         .filter((l) => l.owner === data.id)
         .map((l) =>
           btn((l.items.includes(key) ? "✓ " : "＋ ") + title(l), "item", l.id),
         )
         .join("") + ' <a href="/koleksiyonlar">Yeni koleksiyon ↗</a>'
     : loginLink
 }</details>`;
  modal.dataset.key = key;
  if (!modal.open) modal.showModal();
  let y;
  modal.ontouchstart = (e) => (y = e.touches[0].clientY);
  modal.ontouchend = (e) => {
    const delta = y - e.changedTouches[0].clientY;
    if (Math.abs(delta) > 75) play(adjacent(Math.sign(delta)));
  };
  modal.onclose = () => {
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
const share = (url) =>
  `<a class="pill" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(location.origin + url)}">WhatsApp</a>${btn("Paylaş", "share", url)}`;
function lists(items) {
  return items.length
    ? `<section>${items.map((l) => `<a class="panel" href="/koleksiyon/${l.id}"><strong>${title(l)}</strong><p>${esc(l.description)}</p>${l.items.length} sticker · ${esc(l.name)} ${l.public ? "" : "🔒"}</a>`).join("")}</section>`
    : empty("Henüz koleksiyon yok.");
}
const listForm = (l = {}) =>
  form(
    "list",
    input("title", "Koleksiyon adı", l.title, "text", 'required maxlength="90"') +
      input("description", "Açıklama", l.description, "text", 'maxlength="500"') +
      checkBox("public", "Herkese açık", l.public),
    "Kaydet",
    l.id,
  );
const loginLink = '<a class="pill" href="/hesap">Üye girişi yap ↗</a>';

async function profile() {
  const p = await api("/profiles/" + id);
  const items = data.clips.filter((c) => c.creator === id);
  const sum = (k) => items.reduce((s, c) => s + (c[k] || 0), 0);
  main.innerHTML = `${p.avatar ? `<img class="avatar" src="${esc(p.avatar)}" alt="${esc(p.name)}">` : ""}<h1>${esc(p.name)} ${p.verified ? "✦" : ""}</h1>
 <p>${sum("views")} izlenme · ${sum("likes")} beğeni · ${sum("downloads")} indirme · ${p.followers} takipçi</p>
 ${id === data.id ? input("avatar", "Profil fotoğrafı", "", "file", 'accept="image/*"') : btn(data.following.includes(id) ? "Takibi bırak" : "Takip et", "follow", id)}
 <h2>Koleksiyonlar</h2>${lists(data.lists.filter((l) => l.owner === id))}<h2>Sticker’lar</h2>${gallery}`;
  grid(items);
  if (id === data.id) {
    $("[name=avatar]").onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 200;
      canvas.getContext("2d").drawImage(image, 0, 0, 200, 200);
      await action("avatar", { avatar: canvas.toDataURL("image/jpeg", 0.8) });
      location.reload();
    };
  }
}

function account() {
  const totalViews = data.mine.reduce((n, c) => n + (c.views || 0), 0);
  const totalLikes = data.mine.reduce((n, c) => n + (c.likes || 0), 0);
  const totalDl = data.mine.reduce((n, c) => n + (c.downloads || 0), 0);
  main.innerHTML = `<h1>Hesabım</h1>${
    data.name
      ? `<a class="pill" href="/profil/${data.id}">${esc(data.name)} · Profilim ↗</a>`
      : `<p>Misafir yüklemelerini bu tarayıcıdan takip edebilir veya kayıt olarak hesabına bağlayabilirsin.</p>${form("login", input("name", "Kullanıcı adı", "", "text", "required") + input("password", "Parola", "", "password", "required minlength=\"8\"") + btn("Kayıt ol", "register"), "Giriş yap")}`
  }
 ${data.name || data.admin ? btn("Çıkış yap", "logout") : ""}
 ${
   data.mine.length
     ? `<h2>İçerik Performansım</h2><section><article>Yüklenen<h2>${data.mine.length}</h2></article><article>İzlenme<h2>${totalViews}</h2></article><article>Beğeni<h2>${totalLikes}</h2></article><article>İndirme<h2>${totalDl}</h2></article></section>`
     : ""
 }
 <h2>Yüklemelerim</h2>${
   data.mine
     .map(
       (c) =>
         `<article><div class="row"><strong>${c.status === "Yayında" ? `<a href="/sticker/${c.id}">${title(c)}</a>` : title(c)}</strong><b>${esc(c.status)}</b></div>${c.reason ? `<p>Red nedeni: ${esc(c.reason)}</p>` : ""}<small>${esc(c.category || "Diğer")} · ${c.views || 0} izlenme · ${c.likes || 0} beğeni · ${c.downloads || 0} indirme · ${c.wins || 0} battle oyu</small></article>`,
     )
     .join("") || empty("Henüz yüklemen yok.")
 }`;
}

function battle() {
  main.innerHTML = `<h1>Sticker Battle</h1><div class="actions"><select id="cat" aria-label="Kategori"><option value="">Tüm kategoriler</option>${options(categories())}</select><select id="kind" aria-label="Soru">${options(["Hangisi daha komik?", "Hangisi daha iyi?", "Hangisi daha kullanışlı?"])}</select><button type="button" id="daily">Günün karşılaşması</button><button type="button" id="random">Rastgele ↻</button></div><section id="duel"></section>${data.name ? "" : loginLink}<h2>Haftanın lideri</h2><div id="winner"></div><h2>Başarı sıralaması</h2><div id="rank"></div>${form("suggest", input("reason", "Yarışma önerin", "", "text", "required maxlength=\"400\""), "Gönder")}`;
  function draw(daily) {
    const pool = data.clips
      .filter((c) => !$("#cat").value || c.category === $("#cat").value)
      .sort((a, b) => a.id.localeCompare(b.id));
    if (pool.length < 2) {
      $("#duel").innerHTML = empty(
        "Karşılaşma için bu kategoride en az iki sticker gerekiyor.",
      );
      return;
    }
    const n = pool.length;
    const seed = Number(data.today.replaceAll("-", ""));
    const a = pool.splice(
      daily ? seed % n : Math.floor(Math.random() * n),
      1,
    )[0];
    const b =
      pool[
        daily
          ? (seed * 7) % pool.length
          : Math.floor(Math.random() * pool.length)
      ];
    const voted = data.voted.some(
      (v) => [v.a, v.b].includes(a.id) && [v.a, v.b].includes(b.id),
    );
    $("#duel").innerHTML = [a, b]
      .map(
        (c) =>
          `<article><video playsinline controls preload="none" poster="/media/${c.id}/cover" src="${media(c)}"></video><div class="row"><strong>${title(c)}</strong> <button type="button" class="primary" data-op="vote" data-id="${c.id}" data-other="${c === a ? b.id : a.id}" ${voted ? "disabled" : ""}>${voted ? "Oy verildi" : "Bunu seç"}</button></div><small>${c.wins} oy · ${c.matches} karşılaşma oyu</small></article>`,
      )
      .join("");
  }
  $("#daily").onclick = () => draw(true);
  $("#random").onclick = () => draw(false);
  $("#cat").onchange = () => draw(false);
  draw(true);
  const winner = data.clips.find((c) => c.id === data.weekly?.winner);
  $("#winner").innerHTML = winner
    ? `<a class="panel" href="/sticker/${winner.id}">🏆 ${title(winner)} · ${data.weekly.total} oy</a>`
    : "Bu hafta henüz oy yok.";
  $("#rank").innerHTML =
    [...data.clips]
      .sort((a, b) => b.wins - a.wins)
      .slice(0, 10)
      .map(
        (c, i) =>
          `<p>${i + 1}. <a href="/sticker/${c.id}">${title(c)}</a> · ${c.wins} oy</p>`,
      )
      .join("") || "Henüz sıralama yok.";
}

function send(file, mode, fields, progress) {
  return new Promise((resolve, reject) => {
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
    input("category", "Kategori", c.category, "text", 'list="cats" maxlength="50"') +
    input("tags", "Etiketler (virgülle)", c.tags, "text", 'list="tags" maxlength="150"')
  );
}
const suggestions = () =>
  `<datalist id="cats">${options(categories())}</datalist><datalist id="tags">${options(tags())}</datalist>`;

function upload() {
  main.innerHTML = `<h1>Sticker yükle</h1><div id="drop">Videoları buraya sürükle veya dosya seç<p>MP4, MOV, WebM · En fazla 30 sn ve 32 MB</p><input type="file" multiple ${videoTypes}></div>${suggestions()}<div id="queue"></div>
 <p>Yalnızca paylaşım hakkına sahip olduğun, kişilerin izinsiz görüntülerini içermeyen videolar yükle. Onaylanan videolar herkese açık olacak.</p>
 ${checkBox("consent", "Koşulları kabul ediyorum ve videoların yayınlanmasına izin veriyorum.")}<button type="button" class="primary" id="send">İncelemeye gönder</button> <a href="/hesap">Yüklemelerim ↗</a>`;
  const queue = [];
  function add(files) {
    for (const file of files) {
      if (file.size > 32 * 1024 ** 2 || !/\.(mp4|webm|mov)$/i.test(file.name)) {
        toast("Boyut (32 MB) veya biçim (MP4/MOV/WebM) uygun değil.");
        continue;
      }
      const row = document.createElement("form");
      row.innerHTML = `<video controls playsinline preload="metadata" src="${URL.createObjectURL(file)}"></video>${fields({ title: file.name.replace(/\.[^.]+$/, "") })}${input("nick", "Takma ad", data.name || "", "text", 'maxlength="40"')}<progress value="0" max="100"></progress><output></output><button type="button">Kaldır</button>`;
      row.onsubmit = (e) => e.preventDefault();
      row.querySelector("button").onclick = () => {
        URL.revokeObjectURL(row.querySelector("video").src);
        row.remove();
      };
      $("#queue").append(row);
      queue.push({ row, file });
    }
  }
  $("#drop input").onchange = (e) => add(e.target.files);
  $("#drop").ondragover = (e) => e.preventDefault();
  $("#drop").ondrop = (e) => {
    e.preventDefault();
    add(e.dataTransfer.files);
  };
  $("#send").onclick = async (e) => {
    if (!$("[name=consent]").checked) return toast("Yayın iznini onayla.");
    e.target.disabled = true;
    for (const item of queue) {
      const { row, file } = item;
      if (!row.isConnected || item.sent || !row.reportValidity()) continue;
      const out = row.querySelector("output");
      try {
        if (row.querySelector("video").duration > 30)
          throw Error("30 saniyeyi aşan video.");
        out.value = "Yükleniyor ve işleniyor…";
        await send(
          file,
          "archive",
          { ...Object.fromEntries(new FormData(row)), consent: 1 },
          row.querySelector("progress"),
        );
        item.sent = true;
        out.value = "İnceleniyor";
      } catch (err) {
        out.value = err.message;
      }
    }
    e.target.disabled = false;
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
    `<details id="c${c.id}"><summary>${title(c)} · ${esc(c.status)} (${c.views || 0} izlenme · ${c.likes || 0} beğeni · ${c.downloads || 0} indirme)</summary><video src="${media(c)}" playsinline controls preload="none"></video>${form("moderate", fields(c) + `<select name="status">${options(statuses, c.status)}</select>` + input("reason", "Red nedeni", c.reason) + checkBox("featured", "Öne çıkar", c.featured) + checkBox("promoted", "Popüler listesinde üste al", c.promoted), "Kaydet", c.id)}${btn("Sil", "delete", c.id)}</details>`;
  const link = (c) => `<a href="#c${c.id}">${title(c)} ↗</a> `;
  const labels = {
    headline: "Ana sayfa başlığı",
    categories: "Kategoriler (virgülle)",
    tags: "Etiketler (virgülle)",
    channel: "WhatsApp kanalı",
    title: "SEO başlığı",
    description: "SEO açıklaması",
    ad: "Reklam metni",
    link: "Reklam bağlantısı",
  };
  main.innerHTML = `<div class="row"><h1>Yönetim</h1><div class="actions"><a class="pill" href="/manage/backup">Veritabanı yedeği indir ↓</a>${btn("Çıkış", "logout")}</div></div><section>${Object.entries(
    stats,
  )
    .map(([k, v]) => `<article>${k}<h2>${v}</h2></article>`)
    .join("")}</section>${suggestions()}
 <h2>Şikâyet ve öneriler</h2>${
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
 <h2>Videolar</h2>${statuses
   .map((s) =>
     clips
       .filter((c) => c.status === s)
       .map(editor)
       .join(""),
   )
   .join("")}
 <h2>Kullanıcılar</h2>${users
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
 <h2>Site ayarları</h2>${form(
   "settings",
   Object.entries(labels)
     .map(([k, v]) => input(k, v, data.settings[k]))
     .join(""),
 )}`;
}

function tool() {
  const video = ["compress", "format", "gif"].includes(id);
  const image = ["resize", "meme", "compressImage", "text"].includes(id);
  const file = video || image;
  const labels = {
    wa: "Ülke koduyla telefon numarası",
    nick: "Takma ad",
    qr: "Metin veya bağlantı",
  };
  main.innerHTML = `<a href="/araclar">← Araçlar</a><h1>${tools[id]}</h1><form id="tool">
 ${file ? input("source", "Dosya seç", "", "file", (video ? videoTypes : 'accept="image/*"') + " required") : input("value", labels[id], "", "text", "required")}
 ${video ? "<p>En fazla 32 MB ve 60 saniye. Video sunucuda işlenir ve işlemden sonra silinir.</p><video playsinline controls></video>" : ""}
 ${image ? '<p>Tamamen tarayıcında işlenir; görsellerin sunucuya gönderilmez.</p><img id="preview" alt="">' : ""}
 ${id === "format" ? '<select name="format"><option>mp4</option><option>webm</option></select>' : ""}
 ${id === "resize" ? input("width", "Genişlik (px)", 800, "number", 'min="1" max="4096" required') + input("height", "Yükseklik (px)", 800, "number", 'min="1" max="4096" required') : ""}
 ${id === "compressImage" ? input("quality", "Kalite (%)", 65, "range", 'min="5" max="100"') : ""}
 ${["text", "meme", "wa"].includes(id) ? input("caption", id === "wa" ? "Mesaj" : "Metin") : ""}
 ${id === "meme" ? input("bottom", "Alt metin") : ""}
 ${id === "text" ? input("color", "Renk", "#ffffff", "color") + input("position", "Dikey konum", 50, "range") : ""}
 <button class="primary">Oluştur</button><progress hidden max="100"></progress><div id="result"></div></form>`;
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
      $(video ? "video" : "#preview").src = previous;
    };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(f));
    progress.hidden = false;
    progress.value = 0;
    f.querySelector("button").disabled = true;
    result.innerHTML = "";
    try {
      if (id === "wa") {
        const phone = b.value.replace(/\D/g, "");
        if (!/^\d{7,15}$/.test(phone)) throw Error("Numarayı kontrol edin.");
        result.innerHTML = `<a class="pill" target="_blank" rel="noopener" href="https://wa.me/${phone}?text=${encodeURIComponent(b.caption || "")}">WhatsApp’ta aç ↗</a>`;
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
      result.innerHTML = `${video && id !== "gif" ? `<video controls src="${url}"></video>` : `<img src="${url}" alt="Sonuç">`}<a class="pill" href="${url}" download="stickerpop.${ext}">İndir ↓</a>`;
    } finally {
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
  if (op === "register") return submit(el.form, op);
  if (op === "sound") {
    const v = modal.querySelector("video");
    v.muted = !v.muted;
    el.textContent = v.muted ? "🔊 Sesi aç" : "🔇 Sessize al";
    return v.play();
  }
  if (op === "copy" || op === "share") {
    if (op === "share" && navigator.share)
      return navigator.share({ url: location.origin + key });
    await navigator.clipboard.writeText(
      op === "share"
        ? location.origin + key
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
    document
      .querySelectorAll(`[data-op="like"][data-id="${key}"]`)
      .forEach(
        (button) => (button.textContent = (enabled ? "♥ " : "♡ ") + c.likes),
      );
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
    el.textContent = (enabled ? "✓ " : "＋ ") + list.title;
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
  data = await api("/data");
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
          `<a class="${page === url ? "active" : ""}" href="/${url}">${label}</a>`,
      )
      .join(
        "",
      )}</div><a href="/hesap">${esc(data.name || "Hesabım")}</a><a class="primary" href="/yukle">＋ Yükle</a></nav>`;
  document.body.insertAdjacentHTML(
    "beforeend",
    `<footer>Stickerpop ${s.channel ? `<a href="${esc(s.channel)}" target="_blank" rel="noopener">WhatsApp kanalı ↗</a>` : ""}<a href="/admin">Yönetim</a></footer>`,
  );
  if (page === "yonetici")
    main.innerHTML =
      "<h1>Yönetici girişi</h1>" +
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
  else if (page === "koleksiyonlar")
    main.innerHTML = `<h1>Koleksiyonlar</h1>${data.name ? `<details><summary>＋ Koleksiyon oluştur</summary>${listForm()}</details>` : loginLink}<h2>Keşfet</h2>${lists(data.lists)}`;
  else if (page === "koleksiyon") {
    const l = data.lists.find((l) => l.id === id);
    if (!l) {
      main.innerHTML = empty(
        'Koleksiyon bulunamadı. <a href="/koleksiyonlar">Koleksiyonlara dön ↗</a>',
      );
      return;
    }
    main.innerHTML = `<h1>${title(l)}</h1><p>${esc(l.description)}</p>${l.public ? share(location.pathname) : "Özel"} ${l.owner === data.id ? `<details><summary>Düzenle</summary>${listForm(l)}</details>` : ""}${gallery}`;
    grid(data.clips.filter((c) => l.items.includes(c.id)));
  } else if (page === "araclar" && Object.hasOwn(tools, id)) tool();
  else if (page === "araclar")
    main.innerHTML = `<h1>Ücretsiz araçlar</h1><section>${Object.entries(tools)
      .map(([k, v]) => `<a class="panel" href="/araclar/${k}">${v} ↗</a>`)
      .join("")}</section>`;
  else if (page === "" || page === "sticker") home();
}
init().catch((err) => (main.textContent = err.message));
