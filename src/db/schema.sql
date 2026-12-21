-- =====================================================================
-- MutiaraConnect database schema (MySQL 8 / MariaDB 10.6 or later)
-- ---------------------------------------------------------------------
-- Tables follow the Part A class diagram:
--   StaffUser      -> staff_user
--   Notice         -> notice (shared fields)
--     Announcement -> announcement   (1:1 with notice)
--     RoadClosure  -> road_closure   (1:1 with notice)
--   ScheduleEntry  -> schedule_entry
--   FeedbackCase   -> feedback_case (+ feedback_photo for the optional photo)
--   StatusUpdate   -> status_update  (1..* per case)
-- Part B adds:
--   reference_counter  one row per year, gives MC-YYYY-NNNN numbers safely
--   auth_event         sign-in and sign-out log (session tracking audit)
--   sessions           server-side sessions (express-mysql-session)
--
-- All DATETIME values are stored in UTC. DATE values are calendar dates
-- in Malaysia time (Asia/Kuala_Lumpur).
-- Every statement uses IF NOT EXISTS, so running this file twice is safe.
-- =====================================================================

CREATE TABLE IF NOT EXISTS staff_user (
  staff_id       INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  name           VARCHAR(100)  NOT NULL,
  email          VARCHAR(150)  NOT NULL,
  password_hash  CHAR(60)      NOT NULL,            -- bcrypt hash; the password itself is never stored
  role           ENUM('Admin', 'CommunicationOfficer', 'SiteSupervisor') NOT NULL,
  work_zone      VARCHAR(30)   NULL,                -- site supervisors only
  is_active      TINYINT(1)    NOT NULL DEFAULT 1,  -- 0 = cannot sign in
  created_at     DATETIME      NOT NULL,
  last_login_at  DATETIME      NULL,
  PRIMARY KEY (staff_id),
  UNIQUE KEY uq_staff_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notice (
  notice_id     INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  type          ENUM('Announcement', 'RoadClosure') NOT NULL,
  title         VARCHAR(120)  NOT NULL,
  area          VARCHAR(30)   NOT NULL,
  start_date    DATE          NOT NULL,
  end_date      DATE          NOT NULL,
  published_at  DATETIME      NOT NULL,
  published_by  INT UNSIGNED  NOT NULL,
  PRIMARY KEY (notice_id),
  KEY idx_notice_published (published_at),
  KEY idx_notice_type_end (type, end_date),
  CONSTRAINT fk_notice_staff FOREIGN KEY (published_by) REFERENCES staff_user (staff_id),
  CONSTRAINT chk_notice_dates CHECK (end_date >= start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS announcement (
  notice_id     INT UNSIGNED  NOT NULL,
  details       TEXT          NOT NULL,
  contact_info  VARCHAR(200)  NOT NULL,
  PRIMARY KEY (notice_id),
  CONSTRAINT fk_announcement_notice FOREIGN KEY (notice_id) REFERENCES notice (notice_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS road_closure (
  notice_id            INT UNSIGNED  NOT NULL,
  road_name            VARCHAR(150)  NOT NULL,
  closing_hours        VARCHAR(100)  NOT NULL,
  detour_route         TEXT          NOT NULL,
  is_pedestrian_route  TINYINT(1)    NOT NULL DEFAULT 0,
  latitude             DECIMAL(8,5)  NOT NULL,
  longitude            DECIMAL(8,5)  NOT NULL,
  PRIMARY KEY (notice_id),
  CONSTRAINT fk_closure_notice FOREIGN KEY (notice_id) REFERENCES notice (notice_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS schedule_entry (
  entry_id    INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  work_zone   VARCHAR(30)   NOT NULL,
  work_type   VARCHAR(100)  NOT NULL,
  work_date   DATE          NOT NULL,
  start_time  TIME          NOT NULL,   -- an end_time earlier than start_time means overnight work
  end_time    TIME          NOT NULL,
  PRIMARY KEY (entry_id),
  KEY idx_schedule_date_zone (work_date, work_zone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feedback_case (
  reference_no         CHAR(12)      NOT NULL,   -- e.g. MC-2026-0153
  category             ENUM('BusinessAccess', 'NoiseAndDust', 'PedestrianAccess', 'RoadAndTraffic', 'Others') NOT NULL,
  location             VARCHAR(150)  NOT NULL,
  description          TEXT          NOT NULL,
  contact_name         VARCHAR(100)  NOT NULL,   -- personal data: staff only (NFR07)
  contact_phone        VARCHAR(20)   NOT NULL,
  contact_email        VARCHAR(150)  NOT NULL,
  status               ENUM('Submitted', 'UnderReview', 'Assigned', 'Resolved') NOT NULL DEFAULT 'Submitted',
  assigned_to          INT UNSIGNED  NULL,       -- current site supervisor
  work_completed_at    DATETIME      NULL,       -- supervisor's completion report
  work_completed_note  VARCHAR(500)  NULL,
  submitted_at         DATETIME      NOT NULL,
  PRIMARY KEY (reference_no),
  KEY idx_case_status (status),
  KEY idx_case_assigned (assigned_to),
  KEY idx_case_submitted (submitted_at),
  CONSTRAINT fk_case_supervisor FOREIGN KEY (assigned_to) REFERENCES staff_user (staff_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feedback_photo (
  reference_no  CHAR(12)      NOT NULL,
  mime_type     VARCHAR(20)   NOT NULL,   -- detected from the file content, not the file name
  size_bytes    INT UNSIGNED  NOT NULL,
  data          MEDIUMBLOB    NOT NULL,   -- up to 5 MB (checked by the server)
  PRIMARY KEY (reference_no),
  CONSTRAINT fk_photo_case FOREIGN KEY (reference_no) REFERENCES feedback_case (reference_no) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS status_update (
  update_id     INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  reference_no  CHAR(12)      NOT NULL,
  new_status    ENUM('Submitted', 'UnderReview', 'Assigned', 'Resolved') NOT NULL,
  reply_text    VARCHAR(1000) NULL,       -- shown to the public on the Track page
  assigned_to   INT UNSIGNED  NULL,
  updated_at    DATETIME      NOT NULL,
  recorded_by   INT UNSIGNED  NULL,       -- NULL = automatic entry when the public submits
  PRIMARY KEY (update_id),
  KEY idx_update_case (reference_no, updated_at),
  CONSTRAINT fk_update_case FOREIGN KEY (reference_no) REFERENCES feedback_case (reference_no) ON DELETE CASCADE,
  CONSTRAINT fk_update_supervisor FOREIGN KEY (assigned_to) REFERENCES staff_user (staff_id),
  CONSTRAINT fk_update_staff FOREIGN KEY (recorded_by) REFERENCES staff_user (staff_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reference_counter (
  ref_year    SMALLINT UNSIGNED NOT NULL,
  last_number INT UNSIGNED      NOT NULL,
  PRIMARY KEY (ref_year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_event (
  event_id    INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  event_type  ENUM('LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT') NOT NULL,
  staff_id    INT UNSIGNED  NULL,
  email       VARCHAR(150)  NOT NULL,
  ip_address  VARCHAR(45)   NULL,
  user_agent  VARCHAR(255)  NULL,
  created_at  DATETIME      NOT NULL,
  PRIMARY KEY (event_id),
  KEY idx_auth_event_time (created_at),
  CONSTRAINT fk_auth_event_staff FOREIGN KEY (staff_id) REFERENCES staff_user (staff_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Server-side sessions. Same definition as the express-mysql-session package,
-- listed here so the whole database is documented in one file.
CREATE TABLE IF NOT EXISTS sessions (
  session_id  VARCHAR(128)  COLLATE utf8mb4_bin NOT NULL,
  expires     INT UNSIGNED  NOT NULL,           -- Unix time; idle sessions expire
  data        MEDIUMTEXT    COLLATE utf8mb4_bin,  -- JSON: staff id, role, CSRF token, sign-in time
  PRIMARY KEY (session_id)
) ENGINE=InnoDB;
