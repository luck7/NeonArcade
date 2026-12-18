import Phaser from "phaser";
import { gameConfig } from "./config";
import { setupIntegerScaling } from "./services/display";

const game = new Phaser.Game(gameConfig);
setupIntegerScaling(game);
