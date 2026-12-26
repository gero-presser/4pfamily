import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabaseConfigured = Boolean(url && publishableKey)
export const supabase = supabaseConfigured ? createClient(url, publishableKey) : null

const recoveryListeners = new Set<(detected: boolean) => void>()
let passwordRecoveryDetected = false

if (supabase) {
  supabase.auth.onAuthStateChange((event) => {
    if (event !== 'PASSWORD_RECOVERY') return
    passwordRecoveryDetected = true
    recoveryListeners.forEach((listener) => listener(true))
  })
}

export function subscribePasswordRecovery(listener: (detected: boolean) => void) {
  recoveryListeners.add(listener)
  if (passwordRecoveryDetected) listener(true)
  return () => recoveryListeners.delete(listener)
}

export function consumePasswordRecoveryDetection() {
  return passwordRecoveryDetected
}

export function clearPasswordRecoveryDetection() {
  passwordRecoveryDetected = false
  recoveryListeners.forEach((listener) => listener(false))
}
