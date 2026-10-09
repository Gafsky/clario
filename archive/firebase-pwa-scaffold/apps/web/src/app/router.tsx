import { BrowserRouter, Routes, Route } from "react-router-dom";

import { DashboardScreen } from "../features/dashboard/DashboardScreen";
import { SalesScreen } from "../features/sales/SalesScreen";
import { InventoryScreen } from "../features/inventory/InventoryScreen";
import { ChatScreen } from "../features/chat/ChatScreen";
import { SettingsScreen } from "../features/settings/SettingsScreen";
import { LoginScreen } from "../features/auth/LoginScreen";
import { OnboardingScreen } from "../features/onboarding/OnboardingScreen";

// This is a starter route map matching the bottom-tab structure we agreed on:
// Dashboard, Sales, Inventory, Clario (chat), More (Settings/Team/Reports/Goals/Debts/Expenses).
// Wire up a real bottom-tab-bar component in components/ as the next step.

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginScreen />} />
        <Route path="/onboarding" element={<OnboardingScreen />} />
        <Route path="/" element={<DashboardScreen />} />
        <Route path="/sales" element={<SalesScreen />} />
        <Route path="/inventory" element={<InventoryScreen />} />
        <Route path="/chat" element={<ChatScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
      </Routes>
    </BrowserRouter>
  );
}
