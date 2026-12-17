import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { IPC } from '../shared/types';

describe('preload sandbox safety', () => {
  it('não faz import de runtime de módulos locais e usa exatamente os canais de IPC', () => {
    const source = fs.readFileSync(path.resolve(__dirname, 'index.ts'), 'utf8');
    expect(source).not.toMatch(/^import\s+(?!type\s).*from\s+['"]\./m);
    for (const channel of Object.values(IPC)) {
      expect(source).toContain(`'${channel}'`);
    }
  });
});
