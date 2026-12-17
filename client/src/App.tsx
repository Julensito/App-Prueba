import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import { TeamGate } from './pages/TeamGate';
import { TeamHome } from './pages/TeamHome';
import { MissionPage } from './pages/MissionPage';
const AdminApp = lazy(() => import('./admin/AdminApp').then((m) => ({ default: m.AdminApp })));
import { PENDING_KEY } from './api';
const Projector = lazy(() => import('./admin/Projector').then((m) => ({ default: m.Projector })));


/** Destino de los QR: https://…/m/<TOKEN>. Guarda el token y lo procesa tras iniciar sesión. */
function QrLanding() {
  const { token } = useParams();
  if (token) sessionStorage.setItem(PENDING_KEY, token);
  return <Navigate to="/" replace />;
}

export function App() {
  return (
    <ToastProvider>
      <div className="bg-fx" aria-hidden="true" />
      <BrowserRouter>
        <Suspense fallback={<div className="spinner" />}>
        <Routes>
          <Route path="/m/:token" element={<QrLanding />} />
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="/proyector" element={<Projector />} />
          <Route element={<TeamGate />}>
            <Route path="/" element={<TeamHome />} />
            <Route path="/mision/:n" element={<MissionPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </ToastProvider>
  );
}
