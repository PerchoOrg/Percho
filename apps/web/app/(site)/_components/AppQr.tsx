import { siteOrigin } from '@/lib/share/app-links';
import QRCode from 'qrcode';

/**
 * The code a visitor at a computer points their iPhone at. It opens the same
 * counted link as the buttons (`/app?s=landing-qr`, or the link the visitor
 * came by). Drawn only at desktop widths (`site.css`).
 */
export function AppQr({ source = 'landing-qr' }: { source?: string }) {
  const { size, data } = QRCode.create(`${siteOrigin()}/app?s=${source}`, {
    errorCorrectionLevel: 'M',
  }).modules;
  let path = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[y * size + x]) path += `M${x} ${y}h1v1h-1z`;
    }
  }
  return (
    <div className="qr">
      <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden="true">
        <path fill="#0E4534" d={path} />
      </svg>
      <p>
        <b>On a computer?</b>Point your iPhone camera here to get the app.
      </p>
    </div>
  );
}
