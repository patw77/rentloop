import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const DEMO_HOURS = 3
const RATE_LIMIT_MAX = 3
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000

const admin: SupabaseClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

type AuthUser = { id: string; email?: string; created_at: string }

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    const { action } = await req.json()

    if (action === 'create') {

      const xff = req.headers.get('x-forwarded-for')
      const clientIp = xff ? xff.split(',')[0].trim() : null

      if (clientIp) {
        const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString()
        const { count } = await admin
          .from('profiles')
          .select('*', { count: 'exact', head: true })
          .eq('is_demo', true)
          .eq('demo_created_ip', clientIp)
          .gte('created_at', windowStart)

        if ((count ?? 0) >= RATE_LIMIT_MAX) {
          return json(
            { error: 'Too many demo accounts created recently. Please try again later.' },
            429,
          )
        }
      }

      await cleanupExpiredDemos()

      const uid = crypto.randomUUID()
      const email = `demo-${uid}@rentloop-demo.internal`
      const password = `D3mo${uid.replace(/-/g, '').slice(0, 14)}!`

      const { data: { user }, error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      })

      if (createError || !user) {
        return json({ error: createError?.message ?? 'Failed to create user' }, 500)
      }

      await admin.from('profiles').upsert(
        { user_id: user.id, is_demo: true, demo_created_ip: clientIp ?? null },
        { onConflict: 'user_id' },
      )

      await seedDemoData(user.id)

      return json({ email, password })
    }

    if (action === 'delete') {
      const authHeader = req.headers.get('Authorization')
      if (!authHeader) return json({ error: 'Unauthorized' }, 401)

      const callerClient = createClient(SUPABASE_URL, ANON_KEY, {
        global: { headers: { Authorization: authHeader } },
      })
      const { data: { user } } = await callerClient.auth.getUser()
      if (!user) return json({ error: 'Unauthorized' }, 401)

      if (!user.email?.endsWith('@rentloop-demo.internal')) {
        return json({ error: 'Not a demo account' }, 403)
      }

      await deleteDemoUser(user.id)
      return json({ ok: true })
    }

    if (action === 'cleanup') {
      const count = await cleanupExpiredDemos()
      return json({ deleted: count })
    }

    return json({ error: 'Unknown action' }, 400)
  } catch (err) {
    return json({ error: String(err) }, 500)
  }
})

async function getAllDemoUsers(): Promise<AuthUser[]> {
  const perPage = 1000
  const all: AuthUser[] = []
  let page = 1

  while (true) {
    const { data: { users }, error } = await admin.auth.admin.listUsers({ page, perPage })
    if (error || !users || users.length === 0) break
    all.push(
      ...users
        .filter((u: AuthUser) => u.email?.endsWith('@rentloop-demo.internal'))
        .map((u: AuthUser) => ({ id: u.id, email: u.email, created_at: u.created_at })),
    )
    if (users.length < perPage) break
    page++
  }

  return all
}

async function deleteDemoUser(userId: string) {
  const { data: props } = await admin.from('properties').select('id').eq('user_id', userId)
  const propIds = (props ?? []).map((p: { id: string }) => p.id)

  if (propIds.length > 0) {
    const { data: tents } = await admin.from('tenants').select('id').in('property_id', propIds)
    const tenantIds = (tents ?? []).map((t: { id: string }) => t.id)

    if (tenantIds.length > 0) {
      await Promise.all([
        admin.from('payment_allocations').delete().in('tenant_id', tenantIds),
        admin.from('payments').delete().in('tenant_id', tenantIds),
        admin.from('lease_renewals').delete().in('tenant_id', tenantIds),
        admin.from('tenant_notes').delete().in('tenant_id', tenantIds),
        admin.from('documents').delete().in('tenant_id', tenantIds),
      ])
      await admin.from('tenants').delete().in('property_id', propIds)
    }

    await Promise.all([
      admin.from('expenses').delete().in('property_id', propIds),
      admin.from('properties').delete().in('id', propIds),
    ])
  }

  await admin.from('profiles').delete().eq('user_id', userId)
  await admin.auth.admin.deleteUser(userId)
}

async function cleanupExpiredDemos(): Promise<number> {
  const cutoff = new Date(Date.now() - DEMO_HOURS * 60 * 60 * 1000)
  const demoUsers = await getAllDemoUsers()
  const expired = demoUsers.filter(u => new Date(u.created_at) < cutoff)
  await Promise.all(expired.map(u => deleteDemoUser(u.id)))
  return expired.length
}

async function seedDemoData(userId: string) {
  const { data: props, error: propErr } = await admin.from('properties').insert([
    {
      user_id: userId,
      address: '128 Acacia Compound, Barangay Poblacion',
      type: 'House',
      notes: 'Two-room house. Tenants share the laundry area.',
      late_fee_enabled: false, late_fee_type: 'fixed', late_fee_amount: 0, late_fee_grace_days: 0,
    },
    {
      user_id: userId,
      address: '45 Magsaysay Avenue, Iloilo City',
      type: 'Apartment',
      notes: null,
      late_fee_enabled: true, late_fee_type: 'fixed', late_fee_amount: 500, late_fee_grace_days: 5,
    },
    {
      user_id: userId,
      address: 'Unit 12B, Sunrise Condominium, Alabang',
      type: 'Condo',
      notes: null,
      late_fee_enabled: false, late_fee_type: 'fixed', late_fee_amount: 0, late_fee_grace_days: 0,
    },
    {
      user_id: userId,
      address: '7 Rizal Street, Roxas City',
      type: 'Room for rent',
      notes: null,
      late_fee_enabled: false, late_fee_type: 'fixed', late_fee_amount: 0, late_fee_grace_days: 0,
    },
  ]).select()

  if (propErr || !props || props.length < 4) {
    throw new Error(`Property insert failed: ${propErr?.message}`)
  }
  const [p1, p2, p3, p4] = props

  const { data: tents, error: tentErr } = await admin.from('tenants').insert([
    {
      property_id: p1.id, name: 'Maria Santos', phone: '0917-123-4567',
      email: 'maria.santos@email.com', id_type: 'PhilSys',
      move_in: '2026-01-01', lease_start: '2026-01-01', lease_end: '2026-12-31',
      deposit_amount: 8000, deposit_date: '2026-01-01', rent: 8000, due_day: 5, unit_label: 'Unit A',
    },
    {
      property_id: p1.id, name: 'Kevin Reyes', phone: '0928-987-6543',
      email: null, id_type: 'Passport',
      move_in: '2026-01-01', lease_start: '2026-01-01', lease_end: '2026-12-31',
      deposit_amount: 6500, deposit_date: '2026-01-01', rent: 6500, due_day: 10, unit_label: 'Unit B',
    },
    {
      property_id: p2.id, name: 'Jun dela Cruz', phone: '0935-555-1234',
      email: 'jun.delacruz@email.com', id_type: "Driver's License",
      move_in: '2026-01-01', lease_start: '2026-01-01', lease_end: '2026-12-31',
      deposit_amount: 24000, deposit_date: '2026-01-01', rent: 12000, due_day: 1, unit_label: null,
    },
    {
      property_id: p3.id, name: 'Anna Villanueva', phone: '0945-888-9012',
      email: 'anna.v@email.com', id_type: 'PhilSys',
      move_in: '2026-01-01', lease_start: '2026-01-01', lease_end: '2026-12-31',
      deposit_amount: 9500, deposit_date: '2026-01-01', rent: 9500, due_day: 15, unit_label: null,
    },
    {
      property_id: p4.id, name: 'Ben Madriaga', phone: '0955-321-9876',
      email: null, id_type: 'PhilSys',
      move_in: '2026-01-01', lease_start: '2026-01-01', lease_end: '2026-12-31',
      deposit_amount: 4500, deposit_date: '2026-01-01', rent: 4500, due_day: 8, unit_label: null,
    },
  ]).select()

  if (tentErr || !tents || tents.length < 5) {
    throw new Error(`Tenant insert failed: ${tentErr?.message}`)
  }
  const [maria, kevin, jun, anna, ben] = tents

  const pay = async (
    tenantId: string,
    date: string,
    total: number,
    allocs: Array<{ year: number; month: number; amount: number }>,
  ) => {
    const { data: pmt } = await admin.from('payments').insert([{
      tenant_id: tenantId, date_received: date, total_amount: total,
    }]).select().single()
    if (!pmt) return
    await admin.from('payment_allocations').insert(
      allocs.map(a => ({
        payment_id: pmt.id, tenant_id: tenantId,
        year: a.year, month: a.month, amount_allocated: a.amount,
      })),
    )
  }

  await Promise.all([
    pay(maria.id, '2026-01-04', 8000, [{ year: 2026, month: 1, amount: 8000 }]),
    pay(maria.id, '2026-02-06', 8000, [{ year: 2026, month: 2, amount: 8000 }]),
    pay(maria.id, '2026-03-03', 8000, [{ year: 2026, month: 3, amount: 8000 }]),
    pay(maria.id, '2026-04-05', 8000, [{ year: 2026, month: 4, amount: 8000 }]),
    pay(maria.id, '2026-05-04', 8000, [{ year: 2026, month: 5, amount: 8000 }]),

    pay(kevin.id, '2026-01-09', 6500,  [{ year: 2026, month: 1, amount: 6500 }]),
    pay(kevin.id, '2026-02-07', 19500, [
      { year: 2026, month: 2, amount: 6500 },
      { year: 2026, month: 3, amount: 6500 },
      { year: 2026, month: 4, amount: 6500 },
    ]),
    pay(kevin.id, '2026-05-13', 4000,  [{ year: 2026, month: 5, amount: 4000 }]),

    pay(jun.id, '2026-01-02', 12000, [{ year: 2026, month: 1, amount: 12000 }]),
    pay(jun.id, '2026-02-03', 12000, [{ year: 2026, month: 2, amount: 12000 }]),
    pay(jun.id, '2026-03-01', 12000, [{ year: 2026, month: 3, amount: 12000 }]),
    pay(jun.id, '2026-04-02', 12000, [{ year: 2026, month: 4, amount: 12000 }]),
    pay(jun.id, '2026-05-10', 6000,  [{ year: 2026, month: 5, amount: 6000 }]),

    pay(anna.id, '2026-01-14', 9500, [{ year: 2026, month: 1, amount: 9500 }]),
    pay(anna.id, '2026-02-13', 9500, [{ year: 2026, month: 2, amount: 9500 }]),
    pay(anna.id, '2026-03-14', 9500, [{ year: 2026, month: 3, amount: 9500 }]),
    pay(anna.id, '2026-04-15', 9500, [{ year: 2026, month: 4, amount: 9500 }]),
    pay(anna.id, '2026-05-13', 9500, [{ year: 2026, month: 5, amount: 9500 }]),
    pay(anna.id, '2026-06-14', 9500, [{ year: 2026, month: 6, amount: 9500 }]),

    pay(ben.id, '2026-01-07', 4500, [{ year: 2026, month: 1, amount: 4500 }]),
    pay(ben.id, '2026-02-09', 4500, [{ year: 2026, month: 2, amount: 4500 }]),
    pay(ben.id, '2026-03-08', 4500, [{ year: 2026, month: 3, amount: 4500 }]),
    pay(ben.id, '2026-04-07', 4500, [{ year: 2026, month: 4, amount: 4500 }]),
    pay(ben.id, '2026-05-06', 4500, [{ year: 2026, month: 5, amount: 4500 }]),
  ])

  await admin.from('expenses').insert([
    { property_id: p1.id, date: '2026-01-20', category: 'Repairs',     amount: 5000, note: 'Exterior repainting' },
    { property_id: p1.id, date: '2026-03-15', category: 'Maintenance', amount: 2500, note: 'Plumbing repair — kitchen sink' },
    { property_id: p2.id, date: '2026-02-10', category: 'Repairs',     amount: 8000, note: 'Window frame replacement' },
    { property_id: p2.id, date: '2026-05-05', category: 'Maintenance', amount: 2000, note: 'Quarterly pest control' },
    { property_id: p3.id, date: '2026-04-22', category: 'Maintenance', amount: 1500, note: 'Unit deep cleaning' },
    { property_id: p4.id, date: '2026-05-18', category: 'Repairs',     amount:  800, note: 'Door lock replacement' },
  ])
}
