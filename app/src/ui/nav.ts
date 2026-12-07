import { router } from 'expo-router';

export function openPairing(ip: string, serviceName?: string) {
  router.push({ pathname: '/pair', params: serviceName ? { ip, serviceName } : { ip } });
}
