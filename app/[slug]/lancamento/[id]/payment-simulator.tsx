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
};

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });
const numberOrZero = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

export default function LaunchPaymentSimulator(props: Props) {
  const basePrice = numberOrZero(props.startingPrice);
  const [priceInput, setPriceInput] = useState(String(basePrice || ""));
  const [entryInput, setEntryInput] = useState(String(numberOrZero(props.entryPercent)));
  const [monthsInput, setMonthsInput] = useState(String(numberOrZero(props.constructionMonths)));
  const [monthlyInput, setMonthlyInput] = useState(String(numberOrZero(props.monthlyInstallment)));
  const [keysInput, setKeysInput] = useState(String(numberOrZero(props.keysBalancePercent)));

  const result = useMemo(() => {
    const price = numberOrZero(priceInput);
    const entryPercent = Math.min(100, numberOrZero(entryInput));
    const months = Math.floor(numberOrZero(monthsInput));
    const monthly = numberOrZero(monthlyInput);
    const keysPercent = Math.min(100, numberOrZero(keysInput));
    const entry = price * entryPercent / 100;
    const duringConstruction = monthly * months;
    const keys = price * keysPercent / 100;
    const remaining = price - entry - duringConstruction - keys;
    const total = entry + duringConstruction + keys;
    return { price, entryPercent, months, monthly, keysPercent, entry, duringConstruction, keys, remaining, total };
  }, [priceInput, entryInput, monthsInput, monthlyInput, keysInput]);

  const inputStyle: React.CSSProperties = {
    width: "100%", boxSizing: "border-box", border: "1px solid #dce3e8", borderRadius: 9,
    padding: "11px 12px", fontSize: 14, color: "#142b3a", background: "#fff",
  };
  const labelStyle: React.CSSProperties = { display: "block", fontSize: 11, fontWeight: 700, color: "#667681", marginBottom: 6 };

  return (
    <section style={{ marginTop: 34, border: "1px solid #e1e6e9", borderRadius: 15, padding: 20, background: "#fbfcfd" }}>
      <div style={{ fontSize: 11, letterSpacing: 1.5, fontWeight: 800, color: "#a17b3f", textTransform: "uppercase" }}>Planeje sua compra</div>
      <h2 style={{ margin: "6px 0 7px", color: "#061d2d", fontSize: 25 }}>Simulador de pagamento</h2>
      <p style={{ margin: "0 0 19px", color: "#687680", fontSize: 13, lineHeight: 1.6 }}>
        Ajuste os valores para estimar a entrada, as parcelas durante a obra e o saldo nas chaves.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 12 }}>
        <label><span style={labelStyle}>Valor do imóvel (R$)</span><input style={inputStyle} type="number" min="0" step="1000" value={priceInput} onChange={(e) => setPriceInput(e.target.value)} /></label>
        <label><span style={labelStyle}>Entrada (%)</span><input style={inputStyle} type="number" min="0" max="100" step="0.5" value={entryInput} onChange={(e) => setEntryInput(e.target.value)} /></label>
        <label><span style={labelStyle}>Prazo da obra (meses)</span><input style={inputStyle} type="number" min="0" step="1" value={monthsInput} onChange={(e) => setMonthsInput(e.target.value)} /></label>
        <label><span style={labelStyle}>Parcela mensal (R$)</span><input style={inputStyle} type="number" min="0" step="100" value={monthlyInput} onChange={(e) => setMonthlyInput(e.target.value)} /></label>
        <label><span style={labelStyle}>Saldo nas chaves (%)</span><input style={inputStyle} type="number" min="0" max="100" step="0.5" value={keysInput} onChange={(e) => setKeysInput(e.target.value)} /></label>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, marginTop: 18 }}>
        {[
          ["Entrada", result.entry],
          ["Durante a obra", result.duringConstruction],
          ["Nas chaves", result.keys],
          ["Saldo restante", result.remaining],
        ].map(([label, value]) => (
          <div key={String(label)} style={{ background: "#fff", border: "1px solid #e4e9ec", borderRadius: 10, padding: 13 }}>
            <div style={{ fontSize: 11, color: "#74818a", marginBottom: 5 }}>{label}</div>
            <strong style={{ color: label === "Saldo restante" ? "#8a682f" : "#102b3a", fontSize: 18 }}>{brl(Number(value))}</strong>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 14, padding: 14, borderRadius: 10, background: "#eef3f6", color: "#344955", fontSize: 12, lineHeight: 1.7 }}>
        <strong>Resumo da simulação</strong>
        <div>{result.entryPercent}% de entrada {result.entry > 0 ? "· " + brl(result.entry) : ""}</div>
        <div>{result.months} parcelas mensais de {brl(result.monthly)} = {brl(result.duringConstruction)}</div>
        <div>{result.keysPercent}% nas chaves = {brl(result.keys)}</div>
        {result.remaining >= 0
          ? <div><strong>Saldo após as etapas informadas: {brl(result.remaining)}</strong></div>
          : <div style={{ color: "#a33b32" }}><strong>Os valores informados ultrapassam o preço do imóvel em {brl(Math.abs(result.remaining))}. Revise os campos.</strong></div>}
      </div>

      {props.intermediateInstallments ? (
        <p style={{ margin: "13px 0 0", fontSize: 12, color: "#596b76", lineHeight: 1.65 }}>
          <strong>Parcelas intermediárias:</strong> {props.intermediateInstallments}
          <br /><span style={{ color: "#87939a" }}>Não incluídas no cálculo automático porque foram cadastradas como texto livre.</span>
        </p>
      ) : null}
      {props.paymentNotes ? <p style={{ margin: "9px 0 0", fontSize: 12, color: "#596b76", lineHeight: 1.65 }}>{props.paymentNotes}</p> : null}
      <p style={{ margin: "13px 0 0", fontSize: 10, color: "#87939a", lineHeight: 1.5 }}>
        Simulação ilustrativa, sem correção monetária, juros, taxas ou análise de crédito. Valores e condições devem ser confirmados com a incorporadora.
      </p>
    </section>
  );
}
