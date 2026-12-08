import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@vyra/ui";

const Hero = lazy(() => import("./LandingHero.js"));

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallEvent | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as InstallEvent; window.dispatchEvent(new Event("vyra-installable")); });
}

/** Bouton d'installation : invite native quand le navigateur la propose, sinon la marche à suivre. */
export function InstallButton({ className = "lp-btn" }: { className?: string }) {
  const { t } = useI18n();
  const [, tick] = useState(0);
  const [help, setHelp] = useState(false);
  const standalone = typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
  useEffect(() => {
    const on = () => tick((n) => n + 1);
    window.addEventListener("vyra-installable", on);
    return () => window.removeEventListener("vyra-installable", on);
  }, []);
  if (standalone) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <span className="lp-install">
      <button type="button" className={className} data-testid="lp-install" onClick={async () => {
        if (deferred) { await deferred.prompt(); deferred = null; tick((n) => n + 1); } else setHelp((h) => !h);
      }}>{t("lp.install")}</button>
      {help && <span className="lp-install-help" role="status">{t(ios ? "lp.installIos" : "lp.installOther")}</span>}
    </span>
  );
}

/** Vitrine seule (sans serveur de comptes) : les accès au compte sont remplacés par une annonce. */
export const VITRINE = import.meta.env.VITE_VITRINE === "1";

const STEPS = ["draw", "see", "make"] as const;
const FEATURES = ["pattern", "mockup", "video", "pack", "embroidery", "langs"] as const;

export default function Landing() {
  const { t, lang, setLang } = useI18n();
  return (
    <div className="lp" data-testid="landing">
      <header className="lp-nav">
        <span className="lp-logo">VYRA</span>
        <nav>
          <select aria-label={t("lp.language")} value={lang} onChange={(e) => setLang(e.target.value as typeof lang)}>
            <option value="fr">FR</option><option value="nl">NL</option><option value="en">EN</option><option value="ar">AR</option>
          </select>
          {!VITRINE && <Link to="/login" className="lp-link">{t("lp.login")}</Link>}
          {!VITRINE && <Link to="/signup" className="lp-btn primary">{t("lp.start")}</Link>}
        </nav>
      </header>

      <section className="lp-hero">
        <div className="lp-hero-copy">
          <p className="lp-kicker">{t("lp.kicker")}</p>
          <h1>{t("lp.h1")}</h1>
          <p className="lp-sub">{t("lp.sub")}</p>
          <div className="lp-cta">
            {VITRINE ? <span className="lp-soon" data-testid="lp-soon">{t("lp.soon")}</span> : <Link to="/signup" className="lp-btn primary big">{t("lp.start")}</Link>}
            <InstallButton className={VITRINE ? "lp-btn primary big" : "lp-btn big"} />
          </div>
          <p className="lp-note">{t("lp.tryNote")}</p>
        </div>
        <Suspense fallback={<div className="lp-hero-3d"><div className="lp-hero-fallback" aria-hidden="true">VYRA</div></div>}>
          <Hero />
        </Suspense>
      </section>

      <section className="lp-steps" aria-label={t("lp.stepsTitle")}>
        <h2>{t("lp.stepsTitle")}</h2>
        <ol>
          {STEPS.map((s, i) => (
            <li key={s}><span className="lp-num">{i + 1}</span><h3>{t(`lp.step.${s}`)}</h3><p>{t(`lp.step.${s}.d`)}</p></li>
          ))}
        </ol>
      </section>

      <section className="lp-features">
        <h2>{t("lp.featTitle")}</h2>
        <ul>
          {FEATURES.map((f) => (
            <li key={f}><h3>{t(`lp.f.${f}`)}</h3><p>{t(`lp.f.${f}.d`)}</p></li>
          ))}
        </ul>
      </section>

      <section className="lp-app">
        <div>
          <h2>{t("lp.appTitle")}</h2>
          <p>{t("lp.appText")}</p>
          <InstallButton className="lp-btn primary big" />
        </div>
        <div className="lp-phone" aria-hidden="true"><div className="lp-phone-screen"><span>VYRA</span></div></div>
      </section>

      <section className="lp-final">
        <h2>{t("lp.finalTitle")}</h2>
        {VITRINE ? <span className="lp-soon">{t("lp.soon")}</span> : <Link to="/signup" className="lp-btn primary big">{t("lp.start")}</Link>}
      </section>

      <footer className="lp-foot">
        <span>© 2026 VYRA</span>
        <span>{t("lp.honest")}</span>
      </footer>
    </div>
  );
}
