import React from 'react';
import { Link } from 'react-router-dom';
import { Activity, Trophy, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { SPORTS_LIST } from '../../config/sports';

export const SportsPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <PageHeader
        title="Sports Directory"
        description="Explore supported athletic disciplines. Badminton is fully functional with live court scoring, while additional sports are on our launch roadmap."
        badge={
          <Badge variant="secondary" className="font-bold">
            {SPORTS_LIST.length} SPORTS
          </Badge>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {SPORTS_LIST.map((sport) => {
          const isActive = sport.status === 'active';

          return (
            <Card
              key={sport.id}
              className={`flex flex-col justify-between transition-all duration-200 hover:shadow-lg ${
                isActive
                  ? 'border-blue-500/40 ring-1 ring-blue-500/10 bg-white'
                  : 'border-slate-200 bg-slate-50/60'
              }`}
            >
              <CardHeader className="space-y-4">
                <div className="flex items-center justify-between">
                  <div
                    className={`h-12 w-12 rounded-xl flex items-center justify-center ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {isActive ? (
                      <Activity className="h-6 w-6" />
                    ) : (
                      <Trophy className="h-6 w-6" />
                    )}
                  </div>
                  {isActive ? (
                    <Badge variant="success" className="font-bold">
                      ● Active Sport
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-slate-500 bg-white">
                      Coming Soon
                    </Badge>
                  )}
                </div>

                <div>
                  <CardTitle className="text-xl font-bold text-slate-900">
                    {sport.name}
                  </CardTitle>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    {sport.description}
                  </p>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-0">
                <div className="space-y-1.5 border-t border-slate-100 pt-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Core Capabilities:
                  </span>
                  {sport.features.map((feat, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-slate-600">
                      {isActive ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>

                <div className="pt-2">
                  <Link to={`/sports/${sport.id}`} className="block">
                    <Button
                      variant={isActive ? 'default' : 'outline'}
                      className="w-full justify-between font-semibold"
                    >
                      <span>{isActive ? 'View Badminton Engine' : 'Explore Coming Soon'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
};
