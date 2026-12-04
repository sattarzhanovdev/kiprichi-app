/** События аналитики (ТЗ 13.6): копятся в очереди и отправляются батчем. */
import { post } from '@/api/client';

type Ev = { event: string; entity?: string; props?: Record<string, any>; at: string };
let queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

export function track(event: string, entity?: string, props?: Record<string, any>) {
  queue.push({ event, entity, props, at: new Date().toISOString() });
  if (queue.length >= 20) flush();
  else if (!timer) timer = setTimeout(flush, 5000);
}

export async function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!queue.length) return;
  const batch = queue;
  queue = [];
  try {
    await post('/events/batch/', { events: batch }, { b2c: true });
  } catch {
    queue = [...batch, ...queue].slice(-200);
  }
}
