import { Link } from 'react-router-dom';
import BrandLogo from './BrandLogo';

export default function Footer() {
  return (
    <footer
      className="border-t mt-14 py-8 px-6 md:px-12"
      style={{ borderColor: 'rgba(255, 255, 255, 0.08)', background: 'rgba(8, 8, 8, 0.9)' }}
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
          <BrandLogo size="sm" />
          <span className="text-xs" style={{ color: '#A3A3A3' }}>
            Demonstration cinema catalogue &bull; Artwork sourced from Wikipedia &amp; official studio trailers
          </span>
        </div>

        <div className="flex items-center gap-6 text-xs font-medium" style={{ color: '#A3A3A3' }}>
          <Link to="/" className="hover:text-white transition-colors">
            Home
          </Link>
          <Link to="/movies" className="hover:text-white transition-colors">
            Movies
          </Link>
          <Link to="/booking" className="hover:text-white transition-colors">
            Book Now
          </Link>
          <Link to="/login" className="hover:text-white transition-colors">
            Login
          </Link>
        </div>
      </div>
    </footer>
  );
}
