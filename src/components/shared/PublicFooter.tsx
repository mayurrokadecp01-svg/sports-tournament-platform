import React from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Activity, Radio, Shield, Heart } from 'lucide-react';
import { SPORTS_LIST } from '../../config/sports';

export const PublicFooter: React.FC = () => {
  return (
    <footer className="border-t border-slate-200 bg-slate-900 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4 lg:grid-cols-5">
          {/* Brand info */}
          <div className="md:col-span-2 space-y-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                <Trophy className="h-5 w-5 text-lime-400" />
              </div>
              <div className="flex flex-col">
                <span className="text-xl font-black tracking-tight text-white">
                  SMASH<span className="text-blue-400">POINT</span>
                </span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 -mt-1">
                  Sports Tournament Hub
                </span>
              </div>
            </Link>
            <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
              Professional, modern sports tournament management and live scoring platform.
              Powering real-time tournament brackets, live court tracking, and official BWF scoring rules.
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-400 pt-2">
              <span className="flex h-2 w-2 rounded-full bg-emerald-400" />
              <span>Realtime scoring engine operational</span>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">
              Platform
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/tournaments" className="hover:text-white transition-colors">
                  Tournaments
                </Link>
              </li>
              <li>
                <Link to="/live" className="hover:text-white transition-colors flex items-center gap-1.5">
                  <Radio className="h-3.5 w-3.5 text-red-400 animate-pulse" />
                  Live Scoreboards
                </Link>
              </li>
              <li>
                <Link to="/results" className="hover:text-white transition-colors">
                  Match Results
                </Link>
              </li>
              <li>
                <Link to="/sports" className="hover:text-white transition-colors">
                  Sports Catalog
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white transition-colors">
                  About & Features
                </Link>
              </li>
            </ul>
          </div>

          {/* Sports Categories */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">
              Sports
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              {SPORTS_LIST.map((sport) => (
                <li key={sport.id}>
                  <Link
                    to={`/sports/${sport.id}`}
                    className="hover:text-white transition-colors flex items-center justify-between"
                  >
                    <span>{sport.name}</span>
                    {sport.status === 'active' ? (
                      <span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800 px-1.5 py-0.2 rounded font-semibold">
                        Active
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-500">Soon</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Organizers & Admins */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">
              Organizers
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/admin" className="hover:text-white transition-colors flex items-center gap-1.5 text-blue-400 font-semibold">
                  <Shield className="h-3.5 w-3.5" />
                  Admin Console
                </Link>
              </li>
              <li>
                <Link to="/admin/tournaments" className="hover:text-white transition-colors">
                  Manage Tournaments
                </Link>
              </li>
              <li>
                <Link to="/admin/scoring" className="hover:text-white transition-colors">
                  Scorer Console
                </Link>
              </li>
              <li>
                <Link to="/admin/courts" className="hover:text-white transition-colors">
                  Court Scheduling
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 border-t border-slate-800 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} SmashPoint Sports Engine. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <span className="hover:text-slate-400">Official BWF Scoring Standard</span>
            <span>•</span>
            <span className="hover:text-slate-400">PostgreSQL & Supabase Realtime</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
