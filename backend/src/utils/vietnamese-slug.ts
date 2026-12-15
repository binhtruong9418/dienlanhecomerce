import { Model } from 'mongoose';

export const toVietnameseSlug = (input: string): string =>
  input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const buildUniqueSlug = async (
  model: Model<any>,
  source: string,
  excludeId?: unknown,
  reserved: Set<string> = new Set()
): Promise<string> => {
  const base = toVietnameseSlug(source) || 'item';
  let candidate = base;
  let suffix = 2;

  while (
    reserved.has(candidate) ||
    await model.exists({
      $or: [{ slug: candidate }, { oldSlugs: candidate }],
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    })
  ) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }

  return candidate;
};
