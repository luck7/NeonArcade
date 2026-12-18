/** Application-wide service singletons (composition root). */
import { ScoreService } from "./scoreService";
import { SettingsService } from "./settingsService";

export const scoreService = new ScoreService();
export const settingsService = new SettingsService();
