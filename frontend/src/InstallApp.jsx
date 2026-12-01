import { useEffect, useState } from 'react';

export function useInstallApp() {
  const [promptEvent, setPromptEvent] = useState(null);
  const [installed, setInstalled] = useState(() =>
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true,
  );

  useEffect(() => {
    const onPrompt = event => {
      event.preventDefault();
      setPromptEvent(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };
    const displayMode = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayModeChange = event => setInstalled(event.matches);

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    displayMode?.addEventListener?.('change', onDisplayModeChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      displayMode?.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  async function install() {
    if (!promptEvent) return;
    const event = promptEvent;
    setPromptEvent(null);
    try {
      await event.prompt();
      await event.userChoice;
    } catch {
      // The browser's menu remains available when its custom prompt cannot open.
    }
  }

  return { installed, canPrompt: Boolean(promptEvent), install };
}

export function InstallAppSection({ installed, canPrompt, install }) {
  return <section className="install-app" aria-label="Install Task Tracker">
    <h3>Install Task Tracker</h3>
    {installed ? <p>Task Tracker is installed on this device.</p> : <>
      <p>Open it from your home screen, like an app. An internet connection is still needed for shared tasks.</p>
      {canPrompt && <button className="secondary" type="button" onClick={install}>Install app</button>}
      <p className="muted">Android: open your browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. iPhone: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</p>
    </>}
  </section>;
}
