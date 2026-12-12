import type { PlaceFilters } from '#lib/types/index.js';

export function filterUrl(filters: PlaceFilters, change: Partial<PlaceFilters>) {
  const next = { ...filters, ...change };
  const params = new URLSearchParams();
  if (next.query) params.set('q', next.query);
  if (next.listIds.length) params.set('lists', next.listIds.join(','));
  if (next.categoryIds.length) params.set('categories', next.categoryIds.join(','));
  if (next.favorite) params.set('favorite', 'true');
  if (next.archived) params.set('archived', 'true');
  if (next.ratingMin !== null) params.set('ratingMin', String(next.ratingMin));
  if (next.sort !== 'rating_desc') params.set('sort', next.sort);
  return params.size ? '/?' + params : '/';
}

export function categoryUrl(filters: PlaceFilters, id: string) {
  const ids = filters.categoryIds;
  return filterUrl(filters, {
    categoryIds: ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]
  });
}
