import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { TournamentProvider } from './context/TournamentContext';
import { AuthProvider } from './context/AuthContext';
import { AppRoutes } from './routes/AppRoutes';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <TournamentProvider>
          <AppRoutes />
        </TournamentProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
