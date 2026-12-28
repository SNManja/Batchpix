export const up = (db) =>
	db.schema.alterTable("users", (table) => {
		table.timestamp("username_available_at", { useTz: true }).nullable();
	});

export const down = (db) =>
	db.schema.alterTable("users", (table) => {
		table.dropColumn("username_available_at");
	});
