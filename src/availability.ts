// PlanIT by Harsh Khatri (@Harsh02709)
// A static preview must work without an account or project credentials.
export const liveEnabled =
  (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true') ||
  !!(
    import.meta.env.VITE_FIREBASE_API_KEY &&
    import.meta.env.VITE_FIREBASE_PROJECT_ID &&
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN &&
    import.meta.env.VITE_FIREBASE_APP_ID
  )
