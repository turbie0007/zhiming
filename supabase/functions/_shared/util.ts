import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@14';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, stripe-signature',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

// 新專案用 publishable／secret key，注入的是 SUPABASE_SECRET_KEYS（JSON 字典）而非舊
// SUPABASE_SERVICE_ROLE_KEY；後者僅存在於 legacy key 專案。兩者都讀，優先新格式。
function adminKey(): string {
  const dict = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (dict) {
    try {
      const keys = JSON.parse(dict) as Record<string, string>;
      if (keys.default) return keys.default;
      // 只有一把時可直接用；多把則必須有 default，否則寧可失敗也不可憑字典順序選到錯的那把。
      const values = Object.values(keys).filter(Boolean);
      if (values.length === 1) return values[0];
      return '';
    } catch {
      return '';
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}

export function serviceClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    adminKey(),
    { auth: { persistSession: false } },
  );
}

export function stripeClient(): Stripe {
  // 不指定 apiVersion，跟帳號預設版（2026-12-16.endive）走，與 webhook destination 同版。
  // 舊版標頭其實也收得到（實測 2024-06-20 回 200），所以這裡不是繞過限制，只是避免兩處版本不一致。
  return new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
    httpClient: Stripe.createFetchHttpClient(),
  });
}

export async function requireUser(req: Request) {
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const { data, error } = await serviceClient().auth.getUser(jwt);
  if (error || !data.user) return null;
  return data.user;
}