"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

function AuthCallbackContent() {
  const searchParams = useSearchParams();
  const [message, setMessage] = useState("Validando convite e preparando seu acesso...");

  // Snapshot primitive query values; never dereference the nullable hook result in async work.
  const code = searchParams?.get("code") ?? null;
  const errorDescription = searchParams?.get("error_description") ?? null;
  const next = searchParams?.get("next") ?? "/";

  useEffect(() => {
    let active = true;
    async function completeAuth() {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!supabaseUrl || !supabaseKey) {
        setMessage("Configuração de autenticação indisponível. Contate o suporte.");
        return;
      }

      const supabase = createBrowserClient(supabaseUrl, supabaseKey);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const accessToken = hashParams.get("access_token");
      const refreshToken = hashParams.get("refresh_token");
      const hashError = hashParams.get("error_description");

      if (hashError || errorDescription) {
        setMessage("O convite não pôde ser validado: " + (hashError || errorDescription || "").replace(/\+/g, " "));
        return;
      }

      let authError: { message: string } | null = null;
      if (accessToken && refreshToken) {
        const result = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        authError = result.error;
      } else if (code) {
        const result = await supabase.auth.exchangeCodeForSession(code);
        authError = result.error;
      } else {
        const result = await supabase.auth.getSession();
        if (!result.data.session) {
          setMessage("Não recebemos os dados do convite. Solicite um novo link e tente novamente.");
          return;
        }
      }
      if (authError) {
        setMessage("Não foi possível concluir o convite: " + authError.message);
        return;
      }

      const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
      window.history.replaceState({}, document.title, window.location.pathname);
      if (active) window.location.replace(safeNext);
    }
    completeAuth().catch(error => {
      if (active) setMessage("Falha ao finalizar autenticação: " + (error?.message || "Erro inesperado."));
    });
    return () => { active = false; };
  }, [code, errorDescription, next]);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#f5f6f8", color: "#202a33", fontFamily: "Arial, sans-serif" }}>
      <section style={{ width: "min(440px, 100%)", background: "#fff", border: "1px solid #e3e6e8", borderRadius: 16, padding: 28, textAlign: "center", boxShadow: "0 8px 30px rgba(23,29,36,.06)" }}>
        <div style={{ width: 44, height: 4, borderRadius: 4, background: "#d3aa62", margin: "0 auto 22px" }} />
        <h1 style={{ margin: "0 0 12px", fontSize: 24 }}>Ativação da conta</h1>
        <p role="status" aria-live="polite" style={{ color: "#68737d", lineHeight: 1.6 }}>{message}</p>
      </section>
    </main>
  );
}

export default function AuthCallbackPage() {
  return <Suspense fallback={<main style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>Carregando...</main>}><AuthCallbackContent /></Suspense>;
}
