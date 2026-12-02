"use client";

import { useEffect, useState } from "react";

type Plan = {
  id?: string | null;
  name?: string | null;
  description?: string | null;
  area?: number | string | null;
  bedrooms?: number | string | null;
  suites?: number | string | null;
  bathrooms?: number | string | null;
  parking?: number | string | null;
  starting_price?: number | string | null;
  availability_status?: string | null;
  floorplan_image_url?: string | null;
  image_url?: string | null;
  image?: string | null;
  floorplan_pdf_url?: string | null;
  pdf_url?: string | null;
  document_url?: string | null;
  active?: boolean;
  sort_order?: number | null;
};

type Props = { plans: Plan[] };

const safeHttpUrl = (value: unknown) => {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
};

const money = (value: unknown) => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0
    ? amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
    : "";
};

const availabilityLabels: Record<string, string> = {
  available: "Disponível",
  limited: "Poucas unidades",
  sold_out: "Esgotado",
  unavailable: "Indisponível",
};

export default function InteractivePlans({ plans }: Props) {
  const visiblePlans = plans
    .filter((plan) => plan && plan.active !== false)
    .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
  const [selected, setSelected] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const plan = visiblePlans[selected] || visiblePlans[0];
  const imageUrl = safeHttpUrl(plan?.floorplan_image_url || plan?.image_url || plan?.image);
  const pdfUrl = safeHttpUrl(plan?.floorplan_pdf_url || plan?.pdf_url || plan?.document_url);

  useEffect(() => {
    if (!zoomOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setZoomOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomOpen]);

  if (!visiblePlans.length || !plan) return null;

  const title = (item: Plan, index: number) => item.name || item.description || "Planta " + (index + 1);
  const facts = [
    plan.area ? Number(plan.area).toLocaleString("pt-BR") + " m²" : "",
    plan.bedrooms ? plan.bedrooms + " dormitórios" : "",
    plan.suites ? plan.suites + " suítes" : "",
    plan.bathrooms ? plan.bathrooms + " banheiros" : "",
    plan.parking ? plan.parking + " vagas" : "",
  ].filter(Boolean);

  return (
    <section style={{ marginTop: 36 }} aria-labelledby="launch-plans-title">
      <h2 id="launch-plans-title" style={{ fontSize: 25, margin: "0 0 8px", color: "#061d2d" }}>
        Plantas e unidades
      </h2>
      <p style={{ color: "#687680", fontSize: 13, margin: "0 0 18px", lineHeight: 1.6 }}>
        Selecione uma planta para consultar a imagem e as características da unidade.
      </p>

      <div className="launch-plan-tabs" role="tablist" aria-label="Plantas disponíveis" style={{ display: "flex", gap: 9, overflowX: "auto", padding: "2px 2px 12px", maxWidth:"100%", scrollbarWidth:"thin" }}>
        {visiblePlans.map((item, index) => {
          const active = selected === index;
          return (
            <button
              key={item.id || index}
              type="button"
              role="tab"
              id={"launch-plan-tab-" + index}
              aria-selected={active}
              aria-controls="launch-plan-panel"
              onClick={() => setSelected(index)}
              style={{
                flex: "0 0 auto",
                border: active ? "1px solid #061d2d" : "1px solid #dce2e6",
                background: active ? "#061d2d" : "#fff",
                color: active ? "#fff" : "#263746",
                borderRadius: 24,
                padding: "10px 17px",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {title(item, index)}
            </button>
          );
        })}
      </div>

      <div
        className="launch-plan-panel"
        id="launch-plan-panel"
        role="tabpanel"
        aria-labelledby={"launch-plan-tab-" + selected}
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1.45fr) minmax(220px, .75fr)",
          gap: 22,
          alignItems: "center",
          border: "1px solid #e1e6e9",
          borderRadius: 15,
          padding: 18,
          background: "#fff",
        }}
      >
        <div style={{ minWidth: 0 }}>
          {imageUrl ? (
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label={"Ampliar " + title(plan, selected)}
              style={{
                display: "block",
                width: "100%",
                minHeight: 260,
                maxHeight: 570,
                border: 0,
                borderRadius: 10,
                padding: 8,
                background: "#f7f8f9",
                cursor: "zoom-in",
              }}
            >
              <img
                src={imageUrl}
                alt={"Planta " + title(plan, selected)}
                style={{ display: "block", width: "100%", height: "auto", maxHeight: 540, objectFit: "contain", margin: "auto" }}
              />
              <span style={{ display: "block", color: "#687680", fontSize: 11, paddingTop: 8 }}>Clique na imagem para ampliar</span>
            </button>
          ) : (
            <div style={{ minHeight: 260, display: "grid", placeItems: "center", background: "#f7f8f9", borderRadius: 10, color: "#687680", fontSize: 13, textAlign: "center", padding: 24 }}>
              Imagem desta planta ainda não cadastrada.
            </div>
          )}
        </div>

        <div style={{ minWidth: 0, padding: "8px 4px" }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.5, color: "#a17b3f", textTransform: "uppercase" }}>
            Planta {selected + 1}
          </div>
          <h3 style={{ fontSize: 24, lineHeight: 1.2, color: "#061d2d", margin: "7px 0 12px" }}>
            {title(plan, selected)}
          </h3>
          {facts.length > 0 ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(105px,1fr))", gap: 9, marginBottom: 14 }}>
              {facts.map((fact) => (
                <div key={fact} style={{ border: "1px solid #e5e9ec", borderRadius: 9, padding: "10px 11px", fontSize: 12, color: "#344653" }}>
                  {fact}
                </div>
              ))}
            </div>
          ) : null}
          {plan.description && plan.description !== plan.name ? (
            <p style={{ color: "#687680", fontSize: 13, lineHeight: 1.7, whiteSpace: "pre-line", margin: "0 0 14px" }}>
              {plan.description}
            </p>
          ) : null}
          {money(plan.starting_price) ? (
            <div style={{ margin: "12px 0", color: "#061d2d" }}>
              <span style={{ display: "block", fontSize: 10, color: "#7b8790", letterSpacing: 1.2, fontWeight: 800 }}>VALOR A PARTIR DE</span>
              <strong style={{ fontSize: 21 }}>{money(plan.starting_price)}</strong>
            </div>
          ) : null}
          {plan.availability_status && availabilityLabels[plan.availability_status] ? (
            <div style={{ display: "inline-flex", borderRadius: 20, padding: "7px 11px", background: plan.availability_status === "sold_out" || plan.availability_status === "unavailable" ? "#f2f3f4" : "#edf6ef", color: plan.availability_status === "sold_out" || plan.availability_status === "unavailable" ? "#687680" : "#287342", fontSize: 11, fontWeight: 700 }}>
              {availabilityLabels[plan.availability_status]}
            </div>
          ) : null}
          {pdfUrl ? (
            <a href={pdfUrl} target="_blank" rel="noopener noreferrer" style={{ display: "block", marginTop: 17, color: "#8a682f", fontSize: 12, fontWeight: 800, textDecoration: "underline" }}>
              Abrir planta em PDF
            </a>
          ) : null}
        </div>
      </div>

      {zoomOpen && imageUrl ? (
        <div
          role="presentation"
          onClick={() => setZoomOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(4,12,20,.94)", display: "grid", placeItems: "center", padding: 24 }}
        >
          <button
            type="button"
            aria-label="Fechar imagem ampliada"
            onClick={() => setZoomOpen(false)}
            style={{ position: "fixed", top: 18, right: 22, zIndex: 2, border: "1px solid #ffffff66", borderRadius: 30, background: "#142333", color: "#fff", padding: "10px 16px", cursor: "pointer", fontWeight: 700 }}
          >
            Fechar ✕
          </button>
          <img
            src={imageUrl}
            alt={"Planta ampliada " + title(plan, selected)}
            onClick={(event) => event.stopPropagation()}
            style={{ maxWidth: "96vw", maxHeight: "90vh", width: "auto", height: "auto", objectFit: "contain" }}
          />
        </div>
      ) : null}

      <style>{`@media(max-width:760px){.launch-plan-tabs{gap:7px!important;padding-bottom:10px!important;scroll-snap-type:x proximity}.launch-plan-tabs button{padding:9px 13px!important;font-size:11px!important;scroll-snap-align:start}.launch-plan-panel{grid-template-columns:minmax(0,1fr)!important;gap:14px!important;padding:10px!important}.launch-plan-panel button[aria-label^="Ampliar"]{min-height:180px!important;max-height:52vh!important}.launch-plan-panel img{width:100%!important;max-height:48vh!important;object-fit:contain!important}.launch-plan-panel h3{font-size:20px!important;overflow-wrap:anywhere!important}}@media(max-width:420px){.launch-plan-panel button[aria-label^="Ampliar"]{min-height:160px!important}}`}</style>
    </section>
  );
}
