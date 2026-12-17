declare module "web-push" {
  export interface WebPushSubscription {
    endpoint: string
    keys: {
      auth: string
      p256dh: string
    }
  }

  export function sendNotification(
    subscription: WebPushSubscription,
    message: string,
    options?: Record<string, unknown>
  ): Promise<unknown>

  const webPush: {
    sendNotification: typeof sendNotification
  }

  export default webPush
}
