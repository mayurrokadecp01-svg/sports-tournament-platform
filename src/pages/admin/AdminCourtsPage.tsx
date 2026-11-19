import React from 'react';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Plus, Layers } from 'lucide-react';

export const AdminCourtsPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Court Management"
        description="Configure physical courts, monitor live availability, and assign upcoming matches to active stations."
        actions={
          <Button className="bg-slate-900 hover:bg-slate-800 font-bold">
            <Plus className="h-4 w-4 mr-1.5" /> Add Court
          </Button>
        }
      />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((courtNum) => (
          <Card key={courtNum} className="border-slate-200">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">Court {courtNum}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                  Active
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {courtNum <= 2 ? 'Live match in progress' : 'Ready for next scheduled match'}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};
