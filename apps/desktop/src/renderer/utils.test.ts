import { describe, expect, it } from 'vitest';
import { cn } from './lib/utils';

describe('@slidehub/desktop foundation', () => {
  it('combina classes Tailwind resolvendo conflitos via cn()', () => {
    expect(cn('p-2 text-zinc-400', 'p-6')).toBe('text-zinc-400 p-6');
  });
});
