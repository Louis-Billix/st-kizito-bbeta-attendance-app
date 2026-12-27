import {useState} from 'react';
import {Download, Share, PlusSquare, Monitor, Smartphone} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {Modal} from './Modal';

interface PWAInstallButtonProps {
  variant?: 'header' | 'panel';
}

export function PWAInstallButton({variant = 'header'}: PWAInstallButtonProps) {
  const {canInstallNatively, isInstalled, isIOS, promptInstall} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'panel') {
      return (
        <p className="text-sm text-[#2e7d4f] font-medium">
          This app is already installed on this device.
        </p>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (canInstallNatively) {
      try {
        const outcome = await promptInstall();
        if (outcome !== 'unavailable') return;
      } catch {
        // Fall through to the manual install instructions modal.
      }
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f2b134] text-[#3b2a00] font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:bg-[#e5a427] transition-colors cursor-pointer min-h-[36px]"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Install App</span>
          <span className="sm:hidden">Install</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#12355b] text-white font-semibold text-sm hover:bg-[#0b223d] transition-colors cursor-pointer min-h-[44px]"
        >
          <Download className="w-4 h-4 shrink-0" />
          Install on this device
        </button>
      )}

      <Modal
        open={showGuide}
        title="Install St Kizito Bbeta Attendance"
        onClose={() => setShowGuide(false)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-sm text-[#2c3e50]">
          <p>
            Install this app to your home screen or desktop so it opens full-screen, shows the
            school badge icon, and keeps recent records available when the network is weak.
          </p>

          {isIOS ? (
            <div className="bg-[#f4f8fb] border border-[#c9d7e2] rounded-xl p-3.5 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-[#12355b]">
                <Smartphone className="w-4 h-4" />
                iPhone / iPad (Safari)
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-[#334659]">
                <li className="flex items-start gap-2">
                  <span>1.</span>
                  <span>
                    Tap <Share className="w-3.5 h-3.5 inline mx-0.5 text-[#1f6f8b]" />{' '}
                    <strong>Share</strong> in the Safari toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span>2.</span>
                  <span>
                    Scroll down and choose{' '}
                    <PlusSquare className="w-3.5 h-3.5 inline mx-0.5 text-[#1f6f8b]" />{' '}
                    <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li>3. Tap <strong>Add</strong> to place the school badge on your screen.</li>
              </ol>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="bg-[#f4f8fb] border border-[#c9d7e2] rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-[#12355b]">
                  <Smartphone className="w-4 h-4" />
                  Android Phone (Chrome or Edge)
                </div>
                <p className="text-[#334659]">
                  Tap the browser menu (three dots <strong>⋮</strong>) and choose{' '}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </p>
              </div>
              <div className="bg-[#f4f8fb] border border-[#c9d7e2] rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-[#12355b]">
                  <Monitor className="w-4 h-4" />
                  Windows or Mac Computer (Chrome, Edge, or Safari)
                </div>
                <p className="text-[#334659]">
                  Click the install icon in the right side of the address bar, or open the browser
                  menu and select <strong>Install St Kizito Bbeta Primary School Attendance</strong>.
                  In Safari on macOS, choose <strong>File → Add to Dock</strong>.
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="w-full py-2.5 rounded-xl bg-[#12355b] text-white font-semibold hover:bg-[#0b223d] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </Modal>
    </>
  );
}
