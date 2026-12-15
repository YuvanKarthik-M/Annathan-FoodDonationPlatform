import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ConfigProvider, theme } from 'antd';
import Home from './pages/Home';
import Login from './pages/Login';

import { DonorDashboard, NgoDashboard, AdminDashboard } from './pages/Dashboards';

function App() {
  return (
    <ConfigProvider
      theme={{
        algorithm: theme.darkAlgorithm,
        token: {
          colorPrimary: '#10b981',
          colorBgBase: '#0b1120',
          colorBgContainer: '#151f32',
          colorBgElevated: '#1a263d',
          colorBorder: 'rgba(148, 163, 184, 0.16)',
          colorBorderSecondary: 'rgba(148, 163, 184, 0.12)',
          colorText: '#f8fafc',
          colorTextSecondary: '#94a3b8',
          borderRadius: 12,
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        },
        components: {
          Card: {
            colorBgContainer: '#131d31',
          },
          Segmented: {
            trackBg: '#0f172a',
            itemSelectedBg: 'rgba(16, 185, 129, 0.2)',
            itemSelectedColor: '#34d399',
            itemColor: '#94a3b8',
            itemHoverColor: '#f8fafc',
          },
        },
      }}
    >
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />

          <Route path="/donor/*" element={<DonorDashboard />} />
          <Route path="/ngo/*" element={<NgoDashboard />} />
          <Route path="/admin/*" element={<AdminDashboard />} />
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
  );
}

export default App;
