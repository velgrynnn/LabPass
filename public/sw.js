self.addEventListener('push',event=>{
  let data={};try{data=event.data?.json()||{};}catch{}
  event.waitUntil(self.registration.showNotification(data.title||'LabPass',{
    body:data.body||'Ada informasi baru. Buka LabPass untuk detail.',icon:'/icon-192.png',tag:data.tag||'labpass',data:{url:'/'}
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const windows=await clients.matchAll({type:'window',includeUncontrolled:true});
    const existing=windows.find(c=>new URL(c.url).origin===self.location.origin);
    if(existing){await existing.focus();return;}await clients.openWindow('/');
  })());
});
