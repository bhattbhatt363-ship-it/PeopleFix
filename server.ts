import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import multer from 'multer';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  db,
  uploadsDir,
  seedInitialData,
  generateId,
  generateReportCode,
} from './src/server/db.ts';
import {
  hashPassword,
  verifyPassword,
  createSession,
  getUserWithRoles,
  optionalAuth,
  requireAuth,
  requireRole,
  rateLimit,
  hasAnyAdmin,
  logAudit,
  createNotification,
  type AuthRequest,
  type UserRole,
} from './src/server/auth.ts';
import {
  analyzeImagesWithGemini,
  analyzeVideoWithGemini,
  type ParsedAiAnalysis,
} from './src/server/gemini.ts';

dotenv.config();
seedInitialData();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Configurable upload limits (stored in app_settings, defaults provided)
function getUploadLimits() {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'upload_limits'").get() as
    | { value: string }
    | undefined;
  if (row) {
    try {
      return JSON.parse(row.value) as {
        maxImageMb: number;
        maxVideoMb: number;
        maxVideoSeconds: number;
        videoSampleFps: number;
      };
    } catch {
      // fallback below
    }
  }
  return {
    maxImageMb: 10,
    maxVideoMb: 50,
    maxVideoSeconds: 60,
    videoSampleFps: 1,
  };
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.mp4', '.mov', '.webm'].includes(ext) ? ext : '.bin';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: 60 * 1024 * 1024, // hard ceiling 60MB; exact limit checked per media type
  },
  fileFilter: (_req, file, cb) => {
    const mime = file.mimetype.toLowerCase();
    if (ALLOWED_IMAGE_MIMES.has(mime) || ALLOWED_VIDEO_MIMES.has(mime)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file format (${file.mimetype}). Allowed: JPG, JPEG, PNG, WEBP, MP4, MOV, WEBM.`));
    }
  },
});

// In-memory job tracker for async Gemini video & image analysis
interface AnalysisJob {
  id: string;
  mediaIds: string[];
  type: 'image' | 'video';
  status: 'Uploading' | 'Processing' | 'Analyzing' | 'Analysis Complete' | 'Analysis Failed';
  analysis?: ParsedAiAnalysis;
  error?: string;
  createdAt: number;
}
const analysisJobs = new Map<string, AnalysisJob>();

// ---------- AUTHENTICATION ROUTES ----------

app.get('/api/auth/bootstrap-status', (_req, res) => {
  res.json({
    adminExists: hasAnyAdmin(),
    passcodeConfigured: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0),
  });
});

app.post('/api/auth/register', rateLimit(15, 60_000), (req, res) => {
  const { email, password, fullName, city, country, role, organizationName, organizationType } = req.body || {};
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!password || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }
  if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
    return res.status(400).json({ error: 'Please provide your full name.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const requestedRole: UserRole =
    role === 'volunteer' || role === 'organization' ? role : 'citizen';

  const userId = generateId('usr');
  const pwHash = hashPassword(password);
  const cleanCity = String(city || 'Bengaluru').trim().slice(0, 80);
  const cleanCountry = String(country || 'India').trim().slice(0, 80);

  db.prepare(
    'INSERT INTO profiles (id, email, password_hash, full_name, city, country) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(userId, normalizedEmail, pwHash, fullName.trim().slice(0, 100), cleanCity, cleanCountry);

  db.prepare('INSERT INTO user_roles (user_id, role) VALUES (?, ?)').run(userId, 'citizen');
  if (requestedRole !== 'citizen') {
    db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(userId, requestedRole);
  }

  if (requestedRole === 'volunteer') {
    db.prepare(
      'INSERT INTO volunteers (id, user_id, skills, availability, city) VALUES (?, ?, ?, ?, ?)'
    ).run(generateId('vol'), userId, JSON.stringify(['Community Reporting', 'Field Cleanup']), 'Weekends', cleanCity);
  }

  if (requestedRole === 'organization' && organizationName) {
    db.prepare(
      'INSERT INTO organizations (id, owner_user_id, name, type, description, city, country, contact_email, verified) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)'
    ).run(
      generateId('org'),
      userId,
      String(organizationName).trim().slice(0, 120),
      String(organizationType || 'Community NGO').trim().slice(0, 80),
      'Community organization registered on CommunityFix AI.',
      cleanCity,
      cleanCountry,
      normalizedEmail
    );
  }

  createNotification(
    userId,
    'welcome',
    'Welcome to CommunityFix AI',
    'Your account is ready. Capture a photo or video to report a local issue or join nearby volunteer drives.',
    'report'
  );

  const token = createSession(userId);
  const user = getUserWithRoles(userId);
  res.status(201).json({ token, user });
});

app.post('/api/auth/login', rateLimit(20, 60_000), (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const row = db.prepare('SELECT id, password_hash, suspended FROM profiles WHERE email = ?').get(normalizedEmail) as
    | { id: string; password_hash: string | null; suspended: number }
    | undefined;

  if (!row || !row.password_hash || !verifyPassword(String(password), row.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (row.suspended) {
    return res.status(403).json({ error: 'This account has been suspended.' });
  }

  const token = createSession(row.id);
  const user = getUserWithRoles(row.id);
  res.json({ token, user });
});

app.post('/api/auth/logout', requireAuth, (req: AuthRequest, res) => {
  const header = req.headers.authorization || '';
  const token = header.slice('Bearer '.length).trim();
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.json({ ok: true });
});

app.post('/api/auth/claim-admin', rateLimit(5, 60_000), (req, res) => {
  const { email, password, fullName, passcode } = req.body || {};
  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();
  const adminAlreadyExists = hasAnyAdmin();

  if (configuredPasscode) {
    if (!passcode || passcode !== configuredPasscode) {
      return res.status(403).json({ error: 'Invalid admin setup passcode.' });
    }
  } else if (adminAlreadyExists) {
    return res.status(403).json({
      error: 'An administrator account has already been claimed. Sign in as an existing administrator or configure ADMIN_PASSCODE.',
    });
  }

  if (!email || !String(email).includes('@') || !password || String(password).length < 8) {
    return res.status(400).json({ error: 'Valid email and password (8+ characters) are required.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(normalizedEmail) as { id: string } | undefined;
  let userId = existing?.id;

  if (!userId) {
    userId = generateId('usr');
    db.prepare(
      'INSERT INTO profiles (id, email, password_hash, full_name, city, country) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(userId, normalizedEmail, hashPassword(String(password)), String(fullName || 'Platform Administrator').trim(), 'Bengaluru', 'India');
  } else {
    db.prepare('UPDATE profiles SET password_hash = ? WHERE id = ?').run(hashPassword(String(password)), userId);
  }

  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(userId, 'citizen');
  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(userId, 'admin');
  logAudit(userId, 'claim_admin', 'profile', userId, 'Administrator access initialized');

  const token = createSession(userId);
  res.status(201).json({ token, user: getUserWithRoles(userId) });
});

app.post('/api/auth/password-reset/request', rateLimit(5, 60_000), (req, res) => {
  const { email } = req.body || {};
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = db.prepare('SELECT id FROM profiles WHERE email = ?').get(normalizedEmail) as { id: string } | undefined;
  if (!user) {
    return res.json({
      message: 'If an account matches that email, a password recovery token has been generated.',
    });
  }
  const resetCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 30).toISOString();
  db.prepare('INSERT INTO password_reset_tokens (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    resetCode,
    user.id,
    expiresAt
  );
  res.json({
    message: 'Recovery code generated (valid for 30 minutes).',
    recoveryCode: resetCode,
  });
});

app.post('/api/auth/password-reset/confirm', rateLimit(10, 60_000), (req, res) => {
  const { email, code, newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = db.prepare('SELECT id FROM profiles WHERE email = ?').get(normalizedEmail) as { id: string } | undefined;
  if (!user) {
    return res.status(400).json({ error: 'Invalid recovery details.' });
  }
  const tokenRow = db
    .prepare('SELECT token, expires_at, used FROM password_reset_tokens WHERE token = ? AND user_id = ?')
    .get(String(code || '').trim().toUpperCase(), user.id) as
    | { token: string; expires_at: string; used: number }
    | undefined;

  if (!tokenRow || tokenRow.used || new Date(tokenRow.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Recovery code is invalid or expired.' });
  }

  db.prepare('UPDATE profiles SET password_hash = ?, updated_at = datetime("now") WHERE id = ?').run(
    hashPassword(String(newPassword)),
    user.id
  );
  db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE token = ?').run(tokenRow.token);
  res.json({ ok: true, message: 'Password updated successfully. You can now sign in.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  const profile = db.prepare(
    'SELECT id, email, full_name, avatar_url, city, country, bio, notification_prefs, privacy_prefs, created_at FROM profiles WHERE id = ?'
  ).get(req.user!.id) as Record<string, unknown>;
  res.json({
    user: req.user,
    profile: {
      ...profile,
      notificationPrefs: JSON.parse(String(profile.notification_prefs || '{}')),
      privacyPrefs: JSON.parse(String(profile.privacy_prefs || '{}')),
    },
  });
});

app.patch('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  const { fullName, city, country, bio, avatarUrl, notificationPrefs, privacyPrefs } = req.body || {};
  const existing = db.prepare('SELECT * FROM profiles WHERE id = ?').get(req.user!.id) as Record<
    string,
    string | number | null
  >;
  db.prepare(
    `UPDATE profiles SET
      full_name = ?,
      city = ?,
      country = ?,
      bio = ?,
      avatar_url = ?,
      notification_prefs = ?,
      privacy_prefs = ?,
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    fullName ? String(fullName).trim().slice(0, 100) : String(existing.full_name || ''),
    city !== undefined ? String(city).trim().slice(0, 80) : String(existing.city || ''),
    country !== undefined ? String(country).trim().slice(0, 80) : String(existing.country || 'India'),
    bio !== undefined ? String(bio).trim().slice(0, 500) : String(existing.bio || ''),
    avatarUrl !== undefined ? String(avatarUrl).trim().slice(0, 300) : String(existing.avatar_url || ''),
    notificationPrefs ? JSON.stringify(notificationPrefs) : String(existing.notification_prefs || '{}'),
    privacyPrefs ? JSON.stringify(privacyPrefs) : String(existing.privacy_prefs || '{}'),
    req.user!.id
  );
  res.json({ user: getUserWithRoles(req.user!.id) });
});

// ---------- CATEGORIES & CONFIG ----------

app.get('/api/categories', (_req, res) => {
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC').all();
  res.json({ categories });
});

app.post('/api/categories', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const { name, description, icon, color } = req.body || {};
  if (!name || !description) {
    return res.status(400).json({ error: 'Category name and description are required.' });
  }
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const id = slug || generateId('cat');
  db.prepare(
    'INSERT INTO categories (id, name, slug, description, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?, 99)'
  ).run(id, String(name).trim(), slug, String(description).trim(), String(icon || 'Compass'), String(color || '#059669'));
  logAudit(req.user!.id, 'create_category', 'category', id, String(name));
  res.status(201).json({ id });
});

app.get('/api/config/upload-limits', (_req, res) => {
  res.json(getUploadLimits());
});

app.patch('/api/config/upload-limits', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const current = getUploadLimits();
  const next = {
    maxImageMb: Math.max(1, Math.min(25, Number(req.body.maxImageMb) || current.maxImageMb)),
    maxVideoMb: Math.max(5, Math.min(100, Number(req.body.maxVideoMb) || current.maxVideoMb)),
    maxVideoSeconds: Math.max(10, Math.min(180, Number(req.body.maxVideoSeconds) || current.maxVideoSeconds)),
    videoSampleFps: Math.max(0.5, Math.min(2, Number(req.body.videoSampleFps) || current.videoSampleFps)),
  };
  db.prepare(
    "INSERT INTO app_settings (key, value) VALUES ('upload_limits', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(JSON.stringify(next));
  logAudit(req.user!.id, 'update_upload_limits', 'settings', 'upload_limits', JSON.stringify(next));
  res.json(next);
});

// ---------- MEDIA UPLOAD & SAFE SERVING ----------

app.post('/api/media/upload', optionalAuth, rateLimit(40, 60_000), (req: AuthRequest, res) => {
  uploadMiddleware.single('file')(req, res, (err: unknown) => {
    if (err) {
      const msg = err instanceof Error ? err.message : 'File upload failed.';
      return res.status(400).json({ error: msg });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No media file received.' });
    }
    const limits = getUploadLimits();
    const mime = req.file.mimetype.toLowerCase();
    const isVideo = ALLOWED_VIDEO_MIMES.has(mime);
    const maxBytes = (isVideo ? limits.maxVideoMb : limits.maxImageMb) * 1024 * 1024;
    if (req.file.size > maxBytes) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        error: `File exceeds the ${isVideo ? limits.maxVideoMb : limits.maxImageMb} MB limit for ${isVideo ? 'videos' : 'images'}.`,
      });
    }

    const durationSeconds = Number(req.body?.durationSeconds || 0);
    if (isVideo && durationSeconds > limits.maxVideoSeconds) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        error: `Video duration (${Math.round(durationSeconds)}s) exceeds the ${limits.maxVideoSeconds}s limit.`,
      });
    }

    const mediaId = generateId('med');
    const url = `/api/media/${req.file.filename}`;
    const stage = ['original', 'progress', 'completion'].includes(req.body?.stage) ? req.body.stage : 'original';

    db.prepare(
      `INSERT INTO report_media (id, uploader_id, media_type, file_name, original_name, mime_type, size_bytes, duration_seconds, url, stage)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      mediaId,
      req.user?.id || null,
      isVideo ? 'video' : 'image',
      req.file.filename,
      req.file.originalname.slice(0, 200),
      mime,
      req.file.size,
      durationSeconds,
      url,
      stage
    );

    res.status(201).json({
      id: mediaId,
      mediaType: isVideo ? 'video' : 'image',
      fileName: req.file.filename,
      originalName: req.file.originalname,
      mimeType: mime,
      sizeBytes: req.file.size,
      durationSeconds,
      url,
      stage,
    });
  });
});

app.get('/api/media/:filename', (req, res) => {
  const filename = path.basename(req.params.filename);
  const resolved = path.resolve(uploadsDir, filename);
  if (!resolved.startsWith(uploadsDir + path.sep)) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  if (!fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Media file not found.' });
  }
  res.sendFile(resolved);
});

// ---------- GEMINI AI ANALYSIS (PHOTO & VIDEO) ----------

app.post('/api/ai/analyze', optionalAuth, rateLimit(20, 60_000), async (req: AuthRequest, res) => {
  const { mediaIds, userNote } = req.body || {};
  if (!Array.isArray(mediaIds) || mediaIds.length === 0) {
    return res.status(400).json({ error: 'Please upload at least one photo or video before running AI analysis.' });
  }

  const placeholders = mediaIds.map(() => '?').join(',');
  const mediaRows = db
    .prepare(`SELECT * FROM report_media WHERE id IN (${placeholders})`)
    .all(...mediaIds.map(String)) as Array<{
      id: string;
      media_type: 'image' | 'video';
      file_name: string;
      mime_type: string;
    }>;

  if (mediaRows.length === 0) {
    return res.status(404).json({ error: 'Uploaded media files could not be found.' });
  }

  const videoFiles = mediaRows.filter((m) => m.media_type === 'video');
  const imageFiles = mediaRows.filter((m) => m.media_type === 'image');

  const jobId = generateId('job');
  const limits = getUploadLimits();

  if (videoFiles.length > 0) {
    const primaryVideo = videoFiles[0];
    const resolvedVideo = path.resolve(uploadsDir, path.basename(primaryVideo.file_name));
    if (!resolvedVideo.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolvedVideo)) {
      return res.status(404).json({ error: 'Video file missing on server.' });
    }

    const job: AnalysisJob = {
      id: jobId,
      mediaIds: mediaRows.map((m) => m.id),
      type: 'video',
      status: 'Uploading',
      createdAt: Date.now(),
    };
    analysisJobs.set(jobId, job);

    // Run async Gemini video processing pipeline with real stage updates
    void (async () => {
      try {
        const result = await analyzeVideoWithGemini(resolvedVideo, primaryVideo.mime_type, {
          userNote: userNote ? String(userNote).slice(0, 500) : undefined,
          sampleFps: limits.videoSampleFps,
          maxSampleSeconds: limits.maxVideoSeconds,
          onStage: (stage) => {
            job.status = stage;
          },
        });
        job.status = 'Analysis Complete';
        job.analysis = result;
        db.prepare(
          `INSERT INTO ai_analyses (id, media_id, model_name, analysis_type, status, raw_json, confidence_note)
           VALUES (?, ?, 'gemini-4-hydrogen', 'video', 'Analysis Complete', ?, ?)`
        ).run(jobId, primaryVideo.id, JSON.stringify(result), result.evidenceLimitationsNote);
      } catch (err: unknown) {
        job.status = 'Analysis Failed';
        job.error = err instanceof Error ? err.message : 'Video analysis failed.';
        db.prepare(
          `INSERT INTO ai_analyses (id, media_id, model_name, analysis_type, status, raw_json, confidence_note)
           VALUES (?, ?, 'gemini-4-hydrogen', 'video', 'Analysis Failed', ?, ?)`
        ).run(jobId, primaryVideo.id, JSON.stringify({ error: job.error }), 'Video analysis failed.');
      }
    })();

    return res.status(202).json({ jobId, status: job.status, type: 'video' });
  }

  // Image analysis (fast synchronous or job-tracked)
  const resolvedImages = imageFiles
    .map((m) => ({
      id: m.id,
      path: path.resolve(uploadsDir, path.basename(m.file_name)),
      mimeType: m.mime_type,
    }))
    .filter((f) => f.path.startsWith(uploadsDir + path.sep) && fs.existsSync(f.path));

  if (resolvedImages.length === 0) {
    return res.status(404).json({ error: 'Image files missing on server.' });
  }

  try {
    const result = await analyzeImagesWithGemini(
      resolvedImages.map((f) => ({ path: f.path, mimeType: f.mimeType })),
      userNote ? String(userNote).slice(0, 500) : undefined
    );
    db.prepare(
      `INSERT INTO ai_analyses (id, media_id, model_name, analysis_type, status, raw_json, confidence_note)
       VALUES (?, ?, 'gemini-4-hydrogen', 'image', 'Analysis Complete', ?, ?)`
    ).run(jobId, resolvedImages[0].id, JSON.stringify(result), result.evidenceLimitationsNote);

    analysisJobs.set(jobId, {
      id: jobId,
      mediaIds: mediaRows.map((m) => m.id),
      type: 'image',
      status: 'Analysis Complete',
      analysis: result,
      createdAt: Date.now(),
    });

    return res.json({
      jobId,
      status: 'Analysis Complete',
      type: 'image',
      analysis: result,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Gemini AI image analysis failed.';
    return res.status(502).json({
      jobId,
      status: 'Analysis Failed',
      error: msg,
    });
  }
});

app.get('/api/ai/jobs/:jobId', (req, res) => {
  const job = analysisJobs.get(req.params.jobId);
  if (!job) {
    const row = db.prepare('SELECT * FROM ai_analyses WHERE id = ?').get(req.params.jobId) as
      | { id: string; analysis_type: 'image' | 'video'; status: AnalysisJob['status']; raw_json: string }
      | undefined;
    if (!row) {
      return res.status(404).json({ error: 'Analysis job not found.' });
    }
    const parsed = JSON.parse(row.raw_json);
    return res.json({
      jobId: row.id,
      type: row.analysis_type,
      status: row.status,
      analysis: row.status === 'Analysis Complete' ? parsed : undefined,
      error: row.status === 'Analysis Failed' ? parsed.error : undefined,
    });
  }
  res.json({
    jobId: job.id,
    type: job.type,
    status: job.status,
    analysis: job.analysis,
    error: job.error,
  });
});

// ---------- REPORTS & COMMUNITY FEED ----------

function hydrateReport(r: Record<string, unknown>, currentUserId?: string) {
  const media = db
    .prepare('SELECT * FROM report_media WHERE report_id = ? ORDER BY created_at ASC')
    .all(String(r.id));
  const supportCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM report_support WHERE report_id = ?')
    .get(String(r.id)) as { cnt: number };
  const commentCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM comments WHERE report_id = ? AND is_hidden = 0')
    .get(String(r.id)) as { cnt: number };
  const category = db.prepare('SELECT id, name, slug, color, icon FROM categories WHERE id = ?').get(String(r.category_id));
  const org = r.assigned_org_id
    ? db.prepare('SELECT id, name, verified, type FROM organizations WHERE id = ?').get(String(r.assigned_org_id))
    : null;
  const aiAnalysisRow = db
    .prepare('SELECT id, model_name, analysis_type, status, raw_json, confidence_note, created_at FROM ai_analyses WHERE report_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(String(r.id)) as { raw_json: string; model_name: string; analysis_type: string; status: string; confidence_note: string } | undefined;

  let userSupported = false;
  if (currentUserId) {
    const sup = db
      .prepare('SELECT 1 FROM report_support WHERE report_id = ? AND user_id = ?')
      .get(String(r.id), currentUserId);
    userSupported = Boolean(sup);
  }

  let reporterName = 'Anonymous Citizen';
  if (!r.is_anonymous && r.reporter_id) {
    const rep = db.prepare('SELECT full_name FROM profiles WHERE id = ?').get(String(r.reporter_id)) as
      | { full_name: string }
      | undefined;
    if (rep) reporterName = rep.full_name;
  } else if (!r.reporter_id && !r.is_anonymous) {
    reporterName = 'Community Member';
  }

  return {
    id: r.id,
    reportCode: r.report_code,
    reporterId: r.is_anonymous ? null : r.reporter_id,
    reporterName,
    isAnonymous: Boolean(r.is_anonymous),
    title: r.title,
    categoryId: r.category_id,
    category,
    description: r.description,
    visibleCondition: r.visible_condition,
    severity: r.severity,
    potentialRisks: r.potential_risks,
    suggestedSolution: r.suggested_solution,
    suggestedOrgType: r.suggested_org_type,
    assignedOrg: org,
    status: r.status,
    latitude: Number(r.public_latitude),
    longitude: Number(r.public_longitude),
    publicLocationLabel: r.public_location_label,
    city: r.city,
    country: r.country,
    hideExactLocation: Boolean(r.hide_exact_location),
    humanVerified: Boolean(r.human_verified),
    stillExistsConfirmations: Number(r.still_exists_confirmations || 0),
    resolvedConfirmations: Number(r.resolved_confirmations || 0),
    resolvedChallenges: Number(r.resolved_challenges || 0),
    isFlagged: Boolean(r.is_flagged),
    supportCount: supportCountRow.cnt,
    commentCount: commentCountRow.cnt,
    userSupported,
    media,
    aiAnalysis: aiAnalysisRow
      ? {
          modelName: aiAnalysisRow.model_name,
          analysisType: aiAnalysisRow.analysis_type,
          status: aiAnalysisRow.status,
          confidenceNote: aiAnalysisRow.confidence_note,
          data: JSON.parse(aiAnalysisRow.raw_json),
        }
      : null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

app.get('/api/reports', optionalAuth, (req: AuthRequest, res) => {
  const { category, severity, status, city, search, mine } = req.query;
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (category && category !== 'all') {
    conditions.push('category_id = ?');
    params.push(String(category));
  }
  if (severity && severity !== 'all') {
    conditions.push('severity = ?');
    params.push(String(severity));
  }
  if (status && status !== 'all') {
    conditions.push('status = ?');
    params.push(String(status));
  }
  if (city && city !== 'all') {
    conditions.push('LOWER(city) = LOWER(?)');
    params.push(String(city));
  }
  if (search) {
    conditions.push('(LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(public_location_label) LIKE ? OR LOWER(report_code) LIKE ?)');
    const q = `%${String(search).toLowerCase()}%`;
    params.push(q, q, q, q);
  }
  if (mine === 'true' && req.user) {
    conditions.push('reporter_id = ?');
    params.push(req.user.id);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM reports ${whereSql} ORDER BY datetime(created_at) DESC LIMIT 100`)
    .all(...params) as Array<Record<string, unknown>>;

  res.json({
    reports: rows.map((r) => hydrateReport(r, req.user?.id)),
  });
});

app.post('/api/reports', optionalAuth, rateLimit(15, 60_000), (req: AuthRequest, res) => {
  const {
    title,
    categoryId,
    description,
    visibleCondition,
    severity,
    potentialRisks,
    suggestedSolution,
    suggestedOrgType,
    latitude,
    longitude,
    publicLocationLabel,
    city,
    country,
    hideExactLocation,
    isAnonymous,
    mediaIds,
    aiJobId,
    userApproved,
  } = req.body || {};

  if (!userApproved) {
    return res.status(400).json({ error: 'Please review and confirm the report before submitting.' });
  }
  if (!title || String(title).trim().length < 5) {
    return res.status(400).json({ error: 'Problem title must be at least 5 characters.' });
  }
  if (!description || String(description).trim().length < 10) {
    return res.status(400).json({ error: 'Description must be at least 10 characters.' });
  }
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'Valid location coordinates are required.' });
  }

  // Basic spam check
  const combined = `${title} ${description}`.toLowerCase();
  if (combined.includes('http://') && (combined.match(/http:\/\//g)?.length || 0) > 2) {
    return res.status(400).json({ error: 'Submission blocked by automated spam filter.' });
  }

  const validCat = db.prepare('SELECT id FROM categories WHERE id = ?').get(String(categoryId || 'other')) as
    | { id: string }
    | undefined;
  const finalCategoryId = validCat ? validCat.id : 'other';

  const validSev = ['Low', 'Moderate', 'Serious', 'Critical'].includes(String(severity))
    ? String(severity)
    : 'Moderate';

  // Protect private residential coordinates by snapping public coordinates to ~110m grid when enabled
  const hideExact = hideExactLocation !== false;
  const publicLat = hideExact ? Math.round(lat * 1000) / 1000 : lat;
  const publicLng = hideExact ? Math.round(lng * 1000) / 1000 : lng;

  const reportId = generateId('rep');
  const reportCode = generateReportCode();

  db.prepare(
    `INSERT INTO reports (
      id, report_code, reporter_id, is_anonymous, title, category_id, description,
      visible_condition, severity, potential_risks, suggested_solution, suggested_org_type,
      status, latitude, longitude, public_latitude, public_longitude,
      public_location_label, city, country, hide_exact_location, human_verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?, ?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(
    reportId,
    reportCode,
    req.user?.id || null,
    isAnonymous ? 1 : 0,
    String(title).trim().slice(0, 160),
    finalCategoryId,
    String(description).trim().slice(0, 2000),
    String(visibleCondition || '').trim().slice(0, 1000),
    validSev,
    String(potentialRisks || '').trim().slice(0, 1000),
    String(suggestedSolution || '').trim().slice(0, 1000),
    String(suggestedOrgType || '').trim().slice(0, 200),
    lat,
    lng,
    publicLat,
    publicLng,
    String(publicLocationLabel || `${city || 'Local Area'}`).trim().slice(0, 160),
    String(city || 'Bengaluru').trim().slice(0, 80),
    String(country || 'India').trim().slice(0, 80),
    hideExact ? 1 : 0
  );

  if (Array.isArray(mediaIds) && mediaIds.length > 0) {
    const updMedia = db.prepare('UPDATE report_media SET report_id = ? WHERE id = ?');
    const insRes = db.prepare(
      'INSERT INTO resolution_evidence (id, report_id, uploaded_by, stage, media_type, media_url, caption) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const mId of mediaIds) {
      updMedia.run(reportId, String(mId));
      const mRow = db.prepare('SELECT media_type, url FROM report_media WHERE id = ?').get(String(mId)) as
        | { media_type: string; url: string }
        | undefined;
      if (mRow) {
        insRes.run(
          generateId('res'),
          reportId,
          req.user?.id || null,
          'original',
          mRow.media_type,
          mRow.url,
          'Original reported evidence'
        );
      }
    }
  }

  if (aiJobId) {
    db.prepare('UPDATE ai_analyses SET report_id = ? WHERE id = ?').run(reportId, String(aiJobId));
  }

  db.prepare(
    'INSERT INTO status_updates (id, report_id, updated_by, status, note) VALUES (?, ?, ?, ?, ?)'
  ).run(
    generateId('stu'),
    reportId,
    req.user?.id || null,
    'Submitted',
    'Report reviewed and approved by reporter. Pending human moderation & community verification.'
  );

  if (req.user) {
    createNotification(
      req.user.id,
      'report_submitted',
      `Report ${reportCode} Submitted`,
      `Your report "${String(title).trim()}" is live and awaiting verification.`,
      `report:${reportId}`
    );
  }

  const created = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId) as Record<string, unknown>;
  res.status(201).json({ report: hydrateReport(created, req.user?.id) });
});

app.get('/api/reports/:id', optionalAuth, (req: AuthRequest, res) => {
  const row = db.prepare('SELECT * FROM reports WHERE id = ? OR report_code = ?').get(
    req.params.id,
    req.params.id
  ) as Record<string, unknown> | undefined;

  if (!row) {
    return res.status(404).json({ error: 'Report not found.' });
  }

  const comments = db
    .prepare(
      `SELECT c.*, p.full_name as author_name, p.avatar_url as author_avatar
       FROM comments c
       LEFT JOIN profiles p ON p.id = c.user_id
       WHERE c.report_id = ? AND c.is_hidden = 0
       ORDER BY datetime(c.created_at) DESC`
    )
    .all(String(row.id));

  const timeline = db
    .prepare(
      `SELECT s.*, p.full_name as updated_by_name
       FROM status_updates s
       LEFT JOIN profiles p ON p.id = s.updated_by
       WHERE s.report_id = ?
       ORDER BY datetime(s.created_at) ASC`
    )
    .all(String(row.id));

  const resolutionEvidence = db
    .prepare(
      `SELECT r.*, p.full_name as uploaded_by_name
       FROM resolution_evidence r
       LEFT JOIN profiles p ON p.id = r.uploaded_by
       WHERE r.report_id = ?
       ORDER BY datetime(r.created_at) ASC`
    )
    .all(String(row.id));

  res.json({
    report: hydrateReport(row, req.user?.id),
    comments,
    timeline,
    resolutionEvidence,
  });
});

app.post('/api/reports/:id/support', requireAuth, rateLimit(30, 60_000), (req: AuthRequest, res) => {
  const report = db.prepare('SELECT id, reporter_id, title FROM reports WHERE id = ?').get(req.params.id) as
    | { id: string; reporter_id: string | null; title: string }
    | undefined;
  if (!report) return res.status(404).json({ error: 'Report not found.' });

  const existing = db
    .prepare('SELECT id FROM report_support WHERE report_id = ? AND user_id = ?')
    .get(report.id, req.user!.id);

  let supported = false;
  if (existing) {
    db.prepare('DELETE FROM report_support WHERE report_id = ? AND user_id = ?').run(report.id, req.user!.id);
    supported = false;
  } else {
    db.prepare('INSERT INTO report_support (report_id, user_id, is_following) VALUES (?, ?, 1)').run(
      report.id,
      req.user!.id
    );
    supported = true;
    if (report.reporter_id && report.reporter_id !== req.user!.id) {
      createNotification(
        report.reporter_id,
        'support',
        'New Community Support',
        `${req.user!.fullName} supported your report "${report.title}".`,
        `report:${report.id}`
      );
    }
  }

  const count = db.prepare('SELECT COUNT(*) as cnt FROM report_support WHERE report_id = ?').get(report.id) as {
    cnt: number;
  };
  res.json({ supported, supportCount: count.cnt });
});

app.post('/api/reports/:id/comments', requireAuth, rateLimit(20, 60_000), (req: AuthRequest, res) => {
  const report = db.prepare('SELECT id, reporter_id, title FROM reports WHERE id = ?').get(req.params.id) as
    | { id: string; reporter_id: string | null; title: string }
    | undefined;
  if (!report) return res.status(404).json({ error: 'Report not found.' });

  const { body, commentType } = req.body || {};
  if (!body || String(body).trim().length < 2) {
    return res.status(400).json({ error: 'Comment cannot be empty.' });
  }

  const validType = ['comment', 'solution_suggestion', 'still_exists', 'abuse_flag'].includes(String(commentType))
    ? String(commentType)
    : 'comment';

  const commentId = generateId('cmt');
  db.prepare(
    'INSERT INTO comments (id, report_id, user_id, body, comment_type) VALUES (?, ?, ?, ?, ?)'
  ).run(commentId, report.id, req.user!.id, String(body).trim().slice(0, 1000), validType);

  if (validType === 'still_exists') {
    db.prepare('UPDATE reports SET still_exists_confirmations = still_exists_confirmations + 1 WHERE id = ?').run(
      report.id
    );
  } else if (validType === 'abuse_flag') {
    db.prepare('UPDATE reports SET is_flagged = 1 WHERE id = ?').run(report.id);
  }

  if (report.reporter_id && report.reporter_id !== req.user!.id && validType !== 'abuse_flag') {
    createNotification(
      report.reporter_id,
      'comment',
      'New Comment on Report',
      `${req.user!.fullName} commented on "${report.title}".`,
      `report:${report.id}`
    );
  }

  const created = db
    .prepare(
      `SELECT c.*, p.full_name as author_name, p.avatar_url as author_avatar
       FROM comments c LEFT JOIN profiles p ON p.id = c.user_id WHERE c.id = ?`
    )
    .get(commentId);
  res.status(201).json({ comment: created });
});

app.post('/api/reports/:id/evidence', requireAuth, (req: AuthRequest, res) => {
  const report = db.prepare('SELECT id, reporter_id, assigned_org_id, title FROM reports WHERE id = ?').get(req.params.id) as
    | { id: string; reporter_id: string | null; assigned_org_id: string | null; title: string }
    | undefined;
  if (!report) return res.status(404).json({ error: 'Report not found.' });

  const { mediaId, stage, caption } = req.body || {};
  const validStage = ['original', 'progress', 'completion'].includes(String(stage)) ? String(stage) : 'progress';
  const isPrivileged = req.user!.roles.some((r) => ['admin', 'verified_authority', 'organization', 'volunteer'].includes(r));

  if ((validStage === 'progress' || validStage === 'completion') && !isPrivileged && report.reporter_id !== req.user!.id) {
    return res.status(403).json({
      error: 'Progress and completion evidence can only be uploaded by authorized organizations, authorities, volunteers, or the original reporter.',
    });
  }

  const media = db.prepare('SELECT * FROM report_media WHERE id = ?').get(String(mediaId)) as
    | { id: string; media_type: string; url: string }
    | undefined;
  if (!media) {
    return res.status(404).json({ error: 'Uploaded media not found.' });
  }

  db.prepare('UPDATE report_media SET report_id = ?, stage = ? WHERE id = ?').run(report.id, validStage, media.id);
  const resId = generateId('res');
  db.prepare(
    'INSERT INTO resolution_evidence (id, report_id, uploaded_by, stage, media_type, media_url, caption) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    resId,
    report.id,
    req.user!.id,
    validStage,
    media.media_type,
    media.url,
    String(caption || `${validStage} evidence`).trim().slice(0, 300)
  );

  if (report.reporter_id && report.reporter_id !== req.user!.id) {
    createNotification(
      report.reporter_id,
      'evidence',
      'New Resolution Evidence Added',
      `${req.user!.fullName} uploaded ${validStage} evidence for "${report.title}".`,
      `report:${report.id}`
    );
  }

  res.status(201).json({ id: resId });
});

app.post('/api/reports/:id/resolution-vote', requireAuth, (req: AuthRequest, res) => {
  const { vote } = req.body || {};
  if (vote !== 'confirm' && vote !== 'challenge') {
    return res.status(400).json({ error: 'Vote must be confirm or challenge.' });
  }
  const col = vote === 'confirm' ? 'resolved_confirmations' : 'resolved_challenges';
  db.prepare(`UPDATE reports SET ${col} = ${col} + 1 WHERE id = ?`).run(req.params.id);
  const updated = db.prepare('SELECT resolved_confirmations, resolved_challenges FROM reports WHERE id = ?').get(req.params.id);
  res.json(updated);
});

app.patch(
  '/api/reports/:id/status',
  requireAuth,
  requireRole('admin', 'verified_authority', 'organization'),
  (req: AuthRequest, res) => {
    const { status, note, organizationName, evidenceUrl } = req.body || {};
    const allowedStatuses = [
      'Submitted',
      'Under Review',
      'Verified',
      'Forwarded to Organization',
      'In Progress',
      'Resolved',
      'Reopened',
    ];
    if (!allowedStatuses.includes(String(status))) {
      return res.status(400).json({ error: 'Invalid report status.' });
    }
    const report = db.prepare('SELECT id, reporter_id, title FROM reports WHERE id = ?').get(req.params.id) as
      | { id: string; reporter_id: string | null; title: string }
      | undefined;
    if (!report) return res.status(404).json({ error: 'Report not found.' });

    const humanVerified = ['Verified', 'Forwarded to Organization', 'In Progress', 'Resolved'].includes(String(status)) ? 1 : 0;
    db.prepare(
      `UPDATE reports SET status = ?, human_verified = CASE WHEN ? = 1 THEN 1 ELSE human_verified END, updated_at = datetime('now') WHERE id = ?`
    ).run(String(status), humanVerified, report.id);

    db.prepare(
      'INSERT INTO status_updates (id, report_id, updated_by, status, organization_name, note, evidence_url) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      generateId('stu'),
      report.id,
      req.user!.id,
      String(status),
      String(organizationName || '').trim().slice(0, 120),
      String(note || `Status updated to ${status}.`).trim().slice(0, 500),
      String(evidenceUrl || '').trim().slice(0, 300)
    );

    logAudit(req.user!.id, 'update_report_status', 'report', report.id, `${status}: ${note || ''}`);

    if (report.reporter_id) {
      createNotification(
        report.reporter_id,
        'status_change',
        `Report Updated: ${status}`,
        `"${report.title}" is now marked ${status}.`,
        `report:${report.id}`
      );
    }
    const followers = db
      .prepare('SELECT user_id FROM report_support WHERE report_id = ? AND is_following = 1')
      .all(report.id) as { user_id: string }[];
    for (const f of followers) {
      if (f.user_id !== report.reporter_id && f.user_id !== req.user!.id) {
        createNotification(
          f.user_id,
          'status_change',
          `Followed Report: ${status}`,
          `"${report.title}" was updated to ${status}.`,
          `report:${report.id}`
        );
      }
    }

    res.json({ ok: true, status });
  }
);

// ---------- VOLUNTEERS & COMMUNITY EVENTS ----------

app.get('/api/volunteers/profile', requireAuth, (req: AuthRequest, res) => {
  const volunteer = db.prepare('SELECT * FROM volunteers WHERE user_id = ?').get(req.user!.id);
  const participations = db
    .prepare(
      `SELECT ep.*, ce.title as event_title, ce.event_date, ce.city, ce.location_label
       FROM event_participants ep
       JOIN community_events ce ON ce.id = ep.event_id
       WHERE ep.user_id = ?
       ORDER BY datetime(ep.created_at) DESC`
    )
    .all(req.user!.id);
  res.json({ volunteer, participations });
});

app.post('/api/volunteers/register', requireAuth, (req: AuthRequest, res) => {
  const { skills, availability, city, bio, emergencyContactVerified } = req.body || {};
  const skillsJson = JSON.stringify(Array.isArray(skills) ? skills : ['Community Cleanup']);
  const existing = db.prepare('SELECT id FROM volunteers WHERE user_id = ?').get(req.user!.id);
  if (existing) {
    db.prepare(
      'UPDATE volunteers SET skills = ?, availability = ?, city = ?, bio = ?, emergency_contact_verified = ? WHERE user_id = ?'
    ).run(
      skillsJson,
      String(availability || 'Weekends'),
      String(city || req.user!.city || 'Bengaluru'),
      String(bio || '').slice(0, 400),
      emergencyContactVerified ? 1 : 0,
      req.user!.id
    );
  } else {
    db.prepare(
      'INSERT INTO volunteers (id, user_id, skills, availability, city, bio, emergency_contact_verified) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      generateId('vol'),
      req.user!.id,
      skillsJson,
      String(availability || 'Weekends'),
      String(city || req.user!.city || 'Bengaluru'),
      String(bio || '').slice(0, 400),
      emergencyContactVerified ? 1 : 0
    );
  }
  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(req.user!.id, 'volunteer');
  res.json({ user: getUserWithRoles(req.user!.id) });
});

app.get('/api/events', optionalAuth, (req: AuthRequest, res) => {
  const events = db
    .prepare(
      `SELECT ce.*, o.name as organization_name, o.verified as organization_verified,
        (SELECT COUNT(*) FROM event_participants ep WHERE ep.event_id = ce.id AND ep.status IN ('pending','approved','attended')) as participant_count
       FROM community_events ce
       LEFT JOIN organizations o ON o.id = ce.organization_id
       ORDER BY ce.event_date ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const userJoins = req.user
    ? (db.prepare('SELECT event_id, status FROM event_participants WHERE user_id = ?').all(req.user.id) as Array<{
        event_id: string;
        status: string;
      }>)
    : [];
  const joinMap = new Map(userJoins.map((j) => [j.event_id, j.status]));

  res.json({
    events: events.map((e) => ({
      ...e,
      myStatus: joinMap.get(String(e.id)) || null,
    })),
  });
});

app.post('/api/events', requireAuth, requireRole('organization', 'verified_authority', 'admin'), (req: AuthRequest, res) => {
  const { title, category, description, locationLabel, city, eventDate, maxParticipants, safetyGuidelines } = req.body || {};
  if (!title || !description || !locationLabel || !eventDate) {
    return res.status(400).json({ error: 'Title, description, location, and date are required.' });
  }
  const org = db.prepare('SELECT id FROM organizations WHERE owner_user_id = ?').get(req.user!.id) as
    | { id: string }
    | undefined;

  const eventId = generateId('evt');
  db.prepare(
    `INSERT INTO community_events (id, organization_id, created_by, title, category, description, location_label, city, event_date, max_participants, safety_guidelines, image_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    eventId,
    org?.id || null,
    req.user!.id,
    String(title).trim().slice(0, 140),
    String(category || 'Community Cleanup'),
    String(description).trim().slice(0, 1000),
    String(locationLabel).trim().slice(0, 160),
    String(city || req.user!.city || 'Bengaluru').trim(),
    String(eventDate).trim(),
    Math.max(5, Math.min(500, Number(maxParticipants) || 30)),
    String(safetyGuidelines || 'Wear closed-toe shoes, bring water, and follow the event lead safety briefing.').trim(),
    '/src/assets/images/volunteer_cleanup_drive_1796376009054.jpg'
  );
  res.status(201).json({ id: eventId });
});

app.post('/api/events/:id/join', requireAuth, (req: AuthRequest, res) => {
  const event = db.prepare('SELECT id, title, max_participants FROM community_events WHERE id = ?').get(req.params.id) as
    | { id: string; title: string; max_participants: number }
    | undefined;
  if (!event) return res.status(404).json({ error: 'Event not found.' });

  const existing = db
    .prepare('SELECT id FROM event_participants WHERE event_id = ? AND user_id = ?')
    .get(event.id, req.user!.id);
  if (existing) {
    return res.json({ status: 'pending', message: 'You are already registered for this event.' });
  }

  db.prepare(
    'INSERT INTO event_participants (id, event_id, user_id, status, note) VALUES (?, ?, ?, ?, ?)'
  ).run(generateId('ep'), event.id, req.user!.id, 'pending', String(req.body?.note || '').slice(0, 300));

  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(req.user!.id, 'volunteer');
  createNotification(
    req.user!.id,
    'volunteer_event',
    'Volunteer Registration Submitted',
    `Your request to join "${event.title}" is pending organizer approval.`,
    'volunteers'
  );
  res.status(201).json({ status: 'pending' });
});

app.patch(
  '/api/events/:id/participants/:userId',
  requireAuth,
  requireRole('organization', 'verified_authority', 'admin'),
  (req: AuthRequest, res) => {
    const { status } = req.body || {};
    if (!['approved', 'declined', 'attended'].includes(String(status))) {
      return res.status(400).json({ error: 'Invalid participant status.' });
    }
    db.prepare('UPDATE event_participants SET status = ? WHERE event_id = ? AND user_id = ?').run(
      String(status),
      req.params.id,
      req.params.userId
    );
    if (status === 'attended') {
      db.prepare('UPDATE volunteers SET hours_contributed = hours_contributed + 3 WHERE user_id = ?').run(
        req.params.userId
      );
    }
    res.json({ ok: true });
  }
);

// ---------- ORGANIZATIONS & VERIFICATION ----------

app.get('/api/organizations', optionalAuth, (req: AuthRequest, res) => {
  const orgs = db
    .prepare(
      `SELECT o.*,
        (SELECT COUNT(*) FROM reports r WHERE r.assigned_org_id = o.id) as assigned_reports,
        (SELECT COUNT(*) FROM reports r WHERE r.assigned_org_id = o.id AND r.status = 'Resolved') as resolved_reports
       FROM organizations o
       ORDER BY o.verified DESC, datetime(o.created_at) DESC`
    )
    .all();
  res.json({ organizations: orgs });
});

app.post('/api/organizations', requireAuth, (req: AuthRequest, res) => {
  const { name, type, description, city, country, website, contactEmail, registrationNumber, documentName, focusCategories } = req.body || {};
  if (!name || !description || !city || !contactEmail) {
    return res.status(400).json({ error: 'Organization name, description, city, and contact email are required.' });
  }

  const orgId = generateId('org');
  db.prepare(
    `INSERT INTO organizations (id, owner_user_id, name, type, description, city, country, website, contact_email, verified, focus_categories)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    orgId,
    req.user!.id,
    String(name).trim().slice(0, 120),
    String(type || 'Civic NGO').trim().slice(0, 80),
    String(description).trim().slice(0, 1000),
    String(city).trim().slice(0, 80),
    String(country || 'India').trim().slice(0, 80),
    String(website || '').trim().slice(0, 200),
    String(contactEmail).trim().slice(0, 120),
    JSON.stringify(Array.isArray(focusCategories) ? focusCategories : [])
  );

  if (registrationNumber && documentName) {
    db.prepare(
      `INSERT INTO organization_verification (id, organization_id, registration_number, document_name, status)
       VALUES (?, ?, ?, ?, 'pending')`
    ).run(generateId('ov'), orgId, String(registrationNumber).trim(), String(documentName).trim());
  }

  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(req.user!.id, 'organization');
  res.status(201).json({ id: orgId, user: getUserWithRoles(req.user!.id) });
});

app.get('/api/organizations/mine', requireAuth, (req: AuthRequest, res) => {
  const orgs = db.prepare('SELECT * FROM organizations WHERE owner_user_id = ?').all(req.user!.id);
  const verifications = db
    .prepare(
      `SELECT ov.*, o.name as org_name FROM organization_verification ov
       JOIN organizations o ON o.id = ov.organization_id
       WHERE o.owner_user_id = ?`
    )
    .all(req.user!.id);
  const participants = db
    .prepare(
      `SELECT ep.*, ce.title as event_title, p.full_name as volunteer_name, p.city as volunteer_city
       FROM event_participants ep
       JOIN community_events ce ON ce.id = ep.event_id
       JOIN profiles p ON p.id = ep.user_id
       WHERE ce.created_by = ? OR ce.organization_id IN (SELECT id FROM organizations WHERE owner_user_id = ?)`
    )
    .all(req.user!.id, req.user!.id);
  res.json({ organizations: orgs, verifications, participants });
});

app.patch('/api/organizations/:id/verify', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const { approved, notes } = req.body || {};
  const status = approved ? 'approved' : 'rejected';
  db.prepare('UPDATE organizations SET verified = ? WHERE id = ?').run(approved ? 1 : 0, req.params.id);
  db.prepare(
    `UPDATE organization_verification SET status = ?, notes = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE organization_id = ?`
  ).run(status, String(notes || ''), req.user!.id, req.params.id);

  const org = db.prepare('SELECT owner_user_id, name FROM organizations WHERE id = ?').get(req.params.id) as
    | { owner_user_id: string | null; name: string }
    | undefined;
  if (org?.owner_user_id) {
    createNotification(
      org.owner_user_id,
      'org_verification',
      approved ? 'Organization Verified' : 'Organization Verification Update',
      `${org.name} verification status: ${status}.`,
      'organizations'
    );
  }
  logAudit(req.user!.id, 'verify_organization', 'organization', req.params.id, status);
  res.json({ ok: true, status });
});

// ---------- ADMIN MODERATION & GOVERNANCE ----------

app.get('/api/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
  const users = db
    .prepare(
      `SELECT p.id, p.email, p.full_name, p.city, p.country, p.suspended, p.created_at,
        GROUP_CONCAT(ur.role) as roles_csv
       FROM profiles p
       LEFT JOIN user_roles ur ON ur.user_id = p.id
       GROUP BY p.id
       ORDER BY datetime(p.created_at) DESC LIMIT 100`
    )
    .all();

  const pendingVerifications = db
    .prepare(
      `SELECT ov.*, o.name as org_name, o.city, o.type, o.contact_email
       FROM organization_verification ov
       JOIN organizations o ON o.id = ov.organization_id
       ORDER BY datetime(ov.created_at) DESC`
    )
    .all();

  const flaggedComments = db
    .prepare(
      `SELECT c.*, p.full_name as author_name, r.report_code, r.title as report_title
       FROM comments c
       LEFT JOIN profiles p ON p.id = c.user_id
       LEFT JOIN reports r ON r.id = c.report_id
       WHERE c.comment_type = 'abuse_flag' OR c.is_hidden = 1
       ORDER BY datetime(c.created_at) DESC LIMIT 50`
    )
    .all();

  const auditLogs = db
    .prepare(
      `SELECT a.*, p.full_name as actor_name
       FROM audit_logs a
       LEFT JOIN profiles p ON p.id = a.actor_id
       ORDER BY datetime(a.created_at) DESC LIMIT 50`
    )
    .all();

  // Simple duplicate detection: reports with same category within ~0.005 degrees (~500m)
  const reportsList = db
    .prepare('SELECT id, report_code, title, category_id, public_latitude, public_longitude, status, city FROM reports')
    .all() as Array<{
      id: string;
      report_code: string;
      title: string;
      category_id: string;
      public_latitude: number;
      public_longitude: number;
      status: string;
      city: string;
    }>;

  const duplicateClusters: Array<{ primary: string; candidate: string; categoryId: string; city: string }> = [];
  for (let i = 0; i < reportsList.length; i++) {
    for (let j = i + 1; j < reportsList.length; j++) {
      const a = reportsList[i];
      const b = reportsList[j];
      if (
        a.category_id === b.category_id &&
        Math.abs(a.public_latitude - b.public_latitude) < 0.005 &&
        Math.abs(a.public_longitude - b.public_longitude) < 0.005
      ) {
        duplicateClusters.push({
          primary: `${a.report_code}: ${a.title}`,
          candidate: `${b.report_code}: ${b.title}`,
          categoryId: a.category_id,
          city: a.city,
        });
      }
    }
  }

  res.json({
    users,
    pendingVerifications,
    flaggedComments,
    auditLogs,
    duplicateClusters,
  });
});

app.patch('/api/admin/users/:id', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const { suspended, grantRole } = req.body || {};
  if (typeof suspended === 'boolean') {
    db.prepare('UPDATE profiles SET suspended = ? WHERE id = ?').run(suspended ? 1 : 0, req.params.id);
    logAudit(req.user!.id, suspended ? 'suspend_user' : 'unsuspend_user', 'profile', req.params.id);
  }
  if (grantRole && ['citizen', 'volunteer', 'organization', 'verified_authority', 'admin'].includes(String(grantRole))) {
    db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(req.params.id, String(grantRole));
    logAudit(req.user!.id, 'grant_role', 'profile', req.params.id, String(grantRole));
  }
  res.json({ ok: true });
});

app.patch('/api/admin/reports/:id/assign', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const { organizationId, humanVerified, isFlagged } = req.body || {};
  if (organizationId !== undefined) {
    db.prepare(
      `UPDATE reports SET assigned_org_id = ?, status = CASE WHEN status = 'Submitted' THEN 'Forwarded to Organization' ELSE status END, updated_at = datetime('now') WHERE id = ?`
    ).run(organizationId || null, req.params.id);
    if (organizationId) {
      const org = db.prepare('SELECT name FROM organizations WHERE id = ?').get(String(organizationId)) as
        | { name: string }
        | undefined;
      db.prepare(
        'INSERT INTO status_updates (id, report_id, updated_by, status, organization_name, note) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        generateId('stu'),
        req.params.id,
        req.user!.id,
        'Forwarded to Organization',
        org?.name || '',
        `Assigned by administrator to ${org?.name || 'partner organization'}.`
      );
    }
    logAudit(req.user!.id, 'assign_report', 'report', req.params.id, String(organizationId || 'unassigned'));
  }
  if (typeof humanVerified === 'boolean') {
    db.prepare('UPDATE reports SET human_verified = ? WHERE id = ?').run(humanVerified ? 1 : 0, req.params.id);
    logAudit(req.user!.id, 'verify_report', 'report', req.params.id, String(humanVerified));
  }
  if (typeof isFlagged === 'boolean') {
    db.prepare('UPDATE reports SET is_flagged = ? WHERE id = ?').run(isFlagged ? 1 : 0, req.params.id);
  }
  res.json({ ok: true });
});

app.patch('/api/admin/comments/:id', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const { isHidden } = req.body || {};
  db.prepare('UPDATE comments SET is_hidden = ? WHERE id = ?').run(isHidden ? 1 : 0, req.params.id);
  logAudit(req.user!.id, isHidden ? 'hide_comment' : 'restore_comment', 'comment', req.params.id);
  res.json({ ok: true });
});

// ---------- LIVE IMPACT ANALYTICS (100% SQL-DERIVED) ----------

app.get('/api/stats/impact', (_req, res) => {
  const totalReports = (db.prepare('SELECT COUNT(*) as c FROM reports').get() as { c: number }).c;
  const verifiedReports = (db.prepare('SELECT COUNT(*) as c FROM reports WHERE human_verified = 1').get() as { c: number }).c;
  const resolvedReports = (db.prepare("SELECT COUNT(*) as c FROM reports WHERE status = 'Resolved'").get() as { c: number }).c;
  const inProgressReports = (
    db.prepare("SELECT COUNT(*) as c FROM reports WHERE status IN ('In Progress','Forwarded to Organization','Under Review','Verified')").get() as { c: number }
  ).c;
  const activeVolunteers = (db.prepare('SELECT COUNT(*) as c FROM volunteers').get() as { c: number }).c;
  const verifiedOrganizations = (db.prepare('SELECT COUNT(*) as c FROM organizations WHERE verified = 1').get() as { c: number }).c;
  const communityProjects = (db.prepare('SELECT COUNT(*) as c FROM community_events').get() as { c: number }).c;

  const topCategories = db
    .prepare(
      `SELECT c.id, c.name, c.color, COUNT(r.id) as count
       FROM categories c
       LEFT JOIN reports r ON r.category_id = c.id
       GROUP BY c.id
       ORDER BY count DESC, c.sort_order ASC
       LIMIT 8`
    )
    .all();

  const areaImpact = db
    .prepare(
      `SELECT city,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) as resolved,
        SUM(CASE WHEN status != 'Resolved' THEN 1 ELSE 0 END) as active
       FROM reports
       GROUP BY city
       ORDER BY total DESC
       LIMIT 10`
    )
    .all();

  const monthlyResolution = db
    .prepare(
      `SELECT strftime('%Y-%m', created_at) as month,
        COUNT(*) as submitted,
        SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) as resolved
       FROM reports
       GROUP BY strftime('%Y-%m', created_at)
       ORDER BY month ASC
       LIMIT 12`
    )
    .all();

  res.json({
    totals: {
      totalReports,
      verifiedReports,
      resolvedReports,
      inProgressReports,
      activeVolunteers,
      verifiedOrganizations,
      communityProjects,
    },
    topCategories,
    areaImpact,
    monthlyResolution,
  });
});

// ---------- NOTIFICATIONS ----------

app.get('/api/notifications', requireAuth, (req: AuthRequest, res) => {
  const items = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY datetime(created_at) DESC LIMIT 50')
    .all(req.user!.id);
  const unread = db
    .prepare('SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(req.user!.id) as { cnt: number };
  res.json({ notifications: items, unreadCount: unread.cnt });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

// ---------- VITE / STATIC FRONTEND SERVING ----------

async function startServer() {
  const PORT = 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CommunityFix AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CommunityFix AI server:', err);
  process.exit(1);
});
