import React from 'react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Plus, UserCheck } from 'lucide-react';

export const AdminUsersPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Roles"
        description="Role-Based Access Control (RBAC): Super Admin, Tournament Admin, Official Scorer, and Spectator permissions."
        actions={
          <Button className="bg-slate-900 hover:bg-slate-800 font-bold">
            <Plus className="h-4 w-4 mr-1.5" /> Invite User
          </Button>
        }
      />
      <Card className="border-slate-200">
        <CardContent className="p-6 text-center text-slate-500 text-sm">
          Platform authorization directory. Enforce database Row Level Security and role-based operational permissions.
        </CardContent>
      </Card>
    </div>
  );
};
