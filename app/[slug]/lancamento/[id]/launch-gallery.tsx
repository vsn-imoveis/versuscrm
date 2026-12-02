"use client";

import { useEffect, useState } from "react";

type Props = { images: string[]; title: string };

export default function LaunchGallery({ images, title }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const validImages = images.filter(Boolean);
  const close = () => setActive(null);
  const previous = () => setActive((n) => n === null ? null : (n - 1 + validImages.length) % validImages.length);
  const next = () => setActive((n) => n === null ? null : (n + 1) % validImages.length);

  useEffect(() => {
    if (active === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowLeft") previous();
      if (event.key === "ArrowRight") next();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [active]);

  if (!validImages.length) return <div className="launch-gallery-empty">Imagens do empreendimento em breve</div>;

  return <>
    <section className="launch-gallery" aria-label="Galeria de fotos do empreendimento">
      <button type="button" className="launch-gallery-main" onClick={() => setActive(0)} aria-label="Abrir galeria de imagens">
        <img src={validImages[0]} alt={title} />
        <span className="launch-gallery-open-hint">Ver todas as fotos</span>
      </button>
      <div className="launch-gallery-side">
        {validImages.slice(1, 3).map((src, i) => (
          <button type="button" key={src + i} onClick={() => setActive(i + 1)} aria-label={`Abrir foto ${i + 2}`}>
            <img src={src} alt={title + " foto " + (i + 2)} />
          </button>
        ))}
      </div>
      <div className="launch-gallery-thumbnails" aria-label="Miniaturas das fotos">
        {validImages.slice(1).map((src, i) => (
          <button type="button" key={src + i} onClick={() => setActive(i + 1)} aria-label={`Abrir foto ${i + 2}`}>
            <img src={src} alt={title + " foto " + (i + 2)} />
          </button>
        ))}
      </div>
      {validImages.length > 3 ? <button type="button" className="launch-gallery-count" onClick={() => setActive(0)}>+{validImages.length - 3} fotos</button> : null}
    </section>

    {active !== null ? <div className="launch-lightbox" role="dialog" aria-modal="true" aria-label="Galeria de imagens" onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      onTouchStart={(e) => { setTouchStart(e.touches[0].clientX); setTouchEnd(null); }}
      onTouchMove={(e) => setTouchEnd(e.touches[0].clientX)}
      onTouchEnd={() => { if (touchStart !== null && touchEnd !== null && Math.abs(touchStart - touchEnd) > 45) { touchStart - touchEnd > 0 ? next() : previous(); } setTouchStart(null); setTouchEnd(null); }}>
      <button type="button" className="launch-lightbox-close" onClick={close} aria-label="Fechar galeria">×</button>
      <button type="button" className="launch-lightbox-arrow launch-lightbox-prev" onClick={previous} aria-label="Foto anterior">‹</button>
      <div className="launch-lightbox-stage">
        <img src={validImages[active]} alt={title + " - foto " + (active + 1)} />
      </div>
      <button type="button" className="launch-lightbox-arrow launch-lightbox-next" onClick={next} aria-label="Próxima foto">›</button>
      <div className="launch-lightbox-footer">
        <span>{active + 1} / {validImages.length}</span>
        <div className="launch-lightbox-thumbs">
          {validImages.map((src, i) => <button type="button" key={src + i} className={i === active ? "active" : ""} onClick={() => setActive(i)} aria-label={`Ver foto ${i + 1}`}>
            <img src={src} alt="" />
          </button>)}
        </div>
      </div>
    </div> : null}

    <style>{`
      .launch-gallery{position:relative;display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);grid-template-rows:repeat(2,minmax(0,1fr)) 76px;gap:6px;border-radius:14px;overflow:visible;height:472px;background:transparent}
      .launch-gallery button{border:0;padding:0;cursor:pointer;position:relative;overflow:hidden;background:#e8ecef;min-width:0;min-height:0}
      .launch-gallery img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .25s ease}
      .launch-gallery button:hover img{transform:scale(1.025)}
      .launch-gallery-main{grid-column:1;grid-row:1 / span 2;border-radius:12px!important}\n      .launch-gallery-side{grid-column:2;grid-row:1 / span 2}\n      .launch-gallery-side button{border-radius:10px}\n      .launch-gallery-thumbnails{grid-column:1 / -1;grid-row:3;display:flex;gap:7px;overflow-x:auto;min-width:0;padding:1px 1px 5px;scrollbar-width:thin}\n      .launch-gallery-thumbnails button{flex:0 0 104px;width:104px;height:68px;border:0;padding:0;border-radius:8px;overflow:hidden;background:#e8ecef;cursor:pointer}\n      .launch-gallery-thumbnails img{width:100%;height:100%;object-fit:cover;display:block}
      .launch-gallery-side{display:grid;grid-template-rows:repeat(2,minmax(0,1fr));gap:6px;min-height:0}
      .launch-gallery-side button{min-height:0}
      .launch-gallery-open-hint{position:absolute;right:14px;bottom:14px;padding:9px 12px;border-radius:20px;background:rgba(5,17,31,.78);color:white;font-size:12px;font-weight:700}
      .launch-gallery-count{position:absolute;right:12px;top:12px;padding:8px 11px;border-radius:20px;background:rgba(5,17,31,.82)!important;color:white;font-size:12px;font-weight:700}
      .launch-gallery-empty{height:260px;border-radius:14px;background:#f1f3f4;display:grid;place-items:center;color:#71808a}
      .launch-lightbox{position:fixed;inset:0;z-index:3000;background:rgba(2,7,15,.96);display:flex;align-items:center;justify-content:center;padding:64px 72px 112px}
      .launch-lightbox-stage{width:100%;height:100%;display:flex;align-items:center;justify-content:center;min-width:0;min-height:0}
      .launch-lightbox-stage img{max-width:100%;max-height:100%;object-fit:contain;user-select:none}
      .launch-lightbox-close{position:absolute;right:22px;top:14px;width:46px;height:46px;border:0;border-radius:50%;background:rgba(255,255,255,.12);color:white;font-size:32px;cursor:pointer}
      .launch-lightbox-arrow{position:absolute;top:50%;transform:translateY(-50%);width:48px;height:58px;border:0;border-radius:12px;background:rgba(255,255,255,.13);color:white;font-size:42px;line-height:1;cursor:pointer}
      .launch-lightbox-prev{left:16px}.launch-lightbox-next{right:16px}
      .launch-lightbox-footer{position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:center;gap:10px;padding:12px 16px 16px;color:white;font-size:13px}
      .launch-lightbox-thumbs{display:flex;gap:7px;max-width:100%;overflow-x:auto;padding:2px 2px 5px}
      .launch-lightbox-thumbs button{flex:0 0 64px;width:64px;height:46px;padding:0;border:2px solid transparent;border-radius:6px;overflow:hidden;background:#222;opacity:.65;cursor:pointer}
      .launch-lightbox-thumbs button.active{border-color:#e4bc66;opacity:1}
      .launch-lightbox-thumbs img{width:100%;height:100%;object-fit:cover}
      @media(max-width:760px){
        .launch-gallery{height:clamp(220px,62vw,340px);grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
        .launch-gallery-main{grid-column:1;grid-row:1}
        .launch-gallery-side{display:none}
        .launch-gallery-open-hint{right:9px;bottom:9px;font-size:11px;padding:7px 10px}
        .launch-lightbox{padding:56px 10px 96px}
        .launch-lightbox-stage img{max-width:100%;max-height:100%}
        .launch-lightbox-arrow{width:36px;height:46px;font-size:32px;background:rgba(0,0,0,.32)}
        .launch-lightbox-prev{left:6px}.launch-lightbox-next{right:6px}
        .launch-lightbox-close{right:10px;top:8px;width:40px;height:40px}
        .launch-lightbox-thumbs button{flex-basis:54px;width:54px;height:40px}
      }
    `}</style>
  </>;
}
