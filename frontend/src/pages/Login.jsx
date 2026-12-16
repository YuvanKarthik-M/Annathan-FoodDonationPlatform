import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, Mail, Lock, User, Building, Phone, ArrowRight, ArrowLeft, Clock, KeyRound, CheckCircle2, RefreshCw } from 'lucide-react';
import { API_BASE_URL } from '../api';

const formatTimer = (totalSeconds) => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const passwordInputRef = useRef(null);

  const [isLogin, setIsLogin] = useState(true);
  const [role, setRole] = useState('donor'); // 'donor', 'ngo', 'admin'
  const [formData, setFormData] = useState({ name: '', phone: '', email: '', password: '' });
  const [errorMsg, setErrorMsg] = useState('');
  const [isPendingApproval, setIsPendingApproval] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // OTP state for signup
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpExpiresIn, setOtpExpiresIn] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpInfoMsg, setOtpInfoMsg] = useState('');

  const resetOtpState = () => {
    setOtp('');
    setOtpSent(false);
    setOtpVerified(false);
    setOtpExpiresIn(0);
    setResendCooldown(0);
    setOtpInfoMsg('');
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('mode') === 'signup') setIsLogin(false);
    if (params.get('role')) setRole(params.get('role'));
  }, [location]);

  useEffect(() => {
    if (otpExpiresIn <= 0 && resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setOtpExpiresIn(prev => (prev > 0 ? prev - 1 : 0));
      setResendCooldown(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpExpiresIn, resendCooldown]);

  const handleSendOtp = async () => {
    setErrorMsg('');
    setIsPendingApproval(false);
    setOtpInfoMsg('');

    const trimmedEmail = formData.email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Please enter your email address first.');
      return;
    }

    setIsSendingOtp(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          name: formData.name,
          role
        })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Failed to send OTP');
      }

      setOtpSent(true);
      setOtpVerified(false);
      setOtp('');
      setOtpExpiresIn(data.expiresInSeconds || 300);
      setResendCooldown(data.resendAfterSeconds || 60);
      setOtpInfoMsg(data.message || 'OTP sent to your email.');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setIsSendingOtp(false);
    }
  };

  const verifyOtpCode = async (codeToVerify) => {
    const code = (codeToVerify ?? otp).trim();
    if (!code) {
      setErrorMsg('Please enter the 6-digit OTP.');
      return;
    }
    setErrorMsg('');
    setIsPendingApproval(false);
    setIsVerifyingOtp(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: formData.email.trim(),
          otp: code
        })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Invalid OTP');
      }

      setOtpVerified(true);
      setOtpExpiresIn(0);
      setResendCooldown(0);
      setOtpInfoMsg(data.message || 'Email verified! You can now enter your password.');
      setTimeout(() => passwordInputRef.current?.focus(), 50);
    } catch (err) {
      setOtpVerified(false);
      setErrorMsg(err.message);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleOtpChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
    setOtp(digits);
    if (digits.length === 6 && !otpVerified && !isVerifyingOtp) {
      verifyOtpCode(digits);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setIsPendingApproval(false);

    if (!isLogin && !otpVerified) {
      setErrorMsg('Please verify your email with the OTP before creating your account.');
      return;
    }

    setIsLoading(true);

    const url = isLogin ? `${API_BASE_URL}/api/auth/login` : `${API_BASE_URL}/api/auth/signup`;
    const payload = { ...formData, role };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json();

      if (!response.ok) {
        if (data.code === 'PENDING_APPROVAL') {
          setIsPendingApproval(true);
        }
        throw new Error(data.message || 'Something went wrong');
      }

      if (data.pendingApproval) {
        setIsPendingApproval(true);
        setErrorMsg(data.message || 'Admin approval pending.');
        setIsLogin(true);
        resetOtpState();
        setFormData(prev => ({ ...prev, password: '' }));
        return;
      }

      localStorage.setItem('user', JSON.stringify(data.user));
      navigate(`/${data.user.role}/dashboard`);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">

      {/* Visual Left Pane */}
      <div className="w-full flex-col justify-center items-center p-12" style={{ flex: 1, background: 'linear-gradient(135deg, var(--surface) 0%, var(--bg-color) 100%)', color: 'var(--text-main)', display: 'none' }}>
        {/* We will hide this on mobile and show on desktop via custom inline CSS logic below */}
      </div>

      {/* The actual structured left pane using inline styles for responsiveness */}
      <div style={{
        flex: 1,
        background: 'linear-gradient(135deg, var(--surface) 0%, var(--bg-color) 100%)',
        color: 'var(--text-main)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '3rem',
        borderRight: '1px solid var(--border)'
      }} className="hidden-mobile">
        <div style={{ maxWidth: '400px', margin: '0 auto' }}>
          <div className="flex items-center gap-2" style={{ marginBottom: '2rem' }}>
            <img src="/icon.png" alt="Annathan Logo" style={{ width: '40px', height: '40px', objectFit: 'contain' }} />
            <h2>Annathan</h2>
          </div>
          <h1 className="font-bold" style={{ fontSize: '2.5rem', lineHeight: 1.2, marginBottom: '1.5rem' }}>
            Join the movement against food waste.
          </h1>
          <p style={{ opacity: 0.9, fontSize: '1.1rem' }}>
            Whether you have excess food or the means to distribute it, your contribution matters. Let's make sure no meal goes to waste.
          </p>
        </div>
      </div>

      <style>{`
        @media (max-width: 800px) {
          .hidden-mobile { display: none !important; }
        }
      `}</style>

      {/* Right form pane */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '2rem' }}>

        <div className="flex justify-between items-center mb-8">
          <button
            onClick={() => navigate('/')}
            className="btn btn-outline"
            style={{ padding: '0.5rem 0.95rem', fontSize: '0.875rem' }}
          >
            <ArrowLeft size={16} /> Back to Home
          </button>
          <button
            onClick={() => {
              setIsLogin(!isLogin);
              setErrorMsg('');
              setIsPendingApproval(false);
              resetOtpState();
              if (isLogin && role === 'admin') setRole('donor');
            }}
            className="btn btn-soft-primary"
            style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}
          >
            {isLogin ? 'Create an account' : 'Log in instead'}
          </button>
        </div>

        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: '100%', maxWidth: '400px' }}>
            <h2 className="font-bold text-2xl" style={{ marginBottom: '0.5rem' }}>
              {isLogin ? 'Welcome back' : 'Create an account'}
            </h2>
            <p className="text-muted" style={{ marginBottom: '2rem' }}>
              Please enter your details to continue.
            </p>

            {/* Role Selector Tabs (Only for Signup) */}
            {!isLogin && (
              <div className="flex gap-2" style={{ padding: '0.35rem', background: '#0f172a', border: '1px solid var(--border)', borderRadius: '0.75rem', marginBottom: '2rem' }}>
                {['donor', 'ngo'].map(r => (
                  <button
                    key={r}
                    onClick={() => setRole(r)}
                    type="button"
                    style={{
                      flex: 1,
                      padding: '0.6rem 0.75rem',
                      borderRadius: '0.5rem',
                      fontWeight: 600,
                      background: role === r ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.22) 0%, rgba(16, 185, 129, 0.08) 100%)' : 'transparent',
                      border: role === r ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid transparent',
                      color: role === r ? '#34d399' : 'var(--text-muted)',
                      boxShadow: role === r ? '0 2px 10px rgba(16, 185, 129, 0.14)' : 'none',
                      textTransform: 'capitalize',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {r === 'ngo' ? 'NGO / Organization' : r}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={isLogin ? 'login' : 'signup'}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.2 }}
                >

                  {errorMsg && (
                    <div
                      style={{
                        background: isPendingApproval ? 'rgba(234, 179, 8, 0.14)' : 'rgba(239, 68, 68, 0.1)',
                        border: isPendingApproval ? '1px solid rgba(234, 179, 8, 0.45)' : '1px solid rgba(239, 68, 68, 0.25)',
                        color: isPendingApproval ? '#facc15' : '#ef4444',
                        padding: '0.75rem 0.9rem',
                        borderRadius: '0.5rem',
                        marginBottom: '1rem',
                        fontSize: '0.875rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem'
                      }}
                    >
                      {isPendingApproval && <Clock size={16} style={{ flexShrink: 0 }} />}
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {!isLogin && (
                    <>
                      <div className="form-group">
                        <label className="form-label">{role === 'ngo' ? 'Organization Name' : 'Full Name / Business Name'}</label>
                        <div style={{ position: 'relative' }}>
                          <div style={{ position: 'absolute', top: '12px', left: '12px', color: 'var(--text-muted)' }}>
                            {role === 'ngo' ? <Building size={20} /> : <User size={20} />}
                          </div>
                          <input type="text" className="form-input" style={{ paddingLeft: '2.5rem' }} placeholder="Enter name" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
                        </div>
                      </div>

                      <div className="form-group">
                        <label className="form-label">Phone Number</label>
                        <div style={{ position: 'relative' }}>
                          <div style={{ position: 'absolute', top: '12px', left: '12px', color: 'var(--text-muted)' }}>
                            <Phone size={20} />
                          </div>
                          <input type="tel" className="form-input" style={{ paddingLeft: '2.5rem' }} placeholder="Your phone number" required value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
                        </div>
                      </div>
                    </>
                  )}

                  <div className="form-group">
                    <div className="flex justify-between items-center mb-2">
                      <label className="form-label" style={{ margin: 0 }}>Email Address</label>
                      {!isLogin && otpVerified && (
                        <button
                          type="button"
                          onClick={() => { resetOtpState(); setErrorMsg(''); }}
                          className="text-xs text-primary font-semibold"
                        >
                          Change Email
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <div style={{ position: 'relative', flex: 1 }}>
                        <div style={{ position: 'absolute', top: '12px', left: '12px', color: 'var(--text-muted)' }}>
                          <Mail size={20} />
                        </div>
                        <input
                          type="email"
                          className="form-input"
                          style={{ paddingLeft: '2.5rem', opacity: !isLogin && otpVerified ? 0.75 : 1 }}
                          placeholder="name@example.com"
                          required
                          disabled={!isLogin && otpVerified}
                          value={formData.email}
                          onChange={(e) => {
                            setFormData({ ...formData, email: e.target.value });
                            if (!isLogin && (otpSent || otpVerified)) {
                              resetOtpState();
                            }
                          }}
                        />
                      </div>

                      {!isLogin && !otpVerified && !otpSent && (
                        <button
                          type="button"
                          onClick={handleSendOtp}
                          disabled={isSendingOtp || !formData.email.trim()}
                          className="btn btn-soft-primary"
                          style={{
                            padding: '0 1rem',
                            fontSize: '0.85rem',
                            whiteSpace: 'nowrap',
                            opacity: isSendingOtp || !formData.email.trim() ? 0.6 : 1
                          }}
                        >
                          {isSendingOtp ? 'Sending...' : 'Send OTP'}
                        </button>
                      )}
                    </div>
                  </div>

                  {!isLogin && otpSent && !otpVerified && (
                    <div
                      className="form-group"
                      style={{
                        background: 'rgba(15, 23, 42, 0.85)',
                        border: '1px solid var(--border)',
                        borderRadius: '0.75rem',
                        padding: '1rem'
                      }}
                    >
                      <div className="flex justify-between items-center mb-2">
                        <label className="form-label" style={{ margin: 0, color: '#34d399' }}>Email Verification OTP</label>
                        <span
                          className="text-xs font-semibold flex items-center gap-1"
                          style={{ color: otpExpiresIn > 0 ? '#fbbf24' : '#ef4444' }}
                        >
                          <Clock size={13} />
                          {otpExpiresIn > 0 ? `Expires in ${formatTimer(otpExpiresIn)}` : 'OTP Expired'}
                        </span>
                      </div>

                      {otpInfoMsg && (
                        <p className="text-xs text-muted mb-2">{otpInfoMsg}</p>
                      )}

                      <div className="flex gap-2 mb-3">
                        <div style={{ position: 'relative', flex: 1 }}>
                          <div style={{ position: 'absolute', top: '12px', left: '12px', color: 'var(--text-muted)' }}>
                            <KeyRound size={18} />
                          </div>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            className="form-input"
                            style={{ paddingLeft: '2.5rem', letterSpacing: '0.25rem', fontWeight: 700 }}
                            placeholder="6-digit OTP"
                            value={otp}
                            onChange={handleOtpChange}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => verifyOtpCode()}
                          disabled={isVerifyingOtp || otp.length < 6}
                          className="btn btn-primary"
                          style={{
                            padding: '0 1rem',
                            fontSize: '0.85rem',
                            opacity: isVerifyingOtp || otp.length < 6 ? 0.6 : 1
                          }}
                        >
                          {isVerifyingOtp ? 'Verifying...' : 'Verify'}
                        </button>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-xs text-muted">Didn&apos;t receive the code?</span>
                        <button
                          type="button"
                          onClick={handleSendOtp}
                          disabled={isSendingOtp || resendCooldown > 0}
                          className="text-xs font-semibold flex items-center gap-1"
                          style={{
                            color: resendCooldown > 0 || isSendingOtp ? 'var(--text-muted)' : '#34d399',
                            cursor: resendCooldown > 0 || isSendingOtp ? 'not-allowed' : 'pointer'
                          }}
                        >
                          <RefreshCw size={12} />
                          {isSendingOtp
                            ? 'Resending...'
                            : resendCooldown > 0
                              ? `Resend OTP in ${resendCooldown}s`
                              : 'Resend OTP'}
                        </button>
                      </div>
                    </div>
                  )}

                  {!isLogin && otpVerified && (
                    <div
                      style={{
                        background: 'rgba(16, 185, 129, 0.12)',
                        border: '1px solid rgba(16, 185, 129, 0.35)',
                        color: '#34d399',
                        padding: '0.65rem 0.85rem',
                        borderRadius: '0.5rem',
                        marginBottom: '1.25rem',
                        fontSize: '0.82rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem'
                      }}
                    >
                      <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                      <span>Email verified. You can now set your password and create your account.</span>
                    </div>
                  )}

                  <div className="form-group" style={{ marginBottom: '2rem' }}>
                    <div className="flex justify-between items-center mb-2">
                      <label className="form-label" style={{ margin: 0 }}>Password</label>
                      {isLogin && <a href="#" className="text-primary text-sm font-medium">Forgot password?</a>}
                    </div>

                    <div style={{ position: 'relative' }}>
                      <div style={{ position: 'absolute', top: '12px', left: '12px', color: 'var(--text-muted)' }}>
                        <Lock size={20} />
                      </div>
                      <input
                        ref={passwordInputRef}
                        type="password"
                        className="form-input"
                        style={{
                          paddingLeft: '2.5rem',
                          opacity: !isLogin && !otpVerified ? 0.5 : 1,
                          cursor: !isLogin && !otpVerified ? 'not-allowed' : 'text'
                        }}
                        placeholder={!isLogin && !otpVerified ? 'Verify OTP first to enter password' : '••••••••'}
                        required
                        disabled={!isLogin && !otpVerified}
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="btn btn-primary w-full"
                    disabled={isLoading || (!isLogin && !otpVerified)}
                    style={{
                      opacity: isLoading || (!isLogin && !otpVerified) ? 0.6 : 1,
                      cursor: isLoading || (!isLogin && !otpVerified) ? 'not-allowed' : 'pointer'
                    }}
                  >
                    {isLoading ? 'Processing...' : (isLogin ? 'Sign In' : 'Create Account')} <ArrowRight size={18} />
                  </button>

                </motion.div>
              </AnimatePresence>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
