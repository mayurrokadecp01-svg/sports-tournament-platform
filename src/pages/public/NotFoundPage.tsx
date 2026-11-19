import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Trophy } from 'lucide-react';
import { Button } from '../../components/ui/button';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 mb-4">
        <Trophy className="h-8 w-8" />
      </div>
      <h1 className="text-4xl font-black text-slate-900 tracking-tight">404</h1>
      <h2 className="mt-2 text-xl font-bold text-slate-700">Page Not Found</h2>
      <p className="mt-2 text-sm text-slate-500 max-w-sm">
        The tournament page, match scoreboard, or resource you are looking for does not exist or has been relocated.
      </p>
      <div className="mt-6">
        <Link to="/">
          <Button className="bg-slate-900 hover:bg-slate-800 font-bold">
            <ArrowLeft className="h-4 w-4 mr-2" /> Return to Homepage
          </Button>
        </Link>
      </div>
    </div>
  );
};
