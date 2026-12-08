import { Redirect } from 'expo-router';

import { useAuth } from '@/context/auth-context';

// Entry point: send each user to the area for their role.
export default function Index() {
  const { session } = useAuth();
  if (!session) return <Redirect href="/welcome" />;
  return <Redirect href={session.role === 'admin' ? '/admin' : '/employee'} />;
}
