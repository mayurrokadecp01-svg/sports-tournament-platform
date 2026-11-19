import React from 'react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Card, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';

export const AdminSettingsPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Settings"
        description="Configure tournament rules defaults, Supabase connection status, Realtime sync, and notification webhooks."
      />
      <Card className="border-slate-200">
        <CardContent className="p-6 text-center text-slate-500 text-sm">
          Platform configurations and environmental settings.
        </CardContent>
      </Card>
    </div>
  );
};
