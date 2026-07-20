import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { copyText } from "../lib/session";

function MobileQrCode({ value }: { value: string }) {
  const [dataUrl, setDataUrl] = useState("");
  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(value, { width: 220, margin: 1, errorCorrectionLevel: "M", color: { dark: "#15203b", light: "#ffffff" } })
      .then((nextDataUrl) => { if (!cancelled) setDataUrl(nextDataUrl); })
      .catch(() => { if (!cancelled) setDataUrl(""); });
    return () => { cancelled = true; };
  }, [value]);
  return dataUrl ? <img className="connect-qr" src={dataUrl} alt="QR code for connecting a phone" /> : <div className="connect-qr-loading" aria-label="Generating QR code">Generating QR code…</div>;
}

type Props = { roomId: string; mobileUrl: string; onClose: () => void };

export default function ConnectModal({ roomId, mobileUrl, onClose }: Props) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="connect-modal" onClick={(event) => event.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        <span className="modal-kicker">CONNECT YOUR PHONE</span>
        <h2>Join this room from your phone</h2>
        <div className="room-code">{roomId}</div>
        <div className="connect-qr-wrap"><MobileQrCode value={mobileUrl} /></div>
        <p>Open this URL in your phone's browser.</p>
        <code>{mobileUrl}</code>
        <button className="button button-primary" onClick={() => void copyText(mobileUrl)}>Copy URL</button>
        <small>Use a device on the same Wi-Fi network to capture and send a page.</small>
      </div>
    </div>
  );
}
