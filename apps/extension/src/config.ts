declare const __VINXA_WEB_ORIGIN__: string;
declare const __VINXA_API_BASE__: string;
declare const __VINXA_SUPABASE_URL__: string;
declare const __VINXA_SUPABASE_ANON_KEY__: string;

export interface RuntimeBuildConfig {
  webOrigin: string;
  apiBase: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export function getBuildConfig(): RuntimeBuildConfig {
  return {
    webOrigin: typeof __VINXA_WEB_ORIGIN__ !== 'undefined' ? __VINXA_WEB_ORIGIN__ : 'http://localhost:3000',
    apiBase: typeof __VINXA_API_BASE__ !== 'undefined' ? __VINXA_API_BASE__ : 'http://localhost:3000',
    supabaseUrl: typeof __VINXA_SUPABASE_URL__ !== 'undefined' ? __VINXA_SUPABASE_URL__ : '',
    supabaseAnonKey: typeof __VINXA_SUPABASE_ANON_KEY__ !== 'undefined' ? __VINXA_SUPABASE_ANON_KEY__ : '',
  };
}
