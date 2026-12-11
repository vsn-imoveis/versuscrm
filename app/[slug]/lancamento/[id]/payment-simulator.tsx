"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Props = {
  startingPrice?: number | string | null;
  entryPercent?: number | string | null;
  constructionMonths?: number | string | null;
  monthlyInstallment?: number | string | null;
  keysBalancePercent?: number | string | null;
  intermediateInstallments?: string | null;
  paymentNotes?: string | null;
  financingAvailable?: boolean | string | null;
  deliveryDate?: string | null;
};

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const positive = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};
const dateLabel = (value?: string | null) => {
  if (!value) return "A confirmar";
  const date = new Date(value.length === 10 ? value + "T12:00:00" : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("pt-BR");
};

const maxInstallmentsDuringConstruction = (constructionMonths?: unknown) => {
  // O campo “Prazo durante a obra (meses)” do cadastro é a fonte do limite de parcelas.
  return Math.max(1, Math.min(60, Math.floor(positive(constructionMonths) || 1)));
};

export default function LaunchPaymentSimulator(props: Props) {
  const price = positive(props.startingPrice);
  const [referenceInput, setReferenceInput] = useState(price.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const referenceInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setReferenceInput(price.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })); }, [price]);
  const referencePrice = (() => {
    const raw = referenceInput.trim().replace(/\s/g, "");
    if (!raw) return 0;
    const normalized = raw.replace(/\./g, "").replace(",", ".");
    const parsed = Number(normalized);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  })();
  const maxMonths = maxInstallmentsDuringConstruction(props.constructionMonths);
  // O prazo máximo de parcelas acompanha automaticamente a previsão de entrega.
  const minimumEntry = Math.min(90, Math.max(0, positive(props.entryPercent)));
  const initialKeys = Math.min(90 - minimumEntry, Math.max(0, positive(props.keysBalancePercent) || 30));
  const [entry, setEntry] = useState(Math.max(minimumEntry, Math.min(90 - initialKeys, minimumEntry || 20)));
  const [months, setMonths] = useState(Math.min(maxMonths, Math.max(1, maxMonths)));
  const [keys, setKeys] = useState(initialKeys);
  const configuredMonthly = positive(props.monthlyInstallment);
  const financingKnown = props.financingAvailable === true || props.financingAvailable === "true";
  const financingDenied = props.financingAvailable === false || props.financingAvailable === "false";

  useEffect(() => {
    setMonths((current) => Math.min(current, maxMonths));
  }, [maxMonths]);

  const result = useMemo(() => {
    const entryValue = referencePrice * entry / 100;
    const keysValue = referencePrice * keys / 100;
    const balanceBeforeMonthly = Math.max(referencePrice - entryValue - keysValue, 0);
    const monthlyValue = configuredMonthly > 0
      ? configuredMonthly
      : months > 0 ? balanceBeforeMonthly / months : 0;
    const totalMonthly = monthlyValue * months;
    const remaining = referencePrice - entryValue - keysValue - totalMonthly;
    return { entryValue, keysValue, monthlyValue, totalMonthly, remaining };
  }, [referencePrice, entry, months, keys, configuredMonthly]);

  const sliderStyle: React.CSSProperties = { width: "100%", accentColor: "#d3aa62", cursor: "pointer" };
  const labelStyle: React.CSSProperties = { display: "flex", justifyContent: "space-between", fontSize: 12, margin: "12px 0 4px", color: "#f4efe6" };
  const gold: React.CSSProperties = { color: "#d3aa62", fontWeight: 700 };

  return (
    <section className="launch-payment-section" style={{ marginTop: 36 }}>
      <h2 style={{ margin: "0 0 16px", color: "#0b1b3a", fontSize: 25 }}>Simule o pagamento</h2>
      <div className="launch-payment-panel" style={{ background: "#0b1020", color: "#f4efe6", borderRadius: 16, padding: 26, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,260px),1fr))", gap: 26 }}>
        <div>
          <label style={labelStyle}><span>Entrada</span><b style={gold}>{entry}%</b></label>
          <input aria-label="Entrada" style={sliderStyle} type="range" min={minimumEntry} max={Math.max(minimumEntry, 90 - keys)} value={entry} onChange={(e) => setEntry(Number(e.target.value))} />
          <label style={labelStyle}><span>Parcelas até a entrega (máx. {maxMonths}x)</span><b style={gold}>{months}x</b></label>
          <input aria-label="Parcelas até a entrega" style={sliderStyle} type="range" min="1" max={maxMonths} value={months} onChange={(e) => setMonths(Number(e.target.value))} />
          <label style={labelStyle}><span>Chaves</span><b style={gold}>{keys}%</b></label>
          <input aria-label="Chaves" style={sliderStyle} type="range" min="0" max={Math.max(0, 90 - entry)} value={keys} onChange={(e) => setKeys(Number(e.target.value))} />
        </div>

        <div className="launch-payment-summary" style={{ background: "rgba(255,255,255,.07)", borderRadius: 12, padding: 16, minWidth:0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,.1)", fontSize: 13, gap: 12 }}>
            <span style={{ alignSelf: "center" }}>Valor de referência</span><div style={{ display: "flex", alignItems: "center", gap: 5, border: "1px solid rgba(211,170,98,.45)", borderRadius: 6, padding: "5px 7px", width: "min(100%, 180px)", minWidth: 0 }}><span style={{ color: "#f4efe6", fontWeight: 700 }}>R$</span><input aria-label="Valor de referência editável" inputMode="decimal" type="text" value={referenceInput} ref={referenceInputRef} onChange={(e) => { const input=e.currentTarget; const raw=input.value.replace(/[^0-9,.]/g,""); const caret=input.selectionStart??raw.length; const digitsBefore=raw.slice(0,caret).replace(/\D/g,"").length; const commaBefore=raw.slice(0,caret).includes(","); const parts=raw.split(","); const integer=(parts[0]||"").replace(/\D/g,""); const decimals=parts.length>1?parts.slice(1).join("").replace(/\D/g,"").slice(0,2):""; const grouped=integer.replace(/\B(?=(\d{3})+(?!\d))/g,"."); const formatted=grouped+(parts.length>1?","+decimals:""); setReferenceInput(formatted); requestAnimationFrame(()=>{const el=referenceInputRef.current;if(!el)return;let pos=0,count=0;while(pos<formatted.length&&count<digitsBefore){if(/\d/.test(formatted[pos]))count++;pos++;}if(commaBefore){const comma=formatted.indexOf(",");if(comma>=0)pos=Math.max(pos,comma+1);}el.setSelectionRange(pos,pos);}); }} onBlur={() => { const parsed = referencePrice; setReferenceInput(parsed.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })); }} style={{ width: "100%", minWidth: 0, textAlign: "right", background: "transparent", color: "#f4efe6", border: 0, padding: 0, font: "inherit", fontWeight: 700, outline: "none" }} /></div>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,.1)", fontSize: 13, gap: 12 }}>
            <span>Entrada</span><b style={gold}>{brl(result.entryValue)}</b>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,.1)", fontSize: 13, gap: 12 }}>
            <span>Parcelas mensais</span><b style={gold}>{months}x de {result.monthlyValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 })} <small style={{ display: "block", fontSize: 11, fontWeight: 500, textAlign: "right" }}>Total: {brl(result.totalMonthly)}</small></b>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 13, gap: 12 }}>
            <span>Chaves</span><b style={gold}>{brl(result.keysValue)}</b>
          </div>
          {configuredMonthly > 0 ? <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderTop: "1px solid rgba(255,255,255,.1)", fontSize: 12, gap: 12 }}>
            <span>Total das parcelas</span><b style={gold}>{brl(result.totalMonthly)}</b>
          </div> : null}
          {result.remaining > 1 ? <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 12, gap: 12 }}>
            <span>{financingKnown ? "Saldo para financiamento" : "Saldo restante"}</span><b style={gold}>{brl(result.remaining)}</b>
          </div> : null}
          {result.remaining < -1 ? <p style={{ color: "#ffb4a9", fontSize: 11, margin: "8px 0 0" }}>A soma das condições ultrapassa o valor de referência em {brl(Math.abs(result.remaining))}. Revise os percentuais e a parcela cadastrada.</p> : null}
          <em style={{ fontSize: 11, opacity: .7, display: "block", marginTop: 8, fontStyle: "normal" }}>
            Simulação ilustrativa, sem INCC ou taxas. {financingDenied ? "O cadastro informa que não há financiamento." : financingKnown ? "O cadastro informa possibilidade de financiamento do saldo." : "Condição de financiamento não informada no cadastro."} A tabela oficial define as condições reais.
          </em>
        </div>
      </div>

      <p style={{ margin: "12px 2px 0", color: "#687680", fontSize: 13, lineHeight: 1.6 }}>
        Existe a possibilidade de parcelas anuais ou semestrais. Fale com o consultor para conhecer as condições.
      </p>

      <section style={{ marginTop: 46 }}>
        <h2 style={{ margin: "0 0 20px", color: "#0b1b3a", fontSize: 23 }}>Como funciona a compra</h2>
        <ol style={{ listStyle: "none", margin: 0, padding: "0 0 0 24px", borderLeft: "2px solid #e6e2d8" }}>
          {[
            ["Escolha da unidade", "Andar, planta e posição, conforme a disponibilidade."],
            ["Proposta e contrato", "Assinatura e pagamento da entrada."],
            ["Obra", "Parcelas mensais e acompanhamento da evolução."],
            ["Entrega · " + dateLabel(props.deliveryDate) + " (previsão)", "Vistoria, chaves e financiamento do saldo, se necessário."],
          ].map(([title, description]) => (
            <li key={title} style={{ position: "relative", marginBottom: 18, fontSize: 13, color: "#5f6878", paddingLeft: 0 }}>
              <span style={{ position: "absolute", left: -31, top: 5, width: 12, height: 12, borderRadius: "50%", background: "#d3aa62" }} />
              <b style={{ display: "block", color: "#0b1b3a", fontSize: 14 }}>{title}</b>
              {description}
            </li>
          ))}
        </ol>
      </section>
      {props.intermediateInstallments ? <p style={{ fontSize: 12, color: "#5f6878" }}><b>Parcelas intermediárias:</b> {props.intermediateInstallments}</p> : null}
      {props.paymentNotes ? <p style={{ fontSize: 12, color: "#5f6878" }}>{props.paymentNotes}</p> : null}
    <style>{`@media(max-width:760px){.launch-payment-panel{grid-template-columns:minmax(0,1fr)!important;padding:16px!important;gap:16px!important;border-radius:13px!important}.launch-payment-summary{padding:12px!important}.launch-payment-summary>div{font-size:12px!important;flex-wrap:wrap!important}.launch-payment-summary b{text-align:right!important;overflow-wrap:anywhere!important}.launch-payment-section h2{font-size:21px!important}.launch-payment-section>p{font-size:12px!important}.launch-payment-section ol{padding-left:22px!important}}@media(max-width:420px){.launch-payment-panel{padding:12px!important}.launch-payment-summary>div{gap:6px!important}}`}</style>
    </section>
  );
}
