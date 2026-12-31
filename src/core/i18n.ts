/**
 * i18n catalogs and lookup — pure TypeScript (DESIGN.md §7 i18n).
 * zh-CN is the source language; every key must exist in every language
 * (enforced by tests). Scene code goes through services/i18n.ts `t()`.
 */
import type { Language } from "./settings";

export const CATALOG: Readonly<Record<Language, Readonly<Record<string, string>>>> = {
  "zh-CN": {
    "boot.loading": "加载中...",

    "menu.subtitle": "霓虹街机 · 选一个游戏",
    "menu.hint": "↑↓ 选择 · Enter 开始 · 也可以点按",
    "menu.best": "最佳 {n}",
    "menu.leaderboard": "排行榜",
    "menu.settings": "设置",
    "menu.search": "搜索游戏...",
    "menu.searchEmpty": "没有找到匹配的游戏",
    "menu.allGames": "全部游戏",
    "menu.featured": "今日推荐",
    "menu.playNow": "开始游戏",
    "menu.player": "玩家",
    "menu.guest": "游客",
    "menu.online": "在线",
    "menu.popular": "人气 {n}",
    "menu.gamesCount": "{n} 款游戏",
    "menu.tag.classic": "经典",
    "menu.tag.action": "动作",
    "menu.tag.arcade": "街机",
    "menu.hero.kicker": "霓虹街机厅",
    "menu.hero.title": "准备好开玩了吗？",
    "menu.hero.desc": "经典街机游戏合集，随时来一局。挑战高分，刷新记录！",
    "menu.featuredLabel": "最佳游戏",
    "menu.back": "返回",
    "menu.searchResults": "搜索结果",
    "menu.searchFor": "“{q}”的搜索结果",
    "menu.resultsCount": "找到 {n} 个结果",
    "menu.backHome": "返回首页",
    "menu.backToIntro": "返回介绍",
    "menu.startPlay": "进入游玩",
    "menu.gameIntro": "游戏介绍",
    "menu.playPage": "游戏控制",
    "menu.controls": "操作说明",
    "menu.myBest": "我的最高分",
    "menu.noRecord": "暂无记录",
    "menu.start": "开始",
    "menu.pause": "暂停",
    "menu.resume": "继续",
    "menu.restart": "重开",
    "menu.retry": "重试",
    "menu.loadError": "场景加载失败，请重试。",
    "menu.paused": "已暂停",
    "menu.running": "进行中",
    "menu.langSwitch": "English",

    "game.snake": "贪吃蛇",
    "game.brick": "打砖块",
    "game.dodge": "陨石躲避",
    "game.snake.desc": "吞食能量点，不断成长",
    "game.brick.desc": "反弹能量球，击碎砖块",
    "game.dodge.desc": "闪避陨石，收集星星",

    "gameover.title": "游戏结束",
    "gameover.rank": "第 {n} 名",
    "gameover.noRank": "未进入 Top 10",
    "gameover.record": "★ 新纪录 ★",
    "gameover.replay": "再来一局",
    "gameover.menu": "返回大厅",
    "gameover.hint": "Enter 重来 · Esc 大厅",

    "board.title": "排行榜",
    "board.hint": "←→ 切换游戏 · ↑↓ 选择",
    "board.empty": "暂无记录",
    "board.rank": "名次",
    "board.score": "分数",
    "board.viewAll": "查看全部游戏排行榜",
    "board.clear": "清空记录",
    "board.confirm": "再次确认清空",
    "board.cleared": "已清空",
    "board.clearFailed": "无法清空记录，请重试。",
    "board.back": "返回",

    "settings.title": "设置",
    "settings.masterVolume": "主音量",
    "settings.sfxVolume": "音效音量",
    "settings.muted": "静音",
    "settings.language": "语言",
    "settings.on": "开",
    "settings.off": "关",
    "settings.hint": "↑↓ 选择 · ←→ 调整 · Esc 返回",

    "hud.score": "得分 {n}",
    "hud.lives": "生命 {n}",
    "hud.time": "时间 {n}s",
  },
  en: {
    "boot.loading": "Loading...",

    "menu.subtitle": "Neon Arcade · Pick a game",
    "menu.hint": "↑↓ select · Enter start · tap to play",
    "menu.best": "Best {n}",
    "menu.leaderboard": "Leaderboard",
    "menu.settings": "Settings",
    "menu.search": "Search games...",
    "menu.searchEmpty": "No matching games found",
    "menu.allGames": "All Games",
    "menu.featured": "Featured",
    "menu.playNow": "Play Now",
    "menu.player": "Player",
    "menu.guest": "Guest",
    "menu.online": "Online",
    "menu.popular": "{n} playing",
    "menu.gamesCount": "{n} games",
    "menu.tag.classic": "Classic",
    "menu.tag.action": "Action",
    "menu.tag.arcade": "Arcade",
    "menu.hero.kicker": "NEON ARCADE",
    "menu.hero.title": "Ready to play?",
    "menu.hero.desc": "A collection of classic arcade games. Jump in anytime, chase high scores, and break records!",
    "menu.featuredLabel": "Best Game",
    "menu.back": "Back",
    "menu.searchResults": "Search Results",
    "menu.searchFor": "Results for \"{q}\"",
    "menu.resultsCount": "{n} results found",
    "menu.backHome": "Back to home",
    "menu.backToIntro": "Back to intro",
    "menu.startPlay": "Play Game",
    "menu.gameIntro": "Game Intro",
    "menu.playPage": "Game Controls",
    "menu.controls": "Controls",
    "menu.myBest": "My Best",
    "menu.noRecord": "No record",
    "menu.start": "Start",
    "menu.pause": "Pause",
    "menu.resume": "Resume",
    "menu.restart": "Restart",
    "menu.retry": "Retry",
    "menu.loadError": "The scene could not be loaded. Please try again.",
    "menu.paused": "Paused",
    "menu.running": "Running",
    "menu.langSwitch": "中文",

    "game.snake": "Snake",
    "game.brick": "Breakout",
    "game.dodge": "Meteor Dodge",
    "game.snake.desc": "Eat energy dots and grow longer",
    "game.brick.desc": "Bounce the ball and smash bricks",
    "game.dodge.desc": "Dodge meteors and collect stars",

    "gameover.title": "Game Over",
    "gameover.rank": "Rank {n}",
    "gameover.noRank": "Not in Top 10",
    "gameover.record": "★ NEW RECORD ★",
    "gameover.replay": "Play again",
    "gameover.menu": "Back to arcade",
    "gameover.hint": "Enter replay · Esc arcade",

    "board.title": "Leaderboard",
    "board.hint": "←→ switch game · ↑↓ select",
    "board.empty": "No records yet",
    "board.rank": "Rank",
    "board.score": "Score",
    "board.viewAll": "View all game leaderboards",
    "board.clear": "Clear records",
    "board.confirm": "Press again to confirm",
    "board.cleared": "Cleared",
    "board.clearFailed": "Could not clear records. Please try again.",
    "board.back": "Back",

    "settings.title": "Settings",
    "settings.masterVolume": "Master volume",
    "settings.sfxVolume": "SFX volume",
    "settings.muted": "Mute",
    "settings.language": "Language",
    "settings.on": "On",
    "settings.off": "Off",
    "settings.hint": "↑↓ select · ←→ adjust · Esc back",

    "hud.score": "Score {n}",
    "hud.lives": "Lives {n}",
    "hud.time": "Time {n}s",
  },
};

export type TranslationParams = Readonly<Record<string, string | number>>;

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/**
 * Look up `key` for `lang`. Falls back to zh-CN, then to the key itself
 * (so missing translations are visible instead of crashing).
 */
export function t(lang: Language, key: string, params?: TranslationParams): string {
  const template = CATALOG[lang][key] ?? CATALOG["zh-CN"][key] ?? key;
  return interpolate(template, params);
}

/** Like `t`, but falls back to `fallback` (e.g. a registry title). */
export function tOr(
  lang: Language,
  key: string,
  fallback: string,
  params?: TranslationParams,
): string {
  const template = CATALOG[lang][key] ?? CATALOG["zh-CN"][key];
  if (template === undefined) return interpolate(fallback, params);
  return interpolate(template, params);
}

/** All keys of a language's catalog (parity checks in tests). */
export function catalogKeys(lang: Language): string[] {
  return Object.keys(CATALOG[lang]).sort();
}
