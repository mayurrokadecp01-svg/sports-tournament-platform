import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SPORTS_LIST } from '../../config/sports';
import { Activity, Trophy, Flame, Target, Zap } from 'lucide-react';

const iconMap: Record<string, React.ReactNode> = {
  badminton: <Activity className="h-4 w-4" />,
  cricket: <Flame className="h-4 w-4" />,
  football: <Trophy className="h-4 w-4" />,
  basketball: <Target className="h-4 w-4" />,
  tennis: <Zap className="h-4 w-4" />,
};

export const SportsCategoryBar: React.FC = () => {
  const location = useLocation();

  return (
    <div className="bg-slate-100 border-b border-slate-200/80 overflow-x-auto scrollbar-none py-2 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl flex items-center gap-2 min-w-max">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-2 flex items-center gap-1">
          Sports:
        </span>
        {SPORTS_LIST.map((sport) => {
          const isActive = location.pathname === `/sports/${sport.id}`;

          return (
            <Link
              key={sport.id}
              to={`/sports/${sport.id}`}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                isActive
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-200/70 border border-slate-200/60'
              }`}
            >
              <span className={sport.status === 'active' ? 'text-emerald-500' : 'text-slate-400'}>
                {iconMap[sport.id] || <Trophy className="h-3.5 w-3.5" />}
              </span>
              <span>{sport.name}</span>
              {sport.status === 'active' ? (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 ml-0.5" />
              ) : (
                <span className="text-[9px] bg-slate-100 text-slate-500 px-1 py-0 rounded border border-slate-200">
                  Soon
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
};
