import { ArrowLeft } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getCustomerBack } from '../utils/customerNavigation';

export default function CustomerBackLink({ fallback, children = 'Back', className = '', accept }) {
  const location = useLocation();
  const navigate = useNavigate();
  const back = getCustomerBack(location, accept);
  return <Link to={back?.to ?? fallback} replace
    onClick={(event) => {
      if (back?.canPop && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        navigate(-1);
      }
    }}
    className={`inline-flex items-center gap-2 rounded text-sm font-semibold text-neutral-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-400 ${className}`}>
    <ArrowLeft size={16} aria-hidden="true" /> {children}
  </Link>;
}
