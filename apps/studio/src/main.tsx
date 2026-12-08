import { StrictMode, lazy, Suspense, useRef } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import "@vyra/ui/tokens.css";
import "./styles.css";
import {
  AccountSettings,
  ForgotPasswordPage,
  I18nProvider,
  LoginPage,
  RequireAuth,
  ResetPasswordPage,
  SessionProvider,
  SignupPage,
  Spinner,
  ToastProvider,
  useI18n,
  useSession,
  VerifyBanner,
  VerifyEmailPage,
} from "@vyra/ui";
import { STUDIO_DICTS } from "./i18n.js";
import Dashboard, { StudioBar } from "./pages/Dashboard.js";
import Landing from "./pages/Landing.js";

const Editor = lazy(() => import("./pages/Editor.js"));
const PrepSheet = lazy(() => import("./pages/PrepSheet.js"));
const Atelier = lazy(() => import("./pages/Atelier.js"));

function AccountPage() {
  const { t } = useI18n();
  return (
    <>
      <StudioBar />
      <VerifyBanner />
      <main className="page">
        <h1>{t("account.title")}</h1>
        <AccountSettings />
      </main>
    </>
  );
}

/** Accueil : la vitrine pour un visiteur, les projets pour un compte connecté. Après une déconnexion, l'écran de connexion. */
function Home() {
  const { user, loading } = useSession();
  const had = useRef(false);
  if (user) had.current = true;
  if (loading) return <div className="auth-shell"><Spinner /></div>;
  if (user) return <Dashboard />;
  return had.current ? <Navigate to="/login" replace /> : <Landing />;
}

function App() {
  const app = "Studio";
  return (
    <Routes>
      <Route path="/login" element={<LoginPage app={app} />} />
      <Route path="/signup" element={<SignupPage app={app} />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage app={app} />} />
      <Route path="/reset-password" element={<ResetPasswordPage app={app} />} />
      <Route path="/verify-email" element={<VerifyEmailPage app={app} />} />
      <Route path="/" element={<Home />} />
      <Route path="/account" element={<RequireAuth><AccountPage /></RequireAuth>} />
      <Route
        path="/p/:id"
        element={
          <RequireAuth>
            <Suspense fallback={<div className="auth-shell"><Spinner /></div>}>
              <Editor />
            </Suspense>
          </RequireAuth>
        }
      />
      <Route
        path="/p/:id/fiche"
        element={
          <RequireAuth>
            <Suspense fallback={<div className="auth-shell"><Spinner /></div>}>
              <PrepSheet />
            </Suspense>
          </RequireAuth>
        }
      />
      <Route
        path="/p/:id/atelier"
        element={
          <RequireAuth>
            <Suspense fallback={<div className="auth-shell"><Spinner /></div>}>
              <Atelier />
            </Suspense>
          </RequireAuth>
        }
      />
      <Route path="*" element={<RequireAuth><Dashboard /></RequireAuth>} />
    </Routes>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter basename="/studio">
      <I18nProvider dicts={STUDIO_DICTS}>
        <SessionProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </SessionProvider>
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>,
);

// Application installable : le service worker garde l'interface disponible, jamais les données de l'API.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("/studio/sw.js", { scope: "/studio/" }).catch(() => {}); });
}
