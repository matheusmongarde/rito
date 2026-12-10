// Padrão da OAB no Rito: número/UF ("123456/SP"), o mesmo do monitoramento de intimações (DJEN).
// Aceita "11111111 rj", "RJ 11111111", "OAB/RJ 11.111.111", "11111111 Rio de Janeiro" e o suplementar com letra
// ("123456-A/SP"). O que não der para entender volta como veio (sem inventar UF). O painel tem a mesma regra em
// painel/src/lib/pecas/valor.ts (padronizarOab).
const SIGLAS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const ESTADOS = {
  'mato grosso do sul': 'MS', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS', 'distrito federal': 'DF', 'espirito santo': 'ES',
  'minas gerais': 'MG', 'mato grosso': 'MT', 'rio de janeiro': 'RJ', 'santa catarina': 'SC', 'sao paulo': 'SP', acre: 'AC', alagoas: 'AL',
  amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE', goias: 'GO', maranhao: 'MA', paraiba: 'PB', parana: 'PR', para: 'PA',
  pernambuco: 'PE', piaui: 'PI', rondonia: 'RO', roraima: 'RR', sergipe: 'SE', tocantins: 'TO',
};
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** UF de um texto: sigla ("rj") ou nome do estado ("Rio de Janeiro"); null se não for exatamente um estado. */
export function ufDoTexto(texto) {
  const t = semAcento(texto).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (t.length === 2 && SIGLAS.includes(t.toUpperCase())) return t.toUpperCase();
  return ESTADOS[t] || null;
}

/** "11111111 rj" → "11111111/RJ"; "OAB/SP 123.456" → "123456/SP"; "123456-a sp" → "123456-A/SP". */
export function padronizarOab(bruto) {
  const v = String(bruto ?? '').replace(/\s+/g, ' ').trim();
  if (!v) return v;
  const m = v.match(/(\d[\d.]*)(?:-?([a-z]))?(?!\p{L})/iu);
  if (!m) return v;
  const numero = m[1].replace(/\D/g, ''); // os zeros à esquerda ficam ("000001/SP" é como está na carteira)
  const letra = m[2] ? m[2].toUpperCase() : '';
  // o resto do texto (sem o número, "OAB", "nº", barras e traços) tem que ser a UF ou o nome do estado
  const resto = (v.slice(0, m.index) + ' ' + v.slice(m.index + m[0].length)).replace(/\boab\b|n[º°o]\.?(?=\s|$)|[/\-–:,.]/gi, ' ');
  const uf = ufDoTexto(resto);
  if (!uf || !numero || numero.length > 8) return v;
  return `${numero}${letra ? `-${letra}` : ''}/${uf}`;
}
