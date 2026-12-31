// 雲端會員設定（public-safe：Supabase URL 與 publishable key 本就公開，靠 RLS 保護資料）。
// publishable key（sb_publishable_...）取代舊 anon key，直接放 apikey header 即可。
// 建立 Supabase project 後填入 url 與 anonKey；留空時雲端模組整體停用（本機功能不受影響）。
// Supabase secret key（sb_secret_...）／service_role／Stripe secret／webhook secret 絕不放這裡，只放 Supabase edge function secrets。
export const CLOUD_CONFIG = {
  supabaseUrl: 'https://bvelhyicppvpnohjcyix.supabase.co',
  supabaseAnonKey: 'sb_publishable_jV5jy_KDXTmbc1jotxHULw_IZOPb_BE',
};