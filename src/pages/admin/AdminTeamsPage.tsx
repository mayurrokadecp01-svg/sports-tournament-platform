import React from 'react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Plus, Shield } from 'lucide-react';

export const AdminTeamsPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Doubles Teams & Pairs"
        description="Pair players for Men's Doubles, Women's Doubles, and Mixed Doubles tournament categories."
        actions={
          <Button className="bg-slate-900 hover:bg-slate-800 font-bold">
            <Plus className="h-4 w-4 mr-1.5" /> Create Doubles Pair
          </Button>
        }
      />
      <Card className="border-slate-200">
        <CardContent className="p-6 text-center text-slate-500 text-sm">
          Doubles roster management console. Pair two singles players with combined seeded rankings.
        </CardContent>
      </Card>
    </div>
  );
};
