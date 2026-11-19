import React from 'react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { Radio, Activity, Play, RotateCcw } from 'lucide-react';

export const AdminScoringPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Scoring Court Console"
        description="Official BWF scoring desk for umpires and scorers. Record points, change ends, undo actions, and broadcast automated commentary."
        badge={
          <Badge variant="live" className="text-xs">
            UMPIRE CONSOLE
          </Badge>
        }
      />
      <Card className="border-slate-200">
        <CardContent className="p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <Radio className="h-7 w-7 animate-pulse" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">Dedicated Badminton Scoring Engine</h3>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              Select an assigned match below to open the dedicated full-screen Umpire Scoring Console with big tap-targets, server parity, undo stack, and audit logging.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
