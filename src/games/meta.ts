import type { IconName } from "./icons";

export interface GameMeta {
  id: string;
  tagline: { "zh-CN": string; en: string };
  description: { "zh-CN": string; en: string };
  /** accent colors for neon card */
  color: string;
  color2: string;
  icon: IconName;
  /** simulated "players online" / popularity for featured pick */
  popularity: number;
}

export const GAME_META: Record<string, GameMeta> = {
  snake: {
    id: "snake",
    tagline: { "zh-CN": "经典永不过时", en: "Classic never gets old" },
    description: {
      "zh-CN": "操控霓虹小蛇吞食能量点，不断成长。撞墙或咬到自己就会游戏结束，看看你能拿到多少分！",
      en: "Guide the neon snake to eat energy dots and grow longer. Hit a wall or yourself and it's game over. How high can you score?",
    },
    color: "#6bcb77",
    color2: "#00ff88",
    icon: "snake",
    popularity: 1280,
  },
  brick: {
    id: "brick",
    tagline: { "zh-CN": "击碎所有砖块", en: "Smash every brick" },
    description: {
      "zh-CN": "控制挡板反弹能量球，击碎屏幕上所有的砖块。别让球掉下去，挑战你的反应极限！",
      en: "Control the paddle to bounce the energy ball and break every brick on screen. Don't let it drop — test your reflexes!",
    },
    color: "#ff9f43",
    color2: "#ffd93d",
    icon: "brick",
    popularity: 980,
  },
  dodge: {
    id: "dodge",
    tagline: { "zh-CN": "闪避陨石风暴", en: "Dodge the meteor storm" },
    description: {
      "zh-CN": "在陨石雨中灵活穿梭，收集星星获取分数。坚持越久，挑战越大，你能活多久？",
      en: "Weave through a meteor shower and collect stars for points. The longer you survive, the harder it gets. How long can you last?",
    },
    color: "#1dd1a1",
    color2: "#00e5ff",
    icon: "dodge",
    popularity: 1560,
  },
};

export function getGameMeta(id: string): GameMeta | undefined {
  return GAME_META[id];
}

export function getFeaturedGameId(): string {
  // "best game" - pick highest popularity (simulated)
  let bestId = "snake";
  let best = -1;
  for (const meta of Object.values(GAME_META)) {
    if (meta.popularity > best) {
      best = meta.popularity;
      bestId = meta.id;
    }
  }
  return bestId;
}
