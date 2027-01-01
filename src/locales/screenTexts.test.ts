// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// What the screen says must match what the program can do.
import { describe, expect, it } from 'vitest';
import de from './de.json';
import en from './en.json';
import es from './es.json';
import fr from './fr.json';
import it_ from './it.json';
import ja from './ja.json';
import pt from './pt.json';
import zh from './zh.json';

const LANGUAGES = { de, en, es, fr, it: it_, ja, pt, zh };

describe('texts of the screen', () => {
  it('name Clear error in the help of the critical error, in every language', () => {
    for (const [code, catalog] of Object.entries(LANGUAGES)) {
      expect(catalog.tester.critical_error_hint, code).not.toBe('');
      expect(catalog.toolcatalog.real_send_failed, code).toBeTruthy();
    }
    expect(en.tester.critical_error_hint).toContain('Clear error');
    expect(en.tester.critical_error_hint).not.toContain('no reset command');
  });

  it('do not claim that the board accepted a signature it has not checked yet', () => {
    expect(en.flasher.status_signature_accepted).toContain('Signature sent');
    expect(en.flasher.status_slave_transferring).toContain('Signature sent');
  });
});
