import React from 'react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Plus, Calendar } from 'lucide-react';

export const AdminMatchesPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Match Scheduler"
        description="Schedule tournament fixtures, assign courts and scorers, and manage match progression."
        actions={
          <Button className="bg-slate-900 hover:bg-slate-800 font-bold">
            <Plus className="h-4 w-4 mr-1.5" /> Schedule Fixture
          </Button>
        }
      />
      <Card className="border-slate-200">
        <CardContent className="p-6 text-center text-slate-500 text-sm">
          Fixtures and draw schedule. Assign players to brackets and trigger live court scoring.
        </CardContent>
      </Card>
    </div>
  );
};
