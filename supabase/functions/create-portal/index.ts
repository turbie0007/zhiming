import { cors, json, requireUser, serviceClient, stripeClient } from '../_shared/util.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const user = await requireUser(req);
  if (!user) return json({ error: 'unauthorized' }, 401);

  const siteUrl = (Deno.env.get('SITE_URL') || '').replace(/\/+$/, '');
  const { data: membership } = await serviceClient()
    .from('memberships')
    .select('stripe_customer_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!membership?.stripe_customer_id) return json({ error: 'no billing customer' }, 400);

  const session = await stripeClient().billingPortal.sessions.create({
    customer: membership.stripe_customer_id,
    return_url: `${siteUrl}/#/records`,
    // 入口頁面的語系獨立於 Checkout，不帶就跟著瀏覽器走；只有 locale 這個參數被接受，
    // language／default_language 會回 parameter_unknown。
    locale: 'zh-TW',
  });

  return json({ url: session.url });
});