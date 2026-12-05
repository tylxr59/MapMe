import { describe, expect, it } from 'vitest';
import { placeInputSchema } from '#lib/schemas/place.js';
import { filtersSchema } from '#lib/schemas/filters.js';
import { safeFtsQuery } from '#lib/server/db/queries/search.js';
import { safeLocalRedirect } from '#lib/server/security/redirect.js';
import {
  categoryIconNames,
  categoryIconSvg,
  isValidCategoryIcon,
  resolveCategoryIcon,
  searchCategoryIcons,
  suggestedCategoryIcons
} from '#lib/icons/category-icons.js';
import { legacyCategoryIcons } from '#lib/icons/legacy-icon-names.js';
import { safeStoragePath } from '#lib/server/storage/paths.js';

const validPlace = {
  name: 'A place',
  latitude: 40.7,
  longitude: -74,
  categoryId: '00000000-0000-4000-8000-000000000008',
  listId: '00000000-0000-4000-8000-000000000101',
  isFavorite: false,
  isArchived: false,
  rating: null,
  address: null,
  description: null,
  dateVisited: null,
  links: [],
  extraProperties: {}
};

describe('place validation', () => {
  it('accepts a valid point place', () => {
    expect(placeInputSchema.parse(validPlace).name).toBe('A place');
  });

  it('rejects invalid coordinates and unsafe URL schemes', () => {
    expect(
      placeInputSchema.safeParse({
        ...validPlace,
        latitude: 91,
        links: [{ title: '', url: 'javascript:alert(1)' }]
      }).success
    ).toBe(false);
  });

  it('normalizes empty optional values', () => {
    const parsed = placeInputSchema.parse({ ...validPlace, address: '', rating: '' });
    expect(parsed.address).toBeNull();
    expect(parsed.rating).toBeNull();
  });

  it('rejects impossible calendar dates', () => {
    for (const dateVisited of ['2024-02-30', '2023-02-29', '2024-04-31', '0000-01-01']) {
      expect(placeInputSchema.safeParse({ ...validPlace, dateVisited }).success).toBe(false);
    }
    expect(placeInputSchema.safeParse({ ...validPlace, dateVisited: '2024-02-29' }).success).toBe(
      true
    );
  });
});

describe('filter validation', () => {
  it('parses typed comma-separated filters', () => {
    const parsed = filtersSchema.parse({
      listIds: '00000000-0000-4000-8000-000000000101,00000000-0000-4000-8000-000000000103',
      categoryIds: '00000000-0000-4000-8000-000000000008',
      archived: 'true'
    });
    expect(parsed.listIds).toEqual([
      '00000000-0000-4000-8000-000000000101',
      '00000000-0000-4000-8000-000000000103'
    ]);
    expect(parsed.archived).toBe(true);
  });
});

describe('FTS query construction', () => {
  it('quotes user tokens instead of accepting raw FTS syntax', () => {
    expect(safeFtsQuery('coffee" OR *')).toBe('"coffee"* AND "OR"*');
  });
});

describe('trusted icon and storage handling', () => {
  it('renders packaged Lucide icons and falls back for unknown names', () => {
    expect(isValidCategoryIcon('coffee')).toBe(true);
    expect(isValidCategoryIcon('<script>')).toBe(false);
    expect(categoryIconSvg('<script>')).toContain('<svg');
    expect(categoryIconSvg('<script>')).not.toContain('<script>');
  });

  it('finds place-oriented Lucide icons with fuzzy aliases', () => {
    expect(searchCategoryIcons('shooting range')).toContain('target');
    expect(searchCategoryIcons('overlanding')).toContain('truck');
    expect(searchCategoryIcons('urbex')).toContain('warehouse');
  });

  it('only suggests icons that exist in the packaged Lucide set', () => {
    const missing = suggestedCategoryIcons.filter((name) => !categoryIconNames.includes(name));
    expect(missing).toEqual([]);
  });

  it('maps every legacy Lucide name to an icon that still exists', () => {
    const broken = Object.entries(legacyCategoryIcons).filter(
      ([, current]) => !categoryIconNames.includes(current)
    );
    expect(broken).toEqual([]);
  });

  it('keeps categories saved under renamed Lucide icons working', () => {
    expect(isValidCategoryIcon('bike')).toBe(true);
    expect(resolveCategoryIcon('bike')).toBe('person-cycling');
    expect(resolveCategoryIcon('accessibility')).toBe('person-wheelchair-mobility');
    expect(resolveCategoryIcon('coffee')).toBe('coffee');
    expect(resolveCategoryIcon('not-an-icon')).toBeUndefined();
    expect(categoryIconSvg('bike')).toBe(categoryIconSvg('person-cycling'));
    expect(categoryIconSvg('bike')).not.toBe(categoryIconSvg('pin'));
    expect(searchCategoryIcons('bike')).toContain('person-cycling');
    expect(searchCategoryIcons('square parking')).toContain('square-letter-p');
  });

  it('rejects filenames and traversal paths outside generated storage names', () => {
    expect(() => safeStoragePath('/tmp/uploads', '../../secret')).toThrow('Unsafe storage name');
    expect(safeStoragePath('/tmp/uploads', '123e4567-e89b-42d3-a456-426614174000.webp')).toBe(
      '/tmp/uploads/123e4567-e89b-42d3-a456-426614174000.webp'
    );
  });
});

describe('local redirect validation', () => {
  it('preserves local paths and rejects browser-normalized external targets', () => {
    const origin = 'https://places.example.com';
    expect(safeLocalRedirect('/manage/data?tab=backups', origin)).toBe('/manage/data?tab=backups');
    expect(safeLocalRedirect('//evil.example', origin)).toBe('/');
    expect(safeLocalRedirect('/\\evil.example', origin)).toBe('/');
    expect(safeLocalRedirect('https://evil.example', origin)).toBe('/');
  });
});
