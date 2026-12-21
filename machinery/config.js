/* 数据库连接设置。
   两项都留空 = 演示模式（数据只存在本机，方便先试用）。
   注册 Supabase 后，把 Project Settings → API 里的 Project URL 和 anon public key 填进来，保存并推送到 GitHub。
   anon key 本来就是公开在网页里用的，安全靠数据库里的权限规则（schema.sql）。 */
window.CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: ''
};
