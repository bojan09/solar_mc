// Server client (Server Components, Server Actions, Route Handlers). Cookie writes from Server Components are ignored;
// the proxy refreshes the session and writes cookies on every request.
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '@/lib/database.types';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './env';

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy handles cookie writes.
        }
      },
    },
  });
}

// The signed-in user's id and email, verified from the JWT (getClaims), or null.
export async function currentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims;
  return c ? { id: String(c.sub), email: typeof c.email === 'string' ? c.email : '' } : null;
}
