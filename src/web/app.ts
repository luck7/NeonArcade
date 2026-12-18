/**
 * Home page / UI layer (DOM) — neon arcade landing + game detail/play/search views.
 */
import Phaser from "phaser";
import { gameConfig } from "../config";
import { setupIntegerScaling } from "../services/display";
import { gameRegistry } from "../games/index";
import { getGameMeta, getFeaturedGameId, type GameMeta } from "../games/meta";
import { scoreService, settingsService } from "../services";
import { t } from "../services/i18n";
import type { IconName } from "../games/icons";
import { ICONS } from "../games/icons";

type View = "home" | "search" | "game" | "play";

let phaserGame: Phaser.Game | null = null;
let currentPlayGameId: string | null = null;
let searchQuery = "";
let clockTimer: number | null = null;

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
  const stored = localStorage.getItem("neonarcade.playerName");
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

function getRoute(): { view: View; gameId: string | null; q: string } {
  const hash = window.location.hash.replace(/^#/, "") || "/";
  const [pathPart, queryPart = ""] = hash.split("?");
  const params = new URLSearchParams(queryPart);
  const q = params.get("q") ?? "";
  const play = pathPart.match(/^\/play\/([a-z0-9-]+)$/);
  if (play) return { view: "play", gameId: play[1], q };
  const game = pathPart.match(/^\/game\/([a-z0-9-]+)$/);
  if (game) return { view: "game", gameId: game[1], q };
  if (pathPart === "/search") return { view: "search", gameId: null, q };
  return { view: "home", gameId: null, q };
}

function navigateTo(path: string): void {
  window.location.hash = path;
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
        <div class="detail-layout">
          <div class="game-stage">
            <div class="stage-top">
              <div class="stage-title"><span class="stage-dot"></span><span>${esc(name)}</span></div>
              <div class="stage-hint">${esc(l === "zh-CN" ? "键盘 / 触屏均可操作" : "Keyboard / touch supported")}</div>
            </div>
            <div id="game-container"></div>
          </div>
          <div class="detail-info">
            <div class="detail-badge" style="border-color:${color}55;color:${color};background:${color}14">${esc(t("menu.playPage"))}</div>
            <h1 class="detail-title" style="font-size: clamp(28px, 4vw, 40px);">${esc(name)}</h1>
            <p class="detail-desc">${esc(meta?.description[l] ?? "")}</p>
            <div class="detail-controls" style="margin-top:0; padding-top:0; border-top:0;">
              <h3>${esc(t("menu.controls"))}</h3>
              <div class="control-list">
                ${getControlsForGame(gameId, l).map(c => `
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

function destroyPhaser(): void {
  if (phaserGame) {
    phaserGame.destroy(true);
    phaserGame = null;
  }
  currentPlayGameId = null;
}

async function bootAndStart(game: Phaser.Game, sceneKey: string): Promise<void> {
  const { loadGameScenes } = await import("../games/scenes");
  const { SOUNDS } = await import("../services/sounds");
  const { MenuScene } = await import("../scenes/MenuScene");
  const { LeaderboardScene } = await import("../scenes/LeaderboardScene");
  const { SettingsScene } = await import("../scenes/SettingsScene");
  const { GameOverScene } = await import("../scenes/GameOverScene");

  await new Promise<void>((resolve) => {
    if (game.isBooted) { resolve(); return; }
    game.events.once(Phaser.Core.Events.READY, () => resolve());
  });

  if (!game.scene.getScene("Menu")) game.scene.add("Menu", MenuScene, false);
  if (!game.scene.getScene("Leaderboard")) game.scene.add("Leaderboard", LeaderboardScene, false);
  if (!game.scene.getScene("Settings")) game.scene.add("Settings", SettingsScene, false);
  if (!game.scene.getScene("GameOver")) game.scene.add("GameOver", GameOverScene, false);

  const bootKey = "__web_boot__";
  class WebBootScene extends Phaser.Scene {
    private ready!: Promise<void>;
    constructor() { super(bootKey); }
    preload(): void {
      for (const [key, url] of Object.entries(SOUNDS)) {
        this.load.audio(key, url);
      }
      this.ready = loadGameScenes(game);
    }
    async create(): Promise<void> {
      await this.ready;
      this.scene.start(sceneKey);
    }
  }

  if (!game.scene.getScene(bootKey)) {
    game.scene.add(bootKey, WebBootScene, true);
  } else {
    game.scene.start(bootKey);
  }
}

function mountPhaserForGame(gameId: string): void {
  const entry = gameRegistry.get(gameId);
  if (!entry) return;

  // Reuse the existing game instance when switching language on the same play page.
  if (phaserGame && currentPlayGameId === gameId) {
    const canvas = phaserGame.canvas;
    const container = document.getElementById("game-container");
    if (canvas && container && canvas.parentElement !== container) {
      container.appendChild(canvas);
    }
    window.dispatchEvent(new Event("resize"));
    return;
  }

  destroyPhaser();

  const config: Phaser.Types.Core.GameConfig = {
    ...gameConfig,
    parent: "game-container",
    scene: undefined,
  };

  phaserGame = new Phaser.Game(config);
  currentPlayGameId = gameId;
  setupIntegerScaling(phaserGame);
  void bootAndStart(phaserGame, entry.sceneKey);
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
}

function render(options?: { preservePlayGame?: boolean }): void {
  const root = document.getElementById("app");
  if (!root) return;

  const route = getRoute();
  const preservePlayGame = options?.preservePlayGame === true && route.view === "play";
  if (route.view !== "play" && !preservePlayGame) {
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
    root.innerHTML = renderPlay(route.gameId, route);
    wirePlay(route);
    requestAnimationFrame(() => mountPhaserForGame(route.gameId!));
  } else {
    root.innerHTML = renderHome(route);
    wireHome(route);
  }

  startClock();
}

export function initApp(): void {
  window.addEventListener("hashchange", () => render());
  render();
}
