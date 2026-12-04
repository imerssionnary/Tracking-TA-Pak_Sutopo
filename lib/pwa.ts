/**
 * Penyimpanan global untuk event `beforeinstallprompt` (Chrome/Edge/Android).
 * Dipasang sekali di layout (PwaRegister) agar tombol "Pasang aplikasi" di mana pun dapat memakainya.
 */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let initialised = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function initPwaInstall() {
  if (typeof window === 'undefined' || initialised) return;
  initialised = true;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // tahan dialog bawaan; ditampilkan lewat tombol kita
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    emit();
  });
}

export const subscribeInstall = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
export const canInstall = () => deferred !== null;

export async function promptInstall(): Promise<void> {
  if (!deferred) return;
  const ev = deferred;
  deferred = null;
  emit();
  await ev.prompt();
  await ev.userChoice.catch(() => undefined);
}
