import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Heart, Activity, Settings, LogOut, Package, Users, Bell, MapPin, Clock, Map as MapIcon, Crosshair, Trash2, ShieldCheck, ArrowRight, Trophy, TrendingUp, Power, Mail, CheckCircle2, User, Phone, Camera, Save, RefreshCw, Calendar, LocateFixed, Lock } from 'lucide-react';
import { Row, Col, Card, Tag, Button, Segmented, Empty } from 'antd';
import { Link, useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../api';

// Leaflet Map Imports
import { MapContainer, TileLayer, Marker, useMapEvents, Circle } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

import markerIconPng from 'leaflet/dist/images/marker-icon.png';
import markerShadowPng from 'leaflet/dist/images/marker-shadow.png';

const customIcon = new L.Icon({
  iconUrl: markerIconPng,
  shadowUrl: markerShadowPng,
  iconSize: [25, 41],
  iconAnchor: [12, 41]
});

const isDonationExpired = (donation, now = new Date()) => {
  if (!donation?.timeLimit) return false;
  return new Date(donation.timeLimit).getTime() <= now.getTime();
};

const syncUserProfile = async (savedUser, setUser) => {
  if (!savedUser?.id) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/users/${savedUser.id}`);
    if (res.ok) {
      const data = await res.json();
      if (data) {
        const merged = { ...savedUser, ...data, id: data._id || savedUser.id };
        localStorage.setItem('user', JSON.stringify(merged));
        setUser(merged);
        return merged;
      }
    }
  } catch (err) {
    console.error('Failed to sync user profile', err);
  }
  return null;
};

// Countdown Timer Component
const CountdownTimer = ({ expiryString }) => {
  const [timeLeft, setTimeLeft] = useState('');
  useEffect(() => {
    const timer = setInterval(() => {
      const diff = new Date(expiryString).getTime() - new Date().getTime();
      if (diff <= 0) {
        setTimeLeft('EXPIRED');
        clearInterval(timer);
      } else {
        const hrs = Math.floor(diff / (1000 * 60 * 60));
        const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const secs = Math.floor((diff % (1000 * 60)) / 1000);
        setTimeLeft(`${hrs}h ${mins}m ${secs}s left`);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [expiryString]);

  return <span style={{ color: timeLeft === 'EXPIRED' ? '#ef4444' : '#eab308' }}>{timeLeft || 'Calculating...'}</span>;
};

// A component to capture clicks on the map and fly to programmatic location updates
function LocationPicker({ position, setPosition }) {
  const prevPos = useRef(position);
  const map = useMapEvents({
    click(e) {
      setPosition(e.latlng);
      map.flyTo(e.latlng, map.getZoom());
    },
  });

  useEffect(() => {
    if (
      position?.lat != null &&
      position?.lng != null &&
      (prevPos.current?.lat !== position.lat || prevPos.current?.lng !== position.lng)
    ) {
      map.flyTo([position.lat, position.lng], Math.max(map.getZoom(), 15));
      prevPos.current = position;
    }
  }, [position, map]);

  return position ? <Marker position={position} icon={customIcon} /> : null;
}

const requestCurrentLocation = (onLocate, setLoading) => {
  if (!navigator.geolocation) {
    alert('Geolocation is not supported by your browser.');
    return;
  }
  setLoading(true);
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      onLocate({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setLoading(false);
    },
    (err) => {
      setLoading(false);
      alert(err.message || 'Unable to retrieve your current location. Please allow location permission.');
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
};

const CurrentLocationMapButton = ({ onLocate }) => {
  const [locating, setLocating] = useState(false);

  return (
    <Button
      type="default"
      loading={locating}
      icon={!locating ? <LocateFixed size={15} style={{ color: '#34d399' }} /> : undefined}
      onClick={(e) => {
        e.stopPropagation();
        requestCurrentLocation(onLocate, setLocating);
      }}
      style={{
        position: 'absolute',
        top: '12px',
        right: '12px',
        zIndex: 1000,
        background: 'rgba(15, 23, 42, 0.9)',
        borderColor: 'rgba(16, 185, 129, 0.45)',
        color: '#f8fafc',
        fontWeight: 600,
        boxShadow: '0 4px 14px rgba(0, 0, 0, 0.45)',
        backdropFilter: 'blur(8px)'
      }}
    >
      {locating ? 'Locating...' : 'Use Current Location'}
    </Button>
  );
};

// User Profile Editing Tool
export const ProfileTab = ({ user, setUser }) => {
  const [formData, setFormData] = useState({ name: '', phone: '', profilePicture: '', email: '', role: '', createdAt: '' });
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    if (!user || !user.id) return;
    fetch(`${API_BASE_URL}/api/users/${user.id}`)
      .then(res => res.json())
      .then(data => {
        setFormData({
          name: data.name || '',
          phone: data.phone || '',
          profilePicture: data.profilePicture || '',
          email: data.email || user.email || '',
          role: data.role || user.role || '',
          createdAt: data.createdAt || ''
        });
      });
  }, [user]);

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => { setFormData(prev => ({ ...prev, profilePicture: reader.result })); }
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveMessage('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: formData.name, phone: formData.phone, profilePicture: formData.profilePicture })
      });
      if (res.ok) {
        const updated = await res.json();
        const u = { ...user, ...updated, id: updated._id }; // Sync full user object
        localStorage.setItem('user', JSON.stringify(u));
        setUser(u);
        setSaveMessage('Profile updated successfully.');
      } else {
        alert('Failed to update profile.');
      }
    } catch (err) {
      console.error('Failed to update profile', err);
      alert('Network error while updating profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const displayInitial = (formData.name || user?.name || formData.role || 'U').charAt(0).toUpperCase();

  return (
    <div style={{ maxWidth: '760px', margin: '0 auto' }}>
      <div style={{ marginBottom: '1.75rem' }}>
        <h2 className="font-bold text-2xl mb-1">Profile Settings</h2>
        <p className="text-muted text-sm">Manage your account identity, profile photo, and contact details.</p>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {/* Cover Banner */}
        <div style={{
          height: '115px',
          background: 'linear-gradient(120deg, rgba(16, 185, 129, 0.25) 0%, rgba(14, 165, 233, 0.18) 55%, rgba(15, 23, 42, 0.9) 100%)',
          borderBottom: '1px solid var(--border)',
          position: 'relative',
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'flex-start',
          padding: '1rem 1.5rem'
        }}>
          {formData.role && <span className="role-pill">{formData.role.toUpperCase()} ACCOUNT</span>}
        </div>

        <div style={{ padding: '0 2rem 2rem 2rem' }}>
          {/* Avatar & Identity Header */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: '1.25rem', marginTop: '-52px', marginBottom: '2rem', position: 'relative', zIndex: 2 }}>
            <div className="flex items-end gap-4" style={{ flexWrap: 'wrap' }}>
              <div style={{ position: 'relative' }}>
                <div style={{
                  width: '108px',
                  height: '108px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  overflow: 'hidden',
                  border: '4px solid #0f172a',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45), 0 0 0 2px rgba(16, 185, 129, 0.45)',
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center'
                }}>
                  {formData.profilePicture ? (
                    <img src={formData.profilePicture} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontSize: '2.4rem', fontWeight: 700, color: '#ffffff' }}>{displayInitial}</span>
                  )}
                </div>
                <label
                  title="Upload new photo"
                  style={{
                    position: 'absolute',
                    bottom: '2px',
                    right: '2px',
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    background: '#10b981',
                    color: '#ffffff',
                    border: '2px solid #0f172a',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.4)'
                  }}
                >
                  <Camera size={15} />
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
                </label>
              </div>

              <div style={{ paddingBottom: '0.25rem' }}>
                <h3 className="font-bold text-xl" style={{ lineHeight: 1.25 }}>{formData.name || 'Unnamed Account'}</h3>
                <p className="text-sm text-muted flex items-center gap-2 mt-1">
                  <Mail size={14} className="text-primary" /> {formData.email || 'No email available'}
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <label className="btn btn-outline" style={{ cursor: 'pointer', padding: '0.55rem 1rem', fontSize: '0.85rem' }}>
                <Camera size={15} /> Change Photo
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
              </label>
              {formData.profilePicture && (
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, profilePicture: '' }))}
                  className="btn btn-outline"
                  style={{ padding: '0.55rem 0.9rem', fontSize: '0.85rem', color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.35)' }}
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          {saveMessage && (
            <div style={{
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#34d399',
              padding: '0.85rem 1rem',
              borderRadius: '0.65rem',
              marginBottom: '1.5rem',
              fontSize: '0.9rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}>
              <CheckCircle2 size={18} />
              <span>{saveMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-6">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
              <div>
                <label className="form-label" style={{ color: '#94a3b8' }}>
                  {formData.role === 'ngo' ? 'Organization Name' : 'Full Name / Organization'}
                </label>
                <div style={{ position: 'relative' }}>
                  <div style={{ position: 'absolute', top: '50%', left: '12px', transform: 'translateY(-50%)', color: 'var(--primary)' }}>
                    <User size={17} />
                  </div>
                  <input
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '2.5rem' }}
                    required
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="form-label" style={{ color: '#94a3b8' }}>Contact Phone Number</label>
                <div style={{ position: 'relative' }}>
                  <div style={{ position: 'absolute', top: '50%', left: '12px', transform: 'translateY(-50%)', color: 'var(--primary)' }}>
                    <Phone size={17} />
                  </div>
                  <input
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '2.5rem' }}
                    required
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
              <div>
                <label className="form-label" style={{ color: '#94a3b8' }}>Registered Email</label>
                <div style={{ position: 'relative' }}>
                  <div style={{ position: 'absolute', top: '50%', left: '12px', transform: 'translateY(-50%)', color: '#64748b' }}>
                    <Mail size={17} />
                  </div>
                  <input
                    type="email"
                    className="form-input"
                    style={{ paddingLeft: '2.5rem', opacity: 0.7, cursor: 'not-allowed' }}
                    value={formData.email}
                    disabled
                  />
                </div>
              </div>

              <div>
                <label className="form-label" style={{ color: '#94a3b8' }}>Account Role & Status</label>
                <div style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '0.5rem',
                  border: '1px solid var(--border)',
                  background: 'var(--bg-color)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '0.95rem'
                }}>
                  <span className="flex items-center gap-2 font-semibold">
                    <ShieldCheck size={17} className="text-primary" />
                    {formData.role ? formData.role.toUpperCase() : 'USER'}
                  </span>
                  {formData.createdAt && (
                    <span className="text-xs text-muted">Joined {new Date(formData.createdAt).toLocaleDateString()}</span>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
              <button type="submit" className="btn btn-primary" disabled={isSaving} style={{ padding: '0.85rem 1.75rem', fontSize: '0.98rem', opacity: isSaving ? 0.7 : 1 }}>
                <Save size={18} />
                {isSaving ? 'Saving Changes...' : 'Save Configuration'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export function DashboardLayout({ user, role, children, activeTab, setActiveTab, headerExtra }) {
  const navigate = useNavigate();

  const getNavClass = (tabName) => `nav-item ${activeTab === tabName ? 'active' : ''}`;

  return (
    <div className="h-screen flex overflow-hidden" style={{ background: 'var(--bg-color)' }}>
      {/* Sidebar */}
      <aside className="dashboard-sidebar">
        <div className="dashboard-brand">
          <div style={{ padding: '0.35rem', borderRadius: '0.65rem', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <img src="/icon.png" alt="Annathan Logo" style={{ width: '30px', height: '30px', objectFit: 'contain' }} />
          </div>
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.2 }}>Annathan</h2>
          </div>
        </div>

        <nav style={{ flex: 1, padding: '1.5rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', position: 'relative', zIndex: 1 }}>
          <div className="nav-section-label">Navigation</div>

          <button onClick={() => setActiveTab('home')} className={getNavClass('home')}>
            <Activity size={19} /> Overview
          </button>

          {role === 'donor' && (
            <button onClick={() => setActiveTab('donate')} className={getNavClass('donate')}>
              <Package size={19} /> Donate Food
            </button>
          )}

          {role === 'ngo' && (
            <>
              <button onClick={() => setActiveTab('hq')} className={getNavClass('hq')}>
                <MapPin size={19} /> Location
              </button>
              <button onClick={() => setActiveTab('donations')} className={getNavClass('donations')}>
                <Package size={19} /> Donations
              </button>
            </>
          )}

          {role === 'admin' && (
            <>
              <button onClick={() => setActiveTab('users')} className={getNavClass('users')}>
                <Users size={19} /> Network & NGOs
              </button>
              <button onClick={() => setActiveTab('admins')} className={getNavClass('admins')}>
                <ShieldCheck size={19} /> Manage Admins
              </button>
            </>
          )}

          <button onClick={() => setActiveTab('profile')} className={getNavClass('profile')}>
            <Settings size={19} /> Profile Settings
          </button>
        </nav>

        <div style={{ padding: '1.25rem 1rem', borderTop: '1px solid var(--border)', position: 'relative', zIndex: 1 }}>
          <button
            onClick={() => { localStorage.removeItem('user'); navigate('/login'); }}
            className="nav-signout"
          >
            <LogOut size={19} /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <header className="dashboard-header">
          <div className="flex items-center gap-4">
            <h2 className="font-bold text-xl" style={{ letterSpacing: '-0.01em' }}>
              {user ? `${user.name}` : 'Loading...'}
            </h2>
            <span className="role-pill">{role.toUpperCase()}</span>
          </div>
          <div className="flex items-center gap-4">
            {headerExtra}
            <button
              onClick={() => setActiveTab('profile')}
              title="Profile Settings"
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 'bold',
                overflow: 'hidden',
                padding: 0,
                border: '2px solid rgba(16, 185, 129, 0.45)',
                boxShadow: '0 0 12px rgba(16, 185, 129, 0.2)',
                cursor: 'pointer'
              }}
            >
              {user && user.profilePicture ? <img src={user.profilePicture} alt="User" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : role.charAt(0).toUpperCase()}
            </button>
          </div>
        </header>

        <main style={{ padding: '2rem', flex: 1, overflowY: 'auto' }}>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}

export const DonorDashboard = () => {
  const [activeTab, setActiveTab] = useState('home');
  const [user, setUser] = useState(null);
  const [history, setHistory] = useState([]);
  const [now, setNow] = useState(() => new Date());

  // Default Map center (Chennai, default zoom)
  const [position, setPosition] = useState({ lat: 13.0827, lng: 80.2707 });
  const [formData, setFormData] = useState({ foodType: '', quantity: '', address: '', description: '', timeLimit: '', image: '' });

  const handleDonationPhoto = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => { setFormData({ ...formData, image: reader.result }); }
      reader.readAsDataURL(file);
    }
  };

  const fetchHistory = async (donorId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/donations/history?donorId=${donorId}`);
      if (res.ok) {
        setHistory(await res.json());
        setNow(new Date());
      }
    } catch (e) { }
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const savedUser = JSON.parse(localStorage.getItem('user') || '{}');
    if (savedUser.id) {
      setUser(savedUser);
      syncUserProfile(savedUser, setUser);
      fetchHistory(savedUser.id);
    }
  }, [activeTab]);

  useEffect(() => {
    if (!user?.id) return;
    const hasNewlyExpiredAccepted = history.some(d => d.status === 'accepted' && isDonationExpired(d, now));
    if (hasNewlyExpiredAccepted) {
      fetchHistory(user.id);
    }
  }, [now, history, user?.id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!position) return alert("Please drop a pin on the map!");

    const isEdit = !!formData._id;
    const url = isEdit ? `${API_BASE_URL}/api/donations/${formData._id}/edit` : `${API_BASE_URL}/api/donations`;
    const method = isEdit ? 'PUT' : 'POST';

    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, donorId: user.id, lat: position.lat, lng: position.lng })
      });
      if (response.ok) {
        const data = await response.json();
        if (isEdit) {
          alert("✅ Donation details updated successfully!");
        } else {
          if (!data.assignedNgoId) {
            alert("⚠️ NOTICE: There are currently no NGOs available within a 50km radius. Your request will remain active in the system till one becomes available.");
          } else {
            alert(`✅ SUCCESS! Your request has been assigned to the nearest NGO within 50km. If they pass, our AI will automatically route it to the next nearest partner!`);
          }
        }

        setFormData({ foodType: '', quantity: '', address: '', description: '', timeLimit: '', image: '' });
        fetchHistory(user.id);
        setActiveTab('home');
      }
    } catch (err) {
      alert('Error processing donation');
    }
  };

  const deleteDonation = async (id) => {
    if (!window.confirm("Are you sure you want to remove this donation request?")) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/donations/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchHistory(user.id);
        alert("Donation removed.");
      } else {
        const data = await res.json();
        alert(data.message || "Failed to delete.");
      }
    } catch (e) { }
  };

  const startEdit = (donation) => {
    setFormData({ ...donation });
    setPosition({ lat: donation.location.coordinates[1], lng: donation.location.coordinates[0] });
    setActiveTab('donate');
  };

  return (
    <DashboardLayout user={user} role="donor" activeTab={activeTab} setActiveTab={setActiveTab}>

      {activeTab === 'home' && (
        <div>
          <div style={{ marginBottom: '2.5rem' }}>
            <h2 className="font-bold text-2xl mb-2">Impact Dashboard</h2>
            <p className="text-muted">Tracking your contribution toward ending hunger in your local community.</p>
          </div>

          <Row gutter={[16, 16]} style={{ marginBottom: '2.25rem' }}>
            <Col xs={24} md={12}>
              <Card
                variant="outlined"
                style={{
                  borderTop: '3px solid #3b82f6',
                  background: 'linear-gradient(155deg, rgba(22, 33, 54, 0.95) 0%, rgba(15, 23, 42, 0.98) 70%, rgba(59, 130, 246, 0.14) 100%)',
                  height: '100%'
                }}
              >
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-xs font-semibold text-muted mb-1" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>Completed Impact</p>
                    <h2 style={{ color: '#60a5fa', fontSize: '1.25rem', fontWeight: 600 }}>Total Donations</h2>
                  </div>
                  <div className="flex items-center gap-4">
                    <h2 style={{ color: '#60a5fa', fontSize: '2.25rem', fontWeight: 700 }}>{history.filter(d => d.status === 'completed').length}</h2>
                    <div style={{ padding: '0.7rem', borderRadius: '0.75rem', background: 'rgba(59, 130, 246, 0.12)', color: '#60a5fa' }}>
                      <Trophy size={22} />
                    </div>
                  </div>
                </div>
              </Card>
            </Col>

            <Col xs={24} md={12}>
              <Card
                variant="outlined"
                style={{
                  borderTop: '3px solid #f59e0b',
                  background: 'linear-gradient(155deg, rgba(22, 33, 54, 0.95) 0%, rgba(15, 23, 42, 0.98) 70%, rgba(245, 158, 11, 0.14) 100%)',
                  height: '100%'
                }}
              >
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-xs font-semibold text-muted mb-1" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>In Progress</p>
                    <h2 style={{ color: '#fbbf24', fontSize: '1.25rem', fontWeight: 600 }}>Active Donations</h2>
                  </div>
                  <div className="flex items-center gap-4">
                    <h2 style={{ color: '#fbbf24', fontSize: '2.25rem', fontWeight: 700 }}>
                      {history.filter(d => (d.status === 'accepted' || d.status === 'pending') && !isDonationExpired(d, now)).length}
                    </h2>
                    <div style={{ padding: '0.7rem', borderRadius: '0.75rem', background: 'rgba(245, 158, 11, 0.12)', color: '#fbbf24' }}>
                      <Package size={22} />
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
          </Row>

          <div className="flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 className="font-bold text-xl">Your Recent Donations</h3>
              <p className="text-xs text-muted">Track live assignment, pickup status, and past deliveries</p>
            </div>
            <Button
              onClick={() => fetchHistory(user.id)}
              icon={<RefreshCw size={14} />}
            >
              Refresh
            </Button>
          </div>

          {history.length === 0 ? (
            <div style={{ padding: '3rem 1rem', display: 'flex', justifyContent: 'center' }}>
              <Empty description={<span className="text-muted">You haven&apos;t made any donations yet.</span>} />
            </div>
          ) : (
            <Row gutter={[16, 16]}>
              {history.map(d => {
                const expired = d.status === 'expired' || ((d.status === 'pending' || d.status === 'accepted') && isDonationExpired(d, now));
                const isCompleted = d.status === 'completed';
                const isActiveAccepted = d.status === 'accepted' && !expired;
                const isFailedAfterAccept = d.status === 'expired' || (d.status === 'accepted' && expired);

                const topAccent =
                  isActiveAccepted ? '#10b981'
                    : isCompleted ? '#3b82f6'
                      : (expired || d.allRejected ? '#ef4444' : '#f59e0b');
                const tagColor =
                  isActiveAccepted ? 'success'
                    : isCompleted ? 'blue'
                      : (expired || d.allRejected ? 'error' : 'warning');
                const statusLabel =
                  isActiveAccepted ? 'ACCEPTED'
                    : isCompleted ? 'COMPLETED'
                      : (expired ? 'EXPIRED' : (d.allRejected ? 'REJECTED' : 'PENDING'));

                return (
                  <Col xs={24} md={12} lg={8} key={d._id}>
                    <Card
                      variant="outlined"
                      style={{
                        height: '100%',
                        borderTop: `3px solid ${topAccent}`,
                        background: 'linear-gradient(160deg, rgba(22, 33, 54, 0.92) 0%, rgba(15, 23, 42, 0.96) 100%)',
                        display: 'flex',
                        flexDirection: 'column'
                      }}
                      styles={{
                        body: {
                          flex: 1,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '0.85rem',
                          padding: '1.25rem'
                        }
                      }}
                    >
                      <div>
                        <div className="flex justify-between items-start gap-2 mb-3">
                          <div className="flex items-center gap-3" style={{ minWidth: 0 }}>
                            {d.image ? (
                              <img src={d.image} alt="Food" style={{ width: '52px', height: '52px', borderRadius: '0.5rem', objectFit: 'cover', flexShrink: 0 }} />
                            ) : (
                              <div style={{ width: '52px', height: '52px', borderRadius: '0.5rem', background: 'var(--bg-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', flexShrink: 0 }}>
                                <Package size={20} />
                              </div>
                            )}
                            <div style={{ minWidth: 0 }}>
                              <h4 className="font-bold truncate">{d.foodType}</h4>
                              <p className="text-xs text-muted">{d.quantity}</p>
                            </div>
                          </div>
                          <Tag color={tagColor} style={{ margin: 0, fontWeight: 700, flexShrink: 0 }}>
                            {statusLabel}
                          </Tag>
                        </div>

                        <p className="text-xs text-muted mb-1">
                          <strong>Status:</strong>{' '}
                          {isActiveAccepted ? 'Assigned & En Route'
                            : isCompleted ? 'Completed'
                              : isFailedAfterAccept ? 'Accepted by NGO, not collected before time limit'
                                : expired ? 'Time Limit Reached'
                                  : d.allRejected ? 'Rejected by all nearby NGOs' : 'Awaiting NGO Acceptance'}
                        </p>

                        {isActiveAccepted && d.timeLimit && (
                          <p className="text-xs text-muted mb-1 flex items-center gap-2">
                            <Clock size={13} className="text-primary inline flex-shrink-0" />
                            <span><strong>Pickup Deadline:</strong> <CountdownTimer expiryString={d.timeLimit} /></span>
                          </p>
                        )}

                        {d.status === 'completed' && (
                          <p className="text-xs text-muted mb-1 flex items-center gap-2">
                            <Clock size={13} className="text-primary inline flex-shrink-0" />
                            <span><strong>Collected:</strong> {new Date(d.collectedAt || d.updatedAt || d.createdAt).toLocaleString()}</span>
                          </p>
                        )}

                        {d.allRejected && (
                          <div style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', padding: '0.65rem', borderRadius: '0.5rem', marginTop: '0.5rem', fontSize: '0.78rem', display: 'flex', alignItems: 'flex-start', gap: '0.4rem' }}>
                            <Bell size={14} className="flex-shrink-0 mt-1" />
                            <span>All nearby NGOs passed. Edit details or increase quantity to attract more help.</span>
                          </div>
                        )}

                        {d.claimedBy && (
                          <div style={{ background: 'var(--bg-color)', padding: '0.65rem', borderRadius: '0.5rem', marginTop: '0.5rem', border: '1px solid var(--border)' }}>
                            <p className="text-xs font-bold text-primary mb-1">Claimed By: {d.claimedBy.name}</p>
                            <p className="text-xs text-muted">Phone: {d.claimedBy.phone || 'N/A'}</p>
                            <p className="text-xs text-muted truncate">Email: {d.claimedBy.email}</p>
                          </div>
                        )}
                      </div>

                      {d.status === 'pending' && !expired && (
                        <div className="flex justify-between items-center" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--border)' }}>
                          {!d.allRejected ? (
                            <Button type="link" size="small" style={{ padding: 0, fontWeight: 600 }} onClick={() => startEdit(d)}>
                              Edit Request
                            </Button>
                          ) : <span />}
                          <Button
                            type="text"
                            danger
                            size="small"
                            icon={<Trash2 size={14} />}
                            onClick={() => deleteDonation(d._id)}
                          >
                            Remove
                          </Button>
                        </div>
                      )}
                    </Card>
                  </Col>
                );
              })}
            </Row>
          )}
        </div>
      )}

      {activeTab === 'donate' && (
        <div>
          <div style={{ marginBottom: '1.75rem' }}>
            <h3 className="font-bold text-2xl mb-1">{formData._id ? 'Edit Your Donation' : 'Post a New Food Donation'}</h3>
            <p className="text-muted text-sm">{formData._id ? 'Update the details of your active donation request.' : 'Tap on the map on the left exactly where the food is. Our AI will automatically assign it to the nearest NGO base.'}</p>
          </div>

          <form onSubmit={handleSubmit}>
            <Row gutter={[24, 24]} align="stretch">
              {/* LEFT HALF: FULL MAP */}
              <Col xs={24} lg={12} style={{ display: 'flex' }}>
                <div style={{ width: '100%', minHeight: '480px', height: '100%', borderRadius: '0.75rem', overflow: 'hidden', border: '1px solid var(--border)', position: 'relative' }}>
                  <CurrentLocationMapButton onLocate={setPosition} />
                  <MapContainer center={[position.lat, position.lng]} zoom={11} style={{ height: '100%', width: '100%', minHeight: '480px' }}>
                    <TileLayer
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    />
                    <LocationPicker position={position} setPosition={setPosition} />
                  </MapContainer>
                </div>
              </Col>

              {/* RIGHT HALF: FORM ELEMENTS */}
              <Col xs={24} lg={12}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem', height: '100%', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                    <div>
                      <label className="form-label text-primary">Food Type (e.g. Vegetarian Meals, Raw Groceries)</label>
                      <input type="text" className="form-input" placeholder="e.g. Vegetarian Meals" required value={formData.foodType} onChange={e => setFormData({ ...formData, foodType: e.target.value })} />
                    </div>

                    <Row gutter={[16, 16]}>
                      <Col xs={24} sm={12}>
                        <label className="form-label text-primary">Quantity</label>
                        <input type="text" className="form-input" placeholder="e.g. 50 Servings" required value={formData.quantity} onChange={e => setFormData({ ...formData, quantity: e.target.value })} />
                      </Col>
                      <Col xs={24} sm={12}>
                        <label className="form-label text-primary">Full Address Text</label>
                        <input type="text" className="form-input" placeholder="Street, landmark, city" required value={formData.address} onChange={e => setFormData({ ...formData, address: e.target.value })} />
                      </Col>
                    </Row>

                    <div>
                      <label className="form-label text-primary">Description / Instructions</label>
                      <input type="text" className="form-input" placeholder="Pickup notes, packaging details, etc." value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} />
                    </div>

                    <div>
                      <label className="form-label text-primary">Auto-Expires At (Time Limit)</label>
                      <div style={{ position: 'relative' }}>
                        <input
                          type="datetime-local"
                          className="form-input"
                          required
                          value={formData.timeLimit}
                          onChange={e => setFormData({ ...formData, timeLimit: e.target.value })}
                          style={{ color: 'var(--text-main)', display: 'block', paddingRight: '2.75rem' }}
                        />
                        <Calendar
                          size={18}
                          style={{
                            position: 'absolute',
                            right: '12px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            color: '#34d399',
                            pointerEvents: 'none'
                          }}
                        />
                      </div>
                    </div>

                    <div style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px dashed var(--border)', borderRadius: '0.75rem', padding: '1.15rem' }}>
                      <div className="flex justify-between items-center gap-3" style={{ flexWrap: 'wrap' }}>
                        <div>
                          <h4 className="font-bold text-sm mb-1">Food Photo / Proof</h4>
                          <p className="text-xs text-muted">Upload a clear photo to help NGOs identify and prioritize.</p>
                        </div>
                        <label className="btn btn-outline" style={{ cursor: 'pointer', padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
                          Choose Photo
                          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleDonationPhoto} />
                        </label>
                      </div>
                      {formData.image && (
                        <div style={{ position: 'relative', width: '160px', height: '110px', borderRadius: '0.5rem', overflow: 'hidden', marginTop: '0.85rem' }}>
                          <img src={formData.image} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          <button type="button" onClick={() => setFormData({ ...formData, image: '' })} style={{ position: 'absolute', top: '5px', right: '5px', background: 'rgba(0,0,0,0.65)', color: 'white', border: 'none', borderRadius: '50%', width: '24px', height: '24px', cursor: 'pointer' }}>×</button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <button type="submit" className="btn btn-primary flex-1" style={{ padding: '0.95rem', fontSize: '1rem' }}>
                      <Crosshair size={18} /> {formData._id ? 'Update Donation Details' : 'Auto-Detect Nearest NGO & Submit'}
                    </button>
                    {formData._id && (
                      <button type="button" onClick={() => { setFormData({ foodType: '', quantity: '', address: '', description: '', timeLimit: '', image: '' }); setActiveTab('home'); }} className="btn btn-outline" style={{ padding: '0.95rem' }}>
                        Discard Changes
                      </button>
                    )}
                  </div>
                </div>
              </Col>
            </Row>
          </form>
        </div>
      )}

      {activeTab === 'profile' && <ProfileTab user={user} setUser={setUser} />}

    </DashboardLayout>
  )
};

export const NgoDashboard = () => {
  const [activeTab, setActiveTab] = useState('home');
  const [liveFilter, setLiveFilter] = useState('All');
  const [user, setUser] = useState(null);
  const [isOnline, setIsOnline] = useState(true);

  const [activeDonations, setActiveDonations] = useState([]);
  const [pastDonations, setPastDonations] = useState([]);
  const [now, setNow] = useState(() => new Date());

  // NGO Base Coordinates
  const [hqPosition, setHqPosition] = useState({ lat: 13.0827, lng: 80.2707 });

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const fetchUser = async () => {
      const savedUser = JSON.parse(localStorage.getItem('user') || '{}');
      if (savedUser.id) {
        setUser(savedUser);
        setIsOnline(savedUser.isOnline !== false);
        // Refresh online status and profile from backend
        const synced = await syncUserProfile(savedUser, setUser);
        if (synced && typeof synced.isOnline === 'boolean') {
          setIsOnline(synced.isOnline);
        }

        if (savedUser.location && savedUser.location.coordinates) {
          setHqPosition({
            lng: savedUser.location.coordinates[0] || 80.2707,
            lat: savedUser.location.coordinates[1] || 13.0827
          });
        }
        // Refetch
        fetchDonationsData(savedUser);
      }
    };
    fetchUser();
  }, [activeTab]);

  const toggleOnlineStatus = async () => {
    if (!user) return;
    const nextStatus = !isOnline;
    setIsOnline(nextStatus);
    const updatedUser = { ...user, isOnline: nextStatus };
    setUser(updatedUser);
    localStorage.setItem('user', JSON.stringify(updatedUser));

    try {
      await fetch(`${API_BASE_URL}/api/users/${user.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isOnline: nextStatus })
      });
    } catch (e) {
      console.error('Failed to update status', e);
    }
  };

  const fetchDonationsData = async (userObj) => {
    try {
      const lng = userObj.location?.coordinates[0] || hqPosition.lng;
      const lat = userObj.location?.coordinates[1] || hqPosition.lat;

      // 1. Fetch pending requests mapped to this NGO (AI MATCHED or NEARBY)
      const resPending = await fetch(`${API_BASE_URL}/api/donations?ngoId=${userObj.id}&lat=${lat}&lng=${lng}`);
      if (resPending.ok) setActiveDonations(await resPending.json());

      // 2. Fetch history (accepted/completed/rejected) where claimedBy = me
      const resPast = await fetch(`${API_BASE_URL}/api/donations/history?ngoId=${userObj.id}`);
      if (resPast.ok) setPastDonations(await resPast.json());
      setNow(new Date());

    } catch (e) { }
  };

  const updateDonationStatus = async (id, status) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/donations/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, ngoId: user.id })
      });
      const data = await response.json();
      if (!response.ok) {
        alert(data.message || 'Error updating status');
      }
      fetchDonationsData(user);
    } catch (e) {
      alert('Network error. Please try again.');
    }
  };

  const saveHqLocation = async () => {
    if (user && hqPosition) {
      await fetch(`${API_BASE_URL}/api/users/${user.id}/location`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: hqPosition.lat, lng: hqPosition.lng })
      });
      alert('HQ Coordinates Synced with AI Network!');

      // update local storage
      const u = { ...user };
      u.location = { type: 'Point', coordinates: [hqPosition.lng, hqPosition.lat] };
      localStorage.setItem('user', JSON.stringify(u));
    }
  };

  const totalOperationsCount = pastDonations.filter(d => d.status === 'completed').length;
  const pendingRequests = activeDonations.filter(d => !isDonationExpired(d, now));
  const activeOperations = pastDonations.filter(d => d.status === 'accepted' && !isDonationExpired(d, now));
  const completedOperations = pastDonations.filter(d => d.status === 'completed');

  useEffect(() => {
    if (!user?.id) return;
    const hasNewlyExpiredAccepted = pastDonations.some(d => d.status === 'accepted' && isDonationExpired(d, now));
    if (hasNewlyExpiredAccepted) {
      fetchDonationsData(user);
    }
  }, [now]);

  const liveOperations = [
    ...activeOperations.map(d => ({ ...d, _liveType: 'active' })),
    ...pendingRequests.map(d => ({ ...d, _liveType: 'pending' }))
  ];

  const filteredLiveOperations = liveOperations.filter(d => {
    if (liveFilter === 'Active') return d._liveType === 'active';
    if (liveFilter === 'Pending') return d._liveType === 'pending';
    return true;
  });

  const onlineToggleButton = (
    <button
      onClick={toggleOnlineStatus}
      title={isOnline ? 'Receiving Auto-Dispatches — Click to Go Offline' : 'Dispatch Paused — Click to Go Online'}
      style={{
        padding: '0.4rem 0.85rem',
        fontSize: '0.78rem',
        fontWeight: 700,
        borderRadius: '9999px',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        border: isOnline ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid rgba(239, 68, 68, 0.45)',
        background: isOnline ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
        color: isOnline ? '#34d399' : '#f87171',
        boxShadow: isOnline ? '0 0 12px rgba(16, 185, 129, 0.16)' : '0 0 12px rgba(239, 68, 68, 0.14)',
        transition: 'all 0.2s ease'
      }}
    >
      <span style={{
        width: '8px',
        height: '8px',
        borderRadius: '50%',
        background: isOnline ? '#10b981' : '#ef4444',
        boxShadow: isOnline ? '0 0 8px #10b981' : '0 0 8px #ef4444'
      }} />
      <span>{isOnline ? 'ONLINE' : 'OFFLINE'}</span>
      <Power size={13} style={{ opacity: 0.85 }} />
    </button>
  );

  return (
    <DashboardLayout user={user} role="ngo" activeTab={activeTab} setActiveTab={setActiveTab} headerExtra={onlineToggleButton}>

      {activeTab === 'home' && (
        <div>
          <div style={{ marginBottom: '2rem' }}>
            <h3 className="font-bold text-2xl mb-2">Logistics Control</h3>
            <p className="text-muted">Managing incoming surplus food and tracking delivery operations.</p>
          </div>

          <Row gutter={[16, 16]} style={{ marginBottom: '2.25rem' }}>
            <Col xs={24} md={8}>
              <Card
                variant="outlined"
                hoverable
                onClick={() => setActiveTab('donations')}
                style={{
                  borderTop: '3px solid #a855f7',
                  background: 'linear-gradient(155deg, rgba(22, 33, 54, 0.95) 0%, rgba(15, 23, 42, 0.98) 70%, rgba(168, 85, 247, 0.14) 100%)',
                  height: '100%',
                  cursor: 'pointer'
                }}
              >
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-xs font-semibold text-muted mb-1" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>Completed</p>
                    <h2 style={{ color: '#c084fc', fontSize: '1.1rem', fontWeight: 600 }}>Total Operations</h2>
                  </div>
                  <h2 style={{ color: '#c084fc', fontSize: '2.1rem', fontWeight: 700 }}>{totalOperationsCount}</h2>
                </div>
              </Card>
            </Col>

            <Col xs={24} md={8}>
              <Card
                variant="outlined"
                hoverable
                onClick={() => setLiveFilter('Pending')}
                style={{
                  borderTop: '3px solid #f59e0b',
                  background: 'linear-gradient(155deg, rgba(22, 33, 54, 0.95) 0%, rgba(15, 23, 42, 0.98) 70%, rgba(245, 158, 11, 0.14) 100%)',
                  height: '100%',
                  cursor: 'pointer'
                }}
              >
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-xs font-semibold text-muted mb-1" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>Awaiting Action</p>
                    <h2 style={{ color: '#fbbf24', fontSize: '1.1rem', fontWeight: 600 }}>Pending Requests</h2>
                  </div>
                  <h2 style={{ color: '#fbbf24', fontSize: '2.1rem', fontWeight: 700 }}>{pendingRequests.length}</h2>
                </div>
              </Card>
            </Col>

            <Col xs={24} md={8}>
              <Card
                variant="outlined"
                hoverable
                onClick={() => setLiveFilter('Active')}
                style={{
                  borderTop: '3px solid #0ea5e9',
                  background: 'linear-gradient(155deg, rgba(22, 33, 54, 0.95) 0%, rgba(15, 23, 42, 0.98) 70%, rgba(14, 165, 233, 0.14) 100%)',
                  height: '100%',
                  cursor: 'pointer'
                }}
              >
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-xs font-semibold text-muted mb-1" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>In Progress</p>
                    <h2 style={{ color: '#38bdf8', fontSize: '1.1rem', fontWeight: 600 }}>Active Operations</h2>
                  </div>
                  <h2 style={{ color: '#38bdf8', fontSize: '2.1rem', fontWeight: 700 }}>{activeOperations.length}</h2>
                </div>
              </Card>
            </Col>
          </Row>

          <div className="flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 className="font-bold text-xl">Live Operations</h3>
              <p className="text-xs text-muted">Active pickups and pending auto-assigned requests</p>
            </div>
            <div className="flex items-center gap-3" style={{ flexWrap: 'wrap' }}>
              <Segmented
                options={['All', 'Pending', 'Active']}
                value={liveFilter}
                onChange={setLiveFilter}
              />
              <Button
                onClick={() => fetchDonationsData(user)}
                icon={<RefreshCw size={14} />}
              >
                Refresh
              </Button>
            </div>
          </div>

          {liveOperations.length === 0 ? (
            <div style={{ padding: '3.5rem 1rem', display: 'flex', justifyContent: 'center' }}>
              <Empty description={<span className="text-muted">No live operations at the moment. You&apos;re all caught up.</span>} />
            </div>
          ) : filteredLiveOperations.length === 0 ? (
            <div style={{ padding: '3.5rem 1rem', display: 'flex', justifyContent: 'center' }}>
              <Empty description={<span className="text-muted">No {liveFilter.toLowerCase()} operations right now.</span>} />
            </div>
          ) : (
            <Row gutter={[16, 16]}>
              {filteredLiveOperations.map(d => {
                const isActive = d._liveType === 'active';
                const expired = isDonationExpired(d, now);

                return (
                  <Col xs={24} md={12} lg={8} key={d._id}>
                    <Card
                      variant="outlined"
                      style={{
                        height: '100%',
                        borderTop: isActive ? '3px solid #0ea5e9' : '3px solid #f59e0b',
                        background: 'linear-gradient(160deg, rgba(22, 33, 54, 0.92) 0%, rgba(15, 23, 42, 0.96) 100%)',
                        display: 'flex',
                        flexDirection: 'column'
                      }}
                      styles={{
                        body: {
                          flex: 1,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '0.85rem',
                          padding: '1.25rem'
                        }
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <div className="flex justify-between items-start gap-2">
                          <div className="flex items-center gap-3" style={{ minWidth: 0 }}>
                            {d.image ? (
                              <img src={d.image} alt="Food" style={{ width: '52px', height: '52px', borderRadius: '0.5rem', objectFit: 'cover', flexShrink: 0 }} />
                            ) : (
                              <div style={{ width: '52px', height: '52px', borderRadius: '0.5rem', background: 'var(--bg-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', flexShrink: 0 }}>
                                <Package size={20} />
                              </div>
                            )}
                            <div style={{ minWidth: 0 }}>
                              <h4 className="font-bold truncate">{d.foodType}</h4>
                              <p className="text-xs text-muted">{d.quantity}</p>
                            </div>
                          </div>
                          <Tag color={isActive ? 'cyan' : 'orange'} style={{ margin: 0, fontWeight: 700, flexShrink: 0 }}>
                            {isActive ? 'ACTIVE / IN PROGRESS' : 'PENDING'}
                          </Tag>
                        </div>

                        <div>
                          <p className="text-xs text-muted truncate mb-1">
                            <MapPin size={13} className="inline mr-1 text-primary" /> {d.address}
                          </p>
                          {!isActive && (
                            <p className="text-xs text-muted truncate">
                              Instructions: {d.description || 'None'}
                            </p>
                          )}
                        </div>

                        <div style={{ height: '130px', width: '100%', borderRadius: '0.5rem', overflow: 'hidden', border: '1px solid var(--border)' }}>
                          <MapContainer center={[d.location.coordinates[1], d.location.coordinates[0]]} zoom={13} style={{ height: '100%', width: '100%' }} zoomControl={false} dragging={false} scrollWheelZoom={false}>
                            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                            <Marker position={[d.location.coordinates[1], d.location.coordinates[0]]} icon={customIcon} />
                          </MapContainer>
                        </div>

                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-1 text-xs font-semibold" style={{ color: expired ? '#ef4444' : (isActive ? '#38bdf8' : '#fbbf24') }}>
                            <Clock size={14} />
                            {isActive
                              ? (expired ? 'EXPIRED' : <CountdownTimer expiryString={d.timeLimit} />)
                              : <CountdownTimer expiryString={d.timeLimit} />}
                          </div>
                          <Button
                            type="link"
                            size="small"
                            style={{ padding: 0, fontWeight: 600 }}
                            onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=${d.location.coordinates[1]},${d.location.coordinates[0]}`, '_blank')}
                          >
                            Maps
                          </Button>
                        </div>
                      </div>

                      {isActive ? (
                        <div className="flex gap-2" style={{ paddingTop: '0.5rem', borderTop: '1px solid var(--border)' }}>
                          <Button
                            onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=${d.location.coordinates[1]},${d.location.coordinates[0]}`, '_blank')}
                            icon={<MapIcon size={14} />}
                            style={{ flex: 1 }}
                          >
                            Directions
                          </Button>
                          <Button
                            type="primary"
                            disabled={expired}
                            onClick={() => updateDonationStatus(d._id, 'completed')}
                            style={{ flex: 1, background: expired ? undefined : '#0ea5e9', borderColor: expired ? undefined : '#0ea5e9' }}
                          >
                            {expired ? 'Expired' : 'Mark Completed'}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex gap-2" style={{ paddingTop: '0.5rem', borderTop: '1px solid var(--border)' }}>
                          <Button
                            danger
                            onClick={() => updateDonationStatus(d._id, 'rejected')}
                            style={{ flex: 1 }}
                          >
                            Pass
                          </Button>
                          <Button
                            type="primary"
                            onClick={() => updateDonationStatus(d._id, 'accepted')}
                            disabled={expired}
                            style={{ flex: 1 }}
                          >
                            {expired ? 'Expired' : 'Accept Request'}
                          </Button>
                        </div>
                      )}
                    </Card>
                  </Col>
                );
              })}
            </Row>
          )}
        </div>
      )}

      {activeTab === 'hq' && (
        <div className="card">
          <h3 className="font-bold text-lg mb-1">Set Your Location</h3>
          <p className="text-muted mb-4 text-sm">Your exact coordinates below would be used to route the nearest donor packages directly to your dashboard.</p>

          <div style={{ height: '400px', width: '100%', borderRadius: '0.5rem', overflow: 'hidden', border: '1px solid var(--border)', marginBottom: '1.5rem', position: 'relative' }}>
            <CurrentLocationMapButton onLocate={setHqPosition} />
            <MapContainer center={[hqPosition.lat, hqPosition.lng]} zoom={12} style={{ height: '100%', width: '100%' }}>
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />
              <LocationPicker position={hqPosition} setPosition={setHqPosition} />
            </MapContainer>
          </div>

          <div className="flex justify-between items-center">
            <button onClick={saveHqLocation} className="btn btn-primary" style={{ padding: '0.85rem 2rem', fontWeight: 'bold' }}>Sync Location with Backend</button>
          </div>
        </div>
      )}

      {activeTab === 'donations' && (
        <div>
          <div className="flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 className="font-bold text-2xl mb-1">Past Operations History</h3>
              <p className="text-xs text-muted">Completed food rescues and handover records</p>
            </div>
            <Button
              onClick={() => fetchDonationsData(user)}
              icon={<RefreshCw size={14} />}
            >
              Refresh
            </Button>
          </div>

          {completedOperations.length === 0 ? (
            <div style={{ padding: '3.5rem 1rem', display: 'flex', justifyContent: 'center' }}>
              <Empty description={<span className="text-muted">No completed donation history found.</span>} />
            </div>
          ) : (
            <Row gutter={[16, 16]}>
              {completedOperations.map(d => (
                <Col xs={24} md={12} lg={8} key={d._id}>
                  <Card
                    variant="outlined"
                    style={{
                      height: '100%',
                      borderTop: '3px solid #a855f7',
                      background: 'linear-gradient(160deg, rgba(22, 33, 54, 0.92) 0%, rgba(15, 23, 42, 0.96) 100%)',
                      display: 'flex',
                      flexDirection: 'column'
                    }}
                    styles={{
                      body: {
                        flex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        padding: '1.25rem'
                      }
                    }}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', minWidth: 0 }}>
                        {d.image ? (
                          <img src={d.image} alt="Food" style={{ width: '50px', height: '50px', borderRadius: '0.5rem', objectFit: 'cover', border: '1px solid var(--border)', flexShrink: 0 }} />
                        ) : (
                          <div style={{ width: '50px', height: '50px', borderRadius: '0.5rem', background: 'var(--bg-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', flexShrink: 0 }}>
                            <Package size={20} />
                          </div>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <h4 className="font-bold truncate">{d.foodType}</h4>
                          <Tag color="blue" style={{ marginTop: '0.2rem', fontWeight: 600 }}>Qty: {d.quantity}</Tag>
                        </div>
                      </div>
                      <Tag color="success" style={{ margin: 0, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                        <CheckCircle2 size={12} /> COMPLETED
                      </Tag>
                    </div>

                    <p className="text-xs text-muted truncate"><MapPin size={13} className="inline mr-1 text-primary" /> {d.address}</p>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', paddingTop: '0.65rem', borderTop: '1px solid var(--border)', fontSize: '0.78rem' }}>
                      <div className="flex items-center gap-2 text-muted">
                        <Clock size={13} className="text-primary flex-shrink-0" />
                        <span className="truncate"><strong>Collected:</strong> {new Date(d.collectedAt || d.updatedAt || d.createdAt).toLocaleString()}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted">
                        <Mail size={13} className="text-blue-400 flex-shrink-0" />
                        <span className="truncate"><strong>Email:</strong> <span className="text-blue-300 font-semibold">{d.donorId?.email || 'N/A'}</span></span>
                      </div>
                      {d.donorId?.name && (
                        <div className="flex items-center gap-2 text-muted">
                          <Users size={13} className="text-emerald-400 flex-shrink-0" />
                          <span className="truncate"><strong>Donor:</strong> {d.donorId.name}</span>
                        </div>
                      )}
                    </div>
                  </Card>
                </Col>
              ))}
            </Row>
          )}
        </div>
      )}

      {activeTab === 'profile' && <ProfileTab user={user} setUser={setUser} />}

    </DashboardLayout>
  )
};

export const AdminDashboard = () => {
  const [activeTab, setActiveTab] = useState('home');
  const [stats, setStats] = useState({ ngoCount: 0, pendingNgoCount: 0, donationCount: 0 });
  const [ngos, setNgos] = useState([]);
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('user') || '{}'));
  const [adminData, setAdminData] = useState({ name: '', email: '', password: '' });
  const [isAddingAdmin, setIsAddingAdmin] = useState(false);

  useEffect(() => {
    const savedUser = JSON.parse(localStorage.getItem('user') || '{}');
    if (savedUser.id) {
      setUser(savedUser);
      syncUserProfile(savedUser, setUser);
    }
    fetchStats();
    if (activeTab === 'home' || activeTab === 'users') fetchNgos();
  }, [activeTab]);

  const fetchStats = async () => {
    const res = await fetch(`${API_BASE_URL}/api/admin/stats`);
    if (res.ok) setStats(await res.json());
  };

  const fetchNgos = async () => {
    const res = await fetch(`${API_BASE_URL}/api/admin/ngos`);
    if (res.ok) setNgos(await res.json());
  };

  const approveNgo = async (id) => {
    const res = await fetch(`${API_BASE_URL}/api/admin/ngos/${id}/approve`, { method: 'PUT' });
    if (res.ok) {
      fetchNgos();
      fetchStats();
    }
  };

  const toggleBlock = async (id) => {
    await fetch(`${API_BASE_URL}/api/admin/ngos/${id}/toggle-block`, { method: 'PUT' });
    fetchNgos();
  };

  const deleteNgo = async (id, name) => {
    if (!window.confirm(`Are you sure you want to permanently delete "${name}"?`)) return;
    const res = await fetch(`${API_BASE_URL}/api/admin/ngos/${id}`, { method: 'DELETE' });
    if (res.ok) {
      fetchNgos();
      fetchStats();
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.message || 'Failed to delete NGO account.');
    }
  };

  const pendingNgos = ngos.filter(n => n.isApproved === false);
  const approvedNgos = ngos.filter(n => n.isApproved !== false);

  const renderNgoCard = (ngo) => {
    const isPendingApproval = ngo.isApproved === false;
    const topAccent = isPendingApproval ? '#eab308' : (ngo.isBlocked ? '#ef4444' : '#10b981');
    const iconBg = isPendingApproval ? 'rgba(234, 179, 8, 0.14)' : (ngo.isBlocked ? 'rgba(239, 68, 68, 0.12)' : 'rgba(16, 185, 129, 0.12)');
    const iconColor = isPendingApproval ? '#facc15' : (ngo.isBlocked ? '#f87171' : '#34d399');

    return (
      <Col xs={24} md={12} lg={8} key={ngo._id}>
        <Card
          variant="outlined"
          style={{
            height: '100%',
            borderTop: `3px solid ${topAccent}`,
            background: 'linear-gradient(160deg, rgba(22, 33, 54, 0.92) 0%, rgba(15, 23, 42, 0.96) 100%)',
            display: 'flex',
            flexDirection: 'column'
          }}
          styles={{
            body: {
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '0.85rem',
              padding: '1.25rem'
            }
          }}
        >
          <div>
            <div className="flex justify-between items-start gap-2 mb-3">
              <div className="flex items-center gap-3" style={{ minWidth: 0 }}>
                <div style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '0.65rem',
                  background: iconBg,
                  color: iconColor,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Users size={20} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h4 className="font-bold truncate">{ngo.name}</h4>
                  <p className="text-xs text-muted">Partner NGO</p>
                </div>
              </div>
              <Tag color={isPendingApproval ? 'warning' : (ngo.isBlocked ? 'error' : 'success')} style={{ margin: 0, fontWeight: 700, flexShrink: 0 }}>
                {isPendingApproval ? 'PENDING APPROVAL' : (ngo.isBlocked ? 'BLOCKED' : 'ACTIVE')}
              </Tag>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.8rem' }}>
              <div className="flex items-center gap-2 text-muted">
                <Mail size={14} className="text-blue-400 flex-shrink-0" />
                <span className="truncate">{ngo.email}</span>
              </div>
              <div className="flex items-center gap-2 text-muted">
                <Phone size={14} className="text-emerald-400 flex-shrink-0" />
                <span>{ngo.phone || 'No Phone'}</span>
              </div>
              <div className="flex items-center gap-2 text-muted">
                <MapPin size={14} className="text-primary flex-shrink-0" />
                <span>
                  {ngo.location?.coordinates?.length === 2
                    ? `HQ Set (${ngo.location.coordinates[1].toFixed(3)}, ${ngo.location.coordinates[0].toFixed(3)})`
                    : 'HQ Coordinates Not Set'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex gap-2" style={{ paddingTop: '0.65rem', borderTop: '1px solid var(--border)' }}>
            {isPendingApproval ? (
              <Button
                type="primary"
                icon={<CheckCircle2 size={15} />}
                onClick={() => approveNgo(ngo._id)}
                style={{ flex: 1, fontWeight: 600 }}
              >
                Approve NGO
              </Button>
            ) : (
              <Button
                type={ngo.isBlocked ? 'primary' : 'default'}
                danger={!ngo.isBlocked}
                onClick={() => toggleBlock(ngo._id)}
                style={{ flex: 1, fontWeight: 600 }}
              >
                {ngo.isBlocked ? 'Unblock NGO' : 'Block & Suspend'}
              </Button>
            )}
            <Button
              danger
              icon={<Trash2 size={15} />}
              onClick={() => deleteNgo(ngo._id, ngo.name)}
              title="Delete NGO Account"
              style={{ fontWeight: 600 }}
            >
              Delete
            </Button>
          </div>
        </Card>
      </Col>
    );
  };

  const handleAddAdmin = async (e) => {
    e.preventDefault();
    setIsAddingAdmin(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/add-admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(adminData)
      });
      const data = await res.json();
      if (res.ok) {
        alert("Admin account authorized and created successfully!");
        setAdminData({ name: '', email: '', password: '' });
      } else {
        alert(data.message || "Failed to add admin");
      }
    } catch (err) {
      alert("Network error while adding admin.");
    } finally {
      setIsAddingAdmin(false);
    }
  };

  return (
    <DashboardLayout user={user} role="admin" activeTab={activeTab} setActiveTab={setActiveTab}>
      {activeTab === 'home' && (
        <div>
          <div style={{ marginBottom: '2rem' }}>
            <h3 className="font-bold text-2xl mb-2">Platform Overview</h3>
            <p className="text-muted">Real-time monitoring of Annathan&apos;s anti-hunger network and logistics.</p>
          </div>

          <Row gutter={[16, 16]} style={{ marginBottom: '2.25rem' }}>
            <Col xs={24} md={8}>
              <Card
                variant="outlined"
                style={{
                  borderTop: '3px solid #f97316',
                  background: 'linear-gradient(155deg, rgba(22, 33, 54, 0.95) 0%, rgba(15, 23, 42, 0.98) 70%, rgba(249, 115, 22, 0.14) 100%)',
                  height: '100%'
                }}
              >
                <div className="flex justify-between items-start mb-4">
                  <div style={{ background: 'rgba(249, 115, 22, 0.12)', padding: '0.75rem', borderRadius: '0.75rem', color: '#fb923c' }}>
                    <Users size={24} />
                  </div>
                  <Tag color="orange" style={{ margin: 0, fontWeight: 700 }}>LIVE NETWORK</Tag>
                </div>
                <h3 className="text-muted text-sm font-semibold mb-1">Impact Partners</h3>
                <p className="text-4xl font-bold" style={{ color: '#fb923c' }}>{stats.ngoCount}</p>
                <p className="text-xs text-muted mt-2">
                  Verified NGOs actively collecting food
                  {stats.pendingNgoCount > 0 && (
                    <span style={{ color: '#facc15', fontWeight: 700, marginLeft: '0.4rem' }}>
                      • {stats.pendingNgoCount} pending approval
                    </span>
                  )}
                </p>
              </Card>
            </Col>

            <Col xs={24} md={8}>
              <Card
                variant="outlined"
                style={{
                  borderTop: '3px solid #06b6d4',
                  background: 'linear-gradient(155deg, rgba(22, 33, 54, 0.95) 0%, rgba(15, 23, 42, 0.98) 70%, rgba(6, 182, 212, 0.14) 100%)',
                  height: '100%'
                }}
              >
                <div className="flex justify-between items-start mb-4">
                  <div style={{ background: 'rgba(6, 182, 212, 0.12)', padding: '0.75rem', borderRadius: '0.75rem', color: '#22d3ee' }}>
                    <Heart size={24} />
                  </div>
                  <Tag color="cyan" style={{ margin: 0, fontWeight: 700 }}>TOTAL HELP</Tag>
                </div>
                <h3 className="text-muted text-sm font-semibold mb-1">Delivered Meals</h3>
                <p className="text-4xl font-bold" style={{ color: '#22d3ee' }}>{stats.donationCount}</p>
                <p className="text-xs text-muted mt-2">Successful handovers recorded</p>
              </Card>
            </Col>

            <Col xs={24} md={8}>
              <Card
                variant="outlined"
                hoverable
                onClick={() => setActiveTab('admins')}
                style={{
                  borderTop: '3px solid #a855f7',
                  cursor: 'pointer',
                  background: 'linear-gradient(155deg, rgba(22, 33, 54, 0.95) 0%, rgba(15, 23, 42, 0.98) 70%, rgba(168, 85, 247, 0.14) 100%)',
                  height: '100%'
                }}
              >
                <div className="flex justify-between items-start mb-4">
                  <div style={{ background: 'rgba(168, 85, 247, 0.12)', padding: '0.75rem', borderRadius: '0.75rem', color: '#c084fc' }}>
                    <ShieldCheck size={24} />
                  </div>
                  <Tag color="purple" style={{ margin: 0, fontWeight: 700 }}>SECURITY</Tag>
                </div>
                <h3 className="text-muted text-sm font-semibold mb-1">System Control</h3>
                <p className="text-4xl font-bold" style={{ color: '#c084fc' }}>Admins <ArrowRight size={24} className="inline" /></p>
                <p className="text-xs text-muted mt-2">Manage authorized access levels</p>
              </Card>
            </Col>
          </Row>

          <div className="flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 className="font-bold text-xl">Pending NGO Approvals</h3>
              <p className="text-xs text-muted">Review and approve newly registered partner organizations</p>
            </div>
            <Button onClick={fetchNgos} icon={<RefreshCw size={14} />}>
              Refresh
            </Button>
          </div>

          {pendingNgos.length === 0 ? (
            <div style={{ padding: '3rem 1rem', display: 'flex', justifyContent: 'center' }}>
              <Empty description={<span className="text-muted">No pending NGO approvals right now.</span>} />
            </div>
          ) : (
            <Row gutter={[16, 16]}>
              {pendingNgos.map(renderNgoCard)}
            </Row>
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <div>
          <div style={{ marginBottom: '1rem' }}>
            <h3 className="font-bold text-2xl mb-1">Global NGO Coverage Map</h3>
            <p className="text-muted text-sm">Visualizing all registered NGO Base Headquarters and their AI service coverage radius.</p>
          </div>

          <div style={{ height: '380px', width: '100%', borderRadius: '0.75rem', overflow: 'hidden', border: '1px solid var(--border)', marginBottom: '2.25rem' }}>
            <MapContainer center={[13.0827, 80.2707]} zoom={10} style={{ height: '100%', width: '100%' }}>
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
              {approvedNgos.filter(n => n.location && n.location.coordinates).map(ngo => (
                <Marker key={ngo._id} position={[ngo.location.coordinates[1], ngo.location.coordinates[0]]} icon={customIcon} />
              ))}
            </MapContainer>
          </div>

          <div className="flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 className="font-bold text-xl">NGO Directory &amp; Access Control</h3>
              <p className="text-xs text-muted">Manage approved partner organizations, suspension status, and deletion</p>
            </div>
            <Button onClick={fetchNgos} icon={<RefreshCw size={14} />}>
              Refresh
            </Button>
          </div>

          {approvedNgos.length === 0 ? (
            <div style={{ padding: '3rem 1rem', display: 'flex', justifyContent: 'center' }}>
              <Empty description={<span className="text-muted">No approved NGOs registered.</span>} />
            </div>
          ) : (
            <Row gutter={[16, 16]}>
              {approvedNgos.map(renderNgoCard)}
            </Row>
          )}
        </div>
      )}

      {activeTab === 'admins' && (
        <div style={{ maxWidth: '580px' }}>
          <div style={{ marginBottom: '1.75rem' }}>
            <h3 className="font-bold text-2xl mb-1">Create New Admin Account</h3>
            <p className="text-muted text-sm">Admins have full access to manage NGOs, block users, and monitor all donations. Exercise caution when adding new administrators.</p>
          </div>

          <form onSubmit={handleAddAdmin} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <label className="form-label text-primary">Full Name</label>
              <div style={{ position: 'relative' }}>
                <div style={{ position: 'absolute', top: '50%', left: '12px', transform: 'translateY(-50%)', color: 'var(--primary)' }}>
                  <User size={17} />
                </div>
                <input type="text" className="form-input" style={{ paddingLeft: '2.5rem' }} required value={adminData.name} onChange={e => setAdminData({ ...adminData, name: e.target.value })} placeholder="Admin name" />
              </div>
            </div>

            <div>
              <label className="form-label text-primary">Authorized Email</label>
              <div style={{ position: 'relative' }}>
                <div style={{ position: 'absolute', top: '50%', left: '12px', transform: 'translateY(-50%)', color: 'var(--primary)' }}>
                  <Mail size={17} />
                </div>
                <input type="email" className="form-input" style={{ paddingLeft: '2.5rem' }} required value={adminData.email} onChange={e => setAdminData({ ...adminData, email: e.target.value })} placeholder="admin@annathan.com" />
              </div>
            </div>

            <div>
              <label className="form-label text-primary">Set Initial Password</label>
              <div style={{ position: 'relative' }}>
                <div style={{ position: 'absolute', top: '50%', left: '12px', transform: 'translateY(-50%)', color: 'var(--primary)' }}>
                  <Lock size={17} />
                </div>
                <input type="password" className="form-input" style={{ paddingLeft: '2.5rem' }} required value={adminData.password} onChange={e => setAdminData({ ...adminData, password: e.target.value })} placeholder="Set a secure password" />
              </div>
            </div>

            <button type="submit" className="btn btn-primary w-full mt-2" disabled={isAddingAdmin} style={{ padding: '0.95rem', fontSize: '1rem', opacity: isAddingAdmin ? 0.7 : 1 }}>
              <ShieldCheck size={18} />
              {isAddingAdmin ? 'Creating Account...' : 'Authorize & Create Admin'}
            </button>
          </form>
        </div>
      )}

      {activeTab === 'profile' && <ProfileTab user={user} setUser={setUser} />}

    </DashboardLayout>
  )
};
