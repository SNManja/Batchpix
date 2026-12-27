import { defaultDown, defaultUp } from "../defaultMigration.js";

export const up = (knex) => defaultUp(knex, "preset_likes");
export const down = (knex) => defaultDown(knex, "preset_likes");
