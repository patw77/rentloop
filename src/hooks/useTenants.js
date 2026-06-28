import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../components/Toast'
import { useAuth } from '../context/AuthContext'
import { extractStoragePath, signStorageUrl } from '../lib/storage'

export function useTenants() {
  const toast = useToast()
  const { user } = useAuth()
  const [tenants, setTenants] = useState([])
  const [properties, setProperties] = useState([])
  const [documents, setDocuments] = useState([])
  const [renewals, setRenewals] = useState([])
  const [tenantNotes, setTenantNotes] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => { fetchAll() }, [])

  async function fetchAll() {
    setLoading(true)
    const [{ data: allTenants }, { data: p }] = await Promise.all([
      supabase.from('tenants').select('*, properties(address)').order('created_at', { ascending: false }),
      supabase.from('properties').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
    ])
    const propIds = new Set((p || []).map(x => x.id))
    const filtered = (allTenants || []).filter(t => propIds.has(t.property_id))

    const withUrls = await Promise.all(filtered.map(async t => {
      if (!t.id_proof_url) return t
      const signed = await signStorageUrl('id-proofs', t.id_proof_url)
      return { ...t, id_proof_url: signed || t.id_proof_url }
    }))

    setTenants(withUrls)
    setProperties(p || [])
    setLoading(false)
  }

  async function fetchDocs(tenantId) {
    const { data } = await supabase.from('documents').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false })
    const docs = data || []

    const withUrls = await Promise.all(docs.map(async doc => {
      if (!doc.file_url) return doc
      const signed = await signStorageUrl('documents', doc.file_url)
      return { ...doc, file_url: signed || doc.file_url }
    }))

    setDocuments(withUrls)
  }

  async function fetchRenewals(tenantId) {
    const { data } = await supabase.from('lease_renewals').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false })
    setRenewals(data || [])
  }

  async function addTenant({ form, idFile, docFile, docName, docType }) {
    if (!form.name || !form.phone) {
      toast('Name and phone are required.', 'error')
      return false
    }
    setSaving(true)

    const { data: newTenant, error } = await supabase.from('tenants').insert([{
      name: form.name, phone: form.phone, email: form.email,
      property_id: form.property_id || null, id_type: form.id_type,
      move_in: form.move_in || null, lease_start: form.lease_start || null,
      lease_end: form.lease_end || null,
      deposit_amount: form.deposit_amount ? Number(form.deposit_amount) : null,
      deposit_date: form.deposit_date || null,
      rent: form.rent ? Number(form.rent) : null,
      due_day: form.due_day ? Number(form.due_day) : null,
      unit_label: form.unit_label || null,
    }]).select().single()

    if (error) {
      toast('Error saving tenant: ' + error.message, 'error')
      setSaving(false)
      return false
    }

    if (idFile && newTenant) await doUploadId(newTenant.id, idFile, true)
    if (docFile && docName && newTenant) await doUploadDoc(newTenant.id, docFile, docName, docType, true)

    setSaving(false)
    toast('Tenant added.')
    fetchAll()
    return true
  }

  async function saveTenant({ selected, form }) {
    if (!form.name || !form.phone) {
      toast('Name and phone are required.', 'error')
      return false
    }
    setSaving(true)
    const { error } = await supabase.from('tenants').update({
      name: form.name, phone: form.phone, email: form.email,
      property_id: form.property_id || null, id_type: form.id_type,
      move_in: form.move_in || null, lease_start: form.lease_start || null,
      lease_end: form.lease_end || null,
      deposit_amount: form.deposit_amount ? Number(form.deposit_amount) : null,
      deposit_date: form.deposit_date || null,
      rent: form.rent ? Number(form.rent) : null,
      due_day: form.due_day ? Number(form.due_day) : null,
      unit_label: form.unit_label || null,
    }).eq('id', selected.id)
    setSaving(false)
    if (error) {
      toast('Error saving changes: ' + error.message, 'error')
      return false
    }
    toast('Tenant updated.')
    fetchAll()
    return true
  }

  async function deleteTenant(selected) {
    const { error } = await supabase.from('tenants').delete().eq('id', selected.id)
    if (error) { toast('Error deleting tenant: ' + error.message, 'error'); return false }
    toast('Tenant removed.')
    fetchAll()
    return true
  }

  async function doUploadId(tenantId, idFile, silent) {
    if (!idFile) return
    setUploading(true)
    const ext = idFile.name.split('.').pop()
    const path = `${tenantId}/id-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('id-proofs').upload(path, idFile)
    if (!error) {
      await supabase.from('tenants').update({ id_proof_url: path, id_proof_name: idFile.name }).eq('id', tenantId)
      if (!silent) toast('ID proof uploaded.')
      await fetchAll()
    } else if (!silent) {
      toast('Upload failed: ' + error.message, 'error')
    }
    setUploading(false)
  }

  async function doUploadDoc(tenantId, docFile, docName, docType, silent) {
    if (!docFile || !docName.trim()) return
    setUploading(true)
    const ext = docFile.name.split('.').pop()
    const path = `${tenantId}/doc-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('documents').upload(path, docFile)
    if (!error) {
      await supabase.from('documents').insert([{
        tenant_id: tenantId, name: docName, type: docType, file_url: path, category: docType
      }])
      if (!silent) toast('Document uploaded.')
      await fetchDocs(tenantId)
    } else if (!silent) {
      toast('Upload failed: ' + error.message, 'error')
    }
    setUploading(false)
  }

  async function deleteDoc(docId, fileUrl, tenantId) {
    const path = extractStoragePath('documents', fileUrl)
    if (path) await supabase.storage.from('documents').remove([path])
    await supabase.from('documents').delete().eq('id', docId)
    toast('Document removed.')
    await fetchDocs(tenantId)
  }

  async function deleteIdProof(tenantId, fileUrl) {
    const path = extractStoragePath('id-proofs', fileUrl)
    if (path) await supabase.storage.from('id-proofs').remove([path])
    await supabase.from('tenants').update({ id_proof_url: null, id_proof_name: null }).eq('id', tenantId)
    toast('ID proof removed.')
    await fetchAll()
  }

  async function returnDeposit(tenantId, returnForm) {
    if (!returnForm.deposit_return_date) {
      toast('Return date is required.', 'error')
      return false
    }
    setSaving(true)
    const { error } = await supabase.from('tenants').update({
      deposit_returned: true,
      deposit_return_date: returnForm.deposit_return_date,
      deposit_deduction_amount: returnForm.deposit_deduction_amount ? Number(returnForm.deposit_deduction_amount) : null,
      deposit_deduction_note: returnForm.deposit_deduction_note || null,
    }).eq('id', tenantId)
    setSaving(false)
    if (error) { toast('Error returning deposit: ' + error.message, 'error'); return false }
    toast('Deposit marked as returned.')
    await fetchAll()
    return true
  }

  async function saveRenewal({ selected, renewForm }) {
    if (!renewForm.new_start || !renewForm.new_end) {
      toast('New lease start and end dates are required.', 'error')
      return false
    }
    setSaving(true)

    const prevRent = selected.rent != null ? Number(selected.rent) : null

    const { error: renewError } = await supabase.from('lease_renewals').insert([{
      tenant_id: selected.id,
      prev_start: selected.lease_start,
      prev_end: selected.lease_end,
      new_start: renewForm.new_start,
      new_end: renewForm.new_end,
      new_rent: renewForm.new_rent || null,
      prev_rent: prevRent,
      note: renewForm.note || null
    }])

    if (renewError) {
      toast('Error saving renewal: ' + renewError.message, 'error')
      setSaving(false)
      return false
    }

    await supabase.from('tenants').update({
      lease_start: renewForm.new_start,
      lease_end: renewForm.new_end
    }).eq('id', selected.id)

    if (renewForm.new_rent) {
      await supabase.from('tenants').update({ rent: Number(renewForm.new_rent) }).eq('id', selected.id)
    }

    setSaving(false)
    toast('Lease renewed.')
    await fetchAll()
    return true
  }

  async function getTenantCounts(tenantId) {
    const [{ count: paymentCount }, { count: docCount }] = await Promise.all([
      supabase.from('payments').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
      supabase.from('documents').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
    ])
    return { paymentCount: paymentCount || 0, docCount: docCount || 0 }
  }

  async function archiveTenant(tenantId, moveOutDate, moveOutNote) {
    if (!moveOutDate) { toast('Move-out date is required.', 'error'); return false }
    setSaving(true)
    const { error } = await supabase.from('tenants').update({
      is_archived: true,
      move_out_date: moveOutDate,
      move_out_note: moveOutNote || null,
    }).eq('id', tenantId)
    setSaving(false)
    if (error) { toast('Error archiving tenant: ' + error.message, 'error'); return false }
    toast('Tenant archived.')
    await fetchAll()
    return true
  }

  async function reactivateTenant(tenantId) {
    setSaving(true)
    const { error } = await supabase.from('tenants').update({
      is_archived: false,
      move_out_date: null,
      move_out_note: null,
    }).eq('id', tenantId)
    setSaving(false)
    if (error) { toast('Error reactivating tenant: ' + error.message, 'error'); return false }
    toast('Tenant reactivated.')
    await fetchAll()
    return true
  }

  async function fetchTenantNotes(tenantId) {
    const { data } = await supabase.from('tenant_notes').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false })
    setTenantNotes(data || [])
  }

  async function addTenantNote(tenantId, content) {
    if (!content.trim()) { toast('Note cannot be empty.', 'error'); return false }
    const { error } = await supabase.from('tenant_notes').insert([{ tenant_id: tenantId, content: content.trim() }])
    if (error) { toast('Error adding note: ' + error.message, 'error'); return false }
    toast('Note added.')
    await fetchTenantNotes(tenantId)
    return true
  }

  async function deleteTenantNote(noteId, tenantId) {
    const { error } = await supabase.from('tenant_notes').delete().eq('id', noteId)
    if (error) { toast('Error deleting note: ' + error.message, 'error'); return false }
    toast('Note removed.')
    await fetchTenantNotes(tenantId)
    return true
  }

  return {
    tenants, properties, documents, renewals, tenantNotes,
    loading, saving, uploading,
    fetchDocs, fetchRenewals, fetchTenantNotes,
    addTenant, saveTenant, deleteTenant, returnDeposit,
    doUploadId, doUploadDoc, deleteDoc, deleteIdProof,
    saveRenewal, getTenantCounts,
    archiveTenant, reactivateTenant,
    addTenantNote, deleteTenantNote,
  }
}
