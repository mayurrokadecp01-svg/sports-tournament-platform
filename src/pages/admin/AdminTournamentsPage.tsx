import React from 'react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { Plus, Trophy, Calendar, MapPin, MoreVertical } from 'lucide-react';

export const AdminTournamentsPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Tournament Management"
        description="Create, configure, and monitor tournaments across badminton and future sports categories."
        actions={
          <Button className="bg-slate-900 hover:bg-slate-800 font-bold">
            <Plus className="h-4 w-4 mr-1.5" /> Create Tournament
          </Button>
        }
      />

      <Card className="border-slate-200">
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Badge variant="success" className="font-bold">ONGOING</Badge>
                <span className="text-xs text-slate-500 font-semibold">BADMINTON</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900">National Badminton Open Championship 2026</h3>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> Nov 18 - 22, 2026</span>
                <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> Indira Sports Complex, New Delhi</span>
                <span>4 Courts • 64 Players</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="font-semibold text-xs">
                Manage Details
              </Button>
              <Button variant="outline" size="sm" className="font-semibold text-xs">
                Draws & Schedule
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
