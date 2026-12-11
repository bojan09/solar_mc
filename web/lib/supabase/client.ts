// Browser client (Client Components): Google sign-in redirect.
import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@/lib/database.types';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './env';

export const createClient = () => createBrowserClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
