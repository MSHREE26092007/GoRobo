declare module "web-push" {
  export default {sendNotification(subscription:{endpoint:string,keys:{auth:string,p256dh:string}},message:string,options:object):Promise<unknown>}
}
