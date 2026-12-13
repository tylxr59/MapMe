import type { RequestHandler } from './$types';
import {
  categoryIconSvg,
  isValidCategoryIcon,
  resolveCategoryIcon,
  searchCategoryIcons
} from '#lib/icons/category-icons.js';

export const GET: RequestHandler = ({ url }) => {
  const query = (url.searchParams.get('q') ?? '').slice(0, 100);
  const check = url.searchParams.get('check')?.trim().toLowerCase().slice(0, 80);

  const icons = searchCategoryIcons(query, 36).map((name) => ({
    name,
    svg: categoryIconSvg(name)
  }));

  const checked = check
    ? {
        name: resolveCategoryIcon(check) ?? check,
        valid: isValidCategoryIcon(check),
        svg: categoryIconSvg(check)
      }
    : undefined;

  return Response.json(
    { icons, checked },
    { headers: { 'cache-control': 'private, max-age=3600' } }
  );
};
