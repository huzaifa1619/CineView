import { useRef, useState } from 'react';
import { Check, ZoomIn, ZoomOut } from 'lucide-react';
import { useObjectUrl } from '../../hooks/useObjectUrl';
import { useToasts } from '../Toasts';
import { AccountButton, AccountDialog, AccountError } from './AccountControls';

const center = { x: 0.5, y: 0.5, zoom: 1 };
const clamp = (value) => Math.max(0, Math.min(1, value));

export default function AvatarEditor({ file, onClose, onSave }) {
  const { notify } = useToasts();
  const source = useObjectUrl(file);
  const [image, setImage] = useState(null);
  const [crop, setCrop] = useState(center);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const gesture = useRef(null);
  const side = image ? Math.floor(Math.min(image.w, image.h) / crop.zoom) : 1;
  const scaleX = image ? image.w / side : 1;
  const scaleY = image ? image.h / side : 1;

  function start(event) {
    if (!image || event.button !== 0 || busy) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { left: event.clientX, top: event.clientY, x: crop.x, y: crop.y, width: event.currentTarget.clientWidth };
  }

  function move(event) {
    const origin = gesture.current;
    if (!origin) return;
    setCrop((value) => ({
      ...value,
      x: scaleX > 1 ? clamp(origin.x - (event.clientX - origin.left) / (origin.width * (scaleX - 1))) : value.x,
      y: scaleY > 1 ? clamp(origin.y - (event.clientY - origin.top) / (origin.width * (scaleY - 1))) : value.y,
    }));
  }

  async function save() {
    if (!image || busy) return;
    setError('');
    setBusy(true);
    try {
      const data = new FormData();
      data.append('avatar', file, file.name || 'profile.webp');
      for (const [key, value] of Object.entries(crop)) data.append(key, String(value));
      await onSave(data);
    } catch (cause) {
      if ([400, 413].includes(cause.status)) setError(cause.message);
      else notify(`Profile picture could not be saved. ${cause.message}`, { tone: 'error', duration: 6500 });
    } finally {
      setBusy(false);
    }
  }

  return <AccountDialog title="Change Profile Picture" onClose={onClose} busy={busy}>
    <div className="account-crop-stage">
      <div className="account-crop-mask" onPointerDown={start} onPointerMove={move} onLostPointerCapture={() => { gesture.current = null; }}>
        {source && <img src={source} draggable={false} alt="Profile picture crop preview"
          onLoad={(event) => setImage({ w: event.target.naturalWidth, h: event.target.naturalHeight })}
          onError={() => setError('This image could not be opened. Choose a JPEG, PNG or WebP image.')}
          style={{ width: scaleX * 100 + '%', height: scaleY * 100 + '%', left: -(scaleX - 1) * crop.x * 100 + '%', top: -(scaleY - 1) * crop.y * 100 + '%' }} />}
      </div>
    </div>
    <label className="account-range"><ZoomOut size={16} aria-hidden="true" /> Zoom
      <input type="range" min="1" max="3" step="0.02" value={crop.zoom} disabled={busy} onChange={(event) => setCrop({ ...crop, zoom: +event.target.value })} />
      <ZoomIn size={16} aria-hidden="true" /></label>
    <div className="account-crop-position">
      {['x', 'y'].map((axis) => <label key={axis} className="account-range">{axis === 'x' ? 'Horizontal position' : 'Vertical position'}
        <input type="range" min="0" max="1" step="0.01" value={crop[axis]} disabled={busy} onChange={(event) => setCrop({ ...crop, [axis]: +event.target.value })} /></label>)}
    </div>
    <AccountError message={error} />
    <div className="account-actions"><AccountButton onClick={onClose} disabled={busy}>Cancel</AccountButton>
      <AccountButton variant="primary" icon={Check} disabled={!image || busy} onClick={save}>{busy ? 'Saving…' : 'Save Photo'}</AccountButton></div>
  </AccountDialog>;
}
