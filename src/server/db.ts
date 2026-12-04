import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'communityfix.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    full_name TEXT NOT NULL,
    avatar_url TEXT DEFAULT '',
    city TEXT DEFAULT '',
    country TEXT DEFAULT 'India',
    bio TEXT DEFAULT '',
    suspended INTEGER DEFAULT 0,
    notification_prefs TEXT DEFAULT '{"email":true,"statusUpdates":true,"comments":true,"volunteer":true}',
    privacy_prefs TEXT DEFAULT '{"hideExactAddress":true,"anonymousDefault":false}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS user_roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('citizen','volunteer','organization','verified_authority','admin')),
    granted_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, role)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    used INTEGER DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    icon TEXT NOT NULL,
    color TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS organizations (
    id TEXT PRIMARY KEY,
    owner_user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    description TEXT NOT NULL,
    city TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'India',
    website TEXT DEFAULT '',
    contact_email TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    focus_categories TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS organization_verification (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    registration_number TEXT NOT NULL,
    document_name TEXT NOT NULL,
    document_url TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
    reviewed_by TEXT REFERENCES profiles(id),
    reviewed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    report_code TEXT UNIQUE NOT NULL,
    reporter_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
    is_anonymous INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    category_id TEXT NOT NULL REFERENCES categories(id),
    description TEXT NOT NULL,
    visible_condition TEXT NOT NULL DEFAULT '',
    severity TEXT NOT NULL CHECK (severity IN ('Low','Moderate','Serious','Critical')),
    potential_risks TEXT NOT NULL DEFAULT '',
    suggested_solution TEXT NOT NULL DEFAULT '',
    suggested_org_type TEXT NOT NULL DEFAULT '',
    assigned_org_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted','Under Review','Verified','Forwarded to Organization','In Progress','Resolved','Reopened')),
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    public_latitude REAL NOT NULL,
    public_longitude REAL NOT NULL,
    public_location_label TEXT NOT NULL,
    city TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'India',
    hide_exact_location INTEGER NOT NULL DEFAULT 1,
    human_verified INTEGER NOT NULL DEFAULT 0,
    still_exists_confirmations INTEGER NOT NULL DEFAULT 0,
    resolved_confirmations INTEGER NOT NULL DEFAULT 0,
    resolved_challenges INTEGER NOT NULL DEFAULT 0,
    is_flagged INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS report_media (
    id TEXT PRIMARY KEY,
    report_id TEXT REFERENCES reports(id) ON DELETE CASCADE,
    uploader_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
    media_type TEXT NOT NULL CHECK (media_type IN ('image','video')),
    file_name TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    duration_seconds REAL DEFAULT 0,
    url TEXT NOT NULL,
    stage TEXT NOT NULL DEFAULT 'original' CHECK (stage IN ('original','progress','completion')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS ai_analyses (
    id TEXT PRIMARY KEY,
    report_id TEXT REFERENCES reports(id) ON DELETE CASCADE,
    media_id TEXT REFERENCES report_media(id) ON DELETE SET NULL,
    model_name TEXT NOT NULL,
    analysis_type TEXT NOT NULL CHECK (analysis_type IN ('image','video')),
    status TEXT NOT NULL CHECK (status IN ('Uploading','Processing','Analyzing','Analysis Complete','Analysis Failed')),
    raw_json TEXT NOT NULL,
    confidence_note TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS report_support (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    is_following INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(report_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    comment_type TEXT NOT NULL DEFAULT 'comment' CHECK (comment_type IN ('comment','solution_suggestion','still_exists','abuse_flag')),
    is_hidden INTEGER NOT NULL DEFAULT 0,
    flagged_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS status_updates (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    updated_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
    status TEXT NOT NULL,
    organization_name TEXT DEFAULT '',
    note TEXT NOT NULL,
    evidence_url TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS resolution_evidence (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    uploaded_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
    stage TEXT NOT NULL CHECK (stage IN ('original','progress','completion')),
    media_type TEXT NOT NULL CHECK (media_type IN ('image','video')),
    media_url TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS volunteers (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
    skills TEXT NOT NULL DEFAULT '[]',
    availability TEXT NOT NULL DEFAULT 'Weekends',
    city TEXT NOT NULL DEFAULT '',
    emergency_contact_verified INTEGER NOT NULL DEFAULT 0,
    hours_contributed INTEGER NOT NULL DEFAULT 0,
    bio TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS community_events (
    id TEXT PRIMARY KEY,
    organization_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
    created_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    location_label TEXT NOT NULL,
    city TEXT NOT NULL,
    event_date TEXT NOT NULL,
    max_participants INTEGER NOT NULL DEFAULT 30,
    safety_guidelines TEXT NOT NULL,
    image_url TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming','active','completed')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS event_participants (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES community_events(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','attended')),
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(event_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    link_target TEXT DEFAULT '',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    details TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

export const CATEGORIES_SEED = [
  { id: 'roads', name: 'Road Damage and Potholes', slug: 'roads', description: 'Potholes, cracked asphalt, damaged speed breakers, and unsafe pedestrian crossings.', icon: 'Construction', color: '#DC2626', sort_order: 1 },
  { id: 'garbage', name: 'Garbage and Waste Management', slug: 'garbage', description: 'Overflowing bins, uncollected waste, illegal dumping, and blocked recycling points.', icon: 'Trash2', color: '#D97706', sort_order: 2 },
  { id: 'water', name: 'Water Leakage and Shortages', slug: 'water', description: 'Burst supply pipes, leaking hydrants, contaminated supply, and distribution gaps.', icon: 'Droplets', color: '#0284C7', sort_order: 3 },
  { id: 'electricity', name: 'Electricity Problems', slug: 'electricity', description: 'Exposed junction boxes, leaning poles, frequent outages, and sagging lines.', icon: 'Zap', color: '#CA8A04', sort_order: 4 },
  { id: 'streetlights', name: 'Broken Streetlights', slug: 'streetlights', description: 'Non-functional lamps, flickering poles, and unlit neighborhood walkways.', icon: 'Lightbulb', color: '#EA580C', sort_order: 5 },
  { id: 'drainage', name: 'Drainage and Sewage', slug: 'drainage', description: 'Clogged stormwater grates, overflowing drains, open manholes, and monsoon waterlogging.', icon: 'Waves', color: '#0D9488', sort_order: 6 },
  { id: 'infrastructure', name: 'Public Infrastructure', slug: 'infrastructure', description: 'Damaged footpaths, park benches, community halls, and public toilet repairs.', icon: 'Building2', color: '#4F46E5', sort_order: 7 },
  { id: 'pollution', name: 'Environmental Pollution', slug: 'pollution', description: 'Open waste burning, industrial smoke, lake contamination, and noise hazards.', icon: 'CloudFog', color: '#65A30D', sort_order: 8 },
  { id: 'safety', name: 'Public Safety', slug: 'safety', description: 'Missing guardrails, blind intersections, collapsed boundary walls, and walkway hazards.', icon: 'ShieldAlert', color: '#BE123C', sort_order: 9 },
  { id: 'animal_welfare', name: 'Animal Welfare', slug: 'animal-welfare', description: 'Injured stray animals, vaccination camp needs, and shelter coordination.', icon: 'PawPrint', color: '#059669', sort_order: 10 },
  { id: 'education', name: 'Education Support', slug: 'education', description: 'Government school facility repairs, library drives, and digital literacy volunteers.', icon: 'BookOpen', color: '#2563EB', sort_order: 11 },
  { id: 'healthcare', name: 'Healthcare Access', slug: 'healthcare', description: 'Primary health center supply gaps, sanitation around clinics, and blood donation drives.', icon: 'HeartPulse', color: '#E11D48', sort_order: 12 },
  { id: 'transport', name: 'Public Transport', slug: 'transport', description: 'Damaged bus shelters, missing route signage, and inaccessible transit stops.', icon: 'Bus', color: '#0369A1', sort_order: 13 },
  { id: 'social_welfare', name: 'Social Welfare', slug: 'social-welfare', description: 'Elderly assistance, winter blanket drives, and community ration support.', icon: 'HandHeart', color: '#7C3AED', sort_order: 14 },
  { id: 'other', name: 'Other Community Issues', slug: 'other', description: 'Any civic, neighborhood, or environmental challenge not listed above.', icon: 'Compass', color: '#475569', sort_order: 15 },
];

export function seedInitialData() {
  const catCount = db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as { cnt: number };
  if (catCount.cnt === 0) {
    const insertCat = db.prepare(
      'INSERT INTO categories (id, name, slug, description, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const c of CATEGORIES_SEED) {
      insertCat.run(c.id, c.name, c.slug, c.description, c.icon, c.color, c.sort_order);
    }
  }

  // Seed initial civic organizations, verified sample reports, and community events once if empty
  const orgCount = db.prepare('SELECT COUNT(*) as cnt FROM organizations').get() as { cnt: number };
  if (orgCount.cnt === 0) {
    const orgs = [
      {
        id: 'org-indiranagar-civic',
        name: 'Indiranagar Civic Action Trust',
        type: 'Civic NGO',
        description: 'Citizen-led neighbourhood coalition working with municipal road and drainage engineers across East Bengaluru.',
        city: 'Bengaluru',
        country: 'India',
        website: 'https://communityfix.example.org/icat',
        contact_email: 'desk@indiranagarcivic.org',
        verified: 1,
        focus_categories: JSON.stringify(['roads', 'drainage', 'streetlights']),
      },
      {
        id: 'org-clean-pune',
        name: 'Green Pune Swachh Collective',
        type: 'Environmental NGO',
        description: 'Zero-waste community drives, park restoration, and stormwater drain monitoring across Pune wards.',
        city: 'Pune',
        country: 'India',
        website: 'https://communityfix.example.org/greenpune',
        contact_email: 'hello@greenpune.org',
        verified: 1,
        focus_categories: JSON.stringify(['garbage', 'pollution', 'drainage']),
      },
      {
        id: 'org-jaipur-water',
        name: 'Jaipur Jal & Street Care',
        type: 'Verified Local Authority Partner',
        description: 'Coordinating water pipeline leak repairs, public safety lighting, and school infrastructure maintenance.',
        city: 'Jaipur',
        country: 'India',
        website: 'https://communityfix.example.org/jalcare',
        contact_email: 'ops@jaipurjalcare.org',
        verified: 1,
        focus_categories: JSON.stringify(['water', 'streetlights', 'education']),
      },
    ];
    const insOrg = db.prepare(
      'INSERT INTO organizations (id, name, type, description, city, country, website, contact_email, verified, focus_categories) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const o of orgs) {
      insOrg.run(o.id, o.name, o.type, o.description, o.city, o.country, o.website, o.contact_email, o.verified, o.focus_categories);
    }
  }

  const reportCount = db.prepare('SELECT COUNT(*) as cnt FROM reports').get() as { cnt: number };
  if (reportCount.cnt === 0) {
    const insRep = db.prepare(`
      INSERT INTO reports (
        id, report_code, reporter_id, is_anonymous, title, category_id, description,
        visible_condition, severity, potential_risks, suggested_solution, suggested_org_type,
        assigned_org_id, status, latitude, longitude, public_latitude, public_longitude,
        public_location_label, city, country, hide_exact_location, human_verified, created_at, updated_at
      ) VALUES (?, ?, NULL, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'India', 1, ?, ?, ?)
    `);
    const insMedia = db.prepare(`
      INSERT INTO report_media (id, report_id, media_type, file_name, original_name, mime_type, size_bytes, url, stage)
      VALUES (?, ?, 'image', ?, ?, 'image/jpeg', 240000, ?, ?)
    `);
    const insStatus = db.prepare(`
      INSERT INTO status_updates (id, report_id, status, organization_name, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insRes = db.prepare(`
      INSERT INTO resolution_evidence (id, report_id, stage, media_type, media_url, caption, created_at)
      VALUES (?, ?, ?, 'image', ?, ?, ?)
    `);

    const r1 = 'rep-blr-101';
    insRep.run(
      r1, 'CF-2026-1001',
      'Deep asphalt pothole near 100 Feet Road junction',
      'roads',
      'Large cratered pothole in the left traffic lane with crumbling asphalt edges and loose gravel affecting two-wheelers and pedestrians crossing the junction.',
      'Cracked and sunken bitumen layer roughly lane-edge wide with rainwater pooling inside.',
      'Serious',
      'Wheel-trap hazard for two-wheelers and cyclists; trip risk for pedestrians during low visibility.',
      'Cordoning off the damaged section with reflective cones and scheduling hot-mix asphalt patching with the ward road engineering unit.',
      'Municipal Road Maintenance Division',
      'org-indiranagar-civic',
      'In Progress',
      12.9784, 77.6408, 12.978, 77.641,
      'Indiranagar 100ft Rd Sector, Bengaluru',
      'Bengaluru',
      1,
      '2026-11-28 09:15:00', '2026-12-01 14:20:00'
    );
    insMedia.run('med-101', r1, 'sample_road_pothole.jpg', 'pothole.jpg', '/src/assets/images/sample_road_pothole_1796376008882.jpg', 'original');
    insStatus.run('st-101-1', r1, 'Submitted', '', 'Citizen submitted photographic evidence and neighbourhood pin.', '2026-11-28 09:15:00');
    insStatus.run('st-101-2', r1, 'Verified', 'Indiranagar Civic Action Trust', 'Ward volunteer confirmed pothole dimensions and traffic hazard.', '2026-11-29 11:00:00');
    insStatus.run('st-101-3', r1, 'In Progress', 'Indiranagar Civic Action Trust', 'Temporary reflective barriers placed; municipal patching crew scheduled.', '2026-12-01 14:20:00');

    const r2 = 'rep-pun-102';
    insRep.run(
      r2, 'CF-2026-1002',
      'Overflowing municipal waste containers at Shivajinagar lane',
      'garbage',
      'Dual roadside bins are filled past capacity with mixed bags spilling onto the sidewalk and carriageway.',
      'Overflowing green municipal containers with scattered packaging and organic litter around the base.',
      'Moderate',
      'Obstructed pedestrian footpath and sanitation risk near residential block.',
      'Immediate collection clearance, perimeter sweeping, and adding a second daily pickup window.',
      'Municipal Solid Waste Management Department',
      'org-clean-pune',
      'Verified',
      18.5308, 73.8475, 18.531, 73.848,
      'Shivajinagar Market Perimeter, Pune',
      'Pune',
      1,
      '2026-11-30 08:40:00', '2026-12-02 10:15:00'
    );
    insMedia.run('med-102', r2, 'sample_waste_pile.jpg', 'waste.jpg', '/src/assets/images/sample_waste_pile_1796376007934.jpg', 'original');
    insStatus.run('st-102-1', r2, 'Submitted', '', 'Report submitted with street-level photograph.', '2026-11-30 08:40:00');
    insStatus.run('st-102-2', r2, 'Verified', 'Green Pune Swachh Collective', 'Verified by local sanitation volunteer; escalated to ward collection route.', '2026-12-02 10:15:00');

    const r3 = 'rep-del-103';
    insRep.run(
      r3, 'CF-2026-1003',
      'Blocked curbside storm drain cleared and repaired',
      'drainage',
      'Roadside stormwater grate was obstructed by dry leaves, plastic cups, and silt causing standing water along the curb.',
      'Cleared metal grate, reconstructed concrete apron, and restored curb drainage flow.',
      'Serious',
      'Monsoon waterlogging and slippery curb edge prior to repair.',
      'Desilt catch basin, clear surface debris, and inspect downstream outlet.',
      'Stormwater Drainage & Public Works Department',
      'org-indiranagar-civic',
      'Resolved',
      28.6315, 77.2167, 28.632, 77.217,
      'Central Civic Block, New Delhi',
      'New Delhi',
      1,
      '2026-11-18 07:30:00', '2026-12-01 16:45:00'
    );
    insMedia.run('med-103a', r3, 'sample_before_drain.jpg', 'before_drain.jpg', '/src/assets/images/sample_before_drain_1796376008306.jpg', 'original');
    insMedia.run('med-103b', r3, 'sample_after_drain.jpg', 'after_drain.jpg', '/src/assets/images/sample_after_drain_1796376008995.jpg', 'completion');
    insRes.run('res-103-before', r3, 'original', 'image', '/src/assets/images/sample_before_drain_1796376008306.jpg', 'Original blocked storm grate with standing water', '2026-11-18 07:30:00');
    insRes.run('res-103-after', r3, 'completion', 'image', '/src/assets/images/sample_after_drain_1796376008995.jpg', 'Cleared grate and newly repaired concrete curb apron', '2026-12-01 16:45:00');
    insStatus.run('st-103-1', r3, 'Submitted', '', 'Initial blockage reported with photo.', '2026-11-18 07:30:00');
    insStatus.run('st-103-2', r3, 'In Progress', 'Public Works Maintenance Crew', 'Desilting and concrete apron repair started.', '2026-11-24 10:00:00');
    insStatus.run('st-103-3', r3, 'Resolved', 'Public Works Maintenance Crew', 'Drain cleared, concrete cured, and completion photo uploaded.', '2026-12-01 16:45:00');
  }

  const eventCount = db.prepare('SELECT COUNT(*) as cnt FROM community_events').get() as { cnt: number };
  if (eventCount.cnt === 0) {
    const insEv = db.prepare(`
      INSERT INTO community_events (id, organization_id, title, category, description, location_label, city, event_date, max_participants, safety_guidelines, image_url, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'upcoming')
    `);
    insEv.run(
      'evt-pune-green',
      'org-clean-pune',
      'Saturday Neighbourhood Park Cleanup & Sapling Drive',
      'Environmental Pollution',
      'Join neighbours and ward volunteers to clear dry plastic litter, mulch tree basins, and plant 40 native shade saplings.',
      'Kamala Nehru Park North Gate, Pune',
      'Pune',
      '2026-12-12 07:30',
      45,
      'Wear closed-toe shoes and reusable work gloves (provided at check-in). Stay hydrated and stay off active roadways.',
      '/src/assets/images/volunteer_cleanup_drive_1796376009054.jpg'
    );
    insEv.run(
      'evt-blr-drain',
      'org-indiranagar-civic',
      'Pre-Rain Storm Drain Audit & Streetlight Walk',
      'Drainage and Sewage',
      'Evening community safety walk to document non-functional streetlights and clogged roadside grates for municipal escalation.',
      '12th Main Metro Junction, Indiranagar, Bengaluru',
      'Bengaluru',
      '2026-12-14 17:30',
      30,
      'Walk in paired buddy groups along illuminated sidewalks, carry reflective vests provided at assembly, and never enter open manholes.',
      '/src/assets/images/sample_before_drain_1796376008306.jpg'
    );
    insEv.run(
      'evt-jai-edu',
      'org-jaipur-water',
      'Government Primary School Reading Corner & Water Filter Check',
      'Education Support',
      'Volunteer morning to organize donated Hindi and English storybooks and inspect drinking water filtration taps.',
      'Bapu Nagar Ward School #4, Jaipur',
      'Jaipur',
      '2026-12-19 09:00',
      20,
      'Organizer ID verification required at school gate. Photographs of minors are prohibited.',
      '/src/assets/images/hero_civic_reporting_1796376007736.jpg'
    );
  }
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

export function generateReportCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CF-${new Date().getFullYear()}-${num}${suffix}`;
}
