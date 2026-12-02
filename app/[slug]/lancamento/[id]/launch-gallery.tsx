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
        <div className="launch-gallery-main-frame">
          <button type="button" onClick={() => setLightbox(true)} aria-label="Ampliar foto" className="launch-gallery-main-button">
            <img src={validImages[active]} alt={title + " - foto " + (active + 1)} fetchPriority="high" />
          </button>
          {validImages.length > 1 && <>
            <button type="button" onClick={previous} aria-label="Foto anterior" className="launch-gallery-arrow launch-gallery-arrow-left">‹</button>
            <button type="button" onClick={next} aria-label="Próxima foto" className="launch-gallery-arrow launch-gallery-arrow-right">›</button>
            <span className="launch-gallery-counter">{active + 1} / {validImages.length}</span>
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
        .launch-gallery-main-frame{position:relative;overflow:hidden;border-radius:9px;background:#e8e8e6}
        .launch-gallery-main-button{display:block;width:100%;border:0;padding:0;background:transparent;cursor:zoom-in}
        .launch-gallery-main-button img{width:100%;height:clamp(260px,48vw,570px);object-fit:cover;display:block}
        .launch-gallery-arrow{position:absolute;top:50%;transform:translateY(-50%);width:42px;height:42px;border-radius:50%;border:1px solid rgba(255,255,255,.55);background:rgba(0,0,0,.52);color:#fff;font-size:30px;line-height:30px;cursor:pointer;z-index:2}
        .launch-gallery-arrow-left{left:12px}.launch-gallery-arrow-right{right:12px}
        .launch-gallery-counter{position:absolute;right:14px;bottom:14px;border-radius:20px;background:rgba(0,0,0,.68);color:#fff;padding:7px 12px;font-size:12px}
        .launch-gallery-thumbnails{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px;margin-top:10px}
        .launch-gallery-thumbnails button{border:3px solid transparent;border-radius:7px;padding:0;overflow:hidden;background:#eee;cursor:pointer;opacity:.72;min-width:0}
        .launch-gallery-thumbnails button.active{border-color:#d6b15e;opacity:1}
        .launch-gallery-thumbnails img{width:100%;height:68px;object-fit:cover;display:block}
        .launch-lightbox{position:fixed;inset:0;z-index:3000;background:rgba(246,247,248,.84);backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px);display:flex;align-items:center;justify-content:center;padding:64px 76px 72px}
        .launch-lightbox-image{width:min(950px,76vw);height:82vh;max-width:100%;max-height:82vh;object-fit:contain;user-select:none;border-radius:12px;box-shadow:0 10px 34px rgba(15,23,42,.18)}
        .launch-lightbox-close{position:absolute;top:28px;right:28px;width:58px;height:58px;border:0;border-radius:50%;background:#fff;color:#10202b;font-size:30px;display:grid;place-items:center;box-shadow:0 2px 12px rgba(0,0,0,.08);cursor:pointer}
        .launch-lightbox-arrow{position:absolute;top:50%;transform:translateY(-50%);width:58px;height:58px;border-radius:50%;border:0;background:#fff;color:#10202b;font-size:34px;line-height:1;display:grid;place-items:center;box-shadow:0 2px 12px rgba(0,0,0,.08);cursor:pointer;z-index:2}
        .launch-lightbox-prev{left:26px}.launch-lightbox-next{right:26px}
        .launch-lightbox-counter{position:absolute;top:30px;left:28px;border-radius:14px;background:#fff;color:#17212b;padding:12px 17px;font-size:14px;font-weight:700;box-shadow:0 2px 12px rgba(0,0,0,.08)}
        @media(max-width:760px){
          .launch-gallery-main-button img{height:clamp(240px,62vw,420px)}
          .launch-gallery-thumbnails{grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;margin-top:8px}
          .launch-gallery-thumbnails img{height:58px}
          .launch-lightbox{padding:62px 48px 58px}
          .launch-lightbox-image{width:100%;height:76vh;max-width:100%;max-height:76vh;border-radius:9px}
          .launch-lightbox-close{top:16px;right:14px;width:44px;height:44px;font-size:25px}
          .launch-lightbox-arrow{width:42px;height:42px;font-size:27px}
          .launch-lightbox-prev{left:7px}.launch-lightbox-next{right:7px}
          .launch-lightbox-counter{top:17px;left:14px;padding:9px 12px;font-size:12px}
        }
      `}</style>
    </>
  );
}
