import { and, eq, inArray, lt, notInArray } from 'drizzle-orm';
import { contentSections, images } from '../db/schema.js';

export const createContentRepository = (db) => ({
  findSections() {
    return db.select().from(contentSections);
  },

  async saveSection(section, value, author) {
    const row = { value, updatedBy: author, updatedAt: new Date() };
    await db
      .insert(contentSections)
      .values({ section, ...row })
      .onConflictDoUpdate({ target: contentSections.section, set: row });
  },

  async removeSection(section) {
    await db.delete(contentSections).where(eq(contentSections.section, section));
  },

  async addImage(image) {
    const [{ id }] = await db.insert(images).values(image).returning({ id: images.id });
    return id;
  },

  /** `size` is the column: large or small. */
  async findImage(id, size) {
    const [row] = await db.select({ data: images[size] }).from(images).where(eq(images.id, id));
    return row?.data;
  },

  async findImageIds(ids) {
    if (!ids.length) return [];
    const rows = await db.select({ id: images.id }).from(images).where(inArray(images.id, ids));
    return rows.map(({ id }) => id);
  },

  /** Newer pictures stay: they may belong to a page that is being edited right now. */
  async removeImagesExcept(ids, before) {
    await db
      .delete(images)
      .where(
        and(lt(images.createdAt, before), ids.length ? notInArray(images.id, ids) : undefined),
      );
  },
});
