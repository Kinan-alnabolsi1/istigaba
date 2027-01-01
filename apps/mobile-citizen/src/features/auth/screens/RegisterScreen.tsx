import { useRouter } from 'expo-router';
import { RegisterForm } from '../components/RegisterForm';
export function RegisterScreen() {
  const router = useRouter();
  return <RegisterForm exit={() => router.back()} />;
}
