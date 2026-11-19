import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { TournamentProvider } from './context/TournamentContext';
import { AppRoutes } from './routes/AppRoutes';

function App() {
  return (
    <BrowserRouter>
      <TournamentProvider>
        <AppRoutes />
      </TournamentProvider>
    </BrowserRouter>
  );
}

export default App;
