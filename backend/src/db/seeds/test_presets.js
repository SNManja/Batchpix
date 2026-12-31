import { randomUUID } from "crypto";

/**
 * @param { import("knex").Knex } knex
 */
export async function seed(knex) {}

async function defaultSeed(knex) {
	// Orden importa por FK
	await knex("presets").del();
	await knex("users").del();

	// ---- USERS ----
	const users = [
		{
			id: randomUUID(),
			email: "santiagomanjarin111@gmail.com",
			username: "santiaguero",
			created_at: new Date(),
		},
		{
			id: randomUUID(),
			email: "demo2@test.com",
			username: "demo2",
			created_at: new Date(),
		},
	];

	await knex("users").insert(users);

	// ---- PRESETS RAW ----
	const rawPresets = [
		{
			name: "Obra Dinn-ish",
			pipeline: [
				{ filter: "bnw" },
				{
					filter: "linearAdjustment",
					params: { scale: 1.6, offset: -0.12 },
				},
				{ filter: "blur", params: { stride: 1, size: 1 } },
				{
					filter: "posterize",
					params: { dithering: { type: "bayer", params: { levels: 8 } } },
				},
				{
					filter: "linearAdjustment",
					params: { offset: 0.02, scale: 1.04 },
				},
			],
			description:
				"As any other dithering preset, config stride and size in odd numbers to adjust to image size.",
		},

		{
			name: "Cool green-ish look",
			pipeline: [
				{ filter: "saturation", params: { amount: 0.65 } },
				{ filter: "whiteBalance", params: { temperature: -0.14, tint: -0.17 } },
			],
			description: "Muted colors with a cool green cast.",
		},
	];

	// ---- PRESETS ----
	const presetsToInsert = rawPresets.map((p, i) => ({
		id: randomUUID(),
		creator_id: users[i % users.length].id, // distribuye presets entre users
		name: p.name,
		description: p.description,
		pipeline: JSON.stringify(p.pipeline),
	}));

	await knex("presets").insert(presetsToInsert);
}
