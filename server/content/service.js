import { buildContent } from '../../shared/content/build.js';
import { BUILT_IN_IMAGES, DEFAULT_CONTENT } from '../../shared/content/defaults.js';
import { convertImage } from './images.js';
import { createContentRepository } from './repository.js';
import { invalidContent, parseSection, readSection } from './validation.js';

const DAY = 24 * 60 * 60 * 1000;

/**
 * Texts, prices and photos of the site. They are kept in memory, because every visit needs them and
 * they change rarely. This relies on one server process, like the bot.
 */
export async function createContentService(db) {
  const repository = createContentRepository(db);
  let saved = {};
  let changes = {};
  let content = null;

  async function load() {
    const rows = await repository.findSections();
    const entries = rows
      .map(({ section, value }) => [section, readSection(section, value)])
      // Content of an older version that no longer fits falls back to the default.
      .filter(([, value]) => value !== undefined);
    saved = Object.fromEntries(entries);
    changes = Object.fromEntries(
      rows.map(({ section, updatedBy, updatedAt }) => [section, { updatedBy, updatedAt }]),
    );
    content = buildContent(saved);
  }
  await load();

  async function checkImages({ photos }) {
    const uploaded = photos.map(({ image }) => image).filter((id) => !BUILT_IN_IMAGES.includes(id));
    const found = await repository.findImageIds(uploaded);
    const missing = photos.flatMap(({ image }, i) =>
      uploaded.includes(image) && !found.includes(image)
        ? [{ field: `photos.${i}.image`, message: 'این عکس دیگر نیست؛ دوباره انتخابش کنید.' }]
        : [],
    );
    if (missing.length) throw invalidContent(missing);
    return uploaded;
  }

  return {
    /** Ready to use, see shared/content/build.js. The same object until something changes. */
    getContent: () => content,

    /** Only the changed sections, as they are stored. */
    getSaved: () => saved,

    /** When something was last edited, or null. */
    getLastChange: () =>
      Object.values(changes).reduce(
        (latest, { updatedAt }) => (updatedAt > latest ? updatedAt : latest),
        null,
      ),

    /** Everything the editor needs. */
    getEditable: () => ({ sections: { ...DEFAULT_CONTENT, ...saved }, changes }),

    async save(section, input, author) {
      const value = parseSection(section, input);
      const uploaded = section === 'gallery' ? await checkImages(value) : null;
      await repository.saveSection(section, value, author);
      await load();
      if (uploaded) await repository.removeImagesExcept(uploaded, new Date(Date.now() - DAY));
    },

    async reset(section) {
      await repository.removeSection(section);
      await load();
    },

    async addImage(file, author) {
      return repository.addImage({ ...(await convertImage(file)), createdBy: author });
    },

    findImage: repository.findImage,
  };
}
