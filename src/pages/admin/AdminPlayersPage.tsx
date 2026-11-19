import React from 'react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { Plus, Users, Search, Filter } from 'lucide-react';
import { Input } from '../../components/ui/input';

export const AdminPlayersPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Player Registry"
        description="Register and manage singles players, seeded rankings, club affiliations, and category eligibility."
        actions={
          <Button className="bg-slate-900 hover:bg-slate-800 font-bold">
            <Plus className="h-4 w-4 mr-1.5" /> Register Player
          </Button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Input placeholder="Search player by name, license ID, or club..." />
        </div>
      </div>

      <Card className="border-slate-200">
        <CardContent className="p-6">
          <div className="text-center py-8 text-slate-500 text-sm">
            64 players currently registered for National Badminton Open 2026.
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
