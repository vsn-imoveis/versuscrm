"use client";

import { useMemo, useState } from "react";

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
const numberOrZero = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};
const dateLabel = (value?: string | null) => {
  if (!value) return "A confirmar";
  const date = new Date(value.length === 10 ? value + "T12:00:00" : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("pt-BR");
};

export default function LaunchPaymentSimulator(props: Props) {
  const price = numberOrZero(props.startingPrice);
  const maxMonths = Math.max(1, Math.min(120, Math.floor(numberOrZero(props.constructionMonths) || 36)));
  const initialEntry = Math.min(90, numberOrZero(props.entryPercent) || 20);
  const initialKeys = Math.min(90 - initialEntry, numberOrZero(props.keysBalancePercent) || 10);
  const [entryPercent, setEntryPercent] = useState(initialEntry);
  const [installments, setInstallments] = useState(Math.min(maxMonths, 10));
  const [keysPercent, setKeysPercent] = useState(initialKeys);

  const result = useMemo(() => {
    const entry = price * entryPercent / 100;
    const keys = price * keysPercent / 100;
    const installmentPool = Math.max(0, price - entry - keys);
    const monthly = installments > 0 ? installmentPool / installments : 0;
    return { entry, keys, installmentPool, monthly };
  }, [price, entryPercent, installments, keysPercent]);

  const updateEntry = (value: number) => {
    const next = Math.max(0, Math.min(100 - keysPercent, value));
    setEntryPercent(next);
  };
  const updateKeys = (value: number) => {
    const next = Math.max(0, Math.min(100 - entryPercent, value));
    setKeysPercent(next);
  };

  const sliderStyle: React.CSSProperties = { width: "100%", accentColor: "#d1ad61", cursor: "pointer", margin: "9px 0 0" };
  const rowLabel: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, color: "#f3f4f7", fontSize: 13 };
  const gold: React.CSSProperties = { color: "#d9b66b", fontWeight: 800 };

  return (
    <section style={{ marginTop: 36 }} aria-labelledby="payment-simulator-title">
      <h2 id="payment-simulator-title" style={{ margin: "0 0 16px", color: "#061d2d", fontSize: 25 }}>Simule o pagamento</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,280px),1fr))", gap: 24, padding: 22, borderRadius: 16, background: "#0d1020", color: "#f3f4f7" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 23, padding: "8px 4px" }}>
          <label>
            <span style={rowLabel}><span>Entrada</span><strong style={gold}>{entryPercent}%</strong></span>
            <input aria-label="Percentual de entrada" style={sliderStyle} type="range" min="0" max={100 - keysPercent} step="1" value={entryPercent} onChange={(e) => updateEntry(Number(e.target.value))} />
          </label>
          <label>
            <span style={rowLabel}><span>Parcelas até a entrega</span><strong style={gold}>{installments}x</strong></span>
            <input aria-label="Quantidade de parcelas até a entrega" style={sliderStyle} type="range" min="1" max={maxMonths} step="1" value={installments} onChange={(e) => setInstallments(Number(e.target.value))} />
          </label>
          <label>
            <span style={rowLabel}><span>Chaves</span><strong style={gold}>{keysPercent}%</strong></span>
            <input aria-label="Percentual nas chaves" style={sliderStyle} type="range" min="0" max={100 - entryPercent} step="1" value={keysPercent} onChange={(e) => updateKeys(Number(e.target.value))} />
          </label>
        </div>

        <div style={{ borderRadius: 13, padding: 17, background: "#202334", alignSelf: "stretch", display: "flex", flexDirection: "column", justifyContent: "center", gap: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 0", fontSize: 13 }}>
            <span>Valor de referência</span><strong style={gold}>{brl(price)}</strong>
          </div>
          <div style={{ height: 1, background: "#3b3e4b" }} />
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 0", fontSize: 13 }}>
            <span>Entrada</span><strong style={gold}>{brl(result.entry)}</strong>
          </div>
          <div style={{ height: 1, background: "#3b3e4b" }} />
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 0", fontSize: 13 }}>
            <span>Parcela mensal</span><strong style={gold}>{installments}x de {brl(result.monthly)}</strong>
          </div>
          <div style={{ height: 1, background: "#3b3e4b" }} />
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 0", fontSize: 13 }}>
            <span>Chaves</span><strong style={gold}>{brl(result.keys)}</strong>
          </div>
          <p style={{ margin: "12px 0 0", color: "#b9bdc9", fontSize: 11, lineHeight: 1.55 }}>
            Simulação ilustrativa, sem INCC e sem financiamento. A tabela oficial define as condições reais.
          </p>
        </div>
      </div>

      <section style={{ marginTop: 46 }} aria-label="Como funciona a compra">
        <h2 style={{ margin: "0 0 20px", color: "#061d2d", fontSize: 23 }}>Como funciona a compra</h2>
        <ol style={{ listStyle: "none", padding: 0, margin: 0, borderLeft: "1px solid #e1e6e9" }}>
          {[
            ["Escolha da unidade", "Andar, planta e posição, conforme a disponibilidade."],
            ["Proposta e contrato", "Assinatura e pagamento da entrada."],
            ["Obra", "Parcelas mensais e acompanhamento da evolução."],
            ["Entrega · " + dateLabel(props.deliveryDate) + " (previsão)", "Vistoria, chaves e financiamento do saldo, se necessário."],
          ].map(([title, description], index) => (
            <li key={title} style={{ position: "relative", padding: "0 0 22px 24px", color: "#142b3a" }}>
              <span style={{ position: "absolute", left: -6, top: 4, width: 11, height: 11, borderRadius: "50%", background: "#d1ad61" }} />
              <strong style={{ display: "block", fontSize: 14, marginBottom: 5 }}>{title}</strong>
              <span style={{ color: "#87939a", fontSize: 13, lineHeight: 1.6 }}>{description}</span>
            </li>
          ))}
        </ol>
      </section>

      {props.intermediateInstallments ? (
        <p style={{ margin: "18px 0 0", fontSize: 12, color: "#596b76", lineHeight: 1.65 }}>
          <strong>Parcelas intermediárias:</strong> {props.intermediateInstallments}
        </p>
      ) : null}
      {props.paymentNotes ? <p style={{ margin: "9px 0 0", fontSize: 12, color: "#596b76", lineHeight: 1.65 }}>{props.paymentNotes}</p> : null}
    </section>
  );
}
