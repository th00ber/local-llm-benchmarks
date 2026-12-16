import { describe, expect, it } from 'vitest';
import { filterCards } from '../src/filter';
import type { Card } from '../src/types';

function card(title: string, priority: Card['priority']): Card {
  return { id: title, title, description: '', priority, dueDate: '' };
}

const cards = [
  card('Fix Login Bug', 'high'),
  card('update readme', 'low'),
  card('Design Review', 'medium'),
  card('LOGIN flow polish', 'low'),
];

describe('filterCards — search (case-insensitive substring on title)', () => {
  it('returns everything when the search is empty', () => {
    expect(filterCards(cards, { search: '', priority: 'all' })).toHaveLength(4);
  });

  it('matches case-insensitively', () => {
    const res = filterCards(cards, { search: 'LOGIN', priority: 'all' });
    expect(res.map((c) => c.title)).toEqual(['Fix Login Bug', 'LOGIN flow polish']);
  });

  it('matches partial titles and trims surrounding whitespace', () => {
    const res = filterCards(cards, { search: '  design  ', priority: 'all' });
    expect(res.map((c) => c.title)).toEqual(['Design Review']);
  });

  it('returns an empty list when nothing matches', () => {
    expect(filterCards(cards, { search: 'zzz', priority: 'all' })).toHaveLength(0);
  });
});

describe('filterCards — priority', () => {
  it('keeps only the selected priority', () => {
    const res = filterCards(cards, { search: '', priority: 'low' });
    expect(res.map((c) => c.title)).toEqual(['update readme', 'LOGIN flow polish']);
  });

  it('keeps everything for "all"', () => {
    expect(filterCards(cards, { search: '', priority: 'all' })).toHaveLength(4);
  });
});

describe('filterCards — combined', () => {
  it('applies search AND priority together', () => {
    const res = filterCards(cards, { search: 'login', priority: 'low' });
    expect(res.map((c) => c.title)).toEqual(['LOGIN flow polish']);
  });
});
