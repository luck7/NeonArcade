/**
 * Home page / UI layer (DOM) — neon arcade landing + game detail/play/search views.
 */
import Phaser from "phaser";
import { gameConfig } from "../config";
import { setupIntegerScaling } from "../services/display";
import { setGlobalVirtualAction, clearGlobalVirtualInput } from "../services/input";
import { gameRegistry } from "../games/index";
import { getGameMeta, getFeaturedGameId, type GameMeta } from "../games/meta";
import { scoreService, settingsService } from "../services";
import { t } from "../services/i18n";
import type { IconName } from "../games/icons";
import { ICONS } from "../games/icons";
import { queueSceneTransition, SCENE_TRANSITION_EVENT } from "../scenes/lifecycle";

type View = "home" | "search" | "game" | "play" | "menu" | "leaderboard" | "settings";
type Route = { view: View; gameId: string | null; q: string };
type SystemSceneKey = "Menu" | "Leaderboard" | "Settings";

let phaserGame: Phaser.Game | null = null;
let currentPlayGameId: string | null = null;
let currentSceneKey: string | null = null;
let searchQuery = "";
let clockTimer: number | null = null;
let mountGeneration = 0;
let mountFrame: number | null = null;
let mountFailed = false;
const mountWaiters = new Set<() => void>();

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

function lang() {
  return settingsService.get().language;
}

function iconDataUri(name: IconName, color: string, color2: string): string {
  const pattern = ICONS[name];
  const size = 8;
  const scale = 8;
  const px = size * scale;
  let rects = "";
  for (let y = 0; y < pattern.length; y++) {
    for (let x = 0; x < pattern[y].length; x++) {
      const ch = pattern[y][x];
      if (ch === ".") continue;
      const fill = ch === "#" ? color : color2;
      rects += `<rect x="${x * scale}" y="${y * scale}" width="${scale}" height="${scale}" fill="${fill}"/>`;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}" shape-rendering="crispEdges">${rects}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function brandIconSvg(): string {
  return `<svg class="brand-mark" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="bm1" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ff3df5"/>
        <stop offset="100%" stop-color="#8a5cff"/>
      </linearGradient>
      <linearGradient id="bm2" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#00f0ff"/>
        <stop offset="100%" stop-color="#6a5cff"/>
      </linearGradient>
      <filter id="glow"><feGaussianBlur stdDeviation="1.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <rect x="10" y="34" width="44" height="16" rx="5" fill="#1a1a36" stroke="url(#bm2)" stroke-width="2"/>
    <rect x="14" y="38" width="6" height="6" rx="1.5" fill="#ff3df5" opacity="0.9"/>
    <rect x="23" y="38" width="6" height="6" rx="1.5" fill="#8a5cff" opacity="0.9"/>
    <circle cx="44" cy="42" r="4" fill="#00f0ff" opacity="0.9"/>
    <rect x="30" y="18" width="4" height="18" rx="2" fill="url(#bm1)"/>
    <circle cx="32" cy="14" r="7" fill="url(#bm1)" filter="url(#glow)"/>
    <circle cx="30" cy="12" r="2.5" fill="#fff" opacity="0.55"/>
    <circle cx="32" cy="14" r="10" stroke="#ff3df5" stroke-width="1" opacity="0.35"/>
  </svg>`;
}

function formatTime(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function formatDate(d: Date): string {
  const l = lang();
  if (l === "zh-CN") {
    const days = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
    return `${d.getMonth() + 1}月${d.getDate()}日 ${days[d.getDay()]}`;
  }
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", weekday: "short" });
}

function getPlayerName(): string {
  let stored: string | null = null;
  try {
    stored = globalThis.localStorage?.getItem("neonarcade.playerName") ?? null;
  } catch {
    // Storage can be disabled by the browser; the rest of the app still works.
  }
  if (stored && stored.trim()) return stored.trim();
  return lang() === "zh-CN" ? "电玩玩家" : "ArcadePlayer";
}

function getPlayerInitial(name: string): string {
  return (name.trim()[0] || "P").toUpperCase();
}

function popularityLabel(n: number): string {
  if (n >= 1000) return (n / 1000).toFixed(1) + "k";
  return String(n);
}

function getGames() {
  return gameRegistry.list().map((entry) => {
    const meta = getGameMeta(entry.id);
    const best = scoreService.getScores(entry.id)[0];
    return { entry, meta, bestScore: best?.score ?? null };
  });
}

function filteredGames(query: string) {
  const q = query.trim().toLowerCase();
  const items = getGames();
  if (!q) return items;
  return items.filter(({ entry, meta }) => {
    const name = t(`game.${entry.id}`).toLowerCase();
    const desc = (meta?.description[lang()] ?? "").toLowerCase();
    const tagline = (meta?.tagline[lang()] ?? "").toLowerCase();
    return name.includes(q) || desc.includes(q) || tagline.includes(q) || entry.id.toLowerCase().includes(q);
  });
}

function getRoute(): Route {
  const hash = window.location.hash.replace(/^#/, "") || "/";
  const [pathPart, queryPart = ""] = hash.split("?");
  const params = new URLSearchParams(queryPart);
  const q = params.get("q") ?? "";
  const play = pathPart.match(/^\/play\/([a-z0-9-]+)$/);
  if (play) return { view: "play", gameId: play[1], q };
  const game = pathPart.match(/^\/game\/([a-z0-9-]+)$/);
  if (game) return { view: "game", gameId: game[1], q };
  if (pathPart === "/search") return { view: "search", gameId: null, q };
  if (pathPart === "/menu") return { view: "menu", gameId: null, q };
  if (pathPart === "/leaderboard") return { view: "leaderboard", gameId: null, q };
  if (pathPart === "/settings") return { view: "settings", gameId: null, q };
  return { view: "home", gameId: null, q };
}

function navigateTo(path: string): void {
  const hash = path.startsWith("#") ? path : `#${path}`;
  if (window.location.hash === hash) render();
  else window.location.hash = hash;
}

function renderTopbar(route: { view: View; q: string; gameId: string | null }): string {
  const player = getPlayerName();
  const initial = getPlayerInitial(player);
  const l = lang();
  const onlineLabel = l === "zh-CN" ? "在线中" : "Online";
  const q = route.view === "search" ? route.q : searchQuery;
  const now = new Date();
  const brand = l === "zh-CN"
    ? `<span class="cn">霓虹街机</span>`
    : `<span class="en brand-en-only">Neon Arcade</span>`;
  return `
  <header class="topbar">
    <a class="brand" id="brand-home" href="#/" aria-label="NeonArcade home">
      ${brandIconSvg()}
      <div class="brand-name">
        ${brand}
      </div>
    </a>
    <div class="nav-spacer"></div>
    <div class="search-wrap">
      <span class="search-icon" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="1.8"/><path d="M16.2 16.2L21 21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </span>
      <input id="search-input" class="search-input" type="search" placeholder="${esc(t("menu.search"))}" value="${esc(q)}" autocomplete="off" spellcheck="false" />
    </div>
    <nav class="system-nav" aria-label="${esc(t("menu.allGames"))}">
      <a class="nav-link${route.view === "menu" ? " active" : ""}" href="#/menu">${esc(t("menu.allGames"))}</a>
      <a class="nav-link${route.view === "leaderboard" ? " active" : ""}" href="#/leaderboard">${esc(t("menu.leaderboard"))}</a>
      <a class="nav-link${route.view === "settings" ? " active" : ""}" href="#/settings">${esc(t("menu.settings"))}</a>
    </nav>
    <div class="nav-right">
      <button class="lang-btn" id="lang-toggle" type="button" aria-label="Switch language">${esc(t("menu.langSwitch"))}</button>
      <div class="clock" id="clock" title="${esc(formatDate(now))} ${esc(formatTime(now))}">
        <span id="clock-date" class="clock-date">${esc(formatDate(now))}</span>
        <span id="clock-time" class="clock-time">${formatTime(now)}</span>
      </div>
      <div class="user-chip" title="${esc(player)}">
        <div class="avatar" aria-hidden="true">${esc(initial)}</div>
        <div class="user-meta">
          <span class="user-name">${esc(player)}</span>
          <span class="user-status">${esc(onlineLabel)}</span>
        </div>
      </div>
    </div>
  </header>`;
}

function renderFeatured(): string {
  const featuredId = getFeaturedGameId();
  const entry = gameRegistry.get(featuredId);
  const meta = getGameMeta(featuredId);
  if (!entry || !meta) return "";
  const best = scoreService.getScores(featuredId)[0];
  const name = t(`game.${featuredId}`);
  const l = lang();
  const desc = meta.description[l];
  const totalGames = gameRegistry.list().length;

  return `
  <section class="hero" aria-label="Featured game">
    <div class="hero-left">
      <div class="hero-badge"><span class="dot"></span>${esc(t("menu.featuredLabel"))}</div>
      <div class="hero-kicker">${esc(t("menu.hero.kicker"))}</div>
      <h1 class="hero-title">${esc(name)}</h1>
      <p class="hero-desc">${esc(desc)}</p>
      <div class="hero-stats">
        <div class="stat">
          <span class="stat-value yellow">${best ? best.score : "—"}</span>
          <span class="stat-label">${l === "zh-CN" ? "最高分" : "High Score"}</span>
        </div>
        <div class="stat">
          <span class="stat-value cyan">${esc(popularityLabel(meta.popularity))}</span>
          <span class="stat-label">${l === "zh-CN" ? "人气" : "Players"}</span>
        </div>
        <div class="stat">
          <span class="stat-value pink">${totalGames}</span>
          <span class="stat-label">${l === "zh-CN" ? "游戏数量" : "Games"}</span>
        </div>
      </div>
      <button class="btn-primary" id="play-featured" data-game-id="${esc(featuredId)}">
        <span class="play-tri" aria-hidden="true"></span>
        ${esc(t("menu.playNow"))}
      </button>
    </div>
    <div class="hero-preview">
      <div class="preview-frame" style="--accent:${meta.color}">
        <div class="preview-grid" aria-hidden="true"></div>
        <div class="preview-glow" style="background:${meta.color};" aria-hidden="true"></div>
        <div class="preview-scanline" aria-hidden="true"></div>
        <div class="preview-corner tl"></div>
        <div class="preview-corner tr"></div>
        <div class="preview-corner bl"></div>
        <div class="preview-corner br"></div>
        <div class="preview-content">
          <img class="preview-icon" src="${iconDataUri(meta.icon, meta.color, meta.color2)}" alt="${esc(name)} icon" style="color:${meta.color}" />
          <p class="preview-title" style="color:${meta.color}; text-shadow: 0 0 16px ${meta.color}, 0 0 36px ${meta.color};">${esc(name)}</p>
          <p class="preview-sub">${esc(meta.tagline[l])}</p>
        </div>
      </div>
    </div>
  </section>`;
}

function renderGameCard(entry: { id: string }, meta: GameMeta | undefined, bestScore: number | null): string {
  const name = t(`game.${entry.id}`);
  const l = lang();
  const desc = meta ? meta.description[l] : "";
  const shortDesc = meta ? meta.tagline[l] : "";
  const color = meta?.color ?? "#8a5cff";
  const color2 = meta?.color2 ?? "#00f0ff";
  const icon = (meta?.icon ?? entry.id) as IconName;
  const bestLabel = bestScore !== null ? `${t("menu.best", { n: bestScore })}` : t("menu.noRecord");
  const isHot = entry.id === getFeaturedGameId();

  return `
  <article class="game-card" data-game-id="${esc(entry.id)}" style="--card-color:${color}" tabindex="0" role="button" aria-label="${esc(name)}">
    <div class="card-visual">
      ${isHot ? `<span class="card-badge hot">${l === "zh-CN" ? "热门" : "HOT"}</span>` : `<span class="card-badge">${l === "zh-CN" ? "街机" : "ARCADE"}</span>`}
      <img class="card-icon" src="${iconDataUri(icon, color, color2)}" alt="" loading="lazy" />
    </div>
    <div class="card-body">
      <h3 class="card-title">${esc(name)}</h3>
      <p class="card-desc">${esc(shortDesc || desc)}</p>
      <div class="card-footer">
        <span class="card-meta"><span class="star">★</span> ${esc(bestLabel)}</span>
        <span class="card-play">${l === "zh-CN" ? "查看" : "View"} <span class="arrow">→</span></span>
      </div>
    </div>
  </article>`;
}

function renderGamesSection(title: string, kicker: string, items: ReturnType<typeof getGames>, countLabel: string): string {
  const cards = items.length > 0
    ? items.map(({ entry, meta, bestScore }) => renderGameCard(entry, meta, bestScore)).join("")
    : `<div class="empty-state">${esc(t("menu.searchEmpty"))}</div>`;

  return `
  <section class="games-section" aria-label="${esc(title)}">
    <div class="section-head">
      <div>
        <div class="section-kicker">${esc(kicker)}</div>
        <h2 class="section-title">${esc(title)}</h2>
      </div>
      <div class="section-meta">${esc(countLabel)}</div>
    </div>
    <div class="games-grid">
      ${cards}
    </div>
  </section>`;
}

function renderHome(route: { view: View; q: string; gameId: string | null }): string {
  const items = getGames();
  const total = items.length;
  const l = lang();
  const countLabel = l === "zh-CN" ? `共 ${total} 款游戏` : `${total} games`;
  return `
    ${renderTopbar(route)}
    <main class="page">
      ${renderFeatured()}
      ${renderGamesSection(t("menu.allGames"), l === "zh-CN" ? "游戏库" : "GAME LIBRARY", items, countLabel)}
    </main>
    <footer class="footer">
      <span>NeonArcade</span> · ${l === "zh-CN" ? "经典街机游戏合集" : "Classic arcade collection"} · © 2026
    </footer>
  `;
}

function renderSearch(route: { view: View; q: string; gameId: string | null }): string {
  const q = route.q.trim();
  const items = filteredGames(q);
  const l = lang();
  const title = t("menu.searchResults");
  const kicker = l === "zh-CN" ? "搜索" : "SEARCH";
  const countLabel = t("menu.resultsCount", { n: items.length });
  const headingNote = q ? `<p class="search-empty-note">${esc(t("menu.searchFor", { q }))}</p>` : "";

  return `
    ${renderTopbar(route)}
    <main class="page">
      <div class="detail-view">
        <button class="back-link" id="back-home">
          <span class="arr">←</span>
          <span>${esc(t("menu.backHome"))}</span>
        </button>
        <div>
          <div class="section-kicker">${esc(kicker)}</div>
          <h2 class="section-title">${esc(title)}</h2>
          ${headingNote}
        </div>
        ${renderGamesSection(title, l === "zh-CN" ? "结果" : "RESULTS", items, countLabel)}
      </div>
    </main>
    <footer class="footer">
      <span>NeonArcade</span> · ${l === "zh-CN" ? "经典街机游戏合集" : "Classic arcade collection"} · © 2026
    </footer>
  `;
}

function getControlsForGame(gameId: string, l: "zh-CN" | "en"): { keys: string[]; action: string }[] {
  const isZh = l === "zh-CN";
  if (gameId === "snake") {
    return [
      { keys: ["↑", "↓", "←", "→"], action: isZh ? "移动方向" : "Move" },
      { keys: ["W", "A", "S", "D"], action: isZh ? "移动方向（备选）" : "Move (alt)" },
      { keys: ["Enter"], action: isZh ? "确认 / 开始" : "Confirm / Start" },
      { keys: ["Esc"], action: isZh ? "返回" : "Back" },
    ];
  }
  if (gameId === "brick") {
    return [
      { keys: ["←", "→"], action: isZh ? "移动挡板" : "Move paddle" },
      { keys: ["A", "D"], action: isZh ? "移动挡板（备选）" : "Move paddle (alt)" },
      { keys: ["Enter"], action: isZh ? "确认 / 开始" : "Confirm / Start" },
      { keys: ["Esc"], action: isZh ? "返回" : "Back" },
    ];
  }
  return [
    { keys: ["←", "→"], action: isZh ? "左右移动" : "Move left/right" },
    { keys: ["A", "D"], action: isZh ? "左右移动（备选）" : "Move (alt)" },
    { keys: ["Enter"], action: isZh ? "确认 / 开始" : "Confirm / Start" },
    { keys: ["Esc"], action: isZh ? "返回" : "Back" },
  ];
}

function renderGameDetail(gameId: string, route: { view: View; q: string; gameId: string | null }): string {
  const entry = gameRegistry.get(gameId);
  const meta = getGameMeta(gameId);
  const l = lang();
  if (!entry) {
    return `
      ${renderTopbar(route)}
      <main class="page">
        <div class="empty-state">Game not found. <button class="back-link" id="back-home">Back</button></div>
      </main>`;
  }
  const name = t(`game.${gameId}`);
  const desc = meta?.description[l] ?? "";
  const tagline = meta?.tagline[l] ?? "";
  const best = scoreService.getScores(gameId)[0];
  const bestLabel = best ? String(best.score) : t("menu.noRecord");
  const popularity = meta ? popularityLabel(meta.popularity) : "—";
  const color = meta?.color ?? "#8a5cff";
  const controls = getControlsForGame(gameId, l);

  return `
    ${renderTopbar(route)}
    <main class="page">
      <div class="detail-view">
        <div class="breadcrumbs">
          <a href="#/" id="bc-home">${esc(l === "zh-CN" ? "首页" : "Home")}</a>
          <span class="sep">/</span>
          <span>${esc(name)}</span>
        </div>
        <button class="back-link" id="back-home">
          <span class="arr">←</span>
          <span>${esc(t("menu.backHome"))}</span>
        </button>
        <div class="detail-layout">
          <div class="hero-preview">
            <div class="preview-frame" style="--accent:${color}; max-width: 100%; aspect-ratio: 16/10;">
              <div class="preview-grid" aria-hidden="true"></div>
              <div class="preview-glow" style="background:${color};" aria-hidden="true"></div>
              <div class="preview-scanline" aria-hidden="true"></div>
              <div class="preview-corner tl"></div>
              <div class="preview-corner tr"></div>
              <div class="preview-corner bl"></div>
              <div class="preview-corner br"></div>
              <div class="preview-content">
                <img class="preview-icon" src="${iconDataUri((meta?.icon ?? gameId) as IconName, color, meta?.color2 ?? "#fff")}" alt="${esc(name)} icon" style="color:${color}" />
                <p class="preview-title" style="color:${color}; text-shadow: 0 0 16px ${color}, 0 0 36px ${color};">${esc(name)}</p>
                <p class="preview-sub">${esc(tagline)}</p>
              </div>
            </div>
          </div>
          <div class="detail-info">
            <div class="detail-badge" style="border-color:${color}55;color:${color};background:${color}14">${esc(t("menu.gameIntro"))}</div>
            <h1 class="detail-title">${esc(name)}</h1>
            <p class="detail-tagline">${esc(tagline)}</p>
            <p class="detail-desc">${esc(desc)}</p>
            <div class="detail-stats">
              <div class="detail-stat">
                <span class="detail-stat-label">${esc(t("menu.myBest"))}</span>
                <span class="detail-stat-value yellow">${esc(bestLabel)}</span>
              </div>
              <div class="detail-stat">
                <span class="detail-stat-label">${esc(l === "zh-CN" ? "人气" : "Popularity")}</span>
                <span class="detail-stat-value cyan">${esc(popularity)}</span>
              </div>
            </div>
            <button class="btn-primary" id="start-play" data-game-id="${esc(gameId)}">
              <span class="play-tri" aria-hidden="true"></span>
              ${esc(t("menu.startPlay"))}
            </button>
            <div class="detail-controls">
              <h3>${esc(t("menu.controls"))}</h3>
              <div class="control-list">
                ${controls.map(c => `
                  <div class="control-item">
                    <span class="keys">${c.keys.map(k => `<span class="kbd">${esc(k)}</span>`).join("")}</span>
                    <span>${esc(c.action)}</span>
                  </div>`).join("")}
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
    <footer class="footer">
      <span>NeonArcade</span> · ${l === "zh-CN" ? "经典街机游戏合集" : "Classic arcade collection"} · © 2026
    </footer>
  `;
}

function renderPlay(gameId: string, route: { view: View; q: string; gameId: string | null }): string {
  const entry = gameRegistry.get(gameId);
  const meta = getGameMeta(gameId);
  const l = lang();
  if (!entry) {
    return `
      ${renderTopbar(route)}
      <main class="page">
        <div class="empty-state">Game not found. <button class="back-link" id="back-home">Back</button></div>
      </main>`;
  }
  const name = t(`game.${gameId}`);
  const color = meta?.color ?? "#8a5cff";
  const controls = getControlsForGame(gameId, l);

  return `
    ${renderTopbar(route)}
    <main class="page">
      <div class="detail-view">
        <div class="breadcrumbs">
          <a href="#/" id="bc-home">${esc(l === "zh-CN" ? "首页" : "Home")}</a>
          <span class="sep">/</span>
          <a href="#/game/${esc(gameId)}" id="bc-game">${esc(name)}</a>
          <span class="sep">/</span>
          <span>${esc(t("menu.playPage"))}</span>
        </div>
        <div style="display:flex; gap:12px; flex-wrap:wrap; align-items:center;">
          <button class="back-link" id="back-to-intro" data-game-id="${esc(gameId)}">
            <span class="arr">←</span>
            <span>${esc(t("menu.backToIntro"))}</span>
          </button>
          <button class="back-link" id="back-home">
            <span class="arr">⌂</span>
            <span>${esc(t("menu.backHome"))}</span>
          </button>
        </div>

        <div class="play-layout">
          <aside class="play-side play-side-left">
            <div class="panel-card">
              <div class="panel-kicker" style="color:${color}">${esc(t("menu.gameIntro"))}</div>
              <h2 class="panel-title">${esc(name)}</h2>
              <p class="panel-desc">${esc(meta?.description[l] ?? "")}</p>
            </div>
            <div class="panel-card">
              <div class="panel-kicker">${esc(t("menu.controls"))}</div>
              <div class="control-list">
                ${controls.map(c => `
                  <div class="control-item">
                    <span class="keys">${c.keys.map(k => `<span class="kbd">${esc(k)}</span>`).join("")}</span>
                    <span>${esc(c.action)}</span>
                  </div>`).join("")}
              </div>
            </div>
          </aside>

          <div class="play-center">
            <div class="game-stage">
              <div class="stage-top">
                <div class="stage-title"><span class="stage-dot" id="play-status-dot"></span><span>${esc(name)}</span></div>
                <div class="stage-hint" id="play-status-text">${esc(t("menu.running"))}</div>
              </div>
              <div id="game-container"></div>
              ${renderGameError()}
              <div class="virtual-controls" aria-label="Virtual controls">
                <div class="virtual-pause-wrap">
                  <button class="virtual-pause-btn" id="btn-pause-virtual" type="button" aria-label="${esc(t("menu.pause"))}" title="${esc(t("menu.pause"))}">
                    <span class="pause-icon pause" aria-hidden="true"><span></span><span></span></span>
                    <span class="pause-label">${esc(t("menu.pause"))}</span>
                  </button>
                </div>
                <div class="joystick-wrap">
                  <div class="joystick-label">${esc(l === "zh-CN" ? "虚拟摇杆" : "Joystick")}</div>
                  <div class="joystick" id="virtual-joystick">
                    <div class="joystick-ring"></div>
                    <div class="joystick-stick" id="joystick-stick"></div>
                    <div class="joystick-dir up">▲</div>
                    <div class="joystick-dir down">▼</div>
                    <div class="joystick-dir left">◀</div>
                    <div class="joystick-dir right">▶</div>
                  </div>
                </div>
                <div class="action-wrap">
                  <div class="joystick-label">${esc(l === "zh-CN" ? "动作" : "Action")}</div>
                  <button class="action-btn" id="virtual-action-btn" type="button" aria-label="Action">A</button>
                  <div class="action-sub">${esc(l === "zh-CN" ? "确认 / 动作" : "Confirm / Action")}</div>
                </div>
              </div>
            </div>
          </div>

          <aside class="play-side play-side-right">
            <div class="panel-card">
              <div class="panel-kicker">${esc(t("menu.playPage"))}</div>
              <p class="panel-desc">${esc(l === "zh-CN" ? "你可以随时开始、暂停或继续当前游戏。" : "Start, pause, or resume the current game at any time.")}</p>
              <div class="play-actions">
                <button class="btn-primary play-action-btn" id="btn-start" type="button">${esc(t("menu.start"))}</button>
                <button class="btn-secondary play-action-btn" id="btn-pause" type="button">${esc(t("menu.pause"))}</button>
                <button class="btn-secondary play-action-btn" id="btn-restart" type="button">${esc(t("menu.restart"))}</button>
              </div>
            </div>
            <div class="panel-card">
              <div class="panel-kicker">${esc(l === "zh-CN" ? "提示" : "Tip")}</div>
              <p class="panel-desc" style="margin:0;">${esc(l === "zh-CN" ? "暂停后可继续；开始/重开会重新开始本局。" : "Pause to take a break. Start/Restart will begin a fresh run.")}</p>
            </div>
          </aside>
        </div>
      </div>
    </main>
    <footer class="footer">
      <span>NeonArcade</span> · ${l === "zh-CN" ? "经典街机游戏合集" : "Classic arcade collection"} · © 2026
    </footer>
  `;
}

function getSystemSceneKey(view: View): SystemSceneKey | null {
  if (view === "menu") return "Menu";
  if (view === "leaderboard") return "Leaderboard";
  if (view === "settings") return "Settings";
  return null;
}

function renderGameError(): string {
  return `<div id="game-error" class="game-error" role="alert" hidden>
    <span id="game-error-text"></span>
    <button id="btn-retry" class="btn-secondary" type="button">${esc(t("menu.retry"))}</button>
  </div>`;
}

function renderSystemScene(sceneKey: SystemSceneKey, route: Route): string {
  const l = lang();
  const title = sceneKey === "Menu"
    ? t("menu.allGames")
    : sceneKey === "Leaderboard" ? t("board.title") : t("settings.title");
  const hint = sceneKey === "Menu"
    ? t("menu.hint")
    : sceneKey === "Leaderboard" ? t("board.hint") : t("settings.hint");

  return `
    ${renderTopbar(route)}
    <main class="page">
      <div class="detail-view">
        <div class="breadcrumbs">
          <a href="#/" id="bc-home">${esc(l === "zh-CN" ? "首页" : "Home")}</a>
          <span class="sep">/</span>
          <span>${esc(title)}</span>
        </div>
        <button class="back-link" id="back-home" type="button">
          <span class="arr">←</span>
          <span>${esc(t("menu.backHome"))}</span>
        </button>
        <div class="game-stage system-stage">
          <div class="stage-top">
            <div class="stage-title"><span class="stage-dot"></span><span>${esc(title)}</span></div>
            <div class="stage-hint">${esc(hint)}</div>
          </div>
          <div id="game-container"></div>
          ${renderGameError()}
        </div>
      </div>
    </main>
    <footer class="footer">
      <span>NeonArcade</span> · ${l === "zh-CN" ? "经典街机游戏合集" : "Classic arcade collection"} · © 2026
    </footer>
  `;
}

function wireSystemScene(route: Route, sceneKey: SystemSceneKey): void {
  wireCommon(route);
  document.getElementById("back-home")?.addEventListener("click", () => navigateTo("/"));
  document.getElementById("bc-home")?.addEventListener("click", (event) => {
    event.preventDefault();
    navigateTo("/");
  });
  document.getElementById("btn-retry")?.addEventListener("click", () => {
    destroyPhaser();
    mountPhaserScene(sceneKey, null);
  });
}

function cancelScheduledMount(): void {
  if (mountFrame !== null) {
    cancelAnimationFrame(mountFrame);
    mountFrame = null;
  }
}

function cancelPendingMountWaits(): void {
  const waiters = [...mountWaiters];
  mountWaiters.clear();
  for (const cancel of waiters) cancel();
}

function destroyPhaser(): void {
  mountGeneration += 1;
  mountFailed = false;
  cancelPendingMountWaits();
  cancelScheduledMount();
  const game = phaserGame;
  phaserGame = null;
  currentPlayGameId = null;
  currentSceneKey = null;
  if (game) {
    const canvas = game.canvas;
    try {
      game.destroy(true);
    } catch (error) {
      // A failed destroy must not prevent the DOM route from changing.
      console.error("[arcade] Failed to destroy Phaser game", error);
    }
    // Phaser defers destroy() until its next frame. Remove the old canvas now
    // so a failed boot cannot leave it behind when a replacement is mounted.
    if (canvas?.parentNode) canvas.parentNode.removeChild(canvas);
  }
  clearGlobalVirtualInput();
}

function schedulePhaserMount(mount: () => void): void {
  cancelScheduledMount();
  const generation = mountGeneration;
  mountFrame = requestAnimationFrame(() => {
    mountFrame = null;
    if (generation !== mountGeneration) return;
    try {
      mount();
    } catch (error) {
      if (generation === mountGeneration) showMountError(error);
    }
  });
}

function isCurrentMount(game: Phaser.Game, generation: number): boolean {
  return phaserGame === game && generation === mountGeneration;
}

function clearMountError(): void {
  mountFailed = false;
  const errorElement = document.getElementById("game-error");
  if (errorElement) errorElement.hidden = true;
}

function isMountErrorVisible(): boolean {
  const errorElement = document.getElementById("game-error");
  return mountFailed || (errorElement !== null && !errorElement.hidden);
}

function showMountError(error: unknown): void {
  console.error("[arcade] Failed to start Phaser scene", error);
  mountFailed = true;
  const errorText = document.getElementById("game-error-text");
  const errorElement = document.getElementById("game-error");
  if (errorText) errorText.textContent = t("menu.loadError");
  if (errorElement) errorElement.hidden = false;
}

function waitForGameReady(game: Phaser.Game): Promise<boolean> {
  // Game.isBooted is set during boot(), before the renderer/textures are
  // ready. SceneManager.isBooted flips on the actual Core READY event.
  if (game.scene.isBooted) return Promise.resolve(true);
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    function cleanup(): void {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      mountWaiters.delete(cancel);
      game.events.off(Phaser.Core.Events.READY, onReady);
      game.events.off(Phaser.Core.Events.DESTROY, onDestroy);
    }
    function finish(ready: boolean): void {
      cleanup();
      resolve(ready);
    }
    function onReady(): void {
      finish(true);
    }
    function onDestroy(): void {
      finish(false);
    }
    function cancel(): void {
      finish(false);
    }
    mountWaiters.add(cancel);
    // A renderer/boot failure does not necessarily emit DESTROY. Do not leave
    // an async mount pending forever when that happens.
    timer = setTimeout(() => finish(false), 10_000);
    try {
      game.events.once(Phaser.Core.Events.READY, onReady);
      game.events.once(Phaser.Core.Events.DESTROY, onDestroy);
    } catch (error) {
      cleanup();
      throw error;
    }
  });
}

async function bootAndStart(
  game: Phaser.Game,
  sceneKey: string,
  generation: number,
  requireGameScene: boolean,
): Promise<void> {
  try {
    const [
      { loadGameScenes },
      { SOUNDS },
      { MenuScene },
      { LeaderboardScene },
      { SettingsScene },
      { GameOverScene },
    ] = await Promise.all([
      import("../games/scenes"),
      import("../services/sounds"),
      import("../scenes/MenuScene"),
      import("../scenes/LeaderboardScene"),
      import("../scenes/SettingsScene"),
      import("../scenes/GameOverScene"),
    ]);
    if (!isCurrentMount(game, generation)) return;

    const ready = await waitForGameReady(game);
    if (!isCurrentMount(game, generation)) return;
    if (!ready) {
      showMountError(new Error("Phaser boot did not complete"));
      return;
    }

    if (!game.scene.getScene("Menu")) game.scene.add("Menu", MenuScene, false);
    if (!game.scene.getScene("Leaderboard")) game.scene.add("Leaderboard", LeaderboardScene, false);
    if (!game.scene.getScene("Settings")) game.scene.add("Settings", SettingsScene, false);
    if (!game.scene.getScene("GameOver")) game.scene.add("GameOver", GameOverScene, false);

    const bootKey = "__web_boot__";
    class WebBootScene extends Phaser.Scene {
      private ready: Promise<void> = Promise.resolve();
      private loadError: unknown = null;
      private failed = false;

      constructor() { super(bootKey); }

      preload(): void {
        for (const [key, url] of Object.entries(SOUNDS)) {
          this.load.audio(key, url);
        }
        this.ready = loadGameScenes(game, requireGameScene ? sceneKey : undefined).catch((error: unknown) => {
          this.loadError = error;
          this.failed = true;
        });
      }

      async create(): Promise<void> {
        try {
          await this.ready;
          if (!isCurrentMount(game, generation)) return;
          if (this.failed) throw this.loadError;
          queueSceneTransition(this, sceneKey);
        } catch (error) {
          if (isCurrentMount(game, generation)) showMountError(error);
        }
      }
    }

    if (!isCurrentMount(game, generation)) return;
    if (!game.scene.getScene(bootKey)) {
      game.scene.add(bootKey, WebBootScene, true);
    } else {
      queueSceneTransition(game, bootKey);
    }
  } catch (error) {
    if (isCurrentMount(game, generation)) showMountError(error);
  }
}

function mountPhaserForGame(gameId: string): void {
  const entry = gameRegistry.get(gameId);
  if (!entry) return;
  mountPhaserScene(entry.sceneKey, gameId);
}

function mountPhaserScene(sceneKey: string, gameId: string | null): void {
  // Reuse the existing game instance when switching language on the same page.
  if (
    phaserGame &&
    currentSceneKey === sceneKey &&
    currentPlayGameId === gameId &&
    !isMountErrorVisible()
  ) {
    const canvas = phaserGame.canvas;
    const container = document.getElementById("game-container");
    if (canvas && container && canvas.parentElement !== container) {
      container.appendChild(canvas);
    }
    window.dispatchEvent(new Event("resize"));
    return;
  }

  destroyPhaser();
  clearMountError();

  const config: Phaser.Types.Core.GameConfig = {
    ...gameConfig,
    parent: "game-container",
    scene: undefined,
  };

  try {
    const game = new Phaser.Game(config);
    phaserGame = game;
    currentPlayGameId = gameId;
    currentSceneKey = sceneKey;
    const generation = mountGeneration;
    setupIntegerScaling(game);
    void bootAndStart(game, sceneKey, generation, gameId !== null);
  } catch (error) {
    destroyPhaser();
    showMountError(error);
  }
}

function startClock(): void {
  if (clockTimer) window.clearInterval(clockTimer);
  const tick = () => {
    const now = new Date();
    const timeEl = document.getElementById("clock-time");
    const dateEl = document.getElementById("clock-date");
    if (timeEl) timeEl.textContent = formatTime(now);
    if (dateEl) dateEl.textContent = formatDate(now);
  };
  tick();
  clockTimer = window.setInterval(tick, 1000);
}

function wireCommon(route: { view: View; q: string; gameId: string | null }): void {
  document.getElementById("brand-home")?.addEventListener("click", (e) => {
    e.preventDefault();
    searchQuery = "";
    navigateTo("/");
  });

  document.getElementById("lang-toggle")?.addEventListener("click", () => {
    const next = lang() === "zh-CN" ? "en" : "zh-CN";
    settingsService.update({ language: next });
    const routeNow = getRoute();
    // On play page, re-render the DOM shell but keep the running Phaser game.
    render({ preservePlayGame: routeNow.view === "play" });
  });

  document.querySelectorAll<HTMLAnchorElement>(".nav-link[href^='#/']").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const href = link.getAttribute("href");
      if (href) navigateTo(href);
    });
  });

  const search = document.getElementById("search-input") as HTMLInputElement | null;
  if (search) {
    search.addEventListener("input", () => {
      searchQuery = search.value;
    });
    search.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const q = search.value.trim();
        searchQuery = q;
        navigateTo(`/search?q=${encodeURIComponent(q)}`);
      }
    });
    // On search page, keep query in sync when typing then Enter; also allow Escape to clear.
    search.addEventListener("search", () => {
      // native clear in some browsers
      if (search.value === "") {
        searchQuery = "";
        if (route.view === "search") navigateTo("/search?q=");
      }
    });
  }
}

function wireGameCards(): void {
  document.querySelectorAll<HTMLElement>(".game-card[data-game-id]").forEach((card) => {
    const go = () => {
      const id = card.dataset.gameId;
      if (id) navigateTo(`/game/${id}`);
    };
    card.addEventListener("click", go);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        go();
      }
    });
  });
}

function wireHome(route: { view: View; q: string; gameId: string | null }): void {
  wireCommon(route);
  document.getElementById("play-featured")?.addEventListener("click", () => {
    const id = (document.getElementById("play-featured") as HTMLElement).dataset.gameId;
    if (id) navigateTo(`/game/${id}`);
  });
  wireGameCards();
}

function wireSearch(route: { view: View; q: string; gameId: string | null }): void {
  wireCommon(route);
  document.getElementById("back-home")?.addEventListener("click", () => navigateTo("/"));
  wireGameCards();
}

function wireDetail(route: { view: View; q: string; gameId: string | null }): void {
  wireCommon(route);
  document.getElementById("back-home")?.addEventListener("click", () => navigateTo("/"));
  document.getElementById("bc-home")?.addEventListener("click", (e) => { e.preventDefault(); navigateTo("/"); });
  document.getElementById("start-play")?.addEventListener("click", () => {
    const id = (document.getElementById("start-play") as HTMLElement | null)?.dataset.gameId;
    if (id) navigateTo(`/play/${id}`);
  });
}

function setPlayStatus(paused: boolean, gameOver = false): void {
  const dot = document.getElementById("play-status-dot");
  const text = document.getElementById("play-status-text");
  const pauseBtn = document.getElementById("btn-pause") as HTMLButtonElement | null;
  const pauseBtnVirtual = document.getElementById("btn-pause-virtual") as HTMLButtonElement | null;
  const statusColor = gameOver ? "#ff4d4d" : paused ? "#ffb84d" : "#4dff88";
  if (dot) {
    dot.style.background = statusColor;
    dot.style.boxShadow = `0 0 10px ${statusColor}`;
  }
  if (text) {
    text.textContent = gameOver ? t("gameover.title") : paused ? t("menu.paused") : t("menu.running");
  }
  if (pauseBtn) {
    pauseBtn.textContent = paused ? t("menu.resume") : t("menu.pause");
    pauseBtn.disabled = gameOver;
  }
  if (pauseBtnVirtual) {
    const label = paused ? t("menu.resume") : t("menu.pause");
    pauseBtnVirtual.innerHTML = paused
      ? `<span class="pause-icon play" aria-hidden="true"><span class="tri"></span></span><span class="pause-label">${esc(label)}</span>`
      : `<span class="pause-icon pause" aria-hidden="true"><span></span><span></span></span><span class="pause-label">${esc(label)}</span>`;
    pauseBtnVirtual.setAttribute("aria-label", label);
    pauseBtnVirtual.title = label;
    pauseBtnVirtual.classList.toggle("is-paused", paused);
    pauseBtnVirtual.disabled = gameOver;
  }
}

type VirtualAction = "up" | "down" | "left" | "right" | "confirm";

function dispatchKey(code: string, key: string, type: "keydown" | "keyup"): void {
  window.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true }));
}

function setVirtualAction(action: VirtualAction, pressed: boolean): void {
  // Keep a global virtual state that Phaser's InputService can read.
  // This is more reliable than synthetic KeyboardEvents across browsers/focus.
  setGlobalVirtualAction(action, pressed);
  const type = pressed ? "keydown" : "keyup";
  switch (action) {
    case "up": dispatchKey("ArrowUp", "ArrowUp", type); break;
    case "down": dispatchKey("ArrowDown", "ArrowDown", type); break;
    case "left": dispatchKey("ArrowLeft", "ArrowLeft", type); break;
    case "right": dispatchKey("ArrowRight", "ArrowRight", type); break;
    case "confirm": dispatchKey("Enter", "Enter", type); break;
  }
}

function wireVirtualControls(): void {
  const joystick = document.getElementById("virtual-joystick") as HTMLElement | null;
  const stick = document.getElementById("joystick-stick") as HTMLElement | null;
  const actionBtn = document.getElementById("virtual-action-btn") as HTMLButtonElement | null;
  if (!joystick || !stick || !actionBtn) return;

  const activeDirs = new Set<VirtualAction>();
  let pointerId: number | null = null;

  const applyDirs = (next: Set<VirtualAction>) => {
    (["up", "down", "left", "right"] as VirtualAction[]).forEach((dir) => {
      const was = activeDirs.has(dir);
      const now = next.has(dir);
      if (was !== now) setVirtualAction(dir, now);
    });
    activeDirs.clear();
    next.forEach((d) => activeDirs.add(d));
  };

  const resetStick = () => {
    stick.style.transform = "translate(0px, 0px)";
    applyDirs(new Set());
  };

  const updateFromPointer = (clientX: number, clientY: number) => {
    const rect = joystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const max = rect.width * 0.28;
    const dist = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(dist, max);
    const nx = (dx / dist) * clamped;
    const ny = (dy / dist) * clamped;
    stick.style.transform = `translate(${nx}px, ${ny}px)`;

    const threshold = max * 0.35;
    const next = new Set<VirtualAction>();
    if (nx < -threshold) next.add("left");
    if (nx > threshold) next.add("right");
    if (ny < -threshold) next.add("up");
    if (ny > threshold) next.add("down");
    applyDirs(next);
  };

  joystick.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    pointerId = e.pointerId;
    joystick.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  });
  joystick.addEventListener("pointermove", (e) => {
    if (pointerId !== e.pointerId) return;
    e.preventDefault();
    updateFromPointer(e.clientX, e.clientY);
  });
  const end = (e: PointerEvent) => {
    if (pointerId !== e.pointerId) return;
    pointerId = null;
    resetStick();
  };
  joystick.addEventListener("pointerup", end);
  joystick.addEventListener("pointercancel", end);
  joystick.addEventListener("lostpointercapture", () => { pointerId = null; resetStick(); });

  const pressAction = (e: PointerEvent) => { e.preventDefault(); actionBtn.setPointerCapture?.(e.pointerId); actionBtn.classList.add("pressed"); setVirtualAction("confirm", true); };
  const releaseAction = (e: PointerEvent) => { e.preventDefault(); actionBtn.classList.remove("pressed"); setVirtualAction("confirm", false); };
  actionBtn.addEventListener("pointerdown", pressAction);
  actionBtn.addEventListener("pointerup", releaseAction);
  actionBtn.addEventListener("pointercancel", releaseAction);
  actionBtn.addEventListener("lostpointercapture", () => { actionBtn.classList.remove("pressed"); setVirtualAction("confirm", false); });

  // Safety: clear stuck virtual input when pointer/focus is lost.
  window.addEventListener("blur", () => { pointerId = null; resetStick(); actionBtn.classList.remove("pressed"); setVirtualAction("confirm", false); clearGlobalVirtualInput(); }, { passive: true });
}

/**
 * Start a fresh run without racing Phaser's scene queue. If the target is still
 * being loaded by the current mount, leave that mount alone and let boot finish.
 */
function startOrRestartGame(gameId: string): void {
  const entry = gameRegistry.get(gameId);
  if (!entry) return;

  const game = phaserGame;
  if (isMountErrorVisible() || !game) {
    destroyPhaser();
    mountPhaserForGame(gameId);
    setPlayStatus(false);
    return;
  }

  const sceneKey = entry.sceneKey;
  if (game.scene.getScene(sceneKey)) {
    if (!queueSceneTransition(game, sceneKey)) {
      destroyPhaser();
      mountPhaserForGame(gameId);
      setPlayStatus(false);
      return;
    }
    currentPlayGameId = gameId;
    currentSceneKey = sceneKey;
  } else if (currentPlayGameId !== gameId || currentSceneKey !== sceneKey) {
    // A different mount may not own this scene yet. Reuse the normal loader
    // path rather than calling start() for an unregistered key.
    destroyPhaser();
    mountPhaserForGame(gameId);
    setPlayStatus(false);
    return;
  }

  // The target may be a queued addition owned by the current boot. Waking the
  // loop and refreshing the DOM status is safe while that boot completes.
  game.loop.wake();
  setPlayStatus(false);
}

function wirePlay(route: { view: View; q: string; gameId: string | null }): void {
  wireCommon(route);
  document.getElementById("back-home")?.addEventListener("click", () => navigateTo("/"));
  document.getElementById("bc-home")?.addEventListener("click", (e) => { e.preventDefault(); navigateTo("/"); });
  const backIntro = document.getElementById("back-to-intro");
  backIntro?.addEventListener("click", () => {
    const id = backIntro.dataset.gameId;
    if (id) navigateTo(`/game/${id}`);
  });
  const bcGame = document.getElementById("bc-game");
  bcGame?.addEventListener("click", (e) => {
    e.preventDefault();
    const id = route.gameId;
    if (id) navigateTo(`/game/${id}`);
  });

  const gameId = route.gameId;
  document.getElementById("btn-retry")?.addEventListener("click", () => {
    if (!gameId) return;
    destroyPhaser();
    mountPhaserForGame(gameId);
    setPlayStatus(false);
  });
  document.getElementById("btn-start")?.addEventListener("click", () => {
    if (gameId) startOrRestartGame(gameId);
  });

  document.getElementById("btn-restart")?.addEventListener("click", () => {
    if (gameId) startOrRestartGame(gameId);
  });

  const togglePause = () => {
    if (!phaserGame) return;
    if (phaserGame.loop.running) {
      phaserGame.loop.sleep();
      setPlayStatus(true);
    } else {
      phaserGame.loop.wake();
      setPlayStatus(false);
    }
  };

  document.getElementById("btn-pause")?.addEventListener("click", togglePause);
  document.getElementById("btn-pause-virtual")?.addEventListener("click", togglePause);

  wireVirtualControls();

  // Initialize status from both the loop and the current settlement scene.
  if (phaserGame) {
    const gameOverScene = phaserGame.scene.getScene("GameOver");
    const gameOver = Boolean(
      gameOverScene &&
        (gameOverScene.sys.settings.active ||
          gameOverScene.sys.isPaused() ||
          gameOverScene.sys.isSleeping()),
    );
    setPlayStatus(!phaserGame.loop.running, gameOver);
  }
}

function render(options?: { preservePlayGame?: boolean }): void {
  const root = document.getElementById("app");
  if (!root) return;

  const route = getRoute();
  const systemSceneKey = getSystemSceneKey(route.view);
  const preservePlayGame = options?.preservePlayGame === true && route.view === "play";
  // Every ordinary render invalidates pending mounts, including play -> play
  // navigation. Only the language-toggle path explicitly preserves a game.
  if (!preservePlayGame) {
    destroyPhaser();
  }
  // keep searchQuery in sync for topbar when not on search route
  if (route.view === "search") searchQuery = route.q;

  if (route.view === "search") {
    root.innerHTML = renderSearch(route);
    wireSearch(route);
  } else if (route.view === "game" && route.gameId) {
    root.innerHTML = renderGameDetail(route.gameId, route);
    wireDetail(route);
  } else if (route.view === "play" && route.gameId) {
    const gameId = route.gameId;
    const gameEntry = gameRegistry.get(gameId);
    if (!gameEntry) destroyPhaser();
    root.innerHTML = renderPlay(gameId, route);
    wirePlay(route);
    if (gameEntry) schedulePhaserMount(() => mountPhaserForGame(gameId));
  } else if (systemSceneKey) {
    root.innerHTML = renderSystemScene(systemSceneKey, route);
    wireSystemScene(route, systemSceneKey);
    schedulePhaserMount(() => mountPhaserScene(systemSceneKey, null));
  } else {
    root.innerHTML = renderHome(route);
    wireHome(route);
  }

  startClock();
}

function handleSceneTransition(event: Event): void {
  const detail = (event as CustomEvent<{ game?: Phaser.Game; sceneKey?: string }>).detail;
  const sceneKey = detail?.sceneKey;
  if (detail?.game !== phaserGame) return;
  const route = getRoute();
  if (!sceneKey || route.view !== "play" || !route.gameId) return;

  if (sceneKey === "GameOver") {
    setPlayStatus(false, true);
    return;
  }

  const entry = gameRegistry.get(route.gameId);
  if (entry?.sceneKey !== sceneKey) return;
  currentPlayGameId = route.gameId;
  currentSceneKey = sceneKey;
  setPlayStatus(phaserGame ? !phaserGame.loop.running : false);
}

export function initApp(): void {
  window.addEventListener("hashchange", () => render());
  window.addEventListener(SCENE_TRANSITION_EVENT, handleSceneTransition);
  render();
}
