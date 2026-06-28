import { supabase } from './supabase'

export function extractStoragePath(bucket, value) {
  if (!value) return null
  if (!value.startsWith('http')) return value

  const publicMarker = `/storage/v1/object/public/${bucket}/`
  if (value.includes(publicMarker)) return value.split(publicMarker)[1]

  const signedMarker = `/storage/v1/object/sign/${bucket}/`
  if (value.includes(signedMarker)) return value.split(signedMarker)[1].split('?')[0]

  return null
}

export async function signStorageUrl(bucket, pathOrUrl, expiresIn = 21600) {
  const path = extractStoragePath(bucket, pathOrUrl)
  if (!path) return null
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn)
  return error ? null : data.signedUrl
}
