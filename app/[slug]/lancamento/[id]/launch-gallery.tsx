"use client";

import { useEffect, useState } from "react";

type Props = { images: string[]; title: string };

export default function LaunchGallery({ images, title }: Props) {
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const validImages = images.filter(Boolean);

  function previous() { setActive((value) => (value - 1 + validImages.length) % validImages.length); }
  function next() { setActive((value) => (value + 1) % validImages.length); }

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(false);
      if (event.key === "ArrowLeft") previous();
      if (event.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [lightbox, validImages.length]);

  if (!validImages.length) return <div style={{ minHeight: 260, borderRadius: 9, background: "#e5e8e9", display: "grid", placeItems: "center", color: "#7b858c" }}>Imagens do empreendimento em breve</div>;

  return (
    <>
      <section aria-label="Galeria de fotos do empreendimento">
        <div className="launch-gallery-preview">
          {Array.from({ length: Math.min(3, validImages.length) }, (_, offset) => {
            const index = (active + offset) % validImages.length;
            return <button type="button" key={index} onClick={() => { setActive(index); setLightbox(true); }} aria-label={`Ampliar foto ${index + 1}`} className={`launch-gallery-preview-item launch-gallery-preview-${offset + 1}`}>
              <img src={validImages[index]} alt={title + " - foto " + (index + 1)} fetchPriority={offset === 0 ? "high" : "auto"} />
            </button>;
          })}
          {validImages.length > 1 && <>
            <button type="button" onClick={previous} aria-label="Foto anterior" className="launch-gallery-preview-arrow launch-gallery-preview-prev">‹</button>
            <button type="button" onClick={next} aria-label="Próxima foto" className="launch-gallery-preview-arrow launch-gallery-preview-next">›</button>
            <span className="launch-gallery-preview-counter">{active + 1} / {validImages.length}</span>
          </>}
        </div>
        {validImages.length > 1 && <div className="launch-gallery-thumbnails" aria-label="Miniaturas das fotos">
          {validImages.map((src, index) => <button key={src + index} type="button" onClick={() => setActive(index)} aria-label={"Ver foto " + (index + 1)} aria-pressed={active === index} className={active === index ? "active" : ""}>
            <img src={src} alt="" loading="lazy" />
          </button>)}
        </div>}
      </section>

      {lightbox && <div className="launch-lightbox" role="dialog" aria-modal="true" aria-label="Fotos do empreendimento"
        onClick={() => setLightbox(false)}
        onTouchStart={(event) => setTouchStart(event.touches[0].clientX)}
        onTouchEnd={(event) => {
          if (touchStart !== null) {
            const delta = touchStart - event.changedTouches[0].clientX;
            if (Math.abs(delta) > 45) delta > 0 ? next() : previous();
          }
          setTouchStart(null);
        }}>
        <button type="button" onClick={(event) => { event.stopPropagation(); setLightbox(false); }} aria-label="Fechar" className="launch-lightbox-close">×</button>
        {validImages.length > 1 && <button type="button" onClick={(event) => { event.stopPropagation(); previous(); }} aria-label="Foto anterior" className="launch-lightbox-arrow launch-lightbox-prev">‹</button>}
        <img src={validImages[active]} alt={title + " - foto " + (active + 1)} onClick={(event) => event.stopPropagation()} className="launch-lightbox-image" />
        {validImages.length > 1 && <button type="button" onClick={(event) => { event.stopPropagation(); next(); }} aria-label="Próxima foto" className="launch-lightbox-arrow launch-lightbox-next">›</button>}
        {validImages.length > 1 && <span className="launch-lightbox-counter">{active + 1} / {validImages.length}</span>}
      </div>}

      <style>{`
        .launch-gallery-preview{position:relative;display:grid;grid-template-columns:2fr 1fr 1fr;gap:4px;height:clamp(190px,19vw,260px)!important;min-height:0!important;overflow:hidden;border-radius:10px;background:#e8e8e6}
        .launch-gallery-preview-item{display:block;min-width:0;min-height:0;border:0;padding:0;overflow:hidden;background:#e8e8e6;cursor:zoom-in}
        .launch-gallery-preview-item img{display:block;width:100%;height:100%;object-fit:cover}
        .launch-gallery-preview-arrow{position:absolute;top:50%;transform:translateY(-50%);width:54px;height:54px;border:0;border-radius:50%;background:#fff;color:#10202b;font-size:34px;line-height:1;display:grid;place-items:center;box-shadow:0 2px 12px rgba(0,0,0,.12);cursor:pointer;z-index:2}
        .launch-gallery-preview-prev{left:16px}.launch-gallery-preview-next{right:16px}
        .launch-gallery-preview-counter{position:absolute;left:16px;bottom:16px;padding:9px 13px;border-radius:10px;background:rgba(7,20,32,.82);color:#fff;font-size:12px;font-weight:700}
        .launch-gallery-thumbnails{display:flex;gap:8px;margin-top:10px;overflow-x:auto;min-width:0;padding:1px 1px 6px;scrollbar-width:thin}
        .launch-gallery-thumbnails button{flex:0 0 76px;width:76px;height:58px;border:2px solid transparent;border-radius:7px;padding:0;overflow:hidden;background:#eee;cursor:pointer;opacity:.78}
        .launch-gallery-thumbnails button.active{border-color:#d6b15e;opacity:1}
        .launch-gallery-thumbnails img{width:100%;height:100%;object-fit:cover;display:block}
        .launch-lightbox{position:fixed;inset:0;z-index:3000;background:rgba(246,247,248,.84);backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px);display:flex;align-items:center;justify-content:center;padding:64px 76px 72px}
        .launch-lightbox-image{width:min(950px,76vw);height:82vh;max-width:100%;max-height:82vh;object-fit:contain;user-select:none;border-radius:12px;box-shadow:0 10px 34px rgba(15,23,42,.18)}
        .launch-lightbox-close{position:absolute;top:28px;right:28px;width:58px;height:58px;border:0;border-radius:50%;background:#fff;color:#10202b;font-size:30px;display:grid;place-items:center;box-shadow:0 2px 12px rgba(0,0,0,.08);cursor:pointer}
        .launch-lightbox-arrow{position:absolute;top:50%;transform:translateY(-50%);width:58px;height:58px;border-radius:50%;border:0;background:#fff;color:#10202b;font-size:34px;line-height:1;display:grid;place-items:center;box-shadow:0 2px 12px rgba(0,0,0,.08);cursor:pointer;z-index:2}
        .launch-lightbox-prev{left:26px}.launch-lightbox-next{right:26px}
        .launch-lightbox-counter{position:absolute;top:30px;left:28px;border-radius:14px;background:#fff;color:#17212b;padding:12px 17px;font-size:14px;font-weight:700;box-shadow:0 2px 12px rgba(0,0,0,.08)}
        @media(max-width:760px){
          .launch-gallery-preview{width:100%;max-width:100%;box-sizing:border-box;grid-template-columns:minmax(0,1fr);grid-template-rows:clamp(160px,48vw,220px);height:auto!important;min-height:0!important}
          .launch-gallery-preview-item:not(:first-of-type){display:none}
          .launch-gallery-preview-arrow{width:38px;height:38px;font-size:26px;box-sizing:border-box}
          .launch-gallery-preview-prev{left:10px}.launch-gallery-preview-next{right:10px}
          .launch-gallery-preview-counter{left:10px;bottom:10px}
          .launch-gallery-thumbnails{gap:6px;margin-top:8px}
          .launch-gallery-thumbnails button{flex-basis:60px;width:60px;height:46px}
          .launch-lightbox{padding:0;inset:0;width:100vw;height:100vh;height:100dvh;align-items:center;justify-content:center}
          .launch-lightbox-image{display:block;width:auto;height:auto;max-width:100vw;max-height:100vh;max-height:100dvh;object-fit:contain;object-position:center center;border-radius:0;box-shadow:none;flex:0 1 auto}
          .launch-lightbox-close{top:max(12px,env(safe-area-inset-top));right:12px;width:44px;height:44px;font-size:25px;z-index:4;background:rgba(255,255,255,.94)}
          .launch-lightbox-arrow{width:42px;height:42px;font-size:27px;z-index:4;background:rgba(255,255,255,.94)}
          .launch-lightbox-prev{left:8px}.launch-lightbox-next{right:8px}
          .launch-lightbox-counter{top:max(14px,env(safe-area-inset-top));left:12px;padding:9px 12px;font-size:12px;z-index:4}
          .launch-lightbox{touch-action:pan-y}
        }
      `}</style>
    </>
  );
}
