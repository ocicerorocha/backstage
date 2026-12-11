// ═══════════════════════════════════════════════════════
// Relatórios em PDF — relatório do evento e extrato de contas
//
// Monta um documento HTML à parte (com gráficos em SVG) e abre o
// diálogo de impressão do navegador num iframe escondido, para
// salvar como PDF sem o menu e os botões do sistema.
// ═══════════════════════════════════════════════════════

import { listarItens, andamentoItens, listarReceitas, fluxoCaixa, saldoContas, empresaAtual } from './nucleo.js';
import { esc, aviso, dataBR, periodo } from './ui.js';

/* ── formatação (ignora o modo "esconder valores": é uma exportação) ── */
const brl = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const mil = v => 'R$ ' + ((Number(v) || 0) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mil';
const pct = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
const hojeBR = () => new Date().toLocaleDateString('pt-BR');
const r2 = x => Math.round((Number(x) || 0) * 100) / 100;

const COR = { pago: '#2f6fd6', aberto: '#e8913a', resto: '#c9ccd1' };
const SITUACAO_ITEM = { previsto: 'Previsto', orcado: 'Orçado', contratado: 'Contratado', cancelado: 'Cancelado' };

/* ── imprime um documento HTML num iframe escondido ── */
function imprimir(html, titulo) {
  const fr = document.createElement('iframe');
  fr.setAttribute('aria-hidden', 'true');
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(fr);
  const doc = fr.contentDocument;
  doc.open(); doc.write(html); doc.close();
  const tituloAntes = document.title;
  if (titulo) document.title = titulo;          // vira o nome sugerido do PDF
  const limpar = () => { document.title = tituloAntes; setTimeout(() => fr.remove(), 500); };
  setTimeout(() => {
    try {
      fr.contentWindow.focus();
      fr.contentWindow.addEventListener('afterprint', limpar, { once: true });
      fr.contentWindow.print();
    } catch (e) { aviso('Não consegui abrir a impressão: ' + e.message, 'erro'); limpar(); }
    setTimeout(limpar, 60000);                  // garante a limpeza se 'afterprint' não vier
  }, 350);
}

/* ── barras horizontais empilhadas em SVG ── */
function barras(linhas, segs, W = 720) {
  if (!linhas.length) return '<p class="d">Sem dados.</p>';
  const left = 230, right = 80, rh = 30, bh = 18, H = linhas.length * rh + 4;
  const mx = Math.max(...linhas.map(l => l.total), 0) || 1;
  const x = v => left + (W - left - right) * v / mx;
  const corte = s => (s.length > 38 ? s.slice(0, 37) + '…' : s);
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" xmlns="http://www.w3.org/2000/svg">`;
  linhas.forEach((l, i) => {
    const y = 4 + i * rh;
    svg += `<text x="0" y="${y + bh / 2 + 4}" font-size="11.5" fill="#222">${esc(corte(l.rotulo))}</text>`;
    let x0 = 0;
    segs.forEach(s => {
      const v = Math.max(0, Number(l[s.chave]) || 0);
      if (v > 0) svg += `<rect x="${x(x0).toFixed(1)}" y="${y}" width="${Math.max(1, x(x0 + v) - x(x0)).toFixed(1)}" height="${bh}" fill="${s.cor}"/>`;
      x0 += v;
    });
    svg += `<text x="${(x(Math.max(l.total, 0)) + 6).toFixed(1)}" y="${y + bh / 2 + 4}" font-size="11" fill="#666">${mil(l.total)}</text>`;
  });
  return svg + '</svg>';
}
const legenda = itens => `<div class="leg">${itens.map(([t, c]) => `<span><i style="background:${c}"></i>${esc(t)}</span>`).join('')}</div>`;

const CSS_BASE = `
  @page { size: A4; margin: 14mm 13mm; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: "Helvetica Neue", Arial, sans-serif; color: #1d1d1f; font-size: 11pt; margin: 0; }
  h1 { font-family: Georgia, serif; font-weight: 400; font-size: 22pt; margin: 0 0 2px; }
  .sub { color: #666; font-size: 9pt; margin: 0 0 10px; }
  .lead { font-size: 13pt; margin: 0 0 14px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 18px; }
  .card { border: 1px solid #e2e2e2; background: #fafafa; border-radius: 8px; padding: 10px 12px; }
  .card .l { color: #666; font-size: 8.5pt; } .card .v { font-family: Georgia, serif; font-size: 15pt; margin: 3px 0; white-space: nowrap; }
  .card .s { color: #666; font-size: 8pt; } .bom { color: #1a7f4b; } .ruim { color: #b42318; }
  h2 { font-size: 13pt; margin: 16px 0 4px; } .d { color: #555; font-size: 9.5pt; margin: 0 0 6px; }
  .leg { display: flex; gap: 14px; font-size: 8.5pt; color: #555; margin-bottom: 4px; }
  .leg i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
  table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
  th { text-align: left; color: #666; font-weight: 600; border-bottom: 1px solid #ccc; padding: 4px 6px; }
  td { border-bottom: 1px solid #eee; padding: 3px 6px; vertical-align: top; }
  .n { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  tr.tot td { font-weight: 700; border-top: 1.5px solid #999; border-bottom: none; }
  thead { display: table-header-group; } tr { page-break-inside: avoid; }
  .foot { color: #888; font-size: 8pt; margin-top: 10px; }
`;

/* ═══════════════════════════════════════════════════════
   Relatório do evento
   ═══════════════════════════════════════════════════════ */
export async function gerarRelatorioEvento(ev, permissao) {
  const podeVerReceitas = permissao?.admin || permissao?.ver_receitas;
  try {
    aviso('Montando o relatório...', 'sucesso', 2000);
    const emp = empresaAtual();
    const [todos, andam, receitas, fluxo] = await Promise.all([
      listarItens(ev.id),
      andamentoItens(ev.id),
      podeVerReceitas ? listarReceitas(ev.id) : Promise.resolve([]),
      podeVerReceitas && emp ? fluxoCaixa(emp.id) : Promise.resolve([]),
    ]);
    const A = {}; (andam || []).forEach(a => { A[a.item_id] = a; });

    // ── custos (sem itens cancelados) ──
    const itens = (todos || []).filter(i => i.situacao !== 'cancelado').map(i => {
      const a = A[i.id] || {};
      return {
        categoria: i.categoria_nome || 'Sem categoria', item: i.descricao || '',
        orcado: Number(i.valor_orcado || 0), solicitado: Number(a.solicitado || 0), pago: Number(a.pago || 0),
        situacao: SITUACAO_ITEM[i.situacao] || i.situacao || '',
      };
    }).sort((a, b) => a.categoria.localeCompare(b.categoria, 'pt-BR') || a.item.localeCompare(b.item, 'pt-BR'));

    const porCat = {};
    itens.forEach(i => {
      const c = porCat[i.categoria] || (porCat[i.categoria] = { rotulo: i.categoria, orcado: 0, pago: 0, aberto: 0, resto: 0 });
      c.orcado += i.orcado; c.pago += i.pago;
      c.aberto += Math.max(i.solicitado - i.pago, 0);
      c.resto += Math.max(i.orcado - i.solicitado, 0);
    });
    const cats = Object.values(porCat).map(c => ({ ...c, total: c.orcado })).sort((a, b) => b.total - a.total);

    const custoOrcado = r2(itens.reduce((t, i) => t + i.orcado, 0));
    const custoSolic = r2(itens.reduce((t, i) => t + i.solicitado, 0));
    const custoPago = r2(itens.reduce((t, i) => t + i.pago, 0));
    const aPagar = r2(Math.max(custoSolic - custoPago, 0));
    const semSolic = r2(cats.reduce((t, c) => t + c.resto, 0));

    // ── receitas ──
    const recs = (receitas || []).map(r => ({
      rotulo: r.descricao || r.fonte_nome || 'Receita',
      previsto: Number(r.valor_previsto || 0), recebido: Number(r.recebido || 0),
      aReceber: Math.max(Number(r.valor_previsto || 0) - Number(r.recebido || 0), 0),
    })).map(r => ({ ...r, total: r.previsto })).sort((a, b) => b.total - a.total);
    const recPrev = r2(recs.reduce((t, r) => t + r.previsto, 0));
    const recReceb = r2(recs.reduce((t, r) => t + r.recebido, 0));
    const recAberto = r2(recs.reduce((t, r) => t + r.aReceber, 0));
    const resultado = r2(recPrev - custoOrcado);

    // ── caixa do evento por conta (movimentos com conta) ──
    const porConta = {};
    (fluxo || []).filter(m => m.conta_id && m.evento_nome === ev.nome).forEach(m => {
      const saldos = porConta[m.conta_id] || (porConta[m.conta_id] = { entradas: 0, saidas: 0 });
      if (m.direcao === 'entrada') saldos.entradas += Number(m.valor || 0);
      else saldos.saidas += Number(m.valor || 0);
    });
    let nomesConta = {};
    if (Object.keys(porConta).length && emp) {
      try { (await saldoContas(emp.id)).forEach(c => { nomesConta[c.conta_id] = c.nome; }); } catch (e) { /* segue com o id */ }
    }
    const contas = Object.entries(porConta).map(([id, v]) => ({
      rotulo: nomesConta[id] || 'Conta', entradas: v.entradas, saidas: v.saidas,
      saldo: r2(v.entradas - v.saidas), total: r2(v.entradas - v.saidas),
    })).sort((a, b) => b.saldo - a.saldo);
    const caixa = r2(contas.reduce((t, c) => t + c.saldo, 0));

    // ── documento ──
    const lead = podeVerReceitas
      ? `O evento tem resultado previsto de <b>${brl(resultado)}</b>${contas.length ? `, e há <b>${brl(caixa)}</b> em caixa hoje` : ''}.`
      : `O orçamento do evento soma <b>${brl(custoOrcado)}</b>, dos quais <b>${brl(custoPago)}</b> já foram pagos.`;

    const kpis = podeVerReceitas ? `
      <div class="kpis">
        <div class="card"><div class="l">Receitas previstas</div><div class="v">${brl(recPrev)}</div><div class="s"><b>${brl(recReceb)}</b> já recebidos</div></div>
        <div class="card"><div class="l">Custos orçados</div><div class="v">${brl(custoOrcado)}</div><div class="s"><b>${brl(custoPago)}</b> já pagos</div></div>
        <div class="card"><div class="l">Resultado previsto</div><div class="v ${resultado >= 0 ? 'bom' : 'ruim'}">${brl(resultado)}</div><div class="s">${recPrev ? `margem de <b>${pct(resultado / recPrev)}</b> sobre as receitas` : 'sem receitas cadastradas'}</div></div>
        <div class="card"><div class="l">Em caixa hoje</div><div class="v">${brl(caixa)}</div><div class="s">${contas.length ? `somando ${contas.length} ${contas.length === 1 ? 'conta' : 'contas'} do evento` : 'sem movimentos com conta'}</div></div>
      </div>` : `
      <div class="kpis">
        <div class="card"><div class="l">Custos orçados</div><div class="v">${brl(custoOrcado)}</div><div class="s">${itens.length} itens</div></div>
        <div class="card"><div class="l">Pagos</div><div class="v">${brl(custoPago)}</div><div class="s">já saíram do caixa</div></div>
        <div class="card"><div class="l">Aprovado, a pagar</div><div class="v">${brl(aPagar)}</div><div class="s">solicitado e não pago</div></div>
        <div class="card"><div class="l">Sem solicitação</div><div class="v">${brl(semSolic)}</div><div class="s">orçado ainda não solicitado</div></div>
      </div>`;

    const linhasItens = itens.map(i => `<tr><td>${esc(i.categoria)}</td><td>${esc(i.item)}</td>
      <td class="n">${i.orcado ? brl(i.orcado) : '—'}</td><td class="n">${i.solicitado ? brl(i.solicitado) : '—'}</td>
      <td class="n">${i.pago ? brl(i.pago) : '—'}</td><td>${esc(i.situacao)}</td></tr>`).join('');

    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
      <title>${esc(ev.nome)} — relatório do evento</title><style>${CSS_BASE}</style></head><body>
      <h1>${esc(ev.nome)} — resultado do evento</h1>
      <p class="sub">${esc([ev.cidade, periodo(ev.data_inicio, ev.data_fim)].filter(Boolean).join(' · '))} · posição de ${hojeBR()}, a partir do sistema Backstage</p>
      <p class="lead">${lead}</p>
      ${kpis}
      <h2>Custos por categoria</h2>
      <p class="d">Quanto de cada categoria já foi pago, está aprovado para pagar ou ainda não foi solicitado.${semSolic > 0.005 ? ` Ainda há <b>${brl(semSolic)}</b> em custos orçados sem solicitação.` : ''}</p>
      ${legenda([['Pago', COR.pago], ['Aprovado, a pagar', COR.aberto], ['Sem solicitação', COR.resto]])}
      ${barras(cats, [{ chave: 'pago', cor: COR.pago }, { chave: 'aberto', cor: COR.aberto }, { chave: 'resto', cor: COR.resto }])}
      ${podeVerReceitas ? `
        <h2>Receitas por origem</h2>
        <p class="d">${recs.length ? `Ainda faltam receber <b>${brl(recAberto)}</b>.` : 'Nenhuma receita cadastrada.'}</p>
        ${recs.length ? legenda([['Recebido', COR.pago], ['A receber', COR.aberto]]) + barras(recs, [{ chave: 'recebido', cor: COR.pago }, { chave: 'aReceber', cor: COR.aberto }]) : ''}
        ${contas.length ? `
          <h2>Saldo por caixa</h2>
          <p class="d">Entradas menos saídas deste evento registradas em cada conta.</p>
          ${barras(contas.filter(c => c.saldo > 0), [{ chave: 'saldo', cor: COR.pago }])}
          <table style="margin-top:6px"><thead><tr><th>Conta</th><th class="n">Entradas</th><th class="n">Saídas</th><th class="n">Saldo</th></tr></thead><tbody>
            ${contas.map(c => `<tr><td>${esc(c.rotulo)}</td><td class="n">${brl(c.entradas)}</td><td class="n">${brl(c.saidas)}</td><td class="n">${brl(c.saldo)}</td></tr>`).join('')}
            <tr class="tot"><td>Total</td><td class="n">${brl(contas.reduce((t, c) => t + c.entradas, 0))}</td><td class="n">${brl(contas.reduce((t, c) => t + c.saidas, 0))}</td><td class="n">${brl(caixa)}</td></tr>
          </tbody></table>` : ''}` : ''}
      <h2>Custos por item</h2>
      <p class="d">Cada item do orçamento, organizado por categoria. Do total solicitado, <b>${brl(aPagar)}</b> estão aprovados e ainda a pagar.</p>
      <table><thead><tr><th>Categoria</th><th>Item</th><th class="n">Orçado</th><th class="n">Solicitado</th><th class="n">Pago</th><th>Situação</th></tr></thead><tbody>
        ${linhasItens}
        <tr class="tot"><td colspan="2">Total</td><td class="n">${brl(custoOrcado)}</td><td class="n">${brl(custoSolic)}</td><td class="n">${brl(custoPago)}</td><td></td></tr>
      </tbody></table>
      <p class="foot">Valores do sistema Backstage em ${hojeBR()}.</p>
    </body></html>`;

    imprimir(html, `${ev.nome} - Resultado do evento ${hojeBR().replace(/\//g, '.')}`);
  } catch (e) {
    aviso('Não consegui gerar o relatório: ' + e.message, 'erro');
  }
}

/* ═══════════════════════════════════════════════════════
   Extrato de contas (o que está filtrado na tela Contas)
   ═══════════════════════════════════════════════════════ */
export function gerarExtratoContas({ empresa, saldos, movimentos, filtroConta, filtroTipo }) {
  try {
    const nomeDe = {}; (saldos || []).forEach(c => { nomeDe[c.conta_id] = c.nome; });
    const mov = (movimentos || []).slice().sort((a, b) => String(a.data).localeCompare(String(b.data)));
    const entradas = mov.filter(m => m.direcao === 'entrada').reduce((t, m) => t + Number(m.valor || 0), 0);
    const saidas = mov.filter(m => m.direcao === 'saida').reduce((t, m) => t + Number(m.valor || 0), 0);
    const contaRot = filtroConta ? (nomeDe[filtroConta] || 'Conta') : 'Todas as contas';
    const tipoRot = filtroTipo === 'entrada' ? 'só entradas' : filtroTipo === 'saida' ? 'só saídas' : 'entradas e saídas';
    const saldosMostrar = filtroConta ? (saldos || []).filter(c => c.conta_id === filtroConta) : (saldos || []);

    // saldo corrente só faz sentido com entradas e saídas juntas
    let corrente = 0;
    const linhas = mov.map(m => {
      const v = Number(m.valor || 0), ent = m.direcao === 'entrada';
      corrente += ent ? v : -v;
      return `<tr><td>${dataBR(m.data)}</td><td>${esc(m.descricao || '—')}</td><td>${esc(m.evento_nome || '')}</td>
        ${filtroConta ? '' : `<td>${esc(nomeDe[m.conta_id] || 'sem conta')}</td>`}<td>${esc(m.favorecido || '')}</td>
        <td class="n" style="color:${ent ? '#1a7f4b' : '#b42318'}">${ent ? '+' : '−'}${brl(Math.abs(v))}</td>
        ${filtroTipo ? '' : `<td class="n">${brl(corrente)}</td>`}</tr>`;
    }).join('');

    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
      <title>Extrato — ${esc(contaRot)}</title><style>${CSS_BASE}
        @page { size: A4 landscape; margin: 12mm; } .kpis { grid-template-columns: repeat(3, 1fr); }</style></head><body>
      <h1>Extrato — ${esc(contaRot)}</h1>
      <p class="sub">${esc(empresa?.nome || '')} · ${esc(tipoRot)} · emitido em ${hojeBR()}, a partir do sistema Backstage</p>
      <div class="kpis">
        <div class="card"><div class="l">Entradas</div><div class="v bom">${brl(entradas)}</div></div>
        <div class="card"><div class="l">Saídas</div><div class="v ruim">${brl(saidas)}</div></div>
        <div class="card"><div class="l">Líquido</div><div class="v ${(entradas - saidas) >= 0 ? 'bom' : 'ruim'}">${brl(entradas - saidas)}</div></div>
      </div>
      ${saldosMostrar.length ? `
        <h2>Saldo das contas</h2>
        <table><thead><tr><th>Conta</th><th class="n">Saldo atual</th></tr></thead><tbody>
          ${saldosMostrar.map(c => `<tr><td>${esc(c.nome)}</td><td class="n">${brl(c.saldo)}</td></tr>`).join('')}
          ${saldosMostrar.length > 1 ? `<tr class="tot"><td>Total</td><td class="n">${brl(saldosMostrar.reduce((t, c) => t + Number(c.saldo || 0), 0))}</td></tr>` : ''}
        </tbody></table>` : ''}
      <h2>Movimentos</h2>
      ${mov.length ? `
        <table><thead><tr><th>Data</th><th>Descrição</th><th>Evento</th>${filtroConta ? '' : '<th>Conta</th>'}<th>Favorecido</th><th class="n">Valor</th>${filtroTipo ? '' : '<th class="n">Saldo</th>'}</tr></thead><tbody>
          ${linhas}
        </tbody></table>` : '<p class="d">Sem movimentos.</p>'}
      <p class="foot">${mov.length} movimentos · valores do sistema Backstage em ${hojeBR()}.</p>
    </body></html>`;

    imprimir(html, `Extrato ${contaRot} ${hojeBR().replace(/\//g, '.')}`);
  } catch (e) {
    aviso('Não consegui gerar o extrato: ' + e.message, 'erro');
  }
}
