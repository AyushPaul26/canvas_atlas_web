// The same image can serve the public visitor classroom or an approved hosted integration.
// Only an explicit host setting can switch the service. Never expose the loopback launcher.
const mode = process.env.ATLAS_WEB_MODE || 'demo';
if (mode === 'demo') {
  await import('./demo-server.ts');
} else if (mode === 'connected') {
  const env = process.env;
  env.ATLAS_ORIGIN ||= env.RENDER_EXTERNAL_URL;
  if (!env.ATLAS_ORIGIN?.startsWith('https://') || !env.DATABASE_URL || !env.ATLAS_ENCRYPTION_KEY || !env.OPENAI_CLIENT_ID)
    throw Error('Connected mode requires an HTTPS origin, account database, encryption key and registered OpenAI client.');
  env.HOST = '0.0.0.0';
  env.PORT ||= '8080';
  env.ATLAS_SITE_DIR ||= 'apps/api/site-demo';
  await import('./server.ts');
} else {
  throw Error('ATLAS_WEB_MODE must be demo or connected.');
}
export {};
