import { Redirect } from 'expo-router'
import { useAuth } from '@/auth/AuthContext'

export default function Index() {
  const { status } = useAuth()
  if (status === 'loading') return null
  return (
    <Redirect
      href={status === 'authenticated' ? ('/(tabs)' as any) : ('/login' as any)}
    />
  )
}
