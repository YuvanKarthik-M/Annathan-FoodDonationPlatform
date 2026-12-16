const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const nodemailer = require('nodemailer');

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB connected successfully'))
  .catch((err) => console.log('❌ MongoDB Connection Error:', err));

const User = require('./models/User');
const Donation = require('./models/Donation');
const Otp = require('./models/Otp');

const getMailTransporter = () => {
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpHost && smtpUser && smtpPass) {
    return nodemailer.createTransport({
      host: smtpHost,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: smtpUser,
        pass: smtpPass
      }
    });
  }

  const emailUser = process.env.EMAIL_USER?.trim();
  const emailPass = process.env.EMAIL_PASS?.trim();
  if (emailUser && emailPass) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: emailUser,
        pass: emailPass
      }
    });
  }
  return null;
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sendEmail = async ({ to, subject, text, html }) => {
  const transporter = getMailTransporter();
  if (!transporter) return { sent: false };

  const fromAddress = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim() || process.env.EMAIL_USER?.trim();
  await transporter.sendMail({
    from: `"Annathan Food Rescue" <${fromAddress}>`,
    to,
    subject,
    text,
    html
  });
  return { sent: true };
};

const sendDonorApologyEmail = async (donation) => {
  if (!donation?.donorId?.email) return;

  const donorName = donation.donorId.name || 'Donor';
  const ngoName = donation.claimedBy?.name || 'the assigned NGO';
  const expiredAtText = new Date(donation.timeLimit).toLocaleString();

  try {
    const { sent } = await sendEmail({
      to: donation.donorId.email,
      subject: 'Annathan - Apology: Accepted Donation Was Not Collected in Time',
      text: `Hello ${donorName},\n\nWe sincerely apologize. Your food donation "${donation.foodType}" (${donation.quantity}) at ${donation.address} was accepted by ${ngoName}, but unfortunately they were unable to collect it before the time limit (${expiredAtText}).\n\nThe request has now expired to ensure food safety. If the food is still fresh and available, please feel free to post a new donation request on Annathan so another nearby partner can assist.\n\nWe deeply appreciate your generosity and apologize for the inconvenience.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #0b1120; color: #f8fafc; border-radius: 12px;">
          <h2 style="color: #f59e0b; margin-top: 0;">Sincere Apology From Annathan</h2>
          <p>Hello ${donorName},</p>
          <p>We sincerely apologize for the inconvenience. Although <strong>${ngoName}</strong> accepted your donation, they were unable to collect it before the scheduled time limit.</p>
          <div style="background: #151f32; padding: 16px; border-radius: 8px; margin: 16px 0; border-left: 4px solid #ef4444;">
            <p style="margin: 4px 0;"><strong>Food Type:</strong> ${donation.foodType}</p>
            <p style="margin: 4px 0;"><strong>Quantity:</strong> ${donation.quantity}</p>
            <p style="margin: 4px 0;"><strong>Pickup Address:</strong> ${donation.address}</p>
            <p style="margin: 4px 0; color: #f87171;"><strong>Expired At:</strong> ${expiredAtText}</p>
          </div>
          <p style="color: #cbd5e1;">The request has been marked as expired for food safety. If the food is still safe to share, please consider submitting a new donation request so another nearby NGO can help.</p>
          <p style="color: #94a3b8; font-size: 13px;">Thank you for your generosity and understanding.</p>
        </div>
      `
    });
    if (!sent) {
      console.log(`📧 [DEV MAIL] Apology email for ${donation.donorId.email} (NGO ${ngoName} failed to collect before ${expiredAtText})`);
    }
  } catch (mailErr) {
    console.error('Donor Apology Email Error:', mailErr);
  }
};

const processExpiredAcceptedDonations = async () => {
  try {
    const now = new Date();
    const expiredAccepted = await Donation.find({
      status: 'accepted',
      timeLimit: { $lte: now },
      apologyEmailSent: { $ne: true }
    }).select('_id');

    for (const item of expiredAccepted) {
      const updated = await Donation.findOneAndUpdate(
        { _id: item._id, status: 'accepted', apologyEmailSent: { $ne: true } },
        { status: 'expired', apologyEmailSent: true },
        { new: true }
      )
        .populate('donorId', 'name email')
        .populate('claimedBy', 'name email phone');

      if (updated) {
        await sendDonorApologyEmail(updated);
      }
    }
  } catch (err) {
    console.error('Expired Accepted Donations Sweep Error:', err);
  }
};

// ========== AUTH ROUTES ==========
app.post('/api/auth/send-otp', async (req, res) => {
  try {
    const { email, name, role } = req.body;
    if (role === 'admin') {
      return res.status(403).json({ message: "Admin accounts cannot be created publicly. Please contact an existing administrator." });
    }

    const normalizedEmail = (email || '').trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }

    const existingUser = await User.findOne({ email: { $regex: new RegExp(`^${escapeRegex(normalizedEmail)}$`, 'i') } });
    if (existingUser) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await Otp.findOneAndUpdate(
      { email: normalizedEmail },
      { email: normalizedEmail, otpHash, verified: false, expiresAt },
      { upsert: true, new: true }
    );

    const { sent } = await sendEmail({
      to: normalizedEmail,
      subject: 'Annathan - Your Account Verification OTP',
      text: `Hello ${name || 'there'},\n\nYour Annathan verification OTP is: ${otp}\n\nThis code expires in 5 minutes. Do not share it with anyone.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #0b1120; color: #f8fafc; border-radius: 12px;">
          <h2 style="color: #10b981; margin-top: 0;">Annathan Email Verification</h2>
          <p>Hello ${name || 'there'},</p>
          <p>Use the verification code below to continue creating your account:</p>
          <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center; padding: 16px; background: #151f32; border-radius: 8px; color: #34d399; margin: 20px 0;">
            ${otp}
          </div>
          <p style="color: #94a3b8; font-size: 13px;">This OTP expires in 5 minutes.</p>
        </div>
      `
    });
    if (!sent) {
      console.log(`📧 [DEV OTP] Verification code for ${normalizedEmail}: ${otp}`);
    }

    res.json({
      message: sent
        ? 'Verification OTP sent to your email.'
        : 'OTP generated (check backend console — SMTP is not configured in .env).',
      expiresInSeconds: 300,
      resendAfterSeconds: 60,
      emailSent: sent
    });
  } catch (error) {
    console.error('Send OTP Error:', error);
    res.status(500).json({ message: 'Failed to send OTP. Please check your email configuration.' });
  }
});

app.post('/api/auth/verify-otp', async (req, res) => {
  try {
    const normalizedEmail = (req.body.email || '').trim().toLowerCase();
    const trimmedOtp = String(req.body.otp || '').trim();

    if (!normalizedEmail || !trimmedOtp) {
      return res.status(400).json({ message: 'Email and OTP are required.' });
    }

    const otpRecord = await Otp.findOne({ email: normalizedEmail });
    if (!otpRecord || otpRecord.expiresAt <= new Date()) {
      return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
    }

    const isValid = await bcrypt.compare(trimmedOtp, otpRecord.otpHash);
    if (!isValid) {
      return res.status(400).json({ message: 'Invalid OTP. Please check and try again.' });
    }

    otpRecord.verified = true;
    otpRecord.expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await otpRecord.save();

    res.json({ verified: true, message: 'Email verified successfully.' });
  } catch (error) {
    console.error('Verify OTP Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body;
    
    // Security: Prevent public creating admin accounts
    if (role === 'admin') {
      return res.status(403).json({ message: "Admin accounts cannot be created publicly. Please contact an existing administrator." });
    }

    const normalizedEmail = (email || '').trim().toLowerCase();
    if (!normalizedEmail || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    let user = await User.findOne({ email: { $regex: new RegExp(`^${escapeRegex(normalizedEmail)}$`, 'i') } });
    if (user) return res.status(400).json({ message: 'User already exists' });

    const otpRecord = await Otp.findOne({
      email: normalizedEmail,
      verified: true,
      expiresAt: { $gt: new Date() }
    });
    if (!otpRecord) {
      return res.status(400).json({ message: 'Please verify your email with a valid OTP before creating an account.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const isNgo = role === 'ngo';
    user = new User({
      name,
      email: normalizedEmail,
      password: hashedPassword,
      phone,
      role,
      isApproved: !isNgo
    });
    await user.save();
    await Otp.deleteOne({ _id: otpRecord._id });

    if (isNgo) {
      return res.status(201).json({
        pendingApproval: true,
        message: 'Admin approval pending. Your NGO account is awaiting administrator approval before you can log in.'
      });
    }

    res.status(201).json({
      message: 'User created successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        location: user.location,
        isOnline: user.isOnline ?? true,
        profilePicture: user.profilePicture || ''
      }
    });
  } catch (error) { res.status(500).json({ message: 'Server error' }); }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = (email || '').trim().toLowerCase();
    const user = await User.findOne({ email: { $regex: new RegExp(`^${escapeRegex(normalizedEmail)}$`, 'i') } });
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });
    if (user.isBlocked) return res.status(403).json({ message: 'Your account has been restricted by an Administrator.' });
    if (user.role === 'ngo' && user.isApproved === false) {
      return res.status(403).json({
        code: 'PENDING_APPROVAL',
        message: 'Admin approval pending. Your NGO account must be approved by an administrator before you can log in.'
      });
    }
    res.json({
      message: 'Login successful',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        location: user.location,
        isOnline: user.isOnline ?? true,
        profilePicture: user.profilePicture || ''
      }
    });
  } catch (error) { res.status(500).json({ message: 'Server error' }); }
});

// ========== MAP / GEOSPATIAL ROUTES ==========
// Update NGO Location Headquarters
app.put('/api/users/:id/location', async (req, res) => {
  try {
    const { lat, lng } = req.body;
    const updatedUser = await User.findByIdAndUpdate(req.params.id, {
      location: { type: 'Point', coordinates: [Number(lng), Number(lat)] }
    }, { new: true });
    res.json(updatedUser);
  } catch (error) { res.status(500).json({ message: 'Server error' }); }
});

// Create Donation & AI AUTO-ASSIGN
app.post('/api/donations', async (req, res) => {
  try {
    const { foodType, quantity, address, description, timeLimit, donorId, lat, lng, image } = req.body;
    const donorCoords = [Number(lng), Number(lat)];

    const newDonation = new Donation({
      donorId, foodType, quantity, address, description, timeLimit, image,
      location: { type: 'Point', coordinates: donorCoords }
    });

    // Sequential Assignment Logic: Find the single nearest NGO within 50km that is approved, online, and active
    const nearestNgo = await User.findOne({
      role: 'ngo',
      isApproved: { $ne: false },
      isBlocked: false,
      isOnline: { $ne: false },
      location: {
        $near: {
          $geometry: { type: 'Point', coordinates: donorCoords },
          $maxDistance: 50000 // 50km global service reach
        }
      }
    });

    if (nearestNgo) {
      newDonation.assignedTo = nearestNgo._id;
    }
    
    await newDonation.save();
    res.status(201).json({ 
      newDonation, 
      assignedNgoId: nearestNgo ? nearestNgo._id : null,
      message: !nearestNgo ? "No NGOs found within 50km radius." : null 
    });
  } catch (error) { console.log(error); res.status(500).json({ message: 'Server error' }); }
});

// Get Pending Donations automatically routed to EXACT NGO's zone
app.get('/api/donations', async (req, res) => {
  try {
    const { ngoId, lat, lng } = req.query;
    if (!ngoId) return res.json([]);

    // 1. Fetch exactly assigned donations for this NGO
    const assignedDonations = await Donation.find({ 
      status: 'pending', 
      assignedTo: ngoId,
      timeLimit: { $gt: new Date() }
    });

    // 2. We no longer show "nearby pool" as assignment is sequential/direct
    const combined = assignedDonations;
    
    // Sort and Populate
    combined.sort((a, b) => new Date(a.timeLimit) - new Date(b.timeLimit));
    await Donation.populate(combined, { path: 'donorId', select: 'name email phone' });

    res.json(combined);
  } catch (error) { 
    console.error('Donation Fetch Error:', error);
    res.status(500).json({ message: 'Server error' }); 
  }
});

// Accept/Reject Donation
app.put('/api/donations/:id', async (req, res) => {
  try {
    const { status, ngoId } = req.body;
    
    const existingDonation = await Donation.findById(req.params.id);
    if (!existingDonation) return res.status(404).json({ message: 'Donation not found' });

    const isExpired = new Date(existingDonation.timeLimit) <= new Date();

    // Expiry Check: Block both accepting and completing a donation once its timeLimit has passed.
    if (status === 'accepted' && isExpired) {
      return res.status(400).json({ message: 'This donation has expired and can no longer be accepted.' });
    }
    if (status === 'completed' && (existingDonation.status === 'expired' || (existingDonation.status === 'accepted' && isExpired))) {
      await processExpiredAcceptedDonations();
      return res.status(400).json({ message: 'Time limit exceeded. This accepted donation has expired and can no longer be marked as collected.' });
    }

    // Race Condition Check (Status changed by someone else)
    if (status === 'accepted' && existingDonation.status !== 'pending') {
      return res.status(400).json({ message: 'This donation has already been accepted by another NGO.' });
    }
    if (status === 'completed' && existingDonation.status !== 'accepted') {
      return res.status(400).json({ message: 'Only active accepted donations can be marked as collected.' });
    }

    let update = { status };
    if (status === 'accepted') update.claimedBy = ngoId;
    if (status === 'completed') {
      update.claimedBy = ngoId;
      update.collectedAt = new Date();
    }
    
    // IF rejected, find the NEXT nearest NGO within 50km
    if (status === 'rejected') {
       const rejectedNgoId = ngoId;
       const donation = await Donation.findById(req.params.id);
       
       // Record this rejection
       const updatedRejected = [...donation.rejectedBy, rejectedNgoId];
       
       // Find next nearest approved online NGO
       const nextNgo = await User.findOne({
         role: 'ngo',
         isApproved: { $ne: false },
         isBlocked: false,
         isOnline: { $ne: false },
         _id: { $nin: updatedRejected },
         location: {
           $near: {
             $geometry: donation.location,
             $maxDistance: 50000
           }
         }
       });

       update.status = nextNgo ? 'pending' : 'rejected';
       update.assignedTo = nextNgo ? nextNgo._id : null; 
       update.$unset = { claimedBy: "" };
       update.$addToSet = { rejectedBy: rejectedNgoId };
    }

    const donation = await Donation.findByIdAndUpdate(req.params.id, update, { new: true })
      .populate('donorId', 'name email')
      .populate('claimedBy', 'name email phone');

    if (status === 'accepted' && donation?.donorId?.email) {
      const ngoName = donation.claimedBy?.name || 'A partner NGO';
      const ngoPhone = donation.claimedBy?.phone || 'N/A';
      const ngoEmail = donation.claimedBy?.email || 'N/A';
      try {
        const { sent } = await sendEmail({
          to: donation.donorId.email,
          subject: 'Annathan - Your Food Donation Has Been Accepted!',
          text: `Hello ${donation.donorId.name || 'Donor'},\n\nGreat news! Your donation "${donation.foodType}" (${donation.quantity}) at ${donation.address} has been accepted by ${ngoName}.\n\nNGO Contact Details:\nOrganization: ${ngoName}\nPhone: ${ngoPhone}\nEmail: ${ngoEmail}\n\nThank you for helping reduce food waste with Annathan!`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #0b1120; color: #f8fafc; border-radius: 12px;">
              <h2 style="color: #10b981; margin-top: 0;">Donation Accepted!</h2>
              <p>Hello ${donation.donorId.name || 'Donor'},</p>
              <p>Great news! Your food donation has been claimed and an NGO partner is preparing for pickup:</p>
              <div style="background: #151f32; padding: 16px; border-radius: 8px; margin: 16px 0; border-left: 4px solid #10b981;">
                <p style="margin: 4px 0;"><strong>Food Type:</strong> ${donation.foodType}</p>
                <p style="margin: 4px 0;"><strong>Quantity:</strong> ${donation.quantity}</p>
                <p style="margin: 4px 0;"><strong>Pickup Address:</strong> ${donation.address}</p>
              </div>
              <div style="background: #151f32; padding: 16px; border-radius: 8px; margin: 16px 0;">
                <p style="margin: 0 0 8px 0; color: #34d399; font-weight: bold;">Accepted By: ${ngoName}</p>
                <p style="margin: 4px 0; color: #cbd5e1;"><strong>Phone:</strong> ${ngoPhone}</p>
                <p style="margin: 4px 0; color: #cbd5e1;"><strong>Email:</strong> ${ngoEmail}</p>
              </div>
              <p style="color: #94a3b8; font-size: 13px;">Thank you for making an impact with Annathan.</p>
            </div>
          `
        });
        if (!sent) {
          console.log(`📧 [DEV MAIL] Donation accepted notification for ${donation.donorId.email} (accepted by ${ngoName})`);
        }
      } catch (mailErr) {
        console.error('Donor Acceptance Email Error:', mailErr);
      }
    }

    res.json(donation);
  } catch (error) { res.status(500).json({ message: 'Server error' }); }
});

// Edit Donation (Donor Only)
app.put('/api/donations/:id/edit', async (req, res) => {
  try {
    const { foodType, quantity, address, description, timeLimit, image } = req.body;
    const donation = await Donation.findById(req.params.id);
    
    if (!donation) return res.status(404).json({ message: 'Donation not found' });
    if (donation.status !== 'pending') return res.status(400).json({ message: 'Cannot edit a donation that has already been accepted or completed.' });

    const updated = await Donation.findByIdAndUpdate(req.params.id, { 
      foodType, quantity, address, description, timeLimit, image 
    }, { new: true });
    res.json(updated);
  } catch (error) { res.status(500).json({ message: 'Server error' }); }
});

// Delete Donation
app.delete('/api/donations/:id', async (req, res) => {
  try {
    const donation = await Donation.findById(req.params.id);
    if (!donation) return res.status(404).json({ message: 'Donation not found' });
    if (donation.status !== 'pending') return res.status(400).json({ message: 'Cannot delete a donation that has already been accepted or completed.' });

    await Donation.findByIdAndDelete(req.params.id);
    res.json({ message: 'Donation removed successfully' });
  } catch (error) { res.status(500).json({ message: 'Server error' }); }
});

// History
app.get('/api/donations/history', async (req, res) => {
  try {
    await processExpiredAcceptedDonations();
    const { donorId, ngoId } = req.query;
    let query = {};
    if (donorId) query.donorId = donorId;
    if (ngoId) query.claimedBy = ngoId;
    const donations = await Donation.find(query).populate('donorId', 'name email phone').populate('claimedBy', 'name email phone').sort({ createdAt: -1 });
    
    // For donor history, we might want to flag if all nearby NGOs have rejected it
    const enhanced = await Promise.all(donations.map(async d => {
      if (d.status !== 'pending') return d.toObject();
      
      const nearbyNgosCount = await User.countDocuments({
        role: 'ngo',
        isApproved: { $ne: false },
        isBlocked: false,
        location: {
          $geoWithin: {
            $centerSphere: [ d.location.coordinates, 50 / 6378.1 ] // Global 50km limit
          }
        }
      });
      
      const obj = d.toObject();
      obj.allRejected = nearbyNgosCount > 0 && d.rejectedBy.length >= nearbyNgosCount;
      return obj;
    }));

    res.json(enhanced);
  } catch (error) { res.status(500).json({ message: 'Server error' }); }
});

// ========== ADMIN ROUTES ==========
app.get('/api/admin/stats', async (req, res) => {
  try {
    const ngoCount = await User.countDocuments({ role: 'ngo', isApproved: { $ne: false } });
    const pendingNgoCount = await User.countDocuments({ role: 'ngo', isApproved: false });
    const donationCount = await Donation.countDocuments();
    res.json({ ngoCount, pendingNgoCount, donationCount });
  } catch(e) { res.status(500).json({message: 'Server error'}) }
});

app.get('/api/admin/ngos', async (req, res) => {
  try {
    const ngos = await User.find({ role: 'ngo' }, 'name email phone location serviceRadiusKm isBlocked isApproved createdAt').sort({ isApproved: 1, createdAt: -1 });
    res.json(ngos);
  } catch(e) { res.status(500).json({message: 'Server error'}) }
});

// PUBLIC: Fetch all active NGOs for Landing Page coverage map
app.get('/api/public/ngos', async (req, res) => {
  try {
    const ngos = await User.find({ role: 'ngo', isApproved: { $ne: false }, isBlocked: false }, 'name location serviceRadiusKm');
    res.json(ngos);
  } catch(e) { res.status(500).json({message: 'Server error'}) }
});

app.put('/api/admin/ngos/:id/approve', async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isApproved: true },
      { new: true, select: '-password' }
    );
    if (!user) return res.status(404).json({ message: 'NGO not found' });

    if (user.email) {
      try {
        const { sent } = await sendEmail({
          to: user.email,
          subject: 'Annathan - Your NGO Account Has Been Approved',
          text: `Hello ${user.name},\n\nCongratulations! Your NGO account on Annathan has been approved by an administrator.\n\nYou can now sign in, set your organization's HQ location, and start accepting food rescue requests in your area.\n\nWelcome to the Annathan network!`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #0b1120; color: #f8fafc; border-radius: 12px;">
              <h2 style="color: #10b981; margin-top: 0;">NGO Account Approved</h2>
              <p>Hello ${user.name},</p>
              <p>Your organization account on <strong>Annathan</strong> has been reviewed and approved by an administrator.</p>
              <div style="background: #151f32; padding: 16px; border-radius: 8px; margin: 16px 0; border-left: 4px solid #10b981;">
                <p style="margin: 0; color: #34d399; font-weight: bold;">Status: Approved &amp; Active</p>
                <p style="margin: 8px 0 0 0; color: #cbd5e1;">You can now log in, pin your headquarters location on the map, and go online to receive automated food donation dispatches.</p>
              </div>
              <p style="color: #94a3b8; font-size: 13px;">Thank you for partnering with Annathan to fight hunger.</p>
            </div>
          `
        });
        if (!sent) {
          console.log(`📧 [DEV MAIL] NGO approval notification for ${user.email}`);
        }
      } catch (mailErr) {
        console.error('NGO Approval Email Error:', mailErr);
      }
    }

    res.json(user);
  } catch(e) { res.status(500).json({message: 'Server error'}) }
});

app.put('/api/admin/ngos/:id/toggle-block', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    user.isBlocked = !user.isBlocked;
    await user.save();
    res.json(user);
  } catch(e) { res.status(500).json({message: 'Server error'}) }
});

app.delete('/api/admin/ngos/:id', async (req, res) => {
  try {
    const deleted = await User.findOneAndDelete({ _id: req.params.id, role: 'ngo' });
    if (!deleted) return res.status(404).json({ message: 'NGO not found' });

    await Donation.updateMany(
      { assignedTo: req.params.id, status: 'pending' },
      { $unset: { assignedTo: '' } }
    );

    res.json({ message: 'NGO account deleted successfully' });
  } catch(e) { res.status(500).json({message: 'Server error'}) }
});

// ========== USER PROFILE ROUTES ==========
app.get('/api/users/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id, '-password');
    res.json(user);
  } catch(e) { res.status(500).json({message: 'Server error'}) }
});

app.put('/api/users/:id', async (req, res) => {
  try {
    const { name, phone, profilePicture } = req.body;
    const user = await User.findByIdAndUpdate(req.params.id, { name, phone, profilePicture }, { new: true, select: '-password' });
    res.json(user);
  } catch(e) { res.status(500).json({message: 'Server error'}) }
});

app.put('/api/users/:id/status', async (req, res) => {
  try {
    const { isOnline } = req.body;
    const user = await User.findByIdAndUpdate(req.params.id, { isOnline }, { new: true, select: '-password' });
    res.json(user);
  } catch(e) { res.status(500).json({message: 'Server error'}) }
});

const PORT = process.env.PORT || 5000;
// ADMIN: Add another admin
app.post('/api/admin/add-admin', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ message: 'User already exists' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const newAdmin = new User({
      name,
      email,
      password: hashedPassword,
      role: 'admin'
    });

    await newAdmin.save();
    res.status(201).json({ message: 'Admin account created successfully' });
  } catch (error) { res.status(500).json({ message: 'Server error' }); }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  processExpiredAcceptedDonations();
  setInterval(processExpiredAcceptedDonations, 30000);
});
