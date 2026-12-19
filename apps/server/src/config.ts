import { fileURLToPath } from 'node:url';

export const config = {
  port: Number(process.env.PORT ?? 2567),
  store: (process.env.STORE ?? 'file') as 'file' | 'supabase',
  dataDir: process.env.DATA_DIR ?? fileURLToPath(new URL('../data', import.meta.url)),
  jwtSecret: process.env.JWT_SECRET ?? 'dev-only-secret-change-me-in-production-please',
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  // aceita a URL com ou sem /rest/v1 ou barra final (o painel do Supabase às vezes mostra assim)
  supabaseUrl: (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '').replace(/\/(rest|auth)\/v1$/, ''),
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? '',
  tokenTtl: '12h',
  isProd: process.env.NODE_ENV === 'production',
};

if (config.isProd && config.store === 'file') {
  console.warn('[gbj] ATENÇÃO: STORE=file em produção. Use STORE=supabase.');
}
if (config.isProd && config.jwtSecret.startsWith('dev-only')) {
  throw new Error('Defina JWT_SECRET em produção');
}
