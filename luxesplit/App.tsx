
import React from 'react';
import { AppProvider, useApp, getSelectedMemberForProfile, setSelectedMemberForProfile } from './store';
import { MobileLayout } from './components/Layout';
import { LoginScreen } from './screens/Login';
import { MembersScreen } from './screens/Members';
import { AddExpenseScreen } from './screens/AddExpense';
import { DashboardScreen } from './screens/Dashboard';
import { SettlementScreen } from './screens/Settlement';
import { MemberProfileScreen } from './screens/MemberProfile';
import { SettingsScreen } from './screens/Settings';

const ScreenRenderer: React.FC = () => {
  const { currentScreen, activeRoom, setCurrentScreen, memberStats } = useApp();

  const getTitle = () => {
    switch(currentScreen) {
      case 'members': return 'Resident Management';
      case 'add-expense': return 'Authorization';
      case 'dashboard': return activeRoom?.name || 'Status';
      case 'settlement': return 'Financial Clearance';
      case 'settings': return 'Settings';
      case 'member-profile': {
        const memberId = getSelectedMemberForProfile();
        const member = memberStats.find(m => m.memberId === memberId);
        return member?.memberName || 'Member Profile';
      }
      default: return 'LUXESPLIT';
    }
  };

  const handleBackFromProfile = () => {
    setSelectedMemberForProfile(null);
    setCurrentScreen('dashboard');
  };

  const renderScreen = () => {
    switch (currentScreen) {
      case 'login': return <LoginScreen />;
      case 'members': return <MembersScreen />;
      case 'add-expense': return <AddExpenseScreen />;
      case 'dashboard': return <DashboardScreen />;
      case 'settlement': return <SettlementScreen />;
      case 'settings': return <SettingsScreen />;
      case 'member-profile': {
        const memberId = getSelectedMemberForProfile();
        if (!memberId) {
          setCurrentScreen('dashboard');
          return <DashboardScreen />;
        }
        return <MemberProfileScreen memberId={memberId} onBack={handleBackFromProfile} />;
      }
      default: return <LoginScreen />;
    }
  };

  return (
    <MobileLayout title={getTitle()}>
      {renderScreen()}
    </MobileLayout>
  );
};

const App: React.FC = () => {
  return (
    <AppProvider>
      <ScreenRenderer />
    </AppProvider>
  );
};

export default App;
