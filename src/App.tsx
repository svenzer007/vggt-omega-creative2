import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SiteLayout } from './layouts/SiteLayout';
import { RouteLoading } from './components/PageElements';

const HomePage = lazy(() => import('./pages/HomePage'));
const StructureFromMotionPage = lazy(() => import('./pages/StructureFromMotionPage'));
const InsideVGGTOmegaPage = lazy(() => import('./pages/InsideVGGTOmegaPage'));
const OutputsPage = lazy(() => import('./pages/OutputsPage'));
const ReconstructionLabPage = lazy(() => import('./pages/ReconstructionLabPage'));
const RoboticsPage = lazy(() => import('./pages/RoboticsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

export function App() {
  return (
    <HashRouter>
      <SiteLayout>
        <Suspense fallback={<RouteLoading />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/structure-from-motion" element={<StructureFromMotionPage />} />
            <Route path="/inside-vggt-omega" element={<InsideVGGTOmegaPage />} />
            <Route path="/outputs" element={<OutputsPage />} />
            <Route path="/lab" element={<ReconstructionLabPage />} />
            <Route path="/robotics" element={<RoboticsPage />} />
            <Route path="/home" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </SiteLayout>
    </HashRouter>
  );
}
