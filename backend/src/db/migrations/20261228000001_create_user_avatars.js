export async function up(db) {
	await db.schema.createTable("user_avatars", (table) => {
		table.uuid("user_id").primary().references("users.id").onDelete("CASCADE");
		table.text("provider").notNullable();
		table.integer("version").notNullable();
		table.jsonb("config").notNullable();
		table.integer("revision").notNullable().defaultTo(1);
		table.timestamps(true, true);
	});
	await db.schema.createTable("avatar_images", (table) => {
		table.uuid("user_id").primary().references("user_avatars.user_id").onDelete("CASCADE");
		table.binary("png").notNullable();
	});
}
export async function down(db) {
	await db.schema.dropTable("avatar_images");
	await db.schema.dropTable("user_avatars");
}
