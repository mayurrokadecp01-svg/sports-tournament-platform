import React from 'react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { Trophy, Shield, Activity, Radio, CheckCircle2 } from 'lucide-react';

export const AboutPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <PageHeader
        title="About SmashPoint Platform"
        description="A professional, modern sports tournament management and live scoring platform designed for organizers, players, and spectators."
        badge={
          <Badge variant="secondary" className="font-bold">
            ARCHITECTURE & TECH
          </Badge>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="border-slate-200">
          <CardContent className="p-6 space-y-3">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Activity className="h-5 w-5 text-blue-600" />
              Badminton BWF Engine
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Engineered with full fidelity to official Badminton World Federation (BWF) regulations.
              Handles best-of-3 sets to 21 points, 2-point difference lead requirements, 30-point sudden death cap,
              service side/court parity calculation, and interval end switches at 11 points in the decider.
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="p-6 space-y-3">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Shield className="h-5 w-5 text-blue-600" />
              PostgreSQL Security & RLS
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every score event is recorded as an immutable audit event in PostgreSQL. Row Level Security
              ensures only authorized scorers can modify match points, while public spectators access
              real-time broadcasts safely.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
