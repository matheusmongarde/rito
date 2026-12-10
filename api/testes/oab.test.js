// Padrão da OAB (src/oab.js): número/UF, igual ao monitoramento de intimações. A mesma regra está no painel
// (painel/src/lib/pecas/valor.ts); os dois testes usam os mesmos casos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { padronizarOab, ufDoTexto } from '../src/oab.js';

test('OAB: sigla ou nome do estado, em qualquer ordem, vira número/UF', () => {
  for (const [v, e] of [['11111111 rj', '11111111/RJ'], ['11111111 Rio de Janeiro', '11111111/RJ'], ['RJ 11111111', '11111111/RJ'], ['OAB/SP 123.456', '123456/SP'],
    ['sp123456', '123456/SP'], ['123456/sp', '123456/SP'], ['oab nº 123456 - São Paulo', '123456/SP'], ['123456 mato grosso do sul', '123456/MS'],
    ['123456-a sp', '123456-A/SP'], ['123456 Pará', '123456/PA'], ['  000001 / df ', '000001/DF']]) assert.equal(padronizarOab(v), e, v);
});

test('OAB: sem UF que dê para reconhecer, fica como veio (não inventa estado)', () => {
  for (const v of ['123456', '123456 rio', 'xx 123', '']) assert.equal(padronizarOab(v), v, v);
  assert.equal(padronizarOab(null), '');
  assert.equal(ufDoTexto('Rio Grande do Sul'), 'RS');
  assert.equal(ufDoTexto('rio grande'), null);
});
