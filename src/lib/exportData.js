import { supabase } from './supabase'

export async function exportAllData(userId) {
  const { data: properties } = await supabase
    .from('properties')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })

  const propIds = (properties || []).map(p => p.id)

  if (propIds.length === 0) {
    return bundle({ properties: [], tenants: [], payments: [], payment_allocations: [], expenses: [], lease_renewals: [], tenant_notes: [], documents: [] })
  }

  const { data: tenants } = await supabase
    .from('tenants')
    .select('*')
    .in('property_id', propIds)
    .order('created_at', { ascending: true })

  const tenantIds = (tenants || []).map(t => t.id)

  const parallelQueries = tenantIds.length > 0
    ? [
        supabase.from('payments').select('*').in('tenant_id', tenantIds).order('date_received', { ascending: true }),
        supabase.from('payment_allocations').select('*').in('tenant_id', tenantIds).order('year,month', { ascending: true }),
        supabase.from('expenses').select('*').in('property_id', propIds).order('date', { ascending: true }),
        supabase.from('lease_renewals').select('*').in('tenant_id', tenantIds).order('new_start', { ascending: true }),
        supabase.from('tenant_notes').select('*').in('tenant_id', tenantIds).order('created_at', { ascending: true }),
        supabase.from('documents').select('id, tenant_id, name, type, category, file_url, created_at').in('tenant_id', tenantIds).order('created_at', { ascending: true }),
      ]
    : [
        Promise.resolve({ data: [] }),
        Promise.resolve({ data: [] }),
        supabase.from('expenses').select('*').in('property_id', propIds).order('date', { ascending: true }),
        Promise.resolve({ data: [] }),
        Promise.resolve({ data: [] }),
        Promise.resolve({ data: [] }),
      ]

  const [
    { data: payments },
    { data: paymentAllocations },
    { data: expenses },
    { data: leaseRenewals },
    { data: tenantNotes },
    { data: documents },
  ] = await Promise.all(parallelQueries)

  return bundle({
    properties: properties || [],
    tenants: tenants || [],
    payments: payments || [],
    payment_allocations: paymentAllocations || [],
    expenses: expenses || [],
    lease_renewals: leaseRenewals || [],
    tenant_notes: tenantNotes || [],
    documents: documents || [],
  })
}

function bundle(tables) {
  return { exported_at: new Date().toISOString(), ...tables }
}
