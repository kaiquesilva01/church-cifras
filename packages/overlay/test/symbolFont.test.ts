import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as fontkit from '@pdf-lib/fontkit';
import { describe, expect, it } from 'vitest';
import { nameRecords } from './nameRecords';

const fontsDir = resolve(import.meta.dirname, '../fonts');
const symbolPath = resolve(fontsDir, 'CifrasSymbols-Regular.ttf');
const sourcePath = resolve(fontsDir, 'source', 'CifrasSymbols-Regular.ttf');
const licensePath = resolve(fontsDir, 'LICENSES', 'NotoSansMono-OFL-1.1.txt');

const FLAT = 0x266d; // ♭
const SHARP = 0x266f; // ♯

// sfnt table directory tags.
function tableTags(font: Buffer): string[] {
  const count = font.readUInt16BE(4);
  const tags: string[] = [];
  for (let i = 0; i < count; i++) tags.push(font.toString('latin1', 12 + i * 16, 16 + i * 16));
  return tags;
}

// Bytes of one sfnt table, or undefined if the font has no such table.
function tableData(font: Buffer, tag: string): Buffer | undefined {
  const count = font.readUInt16BE(4);
  for (let i = 0; i < count; i++) {
    const at = 12 + i * 16;
    if (font.toString('latin1', at, at + 4) !== tag) continue;
    return font.subarray(
      font.readUInt32BE(at + 8),
      font.readUInt32BE(at + 8) + font.readUInt32BE(at + 12),
    );
  }
  return undefined;
}

describe('CifrasSymbols symbol font', () => {
  it('ships the symbol font', () => {
    expect(existsSync(symbolPath)).toBe(true);
  });

  it('covers ♭ and ♯', () => {
    const font = fontkit.create(new Uint8Array(readFileSync(symbolPath)));
    for (const cp of [FLAT, SHARP]) {
      const glyph = font.glyphForCodePoint(cp);
      const label = `U+${cp.toString(16)}`;
      expect(glyph.id, label).not.toBe(0);
      const commands = (glyph.path as unknown as { commands: unknown[] }).commands;
      expect(commands.length, `${label} has an outline`).toBeGreaterThan(0);
    }
  });

  it('is named CifrasSymbols-Regular', () => {
    const font = fontkit.create(new Uint8Array(readFileSync(symbolPath)));
    expect(font.postscriptName).toBe('CifrasSymbols-Regular');
    expect(font.familyName).toBe('Cifras Symbols');
  });

  it('has no Noto name in the family/full/PostScript records', () => {
    const names = nameRecords(readFileSync(symbolPath));
    for (const id of [1, 4, 6]) {
      expect(names.has(id), `name ID ${id} exists`).toBe(true);
      expect(names.get(id), `name ID ${id}`).not.toMatch(/Noto/);
    }
  });

  it('has a name record for every named instance of fvar', () => {
    const font = readFileSync(symbolPath);
    const names = nameRecords(font);
    const fvar = tableData(font, 'fvar');
    if (!fvar) return; // no variations table: nothing to check
    const axesOffset = fvar.readUInt16BE(4);
    const axisCount = fvar.readUInt16BE(8);
    const instanceCount = fvar.readUInt16BE(12);
    const instanceSize = fvar.readUInt16BE(14);
    const instancesOffset = axesOffset + axisCount * fvar.readUInt16BE(10);
    for (let i = 0; i < instanceCount; i++) {
      const at = instancesOffset + i * instanceSize;
      const subfamilyId = fvar.readUInt16BE(at);
      expect(names.has(subfamilyId), `instance ${i} subfamilyNameID ${subfamilyId}`).toBe(true);
      // postScriptNameID is present only when instanceSize includes it (0xFFFF = none).
      if (instanceSize >= 4 + axisCount * 4 + 2) {
        const postId = fvar.readUInt16BE(at + 4 + axisCount * 4);
        if (postId !== 0xffff) {
          expect(names.has(postId), `instance ${i} postScriptNameID ${postId}`).toBe(true);
        }
      }
    }
  });

  it('keeps the license name records from the original', () => {
    const subset = nameRecords(readFileSync(symbolPath));
    const source = nameRecords(readFileSync(sourcePath));
    for (const id of [0, 13]) {
      expect(source.has(id), `source has name ID ${id}`).toBe(true);
      expect(subset.get(id), `name ID ${id}`).toBe(source.get(id));
    }
  });

  it('keeps TrueType outlines and is smaller than the source', () => {
    const subset = readFileSync(symbolPath);
    const source = readFileSync(sourcePath);
    expect(tableTags(subset)).toContain('glyf');
    expect(subset.length).toBeLessThan(source.length / 3);
  });

  it('ships the OFL text', () => {
    expect(existsSync(licensePath)).toBe(true);
  });
});
