// Padrão do valor e da OAB nas peças (valor.ts). Roda com: npm test (Node 24 executa TypeScript direto).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { padronizarValor, padronizarOab, inteiroPorExtenso, lerValor } from './valor.ts';

test('valor: número, com ponto, por extenso ou já no padrão viram "R$ 1.000 (um mil reais)"', () => {
  for (const v of ['1000', '1.000', 'mil reais', 'mil', 'R$ 1.000', 'R$1000', 'um mil reais', '1.000,00', 'R$ 1.000 (um mil reais)']) {
    assert.equal(padronizarValor(v), 'R$ 1.000 (um mil reais)', v);
  }
  for (const v of ['1', 'um real', 'R$ 1', '1,00', 'um']) assert.equal(padronizarValor(v), 'R$ 1 (um real)', v);
});

test('valor: centavos, milhões e números compostos', () => {
  assert.equal(padronizarValor('1.500,50'), 'R$ 1.500,50 (um mil e quinhentos reais e cinquenta centavos)');
  assert.equal(padronizarValor('dois mil e quinhentos reais'), 'R$ 2.500 (dois mil e quinhentos reais)');
  assert.equal(padronizarValor('15000'), 'R$ 15.000 (quinze mil reais)');
  assert.equal(padronizarValor('1550'), 'R$ 1.550 (um mil quinhentos e cinquenta reais)');
  assert.equal(padronizarValor('2010'), 'R$ 2.010 (dois mil e dez reais)');
  assert.equal(padronizarValor('100'), 'R$ 100 (cem reais)');
  assert.equal(padronizarValor('101'), 'R$ 101 (cento e um reais)');
  assert.equal(padronizarValor('1,5 mil'), 'R$ 1.500 (um mil e quinhentos reais)');
  assert.equal(padronizarValor('R$ 2 milhões'), 'R$ 2.000.000 (dois milhões de reais)');
  assert.equal(padronizarValor('1200000'), 'R$ 1.200.000 (um milhão duzentos mil reais)');
  assert.equal(padronizarValor('dez reais e cinquenta centavos'), 'R$ 10,50 (dez reais e cinquenta centavos)');
  assert.equal(padronizarValor('0,01'), 'R$ 0,01 (um centavo)');
  assert.equal(padronizarValor('1500.5'), 'R$ 1.500,50 (um mil e quinhentos reais e cinquenta centavos)');
  assert.equal(inteiroPorExtenso(999999), 'novecentos e noventa e nove mil novecentos e noventa e nove');
});

test('valor: o que não for valor fica como veio', () => {
  for (const v of ['a combinar', 'valor da condenação', '', '1.00.0']) assert.equal(padronizarValor(v), v.trim(), v);
  assert.equal(lerValor('quinhentos e pouco'), null);
});

test('OAB: vira número/UF, com sigla ou nome do estado', () => {
  for (const [v, e] of [['11111111 rj', '11111111/RJ'], ['11111111 Rio de Janeiro', '11111111/RJ'], ['RJ 11111111', '11111111/RJ'], ['OAB/SP 123.456', '123456/SP'],
    ['sp123456', '123456/SP'], ['123456/sp', '123456/SP'], ['oab nº 123456 - São Paulo', '123456/SP'], ['123456 mato grosso do sul', '123456/MS'],
    ['123456-a sp', '123456-A/SP'], ['123456 Pará', '123456/PA']]) assert.equal(padronizarOab(v), e, v);
  // sem UF reconhecível, fica como veio (não inventa estado)
  for (const v of ['123456', '123456 rio', 'xx 123']) assert.equal(padronizarOab(v), v, v);
});
