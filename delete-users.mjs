import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  'https://utemrcexftoxunspmimx.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const ADMIN_ID = '96a98678-7194-41b8-9731-f64290c84b3c';

async function run() {
  const { data: { users } } = await supabase.auth.admin.listUsers();

  for (const u of users) {
    if (u.id === ADMIN_ID) continue;
    const { error } = await supabase.auth.admin.deleteUser(u.id);
    console.log(u.email, error ? `ERRO: ${error.message}` : 'deletado');
  }
}

run();