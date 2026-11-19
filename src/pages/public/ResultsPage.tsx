import React from 'react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';

export const ResultsPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <PageHeader
        title="Tournament Results & Archive"
        description="Completed tournament results, championship standings, and historic match archives."
        badge={
          <Badge variant="outline" className="font-bold">
            ARCHIVE
          </Badge>
        }
      />

      <Card className="p-8 text-center text-slate-500 border-slate-200">
        <p className="text-sm">
          Active tournaments in progress. Historical results and championship archives will populate here upon match completion.
        </p>
      </Card>
    </div>
  );
};
