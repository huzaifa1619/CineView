import { Suspense } from 'react';
import AppRoutes from './routes/AppRoutes';
import ScrollToTop from './components/ScrollToTop';

const pageLoading = <div role="status" className="grid min-h-screen place-items-center bg-[#080808] text-neutral-300">Loading page…</div>;

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={pageLoading}>
        <AppRoutes />
      </Suspense>
    </>
  );
}
