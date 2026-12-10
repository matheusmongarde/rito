/**
 * PEÇAS — padrão do valor em reais e da OAB nas petições.
 *
 * Valor: o que o advogado digitar ("1000", "1.000", "mil reais", "R$ 1.500,50", "um real", "dois milhões") vira
 * "R$ 1.000 (um mil reais)", "R$ 1.500,50 (um mil e quinhentos reais e cinquenta centavos)", "R$ 1 (um real)".
 * OAB: "11111111 rj", "OAB/SP 123.456", "123456 Rio de Janeiro" viram número/UF: "11111111/RJ", "123456/SP".
 * Sem dependências: roda no painel e nos testes (node --test, com Node 24).
 */

// ---------------------------------------------------------------- número por extenso
const UNIDADES = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze',
  'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

/** 0 a 999 por extenso ("cem", "cento e um", "duzentos e trinta e quatro"). */
function ate999(n: number): string {
  if (n < 20) return UNIDADES[n];
  if (n < 100) return DEZENAS[Math.floor(n / 10)] + (n % 10 ? ` e ${UNIDADES[n % 10]}` : '');
  if (n === 100) return 'cem';
  return CENTENAS[Math.floor(n / 100)] + (n % 100 ? ` e ${ate999(n % 100)}` : '');
}

const ESCALAS: Array<[number, string, string]> = [[1e12, 'trilhão', 'trilhões'], [1e9, 'bilhão', 'bilhões'], [1e6, 'milhão', 'milhões'], [1e3, 'mil', 'mil']];

/**
 * Inteiro por extenso, com "um mil" (padrão pedido para as peças: "um mil reais", "um mil e quinhentos").
 * Entre os grupos vai "e" quando o último grupo é menor que cem ou é centena redonda ("um mil e quinhentos",
 * "dois mil e dez"); senão só espaço ("um mil quinhentos e cinquenta").
 */
export function inteiroPorExtenso(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1000) return ate999(n);
  const partes: string[] = [];
  let resto = Math.floor(n);
  for (const [valor, um, varios] of ESCALAS) {
    const q = Math.floor(resto / valor);
    if (!q) continue;
    partes.push(`${ate999(q)} ${q === 1 ? um : varios}`);
    resto %= valor;
  }
  if (resto) partes.push(`${resto < 100 || resto % 100 === 0 ? 'e ' : ''}${ate999(resto)}`);
  return partes.join(' ');
}

/** Reais e centavos por extenso: "um real", "um mil reais", "um milhão de reais", "cinquenta centavos". */
export function reaisPorExtenso(centavos: number): string {
  const reais = Math.floor(centavos / 100);
  const cents = Math.round(centavos % 100);
  const partes: string[] = [];
  if (reais) {
    // "um milhão de reais", mas "um milhão e duzentos mil reais"
    const redondoGrande = reais >= 1e6 && reais % 1e6 === 0;
    partes.push(`${inteiroPorExtenso(reais)} ${redondoGrande ? 'de ' : ''}${reais === 1 ? 'real' : 'reais'}`);
  }
  if (cents) partes.push(`${inteiroPorExtenso(cents)} ${cents === 1 ? 'centavo' : 'centavos'}`);
  return partes.join(' e ') || 'zero real';
}

// ---------------------------------------------------------------- ler o que o advogado digitou
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const PALAVRAS: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13,
  quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50,
  sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500,
  seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900,
};
const MULT: Record<string, number> = { mil: 1e3, milhao: 1e6, milhoes: 1e6, bilhao: 1e9, bilhoes: 1e9, trilhao: 1e12, trilhoes: 1e12 };

/** "dois mil e quinhentos" → 2500; "mil" → 1000; null se tiver palavra que não é número. */
function palavrasParaNumero(texto: string): number | null {
  const tokens = texto.split(/[\s,-]+/).filter((t) => t && t !== 'e' && t !== 'de');
  if (!tokens.length) return null;
  let total = 0;
  let grupo = 0;
  let algum = false;
  for (const t of tokens) {
    if (t in PALAVRAS) { grupo += PALAVRAS[t]; algum = true; continue; }
    if (/^\d+([.,]\d+)?$/.test(t)) { grupo += Number(t.replace(',', '.')); algum = true; continue; }
    if (t in MULT) { total += (grupo || 1) * MULT[t]; grupo = 0; algum = true; continue; }
    return null;
  }
  return algum ? total + grupo : null;
}

/**
 * O valor em centavos do que foi digitado, ou null se não der para entender.
 * Aceita "1000", "1.000", "1.000,50", "R$ 1.500", "1500.50", "mil reais", "um real", "dois mil e quinhentos reais",
 * "1,5 mil", "R$ 2 milhões", "dez reais e cinquenta centavos" e o próprio padrão ("R$ 1.000 (um mil reais)").
 */
export function lerValor(bruto: string): number | null {
  let s = semAcento(String(bruto || '')).trim();
  if (!s) return null;
  s = s.replace(/\(.*\)\s*$/, '').trim(); // já no padrão: lê só o número antes do extenso
  s = s.replace(/^r\$\s*/, '').replace(/\s+/g, ' ').trim();
  // centavos por extenso no fim: "... e cinquenta centavos"
  let centavosExtra = 0;
  if (/\s*centavos?$/.test(s)) {
    // "dez reais e cinquenta centavos" (separa no "reais e") ou só "vinte e cinco centavos"
    const corte = s.search(/\b(reais|real)\s+e\s+/);
    const textoCent = (corte >= 0 ? s.slice(s.indexOf(' e ', corte) + 3) : s).replace(/\s*centavos?$/, '').trim();
    const c = palavrasParaNumero(textoCent);
    if (c === null || c >= 100) return null;
    centavosExtra = c;
    s = corte >= 0 ? s.slice(0, s.indexOf(' e ', corte)).trim() : '';
    if (!s) return centavosExtra;
  }
  s = s.replace(/\s*(reais|real)\s*$/, '').trim();
  if (!s) return null;
  // número com separadores brasileiros (ou ponto decimal com 1-2 casas)
  if (/^\d[\d.,]*$/.test(s)) {
    let n: number;
    if (/,\d{1,2}$/.test(s)) n = Number(s.replace(/\./g, '').replace(',', '.'));
    else if (/^\d+\.\d{1,2}$/.test(s)) n = Number(s);
    else if (/^\d{1,3}(\.\d{3})+$/.test(s) || /^\d+$/.test(s)) n = Number(s.replace(/\./g, ''));
    else return null;
    return Number.isFinite(n) ? Math.round(n * 100) + centavosExtra : null;
  }
  // "1,5 mil", "2 milhões"
  const comEscala = s.match(/^(\d+(?:[.,]\d+)?)\s+(mil|milhao|milhoes|bilhao|bilhoes)$/);
  if (comEscala) return Math.round(Number(comEscala[1].replace(',', '.')) * MULT[comEscala[2]] * 100) + centavosExtra;
  const n = palavrasParaNumero(s);
  return n === null ? null : Math.round(n * 100) + centavosExtra;
}

/** "R$ 1.000 (um mil reais)"; com centavos, "R$ 1.500,50 (um mil e quinhentos reais e cinquenta centavos)". */
export function valorNoPadrao(centavos: number): string {
  const reais = Math.floor(centavos / 100);
  const cents = centavos % 100;
  const numero = reais.toLocaleString('pt-BR') + (cents ? `,${String(cents).padStart(2, '0')}` : '');
  return `R$ ${numero} (${reaisPorExtenso(centavos)})`;
}

/** O que foi digitado já no padrão; se não der para entender, devolve como veio. */
export function padronizarValor(bruto: string): string {
  const v = String(bruto || '').replace(/\s+/g, ' ').trim();
  const c = lerValor(v);
  return c === null || c <= 0 ? v : valorNoPadrao(c);
}

// ---------------------------------------------------------------- OAB
// Padrão número/UF ("123456/SP"), o mesmo do monitoramento de intimações. Mesma regra de api/src/oab.js.
const SIGLAS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const ESTADOS: Record<string, string> = {
  'mato grosso do sul': 'MS', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS', 'distrito federal': 'DF', 'espirito santo': 'ES',
  'minas gerais': 'MG', 'mato grosso': 'MT', 'rio de janeiro': 'RJ', 'santa catarina': 'SC', 'sao paulo': 'SP', acre: 'AC', alagoas: 'AL',
  amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE', goias: 'GO', maranhao: 'MA', paraiba: 'PB', parana: 'PR', para: 'PA',
  pernambuco: 'PE', piaui: 'PI', rondonia: 'RO', roraima: 'RR', sergipe: 'SE', tocantins: 'TO',
};

/** UF de um texto: sigla ("rj") ou nome do estado ("Rio de Janeiro"); null se não for exatamente um estado. */
export function ufDoTexto(texto: string): string | null {
  const t = semAcento(texto).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (t.length === 2 && SIGLAS.includes(t.toUpperCase())) return t.toUpperCase();
  return ESTADOS[t] || null;
}

/** "11111111 rj" → "11111111/RJ"; "OAB/SP 123.456" → "123456/SP"; "123456 Rio de Janeiro" → "123456/RJ"; o que não entender volta como veio. */
export function padronizarOab(bruto: string): string {
  const v = String(bruto ?? '').replace(/\s+/g, ' ').trim();
  if (!v) return v;
  const m = v.match(/(\d[\d.]*)(?:-?([a-z]))?(?!\p{L})/iu);
  if (!m || m.index === undefined) return v;
  const numero = m[1].replace(/\D/g, ''); // os zeros à esquerda ficam ("000001/SP" é como está na carteira)
  const letra = m[2] ? m[2].toUpperCase() : '';
  const resto = (v.slice(0, m.index) + ' ' + v.slice(m.index + m[0].length)).replace(/\boab\b|n[º°o]\.?(?=\s|$)|[/\-–:,.]/gi, ' ');
  const uf = ufDoTexto(resto);
  if (!uf || !numero || numero.length > 8) return v;
  return `${numero}${letra ? `-${letra}` : ''}/${uf}`;
}
