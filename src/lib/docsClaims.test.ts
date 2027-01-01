// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// Sentences the documents once carried that the code contradicts: they must not come back.

const read = (name: string) => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');

const readmes = ['', '_spa', '_deu', '_fra', '_ita', '_jpn', '_zho', '_por'].map((suffix) => `README${suffix}.md`);

describe('what the documents claim', () => {
  it('no README says the speed cannot be chosen, the thermal read does not retry, or no board was ever used', () => {
    const gone = [
      // the speed is found by listening only and can be chosen by hand
      /answers a version query; there is no way yet/, /responde a una consulta de versión; todavía/, /auf eine Versionsabfrage antwortet; die Rate/, /répond à une requête de version ; on ne peut pas/,
      /richiesta di versione; non è ancora/, /バージョン問い合わせに応答した最初/, /应答版本查询的速率/, /pedido de versão; ainda não/,
      // the thermal read waits for the head and asks again
      /does not check that the sensor is ready/, /no comprueba antes que el sensor/, /prüft nicht vorab, ob der Sensor/, /ne vérifie pas d'abord que le capteur/,
      /non controlla prima che il sensore/, /事前にセンサーの準備完了を確認せず/, /不会先检查传感器是否就绪/, /não verifica antes se o sensor/,
      // the page has been used with a real board
      /never been run against (any|a real)/, /nunca se ha ejecutado con/, /bisher nie mit solcher/, /n'en a jamais piloté/, /non è mai stata eseguita con nessuno/, /実機で動かしたことはありません/, /从未在真实硬件上运行过）/, /nunca foi executada com nenhum/,
    ];
    for (const name of readmes) {
      const text = read(name);
      for (const claim of gone) expect(claim.test(text), `${name}: ${claim}`).toBe(false);
    }
  });

  it('the contract does not call the Control tab harmless', () => {
    expect(read('docs/INTEGRATION_CONTRACT.md')).not.toMatch(/sandbox tabs \(Control,/);
    expect(read('docs/INTEGRATION_CONTRACT.md')).toMatch(/commands the real tool/);
  });

  it('the build guide does not say the build scripts raise the version, nor that Pages is off', () => {
    const guide = read('docs/BUILD_AND_RUN.md');
    expect(guide).not.toMatch(/increments the version/);
    expect(guide).not.toMatch(/The workflow is off/);
    for (const script of ['build.bat', 'build.sh']) expect(readFileSync(new URL(`../../${script}`, import.meta.url), 'utf8')).not.toMatch(/^\s*(py|python3?|call)\b.*bump\w*\.py/m);
  });
});
