import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "https://xmwkakimyifmspzoziji.supabase.co";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

type AsaasWebhook = {
  event?: string;
  payment?: {
    id?: string;
    externalReference?: string;
    subscription?: string;
    status?: string;
  };
};

function jsonError(message: string, status = 400) {
  return NextResponse.json({ received: false, error: message }, { status });
}

export async function POST(request: NextRequest) {
  const secret = process.env.ASAAS_WEBHOOK_TOKEN;
  const suppliedSecret = request.headers.get("asaas-access-token");
  if (!secret || !suppliedSecret || suppliedSecret !== secret) {
    return jsonError("Webhook Asaas não autenticado.", 401);
  }
  if (!url || !anonKey || !serviceKey) {
    console.error("[asaas-webhook] Supabase server configuration missing");
    return jsonError("Configuração do servidor incompleta.", 500);
  }

  let payload: AsaasWebhook;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Payload JSON inválido.");
  }

  // Only confirmed/received payment events activate a paid tenant.
  const acceptedEvents = new Set(["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"]);
  if (!payload.event || !acceptedEvents.has(payload.event)) {
    return NextResponse.json({ received: true, ignored: true, event: payload.event ?? null });
  }

  const companyId = String(payload.payment?.externalReference || "").trim();
  if (!companyId) return jsonError("externalReference do pagamento não contém o companyId.");

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: company, error: companyLookupError } = await admin.from("crm_companies")
    .select("id,name,contact_name,contact_email,status").eq("id", companyId).maybeSingle();
  if (companyLookupError) {
    console.error("[asaas-webhook] company lookup failed", companyLookupError.message);
    return jsonError("Falha ao consultar empresa.", 500);
  }
  if (!company) return jsonError("Empresa associada ao pagamento não encontrada.", 404);

  const { data: subscription, error: subscriptionLookupError } = await admin.from("crm_subscriptions")
    .select("id,status").eq("company_id", companyId).maybeSingle();
  if (subscriptionLookupError || !subscription) {
    console.error("[asaas-webhook] subscription lookup failed", subscriptionLookupError?.message);
    return jsonError("Assinatura da empresa não encontrada.", 404);
  }

  const email = String(company.contact_email || "").trim().toLowerCase();
  const contactName = String(company.contact_name || company.name || "").trim();
  if (!email || !contactName) return jsonError("Empresa sem e-mail ou responsável de contato.", 422);

  // Idempotently locate the existing Auth identity by email.
  let authUser: { id: string; email?: string; user_metadata?: Record<string, unknown> } | undefined;
  for (let page = 1; page <= 10 && !authUser; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      console.error("[asaas-webhook] Auth user lookup failed", error.message);
      return jsonError("Não foi possível consultar o usuário de acesso.", 500);
    }
    authUser = data.users.find(u => String(u.email || "").trim().toLowerCase() === email);
    if (data.users.length < 1000) break;
  }

  let userId = authUser?.id;
  let createdUser = false;
  if (authUser) {
    const { data: existingMemberships, error: membershipsLookupError } = await admin.from("crm_memberships")
      .select("company_id").eq("user_id", authUser.id);
    if (membershipsLookupError) return jsonError("Falha ao validar vínculo existente.", 500);
    if ((existingMemberships || []).some(m => m.company_id !== companyId)) {
      return jsonError("O e-mail de acesso já está vinculado a outra empresa.", 409);
    }
    const { error: metadataError } = await admin.auth.admin.updateUserById(authUser.id, {
      user_metadata: { ...(authUser.user_metadata || {}), company_id: companyId, company_name: company.name },
    });
    if (metadataError) return jsonError("Não foi possível sincronizar os dados do usuário.", 500);
  } else {
    // Temporary password follows the current admin provisioning convention.
    const firstName = contactName.split(/\\s+/)[0].normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!firstName) return jsonError("Nome do responsável inválido para provisionamento.", 422);
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password: firstName + "admin",
      email_confirm: true,
      user_metadata: { company_id: companyId, company_name: company.name },
    });
    if (createError || !created.user) {
      console.error("[asaas-webhook] Auth creation failed", createError?.message);
      return jsonError("Não foi possível criar o usuário após confirmação do pagamento.", 500);
    }
    userId = created.user.id;
    createdUser = true;
  }

  if (!userId) return jsonError("Identidade Auth não retornada.", 500);

  const { error: profileError } = await admin.from("profiles").upsert({
    id: userId, full_name: contactName, role: "owner",
  }, { onConflict: "id" });
  if (profileError) {
    if (createdUser) await admin.auth.admin.deleteUser(userId);
    return jsonError("Falha ao criar perfil do proprietário.", 500);
  }

  const { data: membership, error: membershipLookupError } = await admin.from("crm_memberships")
    .select("id,role").eq("company_id", companyId).eq("user_id", userId).maybeSingle();
  if (membershipLookupError) return jsonError("Falha ao verificar vínculo do proprietário.", 500);
  if (!membership) {
    const { error: membershipInsertError } = await admin.from("crm_memberships")
      .insert({ company_id: companyId, user_id: userId, role: "owner" });
    if (membershipInsertError) return jsonError("Falha ao vincular proprietário à empresa.", 500);
  } else if (membership.role !== "owner") {
    const { error: membershipRoleError } = await admin.from("crm_memberships")
      .update({ role: "owner" }).eq("id", membership.id);
    if (membershipRoleError) return jsonError("Falha ao ajustar papel de proprietário.", 500);
  }

  const { data: catalog, error: catalogError } = await admin.from("permissions").select("key");
  if (catalogError || !catalog?.length) return jsonError("Catálogo de permissões indisponível.", 500);
  const permissionKeys = [...new Set(catalog.map(p => p.key).filter((key): key is string => Boolean(key)))];
  const { data: existingPermissions, error: permissionsLookupError } = await admin.from("user_permissions")
    .select("permission_key").eq("user_id", String(userId));
  if (permissionsLookupError) return jsonError("Falha ao consultar permissões existentes.", 500);
  const existingKeys = new Set((existingPermissions || []).map(p => p.permission_key));
  const missing = permissionKeys.filter(key => !existingKeys.has(key))
    .map(permission_key => ({ user_id: String(userId), permission_key, allowed: true }));
  const { error: enableError } = await admin.from("user_permissions").update({ allowed: true })
    .eq("user_id", String(userId)).in("permission_key", permissionKeys);
  if (enableError) return jsonError("Falha ao habilitar permissões do proprietário.", 500);
  if (missing.length) {
    const { error: insertError } = await admin.from("user_permissions").insert(missing);
    if (insertError) return jsonError("Falha ao inserir permissões padrão.", 500);
  }

  // Activate only after owner identity, membership and full permissions succeeded.
  const now = new Date().toISOString();
  const { error: subscriptionActivateError } = await admin.from("crm_subscriptions")
    .update({ status: "active" }).eq("id", subscription.id);
  if (subscriptionActivateError) return jsonError("Provisionado, mas não foi possível ativar assinatura.", 500);
  const { error: companyActivateError } = await admin.from("crm_companies")
    .update({ status: "active" }).eq("id", companyId);
  if (companyActivateError) return jsonError("Assinatura ativa, mas empresa não foi ativada.", 500);

  return NextResponse.json({
    received: true, activated: true, companyId, userId,
    permissionsEnabled: permissionKeys.length,
    event: payload.event,
    paymentId: payload.payment?.id ?? null,
    activatedAt: now,
  });
}
