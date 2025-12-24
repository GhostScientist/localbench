import { v4 as uuidv4 } from 'uuid'
import { getDB } from './db'
import type { DeviceProfile } from '@/types/device'

export async function createDeviceProfile(
  input: Omit<DeviceProfile, 'device_profile_id' | 'created_at'>
): Promise<string> {
  const db = await getDB()

  const profile: DeviceProfile = {
    ...input,
    device_profile_id: uuidv4(),
    created_at: new Date().toISOString()
  }

  await db.add('device_profiles', profile)

  // Update app state to point to this as the active profile
  await db.put('app_state', {
    key: 'active_device_profile',
    value: profile.device_profile_id
  })

  return profile.device_profile_id
}

export async function getDeviceProfile(profileId: string): Promise<DeviceProfile | undefined> {
  const db = await getDB()
  return db.get('device_profiles', profileId)
}

export async function getLatestDeviceProfile(): Promise<DeviceProfile | undefined> {
  const db = await getDB()
  const all = await db.getAllFromIndex('device_profiles', 'by-created')

  if (all.length === 0) return undefined

  // Return the most recent
  return all[all.length - 1]
}

export async function getActiveDeviceProfile(): Promise<DeviceProfile | undefined> {
  const db = await getDB()
  const state = await db.get('app_state', 'active_device_profile')

  if (!state || typeof state.value !== 'string') {
    return getLatestDeviceProfile()
  }

  return getDeviceProfile(state.value)
}

export async function setActiveDeviceProfile(profileId: string): Promise<void> {
  const db = await getDB()
  await db.put('app_state', {
    key: 'active_device_profile',
    value: profileId
  })
}

export async function listDeviceProfiles(): Promise<DeviceProfile[]> {
  const db = await getDB()
  const all = await db.getAllFromIndex('device_profiles', 'by-created')
  return all.reverse() // Newest first
}

export async function deleteDeviceProfile(profileId: string): Promise<void> {
  const db = await getDB()
  await db.delete('device_profiles', profileId)
}
