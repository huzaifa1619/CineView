import easypaisaImg from '../assets/payments/easypaisa.png';
import jazzcashImg from '../assets/payments/jazzcash.png';

export function VisaLogo({ className = 'h-5 w-auto' }) {
  return (
    <svg viewBox="0 0 48 30" className={className} aria-label="Visa" role="img">
      <rect width="48" height="30" rx="5" fill="#1A1F71" />
      <text
        x="24"
        y="19.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="12"
        fontWeight="900"
        fontStyle="italic"
        fontFamily="Inter, system-ui, sans-serif"
        letterSpacing="0.8"
      >
        VISA
      </text>
    </svg>
  );
}

export function MastercardLogo({ className = 'h-5 w-auto' }) {
  return (
    <svg viewBox="0 0 48 30" className={className} aria-label="Mastercard" role="img">
      <rect width="48" height="30" rx="5" fill="#18181B" stroke="rgba(255,255,255,0.14)" />
      <circle cx="19" cy="15" r="8.5" fill="#EB001B" />
      <circle cx="29" cy="15" r="8.5" fill="#F79E1B" fillOpacity="0.92" />
    </svg>
  );
}

export function JazzCashLogo({ className = 'h-5 w-5' }) {
  return (
    <img
      src={jazzcashImg}
      alt="JazzCash"
      className={`${className} object-contain`}
      draggable={false}
    />
  );
}

export function EasypaisaLogo({ className = 'h-5 w-5' }) {
  return (
    <img
      src={easypaisaImg}
      alt="Easypaisa"
      className={`${className} object-contain`}
      style={{ filter: 'drop-shadow(0 0 1px rgba(255,255,255,0.45))' }}
      draggable={false}
    />
  );
}
