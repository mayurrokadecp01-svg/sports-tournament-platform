import React from 'react';
import { Outlet } from 'react-router-dom';
import { PublicHeader } from '../components/shared/PublicHeader';
import { PublicFooter } from '../components/shared/PublicFooter';
import { SportsCategoryBar } from '../components/shared/SportsCategoryBar';

export const PublicLayout: React.FC = () => {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 selection:bg-blue-600 selection:text-white">
      <PublicHeader />
      <SportsCategoryBar />
      <main className="flex-1">
        <Outlet />
      </main>
      <PublicFooter />
    </div>
  );
};
