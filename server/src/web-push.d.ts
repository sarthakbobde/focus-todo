// web-push 4.x is ESM with named exports and ships no types (the @types package describes the old 3.x CommonJS API,
// which has a default export that no longer exists). Only what we call is declared.
declare module 'web-push' {
  export interface PushSubscription { endpoint: string; keys: { p256dh: string; auth: string } }
  export interface SendOptions { TTL?: number; vapidDetails?: { subject: string; publicKey: string; privateKey: string } }
  export function sendNotification(sub: PushSubscription, payload: string, options?: SendOptions): Promise<{ statusCode: number }>
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string }
}
