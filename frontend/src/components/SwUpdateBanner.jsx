import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import Button from './ui/Button.jsx';

/**
 * Quiet bottom-left update prompt shown when a new Service Worker version
 * finishes installing and waits to activate.
 */
export default function SwUpdateBanner() {
  const [waitingWorker, setWaitingWorker] = useState(null);

  useEffect(() => {
    function onSwUpdate(event) {
      if (event.detail?.worker) {
        setWaitingWorker(event.detail.worker);
      }
    }

    let refreshing = false;
    const hadController = Boolean(
      'serviceWorker' in navigator && navigator.serviceWorker.controller
    );
    function onControllerChange() {
      // Only reload when replacing an existing active SW (never on initial first-visit claim)
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    }

    window.addEventListener('swiggy:sw-update', onSwUpdate);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    }

    return () => {
      window.removeEventListener('swiggy:sw-update', onSwUpdate);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
    };
  }, []);

  if (!waitingWorker) return null;

  function handleUpdate() {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="savor-toast-in fixed bottom-20 left-4 z-50 flex max-w-sm items-center gap-3 rounded-2xl border border-savor-softBorder bg-savor-surface px-4 py-3 text-xs text-savor-fg shadow-savor-popover min-[761px]:bottom-6"
    >
      <span className="flex-1 font-semibold">
        A fresh version of Swiggy Schedule is ready.
      </span>
      <Button size="sm" onClick={handleUpdate}>
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        Refresh
      </Button>
      <button
        type="button"
        aria-label="Dismiss update notice"
        onClick={() => setWaitingWorker(null)}
        className="grid h-7 w-7 place-items-center rounded-full text-savor-muted hover:bg-savor-mutedBg hover:text-savor-fg"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
