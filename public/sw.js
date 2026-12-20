self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (_) { payload = { body: event.data?.text() || '' }; }
  const title = payload.title || 'Novo pedido pago · B&L Studio';
  const options = {
    body: payload.body || 'Um cliente confirmou o pagamento de um pedido.',
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: payload.tag || 'bl-studio-paid-order',
    renotify: true,
    data: { url: payload.url || '/?page=site-orders' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientsList) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
